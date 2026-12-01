import Constants from 'expo-constants';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ListRow } from '@/components/ListRow';
import { Snackbar } from '@/components/Snackbar';
import { ToggleRow } from '@/components/ToggleRow';
import { TopBar } from '@/components/TopBar';
import { ensureReminderPermission, getReminderPermissionStatus, syncReminders } from '@/reminder/scheduler';
import { getSettings, updateSettings } from '@/storage/settings';
import { colors } from '@/theme/colors';
import { radius, shadow, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

type PermissionStatus = 'granted' | 'denied' | 'undetermined';

const DENIED_HINT = 'Bạn có thể bật lại trong cài đặt điện thoại';
const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';

/**
 * SettingsScreen: mục "Nhắc nhở" (US05), "Về dữ liệu", "Tiện ích mở rộng" (US15), "Khác" (5 dòng, US10 + US19 + US20) và dòng phiên bản.
 */
export function SettingsScreen() {
  const router = useRouter();
  const { askReminder } = useLocalSearchParams<{ askReminder?: string }>();
  const version = Constants.expoConfig?.version ?? '1.0.0';

  const [loaded, setLoaded] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [permissionStatus, setPermissionStatus] = useState<PermissionStatus>('undetermined');
  // Vừa bị từ chối ở hộp xin quyền: công tắc về tắt nhưng vẫn hiện gợi ý mở cài đặt điện thoại (AC4).
  const [deniedNotice, setDeniedNotice] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [snackbar, setSnackbar] = useState<string | null>(null);

  // Khoá đồng bộ chống bấm nhanh hai lần trước khi state kịp cập nhật.
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const permissionRef = useRef<PermissionStatus | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Đọc lại cài đặt + quyền thông báo của máy. Quyền vừa chuyển 'denied' -> 'granted' (người dùng cấp lại
  // ở cài đặt điện thoại) khi nhắc đang bật: ẩn cảnh báo và hẹn lại lịch 7 ngày (AC11, Review Focus #2).
  const refresh = useCallback(async () => {
    if (busyRef.current) return;
    try {
      const [settings, status] = await Promise.all([getSettings(), getReminderPermissionStatus()]);
      if (!mountedRef.current || busyRef.current) return;
      const previous = permissionRef.current;
      permissionRef.current = status;
      setReminderEnabled(settings.reminderEnabled);
      setPermissionStatus(status);
      if (status === 'granted') setDeniedNotice(false);
      if (settings.reminderEnabled && previous === 'denied' && status === 'granted') {
        void syncReminders().catch(() => {});
      }
    } catch {
      // Không đọc được thì giữ trạng thái đang hiện; không chặn các mục còn lại của màn hình.
    } finally {
      if (mountedRef.current) setLoaded(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  // Lời mời từ Home (askReminder=1): xoá tham số rồi mở ngay hộp giải thích nếu nhắc đang tắt (AC5).
  useEffect(() => {
    if (askReminder !== '1' || !loaded) return;
    router.setParams({ askReminder: undefined });
    if (!reminderEnabled) setConfirmOpen(true);
  }, [askReminder, loaded, reminderEnabled, router]);

  const onToggle = (next: boolean) => {
    if (busyRef.current) return;
    if (next) {
      // Giải thích trước, chỉ gọi hộp xin quyền của hệ điều hành sau khi người dùng đồng ý.
      setConfirmOpen(true);
      return;
    }
    void disableReminder();
  };

  const runLocked = async (task: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await task();
    } catch {
      busyRef.current = false;
      if (mountedRef.current) {
        setSnackbar(SAVE_ERROR_TEXT);
        setBusy(false);
      }
      await refresh();
      return;
    }
    busyRef.current = false;
    if (mountedRef.current) setBusy(false);
  };

  const disableReminder = () =>
    runLocked(async () => {
      await updateSettings({ reminderEnabled: false });
      await syncReminders();
      if (mountedRef.current) setReminderEnabled(false);
    });

  const onConfirmEnable = () => {
    setConfirmOpen(false);
    void runLocked(async () => {
      const result = await ensureReminderPermission();
      if (result === 'granted') {
        await updateSettings({ reminderEnabled: true });
        await syncReminders();
        permissionRef.current = 'granted';
        if (!mountedRef.current) return;
        setReminderEnabled(true);
        setPermissionStatus('granted');
        setDeniedNotice(false);
        return;
      }
      await updateSettings({ reminderEnabled: false });
      permissionRef.current = 'denied';
      if (!mountedRef.current) return;
      setReminderEnabled(false);
      setPermissionStatus('denied');
      setDeniedNotice(true);
      setSnackbar(DENIED_HINT);
    });
  };

  const openPhoneSettings = () => {
    void Linking.openSettings().catch(() => {});
  };

  const showBlockedCard = permissionStatus === 'denied' && (reminderEnabled || deniedNotice);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <TopBar variant="back-title" title="Cài đặt" onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Nhắc nhở
        </Text>
        <View style={[styles.card, styles.reminderCard]}>
          <ToggleRow
            label="Nhắc ghi chép mỗi tối"
            description="Khoảng 21:00, chỉ nhắc khi hôm nay bạn chưa ghi khoản nào"
            value={reminderEnabled}
            onValueChange={onToggle}
            disabled={busy}
            testID="reminder-toggle"
          />
        </View>
        {showBlockedCard ? (
          <View style={styles.warning} accessibilityRole="alert">
            <Text style={styles.warningText}>Điện thoại đang chặn thông báo của Ví Khéo</Text>
            <Pressable
              onPress={openPhoneSettings}
              style={styles.warningAction}
              accessibilityRole="button"
              accessibilityLabel="Mở cài đặt điện thoại"
            >
              <Text style={styles.warningActionLabel}>Mở cài đặt điện thoại</Text>
            </Pressable>
          </View>
        ) : null}

        <Text style={[styles.sectionTitle, styles.dataTitle]} accessibilityRole="header">
          Về dữ liệu
        </Text>
        <Text style={styles.body}>Dữ liệu chỉ lưu trên điện thoại này. Gỡ app sẽ mất toàn bộ dữ liệu.</Text>

        <Text style={[styles.caption, styles.otherTitle]} accessibilityRole="header">
          Tiện ích mở rộng
        </Text>
        <View style={styles.card}>
          <ListRow label="Chia tiền nhóm" onPress={() => router.push('/groups')} />
          <View style={styles.divider} />
          <ListRow label="Vay mượn bạn bè" onPress={() => router.push('/debts')} />
        </View>

        <Text style={[styles.caption, styles.otherTitle]} accessibilityRole="header">
          Khác
        </Text>
        <View style={styles.card}>
          <ListRow label="Thông tin dùng thử" onPress={() => router.push('/trial-info')} />
          <View style={styles.divider} />
          <ListRow label="Quyền riêng tư" onPress={() => router.push('/privacy')} />
          <View style={styles.divider} />
          <ListRow label="Giới thiệu" onPress={() => router.push('/about')} />
          <View style={styles.divider} />
          <ListRow label="Sao lưu & khôi phục" onPress={() => router.push('/backup')} />
          <View style={styles.divider} />
          <ListRow label="Xoá toàn bộ dữ liệu" tone="danger" onPress={() => router.push('/delete-all-data')} />
        </View>

        <Text style={[styles.caption, styles.version]}>Phiên bản {version}</Text>
      </ScrollView>

      <Snackbar message={snackbar ?? ''} visible={snackbar !== null} onDismiss={() => setSnackbar(null)} />

      <ConfirmDialog
        visible={confirmOpen}
        title="Bật nhắc ghi chép?"
        message="Ví Khéo sẽ gửi 1 thông báo vào buổi tối để bạn nhớ ghi các khoản đã tiêu. Không quảng cáo."
        confirmLabel="Bật nhắc"
        confirmVariant="primary"
        cancelLabel="Để sau"
        onConfirm={onConfirmEnable}
        onCancel={() => setConfirmOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  content: { paddingHorizontal: spacing.page, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  sectionTitle: { ...typography.sectionTitle, color: colors.textPrimary },
  body: { ...typography.body, color: colors.textSecondary, marginTop: spacing.sm },
  caption: { ...typography.caption, color: colors.textSecondary },
  dataTitle: { marginTop: spacing.xl },
  otherTitle: { marginTop: spacing.xl, marginBottom: spacing.sm },
  card: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.card,
    paddingHorizontal: spacing.card,
    ...shadow,
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  reminderCard: { marginTop: spacing.sm },
  warning: {
    marginTop: spacing.sm,
    padding: spacing.card,
    gap: spacing.xs,
    borderRadius: radius.control,
    backgroundColor: colors.warningLight,
  },
  warningText: { ...typography.body, color: colors.warningText },
  warningAction: {
    minHeight: spacing.touch,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  warningActionLabel: { ...typography.body, fontWeight: '600', color: colors.warningText, textDecorationLine: 'underline' },
  version: { marginTop: spacing.xl, textAlign: 'center' },
});
