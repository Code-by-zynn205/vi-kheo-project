import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AllocationBar } from '@/components/AllocationBar';
import { AmountInput } from '@/components/AmountInput';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { ListRow } from '@/components/ListRow';
import { NumericKeypad } from '@/components/NumericKeypad';
import { Snackbar } from '@/components/Snackbar';
import { ToggleRow } from '@/components/ToggleRow';
import { TopBar } from '@/components/TopBar';
import { useBudgetAmount, useBudgetData } from '@/hooks/useBudgetForm';
import { useToday } from '@/hooks/useToday';
import { canSaveAmount } from '@/logic/amountInput';
import { budgetPreview, budgetSource, createMonthlyBudget } from '@/logic/budgetForm';
import { setBudget } from '@/storage/budgets';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemeSurfaces, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatMonthYear, monthOf } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';
const SAVED_TEXT = 'Đã cập nhật ngân sách';

/** BudgetScreen (US02): đặt hoặc sửa ngân sách tháng này, mở từ tab `Ngân sách` hoặc nút ở Home (`from=home`). */
export function BudgetScreen() {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const surfaces = useThemeSurfaces();
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const today = useToday();
  const month = monthOf(today);
  const data = useBudgetData(today);
  const { amount, setAmount, error, onKey, onClear } = useBudgetAmount();

  const [usedSuggestion, setUsedSuggestion] = useState(false);
  // US09b: công tắc "Dành sẵn"; chỉ gửi lên khi người dùng đã chạm vào (giữ nguyên giá trị đã lưu nếu không).
  const [reserveFixedCosts, setReserveFixedCosts] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  // Nơi mở màn hình: nhớ lại rồi xoá tham số để lần bấm tab sau không còn `from=home`.
  const [openedFromHome, setOpenedFromHome] = useState(false);

  // Khoá đồng bộ chống bấm "Cập nhật ngân sách" hai lần trước khi state kịp cập nhật.
  const savingRef = useRef(false);
  // Tháng đã đổ dữ liệu vào ô số tiền; đọc lại khi lấy focus không được ghi đè số người dùng đang gõ.
  const filledMonth = useRef<string | undefined>(undefined);
  // Người dùng đã gõ phím hoặc bấm "Dùng lại số này": bản nháp phải sống sót qua lúc sang tháng (B1).
  const dirty = useRef(false);
  const reserveTouched = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (from === 'home') {
      setOpenedFromHome(true);
      router.setParams({ from: undefined });
    }
  }, [from, router]);

  useFocusEffect(
    useCallback(
      () => () => {
        // Rời màn hình: quên nơi mở (lần sau có thể mở từ tab) và bỏ bản nháp nếu không có lần lưu đang chờ.
        // Không mở khoá nút lưu ở đây: chỉ chính lần lưu đang chờ mới được mở khoá (B2).
        setOpenedFromHome(false);
        if (!savingRef.current) dirty.current = false;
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
    if (!reserveTouched.current) setReserveFixedCosts(Boolean(data.current?.reserveFixedCosts));
    // Sang tháng mới khi đang gõ dở thì giữ nguyên số đang gõ, không ghi đè bằng ngân sách đã lưu.
    if (dirty.current) return;
    setAmount(data.current?.amount ?? 0);
    setUsedSuggestion(false);
  }, [data, setAmount]);

  const reservedFixed = data.status === 'ok' ? data.reservedFixed : { total: 0, count: 0 };
  // US11: góp/rút và phần dành sẵn của mục tiêu (0 khi chưa có mục tiêu nên công thức cũ giữ nguyên).
  const goalImpact = data.status === 'ok' ? data.goalImpact : 0;
  const preview = budgetPreview({
    amount,
    transactions: data.status === 'ok' ? data.transactions : [],
    today,
    reservedAmount: (reserveFixedCosts ? reservedFixed.total : 0) + goalImpact,
  });

  const showSuggestion = data.status === 'ok' && current === null && previous !== null;
  const showWarning = amount > 0 && amount < preview.spentThisMonth;

  const onKeyPress: typeof onKey = (key) => {
    if (savingRef.current) return;
    dirty.current = true;
    onKey(key);
  };

  const onUseSuggestion = () => {
    if (savingRef.current || previous === null) return;
    // Chỉ điền số vào ô; chưa lưu cho tới khi bấm "Cập nhật ngân sách" (BR-22).
    dirty.current = true;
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
      const budget = createMonthlyBudget(
        { amount, source, ...(reserveTouched.current ? { reserveFixedCosts } : {}) },
        now,
      );
      await setBudget(budget);

      // Cập nhật ngay trạng thái "đã có ngân sách" (ẩn thẻ gợi ý) dù về Home hay ở lại.
      if (budget.month === month) data.setCurrent(budget);
      else data.reload();
      dirty.current = false;
      reserveTouched.current = false;

      if (openedFromHome) {
        setOpenedFromHome(false);
        router.navigate({ pathname: '/', params: { budgetSaved: '1' } });
      } else {
        setSaved(true);
      }
    } catch {
      // Giữ nguyên số đã nhập để thử lại.
      if (mounted.current) setSaveFailed(true);
    } finally {
      // Chỉ lần lưu này mới mở khoá nút (đổi tab giữa chừng không được mở khoá, B2).
      savingRef.current = false;
      if (mounted.current) setSaving(false);
    }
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
              <View style={[styles.suggestion, { borderColor: surfaces.cardBorder }]}>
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
                <AllocationBar
                  segments={[
                    { key: 'spent', label: 'Đã chi', amount: preview.spentThisMonth, color: colors.danger },
                    {
                      key: 'reserved',
                      label: 'Dành sẵn',
                      amount: (reserveFixedCosts ? reservedFixed.total : 0) + Math.max(0, goalImpact),
                      color: colors.warning,
                    },
                    {
                      key: 'remaining',
                      label: 'Còn lại',
                      amount: Math.max(
                        0,
                        amount -
                          preview.spentThisMonth -
                          (reserveFixedCosts ? reservedFixed.total : 0) -
                          Math.max(0, goalImpact),
                      ),
                      color: colors.success,
                    },
                  ]}
                />
              </View>
            ) : null}

            {showWarning ? (
              <Text style={styles.warning} accessibilityLiveRegion="polite">
                {`Ngân sách thấp hơn số bạn đã chi tháng này (${formatMoney(preview.spentThisMonth)})`}
              </Text>
            ) : null}

            <View style={styles.reserve}>
              <ToggleRow
                label="Dành sẵn cho khoản cố định tháng này"
                value={reserveFixedCosts}
                onValueChange={(next) => {
                  if (savingRef.current) return;
                  reserveTouched.current = true;
                  setReserveFixedCosts(next);
                }}
                disabled={saving}
              />
              {reserveFixedCosts ? (
                <Text style={styles.reserveSummary}>
                  {`Đang dành sẵn ${formatMoney(reservedFixed.total)} cho ${reservedFixed.count} khoản cố định chưa chi`}
                </Text>
              ) : null}
            </View>

            <ListRow label="Ví của tôi" onPress={() => router.push('/wallets')} />
            <ListRow label="Khoản định kỳ" onPress={() => router.push('/recurring')} />
            <ListRow label="Mục tiêu tiết kiệm" onPress={() => router.push('/goals')} />
            <ListRow label="Hạn mức theo danh mục" onPress={() => router.push('/category-budgets')} />
            <ListRow label="Quản lý danh mục" onPress={() => router.push('/categories')} />
          </ScrollView>

          <View style={styles.footer}>
            <Button label="Cập nhật ngân sách" onPress={onSave} disabled={!canSaveAmount(amount) || saving} />
            <NumericKeypad onKey={onKeyPress} onClear={() => {
                if (savingRef.current) return;
                dirty.current = true;
                onClear();
              }} disabled={saving} />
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

const createStyles = (colors: ThemeColors) => StyleSheet.create({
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
    ...elevation.sm,
  },
  suggestionText: { ...typography.body, color: colors.textPrimary },
  preview: {
    padding: spacing.card,
    gap: spacing.xs,
    borderRadius: radius.card,
    backgroundColor: colors.primaryLight,
    ...elevation.sm,
  },
  previewText: { ...typography.sectionTitle, color: colors.textPrimary },
  previewSub: { ...typography.caption, color: colors.textSecondary },
  warning: { ...typography.body, color: colors.warningText },
  reserve: { gap: spacing.xs },
  reserveSummary: { ...typography.caption, color: colors.textSecondary },
  footer: { paddingHorizontal: spacing.page, paddingBottom: spacing.sm, gap: spacing.sm },
});
