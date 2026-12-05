import { WalletError } from '@/logic/transfers';
import { computeWalletBalance } from '@/logic/wallets';
import { initStorage } from '@/storage/db';
import {
  RECONCILE_DEFAULT_NOTE,
  createTransferAtomic,
  deleteTransferAtomic,
  reconcileWalletBalance,
  restoreTransferAtomic,
  updateTransferAtomic,
} from '@/storage/transfers';
import {
  deleteTransaction,
  getTransaction,
  listAllActiveTransactions,
  listTransactions,
  listTransactionsByWallet,
  restoreTransaction,
  saveTransaction,
  updateTransaction,
} from '@/storage/transactions';
import { archiveWallet, createWallet } from '@/storage/wallets';
import type { Transaction } from '@/types';
import { makeTestDb } from './helpers/sqljsDb';

jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));

let db: Awaited<ReturnType<typeof makeTestDb>>;
let seq = 0;
const NOW = new Date('2026-12-05T03:00:00.000Z');
const LATER = new Date('2026-12-05T04:00:00.000Z');
const deps = (now = NOW) => ({ now, newId: () => `id-${++seq}` });
let bankId: string;
let saveId: string;

async function errorCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof WalletError) return error.code;
    throw error;
  }
  return 'NO_ERROR';
}

async function balanceOf(walletId: string): Promise<number> {
  return computeWalletBalance(walletId, await listAllActiveTransactions());
}

async function countTransfers(): Promise<number> {
  return (await db.getFirstAsync<{ c: number }>("SELECT COUNT(*) AS c FROM transactions WHERE type LIKE 'TRANSFER_%'"))?.c ?? -1;
}

const transfer = (amount = 300_000, from = 'wallet_default', to = () => bankId) =>
  createTransferAtomic({ fromWalletId: from, toWalletId: to(), amount, date: '2026-12-05', note: '  Nạp tiền  ' }, deps());

beforeEach(async () => {
  seq = 0;
  db = await makeTestDb();
  await initStorage(db);
  bankId = (await createWallet({ name: 'Bank', type: 'BANK', openingBalance: 1_000_000, date: '2026-12-01' }, deps())).id;
  saveId = (await createWallet({ name: 'Heo đất', type: 'SAVINGS' }, deps())).id;
});

afterEach(() => db.close());

describe('createTransferAtomic (BR-30, BR-31)', () => {
  test('ghi cặp TRANSFER_OUT + TRANSFER_IN trỏ chéo; tổng tài sản không đổi', async () => {
    const { outTx, inTx } = await transfer();
    const iso = NOW.toISOString();
    expect(outTx).toEqual({
      id: outTx.id, type: 'TRANSFER_OUT', amount: 300_000, categoryId: null, note: 'Nạp tiền', date: '2026-12-05',
      createdAt: iso, updatedAt: iso, deletedAt: null, transferPeerId: inTx.id,
    });
    expect(inTx).toEqual({
      id: inTx.id, type: 'TRANSFER_IN', amount: 300_000, categoryId: null, note: 'Nạp tiền', date: '2026-12-05',
      createdAt: iso, updatedAt: iso, deletedAt: null, walletId: bankId, transferPeerId: outTx.id,
    });
    expect(await getTransaction(outTx.id)).toEqual(outTx);
    expect(await getTransaction(inTx.id)).toEqual(inTx);
    expect(await balanceOf('wallet_default')).toBe(-300_000);
    expect(await balanceOf(bankId)).toBe(1_300_000);
  });

  test('cùng một ví → ERR_TRANSFER_SAME_WALLET, không ghi gì', async () => {
    expect(await errorCode(transfer(300_000, bankId, () => bankId))).toBe('ERR_TRANSFER_SAME_WALLET');
    expect(await countTransfers()).toBe(0);
  });

  test('ví không tồn tại / đã lưu trữ → ERR_WALLET_NOT_FOUND / ERR_WALLET_ARCHIVED, không ghi gì', async () => {
    expect(await errorCode(transfer(300_000, 'wallet_default', () => 'nope'))).toBe('ERR_WALLET_NOT_FOUND');
    await archiveWallet(saveId, {}, deps());
    expect(await errorCode(transfer(300_000, saveId, () => bankId))).toBe('ERR_WALLET_ARCHIVED');
    expect(await errorCode(transfer(300_000, bankId, () => saveId))).toBe('ERR_WALLET_ARCHIVED');
    expect(await countTransfers()).toBe(0);
  });

  test.each([0, -5, 1.5, 1_000_000_000])('số tiền %p → RangeError', async (amount) => {
    await expect(transfer(amount)).rejects.toBeInstanceOf(RangeError);
    expect(await countTransfers()).toBe(0);
  });

  test('ngày sai định dạng → RangeError', async () => {
    await expect(
      createTransferAtomic({ fromWalletId: 'wallet_default', toWalletId: bankId, amount: 1, date: '05/12/2026' }),
    ).rejects.toBeInstanceOf(RangeError);
  });

  test('chuyển được tới 999.999.999đ (trần ví), số dư nguồn được âm (BR-34)', async () => {
    await transfer(999_999_999);
    expect(await balanceOf('wallet_default')).toBe(-999_999_999);
  });

  test('lỗi ở dòng thứ hai → rollback, không để lại dòng TRANSFER_OUT mồ côi', async () => {
    await saveTransaction({
      id: 'dup', type: 'EXPENSE', amount: 1_000, categoryId: 'an_uong', date: '2026-12-05',
      createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), deletedAt: null,
    });
    const ids = ['fresh-out', 'dup'];
    await expect(
      createTransferAtomic(
        { fromWalletId: 'wallet_default', toWalletId: bankId, amount: 5_000, date: '2026-12-05' },
        { now: NOW, newId: () => ids.shift() as string },
      ),
    ).rejects.toThrow();
    expect(await getTransaction('fresh-out')).toBeNull();
    expect(await countTransfers()).toBe(0);
  });
});

