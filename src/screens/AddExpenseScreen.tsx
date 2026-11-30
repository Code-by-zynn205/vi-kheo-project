import { usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmountInput } from '@/components/AmountInput';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { NoteInput } from '@/components/NoteInput';
import { NumericKeypad } from '@/components/NumericKeypad';
import { QuickCategoryChip } from '@/components/QuickCategoryChip';
import { Snackbar } from '@/components/Snackbar';
import { TopBar } from '@/components/TopBar';
import { applyAmountKey, canSaveAmount, MAX_AMOUNT, type AmountKey } from '@/logic/amountInput';
import { DEFAULT_EXPENSE_CATEGORY } from '@/logic/categories';
import { createTransaction } from '@/logic/createTransaction';
import { saveTransaction } from '@/storage/transactions';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import type { CategoryId } from '@/types';
import { formatMoney } from '@/utils/formatMoney';

const AMOUNT_ERROR_MS = 3000;
const AMOUNT_ERROR_TEXT = `Số tiền tối đa ${formatMoney(MAX_AMOUNT)}`;
const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';

/** AddExpenseScreen chế độ Chi (US01). Công tắc Chi | Thu ẩn tới US07. */
export function AddExpenseScreen() {
  const router = useRouter();

  const [amount, setAmount] = useState(0);
  const [categoryId, setCategoryId] = useState<CategoryId>(DEFAULT_EXPENSE_CATEGORY);
  const [note, setNote] = useState('');
  const [amountError, setAmountError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [noteFocused, setNoteFocused] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // Khoá đồng bộ chống bấm Lưu hai lần trước khi state kịp cập nhật (EC-11).
  const savingRef = useRef(false);
  const repeatRef = useRef<(() => void) | undefined>(undefined);
  const amountErrorTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(amountErrorTimer.current), []);

  // Mọi đường đóng (nút X, nút Back của máy, vuốt xuống) đi qua đây: có số tiền thì hỏi trước (AC12).
  const disablePrevention = usePreventRemove(!leaving && (amount > 0 || saving), ({ repeat }) => {
    if (savingRef.current) return;
    repeatRef.current = repeat;
    setConfirmOpen(true);
  });

  const onKey = useCallback(
    (key: AmountKey) => {
      if (savingRef.current) return;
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

  const onClearAmount = useCallback(() => {
    if (savingRef.current) return;
    setAmount(0);
  }, []);

  const onClose = () => router.back();

  const onDiscard = () => {
    setConfirmOpen(false);
    setLeaving(true);
    repeatRef.current?.();
  };

  const onSave = async () => {
    if (savingRef.current || !canSaveAmount(amount)) return;
    savingRef.current = true;
    setSaving(true);
    setSaveFailed(false);

    try {
      // Ngày của khoản chi lấy tại lúc bấm Lưu, không phải lúc mở màn (Review Focus #1).
      const transaction = createTransaction({ type: 'EXPENSE', amount, categoryId, note }, new Date());
      await saveTransaction(transaction);
    } catch {
      // Giữ nguyên sheet và số đã nhập, mở khoá nút để thử lại (AC13).
      savingRef.current = false;
      setSaving(false);
      setSaveFailed(true);
      return;
    }

    // Đã lưu: bỏ chặn đóng rồi về Home kèm saved=1 (nút Lưu giữ khoá tới khi sheet đóng).
    setLeaving(true);
    disablePrevention();
    router.dismissTo({ pathname: '/', params: { saved: '1' } });
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <TopBar variant="sheet" title="Ghi khoản chi" onClose={onClose} />

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
      >
        <AmountInput amount={amount} tone="expense" error={amountError} />
        <QuickCategoryChip value={categoryId} onChange={setCategoryId} />
        <NoteInput
          value={note}
          onChange={setNote}
          onFocus={() => setNoteFocused(true)}
          onBlur={() => setNoteFocused(false)}
        />
      </ScrollView>

      <View style={styles.footer}>
        <Button
          label="Lưu khoản chi"
          onPress={onSave}
          disabled={!canSaveAmount(amount) || saving}
        />
        {/* Bàn phím hệ thống đang mở để gõ ghi chú thì ẩn bàn phím số cho đủ chỗ. */}
        {noteFocused ? null : <NumericKeypad onKey={onKey} onClear={onClearAmount} disabled={saving} />}
      </View>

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
        visible={confirmOpen}
        title="Bỏ khoản đang nhập?"
        confirmLabel="Bỏ"
        cancelLabel="Tiếp tục nhập"
        onConfirm={onDiscard}
        onCancel={() => setConfirmOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: spacing.page, paddingBottom: spacing.lg, gap: spacing.lg },
  footer: { paddingHorizontal: spacing.page, paddingBottom: spacing.sm, gap: spacing.sm },
});
