import {
  computeCashflowSummary,
  filterCategoryTransactions,
  formatExpenseComparison,
  resolveReportPeriod,
  stepReportPeriod,
} from '@/logic/reportPeriods';
import type { CategoryId, Transaction } from '@/types';

let seq = 0;
function tx(overrides: Partial<Transaction> & { amount: number }): Transaction {
  seq += 1;
  return {
    id: `t${seq}`,
    type: 'EXPENSE',
    categoryId: 'an_uong',
    date: '2026-11-10',
    createdAt: '2026-11-10T05:00:00.000Z',
    updatedAt: '2026-11-10T05:00:00.000Z',
    deletedAt: null,
    ...overrides,
  };
}
const expense = (amount: number, date: string, categoryId: CategoryId = 'an_uong') =>
  tx({ amount, date, categoryId });
const income = (amount: number, date: string) =>
  tx({ type: 'INCOME', categoryId: null, amount, date });

describe('AR1: stepReportPeriod / resolveReportPeriod', () => {
  const today = '2026-11-20';
  const first = '2026-09-10';

  test('tháng: lùi 1 → Tháng 10, lùi 2 → Tháng 9 và canPrev = false, lùi 3 bị chặn', () => {
    const oct = stepReportPeriod('month', 0, -1, today, first);
    expect(oct).toMatchObject({
      offset: -1,
      label: 'Tháng 10/2026',
      range: { from: '2026-10-01', to: '2026-10-31' },
      canPrev: true,
      canNext: true,
      prevMonthRange: { from: '2026-09-01', to: '2026-09-30' },
    });

    const sep = stepReportPeriod('month', oct.offset, -1, today, first);
    expect(sep).toMatchObject({
      offset: -2,
      label: 'Tháng 09/2026',
      range: { from: '2026-09-01', to: '2026-09-30' },
      canPrev: false,
      canNext: true,
    });

    const blocked = stepReportPeriod('month', sep.offset, -1, today, first);
    expect(blocked.offset).toBe(-2);
    expect(blocked.range).toEqual({ from: '2026-09-01', to: '2026-09-30' });
    expect(blocked.canPrev).toBe(false);
  });

  test('tháng: kỳ hiện tại canNext = false, tiến vượt biên bị chặn', () => {
    const current = resolveReportPeriod('month', 0, today, first);
    expect(current).toMatchObject({
      offset: 0,
      label: 'Tháng 11/2026',
      range: { from: '2026-11-01', to: '2026-11-30' },
      canNext: false,
      canPrev: true,
      prevMonthRange: { from: '2026-10-01', to: '2026-10-31' },
    });
    expect(stepReportPeriod('month', 0, 1, today, first).offset).toBe(0);
    expect(stepReportPeriod('month', -2, 1, today, first).offset).toBe(-1);
  });

  test('offset ngoài biên được kẹp về [minOffset, 0]', () => {
    expect(resolveReportPeriod('month', -99, today, first).offset).toBe(-2);
    expect(resolveReportPeriod('month', 5, today, first).offset).toBe(0);
  });

  test('tháng: firstOpenDate cùng tháng hiện tại → cả hai nút vô hiệu', () => {
    const w = resolveReportPeriod('month', -3, today, '2026-11-02');
    expect(w).toMatchObject({ offset: 0, canPrev: false, canNext: false });
  });

  test('tháng: lùi qua năm (tháng 1/2027 → 12/2026, prevMonthRange tháng 11)', () => {
    const w = stepReportPeriod('month', 0, -1, '2027-01-15', '2026-10-01');
    expect(w.label).toBe('Tháng 12/2026');
    expect(w.range).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(w.prevMonthRange).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(resolveReportPeriod('month', 0, '2027-01-15', '2026-10-01').prevMonthRange).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });

  test('tuần: T2 → CN, nhãn dd/mm – dd/mm, prevMonthRange = null', () => {
    const current = resolveReportPeriod('week', 0, today, first);
    expect(current).toMatchObject({
      offset: 0,
      label: '16/11 – 22/11',
      range: { from: '2026-11-16', to: '2026-11-22' },
      canNext: false,
      canPrev: true,
      prevMonthRange: null,
    });
    const prev = stepReportPeriod('week', 0, -1, today, first);
    expect(prev.label).toBe('09/11 – 15/11');
    expect(prev.prevMonthRange).toBeNull();
  });

  test('tuần: Chủ Nhật thuộc tuần kết thúc hôm đó', () => {
    const w = resolveReportPeriod('week', 0, '2026-11-22', first);
    expect(w.range).toEqual({ from: '2026-11-16', to: '2026-11-22' });
  });

  test('tuần: giao năm 2026-12-28 – 2027-01-03, lùi chạm biên firstOpenDate', () => {
    const today2 = '2027-01-01';
    const first2 = '2026-12-10';
    const cur = resolveReportPeriod('week', 0, today2, first2);
    expect(cur.range).toEqual({ from: '2026-12-28', to: '2027-01-03' });
    expect(cur.label).toBe('28/12 – 03/01');

    const w1 = stepReportPeriod('week', 0, -1, today2, first2);
    expect(w1.range).toEqual({ from: '2026-12-21', to: '2026-12-27' });
    expect(w1.canPrev).toBe(true);

    // 2026-12-10 là Thứ Năm → tuần 07/12 – 13/12 là tuần đầu: lùi 3 tuần so với 28/12.
    const w3 = stepReportPeriod('week', -2, -1, today2, first2);
    expect(w3.range).toEqual({ from: '2026-12-07', to: '2026-12-13' });
    expect(w3.canPrev).toBe(false);
    expect(stepReportPeriod('week', w3.offset, -1, today2, first2).offset).toBe(-3);
  });

  test('tuần: lùi từ đầu tháng 1 về tuần giao năm', () => {
    const w = stepReportPeriod('week', 0, -1, '2027-01-08', '2026-12-01');
    expect(w.range).toEqual({ from: '2026-12-28', to: '2027-01-03' });
  });

  test('phòng vệ: firstOpenDate > today coi như today (không lùi được)', () => {
    for (const period of ['week', 'month'] as const) {
      const w = stepReportPeriod(period, 0, -1, today, '2027-03-01');
      expect(w.offset).toBe(0);
      expect(w.canPrev).toBe(false);
      expect(w.canNext).toBe(false);
    }
  });

  test('phòng vệ: offset không hợp lệ (NaN, số lẻ) không làm hỏng kết quả', () => {
    expect(resolveReportPeriod('month', Number.NaN, today, first).offset).toBe(0);
    expect(resolveReportPeriod('month', -1.7, today, first).offset).toBe(-1);
  });
});

