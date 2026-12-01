import { StyleSheet, Text, View } from 'react-native';
import type { LoggingStreak } from '@/logic/streak';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { Icon } from './Icon';

interface StreakCardProps {
  streak: LoggingStreak;
}

/** Chuỗi ngày ghi chép liên tiếp (US16). Chuỗi < 1 thì ẩn hoàn toàn (AC3). */
export function StreakCard({ streak }: StreakCardProps) {
  if (streak.currentStreak < 1) return null;

  return (
    <View style={styles.card}>
      <Icon name="bolt" color={colors.warning} />
      <View style={styles.texts}>
        <Text style={styles.title}>{`Chuỗi ${streak.currentStreak} ngày ghi chép liên tiếp`}</Text>
        <Text style={styles.caption}>
          {streak.loggedToday ? 'Hôm nay đã ghi chép' : 'Ghi 1 khoản hôm nay để giữ chuỗi'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.card,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
  },
  // flex: 1 + flexShrink để chữ xuống dòng thay vì tràn ngang trên màn 360px.
  texts: { flex: 1, flexShrink: 1, gap: spacing.xs },
  title: { ...typography.body, color: colors.textPrimary, flexShrink: 1 },
  caption: { ...typography.caption, color: colors.textSecondary, flexShrink: 1 },
});
