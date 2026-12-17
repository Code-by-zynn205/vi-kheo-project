import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { budgetWalletIdsOf, buildTransferTitles, collapseTransferPairs, readWalletsSafely } from '@/hooks/useWallets';
import {
  evaluateBackupReminder,
  HIDDEN_BACKUP_REMINDER,
  type BackupReminderState,
} from '@/logic/backupReminder';
import {
  computeDailyAllowance,
  computeMonthUsage,
  sumIncomeForMonth,
  toBudgetView,
  type DailyAllowance,
  type MonthUsage,
} from '@/logic/dailyAllowance';
import { computeReservedFixedCosts } from '@/logic/reservedFixedCosts';
import { computeGoalsFundImpact } from '@/logic/savingsGoal';
import { sumByType } from '@/logic/sums';
import { computeLoggingStreak, type LoggingStreak } from '@/logic/streak';
import { getBackupReminderMetrics } from '@/storage/backupReminder';
import { getBudget, getPreviousBudget } from '@/storage/budgets';
import { listGoalContributions, listGoals } from '@/storage/goals';
import { listOccurrencesInMonth, listPendingOccurrences, listRecurringRules } from '@/storage/recurring';
import { listEntryDates, listTransactions, listTransactionsForBudgetMonth } from '@/storage/transactions';
import type { PendingOccurrence } from '@/components/ConfirmRecurringSheet';
import type {
  GoalContribution,
  MonthlyBudget,
  RecurringOccurrence,
  RecurringRule,
  SavingsGoal,
  Transaction,
} from '@/types';
import { daysInMonth, monthOf } from '@/utils/date';

type HomeOk = {
  status: 'ok';
  items: Transaction[];
  totalExpense: number;
  budget: MonthlyBudget | null;
  allowance: DailyAllowance;
  monthUsage: MonthUsage | null;
  /** Ngân sách tháng trước; chỉ đọc khi tháng này chưa có ngân sách (US21), ngược lại luôn `null`. */
  previousBudgetAmount: number | null;
  streak: LoggingStreak;
  /** US09a: các kỳ định kỳ `PENDING` chờ xác nhận (rỗng nếu lỗi đọc). */
  pendingOccurrences: PendingOccurrence[];
  /** US09b: tổng dành sẵn cho khoản cố định; `null` khi `reserveFixedCosts` tắt. */
  reservedSummary: { total: number; count: number } | null;
  /** US13b: "<Từ ví> → <Đến ví>" theo id giao dịch chuyển tiền. */
  transferTitles: Record<string, string>;
  /** US13a: ví tính vào ngân sách; `undefined` khi mọi ví đều tính (hoặc không đọc được ví). */
  budgetWalletIds?: ReadonlySet<string>;
  /** US27: trạng thái thẻ nhắc sao lưu định kỳ (best-effort, lỗi đọc coi như ẩn). */
  backupReminder: BackupReminderState;
};

export type TodayTransactionsState =
  | { status: 'loading'; items: Transaction[]; totalExpense: number }
  | HomeOk
  | { status: 'error' };

// Kết quả đọc luôn kèm ngày của dữ liệu để không bao giờ ghép với `today` khác.
type Loaded = (HomeOk & { date: string }) | { status: 'error'; date: string };

async function readPreviousBudgetAmount(month: string): Promise<number | null> {
  try {
    const previous = await getPreviousBudget(month);
    return previous?.amount ?? null;
  } catch {
    return null;
  }
}

async function readEntryDates(today: string): Promise<string[]> {
  try {
    return (await listEntryDates('0000-01-01', today)) ?? [];
  } catch {
    return [];
  }
}

async function readPendingOccurrences(): Promise<PendingOccurrence[]> {
  try {
    return (await listPendingOccurrences()) ?? [];
  } catch {
    return [];
  }
}

// US09b: quy tắc và kỳ trong tháng để tính tiền dành sẵn; lỗi đọc coi như không có (không làm hỏng Home).
async function readReservation(month: string): Promise<{ rules: RecurringRule[]; occurrences: RecurringOccurrence[] }> {
  let rules: RecurringRule[] = [];
  let occurrences: RecurringOccurrence[] = [];
  try {
    rules = (await listRecurringRules()) ?? [];
  } catch {
    rules = [];
  }
  try {
    occurrences = (await listOccurrencesInMonth(month)) ?? [];
  } catch {
    occurrences = [];
  }
  return { rules, occurrences };
}

// US22a (AC4): giao dịch của tháng kèm khoản thu ghi tháng trước cho tháng này; thiếu hàm (mock cũ) thì đọc theo ngày.
async function readMonthTransactions(month: string, monthStart: string, monthEnd: string): Promise<Transaction[]> {
  if (typeof listTransactionsForBudgetMonth === 'function') {
    const result = await listTransactionsForBudgetMonth(month);
    if (Array.isArray(result)) return result;
  }
  return listTransactions(monthStart, monthEnd);
}

// US11: tổng tác động của mục tiêu lên quỹ tháng (BR-63, AC4, AC6, AC7); đọc best-effort, lỗi coi như không có.
async function readGoalImpact(month: string, today: string): Promise<number> {
  let goals: SavingsGoal[] = [];
  let contributions: GoalContribution[] = [];
  try {
    goals = (await listGoals()) ?? [];
  } catch {
    goals = [];
  }
  try {
    contributions = (await listGoalContributions()) ?? [];
  } catch {
    contributions = [];
  }
  try {
    return computeGoalsFundImpact(goals, contributions, month, today).totalFundImpact;
  } catch {
    return 0;
  }
}

