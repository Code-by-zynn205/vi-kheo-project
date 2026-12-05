import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, shadow, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

interface FabProps {
  label: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

export function Fab({ label, onPress, style }: FabProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.fab, pressed && styles.pressed, style]}
    >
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
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
    elevation: 6,
  },
  pressed: { opacity: 0.85 },
  label: { ...typography.sectionTitle, color: colors.onPrimary, textAlign: 'center' },
});
