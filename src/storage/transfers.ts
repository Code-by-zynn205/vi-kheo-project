import { clampNote } from '@/logic/amountInput';
import { WalletError, computeReconcileDelta } from '@/logic/transfers';
import { DEFAULT_WALLET_ID, MAX_WALLET_AMOUNT, computeWalletBalance } from '@/logic/wallets';
import type { Transaction } from '@/types';
import { getDb } from './db';
import {
  SELECT_COLUMNS,
  deleteTransaction,
  restoreTransaction,
  runExclusiveTransaction,
  saveTransaction,
  toTransaction,
  type TransactionRow,
} from './transactions';

/**
 * US13b: chuyển tiền giữa ví (cặp `TRANSFER_OUT` + `TRANSFER_IN` trỏ chéo `transfer_peer_id`) và đối chiếu số dư
 * (`ADJUSTMENT`). Mọi thao tác ghi chạy nguyên tử trong `runExclusiveTransaction` (BR-30, EC-17).
 */

// Nạp `expo-crypto` khi cần để nạp module này không kéo theo native module (bootstrap, test màn hình).
function randomUUID(): string {
  return (require('expo-crypto') as typeof import('expo-crypto')).randomUUID();
}

export interface WalletDeps {
  now?: Date;
  newId?: () => string;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const RECONCILE_DEFAULT_NOTE = 'Đối chiếu số dư';

function cleanNote(note: string | null | undefined): string | undefined {
  return clampNote(note?.trim() ?? '').trimEnd() || undefined;
}

/** Cùng hình dạng với bản đọc lại từ DB: ví mặc định thì không gắn `walletId` (tương thích ngược). */
export function walletField(walletId: string): { walletId?: string } {
  return walletId === DEFAULT_WALLET_ID ? {} : { walletId };
}

function assertTransferAmount(amount: number): void {
  if (!Number.isInteger(amount) || amount < 1 || amount > MAX_WALLET_AMOUNT) {
    throw new RangeError('Số tiền chuyển phải là số nguyên VND từ 1 đến 999.999.999.');
  }
}

function assertDate(date: string): void {
  if (!DATE_PATTERN.test(date)) throw new RangeError('Ngày phải có dạng YYYY-MM-DD.');
}

/** Ví phải tồn tại (`ERR_WALLET_NOT_FOUND`) và đang hoạt động (`ERR_WALLET_ARCHIVED`). Gọi bên trong transaction. */
export async function assertActiveWallet(walletId: string): Promise<void> {
  const row = await getDb().getFirstAsync<{ status: string }>('SELECT status FROM wallets WHERE id = ?', [walletId]);
  if (!row) throw new WalletError('ERR_WALLET_NOT_FOUND');
  if (row.status !== 'ACTIVE') throw new WalletError('ERR_WALLET_ARCHIVED');
}

/** Số dư hiện tại của ví, tính lại từ giao dịch chưa xoá (một nguồn chân lý — `computeWalletBalance`). */
export async function readWalletBalance(walletId: string): Promise<number> {
  const rows = await getDb().getAllAsync<TransactionRow>(
    `SELECT ${SELECT_COLUMNS} FROM transactions WHERE wallet_id = ? AND deleted_at IS NULL`,
    [walletId],
  );
  return computeWalletBalance(walletId, rows.map(toTransaction));
}

export interface TransferPairInput {
  fromWalletId: string;
  toWalletId: string;
  amount: number;
  date: string;
  note?: string;
}

/**
 * Ghi cặp chuyển tiền. KHÔNG tự mở transaction: chỉ gọi bên trong `runExclusiveTransaction` (dùng chung cho
 * `createTransferAtomic` và `archiveWallet`).
 */
export async function insertTransferPair(
  input: TransferPairInput,
  now: Date,
  newId: () => string,
): Promise<{ outTx: Transaction; inTx: Transaction }> {
  const iso = now.toISOString();
  const outId = newId();
  const inId = newId();
  const note = cleanNote(input.note);
  const base = {
    amount: input.amount,
    categoryId: null,
    ...(note === undefined ? {} : { note }),
    date: input.date,
    createdAt: iso,
    updatedAt: iso,
    deletedAt: null,
  };
  const outTx: Transaction = {
    ...base, id: outId, type: 'TRANSFER_OUT', ...walletField(input.fromWalletId), transferPeerId: inId,
  };
  const inTx: Transaction = {
    ...base, id: inId, type: 'TRANSFER_IN', ...walletField(input.toWalletId), transferPeerId: outId,
  };
  await saveTransaction(outTx);
  await saveTransaction(inTx);
  return { outTx, inTx };
}

/** BR-30, BR-31: chuyển tiền nguyên tử giữa 2 ví khác nhau, cùng đang hoạt động. */
export async function createTransferAtomic(
  input: TransferPairInput,
  deps: WalletDeps = {},
): Promise<{ outTx: Transaction; inTx: Transaction }> {
  if (input.fromWalletId === input.toWalletId) throw new WalletError('ERR_TRANSFER_SAME_WALLET');
  assertTransferAmount(input.amount);
  assertDate(input.date);
  const now = deps.now ?? new Date();
  const newId = deps.newId ?? randomUUID;

  let result: { outTx: Transaction; inTx: Transaction } | undefined;
  await runExclusiveTransaction(async () => {
    await assertActiveWallet(input.fromWalletId);
    await assertActiveWallet(input.toWalletId);
    result = await insertTransferPair(input, now, newId);
  });
  if (!result) throw new Error('Không ghi được giao dịch chuyển tiền.');
  return result;
}

/**
 * EC-17: sửa số tiền / ghi chú / ngày của cả 2 dòng đối ứng trong cùng một transaction.
 * Dòng không tồn tại hoặc đã xoá mềm: no-op (như `updateTransaction`). Dòng không phải chuyển tiền: `RangeError`.
 */
export async function updateTransferAtomic(
  txId: string,
  patch: { amount?: number; note?: string | null; date?: string },
  now: Date = new Date(),
): Promise<void> {
  if (patch.amount !== undefined) assertTransferAmount(patch.amount);
  if (patch.date !== undefined) assertDate(patch.date);
  const note = patch.note === undefined ? undefined : (cleanNote(patch.note) ?? null);
  const db = getDb();
  const iso = now.toISOString();

  await runExclusiveTransaction(async () => {
    const row = await db.getFirstAsync<{ type: string; transfer_peer_id: string | null; deleted_at: string | null }>(
      'SELECT type, transfer_peer_id, deleted_at FROM transactions WHERE id = ?',
      [txId],
    );
    if (!row || row.deleted_at !== null) return;
    if ((row.type !== 'TRANSFER_OUT' && row.type !== 'TRANSFER_IN') || !row.transfer_peer_id) {
      throw new RangeError('Giao dịch không phải chuyển tiền giữa ví.');
    }
    await db.runAsync(
      `UPDATE transactions
       SET amount = COALESCE(?, amount),
           note = CASE WHEN ? = 1 THEN ? ELSE note END,
           date = COALESCE(?, date),
           updated_at = ?
       WHERE id IN (?, ?) AND deleted_at IS NULL`,
      [
        patch.amount ?? null,
        Number(note !== undefined), note ?? null,
        patch.date ?? null,
        iso, txId, row.transfer_peer_id,
      ],
    );
  });
}

/** EC-17: xoá mềm cả 2 dòng đối ứng (ủy quyền cho `deleteTransaction`, vốn đã xử lý cặp chuyển tiền). */
export function deleteTransferAtomic(txId: string, now: Date = new Date()): Promise<void> {
  return deleteTransaction(txId, now);
}

/** EC-17: khôi phục cả 2 dòng đối ứng (ủy quyền cho `restoreTransaction`). */
export function restoreTransferAtomic(txId: string, now: Date = new Date()): Promise<void> {
  return restoreTransaction(txId, now);
}

/**
 * US13b: đối chiếu số dư. `delta = actualBalance − số dư hiện tại`; `delta = 0` → `null` (không ghi gì);
 * ngược lại ghi 1 `ADJUSTMENT` (`amount = |delta|`, `signedDelta = delta`). Số dư thực tế có thể âm (BR-34).
 */
export async function reconcileWalletBalance(
  input: { walletId: string; actualBalance: number; date: string; note?: string },
  deps: WalletDeps = {},
): Promise<Transaction | null> {
  if (!Number.isInteger(input.actualBalance) || Math.abs(input.actualBalance) > MAX_WALLET_AMOUNT) {
    throw new RangeError('Số dư thực tế phải là số nguyên VND trong khoảng ±999.999.999.');
  }
  assertDate(input.date);
  const now = deps.now ?? new Date();
  const newId = deps.newId ?? randomUUID;

  let created: Transaction | null = null;
  await runExclusiveTransaction(async () => {
    await assertActiveWallet(input.walletId);
    const delta = computeReconcileDelta(await readWalletBalance(input.walletId), input.actualBalance);
    if (delta === 0) return;
    if (Math.abs(delta) > MAX_WALLET_AMOUNT) {
      throw new RangeError('Chênh lệch đối chiếu vượt quá 999.999.999đ.');
    }
    const iso = now.toISOString();
    const tx: Transaction = {
      id: newId(),
      type: 'ADJUSTMENT',
      amount: Math.abs(delta),
      categoryId: null,
      note: cleanNote(input.note) ?? RECONCILE_DEFAULT_NOTE,
      date: input.date,
      createdAt: iso,
      updatedAt: iso,
      deletedAt: null,
      ...walletField(input.walletId),
      signedDelta: delta,
    };
    await saveTransaction(tx);
    created = tx;
  });
  return created;
}
