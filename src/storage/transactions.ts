import { clampNote } from '@/logic/amountInput';
import type { CategoryId, Transaction, TransactionSource, TransactionType } from '@/types';
import { daysInMonth } from '@/utils/date';
import { getDb } from './db';

interface TransactionRow {
  id: string;
  type: TransactionType;
  amount: number;
  category_id: CategoryId | null;
  note: string | null;
  date: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  source: TransactionSource;
  recurring_occurrence_id: string | null;
  exclude_from_report: number;
  budget_month: string | null;
  has_splits: number;
}

const SELECT_COLUMNS =
  'id, type, amount, category_id, note, date, created_at, updated_at, deleted_at, source, recurring_occurrence_id, ' +
  'exclude_from_report, budget_month, has_splits';

export async function saveTransaction(t: Transaction): Promise<void> {
  // SQLite INTEGER vẫn nhận số lẻ nếu giá trị thỏa CHECK khoảng tiền.
  if (!Number.isInteger(t.amount)) throw new RangeError('Số tiền phải là số nguyên VND.');

  await getDb().runAsync(
    `INSERT INTO transactions
      (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at, source, recurring_occurrence_id,
       exclude_from_report, budget_month, has_splits)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      t.id, t.type, t.amount, t.categoryId, t.note ?? null, t.date, t.createdAt, t.updatedAt, t.deletedAt,
      t.source ?? 'MANUAL', t.recurringOccurrenceId ?? null,
      Number(t.excludeFromReport === true), t.budgetMonth ?? null, Number(t.hasSplits === true),
    ],
  );
}

// US19 (BR-126): chỉ đọc cột `date`, không bao giờ đọc số tiền, danh mục hay ghi chú.
export async function listEntryDates(fromDate: string, toDate: string): Promise<string[]> {
  const rows = await getDb().getAllAsync<{ date: string }>(
    `SELECT DISTINCT date FROM transactions WHERE deleted_at IS NULL AND date BETWEEN ? AND ? ORDER BY date ASC`,
    [fromDate, toDate],
  );
  return rows.map((row) => row.date);
}

/** US05 (AC6): đếm mọi khoản đã tạo, kể cả đã xoá mềm, để lời mời bật nhắc không lặp lại sau khi xoá. */
export async function countAllTransactions(): Promise<number> {
  const row = await getDb().getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM transactions');
  return row?.count ?? 0;
}

export async function listTransactions(fromDate: string, toDate: string): Promise<Transaction[]> {
  const rows = await getDb().getAllAsync<TransactionRow>(
    `SELECT ${SELECT_COLUMNS}
     FROM transactions
     WHERE deleted_at IS NULL AND date BETWEEN ? AND ?
     ORDER BY created_at DESC, rowid DESC`,
    [fromDate, toDate],
  );

  return rows.map(toTransaction);
}

/**
 * US22a (AC4): khoản chưa xoá mềm của tháng `month` ('YYYY-MM') — theo `date` trong tháng, HOẶC khoản thu
 * (`INCOME`) có `budget_month = month` dù `date` rơi tháng khác (thu tháng trước tính cho tháng này).
 */
export async function listTransactionsForBudgetMonth(month: string): Promise<Transaction[]> {
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
  const rows = await getDb().getAllAsync<TransactionRow>(
    `SELECT ${SELECT_COLUMNS}
     FROM transactions
     WHERE deleted_at IS NULL
       AND ((date BETWEEN ? AND ?) OR (type = 'INCOME' AND budget_month = ?))
     ORDER BY created_at DESC, rowid DESC`,
    [monthStart, monthEnd, month],
  );

  return rows.map(toTransaction);
}

/** US06: đọc theo id, KHÔNG lọc xoá mềm để caller phân biệt khoản đã xoá (`deletedAt !== null`). */
export async function getTransaction(id: string): Promise<Transaction | null> {
  const row = await getDb().getFirstAsync<TransactionRow>(
    `SELECT ${SELECT_COLUMNS}
     FROM transactions WHERE id = ?`,
    [id],
  );
  return row ? toTransaction(row) : null;
}

/**
 * US06 (BR-11, Q7): chỉ ghi amount, category_id, note, updated_at; không bao giờ đổi type, date, created_at.
 * US22: ghi thêm `exclude_from_report` / `budget_month` khi caller truyền (vắng mặt = giữ nguyên cột); `budget_month`
 * luôn NULL với khoản chi và `category_id` luôn NULL với khoản đã chia nhiều danh mục
 * (đổi chia danh mục dùng `updateTransactionWithSplits`).
 * US23 (AC7): khoản thu chỉ giữ `category_id` khi đó là một danh mục thu (`kind = 'INCOME'`) đang có trong bảng
 * `categories`; còn lại (null, hoặc danh mục chi) vẫn là NULL như trước.
 */
export async function updateTransaction(t: Transaction, now: Date = new Date()): Promise<void> {
  if (!Number.isInteger(t.amount)) throw new RangeError('Số tiền phải là số nguyên VND.');

  const note = clampNote(t.note?.trim() ?? '').trimEnd() || null;
  await getDb().runAsync(
    `UPDATE transactions
     SET amount = ?,
         category_id = CASE
           WHEN has_splits = 1 THEN NULL
           WHEN type = 'INCOME' THEN (SELECT id FROM categories WHERE id = ? AND kind = 'INCOME')
           ELSE ?
         END,
         note = ?,
         exclude_from_report = COALESCE(?, exclude_from_report),
         budget_month = CASE WHEN type = 'EXPENSE' THEN NULL WHEN ? = 1 THEN ? ELSE budget_month END,
         updated_at = ?
     WHERE id = ? AND deleted_at IS NULL`,
    [
      t.amount, t.categoryId, t.categoryId, note,
      t.excludeFromReport === undefined ? null : Number(t.excludeFromReport),
      t.budgetMonth === undefined ? 0 : 1, t.budgetMonth ?? null,
      now.toISOString(), t.id,
    ],
  );
}

// Hàng đợi cấp module cho các transaction định kỳ: `withTransactionAsync` không lồng nhau được, nên hai thao tác
// chồng nhau (vd. xoá khoản A khi đang hoàn tác khoản B) phải chạy tuần tự.
let transactionQueue: Promise<void> = Promise.resolve();

/** Chạy `task` trong `withTransactionAsync`, tuần tự theo hàng đợi chung (không bao giờ BEGIN lồng). */
export function runExclusiveTransaction(task: () => Promise<void>): Promise<void> {
  const run = transactionQueue.then(() => getDb().withTransactionAsync(task));
  transactionQueue = run.catch(() => undefined);
  return run;
}

async function occurrenceIdOf(id: string): Promise<string | null> {
  const row = await getDb().getFirstAsync<{ recurring_occurrence_id: string | null }>(
    'SELECT recurring_occurrence_id FROM transactions WHERE id = ?',
    [id],
  );
  return row?.recurring_occurrence_id ?? null;
}

/**
 * US06 (BR-90, Q6): xoá mềm; gọi lại trên khoản đã xoá là no-op, giữ nguyên `deleted_at` cũ.
 * US09a (EC-16): khoản sinh từ kỳ định kỳ bị xoá thì kỳ đó quay về `PENDING` trong cùng một transaction.
 * Khoản thường giữ đúng một câu lệnh ghi như trước.
 */
export async function deleteTransaction(id: string, now: Date = new Date()): Promise<void> {
  const db = getDb();
  const iso = now.toISOString();
  const softDelete = 'UPDATE transactions SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL';

  if ((await occurrenceIdOf(id)) === null) {
    await db.runAsync(softDelete, [iso, iso, id]);
    return;
  }
  await runExclusiveTransaction(async () => {
    const res = await db.runAsync(softDelete, [iso, iso, id]);
    if (res.changes === 0) return;
    const occurrenceId = await occurrenceIdOf(id);
    if (occurrenceId === null) return;
    await db.runAsync(
      `UPDATE recurring_occurrences SET status = 'PENDING', transaction_id = NULL, updated_at = ?
       WHERE id = ? AND status = 'POSTED'`,
      [iso, occurrenceId],
    );
  });
}

/**
 * US06 (AC7): hoàn tác xoá mềm; giữ nguyên created_at và rowid nên khoản về đúng vị trí cũ trong danh sách.
 * US09a (EC-16): khoản định kỳ được hoàn tác thì kỳ tương ứng về lại `POSTED` (nếu vẫn `PENDING`).
 */
export async function restoreTransaction(id: string, now: Date = new Date()): Promise<void> {
  const db = getDb();
  const iso = now.toISOString();
  const restore = 'UPDATE transactions SET deleted_at = NULL, updated_at = ? WHERE id = ? AND deleted_at IS NOT NULL';

  if ((await occurrenceIdOf(id)) === null) {
    await db.runAsync(restore, [iso, id]);
    return;
  }
  await runExclusiveTransaction(async () => {
    const res = await db.runAsync(restore, [iso, id]);
    if (res.changes === 0) return;
    const occurrenceId = await occurrenceIdOf(id);
    if (occurrenceId === null) return;
    await db.runAsync(
      `UPDATE recurring_occurrences SET status = 'POSTED', transaction_id = ?, updated_at = ?
       WHERE id = ? AND status = 'PENDING'`,
      [id, iso, occurrenceId],
    );
  });
}

/** US21 (AC4, BR-91): xoá vĩnh viễn khoản đã xoá mềm trước `cutoffIso`; không đụng khoản đang hoạt động hay bản xoá chưa đủ hạn. Trả số dòng đã xoá. */
export async function purgeDeletedTransactions(cutoffIso: string): Promise<number> {
  const db = getDb();
  // US22b: xoá luôn các phần chia của khoản bị xoá vĩnh viễn (không để lại dữ liệu mồ côi).
  await db.runAsync(
    `DELETE FROM transaction_splits
     WHERE transaction_id IN (SELECT id FROM transactions WHERE deleted_at IS NOT NULL AND deleted_at < ?)`,
    [cutoffIso],
  );
  const res = await db.runAsync(
    'DELETE FROM transactions WHERE deleted_at IS NOT NULL AND deleted_at < ?',
    [cutoffIso],
  );
  return res.changes ?? 0;
}

function toTransaction(row: TransactionRow): Transaction {
  return {
    id: row.id,
    type: row.type,
    amount: row.amount,
    categoryId: row.category_id,
    ...(row.note === null ? {} : { note: row.note }),
    date: row.date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    // US09a + US15: chỉ ghi khi khác mặc định ('MANUAL' / null) để giao dịch thường giữ nguyên hình dạng cũ.
    ...(row.source && row.source !== 'MANUAL' ? { source: row.source } : {}),
    ...(row.recurring_occurrence_id === null ? {} : { recurringOccurrenceId: row.recurring_occurrence_id }),
    // US22: chỉ ghi khi khác mặc định (false / null) để giao dịch thường giữ nguyên hình dạng cũ.
    ...(row.exclude_from_report === 1 ? { excludeFromReport: true } : {}),
    ...(row.budget_month === null ? {} : { budgetMonth: row.budget_month }),
    ...(row.has_splits === 1 ? { hasSplits: true } : {}),
  };
}
