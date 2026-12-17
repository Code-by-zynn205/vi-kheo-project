import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TopBar } from '@/components/TopBar';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

const SECTIONS = [
  {
    title: 'Dữ liệu lưu ở đâu',
    body: 'Mọi khoản chi, khoản thu, ngân sách chỉ lưu trên điện thoại này. Ví Khéo không có máy chủ, không gửi dữ liệu đi đâu.',
  },
  {
    title: 'Ví Khéo không thu',
    body: 'Họ tên, số điện thoại, email, vị trí, danh bạ. Không có quảng cáo.',
  },
  {
    title: 'Khi bạn tham gia dùng thử',
    body: 'Nhóm chỉ hỏi số ngày bạn có ghi chép, xem ở màn Thông tin dùng thử. Không hỏi số tiền hay nội dung khoản chi.',
  },
  {
    title: 'Gỡ app',
    body: 'Gỡ app sẽ xoá toàn bộ dữ liệu và không khôi phục được.',
  },
] as const;

/** PrivacyScreen (US20): 4 thẻ chữ tĩnh về quyền riêng tư. */
export function PrivacyScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <TopBar variant="back-title" title="Quyền riêng tư" onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.content}>
        {SECTIONS.map((section) => (
          <View key={section.title} style={styles.card}>
            <Text style={styles.cardTitle} accessibilityRole="header">
              {section.title}
            </Text>
            <Text style={styles.cardBody}>{section.body}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  content: { paddingHorizontal: spacing.page, paddingTop: spacing.sm, paddingBottom: spacing.xl, gap: spacing.md },
  card: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.card,
    padding: spacing.card,
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    ...elevation.sm,
  },
  cardTitle: { ...typography.sectionTitle, color: colors.textPrimary },
  cardBody: { ...typography.body, color: colors.textSecondary },
});
