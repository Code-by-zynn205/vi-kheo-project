import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { applyAmountKey, type AmountKey } from '@/logic/amountInput';
import { MAX_DEBT_AMOUNT, validateDebtPayment } from '@/logic/debt';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatMoney } from '@/utils/formatMoney';
import { AmountInput } from './AmountInput';
import { Button } from './Button';
import { NumericKeypad } from './NumericKeypad';
import { TopBar } from './TopBar';

export const DEBT_AMOUNT_MAX_ERROR_TEXT = `Số tiền tối đa ${formatMoney(MAX_DEBT_AMOUNT)}`;
const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';
const AMOUNT_ERROR_MS = 3000;

/** Số tiền nhập bằng bàn phím số cho khoản vay; vượt trần thì giữ nguyên số và hiện dòng lỗi 3 giây. */
export function useDebtAmount(initial = 0) {
  const [amount, setAmount] = useState(initial);
  const [error, setError] = useState<string | undefined>();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const onKey = (key: AmountKey) => {
    const result = applyAmountKey(amount, key);
    setAmount(result.value);
    if (result.error === 'ERR_AMOUNT_MAX') {
      setError(DEBT_AMOUNT_MAX_ERROR_TEXT);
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

interface DebtPaymentSheetProps {
  visible: boolean;
  /** Số còn nợ hiện tại (BR-71): nhập vượt số này thì báo lỗi và khoá nút Lưu. */
  remainingAmount: number;
  /** Ghi nhận lần trả; ném lỗi nếu không lưu được (sheet hiện lỗi và giữ nguyên số đã nhập). */
  onSubmit: (amount: number) => Promise<void>;
  onClose: () => void;
}

/** Sheet "Ghi nhận trả tiền" (US12): số còn lại, nhập số tiền, chặn trả vượt (BR-71), khoá chống bấm đúp. */
export function DebtPaymentSheet({ visible, remainingAmount, onSubmit, onClose }: DebtPaymentSheetProps) {
  const styles = useThemedStyles(createStyles);
  const { amount, error: amountError, onKey, onClear, reset } = useDebtAmount();
  const [submitError, setSubmitError] = useState<string | undefined>();
  // Lỗi vượt số còn lại do dữ liệu đổi đồng thời: khoá Lưu cho tới khi người dùng đổi số tiền (BR-71).
  const [overpayLocked, setOverpayLocked] = useState(false);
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
    setSubmitError(undefined);
    setOverpayLocked(false);
    busyRef.current = false;
    setBusy(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const validation = validateDebtPayment(amount, remainingAmount);
  const overpayText = !validation.ok && validation.code === 'ERR_DEBT_OVERPAY' ? validation.message : undefined;
  const canConfirm = validation.ok && !busy && !overpayLocked;

  const handleKey = (key: AmountKey) => {
    if (busyRef.current) return;
    // Chỉ mở khoá khi số tiền thực sự đổi; phím bị từ chối (vượt trần) giữ nguyên khoá.
    if (applyAmountKey(amount, key).value !== amount) {
      setSubmitError(undefined);
      setOverpayLocked(false);
    }
    onKey(key);
  };

  const handleClear = () => {
    if (busyRef.current) return;
    if (amount !== 0) {
      setSubmitError(undefined);
      setOverpayLocked(false);
    }
    onClear();
  };

  const confirm = async () => {
    if (busyRef.current || !canConfirm) return;
    busyRef.current = true;
    setBusy(true);
    setSubmitError(undefined);
    try {
      await onSubmit(amount);
      // Thành công: màn hình cha đóng sheet; giữ khoá cho tới khi sheet mở lại.
      if (mounted.current) setBusy(false);
    } catch (e) {
      busyRef.current = false;
      if (!mounted.current) return;
      setBusy(false);
      const failure = e as { code?: string; detail?: string } | null;
      const overpay = failure?.code === 'ERR_DEBT_OVERPAY';
      setOverpayLocked(overpay);
      setSubmitError(overpay && failure?.detail ? failure.detail : SAVE_ERROR_TEXT);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="Đóng" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <TopBar variant="sheet" title="Ghi nhận trả tiền" onClose={onClose} />
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={styles.remaining}>{`Còn lại: ${formatMoney(remainingAmount)}`}</Text>
            <AmountInput amount={amount} tone="income" error={overpayText ?? amountError ?? submitError} focused />
            <NumericKeypad onKey={handleKey} onClear={handleClear} disabled={busy} />
            <Button label="Lưu" onPress={() => void confirm()} disabled={!canConfirm} />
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
  remaining: { ...typography.body, color: colors.textSecondary, textAlign: 'center' },
});
