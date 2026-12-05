import { budgetPreview } from '@/logic/budgetForm';
import {
  computeDailyAllowance,
  computeDayLimit,
  computeMonthUsage,
  computeMonthlyRemaining,
  sumIncomeForMonth,
} from '@/logic/dailyAllowance';
import type { MonthlyBudget, Transaction, TransactionType } from '@/types';

// Số liệu lấy đúng từ budget-logic §4.4 (tháng 11/2026 có 30 ngày, tháng 2/2027 có 28 ngày).
let seq = 0;

function tx(type: TransactionType, amount: number, date: string, deletedAt: string | null = null): Transaction {
  seq += 1;
  return {
    id: `tx-${seq}`,
    type,
    amount,
    categoryId: type === 'EXPENSE' ? 'an_uong' : null,
    date,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    deletedAt,
  };
}

const expense = (amount: number, date: string, deletedAt: string | null = null) =>
  tx('EXPENSE', amount, date, deletedAt);
const income = (amount: number, date: string, deletedAt: string | null = null) =>
  tx('INCOME', amount, date, deletedAt);

function budgetOf(amount: number, month: string): MonthlyBudget {
  return {
    month,
    amount,
    source: 'MANUAL',
    createdAt: `${month}-01T00:00:00.000Z`,
    updatedAt: `${month}-01T00:00:00.000Z`,
  };
}

