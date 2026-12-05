import { Pressable, StyleSheet, Text } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { WalletType } from '@/types';

export const WALLET_TYPE_LABELS: Record<WalletType, string> = {
  CASH: 'Tiền mặt',
  BANK: 'Ngân hàng',
  EWALLET: 'Ví điện tử',
  SAVINGS: 'Tiết kiệm',
  OTHER: 'Khác',
};

interface WalletTypeChipProps {
  type: WalletType;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
}

/** Chip chọn loại ví: cao theo nội dung (>= 48px), chữ được xuống dòng. */
export function WalletTypeChip({ type, selected, onPress, disabled = false }: WalletTypeChipProps) {
  const styles = useThemedStyles(createStyles);
  const label = WALLET_TYPE_LABELS[type];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      style={[styles.chip, selected && styles.chipSelected, disabled && styles.chipDisabled]}
    >
      <Text style={[styles.label, selected && styles.labelSelected]}>{label}</Text>
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  chip: {
    minHeight: spacing.touch,
    minWidth: spacing.touch,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
  },
  chipSelected: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  chipDisabled: { opacity: 0.6 },
  label: { ...typography.body, color: colors.textPrimary, textAlign: 'center' },
  labelSelected: { ...typography.bodyStrong, color: colors.primary },
});
