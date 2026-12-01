import { budgetPreview, createMonthlyBudget } from '@/logic/budgetForm';
import { computeDailyAllowance } from '@/logic/dailyAllowance';
import { computeReservedFixedCosts } from '@/logic/reservedFixedCosts';
import type { MonthlyBudget, RecurringOccurrence, RecurringRule, Transaction } from '@/types';

// Số liệu lấy từ US09b mục 5 (TC21–TC23) và budget-logic §4.4: tháng 11/2026 có 30 ngày.
const NOV = '2026-11';

function rent(patch: Partial<RecurringRule> = {}): RecurringRule {
  return {
    id: 'rent',
    type: 'EXPENSE',
    amount: 1_200_000,
    amountIsEstimate: false,
    categoryId: 'nha_tro',
    note: 'Tiền trọ',
    frequency: 'MONTHLY',
    interval: 1,
    startDate: '2026-11-05',
    endDate: null,
    maxOccurrences: null,
    dayOfMonth: 5,
    postingMode: 'CONFIRM',
    remindDaysBefore: 0,
    isFixedCost: true,
    nextDueDate: '2026-11-05',
    generatedCount: 0,
    status: 'ACTIVE',
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...patch,
  };
}

function occurrence(patch: Partial<RecurringOccurrence> = {}): RecurringOccurrence {
  return {
    id: 'occ-1',
    ruleId: 'rent',
    dueDate: '2026-11-05',
    expectedAmount: 1_200_000,
    status: 'PENDING',
    transactionId: null,
    createdAt: '2026-11-05T00:00:00.000Z',
    updatedAt: '2026-11-05T00:00:00.000Z',
    ...patch,
  };
}

function budget(amount: number, reserveFixedCosts?: boolean): MonthlyBudget {
  return {
    month: NOV,
    amount,
    source: 'MANUAL',
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...(reserveFixedCosts === undefined ? {} : { reserveFixedCosts }),
  };
}

function spend(id: string, amount: number, date: string): Transaction {
  return {
    id,
    type: 'EXPENSE',
    amount,
    categoryId: 'an_uong',
    date,
    createdAt: `${date}T01:00:00.000Z`,
    updatedAt: `${date}T01:00:00.000Z`,
    deletedAt: null,
  };
}

function rentTx(date: string): Transaction {
  return { ...spend('rent-tx', 1_200_000, date), categoryId: 'nha_tro', source: 'RECURRING', recurringOccurrenceId: 'occ-1' };
}

