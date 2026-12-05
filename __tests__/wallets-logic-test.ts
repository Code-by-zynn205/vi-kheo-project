import {
  DEFAULT_WALLET_ID,
  MAX_WALLET_AMOUNT,
  MAX_WALLET_NAME_LENGTH,
  SEED_DEFAULT_WALLET,
  computeAllWalletBalances,
  computeTotalBudgetAssets,
  computeWalletBalance,
  defaultIncludeInBudget,
  getBudgetWalletIdSet,
  isPristineDefaultWallets,
  isWalletType,
  normalizeWalletName,
  signedWalletEffect,
  walletIdOf,
} from '@/logic/wallets';
import type { Transaction, Wallet } from '@/types';

const stamp = '2026-12-05T03:00:00.000Z';
let seq = 0;

function tx(patch: Partial<Transaction> & Pick<Transaction, 'type' | 'amount'>): Transaction {
  seq += 1;
  return {
    id: `t${seq}`,
    categoryId: null,
    date: '2026-12-05',
    createdAt: stamp,
    updatedAt: stamp,
    deletedAt: null,
    ...patch,
  };
}

function wallet(patch: Partial<Wallet> & Pick<Wallet, 'id'>): Wallet {
  return {
    name: patch.id,
    normalizedName: patch.id,
    type: 'BANK',
    openingBalance: 0,
    includeInBudget: true,
    status: 'ACTIVE',
    sortOrder: 2,
    createdAt: stamp,
    updatedAt: stamp,
    ...patch,
  };
}

describe('hằng số & chuẩn hoá', () => {
  test('hằng số đúng hợp đồng SPEC-US13 §2.3', () => {
    expect(DEFAULT_WALLET_ID).toBe('wallet_default');
    expect(MAX_WALLET_NAME_LENGTH).toBe(30);
    expect(MAX_WALLET_AMOUNT).toBe(999_999_999);
  });

  test('normalizeWalletName: trim + chữ thường, giữ dấu tiếng Việt', () => {
    expect(normalizeWalletName('  Ví Chính  ')).toBe('ví chính');
    expect(normalizeWalletName('MoMo')).toBe('momo');
  });

  test('defaultIncludeInBudget: chỉ SAVINGS mặc định ngoài ngân sách', () => {
    expect(defaultIncludeInBudget('CASH')).toBe(true);
    expect(defaultIncludeInBudget('BANK')).toBe(true);
    expect(defaultIncludeInBudget('EWALLET')).toBe(true);
    expect(defaultIncludeInBudget('OTHER')).toBe(true);
    expect(defaultIncludeInBudget('SAVINGS')).toBe(false);
  });

  test('isWalletType chỉ nhận 5 loại', () => {
    expect(['CASH', 'BANK', 'EWALLET', 'SAVINGS', 'OTHER'].every(isWalletType)).toBe(true);
    expect(isWalletType('CRYPTO')).toBe(false);
    expect(isWalletType(1)).toBe(false);
  });

  test('walletIdOf: giao dịch cũ không có walletId thuộc ví mặc định', () => {
    expect(walletIdOf({})).toBe('wallet_default');
    expect(walletIdOf({ walletId: 'w2' })).toBe('w2');
  });
});

