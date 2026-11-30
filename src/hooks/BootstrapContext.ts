import { createContext, useContext } from 'react';
import type { StartRoute } from '@/logic/startRoute';

export interface BootstrapState {
  /** `ready`: DB đã mở và migrate xong · `error`: khởi tạo lỗi (AC17) · `loading`: đang khởi tạo (Splash). */
  status: 'loading' | 'ready' | 'error';
  /** Chạy lại bootstrap sau khi lỗi. */
  retry: () => void;
  /** Màn hình khởi động theo `startRoute(settings)`; mặc định `'/(tabs)'` khi đang tải hoặc lỗi (BR-120). */
  initialRoute?: StartRoute;
}

export const BootstrapContext = createContext<BootstrapState>({ status: 'ready', retry: () => {}, initialRoute: '/(tabs)' });

export function useBootstrap(): BootstrapState {
  return useContext(BootstrapContext);
}
