import { createContext, useContext } from 'react';

export interface BootstrapState {
  /** `ready`: DB đã mở và migrate xong · `error`: khởi tạo lỗi (AC17) · `loading`: đang khởi tạo (Splash). */
  status: 'loading' | 'ready' | 'error';
  /** Chạy lại bootstrap sau khi lỗi. */
  retry: () => void;
}

export const BootstrapContext = createContext<BootstrapState>({ status: 'ready', retry: () => {} });

export function useBootstrap(): BootstrapState {
  return useContext(BootstrapContext);
}
