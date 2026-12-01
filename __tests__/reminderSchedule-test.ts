import {
  REMINDER_MINUTES,
  computeReminderSlots,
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
