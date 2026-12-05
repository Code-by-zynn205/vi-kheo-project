import {
  DEFAULT_REMINDER_TIME,
  REMINDER_MINUTES,
  REMINDER_TIME_OPTIONS,
  computeReminderSlots,
  isValidReminderTime,
  parseReminderTime,
  shouldInviteReminder,
} from '@/logic/reminderSchedule';

const at = (hour: number, minute = 0) => hour * 60 + minute;

describe('computeReminderSlots (US05, ADR-04)', () => {
  test('REMINDER_MINUTES là 21:00', () => {
    expect(REMINDER_MINUTES).toBe(1260);
  });

  test('R1: 26/11 20:00, hôm nay chưa ghi → 7 mốc từ 26/11 đến 02/12', () => {
    expect(computeReminderSlots({
      enabled: true, today: '2026-11-26', nowMinutes: at(20), hasEntryToday: false,
    })).toEqual([
      '2026-11-26T21:00', '2026-11-27T21:00', '2026-11-28T21:00', '2026-11-29T21:00',
      '2026-11-30T21:00', '2026-12-01T21:00', '2026-12-02T21:00',
    ]);
  });

  test('R2: 26/11 20:00, hôm nay đã ghi → 7 mốc từ 27/11 đến 03/12, bỏ hôm nay', () => {
    expect(computeReminderSlots({
      enabled: true, today: '2026-11-26', nowMinutes: at(20), hasEntryToday: true,
    })).toEqual([
      '2026-11-27T21:00', '2026-11-28T21:00', '2026-11-29T21:00', '2026-11-30T21:00',
      '2026-12-01T21:00', '2026-12-02T21:00', '2026-12-03T21:00',
    ]);
  });

  test('R3: 26/11 21:30 chưa ghi → từ 27/11 đến 03/12, không hẹn giờ 21:00 đã qua', () => {
    const slots = computeReminderSlots({
      enabled: true, today: '2026-11-26', nowMinutes: at(21, 30), hasEntryToday: false,
    });
    expect(slots).toHaveLength(7);
    expect(slots[0]).toBe('2026-11-27T21:00');
    expect(slots[6]).toBe('2026-12-03T21:00');
    expect(slots).not.toContain('2026-11-26T21:00');
  });

  test('R4: tắt nhắc → không có mốc nào', () => {
    expect(computeReminderSlots({
      enabled: false, today: '2026-11-26', nowMinutes: at(20), hasEntryToday: false,
    })).toEqual([]);
  });

  test('R5: 30/11 20:00 → 30/11 rồi 01/12 … 06/12, qua tháng đúng', () => {
    expect(computeReminderSlots({
      enabled: true, today: '2026-11-30', nowMinutes: at(20), hasEntryToday: false,
    })).toEqual([
      '2026-11-30T21:00', '2026-12-01T21:00', '2026-12-02T21:00', '2026-12-03T21:00',
      '2026-12-04T21:00', '2026-12-05T21:00', '2026-12-06T21:00',
    ]);
  });

  test('qua năm và năm nhuận: 28/12/2027 → 03/01/2028; 25/02/2028 đã ghi → 26/02 … 03/03', () => {
    expect(computeReminderSlots({
      enabled: true, today: '2027-12-28', nowMinutes: at(8), hasEntryToday: false,
    }).slice(-1)).toEqual(['2028-01-03T21:00']);
    expect(computeReminderSlots({
      enabled: true, today: '2028-02-25', nowMinutes: at(8), hasEntryToday: true,
    })).toEqual([
      '2028-02-26T21:00', '2028-02-27T21:00', '2028-02-28T21:00', '2028-02-29T21:00',
      '2028-03-01T21:00', '2028-03-02T21:00', '2028-03-03T21:00',
    ]);
  });

  test('biên 20:59 vẫn hẹn hôm nay, đúng 21:00 thì bỏ (không hẹn giờ đã tới)', () => {
    const base = { enabled: true, today: '2026-11-26', hasEntryToday: false } as const;
    expect(computeReminderSlots({ ...base, nowMinutes: at(20, 59) })[0]).toBe('2026-11-26T21:00');
    expect(computeReminderSlots({ ...base, nowMinutes: at(21) })[0]).toBe('2026-11-27T21:00');
  });
});

describe('shouldInviteReminder (US05 AC5, AC6)', () => {
  const base = { totalCreated: 3, reminderEnabled: false, inviteShownAt: null };

  test('đủ 3 khoản, chưa bật, chưa mời → mời', () => {
    expect(shouldInviteReminder(base)).toBe(true);
    expect(shouldInviteReminder({ ...base, totalCreated: 10 })).toBe(true);
  });

  test('mới 2 khoản → không mời', () => {
    expect(shouldInviteReminder({ ...base, totalCreated: 2 })).toBe(false);
  });

  test('đã mời một lần → không mời lại', () => {
    expect(shouldInviteReminder({ ...base, inviteShownAt: '2026-11-26T13:00:00.000Z' })).toBe(false);
  });

  test('đã bật nhắc → không mời', () => {
    expect(shouldInviteReminder({ ...base, reminderEnabled: true })).toBe(false);
  });
});