describe('AR2: computeCashflowSummary & formatExpenseComparison', () => {
  const current = { from: '2026-11-01', to: '2026-11-30' };
  const prev = { from: '2026-10-01', to: '2026-10-31' };

  test('thu 3.700.000, chi 2.000.000, tháng trước chi 2.500.000 → net 1.700.000, giảm 20%', () => {
    const summary = computeCashflowSummary(
      [
        income(3_700_000, '2026-11-02'),
        expense(1_200_000, '2026-11-05'),
        expense(800_000, '2026-11-30', 'nha_tro'),
        expense(2_500_000, '2026-10-15'),
        income(9_000_000, '2026-10-20'), // thu tháng trước: không tính
        expense(777_000, '2026-12-01'), // ngoài cả hai kỳ
      ],
      current,
      prev,
    );
    expect(summary).toEqual({
      totalIncome: 3_700_000,
      totalExpense: 2_000_000,
      net: 1_700_000,
      prevMonthExpense: 2_500_000,
      changePercent: -20,
      direction: 'DOWN',
    });
    expect(formatExpenseComparison(summary)).toBe('Giảm 20% so với tháng trước');
  });

  test('tăng 25%', () => {
    const summary = computeCashflowSummary(
      [expense(2_500_000, '2026-11-05'), expense(2_000_000, '2026-10-05')],
      current,
      prev,
    );
    expect(summary.changePercent).toBe(25);
    expect(summary.direction).toBe('UP');
    expect(formatExpenseComparison(summary)).toBe('Tăng 25% so với tháng trước');
  });

  test('bằng nhau → 0%, EQUAL, "Bằng tháng trước"', () => {
    const summary = computeCashflowSummary(
      [expense(1_000_000, '2026-11-05'), expense(1_000_000, '2026-10-05')],
      current,
      prev,
    );
    expect(summary.changePercent).toBe(0);
    expect(summary.direction).toBe('EQUAL');
    expect(formatExpenseComparison(summary)).toBe('Bằng tháng trước');
  });

  test('chênh lệch nhỏ làm tròn về 0% thì vẫn là EQUAL', () => {
    const summary = computeCashflowSummary(
      [expense(1_000_001, '2026-11-05'), expense(1_000_000, '2026-10-05')],
      current,
      prev,
    );
    expect(summary.changePercent).toBe(0);
    expect(summary.direction).toBe('EQUAL');
  });

  test('chi nhiều hơn thu → net âm (số nguyên)', () => {
    const summary = computeCashflowSummary(
      [
        income(500_000, '2026-11-01'),
        expense(1_250_000, '2026-11-02'),
        expense(1_000_000, '2026-10-02'),
      ],
      current,
      prev,
    );
    expect(summary.net).toBe(-750_000);
    expect(Number.isInteger(summary.net)).toBe(true);
    expect(summary.totalIncome).toBe(500_000);
    expect(summary.totalExpense).toBe(1_250_000);
  });

  test('bỏ bản ghi đã xoá mềm; không có giao dịch → toàn 0', () => {
    const deleted = '2026-11-06T00:00:00.000Z';
    const summary = computeCashflowSummary(
      [
        income(100_000, '2026-11-02'),
        tx({ type: 'INCOME', categoryId: null, amount: 900_000, date: '2026-11-03', deletedAt: deleted }),
        expense(300_000, '2026-11-04'),
        tx({ amount: 999_000, date: '2026-11-05', deletedAt: deleted }),
        expense(400_000, '2026-10-04'),
        tx({ amount: 999_000, date: '2026-10-05', deletedAt: deleted }),
      ],
      current,
      prev,
    );
    expect(summary).toMatchObject({
      totalIncome: 100_000,
      totalExpense: 300_000,
      net: -200_000,
      prevMonthExpense: 400_000,
      changePercent: -25,
    });
    expect(computeCashflowSummary([], current, prev)).toEqual({
      totalIncome: 0,
      totalExpense: 0,
      net: 0,
      prevMonthExpense: 0,
      changePercent: null,
      direction: null,
    });
  });

  test('làm tròn phần trăm: 3.333.333 so với 5.000.000 → -33%', () => {
    const summary = computeCashflowSummary(
      [expense(3_333_333, '2026-11-05'), expense(5_000_000, '2026-10-05')],
      current,
      prev,
    );
    expect(summary.changePercent).toBe(-33);
    expect(formatExpenseComparison(summary)).toBe('Giảm 33% so với tháng trước');
  });
});

