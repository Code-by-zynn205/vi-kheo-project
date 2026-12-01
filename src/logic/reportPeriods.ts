import type { CategoryId, Transaction } from '@/types';
import type { SplitsByTransactionId } from './reportByCategory';
import {
  addDays,
  formatDateRange,
  formatMonthYear,
  monthOf,
  monthRange,
  previousMonth,
  weekRange,
} from '@/utils/date';
import type { DateRange } from '@/utils/date';

export type ReportPeriod = 'week' | 'month';

export interface ReportPeriodWindow {
  period: ReportPeriod;
  offset: number; // <= 0 (0 là kỳ hiện tại, -1 là kỳ trước, ...)
  range: DateRange;
  label: string; // 'Tháng 11/2026' cho tháng, '16/11 – 22/11' cho tuần
  canPrev: boolean;
  canNext: boolean;
  prevMonthRange: DateRange | null; // tháng liền trước (chỉ có khi period === 'month')
}

export interface CashflowSummary {
  totalIncome: number;
  totalExpense: number;
  net: number; // totalIncome - totalExpense (có thể âm)
  prevMonthExpense: number;
  changePercent: number | null; // null nếu prevMonthExpense <= 0
  direction: 'UP' | 'DOWN' | 'EQUAL' | null; // null nếu changePercent === null
}

const DAY_MS = 24 * 60 * 60 * 1000;

function monthIndex(month: string): number {
  return Number(month.slice(0, 4)) * 12 + (Number(month.slice(5, 7)) - 1);
}

