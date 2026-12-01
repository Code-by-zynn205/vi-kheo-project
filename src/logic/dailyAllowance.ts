import { sumByType } from '@/logic/sums';
import type { MonthlyBudget, Transaction } from '@/types';
import { addDays, daysInMonth, monthOf } from '@/utils/date';

export interface DayLimitInput {
  budget: number; // integer VND >= 0
  incomeThisMonth: number; // integer VND >= 0
  spentBeforeToday: number; // integer VND >= 0 (chi từ ngày 1 đến d-1)
  today: string; // 'YYYY-MM-DD'
}

export interface DayLimitResult {
  fundAtStartOfDay: number; // budget + incomeThisMonth - spentBeforeToday (có thể âm)
  daysLeft: number; // daysInMonth(monthOf(today)) - day + 1 (>= 1)
  dayLimit: number; // max(0, làm tròn xuống tới 1.000đ của fundAtStartOfDay / daysLeft)
}

/** Hạn mức chi của hôm nay (budget-logic §4.2). Hàm thuần, không đọc giờ hệ thống. */
export function computeDayLimit(input: DayLimitInput): DayLimitResult {
  const { budget, incomeThisMonth, spentBeforeToday, today } = input;
  const fundAtStartOfDay = budget + incomeThisMonth - spentBeforeToday;
  const daysLeft = daysInMonth(monthOf(today)) - Number(today.slice(8, 10)) + 1;
  const dayLimit =
    fundAtStartOfDay <= 0 ? 0 : Math.floor(Math.floor(fundAtStartOfDay / daysLeft) / 1000) * 1000;

  return { fundAtStartOfDay, daysLeft, dayLimit };
}

export type DailyAllowanceStatus = 'SAFE' | 'WARNING' | 'OVER' | 'OUT_OF_BUDGET' | 'NO_BUDGET';

export interface DailyAllowanceInput {
  budget: MonthlyBudget | null;
  transactions: readonly Transaction[];
  today: string; // 'YYYY-MM-DD'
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
  const { budget, transactions, today } = input;
  if (budget === null) {
    return { status: 'NO_BUDGET', dayLimit: null, remainingToday: null, overBy: 0 };
  }

  const month = monthOf(today);
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
  const spentBeforeToday =
    today === monthStart ? 0 : sumByType(transactions, 'EXPENSE', monthStart, addDays(today, -1));
  const spentToday = sumByType(transactions, 'EXPENSE', today, today);
  const incomeThisMonth = sumByType(transactions, 'INCOME', monthStart, monthEnd);

  const { fundAtStartOfDay, dayLimit } = computeDayLimit({
    budget: budget.amount,
    incomeThisMonth,
    spentBeforeToday,
    today,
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

/** Tỷ lệ ngân sách tháng đã dùng; không chia cho 0, trên 100% giữ đúng số %. */
export function computeMonthUsage(input: MonthUsageInput): MonthUsage {
  const base = input.budget + input.incomeThisMonth;
  const used = input.spentThisMonth;
  const percent = base <= 0 ? 0 : Math.round((used * 100) / base);
  return { percent, used, base };
}
