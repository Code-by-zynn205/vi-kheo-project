import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { nextMidnight, toLocalDate } from '@/utils/date';

// Hẹn sớm hơn mốc 00:00 một chút có thể rơi vào ngày cũ; cộng thêm đệm nhỏ để chắc chắn đã sang ngày mới.
const MIDNIGHT_BUFFER_MS = 50;

/**
 * Ngày hôm nay (`YYYY-MM-DD`, giờ máy). Tự cập nhật khi qua 00:00 (hẹn giờ tới `nextMidnight`)
 * và khi app quay lại `active` (hẹn giờ có thể bị tạm dừng lúc app ở nền) – EC-02, AC15.
 */
export function useToday(): string {
  const [today, setToday] = useState(() => toLocalDate(new Date()));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    const sync = () => setToday(toLocalDate(new Date()));

    const schedule = () => {
      if (timer !== undefined) clearTimeout(timer);
      const now = new Date();
      const delay = nextMidnight(now).getTime() - now.getTime() + MIDNIGHT_BUFFER_MS;
      timer = setTimeout(() => {
        sync();
        schedule();
      }, delay);
    };

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        sync();
        schedule();
      }
    });

    sync();
    schedule();

    return () => {
      subscription.remove();
      if (timer !== undefined) clearTimeout(timer);
    };
  }, []);

  return today;
}
