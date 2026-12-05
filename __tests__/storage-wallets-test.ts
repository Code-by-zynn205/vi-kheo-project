import { WalletError } from '@/logic/transfers';
import { computeAllWalletBalances, computeWalletBalance } from '@/logic/wallets';
import { initStorage } from '@/storage/db';
import { getSettings, updateSettings } from '@/storage/settings';
import {
  getTransaction,
  listAllActiveTransactions,
  listTransactionsByWallet,
  saveTransaction,
  deleteTransaction,
} from '@/storage/transactions';
import {
  OPENING_BALANCE_NOTE,
  archiveWallet,
  createWallet,
  deleteWallet,
  getWallet,
  listWallets,
  updateWallet,
} from '@/storage/wallets';
import type { Transaction } from '@/types';
import { makeTestDb } from './helpers/sqljsDb';

jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));

let db: Awaited<ReturnType<typeof makeTestDb>>;
let seq = 0;
const NOW = new Date('2026-12-05T03:00:00.000Z');
const deps = (now = NOW) => ({ now, newId: () => `id-${++seq}` });

async function errorCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof WalletError) return error.code;
    throw error;
  }
  return 'NO_ERROR';
}

async function count(sql: string, params: (string | number)[] = []): Promise<number> {
  return (await db.getFirstAsync<{ c: number }>(sql, params))?.c ?? -1;
}

function expenseIn(walletId: string, amount: number, id = `e-${++seq}`): Transaction {
  return {
    id,
    type: 'EXPENSE',
    amount,
    categoryId: 'an_uong',
    date: '2026-12-05',
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    deletedAt: null,
    walletId,
  };
}

async function balanceOf(walletId: string): Promise<number> {
  return computeWalletBalance(walletId, await listAllActiveTransactions());
}

