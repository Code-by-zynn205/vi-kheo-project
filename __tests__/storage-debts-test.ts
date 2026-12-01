import { computeDailyAllowance } from '@/logic/dailyAllowance';
import { computeDebtSummary } from '@/logic/debt';
import { reportByCategory } from '@/logic/reportByCategory';
import { initStorage } from '@/storage/db';
import {
  DebtStorageError,
  addDebtPayment,
  createDebt,
  deleteDebt,
  deleteDebtPayment,
  forgiveDebt,
  getDebt,
  listDebtPayments,
  listDebts,
  updateDebt,
} from '@/storage/debts';
import { setBudget } from '@/storage/budgets';
import { deleteAllData } from '@/storage/reset';
import { getTransaction, listTransactions, saveTransaction } from '@/storage/transactions';
import type { MonthlyBudget, Transaction } from '@/types';
import { makeTestDb } from './helpers/sqljsDb';

let db: Awaited<ReturnType<typeof makeTestDb>>;
let seq = 0;
const deps = (now = NOW) => ({ now, newId: () => `id-${++seq}` });

const TODAY = '2026-12-01';
const NOW = new Date('2026-12-01T03:00:00.000Z');

async function errorCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof DebtStorageError) return error.code;
    throw error;
  }
  return 'NO_ERROR';
}

function makeDebt(patch: Partial<Parameters<typeof createDebt>[0]> = {}) {
  return createDebt(
    { direction: 'I_OWE', counterpartyName: 'Nam cùng phòng', principal: 500_000, startDate: '2026-11-20', ...patch },
    deps(),
  );
}

const pay = (debtId: string, amount: number, date = '2026-11-25') =>
  addDebtPayment({ debtId, amount, date }, deps());

async function count(table: string): Promise<number> {
  return (await db.getFirstAsync<{ c: number }>(`SELECT COUNT(*) AS c FROM ${table}`))?.c ?? -1;
}

