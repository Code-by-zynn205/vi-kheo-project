import { Pressable, StyleSheet, Text } from 'react-native';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { Icon } from './Icon';

interface ListRowProps {
  label: string;
  onPress: () => void;
  /** `danger`: chữ và chevron màu `dangerText` (vd. "Xoá toàn bộ dữ liệu" ở US20). */
  tone?: 'default' | 'danger';
}

/** Một hàng danh sách: nhãn bên trái + chevron bên phải; cả hàng là vùng bấm cao >= 48px (design-system 4.3). */
export function ListRow({ label, onPress, tone = 'default' }: ListRowProps) {
  const color = tone === 'danger' ? colors.dangerText : colors.textPrimary;

  return (
    <Pressable onPress={onPress} style={styles.row} accessibilityRole="button" accessibilityLabel={label}>
      <Text style={[styles.label, { color }]}>{label}</Text>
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
});
