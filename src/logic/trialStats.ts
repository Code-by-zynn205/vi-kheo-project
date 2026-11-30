import { addDays } from '@/utils/date';

export type WeekdayShort = 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7' | 'CN';
export type Day7Status = 'YES' | 'NO' | 'NOT_YET';

export interface TrialDayDot {
  date: string; // 'YYYY-MM-DD'
  hasEntry: boolean;
  weekdayShort: WeekdayShort;
}

export interface TrialStatsInput {
  firstOpenDate: string; // 'YYYY-MM-DD'
  today: string; // 'YYYY-MM-DD'
  entryDates: readonly string[]; // danh sách 'YYYY-MM-DD' có >= 1 giao dịch chưa xoá
}

export interface TrialStats {
  daysUsed: number; // >= 1, tính cả 2 đầu [firstOpenDate..today]
  daysWithEntry: number; // số ngày duy nhất trong [firstOpenDate..today] có trong entryDates
  day7Date: string; // addDays(firstOpenDate, 6)
  day7Status: Day7Status; // today < day7Date -> 'NOT_YET'; else entrySet.has(day7Date) ? 'YES' : 'NO'
  last7: TrialDayDot[]; // đúng 7 ngày liên tiếp kết thúc ở today
}

// getUTCDay(): 0 = Chủ nhật … 6 = Thứ bảy.
const WEEKDAYS: readonly WeekdayShort[] = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const MS_PER_DAY = 86_400_000;

export function weekdayShort(date: string): WeekdayShort {
  return WEEKDAYS[new Date(`${date}T00:00:00.000Z`).getUTCDay()] as WeekdayShort;
}

function diffDays(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00.000Z`);
  const b = Date.parse(`${to}T00:00:00.000Z`);
  return Math.round((b - a) / MS_PER_DAY);
}

// Chuỗi 'YYYY-MM-DD' so sánh từ điển cũng là so sánh theo lịch.
export function computeTrialStats({ firstOpenDate, today, entryDates }: TrialStatsInput): TrialStats {
  const clockBehindStart = today < firstOpenDate;

  // Chỉ giữ ngày duy nhất trong [firstOpenDate, today]; giờ máy lùi thì không có ngày hợp lệ.
  const entrySet = new Set<string>();
  if (!clockBehindStart) {
    for (const date of entryDates) {
      if (date >= firstOpenDate && date <= today) entrySet.add(date);
    }
  }

  const day7Date = addDays(firstOpenDate, 6);
  const day7Status: Day7Status =
    clockBehindStart || today < day7Date ? 'NOT_YET' : entrySet.has(day7Date) ? 'YES' : 'NO';

  const last7: TrialDayDot[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const date = addDays(today, offset);
    last7.push({ date, hasEntry: entrySet.has(date), weekdayShort: weekdayShort(date) });
  }

  return {
    daysUsed: clockBehindStart ? 1 : diffDays(firstOpenDate, today) + 1,
    daysWithEntry: entrySet.size,
    day7Date,
    day7Status,
    last7,
  };
}
