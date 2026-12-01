import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { summarizeDay, type DaySummary } from '@/logic/historyDay';
import { listTransactions } from '@/storage/transactions';
import type { Transaction } from '@/types';

export type HistoryDayState =
  | { status: 'loading' }
  | { status: 'ok'; items: Transaction[]; summary: DaySummary }
  | { status: 'error' };

// Kết quả đọc luôn kèm ngày của dữ liệu để không bao giờ hiện dữ liệu của ngày khác.
type Loaded =
  | { status: 'ok'; loadedDate: string; items: Transaction[]; summary: DaySummary }
  | { status: 'error'; loadedDate: string };

/**
 * Giao dịch và tổng của một ngày trong lịch sử (US08). Đọc lại khi `date` đổi, khi màn lấy lại focus
 * (vd. quay về từ /edit/[id]) và khi gọi `reload()` (nút "Thử lại").
 *
 * Chống A → B → A (Review Focus #1): mỗi lần đọc có `requestId` tăng dần, chỉ kết quả của lần mới nhất được nhận;
 * khi `date` đổi hook trả `loading` ngay (không bao giờ trả dữ liệu của ngày cũ cho ngày mới).
 */
export function useHistoryDay(date: string | null): HistoryDayState & { reload: () => void } {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const requestId = useRef(0);

  const load = useCallback(() => {
    const id = ++requestId.current;
    // Bỏ ngay dữ liệu đang giữ (kể cả của đúng `date`) để A → B → A không lộ lại số liệu cũ của A.
    setLoaded(null);
    if (date === null) return;
    listTransactions(date, date).then(
      (rows) => {
        if (id !== requestId.current) return;
        // Mới nhất trên cùng; sort ổn định giữ thứ tự SQLite khi trùng thời điểm.
        const items = rows.filter((t) => t.deletedAt === null).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setLoaded({ status: 'ok', loadedDate: date, items, summary: summarizeDay(items) });
      },
      () => {
        if (id !== requestId.current) return;
        setLoaded({ status: 'error', loadedDate: date });
      },
    );
  }, [date]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        // Mất focus hoặc `date` đổi: bỏ kết quả của lần đọc đang chờ và dữ liệu đang giữ.
        requestId.current += 1;
        setLoaded(null);
      };
    }, [load]),
  );

  const state: HistoryDayState =
    date === null || loaded === null || loaded.loadedDate !== date
      ? { status: 'loading' }
      : loaded.status === 'ok'
        ? { status: 'ok', items: loaded.items, summary: loaded.summary }
        : { status: 'error' };

  return { ...state, reload: load };
}
