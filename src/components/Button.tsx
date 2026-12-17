import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemeSurfaces, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { GradientBackdrop } from './GradientBackdrop';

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
  const surfaces = useThemeSurfaces();
  const hasGradient = !disabled && (variant === 'primary' || variant === 'danger');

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
      {hasGradient ? (
        <GradientBackdrop
          stops={variant === 'danger' ? surfaces.dangerBtn.stops : surfaces.primaryBtn.stops}
          borderRadius={radius.button}
        />
      ) : null}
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
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  primary: {
    backgroundColor: colors.primary,
    ...elevation.glow(colors.primary),
  },
  primaryDisabled: {
    backgroundColor: colors.border,
    shadowOpacity: 0,
    elevation: 0,
  },
  secondary: {
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.primary,
    ...elevation.sm,
  },
  secondaryDisabled: {
    borderColor: colors.border,
    shadowOpacity: 0,
    elevation: 0,
  },
  danger: {
    backgroundColor: colors.danger,
    ...elevation.glow(colors.danger),
  },
  dangerDisabled: {
    backgroundColor: colors.border,
    shadowOpacity: 0,
    elevation: 0,
  },
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.97 }],
  },
  label: { ...typography.sectionTitle, textAlign: 'center', zIndex: 1 },
  labelOnPrimary: { color: colors.onPrimary },
  labelPrimary: { color: colors.primary },
  labelDanger: { color: colors.dangerText },
  labelDisabled: { color: colors.textSecondary },
});
