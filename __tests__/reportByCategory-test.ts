import { reportByCategory } from '@/logic/reportByCategory';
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
