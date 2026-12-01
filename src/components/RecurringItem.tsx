import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CATEGORIES } from '@/logic/categories';
import { categoryColors, colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { RecurringRule } from '@/types';
import { formatMoney } from '@/utils/formatMoney';
import { Icon, type IconName } from './Icon';

interface RecurringItemProps {
  rule: RecurringRule;
  onPress?: () => void;
}

/** 'YYYY-MM-DD' -> 'DD/MM'. */
export function formatShortDate(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

/** Tên hiển thị: ghi chú, rồi tên danh mục, cuối cùng "Khoản thu" (khoản thu không có danh mục). */
export function recurringTitle(rule: Pick<RecurringRule, 'note' | 'categoryId'>): string {
  const note = rule.note?.trim();
  if (note) return note;
  return CATEGORIES.find((c) => c.id === rule.categoryId)?.name ?? 'Khoản thu';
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
export function RecurringItem({ rule, onPress }: RecurringItemProps) {
  const isExpense = rule.type === 'EXPENSE';
  const category = isExpense ? CATEGORIES.find((c) => c.id === rule.categoryId) : undefined;
  const title = recurringTitle(rule);
  const amountText = formatMoney(rule.amount, isExpense ? 'minus' : 'plus');
  const next = rule.nextDueDate ? `Kỳ tới: ${formatShortDate(rule.nextDueDate)}` : null;
  const detail = [frequencyLabel(rule), next].filter((part): part is string => part !== null).join(' · ');

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${title}, ${detail}${rule.isFixedCost ? ', Cố định' : ''}, ${amountText}`}
      style={styles.row}
    >
      {category ? (
        <View style={styles.iconBadge}>
          <Icon name={category.iconKey as IconName} color={categoryColors[category.id]} />
        </View>
      ) : (
        <View style={styles.iconBadge}>
          <Icon name="wallet" color={colors.successText} />
        </View>
      )}
      <View style={styles.texts}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.detail} numberOfLines={2}>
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

const styles = StyleSheet.create({
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.card,
    paddingVertical: spacing.md,
    borderRadius: radius.control,
    backgroundColor: colors.bgCard,
  },
  iconBadge: {
    width: spacing.touch - 8,
    height: spacing.touch - 8,
    borderRadius: radius.pill,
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
