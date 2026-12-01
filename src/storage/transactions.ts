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

  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    amount: row.amount,
    categoryId: row.category_id,
    ...(row.note === null ? {} : { note: row.note }),
    date: row.date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  }));
}
