import { usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Snackbar } from '@/components/Snackbar';
import { TextField } from '@/components/TextField';
import { TopBar } from '@/components/TopBar';
import { useBootstrap } from '@/hooks/BootstrapContext';
import { isDeleteConfirmValid } from '@/logic/deleteConfirm';
import { syncReminders } from '@/reminder/scheduler';
import { deleteAllData } from '@/storage/reset';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

const DELETE_ERROR_TEXT = 'Chưa xoá được dữ liệu. Thử lại.';

/**
 * DeleteAllDataScreen (US20, BR-129): gõ XOÁ rồi xoá toàn bộ dữ liệu, không hoàn tác.
 * Xoá xong: hẹn lại lịch nhắc (đã tắt), về onboarding và khởi tạo lại app.
 */
export function DeleteAllDataScreen() {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const bootstrap = useBootstrap();

  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  // `key` tăng dần để mỗi lần thử lại gặp lỗi, Snackbar lại hiện đủ 8 giây.
  const [errorKey, setErrorKey] = useState(0);
  const [errorVisible, setErrorVisible] = useState(false);

  // Khoá đồng bộ: hai cú bấm cùng một tick chỉ gọi deleteAllData() đúng một lần.
  const deletingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Chặn nút Back hệ thống trong lúc đang xoá; gọi lại giá trị trả về để gỡ chặn trước khi điều hướng đi.
  const disablePrevention = usePreventRemove(deleting, () => {});

  const onBack = () => {
    if (deletingRef.current) return;
    router.back();
  };

  const onDelete = async () => {
    if (deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    setErrorVisible(false);

    try {
      await deleteAllData();
    } catch {
      deletingRef.current = false;
      if (mountedRef.current) {
        setDeleting(false);
        setErrorKey((key) => key + 1);
        setErrorVisible(true);
      }
      return;
    }

    // Dữ liệu đã xoá: huỷ lịch nhắc cũ là cố gắng tối đa, lỗi ở đây không được chặn việc quay về onboarding.
    try {
      await syncReminders();
    } catch {
      // bỏ qua
    }

    disablePrevention();
    if (typeof router.dismissAll === 'function') router.dismissAll();
    router.replace('/onboarding');
    bootstrap.retry();
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <TopBar variant="back-title" title="Xoá toàn bộ dữ liệu" onBack={onBack} />

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.warning} accessibilityRole="alert">
            <View style={styles.warningHeader}>
              <Icon name="warning" color={colors.dangerText} />
              <Text style={styles.warningTitle}>Thao tác này không hoàn tác được</Text>
            </View>
            <Text style={styles.warningBody}>
              Mọi khoản chi, khoản thu, ngân sách và cài đặt sẽ bị xoá khỏi điện thoại này.
            </Text>
          </View>

          <TextField
            label="Gõ XOÁ để xác nhận"
            helperText="Gõ chữ in hoa XOÁ (hoặc XOA không dấu)"
            value={confirmText}
            onChangeText={setConfirmText}
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!deleting}
            testID="delete-confirm-input"
          />

          <Button
            label="Xoá toàn bộ dữ liệu"
            variant="danger"
            onPress={() => void onDelete()}
            disabled={!isDeleteConfirmValid(confirmText) || deleting}
          />
        </ScrollView>
      </KeyboardAvoidingView>

      <Snackbar
        key={errorKey}
        message={DELETE_ERROR_TEXT}
        visible={errorVisible}
        placement="top"
        onDismiss={() => setErrorVisible(false)}
      />
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.page, paddingTop: spacing.sm, paddingBottom: spacing.xl, gap: spacing.lg },
  warning: {
    padding: spacing.card,
    gap: spacing.sm,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: colors.warningLight,
    ...elevation.sm,
  },
  warningHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  warningTitle: { ...typography.sectionTitle, color: colors.dangerText, flex: 1 },
  warningBody: { ...typography.body, color: colors.textPrimary },
});
