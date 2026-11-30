// design-system mục 4.2: lề trang 16 · padding thẻ 16 · bo thẻ 16 · bo nút/ô nhập 12 · bóng 0 1px 3px rgba(0,0,0,0.08).
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  page: 16,
  card: 16,
  // Vùng chạm tối thiểu (design-system mục 6).
  touch: 48,
} as const;

export const radius = {
  control: 12,
  card: 16,
  logo: 28,
  pill: 999,
} as const;

export const shadow = {
  shadowColor: '#000000',
  shadowOffset: { width: 0, height: 1 },
  shadowOpacity: 0.08,
  shadowRadius: 3,
  elevation: 2,
} as const;
