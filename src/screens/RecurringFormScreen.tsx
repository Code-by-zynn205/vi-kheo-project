import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmountInput } from '@/components/AmountInput';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { FrequencyPicker } from '@/components/FrequencyPicker';
import { NoteInput } from '@/components/NoteInput';
import { NumericKeypad } from '@/components/NumericKeypad';
import { QuickCategoryChip } from '@/components/QuickCategoryChip';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Snackbar } from '@/components/Snackbar';
import { ToggleRow } from '@/components/ToggleRow';
import { TopBar } from '@/components/TopBar';
import { useCategoryList } from '@/hooks/useCategoryList';
import { useToday } from '@/hooks/useToday';
import { applyAmountKey, canSaveAmount, MAX_AMOUNT, type AmountKey } from '@/logic/amountInput';
import { DEFAULT_EXPENSE_CATEGORY } from '@/logic/categories';
import { syncReminders } from '@/reminder/scheduler';
import {
  createRecurringRule,
  getRecurringRule,
  materializeDueOccurrences,
  setRecurringRuleStatus,
  updateRecurringRule,
} from '@/storage/recurring';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type {
  CategoryId,
  RecurringFrequency,
  RecurringPostingMode,
  RecurringRule,
  RecurringRuleStatus,
  TransactionType,
} from '@/types';
import { formatMoney } from '@/utils/formatMoney';

const AMOUNT_ERROR_MS = 3000;
const AMOUNT_ERROR_TEXT = `Số tiền tối đa ${formatMoney(MAX_AMOUNT)}`;
const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';
const LOAD_ERROR_TEXT = 'Không tải được dữ liệu. Thử lại.';

const MODE_OPTIONS = [
  { value: 'EXPENSE', label: 'Chi' },
  { value: 'INCOME', label: 'Thu' },
] as const;

const POSTING_OPTIONS = [
  { value: 'CONFIRM', label: 'Hỏi xác nhận' },
  { value: 'AUTO', label: 'Tự động ghi' },
] as const;

const REMIND_CHOICES = [0, 1, 2, 3, 4, 5, 6, 7] as const;

