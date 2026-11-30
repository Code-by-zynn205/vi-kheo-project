import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { loadTodayData } from '@/logic/loadTodayData';
import { getBudget } from '@/storage/budgets';
import { listTransactions } from '@/storage/transactions';
import type { MonthlyBudget, Transaction } from '@/types';
import { monthOf } from '@/utils/date';

export type TodayTransactionsState =
  | { status: 'loading'; items: Transaction[]; totalExpense: number }
  | { status: 'ok'; items: Transaction[]; totalExpense: number; budget: MonthlyBudget | null }
  | { status: 'error' };

// Kết quả đọc luôn kèm ngày của dữ liệu để không bao giờ ghép với `today` khác.
type Loaded =
  | { status: 'ok'; items: Transaction[]; totalExpense: number; budget: MonthlyBudget | null; date: string }
  | { status: 'error'; date: string };

// Đọc giao dịch hôm nay và ngân sách tháng của `today` cùng lượt; lỗi ở một trong hai là lỗi đọc dữ liệu.
async function loadHomeData(today: string): Promise<Omit<Extract<Loaded, { status: 'ok' }>, 'date'> | { status: 'error' }> {
  const [data, budget] = await Promise.all([
    loadTodayData(listTransactions, today),
    getBudget(monthOf(today)).then(
      (value) => ({ ok: true as const, value }),
      () => ({ ok: false as const }),
    ),
  ]);
  if (data.status === 'error' || !budget.ok) return { status: 'error' };
  return { status: 'ok', items: data.items, totalExpense: data.totalExpense, budget: budget.value };
}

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
    void loadHomeData(today).then((result) => {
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
        ? { status: 'ok', items: loaded.items, totalExpense: loaded.totalExpense, budget: loaded.budget }
        : { status: 'error' };

  return { ...state, reload: load };
}
