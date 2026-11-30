import type { Transaction } from '@/types';
import { budgetPreview, budgetSource, createMonthlyBudget } from '@/logic/budgetForm';
import { formatMonthYear, previousMonth } from '@/utils/date';

function tx(
  id: string,
  type: Transaction['type'],
  amount: number,
  date: string,
  patch: Partial<Transaction> = {},
): Transaction {
  return {
    id,
    type,
    amount,
    categoryId: type === 'EXPENSE' ? 'an_uong' : null,
    date,
    createdAt: `${date}T08:00:00.000Z`,
    updatedAt: `${date}T08:00:00.000Z`,
    deletedAt: null,
    ...patch,
  };
}

describe('budgetSource (Review Focus #4)', () => {
  test('dùng gợi ý và giữ nguyên số → COPIED_FROM_PREVIOUS', () => {
    expect(budgetSource(3_000_000, 3_000_000, true)).toBe('COPIED_FROM_PREVIOUS');
  });

  test('bấm "Dùng lại số này" rồi sửa số → MANUAL', () => {
    expect(budgetSource(3_500_000, 3_000_000, true)).toBe('MANUAL');
  });

  test('không bấm dùng lại dù trùng số → MANUAL', () => {
    expect(budgetSource(3_000_000, 3_000_000, false)).toBe('MANUAL');
  });

  test('không có gợi ý → MANUAL', () => {
    expect(budgetSource(3_000_000, null, true)).toBe('MANUAL');
    expect(budgetSource(3_000_000, null, false)).toBe('MANUAL');
  });
});

describe('budgetPreview', () => {
  test('TC1/AC1: ngày 01/11, 3.000.000, chưa chi → 100.000, chi 0, còn 30 ngày', () => {
    expect(budgetPreview({ amount: 3_000_000, transactions: [], today: '2026-11-01' })).toStrictEqual({
      dayLimit: 100_000,
      spentThisMonth: 0,
      daysLeft: 30,
    });
  });

  test('AC8: ngày 20/11, chi trước hôm nay 1.530.000 + hôm nay 47.000 → đã chi tháng này 1.577.000', () => {
    const transactions = [
      tx('a', 'EXPENSE', 1_000_000, '2026-11-05'),
      tx('b', 'EXPENSE', 530_000, '2026-11-19'),
      tx('c', 'EXPENSE', 47_000, '2026-11-20'),
    ];
    const result = budgetPreview({ amount: 3_000_000, transactions, today: '2026-11-20' });
    expect(result.spentThisMonth).toBe(1_577_000);
    expect(result.daysLeft).toBe(11);
    // Hạn mức chỉ trừ chi trước hôm nay: (3.000.000 − 1.530.000) / 11 = 133.636 → 133.000.
    expect(result.dayLimit).toBe(133_000);
  });

  test('có thu trong tháng cộng vào quỹ (TC7)', () => {
    const transactions = [
      tx('e', 'EXPENSE', 2_000_000, '2026-11-10'),
      tx('i', 'INCOME', 1_200_000, '2026-11-12'),
    ];
    const result = budgetPreview({ amount: 2_500_000, transactions, today: '2026-11-16' });
    expect(result).toStrictEqual({ dayLimit: 113_000, spentThisMonth: 2_000_000, daysLeft: 15 });
  });

  test('bỏ giao dịch đã xóa mềm (deletedAt !== null)', () => {
    const transactions = [
      tx('keep', 'EXPENSE', 100_000, '2026-11-03'),
      tx('gone', 'EXPENSE', 900_000, '2026-11-04', { deletedAt: '2026-11-05T00:00:00.000Z' }),
      tx('goneIncome', 'INCOME', 5_000_000, '2026-11-04', { deletedAt: '2026-11-05T00:00:00.000Z' }),
    ];
    const result = budgetPreview({ amount: 3_000_000, transactions, today: '2026-11-10' });
    expect(result.spentThisMonth).toBe(100_000);
    // (3.000.000 − 100.000) / 21 = 138.095 → 138.000
    expect(result.dayLimit).toBe(138_000);
  });

  test('bỏ giao dịch ngoài tháng hiện tại', () => {
    const transactions = [
      tx('prev', 'EXPENSE', 400_000, '2026-10-31'),
      tx('next', 'EXPENSE', 400_000, '2026-12-01'),
      tx('in', 'EXPENSE', 50_000, '2026-11-02'),
    ];
    const result = budgetPreview({ amount: 3_000_000, transactions, today: '2026-11-10' });
    expect(result.spentThisMonth).toBe(50_000);
  });

  test('ngày 01: chi hôm nay tính vào spentThisMonth nhưng không trừ vào hạn mức', () => {
    const result = budgetPreview({
      amount: 3_000_000,
      transactions: [tx('t', 'EXPENSE', 47_000, '2026-11-01')],
      today: '2026-11-01',
    });
    expect(result).toStrictEqual({ dayLimit: 100_000, spentThisMonth: 47_000, daysLeft: 30 });
  });

  test('TC8/Review Focus #1: ngày cuối tháng, xem trước = toàn bộ quỹ còn lại', () => {
    const result = budgetPreview({
      amount: 3_000_000,
      transactions: [tx('big', 'EXPENSE', 2_950_000, '2026-11-20')],
      today: '2026-11-30',
    });
    expect(result).toStrictEqual({ dayLimit: 50_000, spentThisMonth: 2_950_000, daysLeft: 1 });
  });

  test('TC11: chi nhiều ngày 01, đặt muộn ngày 02 → hạn mức 0', () => {
    const result = budgetPreview({
      amount: 3_000_000,
      transactions: [tx('t', 'EXPENSE', 2_990_000, '2026-11-01')],
      today: '2026-11-02',
    });
    expect(result.dayLimit).toBe(0);
    expect(result.spentThisMonth).toBe(2_990_000);
  });

  test('ngân sách thấp hơn số đã chi → hạn mức 0, không âm', () => {
    const result = budgetPreview({
      amount: 500_000,
      transactions: [tx('t', 'EXPENSE', 800_000, '2026-11-05')],
      today: '2026-11-10',
    });
    expect(result.dayLimit).toBe(0);
    expect(result.spentThisMonth).toBe(800_000);
  });
});

