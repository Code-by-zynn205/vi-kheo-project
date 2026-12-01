import { clampNote } from '@/logic/amountInput';
import type { CategoryId, Transaction, TransactionType } from '@/types';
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
}

export async function saveTransaction(t: Transaction): Promise<void> {
  // SQLite INTEGER vẫn nhận số lẻ nếu giá trị thỏa CHECK khoảng tiền.
  if (!Number.isInteger(t.amount)) throw new RangeError('Số tiền phải là số nguyên VND.');

  await getDb().runAsync(
    `INSERT INTO transactions
      (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [t.id, t.type, t.amount, t.categoryId, t.note ?? null, t.date, t.createdAt, t.updatedAt, t.deletedAt],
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
    `SELECT id, type, amount, category_id, note, date, created_at, updated_at, deleted_at
     FROM transactions
     WHERE deleted_at IS NULL AND date BETWEEN ? AND ?
     ORDER BY created_at DESC, rowid DESC`,
    [fromDate, toDate],
  );

  return rows.map(toTransaction);
}

/** US06: đọc theo id, KHÔNG lọc xoá mềm để caller phân biệt khoản đã xoá (`deletedAt !== null`). */
export async function getTransaction(id: string): Promise<Transaction | null> {
  const row = await getDb().getFirstAsync<TransactionRow>(
    `SELECT id, type, amount, category_id, note, date, created_at, updated_at, deleted_at
     FROM transactions WHERE id = ?`,
    [id],
  );
  return row ? toTransaction(row) : null;
}

/** US06 (BR-11, Q7): chỉ ghi amount, category_id, note, updated_at; không bao giờ đổi type, date, created_at. */
export async function updateTransaction(t: Transaction, now: Date = new Date()): Promise<void> {
  if (!Number.isInteger(t.amount)) throw new RangeError('Số tiền phải là số nguyên VND.');

  const note = clampNote(t.note?.trim() ?? '').trimEnd() || null;
  await getDb().runAsync(
    `UPDATE transactions
     SET amount = ?,
         category_id = CASE WHEN type = 'INCOME' THEN NULL ELSE ? END,
         note = ?,
         updated_at = ?
     WHERE id = ? AND deleted_at IS NULL`,
    [t.amount, t.categoryId, note, now.toISOString(), t.id],
  );
}

/** US06 (BR-90, Q6): xoá mềm; gọi lại trên khoản đã xoá là no-op, giữ nguyên `deleted_at` cũ. */
export async function deleteTransaction(id: string, now: Date = new Date()): Promise<void> {
  const iso = now.toISOString();
  await getDb().runAsync(
    'UPDATE transactions SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL',
    [iso, iso, id],
  );
}

/** US06 (AC7): hoàn tác xoá mềm; giữ nguyên created_at và rowid nên khoản về đúng vị trí cũ trong danh sách. */
export async function restoreTransaction(id: string, now: Date = new Date()): Promise<void> {
  await getDb().runAsync(
    'UPDATE transactions SET deleted_at = NULL, updated_at = ? WHERE id = ? AND deleted_at IS NOT NULL',
    [now.toISOString(), id],
  );
}

/** US21 (AC4, BR-91): xoá vĩnh viễn khoản đã xoá mềm trước `cutoffIso`; không đụng khoản đang hoạt động hay bản xoá chưa đủ hạn. Trả số dòng đã xoá. */
export async function purgeDeletedTransactions(cutoffIso: string): Promise<number> {
  const res = await getDb().runAsync(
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
  };
}
