import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CATEGORIES } from '@/logic/categories';
import { categoryColors, colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Transaction } from '@/types';
import { formatMoney } from '@/utils/formatMoney';
import { Icon, type IconName } from './Icon';

interface TransactionItemProps {
  transaction: Transaction;
  /** Bấm để sửa (US06) – chưa truyền ở US01 nên hàng không bấm được. */
  onPress?: () => void;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function TransactionItem({ transaction, onPress }: TransactionItemProps) {
  const isExpense = transaction.type === 'EXPENSE';
  const category = isExpense ? CATEGORIES.find((c) => c.id === transaction.categoryId) : undefined;
  const title = transaction.note ?? category?.name ?? 'Khoản thu';
  const amountText = formatMoney(transaction.amount, isExpense ? 'minus' : 'plus');

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${title}, ${formatTime(transaction.createdAt)}, ${amountText}`}
      style={styles.row}
    >
      {category ? (
        <View style={styles.iconBadge}>
          <Icon name={category.iconKey as IconName} color={categoryColors[category.id]} />
        </View>
      ) : null}
      <View style={styles.texts}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.time}>
          {transaction.note && category ? `${category.name} · ` : ''}
          {formatTime(transaction.createdAt)}
        </Text>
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
  texts: { flex: 1 },
  title: { ...typography.body, color: colors.textPrimary },
  time: { ...typography.caption, color: colors.textSecondary },
  amount: { ...typography.sectionTitle, flexShrink: 0 },
  expense: { color: colors.dangerText },
  income: { color: colors.successText },
});
