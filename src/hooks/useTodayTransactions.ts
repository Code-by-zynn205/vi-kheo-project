import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  computeDailyAllowance,
  computeMonthUsage,
  type DailyAllowance,
  type MonthUsage,
} from '@/logic/dailyAllowance';
import { sumByType } from '@/logic/sums';
import { computeLoggingStreak, type LoggingStreak } from '@/logic/streak';
import { getBudget, getPreviousBudget } from '@/storage/budgets';
import { listEntryDates, listTransactions } from '@/storage/transactions';
import type { MonthlyBudget, Transaction } from '@/types';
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

// Đọc cả tháng của `today` và ngân sách tháng cùng lượt; lỗi ở một trong hai là lỗi đọc dữ liệu.
async function loadHomeData(today: string): Promise<HomeOk | { status: 'error' }> {
  const month = monthOf(today);
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
  try {
    const [monthTransactions, budget] = await Promise.all([listTransactions(monthStart, monthEnd), getBudget(month)]);
    // Gợi ý "Tháng trước bạn đặt…" và chuỗi ghi chép là phần phụ: lỗi đọc chúng không làm hỏng màn Home.
    const previousBudgetAmount =
      budget === null ? await readPreviousBudgetAmount(month) : null;
    const entryDates = await readEntryDates(today);
    // Khi trùng thời điểm, sort ổn định giữ thứ tự bản ghi SQLite trả về.
    const items = monthTransactions
      .filter((t) => t.date === today)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      status: 'ok',
      items,
      totalExpense: sumByType(items, 'EXPENSE', today, today),
      budget,
      allowance: computeDailyAllowance({ budget, transactions: monthTransactions, today }),
      monthUsage: budget
        ? computeMonthUsage({
            budget: budget.amount,
            incomeThisMonth: sumByType(monthTransactions, 'INCOME', monthStart, monthEnd),
            spentThisMonth: sumByType(monthTransactions, 'EXPENSE', monthStart, monthEnd),
          })
        : null,
      previousBudgetAmount,
      streak: computeLoggingStreak(entryDates, today),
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
          }
        : { status: 'error' };

  return { ...state, reload: load };
}
