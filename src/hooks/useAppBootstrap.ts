import { useCallback, useEffect, useState } from 'react';
import { ensureAppMeta } from '@/storage/appMeta';
import { initStorage } from '@/storage/db';
import { openAppDb } from '@/storage/openAppDb';
import { toLocalDate } from '@/utils/date';
import type { BootstrapState } from './BootstrapContext';

/** Khởi động app: `openAppDb()` → `initStorage(db)` → `ensureAppMeta(today)`. Lỗi thì không treo ở Splash. */
export function useAppBootstrap(): BootstrapState {
  const [status, setStatus] = useState<BootstrapState['status']>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const db = await openAppDb();
        await initStorage(db);
        await ensureAppMeta(toLocalDate(new Date()));
        if (!cancelled) setStatus('ready');
      } catch {
        if (!cancelled) setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setStatus('loading');
    setAttempt((n) => n + 1);
  }, []);

  return { status, retry };
}
