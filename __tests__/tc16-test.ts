import { createMonthlyBudget } from '@/logic/budgetForm';
import { computeDailyAllowance, computeDayLimit } from '@/logic/dailyAllowance';
import { sumByType } from '@/logic/sums';
import { getBudget, setBudget } from '@/storage/budgets';
import { initStorage } from '@/storage/db';
import {
  deleteTransaction,
  listTransactions,
  restoreTransaction,
  saveTransaction,
} from '@/storage/transactions';
import type { Transaction } from '@/types';
import { makeTestDb } from './helpers/sqljsDb';

const today = '2026-11-16';
const month = '2026-11';

let db: Awaited<ReturnType<typeof makeTestDb>>;

beforeEach(async () => {
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => db.close());

function entry(id: string, date: string, amount: number): Transaction {
  const timestamp = `${date}T05:00:00.000Z`;
  return {
    id, date, amount, type: 'EXPENSE', categoryId: 'an_uong',
    createdAt: timestamp, updatedAt: timestamp, deletedAt: null,
  };
}

// Dữ liệu TC3 với ngân sách 2.500.000đ: chi 01–15/11 tổng 1.300.000đ, trong đó hôm qua (15/11) là 50.000đ.
async function seedTc3() {
  await setBudget(createMonthlyBudget({ amount: 2_500_000, source: 'MANUAL' }, new Date('2026-11-01T09:00:00+07:00')));
  await saveTransaction(entry('early', '2026-11-05', 1_250_000));
  await saveTransaction(entry('yesterday', '2026-11-15', 50_000));
}

async function readDayLimits() {
  const transactions = await listTransactions(`${month}-01`, `${month}-30`);
  const budget = await getBudget(month);
  const allowance = computeDailyAllowance({ budget, transactions, today });
  const spentBeforeToday = sumByType(transactions, 'EXPENSE', `${month}-01`, '2026-11-15');
  const dayLimit = computeDayLimit({
    budget: budget?.amount ?? 0, incomeThisMonth: 0, spentBeforeToday, today,
  });
  return { allowance, dayLimit, spentBeforeToday };
}

test('TC16 (AC5, EC-04): xoá khoản chi hôm qua 50.000đ → hạn mức hôm nay 80.000 → 83.000; hoàn tác → 80.000', async () => {
  await seedTc3();

  const before = await readDayLimits();
  expect(before.spentBeforeToday).toBe(1_300_000);
  expect(before.allowance.dayLimit).toBe(80_000);
  expect(before.dayLimit.dayLimit).toBe(80_000);

  await deleteTransaction('yesterday', new Date('2026-11-16T03:00:00.000Z'));
  const afterDelete = await readDayLimits();
  expect(afterDelete.spentBeforeToday).toBe(1_250_000);
  expect(afterDelete.allowance.dayLimit).toBe(83_000);
  expect(afterDelete.dayLimit.dayLimit).toBe(83_000);

  await restoreTransaction('yesterday', new Date('2026-11-16T03:00:05.000Z'));
  const afterRestore = await readDayLimits();
  expect(afterRestore.allowance.dayLimit).toBe(80_000);
  expect(afterRestore.dayLimit.dayLimit).toBe(80_000);
  expect(afterRestore.allowance).toStrictEqual(before.allowance);
});
