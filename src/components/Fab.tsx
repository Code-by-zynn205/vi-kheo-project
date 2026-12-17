import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemeSurfaces, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { GradientBackdrop } from './GradientBackdrop';

interface FabProps {
  label: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

export function Fab({ label, onPress, style }: FabProps) {
  const styles = useThemedStyles(createStyles);
  const surfaces = useThemeSurfaces();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.fab, pressed && styles.pressed, style]}
    >
      <GradientBackdrop stops={surfaces.fab.stops} borderRadius={radius.pill} />
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  fab: {
    minHeight: 56,
    minWidth: spacing.touch,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...elevation.glow(colors.primary),
    elevation: 8,
  },
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.95 }],
  },
  label: { ...typography.sectionTitle, color: colors.onPrimary, textAlign: 'center', zIndex: 1 },
});
