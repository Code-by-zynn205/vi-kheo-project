import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useBootstrap } from '@/hooks/BootstrapContext';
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
 * Chỉ đọc khi bootstrap `ready`; bootstrap `error` thì trả `error` và `reload()` chạy lại bootstrap
 * (mở lại DB). Đọc lại khi màn hình lấy focus, khi `today` đổi hoặc khi bootstrap sang `ready`.
 * Mỗi lần bắt đầu đọc mới (và khi mất focus) bỏ ngay kết quả đã giữ → trả `loading`, không bao giờ
 * lộ lại thống kê cũ (kể cả ngày A → B → A); `requestId` bỏ mọi phản hồi đến muộn.
 */
export function useTrialInfo(today: string): TrialInfoState & { reload: () => void } {
  const bootstrap = useBootstrap();
  const ready = bootstrap.status === 'ready';
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // Chỉ nhận kết quả của lần đọc mới nhất (today đổi, mất focus/unmount hoặc bấm Thử lại giữa chừng).
  const requestId = useRef(0);

  const load = useCallback(() => {
    const id = ++requestId.current;
    setLoaded(null);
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
      if (!ready) return undefined;
      load();
      return () => {
        // Mất focus, unmount hoặc `today` đổi: bỏ kết quả của lần đọc đang chờ và kết quả đã giữ.
        requestId.current += 1;
        setLoaded(null);
      };
    }, [load, ready]),
  );

  if (bootstrap.status === 'error') return { status: 'error', reload: bootstrap.retry };

  const state: TrialInfoState =
    !ready || loaded === null || loaded.date !== today ? { status: 'loading' } : loaded.result;

  return { ...state, reload: load };
}
