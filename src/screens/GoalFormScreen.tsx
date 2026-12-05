import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmountInput } from '@/components/AmountInput';
import { Button } from '@/components/Button';
import { CalendarSheet } from '@/components/CalendarSheet';
import { useGoalAmount } from '@/components/ContributeSheet';
import { EmptyState } from '@/components/EmptyState';
import { NumericKeypad } from '@/components/NumericKeypad';
import { Snackbar } from '@/components/Snackbar';
import { TextField } from '@/components/TextField';
import { ToggleRow } from '@/components/ToggleRow';
import { TopBar } from '@/components/TopBar';
import { useToday } from '@/hooks/useToday';
import {
  computeRequiredMonthly,
  computeSavedAmount,
  MAX_GOAL_AMOUNT,
  MAX_GOAL_NAME_LENGTH,
  MIN_GOAL_AMOUNT,
  monthsRemaining,
} from '@/logic/savingsGoal';
import { createGoal, getGoal, listGoalContributions, updateGoal } from '@/storage/goals';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { addDays, formatFullDate } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';
const TARGET_DATE_ERROR_TEXT = 'Hạn mục tiêu phải sau hôm nay';
const LOAD_ERROR_TEXT = 'Không tải được dữ liệu. Thử lại.';
const NAME_ERROR_TEXT = `Tên mục tiêu tối đa ${MAX_GOAL_NAME_LENGTH} ký tự`;
const MIN_AMOUNT_TEXT = `Số tiền tối thiểu ${formatMoney(MIN_GOAL_AMOUNT)}`;
// Hạn xa nhất chọn được trên lịch: 30 năm kể từ hôm nay.
const MAX_DATE_YEARS = 30;

