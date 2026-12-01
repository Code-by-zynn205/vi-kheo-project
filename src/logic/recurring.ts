import type { RecurringRule } from '@/types';
import { addDays, daysInMonth } from '@/utils/date';
import { CATEGORIES } from './categories';
import { formatMoney } from '@/utils/formatMoney';

/** US09a: hàm thuần cho khoản định kỳ. Không đọc DB, không đọc giờ máy, không gọi expo. */

/** BR-51, EC-15: mỗi lần chạy bù chỉ giữ tối đa 31 kỳ gần nhất cho một quy tắc. */
export const MAX_CATCHUP_OCCURRENCES = 31;

/** BR-122: nhắc kỳ sắp tới hạn lúc 20:00 (tách khỏi nhắc ghi chép 21:00 của US05). */
export const RECURRING_REMINDER_TIME = '20:00';

/** BR-127: mỗi ngày tối đa 3 thông báo cục bộ (US05 + định kỳ). */
const MAX_NOTIFICATIONS_PER_DAY = 3;
const REMINDER_MINUTES = 20 * 60;
const DEFAULT_HORIZON_DAYS = 7;
// Chặn vòng lặp vô hạn khi dữ liệu lệch quá xa (vd. quy tắc DAILY chưa chạy nhiều năm).
const MAX_STEPS = 100_000;

type ScheduleFields = Pick<RecurringRule, 'frequency' | 'interval' | 'dayOfMonth' | 'startDate'>;

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** BR-50, EC-14: ngày `dayOfMonth` của tháng, kẹp vào ngày cuối tháng thực tế (28/29/30/31). */
export function computeMonthClampedDate(year: number, month1To12: number, dayOfMonth: number): string {
  const y = String(year).padStart(4, '0');
  const month = `${y}-${pad2(month1To12)}`;
  const day = Math.min(dayOfMonth, daysInMonth(month));
  return `${month}-${pad2(day)}`;
}

function parts(date: string): { year: number; month: number; day: number } {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)), day: Number(date.slice(8, 10)) };
}

/** Kỳ kế tiếp sau `currentDate` theo chu kỳ của quy tắc. Ngày tháng/năm luôn kẹp cuối tháng (EC-14). */
export function stepRecurringDate(currentDate: string, rule: ScheduleFields): string {
  const interval = Math.max(1, rule.interval);
  switch (rule.frequency) {
    case 'DAILY':
      return addDays(currentDate, interval);
    case 'WEEKLY':
      return addDays(currentDate, 7 * interval);
    case 'BIWEEKLY':
      return addDays(currentDate, 14 * interval);
    case 'MONTHLY': {
      const { year, month } = parts(currentDate);
      const zeroBased = month - 1 + interval;
      const day = rule.dayOfMonth ?? parts(rule.startDate).day;
      return computeMonthClampedDate(year + Math.floor(zeroBased / 12), (zeroBased % 12) + 1, day);
    }
    case 'YEARLY': {
      const { year } = parts(currentDate);
      const day = rule.dayOfMonth ?? parts(rule.startDate).day;
      return computeMonthClampedDate(year + interval, parts(rule.startDate).month, day);
    }
  }
}

/**
 * Kỳ đầu tiên của quy tắc (>= startDate). DAILY/WEEKLY/BIWEEKLY: chính `startDate`.
 * MONTHLY/YEARLY có `dayOfMonth`: ngày đó của tháng bắt đầu (kẹp cuối tháng), nếu đã trước `startDate` thì sang kỳ sau.
 */
export function computeFirstDueDate(rule: ScheduleFields): string {
  const { frequency, dayOfMonth, startDate } = rule;
  if ((frequency !== 'MONTHLY' && frequency !== 'YEARLY') || dayOfMonth === null) return startDate;

  const { year, month } = parts(startDate);
  const candidate = computeMonthClampedDate(year, month, dayOfMonth);
  if (candidate >= startDate) return candidate;
  return stepRecurringDate(candidate, { ...rule, interval: 1 });
}

export interface GenerateDueDatesResult {
  dueDates: string[];
  nextDueDate: string | null;
  ended: boolean;
  /** Số kỳ đã tới hạn thực sự (trước khi cắt còn 31); cộng vào `generatedCount`. */
  totalAdvanced: number;
}

/**
 * Liệt kê các kỳ tới hạn từ `nextDueDate` đến `today` (BR-51, EC-15). Chỉ giữ 31 kỳ gần nhất;
 * `nextDueDate` luôn tiến tới kỳ đầu tiên sau `today` (hoặc `null` + `ended` khi chạm `endDate` / `maxOccurrences`).
 */
export function generateDueDates(rule: RecurringRule, today: string): GenerateDueDatesResult {
  if (rule.status !== 'ACTIVE' || rule.nextDueDate === null || rule.nextDueDate > today) {
    return { dueDates: [], nextDueDate: rule.nextDueDate, ended: false, totalAdvanced: 0 };
  }

  const all: string[] = [];
  let cursor: string | null = rule.nextDueDate;
  let count = rule.generatedCount;
  let ended = false;

  for (let step = 0; step < MAX_STEPS && cursor !== null && cursor <= today; step += 1) {
    if (rule.endDate !== null && cursor > rule.endDate) {
      ended = true;
      cursor = null;
      break;
    }
    if (rule.maxOccurrences !== null && count >= rule.maxOccurrences) {
      ended = true;
      cursor = null;
      break;
    }
    all.push(cursor);
    count += 1;
    cursor = stepRecurringDate(cursor, rule);
  }

  if (cursor !== null) {
    if (rule.endDate !== null && cursor > rule.endDate) {
      ended = true;
      cursor = null;
    } else if (rule.maxOccurrences !== null && count >= rule.maxOccurrences) {
      ended = true;
      cursor = null;
    }
  }

  return {
    dueDates: all.length > MAX_CATCHUP_OCCURRENCES ? all.slice(-MAX_CATCHUP_OCCURRENCES) : all,
    nextDueDate: cursor,
    ended,
    totalAdvanced: all.length,
  };
}

