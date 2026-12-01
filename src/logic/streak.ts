import { addDays } from '@/utils/date';

export interface LoggingStreak {
  currentStreak: number; // số ngày ghi chép liên tiếp tính tới hôm nay (hoặc hôm qua nếu hôm nay chưa ghi)
  bestStreak: number; // chuỗi dài nhất trong toàn bộ lịch sử hợp lệ
  loggedToday: boolean;
}

/**
 * Chuỗi ngày ghi chép liên tiếp (US16, BR-125). Hàm thuần, không đọc giờ hệ thống.
 * Bỏ ngày > today, khử trùng; hôm nay chưa ghi nhưng hôm qua có ghi thì chuỗi vẫn giữ.
 */
export function computeLoggingStreak(entryDates: readonly string[], today: string): LoggingStreak {
  const days = new Set(entryDates.filter((date) => date <= today));
  const loggedToday = days.has(today);

  let currentStreak = 0;
  let cursor = loggedToday ? today : addDays(today, -1);
  while (days.has(cursor)) {
    currentStreak += 1;
    cursor = addDays(cursor, -1);
  }

  let bestStreak = 0;
  let run = 0;
  let previous: string | null = null;
  for (const date of [...days].sort()) {
    run = previous !== null && addDays(previous, 1) === date ? run + 1 : 1;
    bestStreak = Math.max(bestStreak, run);
    previous = date;
  }

  return { currentStreak, bestStreak, loggedToday };
}
