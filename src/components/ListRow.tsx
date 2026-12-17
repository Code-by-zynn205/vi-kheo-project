import { Pressable, StyleSheet, Text } from 'react-native';
import { useThemeColors } from '@/theme/ThemeContext';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { Icon } from './Icon';

interface ListRowProps {
  label: string;
  onPress: () => void;
  /** `danger`: chữ và chevron màu `dangerText` (vd. "Xoá toàn bộ dữ liệu" ở US20). */
  tone?: 'default' | 'danger';
  /** Giá trị hiện tại, hiện bên phải trước chevron (US26: "Giờ nhắc"). */
  value?: string;
}

/** Một hàng danh sách: nhãn bên trái + chevron bên phải; cả hàng là vùng bấm cao >= 48px (design-system 4.3). */
export function ListRow({ label, onPress, tone = 'default', value }: ListRowProps) {
  const colors = useThemeColors();
  const color = tone === 'danger' ? colors.dangerText : colors.textPrimary;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={value !== undefined ? { text: value } : undefined}
    >
      <Text style={[styles.label, { color }]}>{label}</Text>
      {value !== undefined ? <Text style={[styles.value, { color: colors.textSecondary }]}>{value}</Text> : null}
      <Icon name="chevronRight" color={tone === 'danger' ? colors.dangerText : colors.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  label: { ...typography.body, flex: 1 },
  value: { ...typography.bodyStrong },
  pressed: { opacity: 0.72 },
});
