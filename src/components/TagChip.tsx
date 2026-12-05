import { Pressable, StyleSheet, Text, View } from 'react-native';
import { categoryColors, type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { TagColorKey } from '@/types';

interface TagChipProps {
  /** Tên nhãn không có dấu `#` (chip tự thêm). */
  name: string;
  /** Khóa màu của nhãn (chấm màu nhỏ); bỏ qua thì không hiện chấm. */
  color?: TagColorKey;
  selected?: boolean;
  disabled?: boolean;
  /** `md`: chạm được, vùng bấm >= 48px. `sm`: chỉ để hiển thị gọn dưới ghi chú của một khoản. */
  size?: 'md' | 'sm';
  onPress?: () => void;
}

function dotColor(key: TagColorKey, colors: ThemeColors): string {
  return key === 'primary' ? colors.primary : categoryColors[key];
}

/** Chip nhãn `#<tên>` (design-system 4.3): chọn thì nền `primaryLight`, viền `primary`. */
export function TagChip({ name, color, selected = false, disabled = false, size = 'md', onPress }: TagChipProps) {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const small = size === 'sm';
  const content = (
    <>
      {color ? <View style={[styles.dot, small && styles.dotSmall, { backgroundColor: dotColor(color, colors) }]} /> : null}
      <Text
        numberOfLines={1}
        style={[small ? styles.textSmall : styles.text, selected && styles.textSelected, disabled && styles.textDisabled]}
      >
        {`#${name}`}
      </Text>
    </>
  );

  if (!onPress || small) {
    return <View style={[styles.base, small ? styles.small : styles.medium, styles.idle]}>{content}</View>;
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`#${name}`}
      accessibilityState={{ selected, disabled }}
      style={[styles.base, styles.medium, selected ? styles.selected : styles.idle, disabled && styles.disabled]}
    >
      {content}
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    maxWidth: '100%',
  },
  medium: { minHeight: spacing.touch, minWidth: spacing.touch, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  small: { paddingHorizontal: spacing.sm, paddingVertical: 2 },
  idle: { backgroundColor: colors.bgCard, borderColor: colors.border },
  selected: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  disabled: { opacity: 0.5 },
  dot: { width: 8, height: 8, borderRadius: radius.pill },
  dotSmall: { width: 6, height: 6 },
  text: { ...typography.body, color: colors.textPrimary },
  textSmall: { ...typography.caption, color: colors.textSecondary },
  textSelected: { ...typography.bodyStrong, color: colors.primary },
  textDisabled: { color: colors.textSecondary },
});
