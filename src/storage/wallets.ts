import { WalletError } from '@/logic/transfers';
import {
  MAX_WALLET_AMOUNT,
  MAX_WALLET_NAME_LENGTH,
  defaultIncludeInBudget,
  isWalletType,
  normalizeWalletName,
} from '@/logic/wallets';
import type { Transaction, Wallet, WalletStatus, WalletType } from '@/types';
import { toLocalDate } from '@/utils/date';
import { getDb } from './db';
import { runExclusiveTransaction, saveTransaction } from './transactions';
import { assertActiveWallet, insertTransferPair, readWalletBalance, type WalletDeps } from './transfers';

/**
 * US13a: lớp lưu trữ ví (E02). Số dư KHÔNG lưu cứng: ví có số dư ban đầu > 0 được ghi đúng 1 giao dịch
 * `ADJUSTMENT` lúc tạo, và số dư luôn tính lại từ giao dịch (BR-06, BR-34). Mọi thao tác ghi nhiều bảng chạy
 * nguyên tử trong `runExclusiveTransaction`.
 */

function randomUUID(): string {
  return (require('expo-crypto') as typeof import('expo-crypto')).randomUUID();
}

export const OPENING_BALANCE_NOTE = 'Số dư ban đầu';

export interface WalletRow {
  id: string;
  name: string;
  normalized_name: string;
  type: WalletType;
  opening_balance: number;
  include_in_budget: number;
  status: WalletStatus;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export const WALLET_COLUMNS =
  'id, name, normalized_name, type, opening_balance, include_in_budget, status, sort_order, created_at, updated_at';

export function toWallet(row: WalletRow): Wallet {
  return {
    id: row.id,
    name: row.name,
    normalizedName: row.normalized_name,
    type: row.type,
    openingBalance: row.opening_balance,
    includeInBudget: row.include_in_budget === 1,
    status: row.status,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const ORDER_BY = "ORDER BY CASE status WHEN 'ACTIVE' THEN 0 ELSE 1 END, sort_order ASC, created_at ASC, id ASC";

/** Ví đang hoạt động (mặc định) hoặc mọi ví; ví đang hoạt động đứng trước, rồi theo `sortOrder`. */
export async function listWallets(options: { includeArchived?: boolean } = {}): Promise<Wallet[]> {
  const where = options.includeArchived ? '' : "WHERE status = 'ACTIVE'";
  const rows = await getDb().getAllAsync<WalletRow>(`SELECT ${WALLET_COLUMNS} FROM wallets ${where} ${ORDER_BY}`);
  return rows.map(toWallet);
}

export async function getWallet(id: string): Promise<Wallet | null> {
  const row = await getDb().getFirstAsync<WalletRow>(`SELECT ${WALLET_COLUMNS} FROM wallets WHERE id = ?`, [id]);
  return row ? toWallet(row) : null;
}

/** Tên đã trim, 1..30 ký tự (đếm theo ký tự Unicode). */
function cleanName(name: string): string {
  const trimmed = name.trim();
  const length = Array.from(trimmed).length;
  if (length < 1 || length > MAX_WALLET_NAME_LENGTH) {
    throw new RangeError('Tên ví phải có từ 1 đến 30 ký tự.');
  }
  return trimmed;
}

async function assertNameFree(normalizedName: string, exceptId?: string): Promise<void> {
  const row = await getDb().getFirstAsync<{ id: string }>('SELECT id FROM wallets WHERE normalized_name = ?', [
    normalizedName,
  ]);
  if (row && row.id !== exceptId) throw new WalletError('ERR_NAME_DUPLICATE');
}

async function setDefaultWalletId(walletId: string): Promise<void> {
  const db = getDb();
  await db.runAsync('INSERT INTO settings (id) VALUES (1) ON CONFLICT(id) DO NOTHING');
  await db.runAsync('UPDATE settings SET default_wallet_id = ? WHERE id = 1', [walletId]);
}

async function currentDefaultWalletId(): Promise<string | null> {
  const row = await getDb().getFirstAsync<{ default_wallet_id: string }>(
    'SELECT default_wallet_id FROM settings WHERE id = 1',
  );
  return row?.default_wallet_id ?? null;
}

/** Ví mặc định đang trỏ vào `removedId` → chuyển sang `preferredId` (nếu có) hoặc ví đang hoạt động đầu tiên còn lại. */
async function reassignDefaultIfNeeded(removedId: string, preferredId?: string): Promise<void> {
  const current = await currentDefaultWalletId();
  if (current !== null && current !== removedId) return;
  let next = preferredId;
  if (next === undefined) {
    const row = await getDb().getFirstAsync<{ id: string }>(
      `SELECT id FROM wallets WHERE status = 'ACTIVE' AND id <> ? ${ORDER_BY} LIMIT 1`,
      [removedId],
    );
    next = row?.id;
  }
  if (next !== undefined) await setDefaultWalletId(next);
}

async function countOtherActiveWallets(id: string): Promise<number> {
  const row = await getDb().getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM wallets WHERE status = 'ACTIVE' AND id <> ?",
    [id],
  );
  return row?.n ?? 0;
}

export interface CreateWalletInput {
  name: string;
  type: WalletType;
  openingBalance?: number;
  includeInBudget?: boolean;
  setAsDefault?: boolean;
  date?: string; // Ngày của giao dịch số dư ban đầu (mặc định hôm nay theo giờ máy).
}

/**
 * Tạo ví. `openingBalance > 0` → ghi nguyên tử đúng 1 `ADJUSTMENT` (`signedDelta = +openingBalance`,
 * `note = 'Số dư ban đầu'`) để số dư chỉ có một nguồn (không đếm 2 lần).
 */
export async function createWallet(input: CreateWalletInput, deps: WalletDeps = {}): Promise<Wallet> {
  const name = cleanName(input.name);
  if (!isWalletType(input.type)) throw new RangeError('Loại ví không hợp lệ.');
  const openingBalance = input.openingBalance ?? 0;
  if (!Number.isInteger(openingBalance) || openingBalance < 0 || openingBalance > MAX_WALLET_AMOUNT) {
    throw new RangeError('Số dư ban đầu phải là số nguyên VND từ 0 đến 999.999.999.');
  }
  const now = deps.now ?? new Date();
  const newId = deps.newId ?? randomUUID;
  const iso = now.toISOString();
  const db = getDb();

  let created: Wallet | null = null;
  await runExclusiveTransaction(async () => {
    const normalizedName = normalizeWalletName(name);
    await assertNameFree(normalizedName);
    const maxOrder = await db.getFirstAsync<{ m: number | null }>('SELECT MAX(sort_order) AS m FROM wallets');
    const wallet: Wallet = {
      id: newId(),
      name,
      normalizedName,
      type: input.type,
      openingBalance,
      includeInBudget: input.includeInBudget ?? defaultIncludeInBudget(input.type),
      status: 'ACTIVE',
      sortOrder: (maxOrder?.m ?? 0) + 1,
      createdAt: iso,
      updatedAt: iso,
    };
    await db.runAsync(`INSERT INTO wallets (${WALLET_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
      wallet.id, wallet.name, wallet.normalizedName, wallet.type, wallet.openingBalance,
      Number(wallet.includeInBudget), wallet.status, wallet.sortOrder, wallet.createdAt, wallet.updatedAt,
    ]);
    if (openingBalance > 0) {
      const opening: Transaction = {
        id: newId(),
        type: 'ADJUSTMENT',
        amount: openingBalance,
        categoryId: null,
        note: OPENING_BALANCE_NOTE,
        date: input.date ?? toLocalDate(now),
        createdAt: iso,
        updatedAt: iso,
        deletedAt: null,
        walletId: wallet.id,
        signedDelta: openingBalance,
      };
      await saveTransaction(opening);
    }
    if (input.setAsDefault) await setDefaultWalletId(wallet.id);
    created = wallet;
  });
  if (created === null) throw new Error('Không tạo được ví.');
  return created;
}

export interface UpdateWalletPatch {
  name?: string;
  type?: WalletType;
  includeInBudget?: boolean;
  setAsDefault?: boolean;
}

/** Sửa tên / loại / tính ngân sách / đặt mặc định. Không bao giờ đổi `openingBalance` sau khi tạo. */
export async function updateWallet(id: string, patch: UpdateWalletPatch, deps: WalletDeps = {}): Promise<Wallet> {
  const name = patch.name === undefined ? undefined : cleanName(patch.name);
  if (patch.type !== undefined && !isWalletType(patch.type)) throw new RangeError('Loại ví không hợp lệ.');
  const iso = (deps.now ?? new Date()).toISOString();
  const db = getDb();

  let updated: Wallet | null = null;
  await runExclusiveTransaction(async () => {
    const existing = await getWallet(id);
    if (!existing) throw new WalletError('ERR_WALLET_NOT_FOUND');
    if (patch.setAsDefault && existing.status !== 'ACTIVE') throw new WalletError('ERR_WALLET_ARCHIVED');
    const normalizedName = name === undefined ? existing.normalizedName : normalizeWalletName(name);
    if (name !== undefined) await assertNameFree(normalizedName, id);
    await db.runAsync(
      `UPDATE wallets SET name = ?, normalized_name = ?, type = ?, include_in_budget = ?, updated_at = ? WHERE id = ?`,
      [
        name ?? existing.name, normalizedName, patch.type ?? existing.type,
        Number(patch.includeInBudget ?? existing.includeInBudget), iso, id,
      ],
    );
    if (patch.setAsDefault) await setDefaultWalletId(id);
    updated = await getWallet(id);
  });
  if (updated === null) throw new WalletError('ERR_WALLET_NOT_FOUND');
  return updated;
}

/**
 * BR-35, EC-18: lưu trữ ví. Không lưu trữ ví hoạt động cuối cùng (`ERR_WALLET_LAST_ACTIVE`). Ví còn số dư ≠ 0:
 * không có `transferToWalletId` → `ERR_WALLET_HAS_BALANCE`; có → chuyển toàn bộ số dư về 0 (số dư âm thì chuyển
 * ngược từ ví đích) rồi mới `ARCHIVED`, cùng một transaction. Ví mặc định bị lưu trữ → đổi sang ví đích / ví còn lại.
 * Ví đã lưu trữ: no-op.
 */
export async function archiveWallet(
  id: string,
  options: { transferToWalletId?: string; date?: string } = {},
  deps: WalletDeps = {},
): Promise<void> {
  const now = deps.now ?? new Date();
  const newId = deps.newId ?? randomUUID;
  const { transferToWalletId } = options;
  const db = getDb();

  await runExclusiveTransaction(async () => {
    const wallet = await getWallet(id);
    if (!wallet) throw new WalletError('ERR_WALLET_NOT_FOUND');
    if (wallet.status === 'ARCHIVED') return;
    if ((await countOtherActiveWallets(id)) === 0) throw new WalletError('ERR_WALLET_LAST_ACTIVE');
    if (transferToWalletId !== undefined) {
      if (transferToWalletId === id) throw new WalletError('ERR_TRANSFER_SAME_WALLET');
      await assertActiveWallet(transferToWalletId);
    }

    const balance = await readWalletBalance(id);
    if (balance !== 0) {
      if (transferToWalletId === undefined) throw new WalletError('ERR_WALLET_HAS_BALANCE');
      const amount = Math.abs(balance);
      if (amount > MAX_WALLET_AMOUNT) throw new RangeError('Số dư vượt quá 999.999.999đ, không chuyển được.');
      await insertTransferPair(
        {
          fromWalletId: balance > 0 ? id : transferToWalletId,
          toWalletId: balance > 0 ? transferToWalletId : id,
          amount,
          date: options.date ?? toLocalDate(now),
        },
        now,
        newId,
      );
    }

    await db.runAsync("UPDATE wallets SET status = 'ARCHIVED', updated_at = ? WHERE id = ?", [now.toISOString(), id]);
    await reassignDefaultIfNeeded(id, transferToWalletId);
  });
}

/**
 * BR-35: chỉ xoá được ví chưa từng có giao dịch (kể cả đã xoá mềm) → `ERR_WALLET_HAS_TRANSACTIONS` (hướng dẫn lưu
 * trữ). Không xoá ví hoạt động cuối cùng (`ERR_WALLET_LAST_ACTIVE`). Ví mặc định bị xoá → đổi sang ví còn lại.
 */
export async function deleteWallet(id: string): Promise<void> {
  const db = getDb();
  await runExclusiveTransaction(async () => {
    const wallet = await getWallet(id);
    if (!wallet) throw new WalletError('ERR_WALLET_NOT_FOUND');
    if (wallet.status === 'ACTIVE' && (await countOtherActiveWallets(id)) === 0) {
      throw new WalletError('ERR_WALLET_LAST_ACTIVE');
    }
    const used = await db.getFirstAsync<{ one: number }>(
      'SELECT 1 AS one FROM transactions WHERE wallet_id = ? LIMIT 1',
      [id],
    );
    if (used) throw new WalletError('ERR_WALLET_HAS_TRANSACTIONS');
    await db.runAsync('DELETE FROM wallets WHERE id = ?', [id]);
    await reassignDefaultIfNeeded(id);
  });
}
