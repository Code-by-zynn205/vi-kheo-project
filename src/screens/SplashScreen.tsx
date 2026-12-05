import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

/** Hiện từ lúc mở app tới khi đọc xong dữ liệu trên máy; không nút, không hiệu ứng (SplashScreen.md). */
export function SplashScreen() {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.container}>
      <View style={styles.logo}>
        <Icon name="wallet" size={48} color={colors.primary} />
      </View>
      <Text style={styles.name} accessibilityRole="header">
        Ví Khéo
      </Text>
      <Text style={styles.tagline}>Biết hôm nay còn được tiêu bao nhiêu</Text>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.page,
    gap: spacing.sm,
  },
  logo: {
    width: 96,
    height: 96,
    borderRadius: radius.logo,
    backgroundColor: colors.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  name: { ...typography.hero, color: colors.onPrimary, textAlign: 'center' },
  tagline: { ...typography.body, color: colors.primaryLight, textAlign: 'center' },
});
