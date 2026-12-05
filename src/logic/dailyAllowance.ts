import { sumByType } from '@/logic/sums';
import { walletIdOf } from '@/logic/wallets';
import type { MonthlyBudget, Transaction } from '@/types';
import { addDays, daysInMonth, monthOf } from '@/utils/date';

export interface DayLimitInput {
  budget: number; // integer VND >= 0
  incomeThisMonth: number; // integer VND >= 0
  spentBeforeToday: number; // integer VND >= 0 (chi từ ngày 1 đến d-1)
  today: string; // 'YYYY-MM-DD'
  reservedAmount?: number; // US09b: tiền dành sẵn cho khoản cố định (mặc định 0)
}

export interface DayLimitResult {
  fundAtStartOfDay: number; // budget + incomeThisMonth - spentBeforeToday - reservedAmount (có thể âm)
  daysLeft: number; // daysInMonth(monthOf(today)) - day + 1 (>= 1)
  dayLimit: number; // max(0, làm tròn xuống tới 1.000đ của fundAtStartOfDay / daysLeft)
}

/** Hạn mức chi của hôm nay (budget-logic §4.2). Hàm thuần, không đọc giờ hệ thống. */
export function computeDayLimit(input: DayLimitInput): DayLimitResult {
  const { budget, incomeThisMonth, spentBeforeToday, today, reservedAmount = 0 } = input;
  const fundAtStartOfDay = budget + incomeThisMonth - spentBeforeToday - reservedAmount;
  const daysLeft = daysInMonth(monthOf(today)) - Number(today.slice(8, 10)) + 1;
  const dayLimit =
    fundAtStartOfDay <= 0 ? 0 : Math.floor(Math.floor(fundAtStartOfDay / daysLeft) / 1000) * 1000;

  return { fundAtStartOfDay, daysLeft, dayLimit };
}

/**
 * US22a (PD4): tổng thu tính vào quỹ của `month` ('YYYY-MM'). Khoản thu có `budgetMonth` tính vào đúng tháng đó
 * (kể cả khi `date` rơi tháng khác); không có thì tính theo tháng của `date`. Khoản chi không ảnh hưởng.
 * Cờ `excludeFromReport` chỉ loại khỏi báo cáo danh mục, KHÔNG đổi quỹ/hạn mức ngày (BR-16, PD3).
 */
export function sumIncomeForMonth(transactions: readonly Transaction[], month: string): number {
  let total = 0;
  for (const t of transactions) {
    if (t.type === 'INCOME' && t.deletedAt === null && (t.budgetMonth ?? monthOf(t.date)) === month) {
      total += t.amount;
    }
  }
  return total;
}

export type DailyAllowanceStatus = 'SAFE' | 'WARNING' | 'OVER' | 'OUT_OF_BUDGET' | 'NO_BUDGET';

export interface DailyAllowanceInput {
  budget: MonthlyBudget | null;
  transactions: readonly Transaction[];
  today: string; // 'YYYY-MM-DD'
  /** US09b: khi `budget.reserveFixedCosts` bật thì truyền `reserved.total`; khi tắt thì 0 (mặc định). */
  reservedAmount?: number;
  /**
   * US09b (TC22): id các khoản chi cố định đã `POSTED`. Khoản có `date === today` được tính vào phần đã ra quỹ
   * đầu ngày thay vì "chi hôm nay", nên ngày đóng tiền trọ không bị trừ 2 lần và hạn mức không nhảy.
   */
  reservedTodayTransactionIds?: ReadonlySet<string>;
  /**
   * US13a/US13b: id các ví tính vào ngân sách (`getBudgetWalletIdSet`). Vắng mặt → mọi ví đều thuộc ngân sách
   * (tương thích ngược 100%). Có mặt → bỏ thu/chi của ví ngoài ngân sách (BR-24), bỏ `ADJUSTMENT` (BR-15, BR-36),
   * bỏ chuyển tiền cùng phía (BR-32), và tính chuyển qua biên ngân sách như chi / thu (BR-33).
   */
  budgetWalletIds?: ReadonlySet<string>;
}