describe('computeWalletBalance (BR-06, BR-34 — không đếm 2 lần)', () => {
  test('cộng đúng 5 loại: INCOME/TRANSFER_IN +, EXPENSE/TRANSFER_OUT −, ADJUSTMENT +signedDelta', () => {
    const list = [
      tx({ type: 'ADJUSTMENT', amount: 500_000, signedDelta: 500_000, walletId: 'w1' }), // số dư ban đầu
      tx({ type: 'INCOME', amount: 2_000_000, walletId: 'w1' }),
      tx({ type: 'EXPENSE', amount: 35_000, categoryId: 'an_uong', walletId: 'w1' }),
      tx({ type: 'TRANSFER_OUT', amount: 300_000, walletId: 'w1', transferPeerId: 'x' }),
      tx({ type: 'TRANSFER_IN', amount: 100_000, walletId: 'w1', transferPeerId: 'y' }),
      tx({ type: 'ADJUSTMENT', amount: 15_000, signedDelta: -15_000, walletId: 'w1' }),
    ];
    // 500.000 + 2.000.000 − 35.000 − 300.000 + 100.000 − 15.000 = 2.250.000
    expect(computeWalletBalance('w1', list)).toBe(2_250_000);
  });

  test('ví mới có số dư ban đầu 500.000 + đúng 1 ADJUSTMENT → số dư 500.000 (không phải 1.000.000)', () => {
    const opening = tx({ type: 'ADJUSTMENT', amount: 500_000, signedDelta: 500_000, walletId: 'w1' });
    expect(computeWalletBalance('w1', [opening])).toBe(500_000);
  });

  test('bỏ khoản đã xoá mềm và giao dịch của ví khác; khoản cũ không walletId thuộc wallet_default', () => {
    const list = [
      tx({ type: 'INCOME', amount: 1_000_000 }),
      tx({ type: 'EXPENSE', amount: 200_000, categoryId: 'an_uong', deletedAt: stamp }),
      tx({ type: 'EXPENSE', amount: 50_000, categoryId: 'an_uong', walletId: 'w2' }),
    ];
    expect(computeWalletBalance('wallet_default', list)).toBe(1_000_000);
    expect(computeWalletBalance('w2', list)).toBe(-50_000);
  });

  test('số dư được phép âm (BR-34)', () => {
    expect(computeWalletBalance('w1', [tx({ type: 'EXPENSE', amount: 70_000, categoryId: 'an_uong', walletId: 'w1' })])).toBe(
      -70_000,
    );
  });

  test('ADJUSTMENT không có signedDelta → dùng amount (dương)', () => {
    expect(computeWalletBalance('w1', [tx({ type: 'ADJUSTMENT', amount: 40_000, walletId: 'w1' })])).toBe(40_000);
    expect(signedWalletEffect(tx({ type: 'ADJUSTMENT', amount: 40_000, signedDelta: null }))).toBe(40_000);
  });

  test('cặp chuyển tiền giữ nguyên tổng tài sản (BR-30)', () => {
    const list = [
      tx({ type: 'INCOME', amount: 1_000_000, walletId: 'w1' }),
      tx({ id: 'o', type: 'TRANSFER_OUT', amount: 400_000, walletId: 'w1', transferPeerId: 'i' }),
      tx({ id: 'i', type: 'TRANSFER_IN', amount: 400_000, walletId: 'w2', transferPeerId: 'o' }),
    ];
    expect(computeWalletBalance('w1', list)).toBe(600_000);
    expect(computeWalletBalance('w2', list)).toBe(400_000);
  });
});

describe('computeAllWalletBalances / computeTotalBudgetAssets / getBudgetWalletIdSet', () => {
  const wallets = [
    wallet({ id: 'wallet_default', type: 'CASH' }),
    wallet({ id: 'bank' }),
    wallet({ id: 'save', type: 'SAVINGS', includeInBudget: false }),
    wallet({ id: 'old', status: 'ARCHIVED' }),
  ];
  const list = [
    tx({ type: 'INCOME', amount: 300_000 }),
    tx({ type: 'ADJUSTMENT', amount: 2_000_000, signedDelta: 2_000_000, walletId: 'bank' }),
    tx({ type: 'ADJUSTMENT', amount: 5_000_000, signedDelta: 5_000_000, walletId: 'save' }),
    tx({ type: 'EXPENSE', amount: 80_000, categoryId: 'an_uong', walletId: 'bank' }),
    tx({ type: 'INCOME', amount: 999, walletId: 'unknown' }),
  ];

  test('số dư từng ví; ví lạ không xuất hiện; ví không giao dịch = 0', () => {
    expect(computeAllWalletBalances(wallets, list)).toEqual({
      wallet_default: 300_000,
      bank: 1_920_000,
      save: 5_000_000,
      old: 0,
    });
  });

  test('tổng tài sản tính ngân sách chỉ gồm ví ACTIVE + includeInBudget', () => {
    expect(computeTotalBudgetAssets(wallets, list)).toBe(2_220_000);
  });

  test('getBudgetWalletIdSet gồm cả ví đã lưu trữ có includeInBudget', () => {
    expect([...getBudgetWalletIdSet(wallets)].sort()).toEqual(['bank', 'old', 'wallet_default']);
  });
});

describe('isPristineDefaultWallets', () => {
  test('chỉ đúng khi có đúng 1 ví seed chưa sửa (bỏ qua mốc thời gian)', () => {
    expect(isPristineDefaultWallets([SEED_DEFAULT_WALLET])).toBe(true);
    expect(isPristineDefaultWallets([{ ...SEED_DEFAULT_WALLET, updatedAt: stamp }])).toBe(true);
    expect(isPristineDefaultWallets([])).toBe(false);
    expect(isPristineDefaultWallets([{ ...SEED_DEFAULT_WALLET, name: 'Tiền mặt', normalizedName: 'tiền mặt' }])).toBe(false);
    expect(isPristineDefaultWallets([{ ...SEED_DEFAULT_WALLET, includeInBudget: false }])).toBe(false);
    expect(isPristineDefaultWallets([SEED_DEFAULT_WALLET, wallet({ id: 'bank' })])).toBe(false);
  });
});
