import { StyleSheet, Text, View } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

export interface AllocationSegment {
  readonly key: string;
  readonly label: string;
  readonly amount: number;
  readonly color: string;
}

interface AllocationBarProps {
  segments: readonly AllocationSegment[];
  title?: string;
}

/**
 * Thanh phân đoạn tỷ trọng đa phần (dùng `View` thuần, không dùng `accessibilityRole="progressbar"`).
 */
export function AllocationBar({ segments, title }: AllocationBarProps) {
  const styles = useThemedStyles(createStyles);
  const active = segments.filter((s) => s.amount > 0);
  const total = active.reduce((sum, s) => sum + s.amount, 0);
  if (total <= 0 || active.length === 0) return null;

  return (
    <View style={styles.container}>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      <View style={styles.track}>
        {active.map((segment) => (
          <View
            key={segment.key}
            style={[
              styles.segment,
              {
                flex: segment.amount,
                backgroundColor: segment.color,
              },
            ]}
          />
        ))}
      </View>
      <View style={styles.legend}>
        {active.map((segment) => {
          const pct = Math.round((segment.amount * 100) / total);
          return (
            <View key={segment.key} style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: segment.color }]} />
              <Text style={styles.legendText} numberOfLines={1}>
                {`${segment.label} ${pct}%`}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { gap: spacing.xs },
  title: { ...typography.captionStrong, color: colors.textSecondary },
  track: {
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    flexDirection: 'row',
    overflow: 'hidden',
    gap: 2,
  },
  segment: { height: '100%' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: radius.pill },
  legendText: { ...typography.caption, color: colors.textSecondary },
});
