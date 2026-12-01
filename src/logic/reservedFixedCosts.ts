import type { RecurringOccurrence, RecurringRule } from '@/types';
import { listRuleDatesInMonth } from './recurring';

/** US09b (BR-25, công thức 10.2): hàm thuần tính số tiền dành sẵn cho khoản chi cố định trong tháng. */

export interface ReservedFixedCostsResult {
  /** Tổng tiền còn phải dành sẵn: kỳ `PENDING` + kỳ tương lai chưa phát sinh. */
  total: number;
  /** Số khoản cố định chưa chi (cộng vào `total`). */
  count: number;
  /**
   * Id giao dịch của các kỳ cố định đã `POSTED` trong tháng. `computeDailyAllowance` chỉ áp dụng với khoản có
   * `date === today` để không trừ 2 lần và hạn mức không nhảy trong ngày đóng tiền (TC22).
   */
  postedTodayFixedTxIds: ReadonlySet<string>;
}

export interface ComputeReservedFixedCostsInput {
  month: string; // YYYY-MM
  rules: readonly RecurringRule[];
  occurrences: readonly RecurringOccurrence[];
}

export function computeReservedFixedCosts(input: ComputeReservedFixedCostsInput): ReservedFixedCostsResult {
  const { month, rules, occurrences } = input;
  const prefix = `${month}-`;
  const postedTxIds = new Set<string>();
  let total = 0;
  let count = 0;

  for (const rule of rules) {
    if (rule.type !== 'EXPENSE' || !rule.isFixedCost || rule.status !== 'ACTIVE') continue;

    const existingDates = new Set<string>();
    for (const occ of occurrences) {
      if (occ.ruleId !== rule.id || !occ.dueDate.startsWith(prefix)) continue;
      existingDates.add(occ.dueDate);
      if (occ.status === 'PENDING') {
        total += occ.expectedAmount;
        count += 1;
      } else if (occ.status === 'POSTED' && occ.transactionId) {
        postedTxIds.add(occ.transactionId);
      }
      // SKIPPED: không dành sẵn nữa (AC4).
    }

    for (const dueDate of listRuleDatesInMonth(rule, month)) {
      if (existingDates.has(dueDate)) continue;
      total += rule.amount;
      count += 1;
    }
  }

  return { total, count, postedTodayFixedTxIds: postedTxIds };
}
