import { applyAmountKey, canSaveAmount } from '@/logic/amountInput';
import { createTransaction } from '@/logic/createTransaction';
import { computeDailyAllowance, computeMonthUsage } from '@/logic/dailyAllowance';
import { sumByType } from '@/logic/sums';
import { initStorage } from '@/storage/db';
import { listEntryDates, listTransactions, saveTransaction } from '@/storage/transactions';
import type { MonthlyBudget, Transaction } from '@/types';
import { makeTestDb } from './helpers/sqljsDb';

// US07 — Ghi khoản thu (BR-10, BR-04, BR-21; budget-logic §4.4 TC7).
let seq = 0;
const newId = () => `inc-${(seq += 1)}`;

function budgetOf(amount: number, month: string): MonthlyBudget {
  return {
    month,
    amount,
    source: 'MANUAL',
    createdAt: `${month}-01T00:00:00.000Z`,
    updatedAt: `${month}-01T00:00:00.000Z`,
  };
}

function expense(amount: number, date: string): Transaction {
  return createTransaction(
    { type: 'EXPENSE', amount, categoryId: 'an_uong' },
    new Date(`${date}T10:00:00+07:00`),
    newId,
  );
}

function income(amount: number, date: string): Transaction {
  return createTransaction({ type: 'INCOME', amount }, new Date(`${date}T10:00:00+07:00`), newId);
}

describe('createTransaction với khoản thu (BR-10, AC2)', () => {
  test('INCOME: categoryId luôn null, ghi chú được cắt khoảng trắng, chưa xóa mềm', () => {
    const now = new Date(2026, 10, 5, 10);
    const result = createTransaction(
      { type: 'INCOME', amount: 1_200_000, categoryId: 'an_uong', note: '  Lương làm thêm  ' },
      now,
      newId,
    );

    expect(result.type).toBe('INCOME');
    expect(result.categoryId).toBeNull();
    expect(result.amount).toBe(1_200_000);
    expect(result.note).toBe('Lương làm thêm');
    expect(result.date).toBe('2026-11-05');
    expect(result.deletedAt).toBeNull();
  });

  test('TC12/TC13: số tiền 0 không lưu được; vượt 99.999.999 báo ERR_AMOUNT_MAX', () => {
    expect(canSaveAmount(0)).toBe(false);
    expect(applyAmountKey(99_999_999, '1')).toEqual({ value: 99_999_999, error: 'ERR_AMOUNT_MAX' });
  });

  test('TC15: ghi chú tiếng Việt 150 ký tự bị cắt đúng 100 code point', () => {
    const note = 'Ấ'.repeat(150);
    const result = createTransaction({ type: 'INCOME', amount: 50_000, note }, new Date(2026, 10, 5, 10), newId);

    expect([...(result.note ?? '')]).toHaveLength(100);
    expect(result.note).toBe('Ấ'.repeat(100));
  });
});

describe('khoản thu trong quỹ tháng (AC4 TC7, AC6)', () => {
  test('TC7: thu 1.200.000 ngày 05/11 → hạn mức ngày 16/11 là 113.000, SAFE', () => {
    const today = '2026-11-16';
    const items = [
      expense(1_000_000, '2026-11-03'),
      expense(1_000_000, '2026-11-15'),
      createTransaction({ type: 'INCOME', amount: 1_200_000 }, new Date(2026, 10, 5, 10), newId),
    ];

    expect(computeDailyAllowance({ budget: budgetOf(2_500_000, '2026-11'), transactions: items, today })).toStrictEqual({
      status: 'SAFE',
      dayLimit: 113_000,
      remainingToday: 113_000,
      overBy: 0,
    });

    const incomeThisMonth = sumByType(items, 'INCOME', '2026-11-01', '2026-11-30');
    const spentThisMonth = sumByType(items, 'EXPENSE', '2026-11-01', '2026-11-30');
    // SPEC gọi các trường này là totalBudget/spent; kiểu thật của computeMonthUsage là base/used.
    expect(computeMonthUsage({ budget: 2_500_000, incomeThisMonth, spentThisMonth })).toStrictEqual({
      percent: 54,
      used: 2_000_000,
      base: 3_700_000,
    });
  });

  test('khoản thu ngày 28 và 30/11 chỉ cộng vào quỹ tháng 11, không sang tháng 12', () => {
    const items = [income(500_000, '2026-11-28'), income(700_000, '2026-11-30')];
    const nov = computeDailyAllowance({ budget: budgetOf(3_000_000, '2026-11'), transactions: items, today: '2026-11-30' });
    const dec = computeDailyAllowance({ budget: budgetOf(3_100_000, '2026-12'), transactions: items, today: '2026-12-01' });

    // 11/30: quỹ đầu ngày = 3.000.000 + 1.200.000 = 4.200.000, còn 1 ngày.
    expect(nov).toMatchObject({ status: 'SAFE', dayLimit: 4_200_000 });
    // 12/01: chỉ có ngân sách 3.100.000 / 31 ngày = 100.000, không cộng thu của tháng 11.
    expect(dec).toMatchObject({ status: 'SAFE', dayLimit: 100_000, remainingToday: 100_000 });
  });
});

describe('khoản thu không làm sai số tiền đã chi hôm nay (AC5)', () => {
  const today = '2026-11-20';

  test('chỉ có khoản thu → đã chi hôm nay bằng 0', () => {
    expect(sumByType([income(1_200_000, today)], 'EXPENSE', today, today)).toBe(0);
  });

  test('thu và chi cùng ngày → chỉ khoản chi được tính', () => {
    const items = [income(1_200_000, today), expense(47_000, today)];
    expect(sumByType(items, 'EXPENSE', today, today)).toBe(47_000);
    expect(sumByType(items, 'INCOME', today, today)).toBe(1_200_000);
  });
});

test('chưa có ngân sách + có khoản thu → NO_BUDGET, không ném lỗi', () => {
  expect(() => computeDailyAllowance({ budget: null, transactions: [income(1_200_000, '2026-11-20')], today: '2026-11-20' }))
    .not.toThrow();
  expect(computeDailyAllowance({ budget: null, transactions: [income(1_200_000, '2026-11-20')], today: '2026-11-20' }))
    .toMatchObject({ status: 'NO_BUDGET' });
});

describe('SQLite round-trip khoản thu', () => {
  let db: Awaited<ReturnType<typeof makeTestDb>>;

  beforeEach(async () => {
    db = await makeTestDb();
    await initStorage(db);
  });

  afterEach(() => db.close());

  test('lưu INCOME (categoryId null) rồi đọc lại đủ trường, listEntryDates có ngày đó', async () => {
    const saved = createTransaction(
      { type: 'INCOME', amount: 1_200_000, note: '  Lương làm thêm  ' },
      new Date(2026, 10, 5, 10),
      newId,
    );
    await saveTransaction(saved);

    const [read] = await listTransactions('2026-11-01', '2026-11-30');
    expect(read).toStrictEqual(saved);
    expect(read).toMatchObject({ type: 'INCOME', categoryId: null, amount: 1_200_000, note: 'Lương làm thêm' });
    expect(await listEntryDates('2026-11-01', '2026-11-30')).toContain('2026-11-05');
  });
});