async function readBackupReminder(today: string): Promise<BackupReminderState> {
  if (typeof getBackupReminderMetrics !== 'function') return HIDDEN_BACKUP_REMINDER;
  try {
    return evaluateBackupReminder(await getBackupReminderMetrics(today));
  } catch {
    return HIDDEN_BACKUP_REMINDER;
  }
}

// Đọc cả tháng của `today` và ngân sách tháng cùng lượt; lỗi ở một trong hai là lỗi đọc dữ liệu.
async function loadHomeData(today: string): Promise<HomeOk | { status: 'error' }> {
  const month = monthOf(today);
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
  try {
    const [monthTransactions, budget, wallets] = await Promise.all([
      readMonthTransactions(month, monthStart, monthEnd),
      getBudget(month),
      readWalletsSafely(),
    ]);
    // US13a/US13b (BR-24, BR-33): giao dịch ví ngoài ngân sách không đụng hạn mức; chuyển qua biên tính như chi/thu.
    const budgetWalletIds = budgetWalletIdsOf(wallets);
    const budgetTransactions = toBudgetView(monthTransactions, budgetWalletIds);
    // Gợi ý "Tháng trước bạn đặt…" và chuỗi ghi chép là phần phụ: lỗi đọc chúng không làm hỏng màn Home.
    const previousBudgetAmount =
      budget === null ? await readPreviousBudgetAmount(month) : null;
    const entryDates = await readEntryDates(today);
    const pendingOccurrences = await readPendingOccurrences();
    // Chỉ đọc quy tắc khi ngân sách bật "Dành sẵn" (công thức 10.2); tắt thì giữ nguyên công thức cũ.
    const reserved = budget?.reserveFixedCosts
      ? computeReservedFixedCosts({ month, ...(await readReservation(month)) })
      : null;
    // Mục tiêu tiết kiệm (US11) cộng vào tiền dành sẵn; 0 khi chưa có mục tiêu nên công thức cũ giữ nguyên.
    const goalImpact = await readGoalImpact(month, today);
    const backupReminder = await readBackupReminder(today);
    const reservedAmount = (reserved?.total ?? 0) + goalImpact;
    // Khi trùng thời điểm, sort ổn định giữ thứ tự bản ghi SQLite trả về.
    const items = collapseTransferPairs(monthTransactions.filter((t) => t.date === today))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      status: 'ok',
      items,
      totalExpense: sumByType(items, 'EXPENSE', today, today),
      budget,
      allowance: computeDailyAllowance({
        budget,
        transactions: monthTransactions,
        today,
        ...(budgetWalletIds ? { budgetWalletIds } : {}),
        ...(reserved || goalImpact !== 0 ? { reservedAmount } : {}),
        ...(reserved ? { reservedTodayTransactionIds: reserved.postedTodayFixedTxIds } : {}),
      }),
      monthUsage: budget
        ? computeMonthUsage({
            budget: budget.amount,
            incomeThisMonth: sumIncomeForMonth(budgetTransactions, month),
            spentThisMonth: sumByType(budgetTransactions, 'EXPENSE', monthStart, monthEnd),
          })
        : null,
      previousBudgetAmount,
      streak: computeLoggingStreak(entryDates, today),
      pendingOccurrences,
      reservedSummary: reserved ? { total: reserved.total, count: reserved.count } : null,
      transferTitles: buildTransferTitles(monthTransactions, wallets),
      ...(budgetWalletIds ? { budgetWalletIds } : {}),
      backupReminder,
    };
  } catch {
    return { status: 'error' };
  }
}

const EMPTY: Transaction[] = [];

/**
 * Giao dịch của `today`. Đọc lại mỗi khi màn hình lấy focus (vd. quay về từ `/add`)
 * và khi `today` đổi; `reload()` đọc lại thủ công (nút "Thử lại").
 *
 * Khi `today` đổi mà dữ liệu của ngày mới chưa về, hook trả `loading` rỗng –
 * không bao giờ trả danh sách/tổng của ngày cũ cho ngày mới (AC15, EC-02).
 */
export function useTodayTransactions(today: string): TodayTransactionsState & { reload: () => void } {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // Chỉ nhận kết quả của lần đọc mới nhất (today đổi, mất focus hoặc bấm Thử lại giữa chừng).
  const requestId = useRef(0);

  const load = useCallback(() => {
    const id = ++requestId.current;
    // Bỏ ngay dữ liệu đã lưu (kể cả của đúng `today`) để A → B → A không lộ lại số liệu cũ của A.
    setLoaded(null);
    void loadHomeData(today).then((result) => {
      if (id !== requestId.current) return;
      setLoaded({ ...result, date: today });
    });
  }, [today]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        // Mất focus hoặc `today` đổi: bỏ kết quả của lần đọc đang chờ và dữ liệu đang giữ.
        requestId.current += 1;
        setLoaded(null);
      };
    }, [load]),
  );

  const state: TodayTransactionsState =
    loaded === null || loaded.date !== today
      ? { status: 'loading', items: EMPTY, totalExpense: 0 }
      : loaded.status === 'ok'
        ? {
            status: 'ok',
            items: loaded.items,
            totalExpense: loaded.totalExpense,
            budget: loaded.budget,
            allowance: loaded.allowance,
            monthUsage: loaded.monthUsage,
            previousBudgetAmount: loaded.previousBudgetAmount,
            streak: loaded.streak,
            pendingOccurrences: loaded.pendingOccurrences,
            reservedSummary: loaded.reservedSummary,
            transferTitles: loaded.transferTitles,
            budgetWalletIds: loaded.budgetWalletIds,
            backupReminder: loaded.backupReminder,
          }
        : { status: 'error' };

  return { ...state, reload: load };
}
