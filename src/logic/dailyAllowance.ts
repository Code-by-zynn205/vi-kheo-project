import { daysInMonth, monthOf } from '@/utils/date';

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
