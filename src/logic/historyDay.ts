import type { Transaction } from '@/types';
import { addDays, daysInMonth, monthOf } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

export interface DaySummary {
  totalExpense: number;
  totalIncome: number;
}

export interface CalendarCell {
  date: string | null;
  day: number | null;
  disabled: boolean;
}

/** Mặc định mở ở hôm qua; nếu firstOpenDate >= today thì giữ ở today (AC1, AC2). */
export function initialHistoryDate(today: string, firstOpenDate: string): string {
  return firstOpenDate >= today ? today : addDays(today, -1);
}

/** Kẹp date vào [minDate, maxDate]; khi minDate > maxDate thì trả maxDate. */
export function clampHistoryDate(date: string, minDate: string, maxDate: string): string {
  if (minDate > maxDate) return maxDate;
  if (date < minDate) return minDate;
  if (date > maxDate) return maxDate;
  return date;
}

export function canStepPrev(current: string, minDate: string): boolean {
  return current > minDate;
}

export function canStepNext(current: string, maxDate: string): boolean {
  return current < maxDate;
}

export function stepHistoryDate(
  current: string,
  delta: number,
  minDate: string,
  maxDate: string,
): string {
  return clampHistoryDate(addDays(current, delta), minDate, maxDate);
}

export function summarizeDay(transactions: readonly Transaction[]): DaySummary {
  let totalExpense = 0;
  let totalIncome = 0;
  for (const item of transactions) {
    if (item.deletedAt !== null) continue;
    if (item.type === 'EXPENSE') totalExpense += item.amount;
    else if (item.type === 'INCOME') totalIncome += item.amount;
  }
  return { totalExpense, totalIncome };
}

/** "Chi −215.000đ · Thu +0đ" (chi = 0 → "Chi 0đ"; thu luôn có dấu '+'). */
export function formatDaySummary(summary: DaySummary): string {
  const expenseText =
    summary.totalExpense > 0 ? formatMoney(summary.totalExpense, 'minus') : formatMoney(0);
  const incomeText = formatMoney(summary.totalIncome, 'plus');
  return `Chi ${expenseText} · Thu ${incomeText}`;
}

/** Lưới lịch tháng 'YYYY-MM', tuần bắt đầu Thứ Hai (BR-05), mỗi tuần đúng 7 ô. */
export function monthCalendarGrid(
  month: string,
  minDate: string,
  maxDate: string,
): CalendarCell[][] {
  const weekday = new Date(`${month}-01T00:00:00.000Z`).getUTCDay(); // 0 = Chủ Nhật
  const cells: CalendarCell[] = [];
  const empty = (): CalendarCell => ({ date: null, day: null, disabled: true });

  for (let i = 0; i < (weekday + 6) % 7; i += 1) cells.push(empty());
  for (let day = 1; day <= daysInMonth(month); day += 1) {
    const date = `${month}-${String(day).padStart(2, '0')}`;
    cells.push({ date, day, disabled: date < minDate || date > maxDate });
  }
  while (cells.length % 7 !== 0) cells.push(empty());

  const weeks: CalendarCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function canStepPrevMonth(month: string, minDate: string): boolean {
  return month > monthOf(minDate);
}

export function canStepNextMonth(month: string, maxDate: string): boolean {
  return month < monthOf(maxDate);
}
