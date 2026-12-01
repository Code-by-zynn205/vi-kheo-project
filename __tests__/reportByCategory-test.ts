import { reportByCategory } from '@/logic/reportByCategory';
import { computeCashflowSummary, filterCategoryTransactions } from '@/logic/reportPeriods';
import type { CategoryId, Transaction } from '@/types';
import { monthRange, weekRange } from '@/utils/date';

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

const expense = (categoryId: CategoryId, amount: number, date = '2026-11-10') =>
  tx({ categoryId, amount, date });

describe('reportByCategory', () => {
  test('TC18: tổng, phần trăm, thứ tự giảm dần, không có danh mục 0đ, bỏ khoản thu', () => {
    const report = reportByCategory(
      [
        expense('an_uong', 757_000),
        expense('nha_tro', 505_000),
        expense('di_chuyen', 142_000),
        expense('hoc_tap', 95_000),
        expense('mua_sam', 78_000),
        tx({ type: 'INCOME', categoryId: null, amount: 1_200_000 }),
      ],
      monthRange('2026-11-19'),
    );
    expect(report.total).toBe(1_577_000);
    expect(report.rows.map((r) => r.percent)).toEqual([48, 32, 9, 6, 5]);
    expect(report.rows.map((r) => r.categoryId)).toEqual([
      'an_uong',
      'nha_tro',
      'di_chuyen',
      'hoc_tap',
      'mua_sam',
    ]);
    expect(report.rows.map((r) => r.amount)).toEqual([757_000, 505_000, 142_000, 95_000, 78_000]);
    expect(report.rows.some((r) => r.categoryId === 'khac')).toBe(false);
  });

  test('TC19: lọc theo tuần Thứ Hai–Chủ Nhật, bỏ ngoài tuần / khoản thu / khoản đã xoá', () => {
    const report = reportByCategory(
      [
        expense('an_uong', 30_000, '2026-11-16'),
        expense('di_chuyen', 20_000, '2026-11-22'),
        expense('an_uong', 99_000, '2026-11-15'),
        expense('an_uong', 99_000, '2026-11-23'),
        tx({ type: 'INCOME', categoryId: null, amount: 500_000, date: '2026-11-18' }),
        tx({
          categoryId: 'mua_sam',
          amount: 40_000,
          date: '2026-11-18',
          deletedAt: '2026-11-19T01:00:00.000Z',
        }),
      ],
      weekRange('2026-11-19'),
    );
    expect(report.total).toBe(50_000);
    expect(report.rows).toEqual([
      { categoryId: 'an_uong', amount: 30_000, percent: 60 },
      { categoryId: 'di_chuyen', amount: 20_000, percent: 40 },
    ]);
  });

  test('cộng dồn nhiều khoản cùng danh mục', () => {
    const report = reportByCategory(
      [expense('an_uong', 10_000), expense('an_uong', 25_000), expense('di_chuyen', 5_000)],
      monthRange('2026-11-10'),
    );
    expect(report.total).toBe(40_000);
    expect(report.rows[0]).toEqual({ categoryId: 'an_uong', amount: 35_000, percent: 88 });
  });

  describe('TC20: không có khoản chi nào trong kỳ', () => {
    const range = monthRange('2026-11-19');
    test('chỉ có khoản thu', () => {
      expect(
        reportByCategory([tx({ type: 'INCOME', categoryId: null, amount: 1_000_000 })], range),
      ).toEqual({ total: 0, rows: [] });
    });
    test('mảng rỗng', () => {
      expect(reportByCategory([], range)).toEqual({ total: 0, rows: [] });
    });
    test('chỉ có khoản đã xoá', () => {
      expect(
        reportByCategory([tx({ amount: 30_000, deletedAt: '2026-11-11T01:00:00.000Z' })], range),
      ).toEqual({ total: 0, rows: [] });
    });
    test('khoản chi nằm ngoài kỳ', () => {
      expect(reportByCategory([expense('an_uong', 30_000, '2026-10-31')], range)).toEqual({
        total: 0,
        rows: [],
      });
    });
  });

  test('AC7: một danh mục duy nhất → 100%', () => {
    expect(reportByCategory([expense('khac', 12_345)], monthRange('2026-11-10'))).toEqual({
      total: 12_345,
      rows: [{ categoryId: 'khac', amount: 12_345, percent: 100 }],
    });
  });

  test('Review Focus #2: bằng tiền nhau thì giữ thứ tự CATEGORIES', () => {
    const report = reportByCategory(
      [expense('mua_sam', 50_000), expense('di_chuyen', 50_000), expense('an_uong', 50_000)],
      monthRange('2026-11-10'),
    );
    expect(report.rows.map((r) => r.categoryId)).toEqual(['an_uong', 'di_chuyen', 'mua_sam']);
  });

  test('Review Focus #3: khoản rất nhỏ làm tròn 0% nhưng vẫn có hàng', () => {
    const report = reportByCategory(
      [expense('an_uong', 1_576_000), expense('khac', 1_000)],
      monthRange('2026-11-10'),
    );
    expect(report.total).toBe(1_577_000);
    expect(report.rows).toHaveLength(2);
    expect(report.rows[1]).toEqual({ categoryId: 'khac', amount: 1_000, percent: 0 });
  });

  test('bỏ khoản chi không có danh mục (categoryId null)', () => {
    expect(
      reportByCategory([tx({ categoryId: null, amount: 10_000 })], monthRange('2026-11-10')),
    ).toEqual({ total: 0, rows: [] });
  });

  test('không đổi mảng đầu vào', () => {
    const input = [expense('di_chuyen', 5_000), expense('an_uong', 9_000)];
    const copy = [...input];
    reportByCategory(input, monthRange('2026-11-10'));
    expect(input).toEqual(copy);
  });
});

