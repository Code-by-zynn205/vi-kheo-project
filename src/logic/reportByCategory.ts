import type { CategoryId, Transaction } from '@/types';
import type { DateRange } from '@/utils/date';

import { CATEGORIES } from './categories';

export interface CategoryReportRow {
  categoryId: CategoryId;
  amount: number;
  percent: number;
}

export interface CategoryReport {
  total: number;
  rows: CategoryReportRow[];
}

/**
 * Báo cáo chi theo danh mục trong khoảng `range` (đầu/cuối đều tính).
 * Chỉ tính khoản chi chưa xoá có danh mục; bỏ danh mục 0đ; xếp tiền giảm dần,
 * bằng nhau thì theo thứ tự CATEGORIES. Hàm thuần, không đọc đồng hồ.
 */
export function reportByCategory(
  transactions: readonly Transaction[],
  range: DateRange,
): CategoryReport {
  const sums = new Map<CategoryId, number>();
  for (const t of transactions) {
    if (
      t.type !== 'EXPENSE' ||
      t.deletedAt !== null ||
      t.categoryId === null ||
      t.date < range.from ||
      t.date > range.to
    ) {
      continue;
    }
    sums.set(t.categoryId, (sums.get(t.categoryId) ?? 0) + t.amount);
  }

  const rows: CategoryReportRow[] = [];
  let total = 0;
  for (const category of CATEGORIES) {
    const amount = sums.get(category.id) ?? 0;
    if (amount > 0) {
      rows.push({ categoryId: category.id, amount, percent: 0 });
      total += amount;
    }
  }
  if (total === 0) return { total: 0, rows: [] };

  // sort ổn định: giữ thứ tự CATEGORIES khi bằng tiền.
  rows.sort((a, b) => b.amount - a.amount);
  for (const row of rows) row.percent = Math.round((row.amount * 100) / total);
  return { total, rows };
}