describe('AR3: tháng trước chi 0 → ẩn so sánh', () => {
  const current = { from: '2026-11-01', to: '2026-11-30' };
  const prev = { from: '2026-10-01', to: '2026-10-31' };

  test('tháng trước không có chi (chỉ có thu) → null, không NaN/Infinity', () => {
    const summary = computeCashflowSummary(
      [expense(2_000_000, '2026-11-05'), income(5_000_000, '2026-10-05')],
      current,
      prev,
    );
    expect(summary.prevMonthExpense).toBe(0);
    expect(summary.changePercent).toBeNull();
    expect(summary.direction).toBeNull();
    expect(formatExpenseComparison(summary)).toBeNull();
    expect(summary.totalExpense).toBe(2_000_000);
  });

  test('cả hai tháng chi 0 → null (không 0/0)', () => {
    const summary = computeCashflowSummary([], current, prev);
    expect(summary.changePercent).toBeNull();
    expect(Number.isNaN(summary.net)).toBe(false);
    expect(formatExpenseComparison(summary)).toBeNull();
  });

  test('prevMonthRange = null (chế độ tuần) → null, prevMonthExpense = 0', () => {
    const summary = computeCashflowSummary(
      [income(100_000, '2026-11-02'), expense(40_000, '2026-11-03'), expense(900_000, '2026-10-03')],
      { from: '2026-11-02', to: '2026-11-08' },
      null,
    );
    expect(summary).toEqual({
      totalIncome: 100_000,
      totalExpense: 40_000,
      net: 60_000,
      prevMonthExpense: 0,
      changePercent: null,
      direction: null,
    });
    expect(formatExpenseComparison(summary)).toBeNull();
  });

  test('tháng trước chỉ có khoản đã xoá → coi như 0', () => {
    const summary = computeCashflowSummary(
      [
        expense(1_000_000, '2026-11-05'),
        tx({ amount: 500_000, date: '2026-10-05', deletedAt: '2026-10-06T00:00:00.000Z' }),
      ],
      current,
      prev,
    );
    expect(summary.changePercent).toBeNull();
  });
});

describe('AR4: filterCategoryTransactions', () => {
  const range = { from: '2026-11-01', to: '2026-11-30' };

  test('chỉ giữ EXPENSE, đúng danh mục, trong [from, to], chưa xoá; sắp createdAt DESC', () => {
    const oldest = tx({ amount: 10_000, date: '2026-11-01', createdAt: '2026-11-01T01:00:00.000Z' });
    const newest = tx({ amount: 20_000, date: '2026-11-30', createdAt: '2026-11-30T09:00:00.000Z' });
    const middle = tx({ amount: 30_000, date: '2026-11-15', createdAt: '2026-11-15T09:00:00.000Z' });
    const result = filterCategoryTransactions(
      [
        oldest,
        newest,
        middle,
        tx({ amount: 1, categoryId: 'di_chuyen', date: '2026-11-10' }), // khác danh mục
        tx({ amount: 2, date: '2026-11-10', type: 'INCOME', categoryId: null }), // thu
        tx({ amount: 3, date: '2026-11-10', deletedAt: '2026-11-11T00:00:00.000Z' }), // đã xoá
        tx({ amount: 4, date: '2026-10-31' }), // trước kỳ
        tx({ amount: 5, date: '2026-12-01' }), // sau kỳ
      ],
      'an_uong',
      range,
    );
    expect(result.map((t) => t.id)).toEqual([newest.id, middle.id, oldest.id]);
  });

  test('không có khoản phù hợp → mảng rỗng; không làm thay đổi mảng đầu vào', () => {
    const input = [
      tx({ amount: 1, date: '2026-11-02', createdAt: '2026-11-02T01:00:00.000Z' }),
      tx({ amount: 2, date: '2026-11-03', createdAt: '2026-11-03T01:00:00.000Z' }),
    ];
    const snapshot = input.map((t) => t.id);
    expect(filterCategoryTransactions(input, 'khac', range)).toEqual([]);
    expect(filterCategoryTransactions(input, 'an_uong', range)).toHaveLength(2);
    expect(input.map((t) => t.id)).toEqual(snapshot);
  });
});