describe('computeDailyAllowance (budget-logic §4.2, §4.4)', () => {
  test('TC1: 3.000.000, ngày 01/11, chưa chi → hạn mức 100.000, còn 100.000, SAFE', () => {
    expect(
      computeDailyAllowance({ budget: budgetOf(3_000_000, '2026-11'), transactions: [], today: '2026-11-01' }),
    ).toStrictEqual({ status: 'SAFE', dayLimit: 100_000, remainingToday: 100_000, overBy: 0 });
  });

  test('TC2: ngày 01/11, chi hôm nay 47.000 → còn 53.000, SAFE', () => {
    expect(
      computeDailyAllowance({
        budget: budgetOf(3_000_000, '2026-11'),
        transactions: [expense(47_000, '2026-11-01')],
        today: '2026-11-01',
      }),
    ).toStrictEqual({ status: 'SAFE', dayLimit: 100_000, remainingToday: 53_000, overBy: 0 });
  });

  test('TC3: ngày 16/11, chi trước 1.800.000, chi hôm nay 60.000 → hạn mức 80.000, còn 20.000, WARNING', () => {
    expect(
      computeDailyAllowance({
        budget: budgetOf(3_000_000, '2026-11'),
        transactions: [expense(1_000_000, '2026-11-03'), expense(800_000, '2026-11-15'), expense(60_000, '2026-11-16')],
        today: '2026-11-16',
      }),
    ).toStrictEqual({ status: 'WARNING', dayLimit: 80_000, remainingToday: 20_000, overBy: 0 });
  });

  test('TC4: ngày 16/11, chi hôm nay 95.000 → còn −15.000, vượt 15.000, OVER', () => {
    expect(
      computeDailyAllowance({
        budget: budgetOf(3_000_000, '2026-11'),
        transactions: [expense(1_800_000, '2026-11-10'), expense(95_000, '2026-11-16')],
        today: '2026-11-16',
      }),
    ).toStrictEqual({ status: 'OVER', dayLimit: 80_000, remainingToday: -15_000, overBy: 15_000 });
  });

  test('TC5 (Q17): ngày 25/11, chi trước 3.100.000, chưa chi hôm nay → quỹ −100.000, OUT_OF_BUDGET, còn 0, hạn mức null, overBy 100.000', () => {
    expect(
      computeDailyAllowance({
        budget: budgetOf(3_000_000, '2026-11'),
        transactions: [expense(3_100_000, '2026-11-20')],
        today: '2026-11-25',
      }),
    ).toStrictEqual({ status: 'OUT_OF_BUDGET', dayLimit: null, remainingToday: 0, overBy: 100_000 });
  });

  test('TC5+ (Q17): như TC5 nhưng chi hôm nay 30.000 → overBy 130.000', () => {
    expect(
      computeDailyAllowance({
        budget: budgetOf(3_000_000, '2026-11'),
        transactions: [expense(3_100_000, '2026-11-20'), expense(30_000, '2026-11-25')],
        today: '2026-11-25',
      }),
    ).toStrictEqual({ status: 'OUT_OF_BUDGET', dayLimit: null, remainingToday: 0, overBy: 130_000 });
  });

  test('Q17: quỹ đúng 0 và chưa chi hôm nay → OUT_OF_BUDGET, overBy 0', () => {
    expect(
      computeDailyAllowance({
        budget: budgetOf(3_000_000, '2026-11'),
        transactions: [expense(3_000_000, '2026-11-20')],
        today: '2026-11-25',
      }),
    ).toStrictEqual({ status: 'OUT_OF_BUDGET', dayLimit: null, remainingToday: 0, overBy: 0 });
  });

  test('TC6: 2.500.000, ngày 10/11, chi trước 700.000 → 85.714 làm tròn xuống 85.000, SAFE', () => {
    expect(
      computeDailyAllowance({
        budget: budgetOf(2_500_000, '2026-11'),
        transactions: [expense(700_000, '2026-11-05')],
        today: '2026-11-10',
      }),
    ).toStrictEqual({ status: 'SAFE', dayLimit: 85_000, remainingToday: 85_000, overBy: 0 });
  });

  test('TC7: 2.500.000 + thu 1.200.000, ngày 16/11, chi trước 2.000.000 → 113.333 làm tròn xuống 113.000, SAFE', () => {
    expect(
      computeDailyAllowance({
        budget: budgetOf(2_500_000, '2026-11'),
        transactions: [income(1_200_000, '2026-11-12'), expense(2_000_000, '2026-11-14')],
        today: '2026-11-16',
      }),
    ).toStrictEqual({ status: 'SAFE', dayLimit: 113_000, remainingToday: 113_000, overBy: 0 });
  });

  test('TC8: ngày 30/11 (ngày cuối tháng), chi trước 2.950.000 → hạn mức 50.000, SAFE', () => {
    expect(
      computeDailyAllowance({
        budget: budgetOf(3_000_000, '2026-11'),
        transactions: [expense(2_950_000, '2026-11-29')],
        today: '2026-11-30',
      }),
    ).toStrictEqual({ status: 'SAFE', dayLimit: 50_000, remainingToday: 50_000, overBy: 0 });
  });

  test('TC9: 2.800.000, ngày 01/02/2027 (tháng 28 ngày) → hạn mức 100.000, SAFE', () => {
    expect(
      computeDailyAllowance({ budget: budgetOf(2_800_000, '2027-02'), transactions: [], today: '2027-02-01' }),
    ).toStrictEqual({ status: 'SAFE', dayLimit: 100_000, remainingToday: 100_000, overBy: 0 });
  });

  test('TC10: chưa đặt ngân sách → NO_BUDGET, mọi số null / 0', () => {
    expect(
      computeDailyAllowance({ budget: null, transactions: [expense(50_000, '2026-12-01')], today: '2026-12-01' }),
    ).toStrictEqual({ status: 'NO_BUDGET', dayLimit: null, remainingToday: null, overBy: 0 });
  });

  test('TC11: ngày 02/11, chi trước 2.990.000 (đặt ngân sách muộn) → hạn mức 0 (344 làm tròn xuống), còn 0, WARNING', () => {
    expect(
      computeDailyAllowance({
        budget: budgetOf(3_000_000, '2026-11'),
        transactions: [expense(2_990_000, '2026-11-01')],
        today: '2026-11-02',
      }),
    ).toStrictEqual({ status: 'WARNING', dayLimit: 0, remainingToday: 0, overBy: 0 });
  });

  test('AC10: khoản chi và khoản thu đã xoá mềm (deletedAt !== null) bị bỏ qua', () => {
    const deletedAt = '2026-11-16T10:00:00.000Z';
    expect(
      computeDailyAllowance({
        budget: budgetOf(3_000_000, '2026-11'),
        transactions: [
          expense(1_800_000, '2026-11-10'),
          expense(500_000, '2026-11-12', deletedAt), // chi trước đã xoá → không trừ vào quỹ
          expense(95_000, '2026-11-16', deletedAt), // chi hôm nay đã xoá → không tính
          expense(60_000, '2026-11-16'),
          income(900_000, '2026-11-14', deletedAt), // thu đã xoá → không cộng vào quỹ
        ],
        today: '2026-11-16',
      }),
    ).toStrictEqual({ status: 'WARNING', dayLimit: 80_000, remainingToday: 20_000, overBy: 0 });
  });

  test('chỉ tính giao dịch trong tháng của today; chi ngày sau today hoặc tháng khác không ảnh hưởng', () => {
    expect(
      computeDailyAllowance({
        budget: budgetOf(3_000_000, '2026-11'),
        transactions: [
          expense(900_000, '2026-10-31'), // tháng trước
          expense(900_000, '2026-12-01'), // tháng sau
          income(900_000, '2026-10-20'), // thu tháng trước
          expense(900_000, '2026-11-20'), // sau today → không phải chi hôm nay, không phải chi trước hôm nay
        ],
        today: '2026-11-01',
      }),
    ).toStrictEqual({ status: 'SAFE', dayLimit: 100_000, remainingToday: 100_000, overBy: 0 });
  });

  test('khoản thu của tháng (kể cả ngày sau today) được cộng vào quỹ đầu ngày', () => {
    expect(
      computeDailyAllowance({
        budget: budgetOf(3_000_000, '2026-11'),
        transactions: [income(300_000, '2026-11-01')],
        today: '2026-11-01',
      }),
    ).toStrictEqual({ status: 'SAFE', dayLimit: 110_000, remainingToday: 110_000, overBy: 0 });
  });

  describe('Review Focus #1 — tỷ lệ đúng 0,7 → WARNING (so sánh số nguyên)', () => {
    const base = { budget: budgetOf(3_000_000, '2026-11'), today: '2026-11-01' };

    test('chi 70.000 / hạn mức 100.000 (đúng 0,7) → WARNING', () => {
      expect(computeDailyAllowance({ ...base, transactions: [expense(70_000, '2026-11-01')] })).toStrictEqual({
        status: 'WARNING',
        dayLimit: 100_000,
        remainingToday: 30_000,
        overBy: 0,
      });
    });

    test('chi 69.000 / hạn mức 100.000 (< 0,7) → SAFE', () => {
      expect(computeDailyAllowance({ ...base, transactions: [expense(69_000, '2026-11-01')] }).status).toBe('SAFE');
    });
  });

  describe('Review Focus #2 — tỷ lệ đúng 1 → WARNING, còn 0', () => {
    const base = { budget: budgetOf(3_000_000, '2026-11'), today: '2026-11-01' };

    test('chi 100.000 / hạn mức 100.000 → WARNING, remainingToday 0, overBy 0', () => {
      expect(computeDailyAllowance({ ...base, transactions: [expense(100_000, '2026-11-01')] })).toStrictEqual({
        status: 'WARNING',
        dayLimit: 100_000,
        remainingToday: 0,
        overBy: 0,
      });
    });

    test('chi 101.000 / hạn mức 100.000 (> 1) → OVER, overBy 1.000', () => {
      expect(computeDailyAllowance({ ...base, transactions: [expense(101_000, '2026-11-01')] })).toStrictEqual({
        status: 'OVER',
        dayLimit: 100_000,
        remainingToday: -1_000,
        overBy: 1_000,
      });
    });
  });

  describe('Review Focus #3 — khoản thu hôm nay đẩy quỹ từ ≤ 0 lên > 0 thì rời OUT_OF_BUDGET', () => {
    const budget = budgetOf(3_000_000, '2026-11');
    const spent = expense(3_100_000, '2026-11-20');

    test('trước khi có khoản thu: quỹ −100.000 → OUT_OF_BUDGET', () => {
      expect(computeDailyAllowance({ budget, transactions: [spent], today: '2026-11-25' }).status).toBe(
        'OUT_OF_BUDGET',
      );
    });

    test('thêm khoản thu 500.000 ngày hôm nay: quỹ 400.000 / 6 ngày → hạn mức 66.000, SAFE', () => {
      expect(
        computeDailyAllowance({ budget, transactions: [spent, income(500_000, '2026-11-25')], today: '2026-11-25' }),
      ).toStrictEqual({ status: 'SAFE', dayLimit: 66_000, remainingToday: 66_000, overBy: 0 });
    });

    test('quỹ đúng 0 (thu bù vừa đủ) vẫn là OUT_OF_BUDGET', () => {
      expect(
        computeDailyAllowance({
          budget,
          transactions: [spent, income(100_000, '2026-11-25')],
          today: '2026-11-25',
        }),
      ).toStrictEqual({ status: 'OUT_OF_BUDGET', dayLimit: null, remainingToday: 0, overBy: 0 });
    });
  });

  test('TC17 (Q18): ngày 02/11, chi trước 2.990.000, chi hôm nay 20.000 → hạn mức 0, OVER, overBy 20.000', () => {
    expect(
      computeDailyAllowance({
        budget: budgetOf(3_000_000, '2026-11'),
        transactions: [expense(2_990_000, '2026-11-01'), expense(20_000, '2026-11-02')],
        today: '2026-11-02',
      }),
    ).toStrictEqual({ status: 'OVER', dayLimit: 0, remainingToday: -20_000, overBy: 20_000 });
  });

  test('Q18: hạn mức 0 và chưa chi hôm nay → WARNING, còn 0, overBy 0', () => {
    expect(
      computeDailyAllowance({
        budget: budgetOf(3_000_000, '2026-11'),
        transactions: [expense(2_990_000, '2026-11-01')],
        today: '2026-11-02',
      }),
    ).toStrictEqual({ status: 'WARNING', dayLimit: 0, remainingToday: 0, overBy: 0 });
  });

  test('Q18: hạn mức hôm nay = 0 mà vẫn có chi hôm nay → OVER, remainingToday âm, overBy = số đã chi', () => {
    expect(
      computeDailyAllowance({
        budget: budgetOf(3_000_000, '2026-11'),
        transactions: [expense(2_990_000, '2026-11-01'), expense(5_000, '2026-11-02')],
        today: '2026-11-02',
      }),
    ).toStrictEqual({ status: 'OVER', dayLimit: 0, remainingToday: -5_000, overBy: 5_000 });
  });

  test('hàm thuần: không thay đổi mảng transactions đầu vào', () => {
    const transactions = Object.freeze([expense(47_000, '2026-11-01')]);
    expect(() =>
      computeDailyAllowance({ budget: budgetOf(3_000_000, '2026-11'), transactions, today: '2026-11-01' }),
    ).not.toThrow();
  });
});