beforeEach(async () => {
  seq = 0;
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => db.close());

describe('ví mặc định (HMW1)', () => {
  test('DB mới có đúng ví seed "Ví chính" và settings.defaultWalletId = wallet_default', async () => {
    expect(await listWallets()).toEqual([
      {
        id: 'wallet_default', name: 'Ví chính', normalizedName: 'ví chính', type: 'CASH', openingBalance: 0,
        includeInBudget: true, status: 'ACTIVE', sortOrder: 1,
        createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    expect((await getSettings()).defaultWalletId).toBe('wallet_default');
  });

  test('saveTransaction không truyền walletId → ghi vào wallet_default; đọc lại không gắn walletId', async () => {
    const { walletId: _omit, ...plain } = expenseIn('x', 35_000, 'plain');
    await saveTransaction(plain);
    expect(await db.getFirstAsync('SELECT wallet_id FROM transactions WHERE id = ?', ['plain'])).toEqual({
      wallet_id: 'wallet_default',
    });
    expect(await getTransaction('plain')).toEqual(plain);
  });
});

describe('createWallet (BR-06 — không đếm 2 lần số dư ban đầu)', () => {
  test('openingBalance > 0 → ghi nguyên tử đúng 1 ADJUSTMENT +openingBalance, số dư = openingBalance', async () => {
    const wallet = await createWallet({ name: '  Vietcombank ', type: 'BANK', openingBalance: 2_500_000, date: '2026-12-01' }, deps());
    expect(wallet).toEqual({
      id: 'id-1', name: 'Vietcombank', normalizedName: 'vietcombank', type: 'BANK', openingBalance: 2_500_000,
      includeInBudget: true, status: 'ACTIVE', sortOrder: 2, createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(),
    });
    expect(await getWallet('id-1')).toEqual(wallet);
    const rows = await listTransactionsByWallet('id-1');
    expect(rows).toEqual([
      {
        id: 'id-2', type: 'ADJUSTMENT', amount: 2_500_000, categoryId: null, note: OPENING_BALANCE_NOTE, date: '2026-12-01',
        createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), deletedAt: null, walletId: 'id-1', signedDelta: 2_500_000,
      },
    ]);
    expect(OPENING_BALANCE_NOTE).toBe('Số dư ban đầu');
    expect(await balanceOf('id-1')).toBe(2_500_000);
    expect(await count("SELECT COUNT(*) AS c FROM transactions WHERE type = 'ADJUSTMENT'")).toBe(1);
  });

  test('openingBalance = 0 hoặc bỏ trống → không ghi giao dịch nào; ngày mặc định = hôm nay theo giờ máy', async () => {
    await createWallet({ name: 'MoMo', type: 'EWALLET' }, deps());
    expect(await count('SELECT COUNT(*) AS c FROM transactions')).toBe(0);
    const w = await createWallet({ name: 'ZaloPay', type: 'EWALLET', openingBalance: 10_000 }, deps(new Date('2026-12-05T18:30:00.000Z')));
    expect((await listTransactionsByWallet(w.id))[0].date).toBe('2026-12-06'); // 01:30 giờ Việt Nam
  });

  test('SAVINGS mặc định includeInBudget = false; truyền tường minh thì theo người dùng; sortOrder tăng dần', async () => {
    const save = await createWallet({ name: 'Heo đất', type: 'SAVINGS' }, deps());
    const other = await createWallet({ name: 'Quỹ lớp', type: 'OTHER', includeInBudget: false }, deps());
    const forced = await createWallet({ name: 'Tiết kiệm chi tiêu', type: 'SAVINGS', includeInBudget: true }, deps());
    expect([save.includeInBudget, other.includeInBudget, forced.includeInBudget]).toEqual([false, false, true]);
    expect([save.sortOrder, other.sortOrder, forced.sortOrder]).toEqual([2, 3, 4]);
  });

  test('setAsDefault → settings.defaultWalletId đổi trong cùng transaction', async () => {
    const w = await createWallet({ name: 'Techcombank', type: 'BANK', setAsDefault: true }, deps());
    expect((await getSettings()).defaultWalletId).toBe(w.id);
  });

  test('trùng tên (không phân biệt hoa/thường, khoảng trắng) → ERR_NAME_DUPLICATE, không ghi gì', async () => {
    expect(await errorCode(createWallet({ name: ' VÍ CHÍNH ', type: 'CASH', openingBalance: 5_000 }, deps()))).toBe(
      'ERR_NAME_DUPLICATE',
    );
    expect(await count('SELECT COUNT(*) AS c FROM wallets')).toBe(1);
    expect(await count('SELECT COUNT(*) AS c FROM transactions')).toBe(0);
  });

  test.each([
    [{ name: '   ' }],
    [{ name: 'a'.repeat(31) }],
    [{ name: 'Ví', openingBalance: -1 }],
    [{ name: 'Ví', openingBalance: 1.5 }],
    [{ name: 'Ví', openingBalance: 1_000_000_000 }],
    [{ name: 'Ví', type: 'CRYPTO' as never }],
  ])('đầu vào sai %p → RangeError, không ghi gì', async (patch) => {
    await expect(createWallet({ type: 'BANK', ...patch } as Parameters<typeof createWallet>[0], deps())).rejects.toBeInstanceOf(RangeError);
    expect(await count('SELECT COUNT(*) AS c FROM wallets')).toBe(1);
  });

  test('tên đúng 30 ký tự có dấu và số dư 999.999.999 hợp lệ', async () => {
    const name = 'Ví tiết kiệm học phí năm ba ab';
    expect(Array.from(name)).toHaveLength(30);
    const w = await createWallet({ name, type: 'SAVINGS', openingBalance: 999_999_999 }, deps());
    expect(await balanceOf(w.id)).toBe(999_999_999);
  });

  test('id mặc định dùng expo-crypto khi không truyền newId', async () => {
    const w = await createWallet({ name: 'Ví phụ', type: 'CASH', openingBalance: 1_000 });
    expect(w.id).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('listWallets / updateWallet / settings.defaultWalletId', () => {
  test('mặc định chỉ ví ACTIVE; includeArchived → ACTIVE trước, rồi ARCHIVED', async () => {
    const bank = await createWallet({ name: 'Bank', type: 'BANK' }, deps());
    const momo = await createWallet({ name: 'MoMo', type: 'EWALLET' }, deps());
    await archiveWallet(bank.id, {}, deps());
    expect((await listWallets()).map((w) => w.id)).toEqual(['wallet_default', momo.id]);
    expect((await listWallets({ includeArchived: true })).map((w) => [w.id, w.status])).toEqual([
      ['wallet_default', 'ACTIVE'], [momo.id, 'ACTIVE'], [bank.id, 'ARCHIVED'],
    ]);
  });

  test('sửa tên/loại/includeInBudget, giữ openingBalance; trùng tên → ERR_NAME_DUPLICATE; đổi hoa/thường tên mình được', async () => {
    const w = await createWallet({ name: 'Bank', type: 'BANK', openingBalance: 100_000 }, deps());
    const later = new Date('2026-12-06T00:00:00.000Z');
    const updated = await updateWallet(w.id, { name: 'Tiết kiệm', type: 'SAVINGS', includeInBudget: false }, deps(later));
    expect(updated).toMatchObject({
      name: 'Tiết kiệm', normalizedName: 'tiết kiệm', type: 'SAVINGS', includeInBudget: false, openingBalance: 100_000,
      updatedAt: later.toISOString(), createdAt: NOW.toISOString(),
    });
    expect(await errorCode(updateWallet(w.id, { name: 'ví chính' }))).toBe('ERR_NAME_DUPLICATE');
    expect((await updateWallet(w.id, { name: 'TIẾT KIỆM' })).name).toBe('TIẾT KIỆM');
    expect(await balanceOf(w.id)).toBe(100_000);
  });

  test('updateWallet: không tồn tại → ERR_WALLET_NOT_FOUND; setAsDefault ví đã lưu trữ → ERR_WALLET_ARCHIVED', async () => {
    expect(await errorCode(updateWallet('nope', { name: 'X' }))).toBe('ERR_WALLET_NOT_FOUND');
    const w = await createWallet({ name: 'Bank', type: 'BANK' }, deps());
    await archiveWallet(w.id, {}, deps());
    expect(await errorCode(updateWallet(w.id, { setAsDefault: true }))).toBe('ERR_WALLET_ARCHIVED');
    const momo = await createWallet({ name: 'MoMo', type: 'EWALLET' }, deps());
    await updateWallet(momo.id, { setAsDefault: true });
    expect((await getSettings()).defaultWalletId).toBe(momo.id);
  });

  test('updateSettings.defaultWalletId chỉ nhận ví ACTIVE; ví lạ → RangeError, không đổi DB', async () => {
    const w = await createWallet({ name: 'Bank', type: 'BANK' }, deps());
    await updateSettings({ defaultWalletId: w.id });
    expect((await getSettings()).defaultWalletId).toBe(w.id);
    await expect(updateSettings({ defaultWalletId: 'nope', reminderEnabled: true })).rejects.toBeInstanceOf(RangeError);
    expect(await getSettings()).toMatchObject({ defaultWalletId: w.id, reminderEnabled: false });
    await updateSettings({ reminderEnabled: true });
    expect((await getSettings()).defaultWalletId).toBe(w.id);
  });
});

describe('archiveWallet (BR-35, EC-18)', () => {
  test('không lưu trữ ví hoạt động cuối cùng → ERR_WALLET_LAST_ACTIVE', async () => {
    expect(await errorCode(archiveWallet('wallet_default', {}, deps()))).toBe('ERR_WALLET_LAST_ACTIVE');
    expect((await getWallet('wallet_default'))?.status).toBe('ACTIVE');
  });

  test('ví không tồn tại → ERR_WALLET_NOT_FOUND; ví đã lưu trữ → no-op', async () => {
    expect(await errorCode(archiveWallet('nope', {}, deps()))).toBe('ERR_WALLET_NOT_FOUND');
    const w = await createWallet({ name: 'Bank', type: 'BANK' }, deps());
    await archiveWallet(w.id, {}, deps());
    await expect(archiveWallet(w.id, {}, deps())).resolves.toBeUndefined();
  });

  test('số dư ≠ 0, không có ví nhận → ERR_WALLET_HAS_BALANCE, không đổi gì', async () => {
    const w = await createWallet({ name: 'Bank', type: 'BANK', openingBalance: 300_000 }, deps());
    expect(await errorCode(archiveWallet(w.id, {}, deps()))).toBe('ERR_WALLET_HAS_BALANCE');
    expect((await getWallet(w.id))?.status).toBe('ACTIVE');
  });

  test('số dư dương + ví nhận → chuyển hết về 0 rồi ARCHIVED, đổi ví mặc định sang ví nhận', async () => {
    const bank = await createWallet({ name: 'Bank', type: 'BANK', openingBalance: 300_000, setAsDefault: true }, deps());
    await saveTransaction(expenseIn(bank.id, 50_000));
    await archiveWallet(bank.id, { transferToWalletId: 'wallet_default', date: '2026-12-05' }, deps());

    expect((await getWallet(bank.id))?.status).toBe('ARCHIVED');
    expect(await balanceOf(bank.id)).toBe(0);
    expect(await balanceOf('wallet_default')).toBe(250_000);
    expect((await getSettings()).defaultWalletId).toBe('wallet_default');
    const transfers = await db.getAllAsync<{ type: string; wallet_id: string; amount: number; transfer_peer_id: string; id: string }>(
      "SELECT id, type, wallet_id, amount, transfer_peer_id FROM transactions WHERE type LIKE 'TRANSFER_%' ORDER BY type DESC",
    );
    expect(transfers).toHaveLength(2);
    const [out, inn] = transfers;
    expect(out).toMatchObject({ type: 'TRANSFER_OUT', wallet_id: bank.id, amount: 250_000, transfer_peer_id: inn.id });
    expect(inn).toMatchObject({ type: 'TRANSFER_IN', wallet_id: 'wallet_default', amount: 250_000, transfer_peer_id: out.id });
  });

  test('số dư âm + ví nhận → chuyển ngược từ ví nhận để đưa về 0', async () => {
    const momo = await createWallet({ name: 'MoMo', type: 'EWALLET' }, deps());
    await saveTransaction(expenseIn(momo.id, 40_000));
    await archiveWallet(momo.id, { transferToWalletId: 'wallet_default' }, deps());
    expect(await balanceOf(momo.id)).toBe(0);
    expect(await balanceOf('wallet_default')).toBe(-40_000);
    expect(
      await db.getFirstAsync("SELECT wallet_id FROM transactions WHERE type = 'TRANSFER_OUT'"),
    ).toEqual({ wallet_id: 'wallet_default' });
  });

  test('ví nhận = chính nó → ERR_TRANSFER_SAME_WALLET; ví nhận đã lưu trữ → ERR_WALLET_ARCHIVED; không tồn tại → NOT_FOUND', async () => {
    const a = await createWallet({ name: 'A', type: 'BANK', openingBalance: 10_000 }, deps());
    const b = await createWallet({ name: 'B', type: 'BANK' }, deps());
    await archiveWallet(b.id, {}, deps());
    expect(await errorCode(archiveWallet(a.id, { transferToWalletId: a.id }, deps()))).toBe('ERR_TRANSFER_SAME_WALLET');
    expect(await errorCode(archiveWallet(a.id, { transferToWalletId: b.id }, deps()))).toBe('ERR_WALLET_ARCHIVED');
    expect(await errorCode(archiveWallet(a.id, { transferToWalletId: 'nope' }, deps()))).toBe('ERR_WALLET_NOT_FOUND');
    expect(await count("SELECT COUNT(*) AS c FROM transactions WHERE type LIKE 'TRANSFER_%'")).toBe(0);
    expect((await getWallet(a.id))?.status).toBe('ACTIVE');
  });

  test('số dư 0 → lưu trữ không cần ví nhận; ví mặc định bị lưu trữ → chuyển sang ví ACTIVE đầu tiên còn lại', async () => {
    const momo = await createWallet({ name: 'MoMo', type: 'EWALLET' }, deps());
    await updateSettings({ defaultWalletId: momo.id });
    await archiveWallet(momo.id, {}, deps());
    expect((await getSettings()).defaultWalletId).toBe('wallet_default');
    expect(await count("SELECT COUNT(*) AS c FROM transactions")).toBe(0);
  });

  test('số dư sau lưu trữ vẫn tính đúng cho mọi ví (tổng tài sản không đổi)', async () => {
    const bank = await createWallet({ name: 'Bank', type: 'BANK', openingBalance: 1_000_000 }, deps());
    const save = await createWallet({ name: 'Heo', type: 'SAVINGS', openingBalance: 200_000 }, deps());
    await archiveWallet(save.id, { transferToWalletId: bank.id }, deps());
    const wallets = await listWallets({ includeArchived: true });
    expect(computeAllWalletBalances(wallets, await listAllActiveTransactions())).toEqual({
      wallet_default: 0, [bank.id]: 1_200_000, [save.id]: 0,
    });
  });
});

describe('deleteWallet (BR-35)', () => {
  test('ví có giao dịch (kể cả đã xoá mềm) → ERR_WALLET_HAS_TRANSACTIONS', async () => {
    const w = await createWallet({ name: 'Bank', type: 'BANK' }, deps());
    const t = expenseIn(w.id, 10_000);
    await saveTransaction(t);
    await deleteTransaction(t.id);
    expect(await errorCode(deleteWallet(w.id))).toBe('ERR_WALLET_HAS_TRANSACTIONS');
    expect(await getWallet(w.id)).not.toBeNull();
  });

  test('ví có số dư ban đầu (ADJUSTMENT) cũng không xoá được', async () => {
    const w = await createWallet({ name: 'Bank', type: 'BANK', openingBalance: 1 }, deps());
    expect(await errorCode(deleteWallet(w.id))).toBe('ERR_WALLET_HAS_TRANSACTIONS');
  });

  test('ví hoạt động cuối cùng → ERR_WALLET_LAST_ACTIVE; không tồn tại → ERR_WALLET_NOT_FOUND', async () => {
    expect(await errorCode(deleteWallet('wallet_default'))).toBe('ERR_WALLET_LAST_ACTIVE');
    expect(await errorCode(deleteWallet('nope'))).toBe('ERR_WALLET_NOT_FOUND');
  });

  test('ví trống xoá được; đang là mặc định → chuyển sang ví ACTIVE còn lại; ví đã lưu trữ trống cũng xoá được', async () => {
    const momo = await createWallet({ name: 'MoMo', type: 'EWALLET', setAsDefault: true }, deps());
    await deleteWallet(momo.id);
    expect(await getWallet(momo.id)).toBeNull();
    expect((await getSettings()).defaultWalletId).toBe('wallet_default');

    const old = await createWallet({ name: 'Cũ', type: 'OTHER' }, deps());
    await archiveWallet(old.id, {}, deps());
    await deleteWallet(old.id);
    expect(await getWallet(old.id)).toBeNull();
  });
});