describe('createMonthlyBudget (Review Focus #2)', () => {
  test('lấy tháng tại thời điểm bấm lưu, createdAt = updatedAt = now ISO', () => {
    const now = new Date(2026, 10, 15, 9, 30, 0);
    expect(createMonthlyBudget({ amount: 3_000_000, source: 'MANUAL' }, now)).toStrictEqual({
      month: '2026-11',
      amount: 3_000_000,
      source: 'MANUAL',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
  });

  test('mở lúc 23:59 cuối tháng, bấm lúc 00:00:01 ngày 1 tháng mới → lưu cho tháng mới', () => {
    const opened = new Date(2026, 10, 30, 23, 59, 0);
    const pressed = new Date(2026, 11, 1, 0, 0, 1);
    expect(createMonthlyBudget({ amount: 2_000_000, source: 'MANUAL' }, opened).month).toBe('2026-11');
    expect(createMonthlyBudget({ amount: 2_000_000, source: 'MANUAL' }, pressed).month).toBe('2026-12');
  });

  test('truyền source COPIED_FROM_PREVIOUS và qua năm 00:00:01 ngày 01/01', () => {
    const created = createMonthlyBudget(
      { amount: 2_800_000, source: 'COPIED_FROM_PREVIOUS' },
      new Date(2027, 0, 1, 0, 0, 1),
    );
    expect(created.month).toBe('2027-01');
    expect(created.source).toBe('COPIED_FROM_PREVIOUS');
  });
});

describe('helper ngày tháng thuần (utils/date)', () => {
  test('previousMonth xử lý đầu năm', () => {
    expect(previousMonth('2026-12')).toBe('2026-11');
    expect(previousMonth('2026-11')).toBe('2026-10');
    expect(previousMonth('2027-01')).toBe('2026-12');
  });

  test('formatMonthYear → mm/yyyy', () => {
    expect(formatMonthYear('2026-11')).toBe('11/2026');
    expect(formatMonthYear('2027-02')).toBe('02/2027');
  });
});
