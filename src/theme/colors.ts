import type { CategoryId } from '@/types';

// Nguồn chuẩn: .agents/skills/design-system/SKILL.md mục 4.2 (bỏ tiền tố --color-, viết camelCase).
export const colors = {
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
export function resolveCategoryColor(colorKeyOrId?: string | null): string {
  if (colorKeyOrId === 'primary') return colors.primary;
  if (colorKeyOrId === 'success') return colors.success;
  if (colorKeyOrId != null && Object.prototype.hasOwnProperty.call(categoryColors, colorKeyOrId)) {
    return categoryColors[colorKeyOrId];
  }
  return colors.catKhac;
}
