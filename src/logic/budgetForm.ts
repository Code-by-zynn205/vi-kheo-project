import type { BudgetSource, MonthlyBudget, Transaction } from '@/types';
import { addDays, daysInMonth, monthOf, toLocalDate } from '@/utils/date';
import { computeDayLimit } from './dailyAllowance';
import { sumByType } from './sums';

export interface BudgetPreviewInput {
  amount: number;
  transactions: readonly Transaction[]; // giao dịch tháng hiện tại; hàm tự bỏ deletedAt !== null
  today: string; // 'YYYY-MM-DD'
}

export interface BudgetPreviewResult {
  dayLimit: number;
  spentThisMonth: number; // tổng chi toàn tháng, tính cả hôm nay
  daysLeft: number;
}

/** COPIED_FROM_PREVIOUS chỉ khi bấm "Dùng lại số này" và số lưu vẫn bằng số gợi ý (BR-22). */
export function budgetSource(
  saved: number,
  suggested: number | null,
  usedSuggestion: boolean,
): BudgetSource {
  return usedSuggestion && suggested !== null && saved === suggested
    ? 'COPIED_FROM_PREVIOUS'
    : 'MANUAL';
}

/** Khung xem trước khi nhập ngân sách (AC1, AC8). Hàm thuần, nhận `today` làm tham số. */
export function budgetPreview(input: BudgetPreviewInput): BudgetPreviewResult {
  const { amount, transactions, today } = input;
  const month = monthOf(today);
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
  const isFirstDay = today === monthStart;

  const spentBeforeToday = isFirstDay
    ? 0
    : sumByType(transactions, 'EXPENSE', monthStart, addDays(today, -1));
  const incomeThisMonth = sumByType(transactions, 'INCOME', monthStart, monthEnd);
  const spentThisMonth = sumByType(transactions, 'EXPENSE', monthStart, monthEnd);

  const { dayLimit, daysLeft } = computeDayLimit({
    budget: amount,
    incomeThisMonth,
    spentBeforeToday,
    today,
  });

  return { dayLimit, spentThisMonth, daysLeft };
}

/** Tháng lấy tại `now` — thời điểm bấm lưu, không phải lúc mở màn (Review Focus #2). */
export function createMonthlyBudget(
  input: { amount: number; source: BudgetSource },
  now: Date,
): MonthlyBudget {
  const iso = now.toISOString();
  return {
    month: monthOf(toLocalDate(now)),
    amount: input.amount,
    source: input.source,
    createdAt: iso,
    updatedAt: iso,
  };
}