function monthFromIndex(index: number): string {
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

function dayNumber(date: string): number {
  return Math.round(new Date(`${date}T00:00:00.000Z`).getTime() / DAY_MS);
}

/** Số bước lùi tối đa (<= 0) để còn chạm kỳ chứa `minDate`. */
function minOffsetFor(period: ReportPeriod, today: string, minDate: string): number {
  if (period === 'month') {
    return monthIndex(monthOf(minDate)) - monthIndex(monthOf(today));
  }
  const weeks = (dayNumber(weekRange(today).from) - dayNumber(weekRange(minDate).from)) / 7;
  return -Math.round(weeks);
}

function clampOffset(offset: number, minOffset: number): number {
  const whole = Number.isFinite(offset) ? Math.trunc(offset) : 0;
  return Math.min(0, Math.max(minOffset, whole)) + 0; // + 0: tránh -0
}

/**
 * Cửa sổ kỳ báo cáo ở bước `offset`, kẹp trong [minOffset, 0]: không vượt kỳ hiện tại
 * và không lùi trước kỳ chứa firstOpenDate (nếu firstOpenDate > today thì coi như today).
 */
export function resolveReportPeriod(
  period: ReportPeriod,
  offset: number,
  today: string,
  firstOpenDate: string,
): ReportPeriodWindow {
  const minDate = firstOpenDate <= today ? firstOpenDate : today;
  const minOffset = minOffsetFor(period, today, minDate);
  const clamped = clampOffset(offset, minOffset);

  if (period === 'month') {
    const targetMonth = monthFromIndex(monthIndex(monthOf(today)) + clamped);
    return {
      period,
      offset: clamped,
      range: monthRange(`${targetMonth}-01`),
      label: `Tháng ${formatMonthYear(targetMonth)}`,
      canPrev: clamped > minOffset,
      canNext: clamped < 0,
      prevMonthRange: monthRange(`${previousMonth(targetMonth)}-01`),
    };
  }

  const from = addDays(weekRange(today).from, clamped * 7);
  const range = { from, to: addDays(from, 6) };
  return {
    period,
    offset: clamped,
    range,
    label: formatDateRange(range),
    canPrev: clamped > minOffset,
    canNext: clamped < 0,
    prevMonthRange: null,
  };
}

/** Lùi/tiến `delta` kỳ từ `currentOffset`, luôn kẹp biên. */
export function stepReportPeriod(
  period: ReportPeriod,
  currentOffset: number,
  delta: number,
  today: string,
  firstOpenDate: string,
): ReportPeriodWindow {
  const base = Number.isFinite(currentOffset) ? Math.trunc(currentOffset) : 0;
  const step = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  return resolveReportPeriod(period, base + step, today, firstOpenDate);
}

function sumExpense(transactions: readonly Transaction[], range: DateRange): number {
  let total = 0;
  for (const t of transactions) {
    // US22a (AC3): khoản chi loại khỏi báo cáo không vào tổng chi của báo cáo (vẫn trừ hạn mức ngày, BR-16).
    if (
      t.type === 'EXPENSE' &&
      t.deletedAt === null &&
      t.excludeFromReport !== true &&
      t.date >= range.from &&
      t.date <= range.to
    ) {
      total += t.amount;
    }
  }
  return total;
}

/**
 * Tóm tắt Thu - Chi kỳ hiện tại và so sánh % chi tiêu với tháng liền trước.
 * Chỉ tính bản ghi deletedAt === null. Tháng trước không có chi → changePercent/direction = null.
 */
export function computeCashflowSummary(
  transactions: readonly Transaction[],
  currentRange: DateRange,
  prevMonthRange: DateRange | null,
): CashflowSummary {
  let totalIncome = 0;
  for (const t of transactions) {
    if (
      t.type === 'INCOME' &&
      t.deletedAt === null &&
      t.date >= currentRange.from &&
      t.date <= currentRange.to
    ) {
      totalIncome += t.amount;
    }
  }
  const totalExpense = sumExpense(transactions, currentRange);
  const prevMonthExpense = prevMonthRange === null ? 0 : sumExpense(transactions, prevMonthRange);
  const net = totalIncome - totalExpense;

  if (prevMonthRange === null || prevMonthExpense <= 0) {
    return { totalIncome, totalExpense, net, prevMonthExpense, changePercent: null, direction: null };
  }

  const changePercent = Math.round(((totalExpense - prevMonthExpense) * 100) / prevMonthExpense);
  const direction = changePercent > 0 ? 'UP' : changePercent < 0 ? 'DOWN' : 'EQUAL';
  return { totalIncome, totalExpense, net, prevMonthExpense, changePercent, direction };
}

/** "Tăng 20% so với tháng trước" / "Giảm 20% so với tháng trước" / "Bằng tháng trước" / null. */
export function formatExpenseComparison(summary: CashflowSummary): string | null {
  if (summary.changePercent === null || summary.direction === null) return null;
  const percent = Math.abs(summary.changePercent);
  switch (summary.direction) {
    case 'UP':
      return `Tăng ${percent}% so với tháng trước`;
    case 'DOWN':
      return `Giảm ${percent}% so với tháng trước`;
    default:
      return 'Bằng tháng trước';
  }
}

/**
 * Khoản chi chưa xoá của đúng `categoryId` trong `range`, mới ghi nhất trước (createdAt DESC).
 * US22a: bỏ khoản `excludeFromReport === true`.
 * US22b: khoản `hasSplits` khớp khi có ít nhất một phần thuộc `categoryId`; trả bản sao giữ nguyên `id` khoản cha
 * (để mở sửa được khoản cha) nhưng `categoryId` và `amount` là của phần thuộc danh mục đó (tổng các phần cùng danh mục).
 */
export function filterCategoryTransactions(
  transactions: readonly Transaction[],
  categoryId: CategoryId,
  range: DateRange,
  splitsByTxId?: SplitsByTransactionId,
): Transaction[] {
  const result: Transaction[] = [];
  for (const t of transactions) {
    if (
      t.type !== 'EXPENSE' ||
      t.deletedAt !== null ||
      t.excludeFromReport === true ||
      t.date < range.from ||
      t.date > range.to
    ) {
      continue;
    }
    if (t.hasSplits === true) {
      let part = 0;
      for (const split of splitsByTxId?.[t.id] ?? []) {
        if (split.categoryId === categoryId) part += split.amount;
      }
      if (part > 0) result.push({ ...t, categoryId, amount: part });
      continue;
    }
    if (t.categoryId === categoryId) result.push(t);
  }
  return result.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
}
