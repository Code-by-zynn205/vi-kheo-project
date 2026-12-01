import type { Category, CategoryId, Transaction, TransactionSplit } from '@/types';
import type { DateRange } from '@/utils/date';

import { CATEGORIES, compareCategories, rollupCategoryIdToParent } from './categories';

export interface CategoryReportRow {
  categoryId: CategoryId;
  amount: number;
  percent: number;
}

export interface CategoryReport {
  total: number;
  rows: CategoryReportRow[];
}

/** US22b: các phần chia của từng khoản cha, khoá theo id khoản cha (xem `listSplitsByTransactions`). */
export type SplitsByTransactionId = Readonly<Record<string, readonly Pick<TransactionSplit, 'categoryId' | 'amount'>[]>>;

/**
 * Báo cáo chi theo danh mục trong khoảng `range` (đầu/cuối đều tính).
 * Chỉ tính khoản chi chưa xoá có danh mục; bỏ danh mục 0đ; xếp tiền giảm dần,
 * bằng nhau thì theo thứ tự CATEGORIES. Hàm thuần, không đọc đồng hồ.
 * US22a (AC3, PD3): bỏ khoản có `excludeFromReport === true`.
 * US22b (AC3, SP3): khoản `hasSplits` cộng từng phần vào danh mục của phần đó, không đếm đúp khoản cha;
 * không truyền `splitsByTxId` thì hành vi y hệt cũ (khoản chia có `categoryId = null` nên bị bỏ qua).
 * US23 (BR-43, AC4): truyền `categories` thì danh mục con cộng dồn vào danh mục cha cấp 1, và danh mục cấp 1 tự tạo /
 * đã ẩn vẫn có dòng riêng; xếp tiền giảm dần, bằng nhau thì theo `sortOrder`. Bỏ qua tham số này thì y hệt cũ.
 */
export function reportByCategory(
  transactions: readonly Transaction[],
  range: DateRange,
  splitsByTxId?: SplitsByTransactionId,
  categories?: readonly Category[],
): CategoryReport {
  const sums = new Map<CategoryId, number>();
  const keyOf = (id: CategoryId): CategoryId => (categories ? rollupCategoryIdToParent(id, categories) : id);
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
      for (const split of splitsByTxId?.[t.id] ?? []) {
        const key = keyOf(split.categoryId);
        sums.set(key, (sums.get(key) ?? 0) + split.amount);
      }
      continue;
    }
    if (t.categoryId === null) continue;
    const key = keyOf(t.categoryId);
    sums.set(key, (sums.get(key) ?? 0) + t.amount);
  }

  const rows: CategoryReportRow[] = [];
  let total = 0;
  const pushRow = (categoryId: CategoryId): void => {
    const amount = sums.get(categoryId) ?? 0;
    if (amount > 0) {
      rows.push({ categoryId, amount, percent: 0 });
      total += amount;
    }
  };
  if (categories === undefined) {
    for (const category of CATEGORIES) pushRow(category.id);
  } else {
    // Danh mục chi cấp 1 theo thứ tự hiển thị (gồm cả danh mục ẩn - AC4), rồi mã lạ (không mất tiền khỏi tổng).
    const topLevel = categories.filter((c) => c.kind === 'EXPENSE' && c.parentId === null).sort(compareCategories);
    for (const category of topLevel) pushRow(category.id);
    const known = new Set<CategoryId>(topLevel.map((c) => c.id));
    for (const id of sums.keys()) if (!known.has(id)) pushRow(id);
  }
  if (total === 0) return { total: 0, rows: [] };

  // sort ổn định: giữ thứ tự CATEGORIES (hoặc `sortOrder` khi có `categories`) khi bằng tiền.
  rows.sort((a, b) => b.amount - a.amount);
  for (const row of rows) row.percent = Math.round((row.amount * 100) / total);
  return { total, rows };
}
