import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { GoalProgress } from '@/logic/savingsGoal';
import { type ThemeColors } from '@/theme/colors';
import { useThemeSurfaces, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { SavingsGoal } from '@/types';
import { formatFullDate } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';
import { MiniProgressRing } from './MiniProgressRing';
import { ProgressBar } from './ProgressBar';
import { GOAL_STATUS_LABELS, goalDisplayStatus, StatusChip } from './StatusChip';

interface GoalCardProps {
  goal: SavingsGoal;
  progress: GoalProgress;
  onPress?: () => void;
}

/** Thẻ một mục tiêu trong danh sách (GoalListScreen): cả thẻ là vùng bấm cao >= 48. */
export function GoalCard({ goal, progress, onPress }: GoalCardProps) {
  const styles = useThemedStyles(createStyles);
  const surfaces = useThemeSurfaces();
  const status = goalDisplayStatus(goal, progress);
  const amountLine = `${formatMoney(progress.savedAmount)} / ${formatMoney(goal.targetAmount)} (${progress.percent}%)`;
  const deadlineLine =
    goal.targetDate === null
      ? null
      : goal.status === 'ACTIVE' && progress.requiredMonthly !== null && progress.requiredMonthly > 0
        ? `Hạn: ${formatFullDate(goal.targetDate)} · Cần ${formatMoney(progress.requiredMonthly)}/tháng`
        : `Hạn: ${formatFullDate(goal.targetDate)}`;
  const reserved = goal.status === 'ACTIVE' && goal.reserveMonthly;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${goal.name}, ${GOAL_STATUS_LABELS[status]}, ${amountLine}${deadlineLine ? `, ${deadlineLine}` : ''}`}
      style={({ pressed }) => [styles.card, { borderColor: surfaces.cardBorder }, onPress && pressed && styles.pressed]}
    >
      <View style={styles.topRow}>
        <Text style={styles.name} numberOfLines={1}>
          {goal.name}
        </Text>
        <StatusChip status={status} />
        <MiniProgressRing percent={progress.percent} tone={status === 'BEHIND' ? 'warning' : 'safe'} />
      </View>
      <ProgressBar percent={progress.percent} tone={status === 'BEHIND' ? 'warning' : 'safe'} />
      <Text style={styles.amount}>{amountLine}</Text>
      {deadlineLine ? <Text style={styles.detail}>{deadlineLine}</Text> : null}
      {reserved ? <Text style={styles.reserved}>Đang dành sẵn hàng tháng</Text> : null}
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
  reserved: { ...typography.caption, color: colors.primary },
});
