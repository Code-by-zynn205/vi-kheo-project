import { computeTrialStats, weekdayShort } from '@/logic/trialStats';

describe('weekdayShort', () => {
  test('2026-12-04 là T6', () => {
    expect(weekdayShort('2026-12-04')).toBe('T6');
  });

  test('đủ 7 thứ T2 … CN (06/12/2026 là Chủ nhật)', () => {
    expect(weekdayShort('2026-11-30')).toBe('T2');
    expect(weekdayShort('2026-12-01')).toBe('T3');
    expect(weekdayShort('2026-12-02')).toBe('T4');
    expect(weekdayShort('2026-12-03')).toBe('T5');
    expect(weekdayShort('2026-12-05')).toBe('T7');
    expect(weekdayShort('2026-12-06')).toBe('CN');
  });
});

describe('computeTrialStats', () => {
  test('T1: 04–10/12, ghi 04/05/06/08/10 → n=7, x=5, ngày thứ 7 có ghi', () => {
    const stats = computeTrialStats({
      firstOpenDate: '2026-12-04',
      today: '2026-12-10',
      entryDates: ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-08', '2026-12-10'],
    });
    expect(stats.daysUsed).toBe(7);
    expect(stats.daysWithEntry).toBe(5);
    expect(stats.day7Date).toBe('2026-12-10');
    expect(stats.day7Status).toBe('YES');
    expect(stats.last7.map((d) => d.date)).toEqual([
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
    ]);
    expect(stats.last7.map((d) => d.hasEntry)).toEqual([true, true, true, false, true, false, true]);
    expect(stats.last7.map((d) => d.weekdayShort)).toEqual(['T6', 'T7', 'CN', 'T2', 'T3', 'T4', 'T5']);
  });

  test('T2: ngày đầu tiên, chưa ghi → n=1, x=0', () => {
    const stats = computeTrialStats({ firstOpenDate: '2026-12-04', today: '2026-12-04', entryDates: [] });
    expect(stats.daysUsed).toBe(1);
    expect(stats.daysWithEntry).toBe(0);
    expect(stats.day7Status).toBe('NOT_YET');
  });

  test('T3: 04–06/12, ghi 04 → n=3, x=1, ngày thứ 7 "Chưa tới"', () => {
    const stats = computeTrialStats({
      firstOpenDate: '2026-12-04',
      today: '2026-12-06',
      entryDates: ['2026-12-04'],
    });
    expect(stats.daysUsed).toBe(3);
    expect(stats.daysWithEntry).toBe(1);
    expect(stats.day7Date).toBe('2026-12-10');
    expect(stats.day7Status).toBe('NOT_YET');
  });

  test('T4: 28/11–04/12 qua tháng, ghi 28/11, 30/11, 02/12 → n=7, x=3, đúng ngày và thứ', () => {
    const stats = computeTrialStats({
      firstOpenDate: '2026-11-28',
      today: '2026-12-04',
      entryDates: ['2026-11-28', '2026-11-30', '2026-12-02'],
    });
    expect(stats.daysUsed).toBe(7);
    expect(stats.daysWithEntry).toBe(3);
    expect(stats.day7Date).toBe('2026-12-04');
    expect(stats.day7Status).toBe('NO');
    expect(stats.last7.map((d) => d.date)).toEqual([
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
    ]);
    expect(stats.last7.map((d) => d.hasEntry)).toEqual([true, false, true, false, true, false, false]);
    expect(stats.last7.map((d) => d.weekdayShort)).toEqual(['T7', 'CN', 'T2', 'T3', 'T4', 'T5', 'T6']);
  });

  test('T5: khoản 08/12 đã xoá nên entryDates chỉ có 04/12 → x=1, ngày thứ 7 "Không"', () => {
    const stats = computeTrialStats({
      firstOpenDate: '2026-12-04',
      today: '2026-12-10',
      entryDates: ['2026-12-04'],
    });
    expect(stats.daysUsed).toBe(7);
    expect(stats.daysWithEntry).toBe(1);
    expect(stats.day7Status).toBe('NO');
    expect(stats.last7.find((d) => d.date === '2026-12-08')?.hasEntry).toBe(false);
  });

  test('Review Focus #1: giờ máy lùi trước firstOpenDate → n=1, x=0, NOT_YET, last7 không chấm nào', () => {
    const stats = computeTrialStats({
      firstOpenDate: '2026-12-04',
      today: '2026-12-01',
      entryDates: ['2026-12-01', '2026-12-04', '2026-12-05'],
    });
    expect(stats.daysUsed).toBe(1);
    expect(stats.daysWithEntry).toBe(0);
    expect(stats.day7Date).toBe('2026-12-10');
    expect(stats.day7Status).toBe('NOT_YET');
    expect(stats.last7).toHaveLength(7);
    expect(stats.last7[6]?.date).toBe('2026-12-01');
    expect(stats.last7.every((d) => !d.hasEntry)).toBe(true);
  });

  test('Review Focus #2: bỏ ngày trước firstOpenDate và sau today; ngày trùng chỉ đếm 1 lần', () => {
    const stats = computeTrialStats({
      firstOpenDate: '2026-12-04',
      today: '2026-12-06',
      entryDates: ['2026-12-02', '2026-12-04', '2026-12-04', '2026-12-05', '2026-12-09'],
    });
    expect(stats.daysUsed).toBe(3);
    expect(stats.daysWithEntry).toBe(2);
    const dot = (date: string) => stats.last7.find((d) => d.date === date);
    expect(stats.last7[0]?.date).toBe('2026-11-30');
    expect(dot('2026-12-02')?.hasEntry).toBe(false);
    expect(dot('2026-12-04')?.hasEntry).toBe(true);
    expect(dot('2026-12-05')?.hasEntry).toBe(true);
    expect(dot('2026-12-06')?.hasEntry).toBe(false);
  });

  test('Review Focus #3: last7 gồm ngày < firstOpenDate với hasEntry=false', () => {
    const stats = computeTrialStats({
      firstOpenDate: '2026-12-04',
      today: '2026-12-04',
      entryDates: ['2026-12-04'],
    });
    expect(stats.last7).toHaveLength(7);
    expect(stats.last7.map((d) => d.hasEntry)).toEqual([false, false, false, false, false, false, true]);
    expect(stats.daysWithEntry).toBe(1);
  });

  test('ngày thứ 7: chưa tới ở ngày thứ 6, "Không" khi đúng ngày thứ 7 mà chưa ghi', () => {
    expect(
      computeTrialStats({ firstOpenDate: '2026-12-04', today: '2026-12-09', entryDates: [] }).day7Status,
    ).toBe('NOT_YET');
    expect(
      computeTrialStats({ firstOpenDate: '2026-12-04', today: '2026-12-10', entryDates: [] }).day7Status,
    ).toBe('NO');
  });

  test('thuần: cùng input cho cùng output', () => {
    const input = { firstOpenDate: '2026-12-04', today: '2026-12-10', entryDates: ['2026-12-04'] };
    expect(computeTrialStats(input)).toEqual(computeTrialStats(input));
  });
});
