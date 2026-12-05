import type { Transaction, Wallet, WalletType } from '@/types';

/**
 * US13a: hàm thuần cho đa ví. Không đọc DB, không đọc giờ máy.
 * Một nguồn chân lý cho số dư (BR-06, BR-34): số dư = tổng giao dịch chưa xoá của ví; số dư ban đầu đã nằm trong
 * đúng 1 giao dịch `ADJUSTMENT` lúc tạo ví nên KHÔNG cộng thêm `openingBalance` (không đếm 2 lần).
 */

export const DEFAULT_WALLET_ID = 'wallet_default';
export const MAX_WALLET_NAME_LENGTH = 30;
export const MAX_WALLET_AMOUNT = 999_999_999;
export const WALLET_TYPES: readonly WalletType[] = ['CASH', 'BANK', 'EWALLET', 'SAVINGS', 'OTHER'];

/** Ví seed của migration v12 / `deleteAllData` (khớp `SEED_DEFAULT_WALLET_SQL`). */
export const SEED_DEFAULT_WALLET: Wallet = {
  id: DEFAULT_WALLET_ID,
  name: 'Ví chính',
  normalizedName: 'ví chính',
  type: 'CASH',
  openingBalance: 0,
  includeInBudget: true,
  status: 'ACTIVE',
  sortOrder: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

export function normalizeWalletName(name: string): string {
  return name.trim().toLowerCase();
}

/** Mặc định tính vào ngân sách, riêng ví tiết kiệm thì không. */
export function defaultIncludeInBudget(type: WalletType): boolean {
  return type !== 'SAVINGS';
}

export function isWalletType(value: unknown): value is WalletType {
  return typeof value === 'string' && (WALLET_TYPES as readonly string[]).includes(value);
}

/** Ví của giao dịch; giao dịch cũ (v1–v11) không có `walletId` thuộc ví mặc định. */
export function walletIdOf(t: Pick<Transaction, 'walletId'>): string {
  return t.walletId ?? DEFAULT_WALLET_ID;
}

/** Ảnh hưởng có dấu của một giao dịch lên số dư ví của nó. */
export function signedWalletEffect(t: Transaction): number {
  switch (t.type) {
    case 'INCOME':
    case 'TRANSFER_IN':
      return t.amount;
    case 'EXPENSE':
    case 'TRANSFER_OUT':
      return -t.amount;
    case 'ADJUSTMENT':
      return t.signedDelta ?? t.amount;
    default:
      return 0;
  }
}

/** Số dư ví = tổng mọi giao dịch chưa xoá của ví (có thể âm — BR-34). */
export function computeWalletBalance(walletId: string, transactions: readonly Transaction[]): number {
  let balance = 0;
  for (const t of transactions) {
    if (t.deletedAt === null && walletIdOf(t) === walletId) balance += signedWalletEffect(t);
  }
  return balance;
}

export function computeAllWalletBalances(
  wallets: readonly Wallet[],
  transactions: readonly Transaction[],
): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const w of wallets) balances[w.id] = 0;
  for (const t of transactions) {
    if (t.deletedAt !== null) continue;
    const id = walletIdOf(t);
    if (id in balances) balances[id] += signedWalletEffect(t);
  }
  return balances;
}

/** Tổng số dư các ví đang hoạt động và tính vào ngân sách. */
export function computeTotalBudgetAssets(wallets: readonly Wallet[], transactions: readonly Transaction[]): number {
  const counted = wallets.filter((w) => w.status === 'ACTIVE' && w.includeInBudget);
  const balances = computeAllWalletBalances(counted, transactions);
  return counted.reduce((sum, w) => sum + balances[w.id], 0);
}

/** Id các ví tính vào ngân sách, KỂ CẢ ví đã lưu trữ để giao dịch quá khứ của ví đó vẫn tính đúng. */
export function getBudgetWalletIdSet(wallets: readonly Wallet[]): ReadonlySet<string> {
  return new Set(wallets.filter((w) => w.includeInBudget).map((w) => w.id));
}

/** `true` khi danh sách chỉ có đúng ví seed nguyên bản (để file/checksum sao lưu v1–v11 không đổi). */
export function isPristineDefaultWallets(wallets: readonly Wallet[]): boolean {
  if (wallets.length !== 1) return false;
  const w = wallets[0];
  const seed = SEED_DEFAULT_WALLET;
  return (
    w.id === seed.id &&
    w.name === seed.name &&
    w.normalizedName === seed.normalizedName &&
    w.type === seed.type &&
    w.openingBalance === seed.openingBalance &&
    w.includeInBudget === seed.includeInBudget &&
    w.status === seed.status &&
    w.sortOrder === seed.sortOrder
  );
}