describe('updateTransferAtomic / updateTransaction trên cặp chuyển tiền (EC-17)', () => {
  test('updateTransferAtomic sửa amount/note/date cả 2 dòng', async () => {
    const { outTx, inTx } = await transfer();
    await updateTransferAtomic(inTx.id, { amount: 450_000, note: '  ', date: '2026-12-04' }, LATER);
    for (const id of [outTx.id, inTx.id]) {
      expect(await getTransaction(id)).toMatchObject({ amount: 450_000, date: '2026-12-04', updatedAt: LATER.toISOString() });
      expect((await getTransaction(id))?.note).toBeUndefined();
    }
    await updateTransferAtomic(outTx.id, { note: 'Trả góp' }, LATER);
    expect((await getTransaction(inTx.id))?.note).toBe('Trả góp');
    expect((await getTransaction(inTx.id))?.amount).toBe(450_000);
    expect(await balanceOf(bankId)).toBe(1_450_000);
  });

  test('updateTransferAtomic: dòng không phải chuyển tiền → RangeError; không tồn tại / đã xoá → no-op; số tiền sai → RangeError', async () => {
    const opening = (await listTransactionsByWallet(bankId))[0];
    await expect(updateTransferAtomic(opening.id, { amount: 5 })).rejects.toBeInstanceOf(RangeError);
    await expect(updateTransferAtomic('nope', { amount: 5 })).resolves.toBeUndefined();
    const { outTx } = await transfer();
    await expect(updateTransferAtomic(outTx.id, { amount: 0 })).rejects.toBeInstanceOf(RangeError);
    await deleteTransferAtomic(outTx.id, LATER);
    await updateTransferAtomic(outTx.id, { amount: 7 });
    expect((await getTransaction(outTx.id))?.amount).toBe(300_000);
  });

  test('updateTransaction trên một dòng chuyển tiền đồng bộ amount & note sang dòng đối ứng; không đổi ví', async () => {
    const { outTx, inTx } = await transfer();
    await updateTransaction({ ...outTx, amount: 120_000, note: 'Sửa', walletId: saveId, categoryId: 'an_uong' }, LATER);
    expect(await getTransaction(outTx.id)).toMatchObject({ amount: 120_000, note: 'Sửa', categoryId: null });
    expect((await getTransaction(outTx.id))?.walletId).toBeUndefined(); // vẫn wallet_default
    expect(await getTransaction(inTx.id)).toMatchObject({ amount: 120_000, note: 'Sửa', walletId: bankId });
  });

  test('updateTransaction khoản chi thường: đổi được ví khi truyền walletId, bỏ trống thì giữ ví', async () => {
    const t: Transaction = {
      id: 'e1', type: 'EXPENSE', amount: 50_000, categoryId: 'an_uong', date: '2026-12-05',
      createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), deletedAt: null, walletId: bankId,
    };
    await saveTransaction(t);
    const { walletId: _omit, ...noWallet } = t;
    await updateTransaction({ ...noWallet, amount: 60_000 }, LATER);
    expect((await getTransaction('e1'))?.walletId).toBe(bankId);
    await updateTransaction({ ...t, walletId: saveId }, LATER);
    expect((await getTransaction('e1'))?.walletId).toBe(saveId);
  });

  test('updateTransaction trên ADJUSTMENT giữ dấu signedDelta theo amount mới', async () => {
    const adj = await reconcileWalletBalance({ walletId: bankId, actualBalance: 900_000, date: '2026-12-05' }, deps());
    expect(adj?.signedDelta).toBe(-100_000);
    await updateTransaction({ ...(adj as Transaction), amount: 30_000 }, LATER);
    expect(await getTransaction((adj as Transaction).id)).toMatchObject({ amount: 30_000, signedDelta: -30_000 });
    expect(await balanceOf(bankId)).toBe(970_000);
  });

  test('lỗi khi cập nhật dòng đối ứng → rollback cả dòng chính', async () => {
    const { outTx, inTx } = await transfer();
    await db.execAsync(`CREATE TRIGGER fail_peer BEFORE UPDATE ON transactions WHEN OLD.id = '${inTx.id}'
      BEGIN SELECT RAISE(ABORT, 'peer'); END;`);
    await expect(updateTransaction({ ...outTx, amount: 1_000 }, LATER)).rejects.toThrow('peer');
    expect((await getTransaction(outTx.id))?.amount).toBe(300_000);
  });
});

