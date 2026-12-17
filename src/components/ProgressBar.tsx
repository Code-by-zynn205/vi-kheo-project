import { StyleSheet, View } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemeSurfaces, useThemedStyles } from '@/theme/ThemeContext';
import { radius } from '@/theme/spacing';

export type ProgressTone = 'safe' | 'warning' | 'danger';
export type ProgressVariant = 'default' | 'onHero';

interface ProgressBarProps {
  /** Phần trăm đã dùng; trên 100 thì thanh đầy và luôn màu `danger`. */
  percent: number;
  /** Màu theo mức dùng ngân sách; mặc định `safe`. Bị `color` ghi đè (trừ khi vượt 100%). */
  tone?: ProgressTone;
  /** Màu tuỳ chọn cho phần đã đầy (vd. màu danh mục ở ReportScreen). */
  color?: string;
  /** `onHero`: rãnh và thanh sáng nổi trên thẻ Hero gradient. */
  variant?: ProgressVariant;
}

const TONE_KEYS = {
  safe: 'success',
  warning: 'warning',
  danger: 'danger',
} as const satisfies Record<ProgressTone, keyof ThemeColors>;

const BAR_HEIGHT = 8;

export function ProgressBar({ percent, tone = 'safe', color, variant = 'default' }: ProgressBarProps) {
  const colors = useThemeColors();
  const surfaces = useThemeSurfaces();
  const styles = useThemedStyles(createStyles);
  const safePercent = Number.isFinite(percent) ? percent : 0;
  const fill = Math.min(100, Math.max(0, safePercent));
  const onHero = variant === 'onHero';
  const fillColor = onHero
    ? (color ?? (safePercent > 100 ? surfaces.heroOverFill : surfaces.heroProgressFill))
    : (color ?? (safePercent > 100 ? colors.danger : colors[TONE_KEYS[tone]]));

  return (
    <View
      style={[styles.track, onHero && { backgroundColor: surfaces.heroTrack }]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: fill }}
    >
      <View style={[styles.fill, { width: `${fill}%`, backgroundColor: fillColor }]} />
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  track: {
    height: BAR_HEIGHT,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  fill: { height: BAR_HEIGHT, borderRadius: radius.pill },
});
