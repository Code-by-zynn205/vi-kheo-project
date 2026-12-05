import { Pressable, StyleSheet, Text, View } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

const TRACK_WIDTH = 52;
const TRACK_HEIGHT = 32;
const THUMB_SIZE = 24;
const THUMB_INSET = (TRACK_HEIGHT - THUMB_SIZE) / 2;

interface ToggleRowProps {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  testID?: string;
}

/**
 * Hàng công tắc (design-system 4.3): nhãn + mô tả bên trái, công tắc bên phải.
 * Cả hàng là một vùng bấm (cao >= 56) với vai trò `switch`; công tắc dựng bằng token, không dùng mã hex.
 */
export function ToggleRow({ label, description, value, onValueChange, disabled = false, testID }: ToggleRowProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      disabled={disabled}
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: value, disabled: Boolean(disabled) }}
      style={[styles.row, disabled && styles.rowDisabled]}
    >
      <View style={styles.texts}>
        <Text style={styles.label}>{label}</Text>
        {description ? <Text style={styles.description}>{description}</Text> : null}
      </View>
      <View
        style={[styles.track, value ? styles.trackOn : styles.trackOff]}
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
      >
        <View style={[styles.thumb, value ? styles.thumbOn : styles.thumbOff]} />
      </View>
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  rowDisabled: { opacity: 0.6 },
  texts: { flex: 1, gap: spacing.xs },
  label: { ...typography.body, color: colors.textPrimary },
  description: { ...typography.caption, color: colors.textSecondary },
  track: {
    width: TRACK_WIDTH,
    height: TRACK_HEIGHT,
    borderRadius: radius.pill,
    justifyContent: 'center',
  },
  trackOn: { backgroundColor: colors.primary },
  trackOff: { backgroundColor: colors.border },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: radius.pill,
    backgroundColor: colors.bgCard,
  },
  thumbOn: { marginLeft: TRACK_WIDTH - THUMB_SIZE - THUMB_INSET },
  thumbOff: { marginLeft: THUMB_INSET },
});
