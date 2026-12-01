import type { TransactionSplitInput } from '@/types';
import { addDays } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

/** US22a + US22b: hàm thuần cho ghi quá khứ và chia nhiều danh mục. Không đọc đồng hồ, không đọc DB. */

/** BR-12, Q12: chỉ ghi lùi tối đa 60 ngày so với hôm nay. */
export const MAX_PAST_DAYS = 60;
export const MIN_SPLIT_ROWS = 2;
export const MAX_SPLIT_ROWS = 6;

export type EntryDateErrorCode = 'ERR_DATE_FUTURE' | 'ERR_DATE_TOO_OLD';
export type SplitErrorCode =
  | 'ERR_SPLIT_MIN_ROWS'
  | 'ERR_SPLIT_MAX_ROWS'
  | 'ERR_SPLIT_INVALID_AMOUNT'
  | 'ERR_SPLIT_SUM_MISMATCH';

export type EntryDateResult = { ok: true } | { ok: false; code: EntryDateErrorCode; message: string };
export type SplitsResult = { ok: true } | { ok: false; code: SplitErrorCode; message: string };

/** PD1, PD2: `today` hợp lệ, `today - 60` hợp lệ, `today + 1` và `today - 61` bị từ chối. */
export function validateEntryDate(date: string, today: string): EntryDateResult {
  if (date > today) {
    return { ok: false, code: 'ERR_DATE_FUTURE', message: 'Không ghi khoản cho ngày tương lai' };
  }
  if (date < addDays(today, -MAX_PAST_DAYS)) {
    return { ok: false, code: 'ERR_DATE_TOO_OLD', message: 'Chỉ ghi được trong 60 ngày gần nhất' };
  }
  return { ok: true };
}

/** Tháng liền sau của 'YYYY-MM-DD' hoặc 'YYYY-MM' ('2026-12-28' → '2027-01'). */
export function nextMonthOf(dateOrMonth: string): string {
  const year = Number(dateOrMonth.slice(0, 4));
  const month = Number(dateOrMonth.slice(5, 7));
  const next = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
  return `${String(next.year).padStart(4, '0')}-${String(next.month).padStart(2, '0')}`;
}

/** SP1, SP2: 2–6 dòng, mọi phần là số nguyên > 0, tổng các phần bằng đúng số tiền khoản cha. */
export function validateSplits(totalAmount: number, splits: readonly TransactionSplitInput[]): SplitsResult {
  if (splits.length < MIN_SPLIT_ROWS) {
    return { ok: false, code: 'ERR_SPLIT_MIN_ROWS', message: 'Cần chia tối thiểu 2 danh mục' };
  }
  if (splits.length > MAX_SPLIT_ROWS) {
    return { ok: false, code: 'ERR_SPLIT_MAX_ROWS', message: 'Chỉ chia tối đa 6 danh mục' };
  }
  if (splits.some((s) => !Number.isInteger(s.amount) || s.amount <= 0)) {
    return { ok: false, code: 'ERR_SPLIT_INVALID_AMOUNT', message: 'Số tiền mỗi phần phải lớn hơn 0' };
  }
  const sum = splits.reduce((acc, s) => acc + s.amount, 0);
  if (sum !== totalAmount) {
    return {
      ok: false,
      code: 'ERR_SPLIT_SUM_MISMATCH',
      message: 'Tổng các phần phải bằng ' + formatMoney(totalAmount),
    };
  }
  return { ok: true };
}
