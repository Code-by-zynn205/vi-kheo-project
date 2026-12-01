import { clampNote } from '@/logic/amountInput';
import { validateSplits } from '@/logic/entryOptions';
import type { CategoryId, Transaction, TransactionSplit, TransactionSplitInput } from '@/types';
import { getDb, type SqlDb } from './db';
import { runExclusiveTransaction, saveTransaction } from './transactions';

/**
 * US22b (E07): lớp lưu trữ các phần chia danh mục của một khoản chi.
 * Mã lỗi nghiệp vụ lấy từ `validateSplits`: `ERR_SPLIT_MIN_ROWS`, `ERR_SPLIT_MAX_ROWS`,
 * `ERR_SPLIT_INVALID_AMOUNT`, `ERR_SPLIT_SUM_MISMATCH` (ném `Error` với `message = code`).
 */

// Nạp `expo-crypto` khi cần để nạp module này không kéo theo native module (bootstrap, test màn hình).
function randomUUID(): string {
  return (require('expo-crypto') as typeof import('expo-crypto')).randomUUID();
}

/** Số tham số `IN (?, ...)` tối đa mỗi truy vấn (SQLite mặc định cho phép 999). */
const IN_CHUNK_SIZE = 500;

interface SplitRow {
  id: string;
  transaction_id: string;
  category_id: CategoryId;
  amount: number;
  note: string | null;
}

const SPLIT_COLUMNS = 'id, transaction_id, category_id, amount, note';

function toSplit(row: SplitRow): TransactionSplit {
  return {
    id: row.id,
    transactionId: row.transaction_id,
    categoryId: row.category_id,
    amount: row.amount,
    ...(row.note === null ? {} : { note: row.note }),
  };
}

/** Kiểm khoản chi + các phần chia; ném `Error(code)` (code của `validateSplits`) khi sai. */
function assertSplittable(tx: Transaction, splits: readonly TransactionSplitInput[]): void {
  if (tx.type !== 'EXPENSE') throw new RangeError('Chỉ khoản chi mới chia được nhiều danh mục.');
  if (!Number.isInteger(tx.amount)) throw new RangeError('Số tiền phải là số nguyên VND.');
  const check = validateSplits(tx.amount, splits);
  if (!check.ok) throw Object.assign(new Error(check.code), { code: check.code, userMessage: check.message });
}

async function insertSplits(
  db: SqlDb,
  transactionId: string,
  splits: readonly TransactionSplitInput[],
  newId: () => string,
): Promise<void> {
  for (const split of splits) {
    const note = clampNote(split.note?.trim() ?? '').trimEnd() || null;
    await db.runAsync(
      'INSERT INTO transaction_splits (id, transaction_id, category_id, amount, note) VALUES (?, ?, ?, ?, ?)',
      [newId(), transactionId, split.categoryId, split.amount, note],
    );
  }
}

/**
 * AC2, SP4: ghi 1 dòng `transactions` (`has_splits = 1`, `category_id = NULL`) và N dòng `transaction_splits`
 * nguyên tử; lỗi giữa chừng rollback cả hai bảng.
 */
export async function saveTransactionWithSplits(
  tx: Transaction,
  splits: readonly TransactionSplitInput[],
  newId: () => string = randomUUID,
): Promise<void> {
  assertSplittable(tx, splits);
  const parent: Transaction = { ...tx, categoryId: null, hasSplits: true };

  await runExclusiveTransaction(async () => {
    await saveTransaction(parent);
    await insertSplits(getDb(), parent.id, splits, newId);
  });
}

/**
 * Sửa khoản chi cùng các phần chia, nguyên tử. `splits` là mảng → khoản được chia (thay toàn bộ phần cũ);
 * `splits = null` → bỏ chia (xoá phần cũ, `tx.categoryId` phải có với khoản chi).
 * Như `updateTransaction`, không bao giờ đổi `type`, `date`, `created_at` (BR-11). Khoản không tồn tại / đã xoá mềm: no-op.
 */
export async function updateTransactionWithSplits(
  tx: Transaction,
  splits: readonly TransactionSplitInput[] | null,
  now: Date = new Date(),
  newId: () => string = randomUUID,
): Promise<void> {
  if (!Number.isInteger(tx.amount)) throw new RangeError('Số tiền phải là số nguyên VND.');
  if (splits !== null) assertSplittable(tx, splits);
  else if (tx.type === 'EXPENSE' && tx.categoryId === null) {
    throw new RangeError('Khoản chi bỏ chia danh mục cần có danh mục.');
  }

  const note = clampNote(tx.note?.trim() ?? '').trimEnd() || null;
  const hasSplits = splits !== null;

  await runExclusiveTransaction(async () => {
    const db = getDb();
    const res = await db.runAsync(
      `UPDATE transactions
       SET amount = ?,
           category_id = ?,
           note = ?,
           exclude_from_report = ?,
           budget_month = ?,
           has_splits = ?,
           updated_at = ?
       WHERE id = ? AND deleted_at IS NULL`,
      [
        tx.amount,
        tx.type === 'INCOME' || hasSplits ? null : tx.categoryId,
        note,
        Number(tx.excludeFromReport === true),
        tx.type === 'INCOME' ? tx.budgetMonth ?? null : null,
        Number(hasSplits),
        now.toISOString(),
        tx.id,
      ],
    );
    if (res.changes === 0) return;
    await db.runAsync('DELETE FROM transaction_splits WHERE transaction_id = ?', [tx.id]);
    if (splits !== null) await insertSplits(db, tx.id, splits, newId);
  });
}

export async function getTransactionSplits(transactionId: string): Promise<TransactionSplit[]> {
  const rows = await getDb().getAllAsync<SplitRow>(
    `SELECT ${SPLIT_COLUMNS} FROM transaction_splits WHERE transaction_id = ? ORDER BY rowid ASC`,
    [transactionId],
  );
  return rows.map(toSplit);
}

/** Các phần chia của nhiều khoản; mảng rỗng → `{}` không truy vấn; chia lô `IN` tối đa 500 phần tử. */
export async function listSplitsByTransactions(
  transactionIds: readonly string[],
): Promise<Record<string, TransactionSplit[]>> {
  const result: Record<string, TransactionSplit[]> = {};
  const ids = [...new Set(transactionIds)];
  for (let i = 0; i < ids.length; i += IN_CHUNK_SIZE) {
    const chunk = ids.slice(i, i + IN_CHUNK_SIZE);
    const rows = await getDb().getAllAsync<SplitRow>(
      `SELECT ${SPLIT_COLUMNS} FROM transaction_splits
       WHERE transaction_id IN (${chunk.map(() => '?').join(', ')}) ORDER BY rowid ASC`,
      chunk,
    );
    for (const row of rows) (result[row.transaction_id] ??= []).push(toSplit(row));
  }
  return result;
}
