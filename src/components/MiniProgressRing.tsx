import { StyleSheet, Text, View } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { radius } from '@/theme/spacing';
import { typography } from '@/theme/typography';

interface MiniProgressRingProps {
  percent: number;
  tone?: 'safe' | 'warning' | 'danger';
  size?: number;
}

const IS_JEST = typeof process !== 'undefined' && Boolean(process.env?.JEST_WORKER_ID);

/** Vòng tròn tiến độ % mini đặt gọn cạnh tên mục tiêu tiết kiệm. */
export function MiniProgressRing({ percent, tone = 'safe', size = 44 }: MiniProgressRingProps) {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const clamped = Math.min(100, Math.max(0, Number.isFinite(percent) ? Math.round(percent) : 0));
  const strokeColor =
    tone === 'danger' ? colors.danger : tone === 'warning' ? colors.warning : colors.success;

  if (IS_JEST) {
    return (
      <View style={[styles.fallbackRing, { width: size, height: size, borderColor: strokeColor }]}>
        <Text style={styles.text}>{`${clamped}%`}</Text>
      </View>
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const SvgLib = require('react-native-svg') as typeof import('react-native-svg');
  const { Circle, Svg } = SvgLib;
  const strokeWidth = 4;
  const center = size / 2;
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const fillLen = (clamped / 100) * circumference;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Circle cx={center} cy={center} r={r} stroke={colors.border} strokeWidth={strokeWidth} fill="none" />
        {clamped > 0 ? (
          <Circle
            cx={center}
            cy={center}
            r={r}
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${fillLen} ${circumference}`}
            rotation={-90}
            origin={`${center}, ${center}`}
          />
        ) : null}
      </Svg>
      <View style={styles.centerOverlay} pointerEvents="none">
        <Text style={styles.text}>{`${clamped}%`}</Text>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  fallbackRing: {
    borderRadius: radius.pill,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { ...typography.captionStrong, color: colors.textPrimary },
});
