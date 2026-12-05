import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

export type ButtonVariant = 'primary' | 'secondary' | 'text' | 'dangerText' | 'danger';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function Button({ label, onPress, variant = 'primary', disabled = false, style, accessibilityLabel }: ButtonProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        variant === 'primary' && disabled && styles.primaryDisabled,
        variant === 'secondary' && disabled && styles.secondaryDisabled,
        variant === 'danger' && styles.danger,
        variant === 'danger' && disabled && styles.dangerDisabled,
        pressed && !disabled && styles.pressed,
        style,
      ]}
    >
      <Text
        style={[
          styles.label,
          variant === 'primary' && styles.labelOnPrimary,
          variant === 'secondary' && styles.labelPrimary,
          variant === 'text' && styles.labelPrimary,
          variant === 'dangerText' && styles.labelDanger,
          variant === 'danger' && styles.labelOnPrimary,
          disabled && styles.labelDisabled,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  base: {
    minHeight: spacing.touch,
    minWidth: spacing.touch,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { backgroundColor: colors.primary },
  primaryDisabled: { backgroundColor: colors.border },
  secondary: { backgroundColor: colors.bgCard, borderWidth: 1, borderColor: colors.primary },
  secondaryDisabled: { borderColor: colors.border },
  danger: { backgroundColor: colors.danger },
  dangerDisabled: { backgroundColor: colors.border },
  pressed: { opacity: 0.85 },
  label: { ...typography.sectionTitle, textAlign: 'center' },
  labelOnPrimary: { color: colors.onPrimary },
  labelPrimary: { color: colors.primary },
  labelDanger: { color: colors.dangerText },
  labelDisabled: { color: colors.textSecondary },
});
