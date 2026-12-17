import { StyleSheet, Text, View } from 'react-native';
import { GradientBackdrop } from '@/components/GradientBackdrop';
import { Icon } from '@/components/Icon';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemeSurfaces, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

/** Hiện từ lúc mở app tới khi đọc xong dữ liệu trên máy; không nút, không hiệu ứng (SplashScreen.md). */
export function SplashScreen() {
  const colors = useThemeColors();
  const surfaces = useThemeSurfaces();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={[styles.container, { backgroundColor: surfaces.splash.base }]}>
      <GradientBackdrop
        stops={surfaces.splash.stops}
        withOrbs
        orbColorA={surfaces.heroOrbPrimary}
        orbColorB={surfaces.heroOrbSecondary}
      />
      <View style={[styles.logo, { borderColor: surfaces.specularBorder }]}>
        <Icon name="wallet" size={48} color={colors.primary} />
      </View>
      <Text style={[styles.name, { color: surfaces.onHero }]} accessibilityRole="header">
        Ví Khéo
      </Text>
      <Text style={[styles.tagline, { color: surfaces.onHeroMuted }]}>
        Biết hôm nay còn được tiêu bao nhiêu
      </Text>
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
    position: 'relative',
  },
  logo: {
    width: 96,
    height: 96,
    borderRadius: radius.logo,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
    zIndex: 1,
    ...elevation.lg,
  },
  name: { ...typography.hero, color: colors.onPrimary, textAlign: 'center', zIndex: 1 },
  tagline: { ...typography.body, color: colors.primaryLight, textAlign: 'center', zIndex: 1 },
});