beforeEach(async () => {
  seq = 0;
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => db.close());

describe('createDebt / updateDebt / deleteDebt', () => {
  test('tạo khoản vay OPEN, trim tên, ghi chú, mặc định affectsWallet = false', async () => {
    const debt = await makeDebt({ counterpartyName: '  Nam  ', note: ' mượn ăn cơm ', dueDate: '2026-12-15' });
    expect(debt).toEqual({
      id: 'id-1', direction: 'I_OWE', counterpartyName: 'Nam', principal: 500_000, startDate: '2026-11-20',
      dueDate: '2026-12-15', note: 'mượn ăn cơm', affectsWallet: false, status: 'OPEN', forgiveTransactionId: null,
      createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), deletedAt: null,
    });
    expect(await getDebt('id-1')).toEqual(debt);
    expect(await listDebts()).toEqual([debt]);
  });

  test('khoản không hạn, không ghi chú: dueDate = null và không có khoá note', async () => {
    const debt = await makeDebt();
    expect(debt.dueDate).toBeNull();
    expect(debt).not.toHaveProperty('note');
  });

  test.each([
    ['tên rỗng', { counterpartyName: '   ' }],
    ['tên 41 ký tự', { counterpartyName: 'a'.repeat(41) }],
    ['gốc 0', { principal: 0 }],
    ['gốc âm', { principal: -1 }],
    ['gốc lẻ', { principal: 1000.5 }],
    ['gốc vượt 99.999.999', { principal: 100_000_000 }],
    ['ngày vay sai định dạng', { startDate: '20/11/2026' }],
    ['ngày vay không tồn tại', { startDate: '2026-02-30' }],
    ['hạn trước ngày vay', { dueDate: '2026-11-19' }],
    ['hạn sai định dạng', { dueDate: 'mai' }],
    ['ghi chú 101 ký tự', { note: 'x'.repeat(101) }],
    ['chiều không hợp lệ', { direction: 'KHAC' as never }],
  ])('từ chối %s bằng ERR_DEBT_INVALID và không ghi gì', async (_name, patch) => {
    expect(await errorCode(makeDebt(patch))).toBe('ERR_DEBT_INVALID');
    expect(await count('debts')).toBe(0);
  });

  test('chấp nhận biên: tên 40 ký tự, gốc 1 và 99.999.999, hạn = ngày vay', async () => {
    expect((await makeDebt({ counterpartyName: 'a'.repeat(40) })).counterpartyName).toHaveLength(40);
    expect((await makeDebt({ principal: 1 })).principal).toBe(1);
    expect((await makeDebt({ principal: 99_999_999 })).principal).toBe(99_999_999);
    expect((await makeDebt({ dueDate: '2026-11-20' })).dueDate).toBe('2026-11-20');
  });

  test('listDebts lọc theo chiều, mới nhất trước, và loại khoản xoá mềm (trừ khi includeDeleted)', async () => {
    const a = await makeDebt({ counterpartyName: 'A' });
    const b = await makeDebt({ counterpartyName: 'B', direction: 'OWED_TO_ME' });
    const c = await makeDebt({ counterpartyName: 'C' });
    await deleteDebt(c.id, deps());
    expect((await listDebts()).map((d) => d.id)).toEqual([b.id, a.id]);
    expect((await listDebts({ direction: 'I_OWE' })).map((d) => d.id)).toEqual([a.id]);
    expect((await listDebts({ direction: 'OWED_TO_ME' })).map((d) => d.id)).toEqual([b.id]);
    expect((await listDebts({ includeDeleted: true })).map((d) => d.id)).toEqual([c.id, b.id, a.id]);
    expect(await getDebt(c.id)).toBeNull();
  });

  test('updateDebt đổi tên/hạn/ghi chú/affectsWallet và tăng updatedAt', async () => {
    const debt = await makeDebt();
    const later = new Date(NOW.getTime() + 60_000);
    const updated = await updateDebt(
      debt.id,
      { counterpartyName: 'Bình', dueDate: '2026-12-31', note: 'ghi chú mới', affectsWallet: true },
      { now: later },
    );
    expect(updated).toMatchObject({
      counterpartyName: 'Bình', dueDate: '2026-12-31', note: 'ghi chú mới', affectsWallet: true,
      updatedAt: later.toISOString(), createdAt: debt.createdAt,
    });
    expect((await updateDebt(debt.id, { dueDate: null }, deps())).dueDate).toBeNull();
    expect(await errorCode(updateDebt(debt.id, { dueDate: '2026-11-01' }, deps()))).toBe('ERR_DEBT_INVALID');
    expect(await errorCode(updateDebt('khong-co', { note: 'x' }, deps()))).toBe('ERR_DEBT_NOT_FOUND');
  });

  test('updateDebt chặn giảm gốc dưới số đã trả; tăng gốc khoản SETTLED → PARTIALLY_PAID; giảm gốc = đã trả → SETTLED', async () => {
    const debt = await makeDebt();
    await pay(debt.id, 300_000);
    expect(await errorCode(updateDebt(debt.id, { principal: 299_999 }, deps()))).toBe('ERR_DEBT_PRINCIPAL_BELOW_PAID');
    expect((await getDebt(debt.id))?.principal).toBe(500_000);

    expect((await updateDebt(debt.id, { principal: 300_000 }, deps())).status).toBe('SETTLED');
    expect((await updateDebt(debt.id, { principal: 800_000 }, deps())).status).toBe('PARTIALLY_PAID');
  });

  test('deleteDebt xoá mềm khoản và các lần trả trong một transaction; gọi lại là no-op', async () => {
    const debt = await makeDebt();
    await pay(debt.id, 100_000);
    await pay(debt.id, 50_000);
    const later = new Date(NOW.getTime() + 1000);
    await deleteDebt(debt.id, { now: later });
    expect(await getDebt(debt.id)).toBeNull();
    expect(await listDebtPayments(debt.id)).toEqual([]);
    const all = await listDebtPayments(debt.id, { includeDeleted: true });
    expect(all).toHaveLength(2);
    expect(all.every((p) => p.deletedAt === later.toISOString())).toBe(true);

    await deleteDebt(debt.id, { now: new Date(NOW.getTime() + 99_000) });
    expect((await listDebtPayments(debt.id, { includeDeleted: true }))[0].deletedAt).toBe(later.toISOString());
    expect(await errorCode(pay(debt.id, 1000))).toBe('ERR_DEBT_NOT_FOUND');
  });

  test('deleteDebt rollback toàn bộ khi xoá lần trả lỗi', async () => {
    const debt = await makeDebt();
    await pay(debt.id, 100_000);
    await db.execAsync(`
      CREATE TRIGGER fail_payment_update BEFORE UPDATE ON debt_payments
      BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
    `);
    await expect(deleteDebt(debt.id, deps())).rejects.toThrow('simulated failure');
    expect(await getDebt(debt.id)).not.toBeNull();
    expect(await listDebtPayments(debt.id)).toHaveLength(1);
  });
});

