import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { AmountKey } from '@/logic/amountInput';
import { MAX_GOAL_AMOUNT } from '@/logic/savingsGoal';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatMoney } from '@/utils/formatMoney';
import { AmountInput } from './AmountInput';
import { Button } from './Button';
import { NoteInput } from './NoteInput';
import { NumericKeypad } from './NumericKeypad';
import { TopBar } from './TopBar';

export const GOAL_AMOUNT_MAX_ERROR_TEXT = `Số tiền tối đa ${formatMoney(MAX_GOAL_AMOUNT)}`;
const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';
const AMOUNT_ERROR_MS = 3000;

/**
 * Nhập số tiền mục tiêu bằng `NumericKeypad`: trần `MAX_GOAL_AMOUNT` (999.999.999đ), khác trần 99.999.999đ
 * của khoản chi thường trong `applyAmountKey`.
 */
export function applyGoalAmountKey(current: number, key: AmountKey): { value: number; error?: 'ERR_AMOUNT_MAX' } {
  if (key === 'back') return { value: Math.floor(current / 10) };
  const value = current * (key === '000' ? 1_000 : 10) + Number(key);
  return value > MAX_GOAL_AMOUNT ? { value: current, error: 'ERR_AMOUNT_MAX' } : { value };
}

/** Số tiền nhập bằng bàn phím số cho mục tiêu; vượt trần thì giữ nguyên số và hiện dòng lỗi 3 giây. */
export function useGoalAmount(initial = 0) {
  const [amount, setAmount] = useState(initial);
  const [error, setError] = useState<string | undefined>();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const onKey = (key: AmountKey) => {
    const result = applyGoalAmountKey(amount, key);
    setAmount(result.value);
    if (result.error === 'ERR_AMOUNT_MAX') {
      setError(GOAL_AMOUNT_MAX_ERROR_TEXT);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setError(undefined), AMOUNT_ERROR_MS);
    }
  };

  const onClear = () => setAmount(0);
  const reset = (next = 0) => {
    clearTimeout(timer.current);
    setError(undefined);
    setAmount(next);
  };

  return { amount, setAmount, error, onKey, onClear, reset };
}

export type ContributeMode = 'DEPOSIT' | 'WITHDRAW';

interface ContributeSheetProps {
  visible: boolean;
  mode: ContributeMode;
  /** Số đã góp hiện có của mục tiêu (BR-60), để chặn rút quá. */
  savedAmount: number;
  /** Ghi nhận lần góp/rút; ném lỗi nếu không lưu được (sheet hiện lỗi và giữ nguyên số đã nhập). */
  onSubmit: (amount: number, note: string) => Promise<void>;
  onClose: () => void;
}

/** Sheet góp vào / rút từ mục tiêu: số tiền, ghi chú tuỳ chọn, khoá chống bấm đúp (`busyRef`). */
export function ContributeSheet({ visible, mode, savedAmount, onSubmit, onClose }: ContributeSheetProps) {
  const styles = useThemedStyles(createStyles);
  const { amount, error: amountError, onKey, onClear, reset } = useGoalAmount();
  const [note, setNote] = useState('');
  const [noteFocused, setNoteFocused] = useState(false);
  const [submitError, setSubmitError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Mỗi lần mở sheet: bắt đầu lại từ 0.
  useEffect(() => {
    if (!visible) return;
    reset(0);
    setNote('');
    setNoteFocused(false);
    setSubmitError(undefined);
    busyRef.current = false;
    setBusy(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, mode]);

  const isWithdraw = mode === 'WITHDRAW';
  const overWithdraw = isWithdraw && amount > savedAmount;
  const overWithdrawText = overWithdraw ? `Mục tiêu chỉ có ${formatMoney(savedAmount)}` : undefined;
  const canConfirm = amount >= 1 && amount <= MAX_GOAL_AMOUNT && !overWithdraw && !busy;

  const handleKey = (key: AmountKey) => {
    if (busyRef.current) return;
    setSubmitError(undefined);
    onKey(key);
  };

  const confirm = async () => {
    if (busyRef.current || !canConfirm) return;
    busyRef.current = true;
    setBusy(true);
    setSubmitError(undefined);
    try {
      await onSubmit(amount, note.trim());
      // Thành công: màn hình cha đóng sheet; giữ khoá cho tới khi sheet mở lại.
      if (mounted.current) setBusy(false);
    } catch (e) {
      busyRef.current = false;
      if (!mounted.current) return;
      setBusy(false);
      const code = (e as { code?: string } | null)?.code;
      const message = e instanceof Error ? e.message : '';
      setSubmitError(code === 'ERR_GOAL_OVERWITHDRAW' && message ? message : SAVE_ERROR_TEXT);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="Đóng" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <TopBar variant="sheet" title={isWithdraw ? 'Rút từ mục tiêu' : 'Góp vào mục tiêu'} onClose={onClose} />
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={styles.current}>{`Hiện có: ${formatMoney(savedAmount)}`}</Text>
            <AmountInput
              amount={amount}
              tone={isWithdraw ? 'expense' : 'income'}
              error={overWithdrawText ?? amountError ?? submitError}
              focused={!noteFocused}
            />
            {noteFocused ? null : (
              <NumericKeypad onKey={handleKey} onClear={() => !busyRef.current && onClear()} disabled={busy} />
            )}
            <NoteInput
              placeholder="Ghi chú (không bắt buộc)…"
              value={note}
              onChange={setNote}
              onFocus={() => setNoteFocused(true)}
              onBlur={() => setNoteFocused(false)}
            />
            <Button label="Xác nhận" onPress={() => void confirm()} disabled={!canConfirm} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.scrim },
  sheet: {
    maxHeight: '92%',
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    backgroundColor: colors.bgPage,
    paddingBottom: spacing.sm,
  },
  content: { paddingHorizontal: spacing.page, paddingBottom: spacing.lg, gap: spacing.md },
  current: { ...typography.body, color: colors.textSecondary, textAlign: 'center' },
});
