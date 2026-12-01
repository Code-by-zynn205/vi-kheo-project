import { createMonthlyBudget } from '@/logic/budgetForm';
import { computeDailyAllowance, computeDayLimit, computeMonthUsage } from '@/logic/dailyAllowance';
import { sumByType } from '@/logic/sums';
import { getBudget, setBudget } from '@/storage/budgets';
import { initStorage } from '@/storage/db';
import { listTransactions, saveTransaction } from '@/storage/transactions';
import type { TransactionType } from '@/types';
import { addDays, daysInMonth, monthOf, toLocalDate } from '@/utils/date';
import { makeTestDb } from './helpers/sqljsDb';

let db: Awaited<ReturnType<typeof makeTestDb>>;

beforeEach(async () => {
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => db.close());

async function writeBudget(day: string, amount: number) {
  await setBudget(createMonthlyBudget({ amount, source: 'MANUAL' }, new Date(`${day}T09:00:00+07:00`)));
}

async function writeEntry(
  id: string, date: string, amount: number, type: TransactionType = 'EXPENSE',
  timestamp = `${date}T02:00:00.000Z`,
) {
  await saveTransaction({
    id, date, amount, type, categoryId: type === 'EXPENSE' ? 'an_uong' : null,
    createdAt: timestamp, updatedAt: timestamp, deletedAt: null,
  });
}

async function readMonth(today: string) {
  const month = monthOf(today);
  const from = `${month}-01`;
  const to = `${month}-${daysInMonth(month)}`;
  const budget = await getBudget(month);
  const transactions = await listTransactions(from, to);
  return { today, budget, transactions, from, to };
}

type ReadMonth = Awaited<ReturnType<typeof readMonth>>;

function usageFromMonth({ budget, transactions, from, to }: ReadMonth) {
  if (!budget) throw new Error('Thiếu ngân sách trong dữ liệu kiểm thử');
  return computeMonthUsage({
    budget: budget.amount,
    incomeThisMonth: sumByType(transactions, 'INCOME', from, to),
    spentThisMonth: sumByType(transactions, 'EXPENSE', from, to),
  });
}

test.each([
  ['TC1', '2026-11-01', 3_000_000, 0, 0, 0, 100_000, 100_000, 'SAFE', 0],
  ['TC2', '2026-11-01', 3_000_000, 0, 0, 47_000, 100_000, 53_000, 'SAFE', 0],
  ['TC3', '2026-11-16', 3_000_000, 0, 1_800_000, 60_000, 80_000, 20_000, 'WARNING', 0],
  ['TC4', '2026-11-16', 3_000_000, 0, 1_800_000, 95_000, 80_000, -15_000, 'OVER', 15_000],
  ['TC5', '2026-11-25', 3_000_000, 0, 3_100_000, 0, null, 0, 'OUT_OF_BUDGET', 100_000],
  ['TC6', '2026-11-10', 2_500_000, 0, 700_000, 0, 85_000, 85_000, 'SAFE', 0],
  ['TC7', '2026-11-16', 2_500_000, 1_200_000, 2_000_000, 0, 113_000, 113_000, 'SAFE', 0],
  ['TC8', '2026-11-30', 3_000_000, 0, 2_950_000, 0, 50_000, 50_000, 'SAFE', 0],
  ['TC9', '2027-02-01', 2_800_000, 0, 0, 0, 100_000, 100_000, 'SAFE', 0],
  ['TC10', '2026-12-01', null, 0, 0, 0, null, null, 'NO_BUDGET', 0],
  ['TC11', '2026-11-02', 3_000_000, 0, 2_990_000, 0, 0, 0, 'WARNING', 0],
] as const)('AC1 %s: hạn mức và trạng thái từ SQLite', async (
  _tc, today, budget, income, past, spent, dayLimit, remainingToday, status, overBy,
) => {
  if (past) await writeEntry('chi-truoc', addDays(today, -1), past);
  if (spent) await writeEntry('chi-hom-nay', today, spent);
  if (income) await writeEntry('thu-hom-nay', today, income, 'INCOME');
  if (budget !== null) await writeBudget(today, budget);
  expect(computeDailyAllowance(await readMonth(today))).toEqual({ dayLimit, remainingToday, status, overBy });
});

test('AC2: thêm khoản chi 30.000đ làm 53.000đ giảm còn 23.000đ', async () => {
  const today = '2026-11-01';
  await writeBudget(today, 3_000_000);
  await writeEntry('chi-dau', today, 47_000);
  expect(computeDailyAllowance(await readMonth(today))).toMatchObject({ remainingToday: 53_000, status: 'SAFE' });
  await writeEntry('chi-them', today, 30_000);
  expect(computeDailyAllowance(await readMonth(today)))
    .toEqual({ dayLimit: 100_000, remainingToday: 23_000, status: 'WARNING', overBy: 0 });
  expect(usageFromMonth(await readMonth(today))).toEqual({ percent: 3, used: 77_000, base: 3_000_000 });
});

test.each([
  [1, 70_000, 30_000],
  [2, 100_000, 0],
] as const)('Review Focus %i: ngưỡng chính xác vẫn là WARNING', async (_focus, amount, remainingToday) => {
  const today = '2026-11-01';
  await writeBudget(today, 3_000_000);
  await writeEntry('chi-nguong', today, amount);
  expect(computeDailyAllowance(await readMonth(today)))
    .toEqual({ dayLimit: 100_000, remainingToday, status: 'WARNING', overBy: 0 });
});

test('Review Focus 3: khoản thu hôm nay khôi phục quỹ đã cạn', async () => {
  const today = '2026-11-16';
  await writeBudget(today, 3_000_000);
  await writeEntry('chi-truoc', '2026-11-15', 3_150_000);
  expect(computeDailyAllowance(await readMonth(today))).toMatchObject({ status: 'OUT_OF_BUDGET', remainingToday: 0 });
  await writeEntry('thu-hom-nay', today, 300_000, 'INCOME');
  const month = await readMonth(today);
  expect(computeDailyAllowance(month)).toEqual({ dayLimit: 10_000, remainingToday: 10_000, status: 'SAFE', overBy: 0 });
  expect(usageFromMonth(month)).toEqual({ percent: 95, used: 3_150_000, base: 3_300_000 });
});

test('Review Focus 4: mẫu số bằng 0 vẫn trả 0% khi đã phát sinh chi', async () => {
  const today = '2026-11-01';
  await writeEntry('chi', today, 1_000);
  const { transactions, from, to } = await readMonth(today);
  expect(computeMonthUsage({ budget: 0, incomeThisMonth: 0, spentThisMonth: sumByType(transactions, 'EXPENSE', from, to) }))
    .toEqual({ percent: 0, used: 1_000, base: 0 });
});

test('AC7: khoản lúc 23:59 chuyển sang phần chi trước ngày mới lúc 00:00 tại Việt Nam', async () => {
  const late = new Date('2026-11-01T23:59:00+07:00');
  const midnight = new Date('2026-11-02T00:00:00+07:00');
  const expenseDate = toLocalDate(late);
  const nextDate = toLocalDate(midnight);
  expect([expenseDate, nextDate]).toEqual(['2026-11-01', '2026-11-02']);
  await writeBudget(expenseDate, 3_000_000);
  await writeEntry('chi-luc-23h59', expenseDate, 47_000, 'EXPENSE', late.toISOString());
  expect(computeDailyAllowance(await readMonth(expenseDate))).toMatchObject({ dayLimit: 100_000, remainingToday: 53_000 });
  expect(computeDailyAllowance(await readMonth(nextDate))).toMatchObject({ dayLimit: 101_000, remainingToday: 101_000 });
  expect(await listTransactions(nextDate, nextDate)).toEqual([]);
});

test.each([
  ['2027-02-01', 28, 2_800_000],
  ['2026-11-01', 30, 3_000_000],
  ['2026-12-01', 31, 3_100_000],
] as const)('AC8: %s có %i ngày còn lại và hạn mức 100.000đ', async (today, daysLeft, amount) => {
  await writeBudget(today, amount);
  const month = await readMonth(today);
  expect(computeDayLimit({ budget: month.budget!.amount, incomeThisMonth: 0, spentBeforeToday: 0, today }))
    .toEqual({ daysLeft, fundAtStartOfDay: amount, dayLimit: 100_000 });
  expect(computeDailyAllowance(month)).toMatchObject({ dayLimit: 100_000, remainingToday: 100_000 });
});

test('AC9: 1.577.000đ / 3.000.000đ làm tròn 53% và giữ số phần trăm trên 100', async () => {
  const today = '2026-11-20';
  await writeBudget(today, 3_000_000);
  await writeEntry('chi-truoc', '2026-11-19', 1_530_000);
  await writeEntry('chi-hom-nay', today, 47_000);
  expect(usageFromMonth(await readMonth(today))).toEqual({ percent: 53, used: 1_577_000, base: 3_000_000 });
  await writeEntry('chi-them', today, 2_023_000);
  expect(usageFromMonth(await readMonth(today))).toEqual({ percent: 120, used: 3_600_000, base: 3_000_000 });
});

test('AC10: bỏ qua chi và thu đã xoá mềm trong hạn mức lẫn tỷ lệ tháng', async () => {
  const today = '2026-11-20';
  await writeBudget(today, 2_500_000);
  await writeEntry('chi-truoc', '2026-11-19', 1_530_000);
  await writeEntry('chi-hom-nay', today, 47_000);
  await writeEntry('thu', today, 500_000, 'INCOME');
  await writeEntry('chi-xoa', today, 300_000);
  await writeEntry('thu-xoa', today, 600_000, 'INCOME');
  await writeEntry('thu-ngoai-thang', '2026-10-31', 900_000, 'INCOME');
  const deletedAt = `${today}T04:00:00.000Z`;
  expect(await db.runAsync('UPDATE transactions SET deleted_at = ? WHERE id IN (?, ?)', [deletedAt, 'chi-xoa', 'thu-xoa']))
    .toEqual({ changes: 2 });
  const month = await readMonth(today);
  const deleted = await db.getAllAsync<{ id: string; deleted_at: string }>(
    'SELECT id, deleted_at FROM transactions WHERE deleted_at IS NOT NULL ORDER BY id',
  );
  expect(deleted).toEqual([{ id: 'chi-xoa', deleted_at: deletedAt }, { id: 'thu-xoa', deleted_at: deletedAt }]);
  expect(month.transactions.map(({ id }) => id).sort()).toEqual(['chi-hom-nay', 'chi-truoc', 'thu']);
  expect(computeDailyAllowance(month)).toEqual({ dayLimit: 133_000, remainingToday: 86_000, status: 'SAFE', overBy: 0 });
  expect(usageFromMonth(month)).toEqual({ percent: 53, used: 1_577_000, base: 3_000_000 });
});