describe('xoá / hoàn tác cặp chuyển tiền (EC-17)', () => {
  test('deleteTransaction trên một dòng xoá mềm cả 2; restoreTransaction khôi phục cả 2', async () => {
    const { outTx, inTx } = await transfer();
    await deleteTransaction(inTx.id, LATER);
    expect((await getTransaction(outTx.id))?.deletedAt).toBe(LATER.toISOString());
    expect((await getTransaction(inTx.id))?.deletedAt).toBe(LATER.toISOString());
    expect(await balanceOf(bankId)).toBe(1_000_000);
    expect(await balanceOf('wallet_default')).toBe(0);
    expect(await listTransactions('2026-12-05', '2026-12-05')).toEqual([]);

    await restoreTransaction(outTx.id, LATER);
    expect((await getTransaction(outTx.id))?.deletedAt).toBeNull();
    expect((await getTransaction(inTx.id))?.deletedAt).toBeNull();
    expect(await balanceOf(bankId)).toBe(1_300_000);
  });

  test('deleteTransferAtomic / restoreTransferAtomic; gọi lại là no-op', async () => {
    const { outTx, inTx } = await transfer();
    await deleteTransferAtomic(outTx.id, NOW);
    await deleteTransferAtomic(inTx.id, LATER);
    expect((await getTransaction(inTx.id))?.deletedAt).toBe(NOW.toISOString());
    await restoreTransferAtomic(inTx.id, LATER);
    await restoreTransferAtomic(inTx.id, LATER);
    expect((await getTransaction(outTx.id))?.deletedAt).toBeNull();
  });

  test('lỗi khi xoá dòng đối ứng → rollback, dòng chính vẫn còn', async () => {
    const { outTx, inTx } = await transfer();
    await db.execAsync(`CREATE TRIGGER fail_peer BEFORE UPDATE ON transactions WHEN OLD.id = '${inTx.id}'
      BEGIN SELECT RAISE(ABORT, 'peer'); END;`);
    await expect(deleteTransaction(outTx.id, LATER)).rejects.toThrow('peer');
    expect((await getTransaction(outTx.id))?.deletedAt).toBeNull();
  });

  test('khoản chi thường vẫn xoá / hoàn tác như cũ', async () => {
    const t: Transaction = {
      id: 'e1', type: 'EXPENSE', amount: 50_000, categoryId: 'an_uong', date: '2026-12-05',
      createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), deletedAt: null,
    };
    await saveTransaction(t);
    await deleteTransaction('e1', LATER);
    expect((await getTransaction('e1'))?.deletedAt).toBe(LATER.toISOString());
    await restoreTransaction('e1', LATER);
    expect(await getTransaction('e1')).toEqual({ ...t, updatedAt: LATER.toISOString() });
  });
});

