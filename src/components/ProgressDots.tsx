import { StyleSheet, View } from 'react-native';
import { useThemeColors } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';

interface ProgressDotsProps {
  count: number;
  /** Chỉ số (từ 0) của trang hiện tại. */
  current: number;
}

const DOT_SIZE = 8;

export function ProgressDots({ count, current }: ProgressDotsProps) {
  const colors = useThemeColors();
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`Trang ${current + 1} trên ${count}`}
      importantForAccessibility="yes"
    >
      {Array.from({ length: count }, (_, index) => (
        <View
          key={index}
          style={[styles.dot, { backgroundColor: index === current ? colors.primary : colors.border }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: radius.pill },
});
