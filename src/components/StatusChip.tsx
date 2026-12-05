import { StyleSheet, Text, View } from 'react-native';
import type { GoalProgress } from '@/logic/savingsGoal';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { SavingsGoal } from '@/types';

export type GoalDisplayStatus = 'IN_PROGRESS' | 'BEHIND' | 'ACHIEVED' | 'CANCELLED';

export const GOAL_STATUS_LABELS: Record<GoalDisplayStatus, string> = {
  IN_PROGRESS: 'Đang thực hiện',
  BEHIND: 'Chậm tiến độ',
  ACHIEVED: 'Đã đạt',
  CANCELLED: 'Đã huỷ',
};

/** Trạng thái hiển thị: `ACTIVE` mà chậm tiến độ thì thành `BEHIND`. */
export function goalDisplayStatus(
  goal: Pick<SavingsGoal, 'status'>,
  progress: Pick<GoalProgress, 'isBehindSchedule'>,
): GoalDisplayStatus {
  if (goal.status === 'CANCELLED') return 'CANCELLED';
  if (goal.status === 'ACHIEVED') return 'ACHIEVED';
  return progress.isBehindSchedule ? 'BEHIND' : 'IN_PROGRESS';
}

interface StatusChipProps {
  status: GoalDisplayStatus;
}

/** Chip trạng thái mục tiêu: luôn có chữ, màu chỉ là tín hiệu phụ (design-system mục 6). */
export function StatusChip({ status }: StatusChipProps) {
  const styles = useThemedStyles(createStyles);
  const textStyles = useThemedStyles(createTextStyles);
  return (
    <View style={[styles.base, styles[status]]} accessible accessibilityLabel={`Trạng thái: ${GOAL_STATUS_LABELS[status]}`}>
      <Text style={[styles.text, textStyles[status]]} numberOfLines={1}>
        {GOAL_STATUS_LABELS[status]}
      </Text>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  base: {
    alignSelf: 'flex-start',
    flexShrink: 0,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  IN_PROGRESS: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  BEHIND: { backgroundColor: colors.warningLight, borderColor: colors.warningText },
  ACHIEVED: { backgroundColor: colors.bgCard, borderColor: colors.successText },
  CANCELLED: { backgroundColor: colors.bgPage, borderColor: colors.border },
  text: { ...typography.captionStrong },
});

const createTextStyles = (colors: ThemeColors) => StyleSheet.create({
  IN_PROGRESS: { color: colors.primary },
  BEHIND: { color: colors.warningText },
  ACHIEVED: { color: colors.successText },
  CANCELLED: { color: colors.textSecondary },
});
