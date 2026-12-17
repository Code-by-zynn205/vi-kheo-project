import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { ProgressDots } from '@/components/ProgressDots';
import { Snackbar } from '@/components/Snackbar';
import { updateSettings } from '@/storage/settings';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemeSurfaces, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';
const ILLUSTRATION_SIZE = 180;
const ICON_SIZE = 80;

interface Page {
  key: string;
  icon: IconName;
  title: string;
  description: string;
}

// Chữ nguyên văn `docs/design/screens/OnboardingScreen.md` mục 4.
const PAGES: readonly Page[] = [
  {
    key: 'FastEntry',
    icon: 'bolt',
    title: 'Ghi một khoản chi trong 5 giây',
    description: 'Mở app, gõ số tiền, bấm Lưu. Danh mục Ăn uống được chọn sẵn.',
  },
  {
    key: 'DailyNumber',
    icon: 'target',
    title: 'Luôn biết hôm nay còn được tiêu bao nhiêu',
    description: 'Ví Khéo chia ngân sách tháng thành hạn mức mỗi ngày và tự tính lại sau mỗi khoản chi.',
  },
  {
    key: 'PrivacyOnDevice',
    icon: 'lock',
    title: 'Dữ liệu chỉ nằm trên điện thoại của bạn',
    description: 'Không đăng nhập, không quảng cáo. Gỡ app sẽ mất dữ liệu.',
  },
];

const LAST_PAGE = PAGES.length - 1;

/** OnboardingScreen (US03): 3 trang giới thiệu; "Bỏ qua" ghi `onboardingDoneAt` rồi sang Home, "Bắt đầu" sang hỏi ngân sách. */
export function OnboardingScreen() {
  const colors = useThemeColors();
  const surfaces = useThemeSurfaces();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { width } = useWindowDimensions();
  const listRef = useRef<FlatList<Page>>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [saveFailed, setSaveFailed] = useState(false);

  // Khoá đồng bộ chống bấm "Bỏ qua" hai lần trước khi state kịp cập nhật.
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);

  const skip = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setSaveFailed(false);

    try {
      await updateSettings({ onboardingDoneAt: new Date().toISOString() });
    } catch {
      // Giữ màn hình, mở khoá để thử lại.
      savingRef.current = false;
      setSaving(false);
      setSaveFailed(true);
      return;
    }

    // Nút giữ khoá tới khi màn hình được thay thế.
    router.replace('/');
  };

  const goToPage = (index: number) => {
    setPageIndex(index);
    listRef.current?.scrollToIndex({ index, animated: true });
  };

  const onPrimaryPress = () => {
    if (savingRef.current) return;
    if (pageIndex < LAST_PAGE) {
      goToPage(pageIndex + 1);
      return;
    }
    // replace: stack không còn '/onboarding' nên Back từ Home không quay lại onboarding (BR-120).
    router.replace('/onboarding-budget');
  };

  const onRestorePress = () => {
    if (savingRef.current) return;
    router.push({ pathname: '/backup', params: { from: 'onboarding' } });
  };

  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width <= 0) return;
    const index = Math.round(event.nativeEvent.contentOffset.x / width);
    setPageIndex(Math.min(LAST_PAGE, Math.max(0, index)));
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.topRow}>
        <Pressable
          onPress={skip}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel="Bỏ qua"
          accessibilityState={{ disabled: saving }}
          style={styles.skip}
        >
          <Text style={styles.skipLabel}>Bỏ qua</Text>
        </Pressable>
      </View>

      <FlatList
        ref={listRef}
        data={PAGES}
        keyExtractor={(page) => page.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        onMomentumScrollEnd={onScrollEnd}
        renderItem={({ item }) => (
          <View style={[styles.page, { width }]}>
            <View style={[styles.illustration, { borderColor: surfaces.cardBorder }]}>
              <Icon name={item.icon} size={ICON_SIZE} color={colors.primary} />
            </View>
            <Text style={styles.title} accessibilityRole="header">
              {item.title}
            </Text>
            <Text style={styles.description}>{item.description}</Text>
          </View>
        )}
        style={styles.list}
      />

      <View style={styles.footer}>
        <ProgressDots count={PAGES.length} current={pageIndex} />
        <Button
          label={pageIndex === LAST_PAGE ? 'Bắt đầu' : 'Tiếp tục'}
          onPress={onPrimaryPress}
          style={styles.primaryButton}
        />
        <Button
          label="Khôi phục từ file sao lưu"
          variant="text"
          onPress={onRestorePress}
          disabled={saving}
          style={styles.restoreButton}
        />
      </View>

      {/* Đặt ở đầu màn hình để không che nút chính. */}
      <Snackbar
        key={saveFailed ? 'save-failed' : 'idle'}
        message={SAVE_ERROR_TEXT}
        visible={saveFailed}
        onDismiss={() => setSaveFailed(false)}
        placement="top"
        offset={64}
      />
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  topRow: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: spacing.page },
  skip: {
    minWidth: spacing.touch,
    minHeight: spacing.touch,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipLabel: { ...typography.sectionTitle, color: colors.textSecondary },
  list: { flex: 1 },
  page: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  illustration: {
    width: ILLUSTRATION_SIZE,
    height: ILLUSTRATION_SIZE,
    borderRadius: radius.logo,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    ...elevation.md,
  },
  title: { ...typography.screenTitle, color: colors.textPrimary, textAlign: 'center' },
  description: { ...typography.body, color: colors.textSecondary, textAlign: 'center' },
  footer: { paddingHorizontal: spacing.page, paddingBottom: spacing.lg, gap: spacing.sm },
  primaryButton: { alignSelf: 'stretch' },
  restoreButton: { alignSelf: 'stretch' },
});
