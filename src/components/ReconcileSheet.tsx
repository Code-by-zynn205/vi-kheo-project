import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { AmountKey } from '@/logic/amountInput';
import { computeReconcileDelta } from '@/logic/transfers';
import { reconcileWalletBalance } from '@/storage/transfers';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { toLocalDate } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';
import { AmountInput } from './AmountInput';
import { Button } from './Button';
import { useGoalAmount } from './ContributeSheet';
import { NumericKeypad } from './NumericKeypad';
import { TopBar } from './TopBar';

const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';
const NO_DIFFERENCE_TEXT = 'Số dư đã khớp, không cần ghi thêm';

interface ReconcileSheetProps {
  visible: boolean;
  walletId: string;
  /** Số dư app đang tính (có thể âm, BR-34). */
  balance: number;
  onDone: () => void;
  onClose: () => void;
}

/** Sheet đối chiếu số dư (US13b): nhập số tiền thật đang có, xem chênh lệch, ghi 1 ADJUSTMENT (BR-36). */
export function ReconcileSheet({ visible, walletId, balance, onDone, onClose }: ReconcileSheetProps) {
  const styles = useThemedStyles(createStyles);
  const { amount, error: amountError, onKey, onClear, reset } = useGoalAmount();
  // Số 0 ban đầu chưa phải là câu trả lời: chỉ xác nhận được sau khi người dùng bấm phím (kể cả phím 0).
  const [entered, setEntered] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!visible) return;
    reset(0);
    setEntered(false);
    setFailed(false);
    busyRef.current = false;
    setBusy(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, walletId]);

  const delta = computeReconcileDelta(balance, amount);

  const handleKey = (key: AmountKey) => {
    if (busyRef.current) return;
    setEntered(true);
    setFailed(false);
    onKey(key);
  };

  const confirm = async () => {
    if (busyRef.current || !entered) return;
    busyRef.current = true;
    setBusy(true);
    setFailed(false);
    try {
      await reconcileWalletBalance({ walletId, actualBalance: amount, date: toLocalDate(new Date()) });
    } catch {
      busyRef.current = false;
      if (!mounted.current) return;
      setBusy(false);
      setFailed(true);
      return;
    }
    onDone();
  };

  const close = () => {
    if (!busyRef.current) onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={styles.scrim} onPress={close} accessibilityRole="button" accessibilityLabel="Đóng" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <TopBar variant="sheet" title="Đối chiếu số dư" onClose={close} />
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.current}>{`Số dư trên app: ${formatMoney(balance)}`}</Text>
            <Text style={styles.label}>Số dư thực tế hiện có</Text>
            <AmountInput amount={amount} tone="expense" error={amountError} focused />
            {entered ? (
              <Text
                style={[styles.preview, delta < 0 ? styles.minus : delta > 0 ? styles.plus : null]}
                accessibilityLiveRegion="polite"
              >
                {delta === 0
                  ? NO_DIFFERENCE_TEXT
                  : `Chênh lệch: ${formatMoney(Math.abs(delta), delta < 0 ? 'minus' : 'plus')}`}
              </Text>
            ) : null}
            <NumericKeypad
              onKey={handleKey}
              onClear={() => {
                if (!busyRef.current) onClear();
              }}
              disabled={busy}
            />
          </ScrollView>
          <View style={styles.footer}>
            {failed ? (
              <Text style={styles.error} accessibilityRole="alert">
                {SAVE_ERROR_TEXT}
              </Text>
            ) : null}
            <Button label="Xác nhận" onPress={() => void confirm()} disabled={!entered || busy} />
          </View>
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
  content: { paddingHorizontal: spacing.page, paddingBottom: spacing.md, gap: spacing.sm },
  current: { ...typography.sectionTitle, color: colors.textPrimary, textAlign: 'center' },
  label: { ...typography.body, color: colors.textSecondary, textAlign: 'center' },
  preview: { ...typography.sectionTitle, color: colors.textSecondary, textAlign: 'center' },
  plus: { color: colors.successText },
  minus: { color: colors.dangerText },
  error: { ...typography.caption, color: colors.dangerText },
  footer: { paddingHorizontal: spacing.page, paddingTop: spacing.sm, gap: spacing.sm },
});
