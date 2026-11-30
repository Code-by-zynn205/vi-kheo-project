import { useCallback, useEffect, useState } from 'react';
import { startRoute, type StartRoute } from '@/logic/startRoute';
import { ensureAppMeta } from '@/storage/appMeta';
import { initStorage } from '@/storage/db';
import { openAppDb } from '@/storage/openAppDb';
import { getSettings } from '@/storage/settings';
import { toLocalDate } from '@/utils/date';
import type { BootstrapState } from './BootstrapContext';

/**
 * Khởi động app: `openAppDb()` → `initStorage(db)` → `ensureAppMeta(today)` → `getSettings()` → `startRoute`.
 * Lỗi thì không treo ở Splash; khi đang tải hoặc lỗi, `initialRoute` mặc định `'/(tabs)'`.
 */
export function useAppBootstrap(): BootstrapState {
  const [status, setStatus] = useState<BootstrapState['status']>('loading');
  const [initialRoute, setInitialRoute] = useState<StartRoute>('/(tabs)');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const db = await openAppDb();
        await initStorage(db);
        await ensureAppMeta(toLocalDate(new Date()));
        const settings = await getSettings();
        if (!cancelled) {
          setInitialRoute(startRoute(settings));
          setStatus('ready');
        }
      } catch {
        if (!cancelled) {
          setInitialRoute('/(tabs)');
          setStatus('error');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setStatus('loading');
    setInitialRoute('/(tabs)');
    setAttempt((n) => n + 1);
  }, []);

  return { status, retry, initialRoute };
}