/**
 * Các kỳ của quy tắc `ACTIVE` rơi vào `month` (`YYYY-MM`), tính từ `nextDueDate` (các kỳ đã sinh thì đã có occurrence).
 * Tôn trọng `endDate`, `maxOccurrences` (còn lại = max − generatedCount) và `dayOfMonth` kẹp cuối tháng.
 */
export function listRuleDatesInMonth(rule: RecurringRule, month: string): string[] {
  if (rule.status !== 'ACTIVE' || rule.nextDueDate === null) return [];

  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${pad2(daysInMonth(month))}`;
  const dates: string[] = [];
  let cursor = rule.nextDueDate;
  let count = rule.generatedCount;

  for (let step = 0; step < MAX_STEPS && cursor <= monthEnd; step += 1) {
    if (rule.endDate !== null && cursor > rule.endDate) break;
    if (rule.maxOccurrences !== null && count >= rule.maxOccurrences) break;
    if (cursor >= monthStart) dates.push(cursor);
    count += 1;
    cursor = stepRecurringDate(cursor, rule);
  }
  return dates;
}

export interface RecurringReminderSlot {
  slot: string; // YYYY-MM-DDT20:00
  ruleId: string;
  dueDate: string;
  title: string;
  body: string;
}

export interface BuildRecurringReminderInput {
  rules: readonly RecurringRule[];
  today: string;
  nowMinutes: number;
  horizonDays?: number;
  /** Số thông báo khác đã hẹn theo ngày (vd. `1` nếu có nhắc 21:00 của US05). */
  reservedSlotsPerDate?: Readonly<Record<string, number>>;
}

const shortDate = (date: string): string => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

function ruleLabel(rule: RecurringRule): string {
  if (rule.note) return rule.note;
  if (rule.type === 'INCOME') return 'Khoản thu';
  return CATEGORIES.find((category) => category.id === rule.categoryId)?.name ?? 'Khoản chi';
}

/**
 * BR-122, BR-127: nhắc lúc 20:00 vào ngày `dueDate − remindDaysBefore` cho quy tắc `ACTIVE` có `remindDaysBefore > 0`,
 * trong `horizonDays` ngày kể từ `today`. Mỗi ngày tối đa 1 thông báo định kỳ (chọn kỳ gần hạn nhất, gộp số còn lại
 * vào nội dung) và tổng thông báo trong ngày (gồm `reservedSlotsPerDate`) không quá 3.
 */
export function buildRecurringReminderSlots(input: BuildRecurringReminderInput): RecurringReminderSlot[] {
  const { rules, today, nowMinutes, reservedSlotsPerDate = {} } = input;
  const horizon = Math.max(1, input.horizonDays ?? DEFAULT_HORIZON_DAYS);
  const lastDay = addDays(today, horizon - 1);

  const byDate = new Map<string, { rule: RecurringRule; dueDate: string }[]>();
  for (const rule of rules) {
    if (rule.status !== 'ACTIVE' || rule.remindDaysBefore <= 0 || rule.nextDueDate === null) continue;

    let due: string = rule.nextDueDate;
    let count = rule.generatedCount;
    for (let step = 0; step < MAX_STEPS; step += 1) {
      if (rule.endDate !== null && due > rule.endDate) break;
      if (rule.maxOccurrences !== null && count >= rule.maxOccurrences) break;
      const remindDate = addDays(due, -rule.remindDaysBefore);
      if (remindDate > lastDay) break;
      const upcoming = remindDate > today || (remindDate === today && nowMinutes < REMINDER_MINUTES);
      if (upcoming) {
        const list = byDate.get(remindDate) ?? [];
        list.push({ rule, dueDate: due });
        byDate.set(remindDate, list);
      }
      count += 1;
      due = stepRecurringDate(due, rule);
    }
  }

  const slots: RecurringReminderSlot[] = [];
  for (const date of [...byDate.keys()].sort()) {
    if ((reservedSlotsPerDate[date] ?? 0) + 1 > MAX_NOTIFICATIONS_PER_DAY) continue;

    const items = byDate.get(date) ?? [];
    items.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.rule.id.localeCompare(b.rule.id));
    const [first] = items;
    const others = items.length - 1;
    const label = ruleLabel(first.rule);
    const base = `${label} ${formatMoney(first.rule.amount)} tới hạn ngày ${shortDate(first.dueDate)}.`;
    slots.push({
      slot: `${date}T${RECURRING_REMINDER_TIME}`,
      ruleId: first.rule.id,
      dueDate: first.dueDate,
      title: others > 0 ? 'Có khoản định kỳ sắp tới hạn' : 'Khoản định kỳ sắp tới hạn',
      body: others > 0 ? `${base} Còn ${others} khoản khác sắp tới hạn.` : base,
    });
  }
  return slots;
}
