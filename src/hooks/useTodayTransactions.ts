import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { loadTodayData } from '@/logic/loadTodayData';
import { listTransactions } from '@/storage/transactions';
import type { Transaction } from '@/types';

export type TodayTransactionsState =
  | { status: 'loading' }
  | { status: 'ok'; items: Transaction[]; totalExpense: number }
  | { status: 'error' };

/**
 * Giao dịch của `today`. Đọc lại mỗi khi màn hình lấy focus (vd. quay về từ `/add`)
 * và khi `today` đổi; `reload()` đọc lại thủ công (nút "Thử lại").
 */
export function useTodayTransactions(today: string): TodayTransactionsState & { reload: () => void } {
  const [state, setState] = useState<TodayTransactionsState>({ status: 'loading' });
  // Chỉ nhận kết quả của lần đọc mới nhất (today đổi hoặc bấm Thử lại giữa chừng).
  const requestId = useRef(0);

  const load = useCallback(() => {
    const id = ++requestId.current;
    void loadTodayData(listTransactions, today).then((result) => {
      if (id !== requestId.current) return;
      setState(result);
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

  return { ...state, reload: load };
}
