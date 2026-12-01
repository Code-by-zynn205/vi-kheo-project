import {
  MAX_CATCHUP_OCCURRENCES,
  RECURRING_REMINDER_TIME,
  buildRecurringReminderSlots,
  computeFirstDueDate,
  computeMonthClampedDate,
  generateDueDates,
  listRuleDatesInMonth,
  stepRecurringDate,
} from '@/logic/recurring';
import type { RecurringRule } from '@/types';
import { addDays } from '@/utils/date';

function rule(patch: Partial<RecurringRule> = {}): RecurringRule {
  return {
    id: 'r1',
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

function walk(first: string, r: Pick<RecurringRule, 'frequency' | 'interval' | 'dayOfMonth' | 'startDate'>, n: number) {
  const dates = [first];
  while (dates.length < n) dates.push(stepRecurringDate(dates[dates.length - 1], r));
  return dates;
}

describe('hằng số', () => {
  test('MAX_CATCHUP_OCCURRENCES = 31 (BR-51) và nhắc lúc 20:00 (BR-122)', () => {
    expect(MAX_CATCHUP_OCCURRENCES).toBe(31);
    expect(RECURRING_REMINDER_TIME).toBe('20:00');
  });
});

describe('computeMonthClampedDate (BR-50, EC-14)', () => {
  test.each([
    [2026, 2, 31, '2026-02-28'],
    [2026, 2, 29, '2026-02-28'],
    [2028, 2, 31, '2028-02-29'],
    [2028, 2, 29, '2028-02-29'],
    [2026, 4, 31, '2026-04-30'],
    [2026, 1, 31, '2026-01-31'],
    [2026, 11, 5, '2026-11-05'],
    [2026, 12, 31, '2026-12-31'],
  ])('%i-%i ngày %i → %s', (year, month, day, expected) => {
    expect(computeMonthClampedDate(year, month, day)).toBe(expected);
  });
});

describe('stepRecurringDate', () => {
  const base = { interval: 1, dayOfMonth: null, startDate: '2026-11-05' } as const;

  test('DAILY / WEEKLY / BIWEEKLY cộng đúng số ngày × interval, qua tháng và qua năm', () => {
    expect(stepRecurringDate('2026-11-30', { ...base, frequency: 'DAILY' })).toBe('2026-12-01');
    expect(stepRecurringDate('2026-12-31', { ...base, frequency: 'DAILY' })).toBe('2027-01-01');
    expect(stepRecurringDate('2026-11-01', { ...base, frequency: 'DAILY', interval: 3 })).toBe('2026-11-04');
    expect(stepRecurringDate('2026-11-26', { ...base, frequency: 'WEEKLY' })).toBe('2026-12-03');
    expect(stepRecurringDate('2026-11-26', { ...base, frequency: 'WEEKLY', interval: 2 })).toBe('2026-12-10');
    expect(stepRecurringDate('2026-11-26', { ...base, frequency: 'BIWEEKLY' })).toBe('2026-12-10');
    expect(stepRecurringDate('2026-11-26', { ...base, frequency: 'BIWEEKLY', interval: 2 })).toBe('2026-12-24');
  });

  test('REC1: MONTHLY dayOfMonth 31 từ 31/01/2026 → 28/02, 31/03, 30/04 (kẹp cuối tháng, không trôi ngày)', () => {
    const r = { frequency: 'MONTHLY', interval: 1, dayOfMonth: 31, startDate: '2026-01-31' } as const;
    expect(walk('2026-01-31', r, 5)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']);
  });

  test('REC1: năm nhuận 2028 → 29/02', () => {
    const r = { frequency: 'MONTHLY', interval: 1, dayOfMonth: 31, startDate: '2028-01-31' } as const;
    expect(walk('2028-01-31', r, 3)).toEqual(['2028-01-31', '2028-02-29', '2028-03-31']);
  });

  test('MONTHLY không có dayOfMonth dùng ngày của startDate', () => {
    const r = { frequency: 'MONTHLY', interval: 1, dayOfMonth: null, startDate: '2026-01-30' } as const;
    expect(walk('2026-01-30', r, 4)).toEqual(['2026-01-30', '2026-02-28', '2026-03-30', '2026-04-30']);
  });

  test('MONTHLY interval 2 và qua năm', () => {
    const r = { frequency: 'MONTHLY', interval: 2, dayOfMonth: 15, startDate: '2026-11-15' } as const;
    expect(walk('2026-11-15', r, 4)).toEqual(['2026-11-15', '2027-01-15', '2027-03-15', '2027-05-15']);
  });

  test('MONTHLY interval 12 = 1 năm; tháng 12 → tháng 1 năm sau', () => {
    expect(stepRecurringDate('2026-12-05', { frequency: 'MONTHLY', interval: 1, dayOfMonth: 5, startDate: '2026-11-05' })).toBe(
      '2027-01-05',
    );
    expect(stepRecurringDate('2026-11-05', { frequency: 'MONTHLY', interval: 12, dayOfMonth: 5, startDate: '2026-11-05' })).toBe(
      '2027-11-05',
    );
  });

  test('YEARLY: 29/02 → 28/02 năm thường, về 29/02 năm nhuận kế tiếp', () => {
    const r = { frequency: 'YEARLY', interval: 1, dayOfMonth: null, startDate: '2028-02-29' } as const;
    expect(walk('2028-02-29', r, 6)).toEqual([
      '2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29', '2033-02-28',
    ]);
  });

  test('YEARLY interval 2 giữ tháng của startDate', () => {
    const r = { frequency: 'YEARLY', interval: 2, dayOfMonth: null, startDate: '2026-11-05' } as const;
    expect(walk('2026-11-05', r, 3)).toEqual(['2026-11-05', '2028-11-05', '2030-11-05']);
  });
});

describe('computeFirstDueDate', () => {
  test('DAILY / WEEKLY / BIWEEKLY: chính startDate', () => {
    for (const frequency of ['DAILY', 'WEEKLY', 'BIWEEKLY'] as const) {
      expect(computeFirstDueDate({ frequency, interval: 1, dayOfMonth: null, startDate: '2026-11-10' })).toBe('2026-11-10');
    }
  });

  test('MONTHLY: ngày dayOfMonth của tháng bắt đầu nếu chưa qua startDate, ngược lại sang tháng sau', () => {
    const m = { frequency: 'MONTHLY', interval: 1 } as const;
    expect(computeFirstDueDate({ ...m, dayOfMonth: 20, startDate: '2026-11-10' })).toBe('2026-11-20');
    expect(computeFirstDueDate({ ...m, dayOfMonth: 5, startDate: '2026-11-10' })).toBe('2026-12-05');
    expect(computeFirstDueDate({ ...m, dayOfMonth: null, startDate: '2026-11-10' })).toBe('2026-11-10');
    expect(computeFirstDueDate({ ...m, dayOfMonth: 31, startDate: '2026-02-01' })).toBe('2026-02-28');
  });

  test('YEARLY có dayOfMonth: cùng quy tắc trong năm bắt đầu', () => {
    const y = { frequency: 'YEARLY', interval: 1, startDate: '2026-11-10' } as const;
    expect(computeFirstDueDate({ ...y, dayOfMonth: 20 })).toBe('2026-11-20');
    expect(computeFirstDueDate({ ...y, dayOfMonth: 5 })).toBe('2027-11-05');
  });
});

describe('generateDueDates (BR-51, BR-52, EC-15)', () => {
  test('chưa tới hạn → không sinh gì, nextDueDate giữ nguyên', () => {
    expect(generateDueDates(rule(), '2026-11-04')).toEqual({
      dueDates: [], nextDueDate: '2026-11-05', ended: false, totalAdvanced: 0,
    });
  });

  test('quy tắc PAUSED / ENDED hoặc nextDueDate null → không sinh', () => {
    expect(generateDueDates(rule({ status: 'PAUSED' }), '2026-12-31').dueDates).toEqual([]);
    expect(generateDueDates(rule({ status: 'ENDED', nextDueDate: null }), '2026-12-31')).toEqual({
      dueDates: [], nextDueDate: null, ended: false, totalAdvanced: 0,
    });
  });

  test('đúng hạn hôm nay → 1 kỳ, nextDueDate tiến sang kỳ sau', () => {
    expect(generateDueDates(rule(), '2026-11-05')).toEqual({
      dueDates: ['2026-11-05'], nextDueDate: '2026-12-05', ended: false, totalAdvanced: 1,
    });
  });

  test('chạy bù nhiều kỳ theo tháng: 05/11 đến 12/01 → 05/11, 05/12, 05/01', () => {
    expect(generateDueDates(rule(), '2027-01-12')).toEqual({
      dueDates: ['2026-11-05', '2026-12-05', '2027-01-05'], nextDueDate: '2027-02-05', ended: false, totalAdvanced: 3,
    });
  });

  test('REC2 / AC2: DAILY không mở app 60 ngày → chỉ giữ 31 kỳ gần nhất, nextDueDate là ngày mai', () => {
    const today = '2026-11-30';
    const first = addDays(today, -59);
    const result = generateDueDates(
      rule({ frequency: 'DAILY', dayOfMonth: null, startDate: first, nextDueDate: first }),
      today,
    );
    expect(result.totalAdvanced).toBe(60);
    expect(result.dueDates).toHaveLength(31);
    expect(result.dueDates[0]).toBe(addDays(today, -30));
    expect(result.dueDates[30]).toBe(today);
    expect(result.nextDueDate).toBe('2026-12-01');
    expect(result.ended).toBe(false);
  });

  test('đúng 31 kỳ thì giữ nguyên cả 31, 32 kỳ thì bỏ kỳ cũ nhất', () => {
    const today = '2026-12-31';
    const make = (days: number) => {
      const first = addDays(today, -(days - 1));
      return generateDueDates(rule({ frequency: 'DAILY', dayOfMonth: null, startDate: first, nextDueDate: first }), today);
    };
    expect(make(31).dueDates).toHaveLength(31);
    expect(make(31).dueDates[0]).toBe('2026-12-01');
    expect(make(32).dueDates).toHaveLength(31);
    expect(make(32).dueDates[0]).toBe('2026-12-01');
  });

  test('chạm endDate: dừng, ended = true, nextDueDate = null', () => {
    const result = generateDueDates(
      rule({ frequency: 'DAILY', dayOfMonth: null, startDate: '2026-11-01', nextDueDate: '2026-11-01', endDate: '2026-11-03' }),
      '2026-11-10',
    );
    expect(result).toEqual({
      dueDates: ['2026-11-01', '2026-11-02', '2026-11-03'], nextDueDate: null, ended: true, totalAdvanced: 3,
    });
  });

  test('kỳ cuối đúng endDate nhưng chưa quá hạn tới hôm nay: kỳ kế vượt endDate nên kết thúc luôn', () => {
    expect(generateDueDates(rule({ endDate: '2026-11-20' }), '2026-11-05')).toEqual({
      dueDates: ['2026-11-05'], nextDueDate: null, ended: true, totalAdvanced: 1,
    });
  });

  test('nextDueDate đã vượt endDate → ended, không sinh kỳ nào', () => {
    expect(generateDueDates(rule({ endDate: '2026-11-04' }), '2026-11-05')).toEqual({
      dueDates: [], nextDueDate: null, ended: true, totalAdvanced: 0,
    });
  });

  test('maxOccurrences: chỉ sinh phần còn lại (max − generatedCount) rồi kết thúc', () => {
    const result = generateDueDates(
      rule({ frequency: 'DAILY', dayOfMonth: null, startDate: '2026-11-01', nextDueDate: '2026-11-04', maxOccurrences: 5, generatedCount: 3 }),
      '2026-11-30',
    );
    expect(result).toEqual({ dueDates: ['2026-11-04', '2026-11-05'], nextDueDate: null, ended: true, totalAdvanced: 2 });
  });

  test('maxOccurrences vừa đạt ở kỳ vừa sinh → ended dù nextDueDate còn trong tương lai', () => {
    expect(generateDueDates(rule({ maxOccurrences: 2, generatedCount: 1 }), '2026-11-10')).toEqual({
      dueDates: ['2026-11-05'], nextDueDate: null, ended: true, totalAdvanced: 1,
    });
  });

  test('kỳ bị cắt bớt (cũ hơn 31) vẫn tính vào generatedCount qua totalAdvanced', () => {
    const today = '2026-12-31';
    const first = addDays(today, -39);
    const result = generateDueDates(
      rule({ frequency: 'DAILY', dayOfMonth: null, startDate: first, nextDueDate: first, maxOccurrences: 100 }),
      today,
    );
    expect(result.totalAdvanced).toBe(40);
    expect(result.dueDates).toHaveLength(31);
  });

  test('hàm thuần: không đổi quy tắc đầu vào', () => {
    const input = rule();
    const copy = JSON.parse(JSON.stringify(input));
    generateDueDates(input, '2027-03-01');
    expect(input).toEqual(copy);
  });
});

describe('listRuleDatesInMonth', () => {
  test('MONTHLY dayOfMonth 5 → 1 kỳ trong tháng 11', () => {
    expect(listRuleDatesInMonth(rule(), '2026-11')).toEqual(['2026-11-05']);
  });

  test('tháng trước nextDueDate và tháng sau xa → không có kỳ (kỳ đã sinh thì nằm trong occurrence)', () => {
    const r = rule({ nextDueDate: '2026-12-05', generatedCount: 1 });
    expect(listRuleDatesInMonth(r, '2026-11')).toEqual([]);
    expect(listRuleDatesInMonth(r, '2026-12')).toEqual(['2026-12-05']);
  });

  test('EC-14: dayOfMonth 31 → 28/02/2026 và 29/02/2028', () => {
    const r26 = rule({ dayOfMonth: 31, startDate: '2026-01-31', nextDueDate: '2026-02-28', generatedCount: 1 });
    expect(listRuleDatesInMonth(r26, '2026-02')).toEqual(['2026-02-28']);
    const r28 = rule({ dayOfMonth: 31, startDate: '2028-01-31', nextDueDate: '2028-02-29', generatedCount: 1 });
    expect(listRuleDatesInMonth(r28, '2028-02')).toEqual(['2028-02-29']);
  });

  test('WEEKLY có nhiều kỳ trong tháng', () => {
    const r = rule({ frequency: 'WEEKLY', dayOfMonth: null, startDate: '2026-11-02', nextDueDate: '2026-11-02' });
    expect(listRuleDatesInMonth(r, '2026-11')).toEqual(['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']);
  });

  test('tôn trọng endDate và maxOccurrences', () => {
    const weekly = { frequency: 'WEEKLY', dayOfMonth: null, startDate: '2026-11-02', nextDueDate: '2026-11-02' } as const;
    expect(listRuleDatesInMonth(rule({ ...weekly, endDate: '2026-11-16' }), '2026-11')).toEqual([
      '2026-11-02', '2026-11-09', '2026-11-16',
    ]);
    expect(listRuleDatesInMonth(rule({ ...weekly, maxOccurrences: 2 }), '2026-11')).toEqual(['2026-11-02', '2026-11-09']);
    expect(listRuleDatesInMonth(rule({ ...weekly, maxOccurrences: 5, generatedCount: 4 }), '2026-11')).toEqual(['2026-11-02']);
  });

  test('chỉ quy tắc ACTIVE; PAUSED / ENDED trả rỗng', () => {
    expect(listRuleDatesInMonth(rule({ status: 'PAUSED' }), '2026-11')).toEqual([]);
    expect(listRuleDatesInMonth(rule({ status: 'ENDED', nextDueDate: null }), '2026-11')).toEqual([]);
  });
});

describe('buildRecurringReminderSlots (AC9, BR-122, BR-127)', () => {
  const NINE_AM = 9 * 60;

  test('AC9: remindDaysBefore = 2, hạn 05/11, hôm nay 02/11 → hẹn 03/11 lúc 20:00', () => {
    const slots = buildRecurringReminderSlots({ rules: [rule({ remindDaysBefore: 2 })], today: '2026-11-02', nowMinutes: NINE_AM });
    expect(slots).toEqual([
      {
        slot: '2026-11-03T20:00',
        ruleId: 'r1',
        dueDate: '2026-11-05',
        title: 'Khoản định kỳ sắp tới hạn',
        body: 'Tiền trọ 1.200.000đ tới hạn ngày 05/11.',
      },
    ]);
  });

  test('bỏ quy tắc remindDaysBefore = 0, PAUSED, ENDED / nextDueDate null', () => {
    const rules = [
      rule({ id: 'a', remindDaysBefore: 0 }),
      rule({ id: 'b', remindDaysBefore: 2, status: 'PAUSED' }),
      rule({ id: 'c', remindDaysBefore: 2, status: 'ENDED', nextDueDate: null }),
    ];
    expect(buildRecurringReminderSlots({ rules, today: '2026-11-02', nowMinutes: NINE_AM })).toEqual([]);
  });

  test('ngày nhắc là hôm nay: chỉ lấy khi nowMinutes < 20:00', () => {
    const rules = [rule({ remindDaysBefore: 2 })];
    expect(buildRecurringReminderSlots({ rules, today: '2026-11-03', nowMinutes: 19 * 60 + 59 })).toHaveLength(1);
    expect(buildRecurringReminderSlots({ rules, today: '2026-11-03', nowMinutes: 20 * 60 })).toEqual([]);
    expect(buildRecurringReminderSlots({ rules, today: '2026-11-03', nowMinutes: 23 * 60 })).toEqual([]);
  });

  test('ngày nhắc đã qua (hạn sắp tới nhưng nhắc trước hôm nay) → bỏ', () => {
    expect(buildRecurringReminderSlots({ rules: [rule({ remindDaysBefore: 3 })], today: '2026-11-04', nowMinutes: NINE_AM })).toEqual([]);
  });

  test('cửa sổ 7 ngày: ngày nhắc thứ 7 (today + 6) có, today + 7 không; horizonDays tuỳ chỉnh', () => {
    const r = rule({ remindDaysBefore: 1, nextDueDate: '2026-11-09' }); // nhắc 08/11
    expect(buildRecurringReminderSlots({ rules: [r], today: '2026-11-02', nowMinutes: NINE_AM })).toHaveLength(1);
    expect(buildRecurringReminderSlots({ rules: [r], today: '2026-11-01', nowMinutes: NINE_AM })).toHaveLength(0);
    expect(buildRecurringReminderSlots({ rules: [r], today: '2026-11-01', nowMinutes: NINE_AM, horizonDays: 8 })).toHaveLength(1);
  });

  test('quy tắc lặp nhiều lần trong cửa sổ → mỗi ngày nhắc 1 mốc', () => {
    const r = rule({ frequency: 'DAILY', dayOfMonth: null, startDate: '2026-11-03', nextDueDate: '2026-11-03', remindDaysBefore: 1 });
    const slots = buildRecurringReminderSlots({ rules: [r], today: '2026-11-02', nowMinutes: NINE_AM });
    expect(slots.map((s) => s.slot)).toEqual([
      '2026-11-02T20:00', '2026-11-03T20:00', '2026-11-04T20:00', '2026-11-05T20:00', '2026-11-06T20:00',
      '2026-11-07T20:00', '2026-11-08T20:00',
    ]);
    expect(slots[0].dueDate).toBe('2026-11-03');
  });

  test('tôn trọng endDate: kỳ sau endDate không nhắc', () => {
    const r = rule({ frequency: 'DAILY', dayOfMonth: null, startDate: '2026-11-03', nextDueDate: '2026-11-03', remindDaysBefore: 1, endDate: '2026-11-04' });
    expect(buildRecurringReminderSlots({ rules: [r], today: '2026-11-02', nowMinutes: NINE_AM }).map((s) => s.slot)).toEqual([
      '2026-11-02T20:00', '2026-11-03T20:00',
    ]);
  });

  test('BR-127: nhiều khoản cùng ngày nhắc → 1 thông báo định kỳ, chọn kỳ gần hạn nhất và nêu số khoản còn lại', () => {
    const rules = [
      rule({ id: 'late', note: 'Gói 4G', amount: 70_000, nextDueDate: '2026-11-06', remindDaysBefore: 3 }),
      rule({ id: 'near', note: 'Tiền trọ', nextDueDate: '2026-11-05', remindDaysBefore: 2 }),
      rule({ id: 'mid', note: 'Điện', amount: 250_000, nextDueDate: '2026-11-06', remindDaysBefore: 3 }),
    ];
    const slots = buildRecurringReminderSlots({ rules, today: '2026-11-02', nowMinutes: NINE_AM });
    expect(slots).toHaveLength(1);
    expect(slots[0]).toMatchObject({
      slot: '2026-11-03T20:00',
      ruleId: 'near',
      dueDate: '2026-11-05',
      title: 'Có khoản định kỳ sắp tới hạn',
      body: 'Tiền trọ 1.200.000đ tới hạn ngày 05/11. Còn 2 khoản khác sắp tới hạn.',
    });
  });

  test('BR-127: tổng thông báo trong ngày không quá 3 (reservedSlotsPerDate)', () => {
    const rules = [rule({ remindDaysBefore: 2 })];
    const input = { rules, today: '2026-11-02', nowMinutes: NINE_AM };
    expect(buildRecurringReminderSlots({ ...input, reservedSlotsPerDate: { '2026-11-03': 1 } })).toHaveLength(1);
    expect(buildRecurringReminderSlots({ ...input, reservedSlotsPerDate: { '2026-11-03': 2 } })).toHaveLength(1);
    expect(buildRecurringReminderSlots({ ...input, reservedSlotsPerDate: { '2026-11-03': 3 } })).toEqual([]);
    expect(buildRecurringReminderSlots({ ...input, reservedSlotsPerDate: { '2026-11-04': 3 } })).toHaveLength(1);
  });

  test('khoản thu không có note dùng nhãn "Khoản thu"; khoản chi không note dùng tên danh mục', () => {
    const income = rule({ id: 'i', type: 'INCOME', categoryId: null, note: undefined, amount: 2_000_000, remindDaysBefore: 2 });
    const expense = rule({ id: 'e', note: undefined, categoryId: 'hoc_tap', remindDaysBefore: 2, nextDueDate: '2026-11-06' });
    expect(buildRecurringReminderSlots({ rules: [income], today: '2026-11-02', nowMinutes: NINE_AM })[0].body).toBe(
      'Khoản thu 2.000.000đ tới hạn ngày 05/11.',
    );
    expect(buildRecurringReminderSlots({ rules: [expense], today: '2026-11-03', nowMinutes: NINE_AM })[0].body).toBe(
      'Học tập & Tài liệu 1.200.000đ tới hạn ngày 06/11.',
    );
  });
});
