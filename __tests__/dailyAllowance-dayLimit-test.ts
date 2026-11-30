import { computeDayLimit } from '@/logic/dailyAllowance';

// Số liệu lấy đúng từ budget-logic §4.4 (tháng 11/2026 có 30 ngày, tháng 2/2027 có 28 ngày).
describe('computeDayLimit (budget-logic §4.2, §4.4)', () => {
  test('TC1: 3.000.000, ngày 01/11, chưa chi → hạn mức 100.000, còn 30 ngày', () => {
    expect(
      computeDayLimit({ budget: 3_000_000, incomeThisMonth: 0, spentBeforeToday: 0, today: '2026-11-01' }),
    ).toStrictEqual({ fundAtStartOfDay: 3_000_000, daysLeft: 30, dayLimit: 100_000 });
  });

  test('TC3: 3.000.000, ngày 16/11, chi trước 1.800.000 → hạn mức 80.000, còn 15 ngày', () => {
    expect(
      computeDayLimit({ budget: 3_000_000, incomeThisMonth: 0, spentBeforeToday: 1_800_000, today: '2026-11-16' }),
    ).toStrictEqual({ fundAtStartOfDay: 1_200_000, daysLeft: 15, dayLimit: 80_000 });
  });

  test('TC5: 3.000.000, ngày 25/11, chi trước 3.100.000 → quỹ âm −100.000, hạn mức 0', () => {
    const result = computeDayLimit({
      budget: 3_000_000, incomeThisMonth: 0, spentBeforeToday: 3_100_000, today: '2026-11-25',
    });
    expect(result.fundAtStartOfDay).toBe(-100_000);
    expect(result.daysLeft).toBe(6);
    expect(result.dayLimit).toBe(0);
    expect(Object.is(result.dayLimit, -0)).toBe(false);
  });

  test('TC6: 2.500.000, ngày 10/11, chi trước 700.000 → 85.714 làm tròn xuống 85.000', () => {
    expect(
      computeDayLimit({ budget: 2_500_000, incomeThisMonth: 0, spentBeforeToday: 700_000, today: '2026-11-10' }),
    ).toStrictEqual({ fundAtStartOfDay: 1_800_000, daysLeft: 21, dayLimit: 85_000 });
  });

  test('TC7: có thu 1.200.000, ngày 16/11, chi trước 2.000.000 → 113.333 làm tròn xuống 113.000', () => {
    expect(
      computeDayLimit({
        budget: 2_500_000, incomeThisMonth: 1_200_000, spentBeforeToday: 2_000_000, today: '2026-11-16',
      }),
    ).toStrictEqual({ fundAtStartOfDay: 1_700_000, daysLeft: 15, dayLimit: 113_000 });
  });

  test('TC8: ngày cuối tháng 30/11, chi trước 2.950.000 → hạn mức = toàn bộ quỹ 50.000, còn 1 ngày', () => {
    expect(
      computeDayLimit({ budget: 3_000_000, incomeThisMonth: 0, spentBeforeToday: 2_950_000, today: '2026-11-30' }),
    ).toStrictEqual({ fundAtStartOfDay: 50_000, daysLeft: 1, dayLimit: 50_000 });
  });

  test('TC9: tháng 2/2027 có 28 ngày, ngày 01/02 → hạn mức 100.000, còn 28 ngày', () => {
    expect(
      computeDayLimit({ budget: 2_800_000, incomeThisMonth: 0, spentBeforeToday: 0, today: '2027-02-01' }),
    ).toStrictEqual({ fundAtStartOfDay: 2_800_000, daysLeft: 28, dayLimit: 100_000 });
  });

  test('TC11: đặt muộn, quỹ 10.000 chia 29 ngày = 344 → làm tròn xuống 0', () => {
    expect(
      computeDayLimit({ budget: 3_000_000, incomeThisMonth: 0, spentBeforeToday: 2_990_000, today: '2026-11-02' }),
    ).toStrictEqual({ fundAtStartOfDay: 10_000, daysLeft: 29, dayLimit: 0 });
  });

  test('quỹ đúng bằng 0 → hạn mức 0 (không phải -0); kết quả luôn là số nguyên bội của 1.000', () => {
    const zero = computeDayLimit({ budget: 1_000_000, incomeThisMonth: 0, spentBeforeToday: 1_000_000, today: '2026-11-10' });
    expect(zero.dayLimit).toBe(0);
    expect(Object.is(zero.dayLimit, -0)).toBe(false);

    const odd = computeDayLimit({ budget: 99_999_999, incomeThisMonth: 1, spentBeforeToday: 0, today: '2026-11-07' });
    expect(Number.isInteger(odd.dayLimit)).toBe(true);
    expect(odd.dayLimit % 1000).toBe(0);
  });
});