describe('US22a/US22b: loại khỏi báo cáo và chia nhiều danh mục', () => {
  const range = monthRange('2026-11-10');

  test('AC3, PD3: bỏ khoản chi excludeFromReport = true, khoản thường giữ nguyên', () => {
    const report = reportByCategory(
      [expense('an_uong', 50_000), tx({ categoryId: 'mua_sam', amount: 900_000, excludeFromReport: true })],
      range,
    );
    expect(report).toEqual({ total: 50_000, rows: [{ categoryId: 'an_uong', amount: 50_000, percent: 100 }] });
  });

  test('excludeFromReport = false tường minh vẫn được tính', () => {
    expect(reportByCategory([tx({ amount: 10_000, excludeFromReport: false })], range).total).toBe(10_000);
  });

  test('SP3: khoản chia cộng từng phần vào danh mục của phần, tổng không đếm đúp', () => {
    const parent = tx({ id: 'p1', categoryId: null, amount: 100_000, hasSplits: true });
    const report = reportByCategory([parent, expense('an_uong', 20_000)], range, {
      p1: [
        { categoryId: 'an_uong', amount: 60_000 },
        { categoryId: 'di_chuyen', amount: 40_000 },
      ],
    });
    expect(report.total).toBe(120_000);
    expect(report.rows).toEqual([
      { categoryId: 'an_uong', amount: 80_000, percent: 67 },
      { categoryId: 'di_chuyen', amount: 40_000, percent: 33 },
    ]);
  });

  test('khoản chia vừa excludeFromReport thì bỏ cả các phần', () => {
    const parent = tx({ id: 'p1', categoryId: null, amount: 100_000, hasSplits: true, excludeFromReport: true });
    expect(
      reportByCategory([parent], range, {
        p1: [
          { categoryId: 'an_uong', amount: 60_000 },
          { categoryId: 'khac', amount: 40_000 },
        ],
      }),
    ).toEqual({ total: 0, rows: [] });
  });

  test('AC5: khoản cha bị xoá mềm thì các phần chia cũng biến mất khỏi báo cáo', () => {
    const parent = tx({
      id: 'p1', categoryId: null, amount: 100_000, hasSplits: true, deletedAt: '2026-11-11T00:00:00.000Z',
    });
    expect(
      reportByCategory([parent], range, {
        p1: [
          { categoryId: 'an_uong', amount: 60_000 },
          { categoryId: 'khac', amount: 40_000 },
        ],
      }),
    ).toEqual({ total: 0, rows: [] });
  });

  test('khoản chia ngoài range thì bỏ qua; không truyền splitsByTxId thì khoản chia bị bỏ qua như cũ', () => {
    const parent = tx({ id: 'p1', categoryId: null, amount: 100_000, hasSplits: true, date: '2026-10-31' });
    const splits = { p1: [{ categoryId: 'an_uong' as const, amount: 100_000 }] };
    expect(reportByCategory([parent], range, splits).total).toBe(0);
    expect(reportByCategory([{ ...parent, date: '2026-11-10' }], range).total).toBe(0);
  });
});