describe('computeMonthUsage (Q19 đề xuất + Review Focus #4)', () => {
  test('53%: ngân sách 3.000.000, chi 1.590.000 → percent 53', () => {
    expect(computeMonthUsage({ budget: 3_000_000, incomeThisMonth: 0, spentThisMonth: 1_590_000 })).toStrictEqual({
      percent: 53,
      used: 1_590_000,
      base: 3_000_000,
    });
  });

  test('100%: chi đúng bằng ngân sách → percent 100', () => {
    expect(computeMonthUsage({ budget: 3_000_000, incomeThisMonth: 0, spentThisMonth: 3_000_000 }).percent).toBe(100);
  });

  test('120%: chi vượt ngân sách giữ đúng số % (không chặn ở 100)', () => {
    expect(computeMonthUsage({ budget: 3_000_000, incomeThisMonth: 0, spentThisMonth: 3_600_000 })).toStrictEqual({
      percent: 120,
      used: 3_600_000,
      base: 3_000_000,
    });
  });

  test('base gồm cả khoản thu trong tháng: 2.500.000 + 500.000, chi 1.500.000 → 50%', () => {
    expect(computeMonthUsage({ budget: 2_500_000, incomeThisMonth: 500_000, spentThisMonth: 1_500_000 })).toStrictEqual({
      percent: 50,
      used: 1_500_000,
      base: 3_000_000,
    });
  });

  test('làm tròn tới số nguyên gần nhất, 0,5 làm tròn lên: 1/3 → 33, 2/3 → 67, 0,5% → 1', () => {
    expect(computeMonthUsage({ budget: 3, incomeThisMonth: 0, spentThisMonth: 1 }).percent).toBe(33);
    expect(computeMonthUsage({ budget: 3, incomeThisMonth: 0, spentThisMonth: 2 }).percent).toBe(67);
    expect(computeMonthUsage({ budget: 200, incomeThisMonth: 0, spentThisMonth: 1 }).percent).toBe(1);
  });

  test('Review Focus #4: base === 0 → percent 0, không chia cho 0 (không NaN / Infinity)', () => {
    const result = computeMonthUsage({ budget: 0, incomeThisMonth: 0, spentThisMonth: 50_000 });
    expect(result).toStrictEqual({ percent: 0, used: 50_000, base: 0 });
    expect(Number.isFinite(result.percent)).toBe(true);
  });

  test('base âm → percent 0', () => {
    expect(computeMonthUsage({ budget: -1_000, incomeThisMonth: 0, spentThisMonth: 500 }).percent).toBe(0);
  });

  test('chưa chi gì → percent 0', () => {
    expect(computeMonthUsage({ budget: 3_000_000, incomeThisMonth: 0, spentThisMonth: 0 }).percent).toBe(0);
  });
});

