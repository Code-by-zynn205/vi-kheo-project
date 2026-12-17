import { Pressable, StyleSheet, Text, View } from 'react-native';
import { resolveCategoryMeta } from '@/logic/categories';
import { resolveCategoryColor, type ThemeColors } from '@/theme/colors';
import { resolveCategoryTint } from '@/theme/surfaces';
import { useThemeColors, useThemeSurfaces, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Category, RecurringRule } from '@/types';
import { formatMoney } from '@/utils/formatMoney';
import { Icon, type IconName } from './Icon';

interface RecurringItemProps {
  rule: RecurringRule;
  /** US23: danh mục tự tạo để hiện đúng tên/icon/màu (không truyền = chỉ 7 danh mục hệ thống). */
  categories?: readonly Category[];
  onPress?: () => void;
}

/** 'YYYY-MM-DD' -> 'DD/MM'. */
export function formatShortDate(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

/** Tên hiển thị: ghi chú, rồi tên danh mục chi (kể cả tự tạo/đã ẩn), cuối cùng "Khoản thu" (khoản thu không có danh mục). */
export function recurringTitle(
  rule: Pick<RecurringRule, 'note' | 'categoryId'> & Partial<Pick<RecurringRule, 'type'>>,
  categories?: readonly Category[],
): string {
  const note = rule.note?.trim();
  if (note) return note;
  if (rule.type === 'INCOME' || rule.categoryId === null) return 'Khoản thu';
  return resolveCategoryMeta(rule.categoryId, categories).name;
}

/** Chu kỳ dạng chữ: "Hằng ngày", "Hằng tháng · ngày 05"... */
export function frequencyLabel(rule: Pick<RecurringRule, 'frequency' | 'dayOfMonth' | 'startDate'>): string {
  switch (rule.frequency) {
    case 'DAILY':
      return 'Hằng ngày';
    case 'WEEKLY':
      return 'Hằng tuần';
    case 'BIWEEKLY':
      return 'Hai tuần';
    case 'YEARLY':
      return 'Hằng năm';
    case 'MONTHLY': {
      const day = rule.dayOfMonth ?? Number(rule.startDate.slice(8, 10));
      return `Hằng tháng · ngày ${String(day).padStart(2, '0')}`;
    }
  }
}

/** Một quy tắc định kỳ trong danh sách (RecurringListScreen); cả hàng là vùng bấm cao >= 64. */
export function RecurringItem({ rule, categories, onPress }: RecurringItemProps) {
  const colors = useThemeColors();
  const surfaces = useThemeSurfaces();
  const styles = useThemedStyles(createStyles);
  const isExpense = rule.type === 'EXPENSE';
  const meta = isExpense && rule.categoryId !== null ? resolveCategoryMeta(rule.categoryId, categories) : undefined;
  const title = recurringTitle(rule, categories);
  const amountText = formatMoney(rule.amount, isExpense ? 'minus' : 'plus');
  const next = rule.nextDueDate ? `Kỳ tới: ${formatShortDate(rule.nextDueDate)}` : null;
  const detail = [frequencyLabel(rule), next].filter((part): part is string => part !== null).join(' · ');

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${title}, ${detail}${rule.isFixedCost ? ', Cố định' : ''}, ${amountText}`}
      style={({ pressed }) => [styles.row, { borderColor: surfaces.cardBorder }, onPress && pressed && styles.rowPressed]}
    >
      {meta ? (
        <View style={[styles.iconBadge, { backgroundColor: resolveCategoryTint(meta.colorKey, surfaces) }]}>
          <Icon name={meta.iconKey as IconName} color={resolveCategoryColor(meta.colorKey, colors)} />
        </View>
      ) : (
        <View style={[styles.iconBadge, { backgroundColor: resolveCategoryTint('success', surfaces) }]}>
          <Icon name="wallet" color={colors.successText} />
        </View>
      )}
      <View style={styles.texts}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.detail} numberOfLines={1}>
          {detail}
        </Text>
        {rule.isFixedCost ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Cố định</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.amount, isExpense ? styles.expense : styles.income]}>{amountText}</Text>
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.card,
    paddingVertical: spacing.md,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    ...elevation.sm,
  },
  rowPressed: { opacity: 0.94, transform: [{ scale: 0.985 }] },
  iconBadge: {
    width: spacing.touch - 6,
    height: spacing.touch - 6,
    borderRadius: radius.badge,
    backgroundColor: colors.bgPage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flex: 1, gap: spacing.xs },
  title: { ...typography.body, color: colors.textPrimary },
  detail: { ...typography.caption, color: colors.textSecondary },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryLight,
  },
  badgeText: { ...typography.caption, color: colors.primary },
  amount: { ...typography.sectionTitle, flexShrink: 0 },
  expense: { color: colors.dangerText },
  income: { color: colors.successText },
});
