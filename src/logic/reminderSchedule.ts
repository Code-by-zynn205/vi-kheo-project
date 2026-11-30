import { addDays } from '@/utils/date';

/** Giờ nhắc: 21:00 tính bằng phút từ 00:00. */
export const REMINDER_MINUTES = 21 * 60;

const SLOT_COUNT = 7;
const SLOT_TIME = 'T21:00';

export interface ReminderScheduleInput {
  enabled: boolean;
  /** Ngày hôm nay theo giờ địa phương, `YYYY-MM-DD`. */
  today: string;
  /** Số phút đã qua kể từ 00:00 giờ địa phương. */
  nowMinutes: number;
  /** Hôm nay đã có ít nhất một khoản chưa xoá. */
  hasEntryToday: boolean;
}

/**
 * ADR-04: lịch cuộn 7 ngày. Trả 7 mốc `YYYY-MM-DDT21:00` liên tiếp; bỏ hôm nay nếu đã ghi hoặc
 * đã qua 21:00 (không hẹn giờ đã qua). Tắt nhắc → không có mốc nào.
 */
export function computeReminderSlots(input: ReminderScheduleInput): string[] {
  if (!input.enabled) return [];

  const startsToday = !input.hasEntryToday && input.nowMinutes < REMINDER_MINUTES;
  const first = startsToday ? input.today : addDays(input.today, 1);
  return Array.from({ length: SLOT_COUNT }, (_, offset) => `${addDays(first, offset)}${SLOT_TIME}`);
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
