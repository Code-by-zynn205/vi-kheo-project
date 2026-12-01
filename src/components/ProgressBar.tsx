import { StyleSheet, View } from 'react-native';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';

export type ProgressTone = 'safe' | 'warning' | 'danger';

interface ProgressBarProps {
  /** Phần trăm đã dùng; trên 100 thì thanh đầy và luôn màu `danger`. */
  percent: number;
  /** Màu theo mức dùng ngân sách; mặc định `safe`. Bị `color` ghi đè (trừ khi vượt 100%). */
  tone?: ProgressTone;
  /** Màu tuỳ chọn cho phần đã đầy (vd. màu danh mục ở ReportScreen). */
  color?: string;
}

const TONE_COLORS: Record<ProgressTone, string> = {
  safe: colors.success,
  warning: colors.warning,
  danger: colors.danger,
};

const BAR_HEIGHT = 8;

export function ProgressBar({ percent, tone = 'safe', color }: ProgressBarProps) {
  const safePercent = Number.isFinite(percent) ? percent : 0;
  const fill = Math.min(100, Math.max(0, safePercent));
  const fillColor = color ?? (safePercent > 100 ? colors.danger : TONE_COLORS[tone]);

  return (
    <View
      style={styles.track}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: fill }}
    >
      <View style={[styles.fill, { width: `${fill}%`, backgroundColor: fillColor }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: BAR_HEIGHT,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  fill: { height: BAR_HEIGHT, borderRadius: radius.pill },
});