/** GoalFormScreen (US11, M10): tạo mục tiêu mới, hoặc sửa khi có `params.id`. */
export function GoalFormScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const today = useToday();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = typeof id === 'string' && id.length > 0;

  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>(editing ? 'loading' : 'ready');
  const [name, setName] = useState('');
  const { amount, setAmount, error: amountError, onKey, onClear } = useGoalAmount();
  const [targetDate, setTargetDate] = useState<string | null>(null);
  // Hạn đã lưu (khi sửa): giữ hạn cũ đã quá hạn vẫn hợp lệ, khớp storage/goals.ts.
  const [initialTargetDate, setInitialTargetDate] = useState<string | null>(null);
  const [reserveMonthly, setReserveMonthly] = useState(false);
  // Số đã góp (khi sửa), để tính phần còn thiếu cho dự kiến cần góp mỗi tháng.
  const [savedAmount, setSavedAmount] = useState(0);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saveErrorText, setSaveErrorText] = useState(SAVE_ERROR_TEXT);

  // Khoá đồng bộ chống bấm "Lưu mục tiêu" hai lần trước khi state kịp cập nhật.
  const busyRef = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const loadGoal = useCallback(() => {
    if (!editing || typeof id !== 'string') return;
    setLoadState('loading');
    void (async () => {
      try {
        const goal = await getGoal(id);
        if (!mounted.current) return;
        if (goal === null || goal.status === 'CANCELLED') {
          setLoadState('error');
          return;
        }
        const contributions = await listGoalContributions(id);
        if (!mounted.current) return;
        setName(goal.name);
        setAmount(goal.targetAmount);
        setTargetDate(goal.targetDate);
        setInitialTargetDate(goal.targetDate);
        setReserveMonthly(goal.reserveMonthly);
        setSavedAmount(computeSavedAmount(contributions ?? []));
        setLoadState('ready');
      } catch {
        if (mounted.current) setLoadState('error');
      }
    })();
  }, [editing, id, setAmount]);

  useEffect(() => {
    loadGoal();
  }, [loadGoal]);

  const trimmedName = name.trim();
  const nameTooLong = trimmedName.length > MAX_GOAL_NAME_LENGTH;
  const amountValid = amount >= MIN_GOAL_AMOUNT && amount <= MAX_GOAL_AMOUNT;
  // Hạn có thể trở thành quá hạn nếu màn hình mở qua nửa đêm (today đổi): kiểm lại theo today hiện tại.
  const targetDateInvalid =
    targetDate !== null && (editing ? targetDate !== initialTargetDate && targetDate <= today : targetDate <= today);
  const canSave = trimmedName.length >= 1 && !nameTooLong && amountValid && !targetDateInvalid && !saving;

  const requiredMonthly =
    targetDate !== null && amount > 0
      ? computeRequiredMonthly(Math.max(0, amount - savedAmount), monthsRemaining(today, targetDate))
      : null;
  const reserveDescription =
    targetDate === null
      ? 'Chọn hạn mục tiêu để bật'
      : requiredMonthly === null
        ? undefined
        : `Dự kiến cần góp ${formatMoney(requiredMonthly)}/tháng`;

  const tomorrow = addDays(today, 1);
  const maxDate = `${Number(today.slice(0, 4)) + MAX_DATE_YEARS}-12-31`;

  const onSave = async () => {
    if (busyRef.current || !canSave) return;
    busyRef.current = true;
    setSaving(true);
    setSaveFailed(false);
    try {
      const fields = { name: trimmedName, targetAmount: amount, targetDate, reserveMonthly: targetDate !== null && reserveMonthly };
      if (editing && typeof id === 'string') await updateGoal(id, fields, today);
      else await createGoal(fields, today);
      router.back();
    } catch (error) {
      // Giữ nguyên dữ liệu đã nhập để thử lại.
      busyRef.current = false;
      if (mounted.current) {
        const failure = error as { code?: unknown; message?: unknown } | null;
        const invalidMessage =
          failure?.code === 'ERR_GOAL_INVALID' && typeof failure.message === 'string' && failure.message !== ''
            ? failure.message
            : null;
        setSaveErrorText(invalidMessage ?? SAVE_ERROR_TEXT);
        setSaving(false);
        setSaveFailed(true);
      }
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <TopBar variant="back-title" title={editing ? 'Sửa mục tiêu' : 'Tạo mục tiêu mới'} onBack={() => router.back()} />

      {loadState === 'error' ? (
        <EmptyState message={LOAD_ERROR_TEXT} actionLabel="Thử lại" onAction={loadGoal} />
      ) : loadState === 'ready' ? (
        <>
          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
            <TextField
              label="Tên mục tiêu"
              value={name}
              onChangeText={setName}
              placeholder="Ví dụ: Quỹ dự phòng ốm đau, mua laptop"
              error={nameTooLong ? NAME_ERROR_TEXT : undefined}
              editable={!saving}
            />

            <AmountInput
              amount={amount}
              tone="income"
              error={amountError ?? (amount > 0 && amount < MIN_GOAL_AMOUNT ? MIN_AMOUNT_TEXT : undefined)}
              focused
            />
            <NumericKeypad
              onKey={(key) => !busyRef.current && onKey(key)}
              onClear={() => !busyRef.current && onClear()}
              disabled={saving}
            />

            <View style={styles.dateBlock}>
              <Pressable
                onPress={() => !busyRef.current && setCalendarOpen(true)}
                style={styles.dateRow}
                accessibilityRole="button"
                accessibilityLabel={targetDate === null ? 'Hạn mục tiêu, chưa chọn' : `Hạn mục tiêu ${formatFullDate(targetDate)}`}
              >
                <Text style={styles.dateLabel}>Hạn mục tiêu (không bắt buộc)</Text>
                <Text style={styles.dateValue}>{targetDate === null ? 'Chọn ngày' : formatFullDate(targetDate)}</Text>
              </Pressable>
              {targetDate !== null ? (
                <Button
                  label="Bỏ hạn"
                  variant="text"
                  onPress={() => {
                    if (busyRef.current) return;
                    setTargetDate(null);
                    setReserveMonthly(false);
                  }}
                  disabled={saving}
                />
              ) : null}
              {targetDateInvalid ? (
                <Text style={styles.dateError} accessibilityLiveRegion="polite">
                  {TARGET_DATE_ERROR_TEXT}
                </Text>
              ) : null}
            </View>

            <ToggleRow
              label="Tự trừ phần cần góp tháng này khỏi hạn mức ngày"
              description={reserveDescription}
              value={targetDate !== null && reserveMonthly}
              onValueChange={(next) => !busyRef.current && setReserveMonthly(next)}
              disabled={saving || targetDate === null}
            />
          </ScrollView>

          <View style={styles.footer}>
            <Button label="Lưu mục tiêu" onPress={() => void onSave()} disabled={!canSave} />
          </View>
        </>
      ) : null}

      <CalendarSheet
        visible={calendarOpen}
        selectedDate={targetDate ?? tomorrow}
        minDate={tomorrow}
        maxDate={maxDate}
        onSelectDate={setTargetDate}
        onClose={() => setCalendarOpen(false)}
      />

      {/* Đặt ở đầu màn hình để không che nút Lưu và bàn phím số. */}
      <Snackbar
        key={saveFailed ? 'save-failed' : 'idle'}
        message={saveErrorText}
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
  dateBlock: { gap: spacing.xs },
  dateRow: {
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    backgroundColor: colors.bgCard,
  },
  dateLabel: { ...typography.body, color: colors.textPrimary, flexShrink: 1 },
  dateError: { ...typography.caption, color: colors.dangerText },
  dateValue: { ...typography.bodyStrong, color: colors.primary },
  footer: { paddingHorizontal: spacing.page, paddingBottom: spacing.sm },
});
