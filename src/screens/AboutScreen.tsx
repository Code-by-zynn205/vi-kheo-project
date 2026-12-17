import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '@/components/Icon';
import { TopBar } from '@/components/TopBar';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

const LOGO_SIZE = 72;

const INFO_ROWS = [
  { label: 'Nhóm', value: 'Messi – 10 thành viên' },
  { label: 'Môn học', value: 'Quản lý dự án Agile/Scrum' },
  { label: 'Giảng viên', value: 'Nguyễn Thanh Yên Tùng' },
] as const;

/** AboutScreen (US20): logo, tên, phiên bản, mô tả app và thông tin nhóm. */
export function AboutScreen() {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const version = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <TopBar variant="back-title" title="Giới thiệu" onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.logo}>
            <Icon name="wallet" size={36} color={colors.onPrimary} />
          </View>
          <Text style={styles.name}>Ví Khéo</Text>
          <Text style={styles.caption}>{`Phiên bản ${version}`}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.body}>
            App quản lý chi tiêu tối giản cho sinh viên: ghi một khoản chi trong dưới 5 giây và luôn biết hôm nay còn được
            tiêu bao nhiêu.
          </Text>
        </View>

        <View style={styles.card}>
          {INFO_ROWS.map((row, index) => (
            <View key={row.label}>
              {index > 0 ? <View style={styles.divider} /> : null}
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>{row.label}</Text>
                <Text style={styles.infoValue}>{row.value}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  content: { paddingHorizontal: spacing.page, paddingTop: spacing.sm, paddingBottom: spacing.xl, gap: spacing.lg },
  header: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.lg },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    borderRadius: radius.card,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
    ...elevation.md,
  },
  name: { ...typography.screenTitle, color: colors.textPrimary },
  caption: { ...typography.caption, color: colors.textSecondary },
  card: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.card,
    paddingHorizontal: spacing.card,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    ...elevation.sm,
  },
  body: { ...typography.body, color: colors.textPrimary, paddingVertical: spacing.sm },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  infoRow: {
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  infoLabel: { ...typography.body, color: colors.textSecondary, flexShrink: 1 },
  infoValue: { ...typography.body, color: colors.textPrimary, textAlign: 'right', flex: 1 },
});