describe('US26: giờ nhắc linh hoạt', () => {
  test('DEFAULT_REMINDER_TIME = 21:00; REMINDER_TIME_OPTIONS có 23 mốc 18:00..23:30 bước 15 phút', () => {
    expect(DEFAULT_REMINDER_TIME).toBe('21:00');
    expect(REMINDER_TIME_OPTIONS).toHaveLength(23);
    expect(REMINDER_TIME_OPTIONS[0]).toBe('18:00');
    expect(REMINDER_TIME_OPTIONS.slice(0, 5)).toEqual(['18:00', '18:15', '18:30', '18:45', '19:00']);
    expect(REMINDER_TIME_OPTIONS[REMINDER_TIME_OPTIONS.length - 1]).toBe('23:30');
    expect(REMINDER_TIME_OPTIONS).toContain('21:00');
    expect(REMINDER_TIME_OPTIONS.every(isValidReminderTime)).toBe(true);
  });

  test('isValidReminderTime: chỉ HH:mm trong 00:00..23:59', () => {
    for (const ok of ['00:00', '09:05', '21:00', '23:59']) expect(isValidReminderTime(ok)).toBe(true);
    for (const bad of ['24:00', '21:60', '9:00', '21:0', '', ' 21:00', '21:00 ', '21-00', '21:00:00']) {
      expect(isValidReminderTime(bad)).toBe(false);
    }
  });

  test('parseReminderTime: hợp lệ → giờ/phút; thiếu hoặc sai → 21:00', () => {
    expect(parseReminderTime('20:30')).toEqual({ hour: 20, minute: 30, minutes: 1230, normalized: '20:30' });
    expect(parseReminderTime('00:00')).toEqual({ hour: 0, minute: 0, minutes: 0, normalized: '00:00' });
    expect(parseReminderTime('23:59')).toEqual({ hour: 23, minute: 59, minutes: 1439, normalized: '23:59' });
    const fallback = { hour: 21, minute: 0, minutes: 21 * 60, normalized: '21:00' };
    expect(parseReminderTime()).toEqual(fallback);
    expect(parseReminderTime('')).toEqual(fallback);
    expect(parseReminderTime('25:99')).toEqual(fallback);
  });

  test('không truyền reminderTime → giữ nguyên hành vi 21:00 cũ', () => {
    const base = { enabled: true, today: '2026-11-26', hasEntryToday: false, nowMinutes: at(20) };
    expect(computeReminderSlots(base)).toEqual(computeReminderSlots({ ...base, reminderTime: '21:00' }));
    expect(computeReminderSlots({ ...base, reminderTime: 'sai' })[0]).toBe('2026-11-26T21:00');
  });

  test('giờ nhắc 22:15 → 7 mốc T22:15 liên tiếp, bắt đầu hôm nay khi chưa tới giờ', () => {
    const slots = computeReminderSlots({
      enabled: true, today: '2026-11-30', hasEntryToday: false, nowMinutes: at(21, 30), reminderTime: '22:15',
    });
    expect(slots).toEqual([
      '2026-11-30T22:15', '2026-12-01T22:15', '2026-12-02T22:15', '2026-12-03T22:15',
      '2026-12-04T22:15', '2026-12-05T22:15', '2026-12-06T22:15',
    ]);
  });

  test('Review Focus #1: đổi 21:00 → 20:30 lúc 20:45 → không bắn hôm nay, mốc đầu là ngày mai 20:30', () => {
    const slots = computeReminderSlots({
      enabled: true, today: '2026-12-05', hasEntryToday: false, nowMinutes: 1245, reminderTime: '20:30',
    });
    expect(slots[0]).toBe('2026-12-06T20:30');
    expect(slots).toHaveLength(7);
    expect(slots.some((s) => s.startsWith('2026-12-05'))).toBe(false);
  });

  test('biên theo giờ tuỳ chọn: 20:29 vẫn hẹn hôm nay, đúng 20:30 thì bỏ; đã ghi hôm nay thì bỏ', () => {
    const base = { enabled: true, today: '2026-12-05', hasEntryToday: false, reminderTime: '20:30' } as const;
    expect(computeReminderSlots({ ...base, nowMinutes: at(20, 29) })[0]).toBe('2026-12-05T20:30');
    expect(computeReminderSlots({ ...base, nowMinutes: at(20, 30) })[0]).toBe('2026-12-06T20:30');
    expect(computeReminderSlots({ ...base, nowMinutes: at(8), hasEntryToday: true })[0]).toBe('2026-12-06T20:30');
    expect(computeReminderSlots({ ...base, enabled: false, nowMinutes: at(8) })).toEqual([]);
  });
});