describe('US09b — reservedAmount & reservedTodayTransactionIds (công thức 10.2)', () => {
  const nov = (amount: number) => budgetOf(amount, '2026-11');

  test('computeDayLimit: reservedAmount mặc định 0 → kết quả y hệt R1; có reservedAmount thì trừ vào quỹ đầu ngày', () => {
    const base = { budget: 3_000_000, incomeThisMonth: 0, spentBeforeToday: 0, today: '2026-11-01' };
    expect(computeDayLimit(base)).toStrictEqual({ fundAtStartOfDay: 3_000_000, daysLeft: 30, dayLimit: 100_000 });
    expect(computeDayLimit({ ...base, reservedAmount: 0 })).toStrictEqual(computeDayLimit(base));
    expect(computeDayLimit({ ...base, reservedAmount: 1_200_000 })).toStrictEqual({
      fundAtStartOfDay: 1_800_000, daysLeft: 30, dayLimit: 60_000,
    });
    expect(computeDayLimit({ ...base, reservedAmount: 3_500_000 })).toStrictEqual({
      fundAtStartOfDay: -500_000, daysLeft: 30, dayLimit: 0,
    });
  });

  test('TC21: reservedAmount 1.200.000 → hạn mức 60.000, còn 60.000, SAFE', () => {
    expect(
      computeDailyAllowance({ budget: nov(3_000_000), transactions: [], today: '2026-11-01', reservedAmount: 1_200_000 }),
    ).toStrictEqual({ status: 'SAFE', dayLimit: 60_000, remainingToday: 60_000, overBy: 0 });
  });

  test('TC23: reservedAmount = 0 hoặc bỏ trống → TC1 (100.000)', () => {
    const expected = { status: 'SAFE', dayLimit: 100_000, remainingToday: 100_000, overBy: 0 };
    expect(computeDailyAllowance({ budget: nov(3_000_000), transactions: [], today: '2026-11-01', reservedAmount: 0 })).toStrictEqual(expected);
    expect(computeDailyAllowance({ budget: nov(3_000_000), transactions: [], today: '2026-11-01' })).toStrictEqual(expected);
  });

  test('chi hôm nay tính trên hạn mức đã trừ dành sẵn: chi 47.000 trên 60.000 → còn 13.000, WARNING (tỷ lệ 0,78)', () => {
    expect(
      computeDailyAllowance({
        budget: nov(3_000_000), transactions: [expense(47_000, '2026-11-01')], today: '2026-11-01', reservedAmount: 1_200_000,
      }),
    ).toStrictEqual({ status: 'WARNING', dayLimit: 60_000, remainingToday: 13_000, overBy: 0 });
  });

  test('dành sẵn ≥ quỹ → OUT_OF_BUDGET với dayLimit null, remainingToday 0', () => {
    expect(
      computeDailyAllowance({ budget: nov(3_000_000), transactions: [], today: '2026-11-01', reservedAmount: 3_000_000 }),
    ).toStrictEqual({ status: 'OUT_OF_BUDGET', dayLimit: null, remainingToday: 0, overBy: 0 });
  });

  test('NO_BUDGET không bị ảnh hưởng bởi reservedAmount', () => {
    expect(computeDailyAllowance({ budget: null, transactions: [], today: '2026-11-01', reservedAmount: 1_200_000 })).toStrictEqual({
      status: 'NO_BUDGET', dayLimit: null, remainingToday: null, overBy: 0,
    });
  });

  describe('reservedTodayTransactionIds (TC22)', () => {
    const before = [1, 2, 3, 4].map((d) => ({ ...expense(60_000, `2026-11-0${d}`) }));
    const rent = { ...expense(1_200_000, '2026-11-05'), id: 'rent-tx' };

    test('khoản cố định POSTED hôm nay được tính vào quỹ đã ra đầu ngày → hạn mức 05/11 vẫn 60.000, không OVER', () => {
      expect(
        computeDailyAllowance({
          budget: nov(3_000_000), transactions: [...before, rent], today: '2026-11-05',
          reservedAmount: 0, reservedTodayTransactionIds: new Set(['rent-tx']),
        }),
      ).toStrictEqual({ status: 'SAFE', dayLimit: 60_000, remainingToday: 60_000, overBy: 0 });
    });

    test('không truyền tập id → khoản trọ bị coi là chi hôm nay (hành vi R1, không đổi)', () => {
      const result = computeDailyAllowance({
        budget: nov(3_000_000), transactions: [...before, rent], today: '2026-11-05', reservedAmount: 0,
      });
      expect(result.status).toBe('OVER');
      expect(result.dayLimit).toBe(106_000);
    });

    test('tập id rỗng hoặc id không khớp giao dịch nào → như không truyền', () => {
      const input = { budget: nov(3_000_000), transactions: [...before, rent], today: '2026-11-05' };
      const plain = computeDailyAllowance(input);
      expect(computeDailyAllowance({ ...input, reservedTodayTransactionIds: new Set() })).toStrictEqual(plain);
      expect(computeDailyAllowance({ ...input, reservedTodayTransactionIds: new Set(['khong-co']) })).toStrictEqual(plain);
    });

    test('chỉ áp dụng cho khoản chi có date = hôm nay: khoản ngày trước đã nằm trong chi trước hôm nay', () => {
      const result = computeDailyAllowance({
        budget: nov(3_000_000),
        transactions: [...before, { ...rent, date: '2026-11-04' }],
        today: '2026-11-05',
        reservedAmount: 0,
        reservedTodayTransactionIds: new Set(['rent-tx']),
      });
      const plain = computeDailyAllowance({
        budget: nov(3_000_000), transactions: [...before, { ...rent, date: '2026-11-04' }], today: '2026-11-05',
      });
      expect(result).toStrictEqual(plain);
    });

    test('bỏ qua khoản đã xoá mềm và khoản thu có id trong tập', () => {
      const deleted = { ...rent, deletedAt: '2026-11-05T05:00:00.000Z' };
      const incomeTx = { ...income(500_000, '2026-11-05'), id: 'rent-tx' };
      const base = { budget: nov(3_000_000), today: '2026-11-05', reservedTodayTransactionIds: new Set(['rent-tx']) };
      expect(computeDailyAllowance({ ...base, transactions: [...before, deleted] })).toStrictEqual(
        computeDailyAllowance({ budget: nov(3_000_000), transactions: before, today: '2026-11-05' }),
      );
      expect(computeDailyAllowance({ ...base, transactions: [...before, incomeTx] })).toStrictEqual(
        computeDailyAllowance({ budget: nov(3_000_000), transactions: [...before, incomeTx], today: '2026-11-05' }),
      );
    });

    test('kết hợp reservedAmount còn lại (khoản khác chưa tới hạn) với khoản POSTED hôm nay', () => {
      // Quỹ đầu ngày = 3.000.000 − 240.000 − 600.000 (còn dành sẵn) − 1.200.000 (trọ hôm nay) = 960.000; ÷ 26 = 36.923 → 36.000.
      expect(
        computeDailyAllowance({
          budget: nov(3_000_000), transactions: [...before, rent], today: '2026-11-05',
          reservedAmount: 600_000, reservedTodayTransactionIds: new Set(['rent-tx']),
        }),
      ).toStrictEqual({ status: 'SAFE', dayLimit: 36_000, remainingToday: 36_000, overBy: 0 });
    });
  });
});

