import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmountInput } from '@/components/AmountInput';
import { Button } from '@/components/Button';
import { CalendarSheet } from '@/components/CalendarSheet';
import { useDebtAmount } from '@/components/DebtPaymentSheet';
import { EmptyState } from '@/components/EmptyState';
import { NumericKeypad } from '@/components/NumericKeypad';
import { SegmentedControl, type SegmentedOption } from '@/components/SegmentedControl';
import { Snackbar } from '@/components/Snackbar';
import { TextField } from '@/components/TextField';
import { ToggleRow } from '@/components/ToggleRow';
import { TopBar } from '@/components/TopBar';
import { useToday } from '@/hooks/useToday';
import { MAX_DEBT_AMOUNT, MAX_DEBT_NAME_LENGTH, validateDebtDates } from '@/logic/debt';
import { syncReminders } from '@/reminder/scheduler';
import { createDebt, getDebt, updateDebt } from '@/storage/debts';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { DebtDirection } from '@/types';
import { formatFullDate } from '@/utils/date';

const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';
const LOAD_ERROR_TEXT = 'Không tải được dữ liệu. Thử lại.';
const NAME_ERROR_TEXT = `Tên bạn tối đa ${MAX_DEBT_NAME_LENGTH} ký tự`;
const DUE_ERROR_TEXT = 'Hạn trả không được trước ngày vay';
// Ngày vay lùi xa nhất 5 năm; hạn trả xa nhất 30 năm kể từ hôm nay.
const START_YEARS_BACK = 5;
const DUE_YEARS_AHEAD = 30;

const DIRECTION_OPTIONS: readonly SegmentedOption<DebtDirection>[] = [
  { value: 'I_OWE', label: 'Mình đi vay' },
  { value: 'OWED_TO_ME', label: 'Mình cho vay' },
];

/** Cập nhật lịch nhắc (BR-123) mà không chờ và không để lỗi lan ra màn hình. */
function refreshReminders(): void {
  try {
    void Promise.resolve(syncReminders()).catch(() => {});
  } catch {
    // Best-effort: lịch nhắc đồng bộ lại ở lần mở app sau.
  }
}