/**
 * US13a/US13b: quy đổi giao dịch về đúng góc nhìn ngân sách. Không có `budgetWalletIds` → trả nguyên danh sách
 * (thuật toán cũ vốn chỉ đọc `EXPENSE` / `INCOME`, nên `TRANSFER_*` / `ADJUSTMENT` tự bị bỏ qua).
 * Chuyển ra khỏi biên ngân sách thành `EXPENSE`, chuyển vào thành `INCOME` (giữ `id`, `amount`, `date`).
 * Không tìm thấy dòng đối ứng trong danh sách → coi như chuyển nội bộ (bỏ qua).
 */
export function toBudgetView(
  transactions: readonly Transaction[],
  budgetWalletIds?: ReadonlySet<string>,
): readonly Transaction[] {
  if (budgetWalletIds === undefined) return transactions;
  const byId = new Map<string, Transaction>();
  for (const t of transactions) byId.set(t.id, t);
  const inBudget = (t: Transaction): boolean => budgetWalletIds.has(walletIdOf(t));

  const result: Transaction[] = [];
  for (const t of transactions) {
    if (t.deletedAt !== null) continue;
    if (t.type === 'EXPENSE' || t.type === 'INCOME') {
      if (inBudget(t)) result.push(t);
      continue;
    }
    if (t.type !== 'TRANSFER_OUT' && t.type !== 'TRANSFER_IN') continue; // ADJUSTMENT (BR-15, BR-36)
    const peer = t.transferPeerId ? byId.get(t.transferPeerId) : undefined;
    if (!peer) continue;
    if (t.type === 'TRANSFER_OUT' && inBudget(t) && !inBudget(peer)) {
      result.push({ ...t, type: 'EXPENSE', categoryId: null });
    } else if (t.type === 'TRANSFER_IN' && inBudget(t) && !inBudget(peer)) {
      result.push({ ...t, type: 'INCOME', categoryId: null, budgetMonth: null });
    }
  }
  return result;
}

export interface DailyAllowance {
  status: DailyAllowanceStatus;
  dayLimit: number | null; // null với NO_BUDGET và OUT_OF_BUDGET
  remainingToday: number | null; // null với NO_BUDGET; 0 với OUT_OF_BUDGET; âm với OVER
  overBy: number; // > 0 khi 'OVER', hoặc 'OUT_OF_BUDGET' đã vượt ngân sách tháng (Q17); ngược lại 0
}

export interface MonthUsageInput {
  budget: number; // integer VND
  incomeThisMonth: number; // integer VND >= 0
  spentThisMonth: number; // integer VND >= 0
}

export interface MonthUsage {
  percent: number; // Math.round(used * 100 / base); 0 nếu base <= 0 (không chia cho 0)
  used: number; // spentThisMonth
  base: number; // budget + incomeThisMonth
}

