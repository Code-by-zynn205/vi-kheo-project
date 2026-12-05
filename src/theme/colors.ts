import type { CategoryId } from '@/types';

// Nguồn chuẩn: .agents/skills/design-system/SKILL.md mục 4.2 (bỏ tiền tố --color-, viết camelCase).
export const lightColors = {
  primary: '#4F46E5',
  onPrimary: '#FFFFFF',
  primaryLight: '#EEF2FF',
  success: '#10B981',
  warning: '#F59E0B',
  danger: '#EF4444',
  // Màu CHỮ trạng thái – tương phản >= 4.5:1 trên nền trắng.
  successText: '#047857',
  warningText: '#B45309',
  dangerText: '#DC2626',
  warningLight: '#FFFBEB',
  scrim: 'rgba(17, 24, 39, 0.45)',
  bgPage: '#F9FAFB',
  bgCard: '#FFFFFF',
  textPrimary: '#111827',
  textSecondary: '#6B7280',
  border: '#E5E7EB',
  // Màu danh mục: chỉ dùng cho icon/chấm màu, luôn đi kèm tên danh mục.
  catAnUong: '#F97316',
  catDiChuyen: '#0EA5E9',
  catNhaTro: '#8B5CF6',
  catHocTap: '#14B8A6',
  catMuaSam: '#EC4899',
  catKhac: '#94A3B8',
} as const;

/** Bộ khoá màu dùng chung cho cả hai chế độ. */
export type ThemeColors = Readonly<Record<keyof typeof lightColors, string>>;

// US26 AC4: design-system mục 4.2, bảng Dark Mode. Chữ trạng thái đạt >= 4.5:1 trên bgCard và bgPage tối.
export const darkColors: ThemeColors = {
  primary: '#818CF8',
  onPrimary: '#111827',
  primaryLight: '#1E1B4B',
  success: '#34D399',
  warning: '#FBBF24',
  danger: '#F87171',
  successText: '#34D399',
  warningText: '#FBBF24',
  dangerText: '#F87171',
  warningLight: '#451A03',
  scrim: 'rgba(0, 0, 0, 0.65)',
  bgPage: '#111827',
  bgCard: '#1F2937',
  textPrimary: '#F9FAFB',
  textSecondary: '#9CA3AF',
  border: '#374151',
  catAnUong: '#F97316',
  catDiChuyen: '#0EA5E9',
  catNhaTro: '#8B5CF6',
  catHocTap: '#14B8A6',
  catMuaSam: '#EC4899',
  catKhac: '#94A3B8',
};

/** Bảng màu sáng (mặc định); giữ tên `colors` cho mã và test hiện có. */
export const colors = lightColors;

export function getColors(scheme: 'light' | 'dark'): ThemeColors {
  return scheme === 'dark' ? darkColors : lightColors;
}

export const categoryColors: Record<CategoryId, string> = {
  an_uong: colors.catAnUong,
  di_chuyen: colors.catDiChuyen,
  nha_tro: colors.catNhaTro,
  hoc_tap: colors.catHocTap,
  mua_sam: colors.catMuaSam,
  khac: colors.catKhac,
};

/**
 * US23: màu hiển thị của danh mục (cả danh mục tự tạo). Nhận `colorKey` (an_uong..khac, primary, success)
 * hoặc mã danh mục hệ thống; mã lạ / thiếu thì về `catKhac`.
 */
export function resolveCategoryColor(colorKeyOrId?: string | null, palette: ThemeColors = colors): string {
  if (colorKeyOrId === 'primary') return palette.primary;
  if (colorKeyOrId === 'success') return palette.success;
  if (colorKeyOrId != null && Object.prototype.hasOwnProperty.call(categoryColors, colorKeyOrId)) {
    return categoryColors[colorKeyOrId];
  }
  return palette.catKhac;
}
