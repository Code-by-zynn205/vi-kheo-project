import type { Category, CategoryBudget, CategoryBudgetStatus, CategoryId, Transaction } from '@/types';
import { daysInMonth, previousMonth } from '@/utils/date';

import { buildCategoryTree } from './categories';
import { reportByCategory, type SplitsByTransactionId } from './reportByCategory';

/**
 * US14 (E04 R2.2): hạn mức từng danh mục chi cấp 1 theo tháng. Hàm thuần, không đọc DB, không đọc đồng hồ.
 * Mọi số tiền là số nguyên VND.
 */

export const MIN_CATEGORY_BUDGET = 1_000;
export const MAX_CATEGORY_BUDGET = 99_999_999;
export const DEFAULT_ALERT_AT_PERCENT = 70;
export const MIN_ALERT_AT_PERCENT = 50;
export const MAX_ALERT_AT_PERCENT = 100;
/** Ngưỡng cảnh báo cho phép chọn trong `CategoryBudgetSheet`. */
export const ALERT_AT_PERCENT_OPTIONS: readonly number[] = [50, 70, 80, 90, 100];

/** Số nguyên VND trong `1_000..99_999_999`. */
export function validateCategoryBudgetAmount(amount: number): boolean {
  return Number.isInteger(amount) && amount >= MIN_CATEGORY_BUDGET && amount <= MAX_CATEGORY_BUDGET;
}

/** Số nguyên trong `50..100`. */
export function validateAlertAtPercent(percent: number): boolean {
  return Number.isInteger(percent) && percent >= MIN_ALERT_AT_PERCENT && percent <= MAX_ALERT_AT_PERCENT;
}

export interface EffectiveCategoryLimit {
  effectiveLimit: number;
  carryOver: number;
}

/**
 * BR-27: chỉ chuyển phần DƯ DƯƠNG của tháng trước (khi tháng trước bật `CARRY_LEFTOVER`);
 * chi lố tháng trước không bị trừ sang tháng này.
 */
export function computeEffectiveCategoryLimit(
  currentBudget: CategoryBudget,
  prevMonthBudget: CategoryBudget | null,
  prevMonthSpent: number,
): EffectiveCategoryLimit {
  const carryOver =
    prevMonthBudget !== null && prevMonthBudget.rolloverPolicy === 'CARRY_LEFTOVER'
      ? Math.max(0, prevMonthBudget.amount - prevMonthSpent)
      : 0;
  return { effectiveLimit: currentBudget.amount + carryOver, carryOver };
}

export interface CategoryBudgetProgress extends EffectiveCategoryLimit {
  spent: number;
  percent: number;
  remaining: number; // Có thể âm khi vượt mức.
  overAmount: number; // >= 0.
  status: CategoryBudgetStatus;
}

export interface CategoryBudgetProgressInput {
  budget: CategoryBudget;
  spent: number;
  prevMonthBudget: CategoryBudget | null;
  prevMonthSpent: number;
}

/** `spent > effectiveLimit` → OVER; chạm ngưỡng `alertAtPercent` → WARNING; còn lại SAFE. */
export function computeCategoryBudgetProgress(input: CategoryBudgetProgressInput): CategoryBudgetProgress {
  const { budget, spent, prevMonthBudget, prevMonthSpent } = input;
  const { effectiveLimit, carryOver } = computeEffectiveCategoryLimit(budget, prevMonthBudget, prevMonthSpent);
  const status: CategoryBudgetStatus =
    spent > effectiveLimit ? 'OVER' : spent * 100 >= effectiveLimit * budget.alertAtPercent ? 'WARNING' : 'SAFE';
  return {
    effectiveLimit,
    carryOver,
    spent,
    percent: Math.round((spent * 100) / effectiveLimit),
    remaining: effectiveLimit - spent,
    overAmount: Math.max(0, spent - effectiveLimit),
    status,
  };
}

export interface CategoryBudgetsExceedMonthly {
  totalCategoryBudgets: number;
  exceeds: boolean;
}

/** BR-26: tổng hạn mức danh mục lớn hơn ngân sách tháng thì cảnh báo, không chặn lưu. */
export function checkCategoryBudgetsExceedMonthly(
  budgets: readonly CategoryBudget[],
  monthlyBudgetAmount: number | null,
): CategoryBudgetsExceedMonthly {
  const totalCategoryBudgets = budgets.reduce((sum, b) => sum + b.amount, 0);
  return {
    totalCategoryBudgets,
    exceeds: monthlyBudgetAmount !== null && totalCategoryBudgets > monthlyBudgetAmount,
  };
}

export interface CategoryBudgetRow extends CategoryBudgetProgress {
  category: Category;
  budget: CategoryBudget;
}

export interface CategoryBudgetRowsInput {
  month: string; // YYYY-MM
  categories: readonly Category[];
  currentBudgets: readonly CategoryBudget[];
  prevBudgets: readonly CategoryBudget[]; // Hạn mức của tháng liền trước.
  currentMonthTransactions: readonly Transaction[];
  currentMonthSplits?: SplitsByTransactionId;
  prevMonthTransactions: readonly Transaction[];
  prevMonthSplits?: SplitsByTransactionId;
}

export interface CategoryBudgetRows {
  budgetedRows: CategoryBudgetRow[];
  unbudgetedCategories: Category[];
  totalCategoryBudgets: number;
}

function spentByCategory(
  month: string,
  transactions: readonly Transaction[],
  splits: SplitsByTransactionId | undefined,
  categories: readonly Category[],
): Map<CategoryId, number> {
  const range = { from: `${month}-01`, to: `${month}-${String(daysInMonth(month)).padStart(2, '0')}` };
  const report = reportByCategory(transactions, range, splits, categories);
  return new Map(report.rows.map((row) => [row.categoryId, row.amount]));
}

/**
 * Dòng hạn mức cho từng danh mục chi cấp 1: `spent` cộng dồn danh mục con (BR-43) cho cả tháng này và tháng trước.
 * Hiện danh mục đang hiện, cộng thêm danh mục ẩn nếu tháng đó đang có hạn mức; xếp theo thứ tự danh mục.
 */
export function computeCategoryBudgetRows(input: CategoryBudgetRowsInput): CategoryBudgetRows {
  const { month, categories, currentBudgets, prevBudgets } = input;
  const spent = spentByCategory(month, input.currentMonthTransactions, input.currentMonthSplits, categories);
  const prevSpent = spentByCategory(
    previousMonth(month),
    input.prevMonthTransactions,
    input.prevMonthSplits,
    categories,
  );
  const budgetOf = new Map(currentBudgets.map((b) => [b.categoryId, b]));
  const prevBudgetOf = new Map(prevBudgets.map((b) => [b.categoryId, b]));

  const budgetedRows: CategoryBudgetRow[] = [];
  const unbudgetedCategories: Category[] = [];
  let totalCategoryBudgets = 0;
  for (const { parent } of buildCategoryTree(categories, 'EXPENSE', { includeHidden: true })) {
    const budget = budgetOf.get(parent.id);
    if (budget === undefined) {
      if (!parent.hidden) unbudgetedCategories.push(parent);
      continue;
    }
    totalCategoryBudgets += budget.amount;
    budgetedRows.push({
      category: parent,
      budget,
      ...computeCategoryBudgetProgress({
        budget,
        spent: spent.get(parent.id) ?? 0,
        prevMonthBudget: prevBudgetOf.get(parent.id) ?? null,
        prevMonthSpent: prevSpent.get(parent.id) ?? 0,
      }),
    });
  }
  return { budgetedRows, unbudgetedCategories, totalCategoryBudgets };
}
