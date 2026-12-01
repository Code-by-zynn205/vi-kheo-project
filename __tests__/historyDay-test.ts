import {
  canStepNext,
  canStepNextMonth,
  canStepPrev,
  canStepPrevMonth,
  clampHistoryDate,
  formatDaySummary,
  initialHistoryDate,
  monthCalendarGrid,
  stepHistoryDate,
  summarizeDay,
} from '@/logic/historyDay';
import type { Transaction } from '@/types';

function transaction(id: string, amount: number, patch: Partial<Transaction> = {}): Transaction {
  return {
    id,
    type: 'EXPENSE',
    amount,
    categoryId: 'an_uong',
    date: '2026-11-19',
    createdAt: '2026-11-19T08:00:00.000Z',
    updatedAt: '2026-11-19T08:00:00.000Z',
    deletedAt: null,
    ...patch,
  };
}

const income = (id: string, amount: number, patch: Partial<Transaction> = {}) =>
  transaction(id, amount, { type: 'INCOME', categoryId: null, ...patch });

describe('H1/H2 initialHistoryDate', () => {
  it('H1: mặc định là hôm qua khi đã dùng từ trước', () => {
    expect(initialHistoryDate('2026-11-20', '2026-11-01')).toBe('2026-11-19');
  });

  it('H1: hôm qua qua tháng/năm', () => {
    expect(initialHistoryDate('2027-01-01', '2026-12-01')).toBe('2026-12-31');
  });

  it('H2: mở lần đầu hôm nay thì giữ ở hôm nay', () => {
    expect(initialHistoryDate('2026-11-20', '2026-11-20')).toBe('2026-11-20');
  });

  it('H2: phòng vệ firstOpenDate > today trả today', () => {
    expect(initialHistoryDate('2026-11-20', '2026-11-25')).toBe('2026-11-20');
  });

  it('H2: mở lần đầu hôm qua thì hôm qua = firstOpenDate', () => {
    expect(initialHistoryDate('2026-11-20', '2026-11-19')).toBe('2026-11-19');
  });
});

describe('clampHistoryDate', () => {
  it('giữ nguyên khi nằm trong đoạn', () => {
    expect(clampHistoryDate('2026-11-10', '2026-11-01', '2026-11-19')).toBe('2026-11-10');
  });
  it('kẹp cận dưới và cận trên', () => {
    expect(clampHistoryDate('2026-10-01', '2026-11-01', '2026-11-19')).toBe('2026-11-01');
    expect(clampHistoryDate('2026-12-01', '2026-11-01', '2026-11-19')).toBe('2026-11-19');
  });
  it('minDate > maxDate trả maxDate', () => {
    expect(clampHistoryDate('2026-11-10', '2026-11-20', '2026-11-19')).toBe('2026-11-19');
    expect(clampHistoryDate('2026-11-25', '2026-11-20', '2026-11-19')).toBe('2026-11-19');
  });
});

describe('H3 điều hướng ngày', () => {
  const min = '2026-11-01';
  const max = '2026-11-19';

  it('canStepPrev / canStepNext ở giữa và tại biên', () => {
    expect(canStepPrev('2026-11-10', min)).toBe(true);
    expect(canStepNext('2026-11-10', max)).toBe(true);
    expect(canStepPrev(min, min)).toBe(false);
    expect(canStepNext(max, max)).toBe(false);
    expect(canStepPrev('2026-11-02', min)).toBe(true);
    expect(canStepNext('2026-11-18', max)).toBe(true);
  });

  it('stepHistoryDate ở giữa', () => {
    expect(stepHistoryDate('2026-11-10', -1, min, max)).toBe('2026-11-09');
    expect(stepHistoryDate('2026-11-10', 1, min, max)).toBe('2026-11-11');
  });

  it('stepHistoryDate kẹp tại biên', () => {
    expect(stepHistoryDate(min, -1, min, max)).toBe(min);
    expect(stepHistoryDate(max, 1, min, max)).toBe(max);
    expect(stepHistoryDate('2026-11-02', -5, min, max)).toBe(min);
  });

  it('stepHistoryDate qua tháng và qua năm', () => {
    expect(stepHistoryDate('2026-12-01', -1, '2026-01-01', '2026-12-31')).toBe('2026-11-30');
    expect(stepHistoryDate('2026-12-31', 1, '2026-01-01', '2027-01-31')).toBe('2027-01-01');
    expect(stepHistoryDate('2027-01-01', -1, '2026-01-01', '2027-01-31')).toBe('2026-12-31');
  });

  it('stepHistoryDate qua ngày nhuận', () => {
    expect(stepHistoryDate('2028-03-01', -1, '2028-01-01', '2028-12-31')).toBe('2028-02-29');
  });
});

