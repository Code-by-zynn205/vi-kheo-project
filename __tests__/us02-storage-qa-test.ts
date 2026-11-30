import { budgetPreview, createMonthlyBudget } from '@/logic/budgetForm';
import { getBudget, getPreviousBudget, setBudget } from '@/storage/budgets';
import { initStorage } from '@/storage/db';
import { listTransactions, saveTransaction } from '@/storage/transactions';
import type { Transaction } from '@/types';
import { makeTestDb } from './helpers/sqljsDb';

let db: Awaited<ReturnType<typeof makeTestDb>>;

beforeEach(async () => {
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => db.close());

function transaction(id: string, date: string, amount: number, type: Transaction['type'] = 'EXPENSE'): Transaction {
  const timestamp = `${date}T05:00:00.000Z`;
  return {
    id, date, amount, type, categoryId: type === 'EXPENSE' ? 'an_uong' : null,
    createdAt: timestamp, updatedAt: timestamp, deletedAt: null,
  };
}

test('AC3/TC1: SQLite ghi đè một dòng và khung xem trước dùng ngân sách vừa đọc lại', async () => {
  const original = createMonthlyBudget({ amount: 3_000_000, source: 'MANUAL' }, new Date(2026, 10, 1, 8));
  await setBudget(original);
  const transactions = await listTransactions('2026-11-01', '2026-11-30');
  expect(budgetPreview({ amount: (await getBudget('2026-11'))!.amount, transactions, today: '2026-11-01' }))
    .toEqual({ dayLimit: 100_000, daysLeft: 30, spentThisMonth: 0 });

  const update = createMonthlyBudget({ amount: 2_500_000, source: 'MANUAL' }, new Date(2026, 10, 1, 9));
  await setBudget(update);
  expect(await db.getAllAsync('SELECT month, amount FROM monthly_budgets'))
    .toEqual([{ month: '2026-11', amount: 2_500_000 }]);
  const saved = await getBudget('2026-11');
  expect(saved).toEqual({ ...update, createdAt: original.createdAt });
  expect(budgetPreview({ amount: saved!.amount, transactions, today: '2026-11-01' }).dayLimit).toBe(83_000);
});

test('AC6–AC7/TC10/Focus 3: tháng chưa có ngân sách và gợi ý chỉ tra tháng liền trước', async () => {
  const october = createMonthlyBudget({ amount: 2_500_000, source: 'MANUAL' }, new Date(2026, 9, 1, 9));
  const november = createMonthlyBudget({ amount: 3_000_000, source: 'MANUAL' }, new Date(2026, 10, 1, 9));
  await setBudget(october);
  expect(await getBudget('2026-12')).toBeNull();
  expect(await getPreviousBudget('2026-12')).toBeNull();
  await setBudget(november);
  expect(await getPreviousBudget('2026-12')).toEqual(november);
  expect(await getBudget('2026-12')).toBeNull();
  expect(await getPreviousBudget('2027-01')).toBeNull();
  const december = createMonthlyBudget({ amount: 3_000_000, source: 'COPIED_FROM_PREVIOUS' }, new Date(2026, 11, 1, 9));
  await setBudget(december);
  expect(await getPreviousBudget('2027-01')).toEqual(december);
});

test.each([
  ['TC5', '2026-11-25', 3_100_000, 0, 6],
  ['TC8/Focus 1', '2026-11-30', 2_950_000, 50_000, 1],
  ['TC11', '2026-11-02', 2_990_000, 0, 29],
] as const)('%s: xem trước từ giao dịch đã lưu và số ngày còn lại', async (_tc, today, spent, dayLimit, daysLeft) => {
  const budget = createMonthlyBudget({ amount: 3_000_000, source: 'MANUAL' }, new Date(`${today}T09:00:00+07:00`));
  await setBudget(budget);
  await saveTransaction(transaction('chi-truoc', '2026-11-01', spent));
  const transactions = await listTransactions('2026-11-01', '2026-11-30');
  expect(budgetPreview({ amount: (await getBudget('2026-11'))!.amount, transactions, today }))
    .toEqual({ dayLimit, daysLeft, spentThisMonth: spent });
});

test('AC8: SQLite + budgetPreview tách chi trước/hôm nay, cộng thu và bỏ qua cả chi/thu đã xoá mềm', async () => {
  const today = '2026-11-20';
  const yesterday = '2026-11-19';
  const deletedExpense = transaction('chi-da-xoa', yesterday, 2_000_000);
  const deletedIncome = transaction('thu-da-xoa', today, 3_000_000, 'INCOME');
  for (const entry of [
    transaction('chi-truoc', yesterday, 1_530_000),
    transaction('chi-hom-nay', today, 47_000),
    transaction('thu-trong-thang', today, 220_000, 'INCOME'),
    transaction('thu-thang-truoc', '2026-10-31', 8_000_000, 'INCOME'),
    deletedExpense,
    deletedIncome,
  ]) {
    await saveTransaction(entry);
  }
  const deletedAt = `${today}T06:00:00.000Z`;
  await db.runAsync('UPDATE transactions SET deleted_at = ? WHERE id IN (?, ?)', [deletedAt, deletedExpense.id, deletedIncome.id]);

  const transactions = await listTransactions('2026-11-01', '2026-11-30');
  expect(transactions.map(({ id }) => id).sort()).toEqual(['chi-hom-nay', 'chi-truoc', 'thu-trong-thang']);
  const expected = { dayLimit: 153_000, daysLeft: 11, spentThisMonth: 1_577_000 };
  expect(budgetPreview({ amount: 3_000_000, transactions, today })).toEqual(expected);
  const mixed = [...transactions, { ...deletedExpense, deletedAt }, { ...deletedIncome, deletedAt }];
  expect(budgetPreview({ amount: 3_000_000, transactions: mixed, today })).toEqual(expected);
  expect(budgetPreview({ amount: 1_000_000, transactions: mixed, today }))
    .toEqual({ ...expected, dayLimit: 0 });
});