describe('computeReservedFixedCosts (US09b, BR-25)', () => {
  test('kỳ tương lai trong tháng chưa có occurrence → cộng rule.amount', () => {
    const result = computeReservedFixedCosts({ month: NOV, rules: [rent()], occurrences: [] });
    expect(result.total).toBe(1_200_000);
    expect(result.count).toBe(1);
    expect(result.postedTodayFixedTxIds.size).toBe(0);
  });

  test('kỳ PENDING cộng expectedAmount (không cộng đúp với kỳ rule trùng ngày)', () => {
    const result = computeReservedFixedCosts({
      month: NOV,
      rules: [rent()], // nextDueDate vẫn 05/11: cặp (rent, 05/11) đã có occurrence
      occurrences: [occurrence({ expectedAmount: 1_300_000 })],
    });
    expect(result).toMatchObject({ total: 1_300_000, count: 1 });
  });

  test('POSTED không cộng vào total, chỉ ghi nhận transactionId (TC22 — tránh trừ 2 lần)', () => {
    const result = computeReservedFixedCosts({
      month: NOV,
      rules: [rent({ nextDueDate: '2026-12-05', generatedCount: 1 })],
      occurrences: [occurrence({ status: 'POSTED', transactionId: 'rent-tx' })],
    });
    expect(result.total).toBe(0);
    expect(result.count).toBe(0);
    expect([...result.postedTodayFixedTxIds]).toEqual(['rent-tx']);
  });

  test('AC4: SKIPPED không dành sẵn và không vào tập giao dịch', () => {
    const result = computeReservedFixedCosts({
      month: NOV,
      rules: [rent({ nextDueDate: '2026-12-05', generatedCount: 1 })],
      occurrences: [occurrence({ status: 'SKIPPED' })],
    });
    expect(result.total).toBe(0);
    expect(result.count).toBe(0);
    expect(result.postedTodayFixedTxIds.size).toBe(0);
  });

  test('POSTED nhưng không có transactionId (dữ liệu lỗi) → bỏ qua, không ném', () => {
    const result = computeReservedFixedCosts({
      month: NOV,
      rules: [rent({ nextDueDate: '2026-12-05' })],
      occurrences: [occurrence({ status: 'POSTED', transactionId: null })],
    });
    expect(result).toMatchObject({ total: 0, count: 0 });
    expect(result.postedTodayFixedTxIds.size).toBe(0);
  });

  test.each([
    ['khoản thu', { type: 'INCOME' as const, categoryId: null }],
    ['quy tắc tạm dừng', { status: 'PAUSED' as const }],
    ['quy tắc đã kết thúc', { status: 'ENDED' as const, nextDueDate: null }],
    ['không đánh dấu cố định', { isFixedCost: false }],
  ])('%s không bao giờ dành sẵn (kể cả có occurrence PENDING)', (_name, patch) => {
    const result = computeReservedFixedCosts({
      month: NOV,
      rules: [rent(patch)],
      occurrences: [occurrence({ status: 'PENDING' }), occurrence({ id: 'occ-2', dueDate: '2026-11-20' })],
    });
    expect(result).toMatchObject({ total: 0, count: 0 });
    expect(result.postedTodayFixedTxIds.size).toBe(0);
  });

  test('nhiều khoản cố định: tiền trọ + tiền điện (PENDING 280.000 đã sửa) + gói cước tương lai', () => {
    const water = rent({ id: 'water', note: 'Tiền điện', amount: 250_000, dayOfMonth: 10, startDate: '2026-11-10', nextDueDate: '2026-11-10' });
    const data = rent({ id: 'data', note: 'Gói 4G', amount: 70_000, dayOfMonth: 25, startDate: '2026-11-25', nextDueDate: '2026-11-25' });
    const result = computeReservedFixedCosts({
      month: NOV,
      rules: [rent(), water, data],
      occurrences: [occurrence({ id: 'o-water', ruleId: 'water', dueDate: '2026-11-10', expectedAmount: 280_000 })],
    });
    expect(result).toMatchObject({ total: 1_200_000 + 280_000 + 70_000, count: 3 });
  });

  test('chỉ xét occurrence trong tháng đang tính và đúng quy tắc', () => {
    const result = computeReservedFixedCosts({
      month: NOV,
      rules: [rent()],
      occurrences: [
        occurrence({ id: 'oct', dueDate: '2026-10-05', status: 'PENDING', expectedAmount: 999_000 }),
        occurrence({ id: 'other', ruleId: 'unknown', dueDate: '2026-11-07', status: 'PENDING', expectedAmount: 888_000 }),
      ],
    });
    expect(result).toMatchObject({ total: 1_200_000, count: 1 }); // chỉ kỳ tương lai 05/11 của rule
  });

  test('khoản cố định hằng tuần: mỗi kỳ trong tháng đều dành sẵn', () => {
    const weekly = rent({ frequency: 'WEEKLY', dayOfMonth: null, amount: 100_000, startDate: '2026-11-02', nextDueDate: '2026-11-02' });
    expect(computeReservedFixedCosts({ month: NOV, rules: [weekly], occurrences: [] })).toMatchObject({
      total: 500_000,
      count: 5,
    });
  });

  test('tháng không có kỳ nào → 0', () => {
    expect(computeReservedFixedCosts({ month: '2026-12', rules: [rent({ nextDueDate: '2027-01-05' })], occurrences: [] })).toMatchObject({
      total: 0,
      count: 0,
    });
  });

  test('hàm thuần: không đổi đầu vào', () => {
    const rules = [rent()];
    const occurrences = [occurrence()];
    const snapshot = JSON.stringify({ rules, occurrences });
    computeReservedFixedCosts({ month: NOV, rules, occurrences });
    expect(JSON.stringify({ rules, occurrences })).toBe(snapshot);
  });
});

