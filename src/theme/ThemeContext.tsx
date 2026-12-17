import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { getSettings } from '@/storage/settings';
import type { ThemeMode } from '@/types';
// `colors` là bảng sáng; dùng đúng export này để ngoài ThemeProvider giống hệt trước US26.
import { colors as lightPalette, darkColors, type ThemeColors } from './colors';
import { getSurfaces, type ThemeSurfaces } from './surfaces';

export interface ThemeValue {
  themeMode: ThemeMode;
  resolvedScheme: 'light' | 'dark';
  colors: ThemeColors;
  setThemeMode: (mode: ThemeMode) => void;
  /** Đọc lại `themeMode` đã lưu (sau khi khôi phục sao lưu). */
  refreshTheme: () => Promise<void>;
}

// Giá trị khi render ngoài ThemeProvider (unit test từng component): giao diện sáng.
const FALLBACK: ThemeValue = {
  themeMode: 'SYSTEM',
  resolvedScheme: 'light',
  colors: lightPalette,
  setThemeMode: () => {},
  refreshTheme: async () => {},
};

const ThemeContext = createContext<ThemeValue>(FALLBACK);

// Môi trường test mock `react-native` không có `useColorScheme`.
function useSystemScheme(): string | null | undefined {
  return typeof useColorScheme === 'function' ? useColorScheme() : null;
}

interface ThemeProviderProps {
  children: ReactNode;
  /**
   * `false` khi CSDL chưa khởi tạo: chưa đọc. Mỗi lần chuyển sang `true` (mở app, thử lại, sau khi
   * xoá toàn bộ dữ liệu) thì đọc lại cài đặt.
   */
  ready?: boolean;
}

export function ThemeProvider({ children, ready = true }: ThemeProviderProps) {
  const [themeMode, setMode] = useState<ThemeMode>('SYSTEM');
  const systemScheme = useSystemScheme();
  // Lần đọc cũ về trễ không được đè lựa chọn mới hơn.
  const version = useRef(0);

  const refreshTheme = useCallback(async () => {
    const current = ++version.current;
    try {
      const settings = await getSettings();
      if (current === version.current) setMode(settings?.themeMode ?? 'SYSTEM');
    } catch {
      // CSDL chưa sẵn sàng hoặc lỗi đọc: giữ chế độ đang dùng.
    }
  }, []);

  useEffect(() => {
    if (ready) void refreshTheme();
  }, [ready, refreshTheme]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    version.current += 1;
    setMode(mode);
  }, []);

  const resolvedScheme: 'light' | 'dark' =
    themeMode === 'DARK' || (themeMode === 'SYSTEM' && systemScheme === 'dark') ? 'dark' : 'light';

  const value = useMemo<ThemeValue>(
    () => ({
      themeMode,
      resolvedScheme,
      colors: resolvedScheme === 'dark' ? darkColors : lightPalette,
      setThemeMode,
      refreshTheme,
    }),
    [themeMode, resolvedScheme, setThemeMode, refreshTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  return useContext(ThemeContext);
}

export function useThemeColors(): ThemeColors {
  return useContext(ThemeContext).colors;
}

export function useThemeSurfaces(): ThemeSurfaces {
  const { resolvedScheme } = useContext(ThemeContext);
  return getSurfaces(resolvedScheme);
}

/** Style theo bảng màu hiện tại; `factory` phải là hàm khai báo ở cấp module để memo có tác dụng. */
export function useThemedStyles<T>(factory: (palette: ThemeColors) => T): T {
  const palette = useThemeColors();
  return useMemo(() => factory(palette), [factory, palette]);
}
