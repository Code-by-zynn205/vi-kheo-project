import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { loadTodayData, type TodayDataResult } from '@/logic/loadTodayData';
import { listTransactions } from '@/storage/transactions';
import type { Transaction } from '@/types';

export type TodayTransactionsState =
  | { status: 'loading'; items: Transaction[]; totalExpense: number }
  | { status: 'ok'; items: Transaction[]; totalExpense: number }
  | { status: 'error' };

// Kết quả đọc luôn kèm ngày của dữ liệu để không bao giờ ghép với `today` khác.
type Loaded = TodayDataResult & { date: string };

const EMPTY: Transaction[] = [];

/**
 * Giao dịch của `today`. Đọc lại mỗi khi màn hình lấy focus (vd. quay về từ `/add`)
 * và khi `today` đổi; `reload()` đọc lại thủ công (nút "Thử lại").
 *
 * Khi `today` đổi mà dữ liệu của ngày mới chưa về, hook trả `loading` rỗng –
 * không bao giờ trả danh sách/tổng của ngày cũ cho ngày mới (AC15, EC-02).
 */
export function useTodayTransactions(today: string): TodayTransactionsState & { reload: () => void } {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // Chỉ nhận kết quả của lần đọc mới nhất (today đổi, mất focus hoặc bấm Thử lại giữa chừng).
  const requestId = useRef(0);

  const load = useCallback(() => {
    const id = ++requestId.current;
    void loadTodayData(listTransactions, today).then((result) => {
      if (id !== requestId.current) return;
      setLoaded({ ...result, date: today });
    });
  }, [today]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        // Mất focus hoặc `today` đổi: bỏ kết quả của lần đọc đang chờ.
        requestId.current += 1;
      };
    }, [load]),
  );

  const state: TodayTransactionsState =
    loaded === null || loaded.date !== today
      ? { status: 'loading', items: EMPTY, totalExpense: 0 }
      : loaded.status === 'ok'
        ? { status: 'ok', items: loaded.items, totalExpense: loaded.totalExpense }
        : { status: 'error' };

  return { ...state, reload: load };
}