/** RecurringFormScreen (US09a): thêm quy tắc định kỳ, hoặc sửa khi có `params.id`. */
export function RecurringFormScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const today = useToday();
  const categories = useCategoryList();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = typeof id === 'string' && id.length > 0;

  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>(editing ? 'loading' : 'ready');
  const [ruleStatus, setRuleStatus] = useState<RecurringRuleStatus>('ACTIVE');

  const [mode, setMode] = useState<TransactionType>('EXPENSE');
  const [amount, setAmount] = useState(0);
  const [categoryId, setCategoryId] = useState<CategoryId>(DEFAULT_EXPENSE_CATEGORY);
  const [note, setNote] = useState('');
  const [frequency, setFrequency] = useState<RecurringFrequency>('MONTHLY');
  const [dayOfMonth, setDayOfMonth] = useState(() => Number(today.slice(8, 10)));
  const [isFixedCost, setIsFixedCost] = useState(false);
  const [postingMode, setPostingMode] = useState<RecurringPostingMode>('CONFIRM');
  const [remindDaysBefore, setRemindDaysBefore] = useState(0);

  const [amountError, setAmountError] = useState<string | undefined>();
  const [noteFocused, setNoteFocused] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);

  // Khoá đồng bộ chống bấm Lưu / đổi trạng thái hai lần trước khi state kịp cập nhật.
  const busyRef = useRef(false);
  const mounted = useRef(true);
  const amountErrorTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(amountErrorTimer.current);
    };
  }, []);

  const fillFrom = useCallback((rule: RecurringRule) => {
    setMode(rule.type);
    setAmount(rule.amount);
    setCategoryId(rule.categoryId ?? DEFAULT_EXPENSE_CATEGORY);
    setNote(rule.note ?? '');
    setFrequency(rule.frequency);
    setDayOfMonth(rule.dayOfMonth ?? Number(rule.startDate.slice(8, 10)));
    setIsFixedCost(rule.isFixedCost);
    setPostingMode(rule.postingMode);
    setRemindDaysBefore(rule.remindDaysBefore);
    setRuleStatus(rule.status);
  }, []);

  const loadRule = useCallback(() => {
    if (!editing || typeof id !== 'string') return;
    setLoadState('loading');
    void getRecurringRule(id).then(
      (rule) => {
        if (!mounted.current) return;
        if (rule === null) {
          setLoadState('error');
          return;
        }
        fillFrom(rule);
        setLoadState('ready');
      },
      () => {
        if (mounted.current) setLoadState('error');
      },
    );
  }, [editing, id, fillFrom]);

  useEffect(() => {
    loadRule();
  }, [loadRule]);

  const onKey = useCallback(
    (key: AmountKey) => {
      if (busyRef.current) return;
      const result = applyAmountKey(amount, key);
      setAmount(result.value);
      if (result.error === 'ERR_AMOUNT_MAX') {
        setAmountError(AMOUNT_ERROR_TEXT);
        clearTimeout(amountErrorTimer.current);
        amountErrorTimer.current = setTimeout(() => setAmountError(undefined), AMOUNT_ERROR_MS);
      }
    },
    [amount],
  );

  const onModeChange = (next: TransactionType) => {
    if (busyRef.current || next === mode) return;
    setMode(next);
    setAmountError(undefined);
    clearTimeout(amountErrorTimer.current);
  };

  const isExpense = mode === 'EXPENSE';
  const ended = ruleStatus === 'ENDED';

  /** Sau mọi thay đổi: sinh kỳ tới hạn (nếu có) và hẹn lại lịch nhắc, đều best-effort. */
  const afterChange = async (materialize: boolean) => {
    if (materialize) {
      try {
        await materializeDueOccurrences(today);
      } catch {
        // Bỏ qua: kỳ tới hạn sẽ được sinh ở lần mở app sau.
      }
    }
    try {
      await syncReminders();
    } catch {
      // Bỏ qua: lịch sẽ được làm mới ở lần mở app sau.
    }
  };

  const guarded = async (action: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setSaving(true);
    setSaveFailed(false);
    try {
      await action();
    } catch {
      // Giữ nguyên dữ liệu đã nhập để thử lại.
      busyRef.current = false;
      if (mounted.current) {
        setSaving(false);
        setSaveFailed(true);
      }
    }
  };

  const onSave = () => {
    if (!canSaveAmount(amount) || ended) return;
    void guarded(async () => {
      const fields = {
        type: mode,
        amount,
        categoryId: isExpense ? categoryId : null,
        note: note.trim(),
        frequency,
        dayOfMonth: frequency === 'MONTHLY' ? dayOfMonth : null,
        postingMode,
        remindDaysBefore,
        isFixedCost: isExpense && isFixedCost,
      };
      if (editing && typeof id === 'string') {
        await updateRecurringRule(id, fields);
      } else {
        await createRecurringRule({ ...fields, startDate: today });
      }
      await afterChange(true);
      router.back();
    });
  };

  const changeStatus = (status: RecurringRuleStatus) => {
    if (!editing || typeof id !== 'string') return;
    void guarded(async () => {
      await setRecurringRuleStatus(id, status);
      await afterChange(false);
      router.back();
    });
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <TopBar
        variant="back-title"
        title={editing ? 'Sửa khoản định kỳ' : 'Thêm khoản định kỳ'}
        onBack={() => router.back()}
      />

      {loadState === 'error' ? (
        <EmptyState message={LOAD_ERROR_TEXT} actionLabel="Thử lại" onAction={loadRule} />
      ) : loadState === 'ready' ? (
        <>
          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            <SegmentedControl options={MODE_OPTIONS} value={mode} onChange={onModeChange} disabled={saving} />
            <AmountInput amount={amount} tone={isExpense ? 'expense' : 'income'} error={amountError} focused={!noteFocused} />
            {noteFocused ? null : <NumericKeypad onKey={onKey} onClear={() => !busyRef.current && setAmount(0)} disabled={saving} />}
            {isExpense ? <QuickCategoryChip value={categoryId} onChange={setCategoryId} categories={categories} /> : null}
            <NoteInput
              placeholder={isExpense ? 'Ghi chú nhanh (không bắt buộc)…' : 'Ví dụ: lương làm thêm, nhà gửi'}
              value={note}
              onChange={setNote}
              onFocus={() => setNoteFocused(true)}
              onBlur={() => setNoteFocused(false)}
            />

            <FrequencyPicker
              value={frequency}
              onChange={setFrequency}
              dayOfMonth={dayOfMonth}
              onDayChange={setDayOfMonth}
              disabled={saving}
            />

            {isExpense ? (
              <ToggleRow
                label="Khoản cố định (dành sẵn trong ngân sách)"
                value={isFixedCost}
                onValueChange={setIsFixedCost}
                disabled={saving}
              />
            ) : null}

            <SegmentedControl options={POSTING_OPTIONS} value={postingMode} onChange={setPostingMode} disabled={saving} />

            <View style={styles.remindBlock}>
              <Text style={styles.remindLabel}>Nhắc trước hạn (ngày)</Text>
              <View style={styles.remindRow} accessibilityRole="radiogroup">
                {REMIND_CHOICES.map((days) => {
                  const selected = days === remindDaysBefore;
                  return (
                    <Pressable
                      key={days}
                      onPress={() => {
                        if (!busyRef.current) setRemindDaysBefore(days);
                      }}
                      accessibilityRole="radio"
                      accessibilityLabel={`Nhắc trước ${days} ngày`}
                      accessibilityState={{ selected, checked: selected }}
                      style={styles.remindCell}
                    >
                      <View style={[styles.remindCircle, selected && styles.remindCircleSelected]}>
                        <Text style={[styles.remindText, selected && styles.remindTextSelected]}>{days}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.remindNote}>Nhắc lúc 20:00; chọn 0 để không nhắc trước</Text>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Button label="Lưu khoản định kỳ" onPress={onSave} disabled={!canSaveAmount(amount) || saving || ended} />
            {editing && !ended ? (
              <View style={styles.secondaryRow}>
                {ruleStatus === 'PAUSED' ? (
                  <Button label="Tiếp tục" variant="secondary" onPress={() => changeStatus('ACTIVE')} disabled={saving} style={styles.secondary} />
                ) : (
                  <Button label="Tạm dừng" variant="secondary" onPress={() => changeStatus('PAUSED')} disabled={saving} style={styles.secondary} />
                )}
                <Button label="Kết thúc" variant="dangerText" onPress={() => setEndConfirmOpen(true)} disabled={saving} style={styles.secondary} />
              </View>
            ) : null}
          </View>
        </>
      ) : null}

      {/* Đặt ở đầu màn hình để không che nút Lưu và bàn phím số. */}
      <Snackbar
        key={saveFailed ? 'save-failed' : 'idle'}
        message={SAVE_ERROR_TEXT}
        visible={saveFailed}
        onDismiss={() => setSaveFailed(false)}
        placement="top"
        offset={64}
      />

      <ConfirmDialog
        visible={endConfirmOpen}
        title="Kết thúc khoản định kỳ này?"
        message="Sẽ không còn kỳ mới. Các khoản đã ghi được giữ nguyên."
        confirmLabel="Kết thúc"
        cancelLabel="Giữ lại"
        onConfirm={() => {
          setEndConfirmOpen(false);
          changeStatus('ENDED');
        }}
        onCancel={() => setEndConfirmOpen(false)}
      />
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: spacing.page, paddingBottom: spacing.lg, gap: spacing.lg },
  remindBlock: { gap: spacing.sm },
  remindLabel: { ...typography.body, color: colors.textPrimary },
  remindRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  remindCell: { width: spacing.touch, height: spacing.touch, alignItems: 'center', justifyContent: 'center' },
  remindCircle: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
    ...elevation.sm,
  },
  remindCircleSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  remindText: { ...typography.body, color: colors.textPrimary },
  remindTextSelected: { ...typography.bodyStrong, color: colors.onPrimary },
  remindNote: { ...typography.caption, color: colors.textSecondary },
  footer: { paddingHorizontal: spacing.page, paddingBottom: spacing.sm, gap: spacing.sm },
  secondaryRow: { flexDirection: 'row', gap: spacing.sm },
  secondary: { flex: 1 },
});