describe('US22a: thu tháng sau (PD4) và khoản chi loại khỏi báo cáo (BR-16, PD3)', () => {
  const nextMonthIncome = (): Transaction => ({ ...income(1_000_000, '2026-11-28'), budgetMonth: '2026-12' });

  test('PD4: thu date 28/11 budgetMonth 2026-12 KHÔNG cộng vào tháng 11', () => {
    const base = { budget: budgetOf(3_000_000, '2026-11'), today: '2026-11-01' };
    expect(computeDailyAllowance({ ...base, transactions: [nextMonthIncome()] })).toStrictEqual(
      computeDailyAllowance({ ...base, transactions: [] }),
    );
  });

  test('PD4: cùng khoản thu ĐƯỢC cộng vào tháng 12 (quỹ 4.000.000 / 31 ngày)', () => {
    expect(
      computeDailyAllowance({
        budget: budgetOf(3_000_000, '2026-12'),
        transactions: [nextMonthIncome()],
        today: '2026-12-01',
      }),
    ).toStrictEqual({ status: 'SAFE', dayLimit: 129_000, remainingToday: 129_000, overBy: 0 });
  });

  test('thu date tháng 10 có budgetMonth 2026-11 được cộng vào tháng 11', () => {
    const carried: Transaction = { ...income(600_000, '2026-10-30'), budgetMonth: '2026-11' };
    expect(
      computeDailyAllowance({ budget: budgetOf(3_000_000, '2026-11'), transactions: [carried], today: '2026-11-01' }),
    ).toStrictEqual({ status: 'SAFE', dayLimit: 120_000, remainingToday: 120_000, overBy: 0 });
  });

  test('thu đã xoá mềm bị bỏ; budgetMonth = null tính theo tháng của date', () => {
    const deleted: Transaction = {
      ...income(1_000_000, '2026-11-05', '2026-11-06T00:00:00.000Z'), budgetMonth: '2026-11',
    };
    const nullMonth: Transaction = { ...income(300_000, '2026-11-05'), budgetMonth: null };
    expect(
      computeDailyAllowance({
        budget: budgetOf(3_000_000, '2026-11'), transactions: [deleted, nullMonth], today: '2026-11-01',
      }),
    ).toStrictEqual({ status: 'SAFE', dayLimit: 110_000, remainingToday: 110_000, overBy: 0 });
  });

  test('BR-16, PD3: khoản chi excludeFromReport VẪN trừ vào hạn mức (quá khứ và hôm nay)', () => {
    const hiddenPast: Transaction = { ...expense(300_000, '2026-11-10'), excludeFromReport: true };
    const hiddenToday: Transaction = { ...expense(50_000, '2026-11-11'), excludeFromReport: true };
    // quỹ đầu ngày: 3.000.000 - 300.000 = 2.700.000 / 20 ngày = 135.000; chi hôm nay 50.000
    expect(
      computeDailyAllowance({
        budget: budgetOf(3_000_000, '2026-11'),
        transactions: [hiddenPast, hiddenToday],
        today: '2026-11-11',
      }),
    ).toStrictEqual({ status: 'SAFE', dayLimit: 135_000, remainingToday: 85_000, overBy: 0 });
  });

  test('sumIncomeForMonth: khoản chi và khoản thu tháng khác bị loại', () => {
    expect(
      sumIncomeForMonth(
        [income(100, '2026-11-01'), expense(999, '2026-11-02'), income(5, '2026-12-01'), nextMonthIncome()],
        '2026-11',
      ),
    ).toBe(100);
  });
});

