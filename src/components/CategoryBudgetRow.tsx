import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { CategoryBudgetRow as CategoryBudgetRowData } from '@/logic/categoryBudget';
import { resolveCategoryColor, type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemeSurfaces, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { CategoryBudgetStatus } from '@/types';
import { formatMoney } from '@/utils/formatMoney';
import { Button } from './Button';
import { ProgressBar, type ProgressTone } from './ProgressBar';

const DOT_SIZE = 12;

export const CATEGORY_BUDGET_STATUS_LABELS: Record<CategoryBudgetStatus, string> = {
  SAFE: 'An toàn',
  WARNING: 'Sắp chạm',
  OVER: 'Vượt mức',
};

const TONES: Record<CategoryBudgetStatus, ProgressTone> = { SAFE: 'safe', WARNING: 'warning', OVER: 'danger' };

interface CategoryBudgetRowProps {
  row: CategoryBudgetRowData;
  /** Bấm hàng: mở `CategoryBudgetSheet` để sửa/bỏ hạn mức. */
  onPress: () => void;
  /** "Xem chi tiết": mở `/report-category` của danh mục trong tháng. */
  onViewDetail: () => void;
}

/** Chip trạng thái hạn mức: luôn có chữ, màu chỉ là tín hiệu phụ (design-system mục 6). */
export function CategoryBudgetStatusChip({ status }: { status: CategoryBudgetStatus }) {
  const styles = useThemedStyles(createStyles);
  const chipStyles = useThemedStyles(createChipStyles);
  const chipTextStyles = useThemedStyles(createChipTextStyles);
  const label = CATEGORY_BUDGET_STATUS_LABELS[status];
  return (
    <View style={[styles.chip, chipStyles[status]]} accessible accessibilityLabel={`Trạng thái: ${label}`}>
      <Text style={[styles.chipText, chipTextStyles[status]]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** Một dòng hạn mức danh mục chi cấp 1 (design-system 4.3, M14). */
export function CategoryBudgetRow({ row, onPress, onViewDetail }: CategoryBudgetRowProps) {
  const colors = useThemeColors();
  const surfaces = useThemeSurfaces();
  const styles = useThemedStyles(createStyles);
  const { category, status, spent, effectiveLimit, remaining, overAmount, carryOver, percent } = row;
  const summary =
    status === 'OVER'
      ? `Đã vượt ${formatMoney(overAmount)}`
      : `Đã chi ${formatMoney(spent)} / ${formatMoney(effectiveLimit)} (Còn ${formatMoney(remaining)})`;

  return (
    <View style={[styles.card, { borderColor: surfaces.cardBorder }]}>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`Hạn mức ${category.name}`}
      >
        <View style={styles.top}>
          <View style={styles.name}>
            <View style={[styles.dot, { backgroundColor: resolveCategoryColor(category.colorKey, colors) }]} />
            <Text style={styles.nameText} numberOfLines={1}>
              {category.name}
            </Text>
          </View>
          <CategoryBudgetStatusChip status={status} />
        </View>
        <ProgressBar percent={percent} tone={TONES[status]} />
        <Text style={[styles.summary, status === 'OVER' && styles.summaryOver]}>{summary}</Text>
        {carryOver > 0 ? <Text style={styles.carry}>{`+${formatMoney(carryOver)} dư tháng trước`}</Text> : null}
      </Pressable>
      <Button label="Xem chi tiết" variant="text" onPress={onViewDetail} accessibilityLabel={`Xem chi tiết ${category.name}`} />
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  card: {
    padding: spacing.card,
    gap: spacing.xs,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    ...elevation.sm,
  },
  main: { minHeight: spacing.touch, gap: spacing.sm },
  pressed: { opacity: 0.7 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  name: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: radius.pill },
  nameText: { ...typography.sectionTitle, color: colors.textPrimary, flex: 1, minWidth: 0 },
  summary: { ...typography.body, color: colors.textPrimary },
  summaryOver: { color: colors.dangerText },
  carry: { ...typography.caption, color: colors.textSecondary },
  chip: {
    alignSelf: 'flex-start',
    flexShrink: 0,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  chipText: { ...typography.captionStrong },
});

const createChipStyles = (colors: ThemeColors) => StyleSheet.create({
  SAFE: { backgroundColor: colors.bgCard, borderColor: colors.successText },
  WARNING: { backgroundColor: colors.warningLight, borderColor: colors.warningText },
  OVER: { backgroundColor: colors.bgCard, borderColor: colors.dangerText },
});

const createChipTextStyles = (colors: ThemeColors) => StyleSheet.create({
  SAFE: { color: colors.successText },
  WARNING: { color: colors.warningText },
  OVER: { color: colors.dangerText },
});
