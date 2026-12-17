import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { DebtSummary } from '@/logic/debt';
import { type ThemeColors } from '@/theme/colors';
import { useThemeSurfaces, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { DebtDisplayStatus } from '@/types';
import { formatFullDate } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

export const DEBT_STATUS_LABELS: Record<DebtDisplayStatus, string> = {
  OPEN: 'Đang mở',
  PARTIALLY_PAID: 'Trả một phần',
  OVERDUE: 'Quá hạn',
  SETTLED: 'Đã trả hết',
  FORGIVEN: 'Đã xoá nợ',
};

interface DebtStatusChipProps {
  status: DebtDisplayStatus;
}

/** Chip trạng thái khoản vay: luôn có chữ, màu chỉ là tín hiệu phụ (design-system mục 6). `OVERDUE` dùng `dangerText`. */
export function DebtStatusChip({ status }: DebtStatusChipProps) {
  const chipStyles = useThemedStyles(createChipStyles);
  const chipTextStyles = useThemedStyles(createChipTextStyles);
  return (
    <View style={[chipStyles.base, chipStyles[status]]} accessible accessibilityLabel={`Trạng thái: ${DEBT_STATUS_LABELS[status]}`}>
      <Text style={[chipStyles.text, chipTextStyles[status]]} numberOfLines={1}>
        {DEBT_STATUS_LABELS[status]}
      </Text>
    </View>
  );
}

/** Dòng "còn lại" của một khoản: khoản đã xoá nợ ghi rõ phần đã xoá thay vì "còn lại". */
export function debtAmountLine(summary: DebtSummary): string {
  return summary.storedStatus === 'FORGIVEN'
    ? `Đã xoá: ${formatMoney(summary.remainingAmount)}`
    : `Còn lại: ${formatMoney(summary.remainingAmount)}`;
}

interface DebtCardProps {
  summary: DebtSummary;
  onPress?: () => void;
}

/** Thẻ một khoản vay mượn trong danh sách (DebtListScreen): cả thẻ là vùng bấm cao >= 48. */
export function DebtCard({ summary, onPress }: DebtCardProps) {
  const styles = useThemedStyles(createStyles);
  const surfaces = useThemeSurfaces();
  const { debt, displayStatus } = summary;
  const amountLine = debtAmountLine(summary);
  const dueLine = debt.dueDate === null ? null : `Hạn trả: ${formatFullDate(debt.dueDate)}`;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${debt.counterpartyName}, ${DEBT_STATUS_LABELS[displayStatus]}, ${amountLine}${dueLine ? `, ${dueLine}` : ''}`}
      style={({ pressed }) => [styles.card, { borderColor: surfaces.cardBorder }, onPress && pressed && styles.pressed]}
    >
      <View style={styles.topRow}>
        <Text style={styles.name} numberOfLines={1}>
          {debt.counterpartyName}
        </Text>
        <DebtStatusChip status={displayStatus} />
      </View>
      <Text style={styles.amount}>{amountLine}</Text>
      {dueLine ? <Text style={[styles.detail, summary.isOverdue && styles.detailOverdue]}>{dueLine}</Text> : null}
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  card: {
    minHeight: spacing.touch,
    gap: spacing.sm,
    padding: spacing.card,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    ...elevation.sm,
  },
  pressed: { opacity: 0.94, transform: [{ scale: 0.985 }] },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  name: { ...typography.sectionTitle, color: colors.textPrimary, flex: 1 },
  amount: { ...typography.body, color: colors.textPrimary },
  detail: { ...typography.caption, color: colors.textSecondary },
  detailOverdue: { color: colors.dangerText },
});

const createChipStyles = (colors: ThemeColors) => StyleSheet.create({
  base: {
    alignSelf: 'flex-start',
    flexShrink: 0,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  OPEN: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  PARTIALLY_PAID: { backgroundColor: colors.warningLight, borderColor: colors.warningText },
  OVERDUE: { backgroundColor: colors.bgCard, borderColor: colors.dangerText },
  SETTLED: { backgroundColor: colors.bgCard, borderColor: colors.successText },
  FORGIVEN: { backgroundColor: colors.bgPage, borderColor: colors.border },
  text: { ...typography.captionStrong },
});

const createChipTextStyles = (colors: ThemeColors) => StyleSheet.create({
  OPEN: { color: colors.primary },
  PARTIALLY_PAID: { color: colors.warningText },
  OVERDUE: { color: colors.dangerText },
  SETTLED: { color: colors.successText },
  FORGIVEN: { color: colors.textSecondary },
});