describe('US22a: budgetPreview với thu tháng sau và khoản chi loại khỏi báo cáo', () => {
  test('PD4: thu budgetMonth tháng sau không cộng vào xem trước tháng 11, có cộng vào tháng 12', () => {
    const next: Transaction = { ...income(1_000_000, '2026-11-28'), budgetMonth: '2026-12' };
    const nov = budgetPreview({ amount: 3_000_000, transactions: [next], today: '2026-11-01' });
    expect(nov.dayLimit).toBe(100_000);
    const dec = budgetPreview({ amount: 3_000_000, transactions: [next], today: '2026-12-01' });
    expect(dec.dayLimit).toBe(129_000);
  });

  test('BR-16: khoản chi excludeFromReport vẫn tính vào chi cả tháng và hạn mức', () => {
    const hidden: Transaction = { ...expense(300_000, '2026-11-10'), excludeFromReport: true };
    const result = budgetPreview({ amount: 3_000_000, transactions: [hidden], today: '2026-11-11' });
    expect(result.spentThisMonth).toBe(300_000);
    expect(result.dayLimit).toBe(135_000);
  });
});

describe('computeMonthlyRemaining (US26 MONTHLY_ONLY, Review Focus #3)', () => {
  const today = '2026-11-15';
  const budget = budgetOf(3_000_000, '2026-11');

  test('không có ngân sách → NO_BUDGET', () => {
    expect(computeMonthlyRemaining({ budget: null, transactions: [expense(50_000, today)], today })).toEqual({
      status: 'NO_BUDGET', remainingMonth: null, overBy: 0, monthBase: null, spentThisMonth: 0,
    });
  });

  test('chưa chi → SAFE, còn nguyên ngân sách', () => {
    expect(computeMonthlyRemaining({ budget, transactions: [], today })).toEqual({
      status: 'SAFE', remainingMonth: 3_000_000, overBy: 0, monthBase: 3_000_000, spentThisMonth: 0,
    });
  });

  test('cộng thu trong tháng, trừ dành sẵn; chỉ tính chi trong tháng (kể cả sau hôm nay), bỏ khoản đã xoá', () => {
    const transactions = [
      expense(500_000, '2026-11-01'),
      expense(200_000, '2026-11-30'),
      expense(999_000, '2026-10-31'),
      expense(999_000, '2026-12-01'),
      expense(100_000, '2026-11-10', '2026-11-11T00:00:00.000Z'),
      income(1_000_000, '2026-11-05'),
    ];
    expect(computeMonthlyRemaining({ budget, transactions, today, reservedAmount: 1_500_000 })).toEqual({
      status: 'SAFE', remainingMonth: 1_800_000, overBy: 0, monthBase: 2_500_000, spentThisMonth: 700_000,
    });
  });

  test('ngưỡng 70%: dưới 70% → SAFE, đúng 70% → WARNING', () => {
    expect(computeMonthlyRemaining({ budget, transactions: [expense(2_099_000, today)], today }).status).toBe('SAFE');
    expect(computeMonthlyRemaining({ budget, transactions: [expense(2_100_000, today)], today })).toEqual({
      status: 'WARNING', remainingMonth: 900_000, overBy: 0, monthBase: 3_000_000, spentThisMonth: 2_100_000,
    });
  });

  test('chi đúng bằng quỹ (quỹ > 0) → WARNING, còn 0', () => {
    expect(computeMonthlyRemaining({ budget, transactions: [expense(3_000_000, today)], today })).toEqual({
      status: 'WARNING', remainingMonth: 0, overBy: 0, monthBase: 3_000_000, spentThisMonth: 3_000_000,
    });
  });

  test('chi vượt quỹ → OVER, remainingMonth âm, overBy = phần vượt', () => {
    expect(computeMonthlyRemaining({ budget, transactions: [expense(3_250_000, today)], today })).toEqual({
      status: 'OVER', remainingMonth: -250_000, overBy: 250_000, monthBase: 3_000_000, spentThisMonth: 3_250_000,
    });
  });

  test('quỹ = 0 (dành sẵn hết) và chưa chi → OUT_OF_BUDGET', () => {
    expect(computeMonthlyRemaining({ budget, transactions: [], today, reservedAmount: 3_000_000 })).toEqual({
      status: 'OUT_OF_BUDGET', remainingMonth: 0, overBy: 0, monthBase: 0, spentThisMonth: 0,
    });
  });

  test('quỹ âm (dành sẵn > ngân sách) → OVER', () => {
    expect(computeMonthlyRemaining({ budget, transactions: [], today, reservedAmount: 3_200_000 })).toEqual({
      status: 'OVER', remainingMonth: -200_000, overBy: 200_000, monthBase: -200_000, spentThisMonth: 0,
    });
  });

  test('tháng 2/2027 (28 ngày): chi ngày 28 vẫn tính', () => {
    const feb = budgetOf(1_000_000, '2027-02');
    const result = computeMonthlyRemaining({ budget: feb, transactions: [expense(100_000, '2027-02-28')], today: '2027-02-10' });
    expect(result.spentThisMonth).toBe(100_000);
    expect(result.remainingMonth).toBe(900_000);
  });
});