describe('US22: filterCategoryTransactions', () => {
  const range = monthRange('2026-11-10');
  const splitParent = tx({
    id: 'p1', categoryId: null, amount: 100_000, hasSplits: true, createdAt: '2026-11-12T05:00:00.000Z',
  });
  const splits = {
    p1: [
      { categoryId: 'an_uong' as const, amount: 30_000 },
      { categoryId: 'an_uong' as const, amount: 20_000 },
      { categoryId: 'di_chuyen' as const, amount: 50_000 },
    ],
  };

  test('bỏ khoản excludeFromReport', () => {
    const kept = tx({ id: 'k', amount: 1_000 });
    const hidden = tx({ id: 'h', amount: 2_000, excludeFromReport: true });
    expect(filterCategoryTransactions([kept, hidden], 'an_uong', range).map((t) => t.id)).toEqual(['k']);
  });

  test('khoản chia khớp khi có phần thuộc danh mục: giữ id cha, amount/categoryId là của phần', () => {
    const plain = tx({ id: 'k', amount: 1_000, createdAt: '2026-11-11T05:00:00.000Z' });
    const result = filterCategoryTransactions([plain, splitParent], 'an_uong', range, splits);
    expect(result.map((t) => [t.id, t.amount, t.categoryId])).toEqual([
      ['p1', 50_000, 'an_uong'], // mới ghi nhất trước, cộng các dòng cùng danh mục
      ['k', 1_000, 'an_uong'],
    ]);
    expect(filterCategoryTransactions([splitParent], 'di_chuyen', range, splits)[0]).toMatchObject({
      id: 'p1', amount: 50_000, hasSplits: true,
    });
    expect(splitParent.amount).toBe(100_000); // không đổi bản gốc
  });

  test('không có phần thuộc danh mục, không truyền splits, khoản cha xoá mềm: không khớp', () => {
    expect(filterCategoryTransactions([splitParent], 'khac', range, splits)).toEqual([]);
    expect(filterCategoryTransactions([splitParent], 'an_uong', range)).toEqual([]);
    expect(
      filterCategoryTransactions([{ ...splitParent, deletedAt: '2026-11-13T00:00:00.000Z' }], 'an_uong', range, splits),
    ).toEqual([]);
  });

  test('tương thích cũ: danh mục khác, ngoài range, khoản thu bị loại', () => {
    const items = [
      tx({ id: 'a', amount: 1 }),
      tx({ id: 'b', amount: 1, categoryId: 'khac' }),
      tx({ id: 'c', amount: 1, date: '2026-10-31' }),
      tx({ id: 'd', amount: 1, type: 'INCOME', categoryId: null }),
    ];
    expect(filterCategoryTransactions(items, 'an_uong', range).map((t) => t.id)).toEqual(['a']);
  });
});

describe('US22a: computeCashflowSummary với excludeFromReport', () => {
  const range = monthRange('2026-11-10');
  const prev = monthRange('2026-10-10');

  test('khoản chi excludeFromReport không vào tổng chi và so sánh tháng trước; khoản thu tính như cũ', () => {
    const summary = computeCashflowSummary(
      [
        expense('an_uong', 100_000),
        tx({ amount: 500_000, excludeFromReport: true }),
        tx({ amount: 80_000, date: '2026-10-10' }),
        tx({ amount: 900_000, date: '2026-10-11', excludeFromReport: true }),
        tx({ type: 'INCOME', categoryId: null, amount: 300_000 }),
      ],
      range,
      prev,
    );
    expect(summary).toMatchObject({
      totalIncome: 300_000, totalExpense: 100_000, net: 200_000, prevMonthExpense: 80_000,
    });
    expect(summary.changePercent).toBe(25);
  });
});
