import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmountInput } from '@/components/AmountInput';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { NumericKeypad } from '@/components/NumericKeypad';
import { Snackbar } from '@/components/Snackbar';
import { TopBar } from '@/components/TopBar';
import { useBudgetAmount, useBudgetData } from '@/hooks/useBudgetForm';
import { useToday } from '@/hooks/useToday';
import { canSaveAmount } from '@/logic/amountInput';
import { budgetPreview, budgetSource, createMonthlyBudget } from '@/logic/budgetForm';
import { setBudget } from '@/storage/budgets';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatMonthYear, monthOf } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';
const SAVED_TEXT = 'Đã cập nhật ngân sách';

/** BudgetScreen (US02): đặt hoặc sửa ngân sách tháng này, mở từ tab `Ngân sách` hoặc nút ở Home (`from=home`). */
export function BudgetScreen() {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const today = useToday();
  const month = monthOf(today);
  const data = useBudgetData(today);
  const { amount, setAmount, error, onKey, onClear } = useBudgetAmount();

  const [usedSuggestion, setUsedSuggestion] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  // Nơi mở màn hình: nhớ lại rồi xoá tham số để lần bấm tab sau không còn `from=home`.
  const [openedFromHome, setOpenedFromHome] = useState(false);

  // Khoá đồng bộ chống bấm "Cập nhật ngân sách" hai lần trước khi state kịp cập nhật.
  const savingRef = useRef(false);
  // Tháng đã đổ dữ liệu vào ô số tiền; đọc lại khi lấy focus không được ghi đè số người dùng đang gõ.
  const filledMonth = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (from === 'home') {
      setOpenedFromHome(true);
      router.setParams({ from: undefined });
    }
  }, [from, router]);

  useFocusEffect(
    useCallback(
      () => () => {
        // Rời màn hình: mở khoá nút và quên nơi mở (lần sau có thể mở từ tab).
        savingRef.current = false;
        setSaving(false);
        setOpenedFromHome(false);
      },
      [],
    ),
  );

  const current = data.status === 'ok' ? data.current : null;
  const previous = data.status === 'ok' ? data.previous : null;

  // Đã có ngân sách tháng này thì ô hiện số hiện tại (sửa được); tháng mới thì điền lại từ đầu.
  useEffect(() => {
    if (data.status !== 'ok' || filledMonth.current === data.month) return;
    filledMonth.current = data.month;
    setAmount(data.current?.amount ?? 0);
    setUsedSuggestion(false);
  }, [data, setAmount]);

  const preview = budgetPreview({
    amount,
    transactions: data.status === 'ok' ? data.transactions : [],
    today,
  });

  const showSuggestion = data.status === 'ok' && current === null && previous !== null;
  const showWarning = amount > 0 && amount < preview.spentThisMonth;

  const onKeyPress: typeof onKey = (key) => {
    if (savingRef.current) return;
    onKey(key);
  };

  const onUseSuggestion = () => {
    if (savingRef.current || previous === null) return;
    // Chỉ điền số vào ô; chưa lưu cho tới khi bấm "Cập nhật ngân sách" (BR-22).
    setAmount(previous.amount);
    setUsedSuggestion(true);
  };

  const onSave = async () => {
    if (savingRef.current || !canSaveAmount(amount)) return;
    savingRef.current = true;
    setSaving(true);
    setSaveFailed(false);
    setSaved(false);

    try {
      // Tháng của ngân sách lấy tại lúc bấm lưu, không phải lúc mở màn (Review Focus #2).
      const now = new Date();
      const source = budgetSource(amount, previous?.amount ?? null, usedSuggestion);
      const budget = createMonthlyBudget({ amount, source }, now);
      await setBudget(budget);

      if (openedFromHome) {
        setOpenedFromHome(false);
        router.navigate({ pathname: '/', params: { budgetSaved: '1' } });
      } else {
        if (budget.month === month) data.setCurrent(budget);
        else data.reload();
        setSaved(true);
      }
    } catch {
      // Giữ nguyên số đã nhập để thử lại.
      setSaveFailed(true);
    }
    savingRef.current = false;
    setSaving(false);
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TopBar variant="title" title={`Ngân sách tháng ${formatMonthYear(month)}`} />

      {data.status === 'error' ? (
        <EmptyState message="Không tải được dữ liệu. Thử mở lại app." actionLabel="Thử lại" onAction={data.reload} />
      ) : data.status === 'ok' ? (
        <>
          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
            {showSuggestion && previous !== null ? (
              <View style={styles.suggestion}>
                <Text style={styles.suggestionText}>{`Tháng trước bạn đặt ${formatMoney(previous.amount)}`}</Text>
                <Button label="Dùng lại số này" variant="secondary" onPress={onUseSuggestion} disabled={saving} />
              </View>
            ) : null}

            <AmountInput amount={amount} tone="expense" error={error} focused />

            {amount > 0 ? (
              <View style={styles.preview}>
                <Text style={styles.previewText}>
                  {`Từ hôm nay đến hết tháng, mỗi ngày bạn được tiêu khoảng ${formatMoney(preview.dayLimit)}.`}
                </Text>
                <Text style={styles.previewSub}>
                  {`Đã chi tháng này: ${formatMoney(preview.spentThisMonth)} · Còn ${preview.daysLeft} ngày`}
                </Text>
              </View>
            ) : null}

            {showWarning ? (
              <Text style={styles.warning} accessibilityLiveRegion="polite">
                {`Ngân sách thấp hơn số bạn đã chi tháng này (${formatMoney(preview.spentThisMonth)})`}
              </Text>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            <Button label="Cập nhật ngân sách" onPress={onSave} disabled={!canSaveAmount(amount) || saving} />
            <NumericKeypad onKey={onKeyPress} onClear={() => !savingRef.current && onClear()} disabled={saving} />
          </View>
        </>
      ) : null}

      {/* Đặt ở đầu màn hình để không che nút chính và bàn phím số. */}
      <Snackbar message={SAVED_TEXT} visible={saved} onDismiss={() => setSaved(false)} placement="top" offset={64} />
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: spacing.page, paddingBottom: spacing.lg, gap: spacing.lg },
  suggestion: {
    padding: spacing.card,
    gap: spacing.md,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
  },
  suggestionText: { ...typography.body, color: colors.textPrimary },
  preview: {
    padding: spacing.card,
    gap: spacing.xs,
    borderRadius: radius.card,
    backgroundColor: colors.primaryLight,
  },
  previewText: { ...typography.sectionTitle, color: colors.textPrimary },
  previewSub: { ...typography.caption, color: colors.textSecondary },
  warning: { ...typography.body, color: colors.warningText },
  footer: { paddingHorizontal: spacing.page, paddingBottom: spacing.sm, gap: spacing.sm },
});