describe('Công thức 10.2 với dành sẵn khoản cố định (TC21–TC23)', () => {
  const allowance = (
    today: string,
    transactions: Transaction[],
    reserved: ReturnType<typeof computeReservedFixedCosts>,
    reserveOn = true,
  ) =>
    computeDailyAllowance({
      budget: budget(3_000_000, reserveOn),
      transactions,
      today,
      reservedAmount: reserveOn ? reserved.total : 0,
      reservedTodayTransactionIds: reserveOn ? reserved.postedTodayFixedTxIds : undefined,
    });

  test('TC21 / AC1: 01/11, chi 0, tiền trọ 1.200.000 ngày 05/11 → reserved = 1.200.000, hạn mức 60.000, SAFE', () => {
    const reserved = computeReservedFixedCosts({ month: NOV, rules: [rent()], occurrences: [] });
    expect(reserved.total).toBe(1_200_000);
    expect(allowance('2026-11-01', [], reserved)).toStrictEqual({
      status: 'SAFE', dayLimit: 60_000, remainingToday: 60_000, overBy: 0,
    });
  });

  test('TC22 / AC2: 05/11 xác nhận tiền trọ (POSTED hôm nay) → reserved = 0, không trừ 2 lần, hạn mức vẫn 60.000', () => {
    const transactions = [
      ...[1, 2, 3, 4].map((d) => spend(`d${d}`, 60_000, `2026-11-0${d}`)), // chi trước hôm nay 240.000
      rentTx('2026-11-05'),
    ];
    const reserved = computeReservedFixedCosts({
      month: NOV,
      rules: [rent({ nextDueDate: '2026-12-05', generatedCount: 1 })],
      occurrences: [occurrence({ status: 'POSTED', transactionId: 'rent-tx' })],
    });
    expect(reserved.total).toBe(0);

    // Trước khi xác nhận: reserved 1.200.000 → hạn mức 05/11 = (3.000.000 − 240.000 − 1.200.000) ÷ 26 = 60.000.
    const before = computeDailyAllowance({
      budget: budget(3_000_000, true), transactions: transactions.slice(0, 4), today: '2026-11-05', reservedAmount: 1_200_000,
    });
    expect(before).toStrictEqual({ status: 'SAFE', dayLimit: 60_000, remainingToday: 60_000, overBy: 0 });

    // Sau khi xác nhận: khoản trọ chuyển từ "dành sẵn" sang "đã chi" — hạn mức không nhảy, không trừ đúp.
    expect(allowance('2026-11-05', transactions, reserved)).toStrictEqual(before);

    // Có chi thêm 30.000 trong ngày: chỉ khoản tự do mới trừ vào "hôm nay còn được tiêu".
    expect(allowance('2026-11-05', [...transactions, spend('coffee', 30_000, '2026-11-05')], reserved)).toStrictEqual({
      status: 'SAFE', dayLimit: 60_000, remainingToday: 30_000, overBy: 0,
    });
  });

  test('TC22: sang 06/11 (ngày 01–05 tiêu đúng 60.000) → hạn mức vẫn 60.000 (1.500.000 ÷ 25)', () => {
    const transactions = [
      ...[1, 2, 3, 4, 5].map((d) => spend(`d${d}`, 60_000, `2026-11-0${d}`)),
      rentTx('2026-11-05'),
    ];
    const reserved = computeReservedFixedCosts({
      month: NOV,
      rules: [rent({ nextDueDate: '2026-12-05', generatedCount: 1 })],
      occurrences: [occurrence({ status: 'POSTED', transactionId: 'rent-tx' })],
    });
    expect(allowance('2026-11-06', transactions, reserved)).toStrictEqual({
      status: 'SAFE', dayLimit: 60_000, remainingToday: 60_000, overBy: 0,
    });
  });

  test('TC22: khoản trọ ghi muộn (xác nhận 07/11, date = hạn 05/11) vẫn không làm hạn mức nhảy', () => {
    const early = [1, 2, 3, 4, 5, 6].map((d) => spend(`d${d}`, 60_000, `2026-11-0${d}`));
    const pending = computeReservedFixedCosts({
      month: NOV, rules: [rent({ nextDueDate: '2026-12-05', generatedCount: 1 })], occurrences: [occurrence()],
    });
    const posted = computeReservedFixedCosts({
      month: NOV,
      rules: [rent({ nextDueDate: '2026-12-05', generatedCount: 1 })],
      occurrences: [occurrence({ status: 'POSTED', transactionId: 'rent-tx' })],
    });
    const beforeConfirm = allowance('2026-11-07', early, pending);
    const afterConfirm = allowance('2026-11-07', [...early, rentTx('2026-11-05')], posted);
    expect(afterConfirm).toStrictEqual(beforeConfirm);
    expect(beforeConfirm.dayLimit).toBe(Math.floor((3_000_000 - 360_000 - 1_200_000) / 24 / 1000) * 1000);
  });

  test('TC23 / AC3: cùng TC21 nhưng reserveFixedCosts = false → reserved = 0, hạn mức 100.000 (khớp R1)', () => {
    const reserved = computeReservedFixedCosts({ month: NOV, rules: [rent()], occurrences: [] });
    expect(allowance('2026-11-01', [], reserved, false)).toStrictEqual({
      status: 'SAFE', dayLimit: 100_000, remainingToday: 100_000, overBy: 0,
    });
    expect(allowance('2026-11-01', [], reserved, false)).toStrictEqual(
      computeDailyAllowance({ budget: budget(3_000_000), transactions: [], today: '2026-11-01' }),
    );
  });

  test('AC4: bỏ qua kỳ trọ (SKIPPED) → không còn dành sẵn → hạn mức tăng lên 100.000', () => {
    const reserved = computeReservedFixedCosts({
      month: NOV,
      rules: [rent({ nextDueDate: '2026-12-05', generatedCount: 1 })],
      occurrences: [occurrence({ status: 'SKIPPED' })],
    });
    expect(allowance('2026-11-01', [], reserved).dayLimit).toBe(100_000);
  });

  test('AC5: dành sẵn ≥ quỹ còn lại → OUT_OF_BUDGET, không ném lỗi', () => {
    const reserved = computeReservedFixedCosts({
      month: NOV, rules: [rent({ amount: 3_000_000 })], occurrences: [],
    });
    expect(allowance('2026-11-01', [], reserved)).toStrictEqual({
      status: 'OUT_OF_BUDGET', dayLimit: null, remainingToday: 0, overBy: 0,
    });
    const over = computeReservedFixedCosts({ month: NOV, rules: [rent({ amount: 3_500_000 })], occurrences: [] });
    expect(allowance('2026-11-01', [], over)).toMatchObject({ status: 'OUT_OF_BUDGET', dayLimit: null, remainingToday: 0 });
  });
});

