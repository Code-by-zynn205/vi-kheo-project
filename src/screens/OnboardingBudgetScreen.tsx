import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmountInput } from '@/components/AmountInput';
import { Button } from '@/components/Button';
import { NumericKeypad } from '@/components/NumericKeypad';
import { Snackbar } from '@/components/Snackbar';
import { useBudgetAmount } from '@/hooks/useBudgetForm';
import { useToday } from '@/hooks/useToday';
import { canSaveAmount } from '@/logic/amountInput';
import { budgetPreview, createMonthlyBudget } from '@/logic/budgetForm';
import { saveOnboardingBudget } from '@/storage/budgets';
import { updateSettings } from '@/storage/settings';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatMonthYear, monthOf } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';

/** OnboardingBudgetScreen (US02): hỏi ngân sách tháng này ngay lần đầu dùng app. Lối vào từ `OnboardingScreen` làm ở US03. */
export function OnboardingBudgetScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const today = useToday();
  const { amount, error, onKey, onClear } = useBudgetAmount();
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  // Khoá đồng bộ chống bấm hai lần trước khi state kịp cập nhật.
  const savingRef = useRef(false);

  // Chưa có giao dịch nào lúc onboarding: xem trước chỉ cần ngày hôm nay và số tiền.
  const preview = budgetPreview({ amount, transactions: [], today });

  const finish = async (saveBudget: boolean) => {
    if (savingRef.current || (saveBudget && !canSaveAmount(amount))) return;
    savingRef.current = true;
    setSaving(true);
    setSaveFailed(false);

    try {
      const now = new Date();
      if (saveBudget) {
        // Tháng của ngân sách lấy tại lúc bấm "Bắt đầu dùng" (Review Focus #2). Ghi ngân sách và
        // `onboardingDoneAt` trong một giao dịch: lỗi thì rollback cả hai (EC-13, B3).
        await saveOnboardingBudget(createMonthlyBudget({ amount, source: 'MANUAL' }, now), now.toISOString());
      } else {
        await updateSettings({ onboardingDoneAt: now.toISOString() });
      }
    } catch {
      // Giữ màn hình và số đã nhập, mở khoá để thử lại.
      savingRef.current = false;
      setSaving(false);
      setSaveFailed(true);
      return;
    }

    // Nút giữ khoá tới khi màn hình được thay thế.
    router.replace('/');
  };

  const onKeyPress: typeof onKey = (key) => {
    if (savingRef.current) return;
    onKey(key);
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
        <Text style={styles.title} accessibilityRole="header">
          Tháng này bạn có bao nhiêu để chi tiêu?
        </Text>
        <Text style={styles.subtitle}>Gồm tiền nhà gửi và tiền làm thêm. Sửa được bất cứ lúc nào.</Text>

        <View style={styles.amountCard}>
          <Text style={styles.amountLabel}>{`Ngân sách tháng ${formatMonthYear(monthOf(today))}`}</Text>
          <AmountInput amount={amount} tone="expense" error={error} focused />
        </View>

        {amount > 0 ? (
          <View style={styles.preview}>
            <Text style={styles.previewLead}>Từ hôm nay, mỗi ngày bạn được tiêu khoảng</Text>
            <Text style={styles.previewAmount}>{formatMoney(preview.dayLimit)}</Text>
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        <Button label="Bắt đầu dùng" onPress={() => finish(true)} disabled={!canSaveAmount(amount) || saving} />
        <Pressable
          onPress={() => finish(false)}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel="Để sau"
          accessibilityState={{ disabled: saving }}
          style={styles.later}
        >
          <Text style={styles.laterLabel}>Để sau</Text>
        </Pressable>
        <NumericKeypad onKey={onKeyPress} onClear={() => !savingRef.current && onClear()} disabled={saving} />
      </View>

      {/* Đặt ở đầu màn hình để không che nút chính và bàn phím số. */}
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
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: spacing.page, paddingTop: spacing.xl, paddingBottom: spacing.lg, gap: spacing.md },
  title: { ...typography.screenTitle, color: colors.textPrimary },
  subtitle: { ...typography.body, color: colors.textSecondary },
  amountCard: {
    marginTop: spacing.sm,
    padding: spacing.card,
    gap: spacing.xs,
    borderRadius: radius.card,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.bgCard,
    ...elevation.md,
  },
  amountLabel: { ...typography.caption, color: colors.textSecondary },
  preview: {
    padding: spacing.card,
    gap: spacing.xs,
    borderRadius: radius.card,
    backgroundColor: colors.primaryLight,
    ...elevation.sm,
  },
  previewLead: { ...typography.body, color: colors.textPrimary },
  previewAmount: { ...typography.screenTitle, color: colors.primary },
  footer: { paddingHorizontal: spacing.page, paddingBottom: spacing.sm, gap: spacing.sm },
  later: { minHeight: spacing.touch, minWidth: spacing.touch, alignItems: 'center', justifyContent: 'center' },
  laterLabel: { ...typography.sectionTitle, color: colors.textSecondary },
});