/** DebtFormScreen (US12, M11): thêm khoản vay mới, hoặc sửa khi có `params.id`. */
export function DebtFormScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const today = useToday();
  const { id, direction: directionParam } = useLocalSearchParams<{ id?: string; direction?: string }>();
  const editing = typeof id === 'string' && id.length > 0;

  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>(editing ? 'loading' : 'ready');
  const [direction, setDirection] = useState<DebtDirection>(directionParam === 'OWED_TO_ME' ? 'OWED_TO_ME' : 'I_OWE');
  const [name, setName] = useState('');
  const { amount, setAmount, error: amountError, onKey, onClear } = useDebtAmount();
  const [startDate, setStartDate] = useState(today);
  const [dueDate, setDueDate] = useState<string | null>(null);
  const [affectsWallet, setAffectsWallet] = useState(false);
  const [calendar, setCalendar] = useState<'start' | 'due' | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saveErrorText, setSaveErrorText] = useState(SAVE_ERROR_TEXT);

  // Khoá đồng bộ chống bấm "Lưu khoản vay" hai lần trước khi state kịp cập nhật.
  const busyRef = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const loadDebt = useCallback(() => {
    if (!editing || typeof id !== 'string') return;
    setLoadState('loading');
    void (async () => {
      try {
        const debt = await getDebt(id);
        if (!mounted.current) return;
        if (debt === null || debt.status === 'FORGIVEN') {
          setLoadState('error');
          return;
        }
        setDirection(debt.direction);
        setName(debt.counterpartyName);
        setAmount(debt.principal);
        setStartDate(debt.startDate);
        setDueDate(debt.dueDate);
        setAffectsWallet(debt.affectsWallet);
        setLoadState('ready');
      } catch {
        if (mounted.current) setLoadState('error');
      }
    })();
  }, [editing, id, setAmount]);

  useEffect(() => {
    loadDebt();
  }, [loadDebt]);

  const trimmedName = name.trim();
  const nameTooLong = trimmedName.length > MAX_DEBT_NAME_LENGTH;
  const amountValid = amount >= 1 && amount <= MAX_DEBT_AMOUNT;
  const datesValid = validateDebtDates(startDate, dueDate).ok;
  const canSave = trimmedName.length >= 1 && !nameTooLong && amountValid && datesValid && !saving;

  const year = Number(today.slice(0, 4));
  const startMin = `${Math.min(year - START_YEARS_BACK, Number(startDate.slice(0, 4)))}-01-01`;
  const startMax = startDate > today ? startDate : today;
  const dueMax = `${year + DUE_YEARS_AHEAD}-12-31`;

  const onSave = async () => {
    if (busyRef.current || !canSave) return;
    busyRef.current = true;
    setSaving(true);
    setSaveFailed(false);
    try {
      if (editing && typeof id === 'string') {
        await updateDebt(id, { counterpartyName: trimmedName, principal: amount, startDate, dueDate, affectsWallet });
      } else {
        await createDebt({ direction, counterpartyName: trimmedName, principal: amount, startDate, dueDate, affectsWallet });
      }
      refreshReminders();
      router.back();
    } catch (error) {
      // Giữ nguyên dữ liệu đã nhập để thử lại.
      busyRef.current = false;
      if (mounted.current) {
        const failure = error as { detail?: unknown } | null;
        const detail = typeof failure?.detail === 'string' && failure.detail !== '' ? failure.detail : null;
        setSaveErrorText(detail ?? SAVE_ERROR_TEXT);
        setSaving(false);
        setSaveFailed(true);
      }
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <TopBar variant="back-title" title={editing ? 'Sửa khoản vay' : 'Thêm khoản vay'} onBack={() => router.back()} />

      {loadState === 'error' ? (
        <EmptyState message={LOAD_ERROR_TEXT} actionLabel="Thử lại" onAction={loadDebt} />
      ) : loadState === 'ready' ? (
        <>
          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
            <SegmentedControl options={DIRECTION_OPTIONS} value={direction} onChange={setDirection} disabled={editing || saving} />

            <TextField
              label="Tên bạn"
              value={name}
              onChangeText={setName}
              placeholder="Ví dụ: Nam cùng phòng"
              error={nameTooLong ? NAME_ERROR_TEXT : undefined}
              editable={!saving}
            />

            <AmountInput
              amount={amount}
              tone={direction === 'I_OWE' ? 'expense' : 'income'}
              error={amountError}
              focused
            />
            <NumericKeypad
              onKey={(key) => !busyRef.current && onKey(key)}
              onClear={() => !busyRef.current && onClear()}
              disabled={saving}
            />

            <View style={styles.dateBlock}>
              <Pressable
                onPress={() => !busyRef.current && setCalendar('start')}
                style={styles.dateRow}
                accessibilityRole="button"
                accessibilityLabel={`Ngày vay ${formatFullDate(startDate)}`}
              >
                <Text style={styles.dateLabel}>Ngày vay</Text>
                <Text style={styles.dateValue}>{formatFullDate(startDate)}</Text>
              </Pressable>
            </View>

            <View style={styles.dateBlock}>
              <Pressable
                onPress={() => !busyRef.current && setCalendar('due')}
                style={styles.dateRow}
                accessibilityRole="button"
                accessibilityLabel={dueDate === null ? 'Hạn trả, chưa chọn' : `Hạn trả ${formatFullDate(dueDate)}`}
              >
                <Text style={styles.dateLabel}>Hạn trả (không bắt buộc)</Text>
                <Text style={styles.dateValue}>{dueDate === null ? 'Chọn ngày' : formatFullDate(dueDate)}</Text>
              </Pressable>
              {dueDate !== null ? (
                <Button
                  label="Bỏ hạn"
                  variant="text"
                  onPress={() => {
                    if (!busyRef.current) setDueDate(null);
                  }}
                  disabled={saving}
                />
              ) : null}
              {datesValid ? null : (
                <Text style={styles.dateError} accessibilityLiveRegion="polite">
                  {DUE_ERROR_TEXT}
                </Text>
              )}
            </View>

            <ToggleRow
              label="Cập nhật số dư ví"
              value={affectsWallet}
              onValueChange={(next) => !busyRef.current && setAffectsWallet(next)}
              disabled={saving}
            />
          </ScrollView>

          <View style={styles.footer}>
            <Button label="Lưu khoản vay" onPress={() => void onSave()} disabled={!canSave} />
          </View>
        </>
      ) : null}

      <CalendarSheet
        visible={calendar === 'start'}
        selectedDate={startDate}
        minDate={startMin}
        maxDate={startMax}
        onSelectDate={setStartDate}
        onClose={() => setCalendar(null)}
      />
      <CalendarSheet
        visible={calendar === 'due'}
        selectedDate={dueDate ?? (startDate > today ? startDate : today)}
        minDate={startDate}
        maxDate={dueDate !== null && dueDate > dueMax ? dueDate : dueMax}
        onSelectDate={setDueDate}
        onClose={() => setCalendar(null)}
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