describe('budgetPreview & createMonthlyBudget (US09b)', () => {
  test('AC6: khung xem trước trừ reservedAmount → 60.000; không truyền → 100.000 như cũ', () => {
    const input = { amount: 3_000_000, transactions: [], today: '2026-11-01' };
    expect(budgetPreview(input)).toEqual({ dayLimit: 100_000, spentThisMonth: 0, daysLeft: 30 });
    expect(budgetPreview({ ...input, reservedAmount: 0 })).toEqual(budgetPreview(input));
    expect(budgetPreview({ ...input, reservedAmount: 1_200_000 })).toEqual({
      dayLimit: 60_000, spentThisMonth: 0, daysLeft: 30,
    });
  });

  test('xem trước vẫn đúng khi đã chi: 16/11 chi trước 1.800.000, dành sẵn 300.000 → (3.000.000 − 1.800.000 − 300.000) ÷ 15 = 60.000', () => {
    const transactions = [spend('a', 1_800_000, '2026-11-10')];
    expect(budgetPreview({ amount: 3_000_000, transactions, today: '2026-11-16', reservedAmount: 300_000 }).dayLimit).toBe(60_000);
  });

  test('dành sẵn vượt quỹ → dayLimit 0 (không âm)', () => {
    expect(budgetPreview({ amount: 1_000_000, transactions: [], today: '2026-11-01', reservedAmount: 5_000_000 }).dayLimit).toBe(0);
  });

  test('createMonthlyBudget: chỉ ghi reserveFixedCosts khi caller truyền', () => {
    const now = new Date(2026, 10, 15, 9, 30);
    expect(createMonthlyBudget({ amount: 3_000_000, source: 'MANUAL' }, now)).not.toHaveProperty('reserveFixedCosts');
    expect(createMonthlyBudget({ amount: 3_000_000, source: 'MANUAL', reserveFixedCosts: true }, now)).toMatchObject({
      month: NOV, reserveFixedCosts: true,
    });
    expect(createMonthlyBudget({ amount: 3_000_000, source: 'MANUAL', reserveFixedCosts: false }, now)).toMatchObject({
      reserveFixedCosts: false,
    });
  });
});
