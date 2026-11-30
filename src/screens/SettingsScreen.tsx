import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ListRow } from '@/components/ListRow';
import { TopBar } from '@/components/TopBar';
import { colors } from '@/theme/colors';
import { radius, shadow, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

/**
 * SettingsScreen – chỉ phần khung của US19: "Về dữ liệu", "Khác" (đúng 1 dòng) và dòng phiên bản.
 * "Nhắc nhở" (US05) và 3 dòng còn lại của "Khác" (US20) chưa dựng.
 */
export function SettingsScreen() {
  const router = useRouter();
  const version = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <TopBar variant="back-title" title="Cài đặt" onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Về dữ liệu
        </Text>
        <Text style={styles.body}>Dữ liệu chỉ lưu trên điện thoại này. Gỡ app sẽ mất toàn bộ dữ liệu.</Text>

        <Text style={[styles.caption, styles.otherTitle]} accessibilityRole="header">
          Khác
        </Text>
        <View style={styles.card}>
          <ListRow label="Thông tin dùng thử" onPress={() => router.push('/trial-info')} />
        </View>

        <Text style={[styles.caption, styles.version]}>Phiên bản {version}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  content: { paddingHorizontal: spacing.page, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  sectionTitle: { ...typography.sectionTitle, color: colors.textPrimary },
  body: { ...typography.body, color: colors.textSecondary, marginTop: spacing.sm },
  caption: { ...typography.caption, color: colors.textSecondary },
  otherTitle: { marginTop: spacing.xl, marginBottom: spacing.sm },
  card: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.card,
    paddingHorizontal: spacing.card,
    ...shadow,
  },
  version: { marginTop: spacing.xl, textAlign: 'center' },
});