describe('H4 summarizeDay & formatDaySummary', () => {
  it('chỉ chi', () => {
    const summary = summarizeDay([transaction('a', 200_000), transaction('b', 15_000)]);
    expect(summary).toEqual({ totalExpense: 215_000, totalIncome: 0 });
    expect(formatDaySummary(summary)).toBe('Chi −215.000đ · Thu +0đ');
  });

  it('chỉ thu', () => {
    const summary = summarizeDay([income('a', 1_200_000)]);
    expect(summary).toEqual({ totalExpense: 0, totalIncome: 1_200_000 });
    expect(formatDaySummary(summary)).toBe('Chi 0đ · Thu +1.200.000đ');
  });

  it('cả chi và thu', () => {
    const summary = summarizeDay([transaction('a', 215_000), income('b', 1_200_000)]);
    expect(formatDaySummary(summary)).toBe('Chi −215.000đ · Thu +1.200.000đ');
  });

  it('rỗng', () => {
    const summary = summarizeDay([]);
    expect(summary).toEqual({ totalExpense: 0, totalIncome: 0 });
    expect(formatDaySummary(summary)).toBe('Chi 0đ · Thu +0đ');
  });

  it('bỏ khoản đã xoá mềm', () => {
    const summary = summarizeDay([
      transaction('a', 215_000),
      transaction('gone', 40_000, { deletedAt: '2026-11-19T10:00:00.000Z' }),
      income('gone-income', 500_000, { deletedAt: '2026-11-19T10:00:00.000Z' }),
    ]);
    expect(summary).toEqual({ totalExpense: 215_000, totalIncome: 0 });
    expect(formatDaySummary(summary)).toBe('Chi −215.000đ · Thu +0đ');
  });
});

describe('monthCalendarGrid', () => {
  const wide = ['2020-01-01', '2030-12-31'] as const;
  const realDays = (weeks: ReturnType<typeof monthCalendarGrid>) =>
    weeks.flat().filter((cell) => cell.date !== null);

  it('tháng bắt đầu Chủ Nhật (2026-11): 6 ô null đầu, 30 ngày', () => {
    const weeks = monthCalendarGrid('2026-11', ...wide);
    expect(weeks[0].slice(0, 6).every((c) => c.date === null && c.day === null && c.disabled)).toBe(true);
    expect(weeks[0][6]).toEqual({ date: '2026-11-01', day: 1, disabled: false });
    expect(realDays(weeks)).toHaveLength(30);
    expect(weeks).toHaveLength(6);
  });

  it('tháng bắt đầu Thứ Hai (2026-06): không đệm đầu', () => {
    const weeks = monthCalendarGrid('2026-06', ...wide);
    expect(weeks[0][0]).toEqual({ date: '2026-06-01', day: 1, disabled: false });
    expect(realDays(weeks)).toHaveLength(30);
  });

  it('tháng 2 nhuận 29 ngày và tháng 2 thường 28 ngày', () => {
    expect(realDays(monthCalendarGrid('2028-02', ...wide))).toHaveLength(29);
    expect(realDays(monthCalendarGrid('2026-02', ...wide))).toHaveLength(28);
  });

  it('tháng 2/2027 bắt đầu Thứ Hai: 4 tuần, không đệm', () => {
    const weeks = monthCalendarGrid('2027-02', ...wide);
    expect(weeks).toHaveLength(4);
    expect(weeks.flat().every((c) => c.date !== null)).toBe(true);
  });

  it('mọi tuần đúng 7 ô, ngày liên tiếp và đúng cột T2 → CN', () => {
    for (const month of ['2026-11', '2026-06', '2028-02', '2026-02', '2026-05', '2026-08']) {
      const weeks = monthCalendarGrid(month, ...wide);
      weeks.forEach((week) => expect(week).toHaveLength(7));
      realDays(weeks).forEach((cell, i) => expect(cell.day).toBe(i + 1));
      weeks.flat().forEach((cell, idx) => {
        if (cell.date) {
          const weekday = new Date(`${cell.date}T00:00:00.000Z`).getUTCDay();
          expect(idx % 7).toBe((weekday + 6) % 7);
        }
      });
    }
  });

  it('đệm cuối tuần cuối cho đủ 7 ô (2026-11 kết thúc Thứ Hai 30/11)', () => {
    const last = monthCalendarGrid('2026-11', ...wide).pop()!;
    expect(last[0].date).toBe('2026-11-30');
    expect(last.slice(1).every((c) => c.date === null && c.day === null && c.disabled)).toBe(true);
  });

  it('cờ disabled ngoài [minDate, maxDate]', () => {
    const weeks = monthCalendarGrid('2026-11', '2026-11-05', '2026-11-19');
    const byDate = new Map(weeks.flat().filter((c) => c.date).map((c) => [c.date, c.disabled]));
    expect(byDate.get('2026-11-04')).toBe(true);
    expect(byDate.get('2026-11-05')).toBe(false);
    expect(byDate.get('2026-11-19')).toBe(false);
    expect(byDate.get('2026-11-20')).toBe(true);
  });

  it('tháng hoàn toàn ngoài khoảng thì mọi ô disabled', () => {
    const weeks = monthCalendarGrid('2026-12', '2026-11-05', '2026-11-19');
    expect(weeks.flat().every((c) => c.disabled)).toBe(true);
  });
});

describe('canStepPrevMonth / canStepNextMonth', () => {
  it('prev: chỉ khi tháng > tháng của minDate', () => {
    expect(canStepPrevMonth('2026-11', '2026-10-15')).toBe(true);
    expect(canStepPrevMonth('2026-11', '2026-11-03')).toBe(false);
    expect(canStepPrevMonth('2026-11', '2026-12-01')).toBe(false);
    expect(canStepPrevMonth('2027-01', '2026-12-31')).toBe(true);
  });
  it('next: chỉ khi tháng < tháng của maxDate', () => {
    expect(canStepNextMonth('2026-10', '2026-11-19')).toBe(true);
    expect(canStepNextMonth('2026-11', '2026-11-19')).toBe(false);
    expect(canStepNextMonth('2026-12', '2026-11-19')).toBe(false);
    expect(canStepNextMonth('2026-12', '2027-01-02')).toBe(true);
  });
});