describe('addDebtPayment (AC1, AC2, BR-70, BR-71)', () => {
  test('AC1: gốc 500k, trả 200k → còn 300k PARTIALLY_PAID; trả 300k → còn 0 SETTLED', async () => {
    const debt = await makeDebt();
    const first = await pay(debt.id, 200_000);
    expect(first.debt.status).toBe('PARTIALLY_PAID');
    expect(first.payment).toMatchObject({ debtId: debt.id, amount: 200_000, date: '2026-11-25', deletedAt: null });
    const afterFirst = computeDebtSummary(first.debt, await listDebtPayments(debt.id), TODAY);
    expect(afterFirst.remainingAmount).toBe(300_000);

    const second = await pay(debt.id, 300_000);
    expect(second.debt.status).toBe('SETTLED');
    const afterSecond = computeDebtSummary(second.debt, await listDebtPayments(debt.id), TODAY);
    expect(afterSecond).toMatchObject({ paidAmount: 500_000, remainingAmount: 0, storedStatus: 'SETTLED' });
  });

  test('AC2: còn 300k, trả 350k → ERR_DEBT_OVERPAY (message = mã), không ghi gì, trạng thái giữ nguyên', async () => {
    const debt = await makeDebt();
    await pay(debt.id, 200_000);
    const error = await addDebtPayment({ debtId: debt.id, amount: 350_000, date: '2026-11-26' }, deps()).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(DebtStorageError);
    expect((error as DebtStorageError).message).toBe('ERR_DEBT_OVERPAY');
    expect((error as DebtStorageError).code).toBe('ERR_DEBT_OVERPAY');
    expect((error as DebtStorageError).detail).toBe('Chỉ còn nợ 300.000đ');
    expect(await listDebtPayments(debt.id)).toHaveLength(1);
    expect((await getDebt(debt.id))?.status).toBe('PARTIALLY_PAID');
  });

  test('trả đúng số còn lại là hợp lệ; trả thêm sau khi SETTLED bị chặn', async () => {
    const debt = await makeDebt();
    await pay(debt.id, 500_000);
    expect(await errorCode(pay(debt.id, 1))).toBe('ERR_DEBT_OVERPAY');
  });

  test('hai lần trả chạy chồng nhau không vượt số còn nợ (đọc lại trong transaction)', async () => {
    const debt = await makeDebt();
    const results = await Promise.allSettled([pay(debt.id, 300_000), pay(debt.id, 300_000)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
    expect(await listDebtPayments(debt.id)).toHaveLength(1);
    expect((await getDebt(debt.id))?.status).toBe('PARTIALLY_PAID');
  });

  test('khoản FORGIVEN coi như còn 0đ → ERR_DEBT_OVERPAY', async () => {
    const debt = await makeDebt({ direction: 'OWED_TO_ME' });
    await forgiveDebt(debt.id, { date: TODAY }, deps());
    expect(await errorCode(pay(debt.id, 1000))).toBe('ERR_DEBT_OVERPAY');
  });

  test.each([
    ['số tiền 0', { amount: 0 }],
    ['số tiền lẻ', { amount: 100.5 }],
    ['số tiền vượt tối đa', { amount: 100_000_000 }],
    ['ngày sai', { date: '2026-13-01' }],
    ['ghi chú 101 ký tự', { note: 'x'.repeat(101) }],
  ])('từ chối %s bằng ERR_DEBT_INVALID', async (_name, patch) => {
    const debt = await makeDebt();
    expect(await errorCode(addDebtPayment({ debtId: debt.id, amount: 1000, date: '2026-11-25', ...patch }, deps()))).toBe(
      'ERR_DEBT_INVALID',
    );
    expect(await count('debt_payments')).toBe(0);
  });

  test('khoản không tồn tại → ERR_DEBT_NOT_FOUND', async () => {
    expect(await errorCode(pay('khong-co', 1000))).toBe('ERR_DEBT_NOT_FOUND');
  });

  test('lỗi giữa chừng rollback: không để lại lần trả mồ côi', async () => {
    const debt = await makeDebt();
    await db.execAsync(`
      CREATE TRIGGER fail_debt_update BEFORE UPDATE ON debts
      BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
    `);
    await expect(pay(debt.id, 100_000)).rejects.toThrow('simulated failure');
    expect(await count('debt_payments')).toBe(0);
    expect((await getDebt(debt.id))?.status).toBe('OPEN');
  });
});

describe('deleteDebtPayment (AC3, EC-20)', () => {
  test('AC3: SETTLED (200k + 300k), xoá lần 200k → còn 200k và PARTIALLY_PAID', async () => {
    const debt = await makeDebt();
    const first = await pay(debt.id, 200_000);
    await pay(debt.id, 300_000);
    expect((await getDebt(debt.id))?.status).toBe('SETTLED');

    const reverted = await deleteDebtPayment(first.payment.id, deps());
    expect(reverted.status).toBe('PARTIALLY_PAID');
    const summary = computeDebtSummary(reverted, await listDebtPayments(debt.id), TODAY);
    expect(summary).toMatchObject({ paidAmount: 300_000, remainingAmount: 200_000, storedStatus: 'PARTIALLY_PAID' });
    // Lần trả bị xoá mềm, không biến mất khỏi DB.
    expect(await listDebtPayments(debt.id, { includeDeleted: true })).toHaveLength(2);
    expect(await listDebtPayments(debt.id)).toHaveLength(1);
  });

  test('xoá hết lần trả → quay về OPEN', async () => {
    const debt = await makeDebt();
    const p1 = await pay(debt.id, 100_000);
    const p2 = await pay(debt.id, 100_000);
    expect((await deleteDebtPayment(p1.payment.id, deps())).status).toBe('PARTIALLY_PAID');
    expect((await deleteDebtPayment(p2.payment.id, deps())).status).toBe('OPEN');
  });

  test('sau khi xoá, có thể trả lại số tiền (không còn bị coi là đã trả)', async () => {
    const debt = await makeDebt();
    const first = await pay(debt.id, 500_000);
    await deleteDebtPayment(first.payment.id, deps());
    expect((await pay(debt.id, 500_000)).debt.status).toBe('SETTLED');
  });

  test('xoá lại lần trả đã xoá là no-op; lần trả không có → ERR_DEBT_NOT_FOUND', async () => {
    const debt = await makeDebt();
    const p = await pay(debt.id, 100_000);
    const later = new Date(NOW.getTime() + 5000);
    await deleteDebtPayment(p.payment.id, { now: later });
    const again = await deleteDebtPayment(p.payment.id, { now: new Date(NOW.getTime() + 9000) });
    expect(again.status).toBe('OPEN');
    expect((await listDebtPayments(debt.id, { includeDeleted: true }))[0].deletedAt).toBe(later.toISOString());
    expect(await errorCode(deleteDebtPayment('khong-co', deps()))).toBe('ERR_DEBT_NOT_FOUND');
  });

  test('khoản FORGIVEN giữ FORGIVEN khi xoá lần trả', async () => {
    const debt = await makeDebt({ direction: 'OWED_TO_ME' });
    const p = await pay(debt.id, 100_000);
    await forgiveDebt(debt.id, { date: TODAY }, deps());
    expect((await deleteDebtPayment(p.payment.id, deps())).status).toBe('FORGIVEN');
  });

  test('lỗi cập nhật khoản rollback cả việc xoá lần trả', async () => {
    const debt = await makeDebt();
    const p = await pay(debt.id, 100_000);
    await db.execAsync(`
      CREATE TRIGGER fail_debt_update BEFORE UPDATE ON debts
      BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
    `);
    await expect(deleteDebtPayment(p.payment.id, deps())).rejects.toThrow('simulated failure');
    expect(await listDebtPayments(debt.id)).toHaveLength(1);
  });
});

describe('forgiveDebt (AC6, BR-75)', () => {
  test('AC6: OWED_TO_ME còn 150k + recordAsExpense → FORGIVEN và đúng 1 Transaction chi 150k danh mục khac source DEBT', async () => {
    const debt = await makeDebt({ direction: 'OWED_TO_ME', counterpartyName: 'Hùng', principal: 200_000 });
    await pay(debt.id, 50_000);

    const result = await forgiveDebt(debt.id, { recordAsExpense: true, date: '2026-12-01' }, deps());

    expect(result.debt.status).toBe('FORGIVEN');
    expect(result.transaction).toMatchObject({
      type: 'EXPENSE', amount: 150_000, categoryId: 'khac', note: 'Xoá nợ Hùng', date: '2026-12-01',
      source: 'DEBT', deletedAt: null,
    });
    expect(result.debt.forgiveTransactionId).toBe(result.transaction?.id);
    expect(await count('transactions')).toBe(1);
    const stored = await getTransaction(result.transaction!.id);
    expect(stored).toMatchObject({ amount: 150_000, categoryId: 'khac', source: 'DEBT', note: 'Xoá nợ Hùng' });
  });

  test('không bật recordAsExpense → FORGIVEN nhưng không tạo Transaction', async () => {
    const debt = await makeDebt({ direction: 'OWED_TO_ME' });
    const result = await forgiveDebt(debt.id, { date: TODAY }, deps());
    expect(result).toMatchObject({ debt: { status: 'FORGIVEN', forgiveTransactionId: null }, transaction: null });
    expect(await count('transactions')).toBe(0);
  });

  test('chiều I_OWE bật recordAsExpense vẫn không tạo chi (chỉ áp dụng OWED_TO_ME)', async () => {
    const debt = await makeDebt({ direction: 'I_OWE' });
    const result = await forgiveDebt(debt.id, { recordAsExpense: true, date: TODAY }, deps());
    expect(result.debt.status).toBe('FORGIVEN');
    expect(result.transaction).toBeNull();
    expect(await count('transactions')).toBe(0);
  });

  test('khoản SETTLED hoặc FORGIVEN: no-op, không đổi trạng thái, không tạo chi', async () => {
    const settled = await makeDebt({ direction: 'OWED_TO_ME' });
    await pay(settled.id, 500_000);
    expect(await forgiveDebt(settled.id, { recordAsExpense: true, date: TODAY }, deps())).toMatchObject({
      debt: { status: 'SETTLED' }, transaction: null,
    });

    const forgiven = await makeDebt({ direction: 'OWED_TO_ME' });
    const first = await forgiveDebt(forgiven.id, { recordAsExpense: true, date: TODAY }, deps());
    const again = await forgiveDebt(forgiven.id, { recordAsExpense: true, date: TODAY }, deps());
    expect(again.transaction).toBeNull();
    expect(again.debt.forgiveTransactionId).toBe(first.transaction?.id);
    expect(await count('transactions')).toBe(1);
  });

  test('ghi chú khoản chi bị kẹp 100 ký tự', async () => {
    const debt = await makeDebt({ direction: 'OWED_TO_ME', counterpartyName: 'n'.repeat(40) });
    const { transaction } = await forgiveDebt(debt.id, { recordAsExpense: true, date: TODAY }, deps());
    expect(transaction?.note).toBe(`Xoá nợ ${'n'.repeat(40)}`);
    expect(transaction!.note!.length).toBeLessThanOrEqual(100);
  });

  test('ngày không hợp lệ → ERR_DEBT_INVALID; khoản không có → ERR_DEBT_NOT_FOUND', async () => {
    const debt = await makeDebt({ direction: 'OWED_TO_ME' });
    expect(await errorCode(forgiveDebt(debt.id, { date: 'hôm nay' }, deps()))).toBe('ERR_DEBT_INVALID');
    expect(await errorCode(forgiveDebt('khong-co', { date: TODAY }, deps()))).toBe('ERR_DEBT_NOT_FOUND');
  });

  test('cùng withTransactionAsync: lỗi cập nhật khoản rollback cả khoản chi', async () => {
    const debt = await makeDebt({ direction: 'OWED_TO_ME' });
    await db.execAsync(`
      CREATE TRIGGER fail_debt_update BEFORE UPDATE ON debts
      BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
    `);
    await expect(forgiveDebt(debt.id, { recordAsExpense: true, date: TODAY }, deps())).rejects.toThrow(
      'simulated failure',
    );
    expect(await count('transactions')).toBe(0);
    expect((await getDebt(debt.id))?.status).toBe('OPEN');
  });

  test('khoản FORGIVEN không sửa được', async () => {
    const debt = await makeDebt({ direction: 'OWED_TO_ME' });
    await forgiveDebt(debt.id, { date: TODAY }, deps());
    expect(await errorCode(updateDebt(debt.id, { note: 'x' }, deps()))).toBe('ERR_DEBT_FORGIVEN');
  });
});

describe('AC4 (BR-72, BR-73, Q10): vay mượn không đổi hạn mức ngày và báo cáo danh mục', () => {
  const MONTH = '2026-12';
  const budget: MonthlyBudget = {
    month: MONTH, amount: 3_100_000, source: 'MANUAL', createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(),
  };
  const spent = (id: string, amount: number, categoryId: Transaction['categoryId'], date: string): Transaction => ({
    id, type: 'EXPENSE', amount, categoryId, date, createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(),
    deletedAt: null,
  });

  async function snapshot() {
    const transactions = await listTransactions('2026-12-01', '2026-12-31');
    return {
      count: await count('transactions'),
      allowance: computeDailyAllowance({ budget, transactions, today: TODAY }),
      report: reportByCategory(transactions, { from: '2026-12-01', to: '2026-12-31' }),
    };
  }

  test('tạo I_OWE 500k + OWED_TO_ME 200k, trả từng phần: hạn mức ngày, báo cáo và số giao dịch KHÔNG ĐỔI', async () => {
    await setBudget(budget);
    await saveTransaction(spent('t1', 60_000, 'an_uong', '2026-12-01'));
    await saveTransaction(spent('t2', 40_000, 'di_chuyen', '2026-12-01'));
    const before = await snapshot();
    expect(before.allowance.status).not.toBe('NO_BUDGET');

    const borrowed = await makeDebt({ direction: 'I_OWE', principal: 500_000 });
    const lent = await makeDebt({ direction: 'OWED_TO_ME', principal: 200_000, affectsWallet: true });
    expect(await snapshot()).toEqual(before);

    await pay(borrowed.id, 200_000, '2026-12-01');
    await pay(lent.id, 200_000, '2026-12-01');
    await pay(borrowed.id, 300_000, '2026-12-01');
    expect(await snapshot()).toEqual(before);
    expect(await count('transactions')).toBe(2);

    await deleteDebtPayment((await listDebtPayments(borrowed.id))[0].id, deps());
    await deleteDebt(lent.id, deps());
    expect(await snapshot()).toEqual(before);
  });

  test('forgiveDebt KHÔNG ghi chi thì cũng không đổi; chỉ khi chủ động ghi (BR-75) mới thêm đúng 1 khoản chi Khác', async () => {
    await setBudget(budget);
    const before = await snapshot();
    const lent = await makeDebt({ direction: 'OWED_TO_ME', principal: 150_000 });
    await forgiveDebt(lent.id, { date: TODAY }, deps());
    expect(await snapshot()).toEqual(before);

    const lent2 = await makeDebt({ direction: 'OWED_TO_ME', principal: 150_000 });
    await forgiveDebt(lent2.id, { recordAsExpense: true, date: TODAY }, deps());
    const after = await snapshot();
    expect(after.count).toBe(before.count + 1);
    expect(after.report.rows).toEqual([expect.objectContaining({ categoryId: 'khac', amount: 150_000 })]);
  });
});

describe('xoá toàn bộ dữ liệu (reset)', () => {
  test('deleteAllData xoá debts và debt_payments', async () => {
    const debt = await makeDebt();
    await pay(debt.id, 100_000);
    await deleteAllData();
    expect(await count('debts')).toBe(0);
    expect(await count('debt_payments')).toBe(0);
  });
});
