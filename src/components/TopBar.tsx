import { Pressable, StyleSheet, Text, View } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemeSurfaces, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { Icon } from './Icon';

interface TopBarProps {
  variant: 'title' | 'back-title' | 'sheet';
  title: string;
  /** Dòng phụ nhỏ dưới tiêu đề (ví dụ dòng ngày trên HomeScreen). */
  subtitle?: string;
  onBack?: () => void;
  onClose?: () => void;
}

export function TopBar({ variant, title, subtitle, onBack, onClose }: TopBarProps) {
  const styles = useThemedStyles(createStyles);
  const surfaces = useThemeSurfaces();
  return (
    <View style={styles.bar}>
      {variant === 'back-title' ? (
        <Pressable
          onPress={onBack}
          style={({ pressed }) => [styles.iconButton, { borderColor: surfaces.cardBorder }, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Icon name="back" />
        </Pressable>
      ) : null}
      <View style={styles.titleBlock}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {variant === 'sheet' ? (
        <Pressable
          onPress={onClose}
          style={({ pressed }) => [styles.iconButton, { borderColor: surfaces.cardBorder }, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Đóng"
        >
          <Icon name="close" />
        </Pressable>
      ) : null}
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  bar: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.page,
    backgroundColor: colors.bgPage,
  },
  titleBlock: { flex: 1, justifyContent: 'center', paddingVertical: spacing.sm },
  title: { ...typography.screenTitle, color: colors.textPrimary },
  subtitle: { ...typography.caption, color: colors.textSecondary },
  iconButton: {
    width: spacing.touch,
    height: spacing.touch,
    borderRadius: radius.pill,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    ...elevation.sm,
  },
  pressed: { opacity: 0.9, transform: [{ scale: 0.94 }] },
});