// US13a/US13b: biên ngân sách theo ví (BR-24, BR-15, BR-36, BR-32, BR-33). Tháng 11/2026, ngân sách 3.000.000,
// hôm nay 16/11 (còn 15 ngày). Ví `wallet_default` và `bank` tính ngân sách; `save` (tiết kiệm) thì không.
describe('US13: budgetWalletIds (biên ngân sách theo ví)', () => {
  const budget = budgetOf(3_000_000, '2026-11');
  const today = '2026-11-16';
  const budgetWalletIds: ReadonlySet<string> = new Set(['wallet_default', 'bank']);
  let n = 0;
  const inWallet = (t: Transaction, walletId: string): Transaction =>
    walletId === 'wallet_default' ? t : { ...t, walletId };
  const pair = (from: string, to: string, amount: number, date: string, deletedAt: string | null = null) => {
    n += 1;
    const outId = `out-${n}`;
    const inId = `in-${n}`;
    const base = { amount, categoryId: null, date, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z', deletedAt };
    return [
      inWallet({ ...base, id: outId, type: 'TRANSFER_OUT', transferPeerId: inId }, from),
      inWallet({ ...base, id: inId, type: 'TRANSFER_IN', transferPeerId: outId }, to),
    ];
  };
  const adjustment = (signedDelta: number, date: string, walletId = 'wallet_default'): Transaction =>
    inWallet({ ...tx('ADJUSTMENT', Math.abs(signedDelta), date), categoryId: null, signedDelta }, walletId);
  // TC3: chi trước hôm nay 1.800.000 ở ví trong ngân sách → hạn mức 80.000.
  const base = () => [expense(1_000_000, '2026-11-05'), inWallet(expense(800_000, '2026-11-10'), 'bank')];

  test('không truyền budgetWalletIds → y hệt cũ (TC3: hạn mức 80.000)', () => {
    expect(computeDailyAllowance({ budget, transactions: base(), today })).toEqual(
      computeDailyAllowance({ budget, transactions: base(), today, budgetWalletIds }),
    );
    expect(computeDailyAllowance({ budget, transactions: base(), today, budgetWalletIds }).dayLimit).toBe(80_000);
  });

  test('BR-24: chi/thu ở ví ngoài ngân sách không đổi hạn mức ngày', () => {
    const list = [...base(), inWallet(expense(500_000, '2026-11-12'), 'save'), inWallet(income(2_000_000, '2026-11-12'), 'save'),
      inWallet(expense(60_000, today), 'save')];
    expect(computeDailyAllowance({ budget, transactions: list, today, budgetWalletIds })).toEqual({
      status: 'SAFE', dayLimit: 80_000, remainingToday: 80_000, overBy: 0,
    });
  });

  test('vắng budgetWalletIds thì chi ví ngoài ngân sách vẫn tính như cũ (tương thích ngược)', () => {
    const list = [...base(), inWallet(expense(500_000, '2026-11-12'), 'save')];
    // (3.000.000 − 2.300.000) ÷ 15 = 46.666 → 46.000
    expect(computeDailyAllowance({ budget, transactions: list, today }).dayLimit).toBe(46_000);
  });

  test('BR-15/BR-36: ADJUSTMENT (số dư ban đầu, đối chiếu) không bao giờ đổi hạn mức', () => {
    const list = [...base(), adjustment(1_000_000, '2026-11-05'), adjustment(-200_000, today, 'bank')];
    expect(computeDailyAllowance({ budget, transactions: list, today, budgetWalletIds }).dayLimit).toBe(80_000);
    expect(computeDailyAllowance({ budget, transactions: list, today }).dayLimit).toBe(80_000);
  });

  test('BR-32: chuyển nội bộ (trong↔trong, ngoài↔ngoài) bỏ qua', () => {
    const list = [...base(), ...pair('wallet_default', 'bank', 300_000, '2026-11-12'), ...pair('bank', 'wallet_default', 70_000, today)];
    expect(computeDailyAllowance({ budget, transactions: list, today, budgetWalletIds })).toEqual({
      status: 'SAFE', dayLimit: 80_000, remainingToday: 80_000, overBy: 0,
    });
    const outside: ReadonlySet<string> = new Set(['wallet_default']);
    const saves = [expense(1_800_000, '2026-11-05'), ...pair('bank', 'save', 500_000, '2026-11-12')];
    expect(computeDailyAllowance({ budget, transactions: saves, today, budgetWalletIds: outside }).dayLimit).toBe(80_000);
  });

  test('BR-33: chuyển từ ví trong ngân sách ra ví ngoài trước hôm nay → trừ quỹ (900.000 ÷ 15 = 60.000)', () => {
    const list = [...base(), ...pair('wallet_default', 'save', 300_000, '2026-11-12')];
    expect(computeDailyAllowance({ budget, transactions: list, today, budgetWalletIds })).toEqual({
      status: 'SAFE', dayLimit: 60_000, remainingToday: 60_000, overBy: 0,
    });
  });

  test('BR-33: chuyển từ ví ngoài vào ví trong ngân sách → cộng quỹ (1.650.000 ÷ 15 = 110.000)', () => {
    const list = [...base(), ...pair('save', 'bank', 450_000, '2026-11-14')];
    expect(computeDailyAllowance({ budget, transactions: list, today, budgetWalletIds }).dayLimit).toBe(110_000);
  });

  test('BR-33: chuyển ra ngoài ngân sách hôm nay tính như chi hôm nay (50.000 / 80.000 → SAFE, còn 30.000)', () => {
    const list = [...base(), ...pair('bank', 'save', 50_000, today)];
    expect(computeDailyAllowance({ budget, transactions: list, today, budgetWalletIds })).toEqual({
      status: 'SAFE', dayLimit: 80_000, remainingToday: 30_000, overBy: 0,
    });
  });

  test('cặp chuyển đã xoá mềm, hoặc thiếu dòng đối ứng → bỏ qua', () => {
    const [orphanOut] = pair('wallet_default', 'save', 300_000, '2026-11-12');
    const list = [...base(), ...pair('wallet_default', 'save', 400_000, '2026-11-12', '2026-11-13T00:00:00.000Z'), orphanOut];
    expect(computeDailyAllowance({ budget, transactions: list, today, budgetWalletIds }).dayLimit).toBe(80_000);
  });

  test('computeMonthlyRemaining áp dụng đồng nhất (BR-24, BR-15, BR-32, BR-33)', () => {
    const list = [
      ...base(),
      inWallet(expense(500_000, '2026-11-12'), 'save'),
      adjustment(1_000_000, '2026-11-02'),
      ...pair('wallet_default', 'bank', 300_000, '2026-11-12'),
      ...pair('wallet_default', 'save', 300_000, '2026-11-13'),
      ...pair('save', 'bank', 450_000, '2026-11-14'),
    ];
    expect(computeMonthlyRemaining({ budget, transactions: list, today, budgetWalletIds })).toEqual({
      status: 'SAFE', remainingMonth: 1_350_000, overBy: 0, monthBase: 3_450_000, spentThisMonth: 2_100_000,
    });
    // Vắng budgetWalletIds: như cũ, chỉ EXPENSE/INCOME, kể cả ví tiết kiệm.
    expect(computeMonthlyRemaining({ budget, transactions: list, today })).toEqual({
      status: 'WARNING', remainingMonth: 700_000, overBy: 0, monthBase: 3_000_000, spentThisMonth: 2_300_000,
    });
  });

  test('TC22 vẫn đúng khi có budgetWalletIds: khoản cố định POSTED hôm nay không trừ 2 lần', () => {
    const rent = expense(1_200_000, '2026-11-05');
    const before = [1, 2, 3, 4].map((d) => expense(60_000, `2026-11-0${d}`));
    const withIds = computeDailyAllowance({
      budget, transactions: [...before, rent], today: '2026-11-05', reservedAmount: 0,
      reservedTodayTransactionIds: new Set([rent.id]), budgetWalletIds,
    });
    expect(withIds).toEqual({ status: 'SAFE', dayLimit: 60_000, remainingToday: 60_000, overBy: 0 });
  });
});