/** Số tiền hôm nay còn được tiêu và trạng thái (budget-logic §4.2). Hàm thuần, không đọc giờ hệ thống. */
export function computeDailyAllowance(input: DailyAllowanceInput): DailyAllowance {
  const { budget, today, reservedAmount = 0, reservedTodayTransactionIds } = input;
  if (budget === null) {
    return { status: 'NO_BUDGET', dayLimit: null, remainingToday: null, overBy: 0 };
  }
  const transactions = toBudgetView(input.transactions, input.budgetWalletIds);

  const month = monthOf(today);
  const monthStart = `${month}-01`;
  const spentBeforeToday =
    today === monthStart ? 0 : sumByType(transactions, 'EXPENSE', monthStart, addDays(today, -1));
  let spentToday = sumByType(transactions, 'EXPENSE', today, today);
  let reservedToday = 0;
  if (reservedTodayTransactionIds && reservedTodayTransactionIds.size > 0) {
    for (const t of transactions) {
      if (
        t.type === 'EXPENSE' && t.deletedAt === null && t.date === today &&
        reservedTodayTransactionIds.has(t.id)
      ) {
        reservedToday += t.amount;
      }
    }
    spentToday -= reservedToday;
  }
  const incomeThisMonth = sumIncomeForMonth(transactions, month);

  const { fundAtStartOfDay, dayLimit } = computeDayLimit({
    budget: budget.amount,
    incomeThisMonth,
    spentBeforeToday,
    today,
    reservedAmount: reservedAmount + reservedToday,
  });

  if (fundAtStartOfDay <= 0) {
    // Q17: phần vượt ngân sách tháng = quỹ âm đầu ngày + chi hôm nay.
    return {
      status: 'OUT_OF_BUDGET',
      dayLimit: null,
      remainingToday: 0,
      overBy: Math.max(0, -fundAtStartOfDay + spentToday),
    };
  }

  const remainingToday = dayLimit - spentToday;
  // Q18: dayLimit === 0 mà đã chi hôm nay → OVER; chưa chi → WARNING (tỷ lệ quy ước = 1).
  if (dayLimit === 0) {
    if (spentToday > 0) {
      return { status: 'OVER', dayLimit: 0, remainingToday: -spentToday, overBy: spentToday };
    }
    return { status: 'WARNING', dayLimit: 0, remainingToday: 0, overBy: 0 };
  }
  // So sánh số nguyên để tránh sai số dấu phẩy động.
  if (spentToday * 10 < dayLimit * 7) {
    return { status: 'SAFE', dayLimit, remainingToday, overBy: 0 };
  }
  if (spentToday <= dayLimit) {
    return { status: 'WARNING', dayLimit, remainingToday, overBy: 0 };
  }
  return { status: 'OVER', dayLimit, remainingToday, overBy: spentToday - dayLimit };
}

export interface MonthlyRemaining {
  status: DailyAllowanceStatus;
  remainingMonth: number | null; // null khi NO_BUDGET; có thể âm khi OVER
  overBy: number; // > 0 khi OVER, ngược lại 0
  monthBase: number | null; // budget + incomeThisMonth - reservedAmount (null khi NO_BUDGET)
  spentThisMonth: number;
}

/**
 * US26 (MONTHLY_ONLY): ngân sách tháng còn lại và trạng thái theo cả tháng, không chia theo ngày.
 * Hàm thuần, không đọc giờ hệ thống.
 */
export function computeMonthlyRemaining(input: DailyAllowanceInput): MonthlyRemaining {
  const { budget, today, reservedAmount = 0 } = input;
  if (budget === null) {
    return { status: 'NO_BUDGET', remainingMonth: null, overBy: 0, monthBase: null, spentThisMonth: 0 };
  }
  const transactions = toBudgetView(input.transactions, input.budgetWalletIds);

  const month = monthOf(today);
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
  const spentThisMonth = sumByType(transactions, 'EXPENSE', monthStart, monthEnd);
  const incomeThisMonth = sumIncomeForMonth(transactions, month);
  const monthBase = budget.amount + incomeThisMonth - reservedAmount;
  const remainingMonth = monthBase - spentThisMonth;

  if (remainingMonth < 0) {
    return { status: 'OVER', remainingMonth, overBy: -remainingMonth, monthBase, spentThisMonth };
  }
  if (remainingMonth === 0 && monthBase <= 0) {
    return { status: 'OUT_OF_BUDGET', remainingMonth, overBy: 0, monthBase, spentThisMonth };
  }
  // So sánh số nguyên để tránh sai số dấu phẩy động.
  if (monthBase > 0 && spentThisMonth * 10 < monthBase * 7) {
    return { status: 'SAFE', remainingMonth, overBy: 0, monthBase, spentThisMonth };
  }
  return { status: 'WARNING', remainingMonth, overBy: 0, monthBase, spentThisMonth };
}

/** Tỷ lệ ngân sách tháng đã dùng; không chia cho 0, trên 100% giữ đúng số %. */
export function computeMonthUsage(input: MonthUsageInput): MonthUsage {
  const base = input.budget + input.incomeThisMonth;
  const used = input.spentThisMonth;
  const percent = base <= 0 ? 0 : Math.round((used * 100) / base);
  return { percent, used, base };
}