describe('reconcileWalletBalance', () => {
  test('thực tế thấp hơn → ADJUSTMENT âm (amount = |delta|), số dư bằng thực tế', async () => {
    const adj = await reconcileWalletBalance({ walletId: bankId, actualBalance: 950_000, date: '2026-12-05' }, deps());
    expect(adj).toEqual({
      id: adj?.id, type: 'ADJUSTMENT', amount: 50_000, categoryId: null, note: RECONCILE_DEFAULT_NOTE, date: '2026-12-05',
      createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), deletedAt: null, walletId: bankId, signedDelta: -50_000,
    });
    expect(RECONCILE_DEFAULT_NOTE).toBe('Đối chiếu số dư');
    expect(await getTransaction(adj?.id as string)).toEqual(adj);
    expect(await balanceOf(bankId)).toBe(950_000);
  });

  test('thực tế cao hơn → ADJUSTMENT dương, ghi chú theo người dùng (đã trim)', async () => {
    const adj = await reconcileWalletBalance(
      { walletId: 'wallet_default', actualBalance: 120_000, date: '2026-12-05', note: ' Quên ghi lương ' },
      deps(),
    );
    expect(adj).toMatchObject({ amount: 120_000, signedDelta: 120_000, note: 'Quên ghi lương' });
    expect(await balanceOf('wallet_default')).toBe(120_000);
  });

  test('chênh lệch 0 → null, không ghi gì', async () => {
    expect(await reconcileWalletBalance({ walletId: bankId, actualBalance: 1_000_000, date: '2026-12-05' }, deps())).toBeNull();
    expect(await listTransactionsByWallet(bankId)).toHaveLength(1);
  });

  test('đưa ví âm về số thực tế âm khác (BR-34)', async () => {
    await transfer(1_200_000, bankId, () => saveId); // bank còn −200.000
    expect(await balanceOf(bankId)).toBe(-200_000);
    await reconcileWalletBalance({ walletId: bankId, actualBalance: -150_000, date: '2026-12-05' }, deps());
    expect(await balanceOf(bankId)).toBe(-150_000);
  });

  test('ví không tồn tại / đã lưu trữ → lỗi; số dư không nguyên → RangeError', async () => {
    expect(await errorCode(reconcileWalletBalance({ walletId: 'nope', actualBalance: 1, date: '2026-12-05' }))).toBe(
      'ERR_WALLET_NOT_FOUND',
    );
    await archiveWallet(saveId, {}, deps());
    expect(await errorCode(reconcileWalletBalance({ walletId: saveId, actualBalance: 1, date: '2026-12-05' }))).toBe(
      'ERR_WALLET_ARCHIVED',
    );
    await expect(
      reconcileWalletBalance({ walletId: bankId, actualBalance: 1.5, date: '2026-12-05' }),
    ).rejects.toBeInstanceOf(RangeError);
  });
});

describe('listTransactionsByWallet / listAllActiveTransactions', () => {
  test('lọc theo ví, bỏ đã xoá, mới nhất trước; listAll gồm mọi ví và mọi ngày', async () => {
    const { outTx, inTx } = await transfer();
    const old: Transaction = {
      id: 'old', type: 'EXPENSE', amount: 9_000, categoryId: 'an_uong', date: '2026-10-01',
      createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), deletedAt: null, walletId: bankId,
    };
    await saveTransaction(old);
    await saveTransaction({ ...old, id: 'gone', deletedAt: NOW.toISOString() });
    expect((await listTransactionsByWallet(bankId)).map((t) => t.id)).toEqual([inTx.id, 'id-2', 'old']);
    expect((await listTransactionsByWallet('wallet_default')).map((t) => t.id)).toEqual([outTx.id]);
    expect((await listAllActiveTransactions()).map((t) => t.id).sort()).toEqual(['id-2', inTx.id, outTx.id, 'old'].sort());
  });
});
