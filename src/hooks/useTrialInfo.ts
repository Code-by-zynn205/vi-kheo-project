import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { computeTrialStats, type TrialStats } from '@/logic/trialStats';
import { ensureAppMeta } from '@/storage/appMeta';
import { listEntryDates } from '@/storage/transactions';

export type TrialInfoState =
  | { status: 'loading' }
  | { status: 'ok'; firstOpenDate: string; stats: TrialStats }
  | { status: 'error' };

// Kết quả đọc luôn kèm ngày của dữ liệu để không bao giờ ghép với `today` khác.
type Loaded = { date: string; result: Exclude<TrialInfoState, { status: 'loading' }> };

/**
 * Thống kê dùng thử của `today`. Chỉ đọc `firstOpenDate` và danh sách NGÀY có ghi chép
 * (`listEntryDates`) – không đọc giao dịch hay số tiền (BR-126).
 *
 * Đọc lại khi màn hình lấy focus và khi `today` đổi; `reload()` cho nút "Thử lại".
 * Khi `today` đổi mà dữ liệu ngày mới chưa về, hook trả `loading` – không trả thống kê của ngày cũ.
 */
export function useTrialInfo(today: string): TrialInfoState & { reload: () => void } {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // Chỉ nhận kết quả của lần đọc mới nhất (today đổi, mất focus/unmount hoặc bấm Thử lại giữa chừng).
  const requestId = useRef(0);

  const load = useCallback(() => {
    const id = ++requestId.current;
    const read = async (): Promise<Loaded['result']> => {
      try {
        const meta = await ensureAppMeta(today);
        const entryDates = await listEntryDates(meta.firstOpenDate, today);
        const stats = computeTrialStats({ firstOpenDate: meta.firstOpenDate, today, entryDates });
        return { status: 'ok', firstOpenDate: meta.firstOpenDate, stats };
      } catch {
        return { status: 'error' };
      }
    };
    void read().then((result) => {
      if (id !== requestId.current) return;
      setLoaded({ date: today, result });
    });
  }, [today]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        // Mất focus, unmount hoặc `today` đổi: bỏ kết quả của lần đọc đang chờ.
        requestId.current += 1;
      };
    }, [load]),
  );

  const state: TrialInfoState = loaded === null || loaded.date !== today ? { status: 'loading' } : loaded.result;

  return { ...state, reload: load };
}
