import { addDays } from '@/utils/date';

/** Giờ nhắc mặc định: 21:00 tính bằng phút từ 00:00. */
export const REMINDER_MINUTES = 21 * 60;

/** US26: giờ nhắc mặc định `HH:mm`. */
export const DEFAULT_REMINDER_TIME = '21:00';

const REMINDER_TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** US26: 23 mốc chọn giờ nhắc từ 18:00 đến 23:30, bước 15 phút. */
export const REMINDER_TIME_OPTIONS: readonly string[] = Array.from({ length: 23 }, (_, i) => {
  const minutes = 18 * 60 + i * 15;
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
});

/** US26: `HH:mm` hợp lệ trong khoảng 00:00..23:59. */
export function isValidReminderTime(value: string): boolean {
  return typeof value === 'string' && REMINDER_TIME_PATTERN.test(value);
}

export interface ParsedReminderTime {
  hour: number;
  minute: number;
  /** Số phút kể từ 00:00. */
  minutes: number;
  /** Dạng `HH:mm` chuẩn. */
  normalized: string;
}

/** US26: đọc giờ nhắc `HH:mm`; thiếu hoặc sai định dạng thì rơi về 21:00. */
export function parseReminderTime(value?: string): ParsedReminderTime {
  const match = typeof value === 'string' ? REMINDER_TIME_PATTERN.exec(value) : null;
  if (!match) {
    return { hour: 21, minute: 0, minutes: REMINDER_MINUTES, normalized: DEFAULT_REMINDER_TIME };
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return { hour, minute, minutes: hour * 60 + minute, normalized: `${pad2(hour)}:${pad2(minute)}` };
}

const SLOT_COUNT = 7;

export interface ReminderScheduleInput {
  enabled: boolean;
  /** Ngày hôm nay theo giờ địa phương, `YYYY-MM-DD`. */
  today: string;
  /** Số phút đã qua kể từ 00:00 giờ địa phương. */
  nowMinutes: number;
  /** Hôm nay đã có ít nhất một khoản chưa xoá. */
  hasEntryToday: boolean;
  /** US26: giờ nhắc `HH:mm` (thiếu / sai định dạng → '21:00'). */
  reminderTime?: string;
}

/**
 * ADR-04: lịch cuộn 7 ngày. Trả 7 mốc `YYYY-MM-DDTHH:mm` liên tiếp theo giờ nhắc; bỏ hôm nay nếu đã ghi
 * hoặc đã tới/qua giờ nhắc (không hẹn giờ đã qua). Tắt nhắc → không có mốc nào.
 */
export function computeReminderSlots(input: ReminderScheduleInput): string[] {
  if (!input.enabled) return [];

  const target = parseReminderTime(input.reminderTime);
  const startsToday = !input.hasEntryToday && input.nowMinutes < target.minutes;
  const first = startsToday ? input.today : addDays(input.today, 1);
  return Array.from({ length: SLOT_COUNT }, (_, offset) => `${addDays(first, offset)}T${target.normalized}`);
}

export interface ReminderInviteInput {
  /** Tổng số khoản đã tạo, kể cả đã xoá. */
  totalCreated: number;
  reminderEnabled: boolean;
  inviteShownAt: string | null;
}

/** Mời bật nhắc đúng một lần, sau khoản thứ 3 (AC5, AC6). */
export function shouldInviteReminder(input: ReminderInviteInput): boolean {
  return input.totalCreated >= 3 && !input.reminderEnabled && input.inviteShownAt === null;
}
