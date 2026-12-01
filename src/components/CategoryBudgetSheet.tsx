import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { applyAmountKey, type AmountKey } from '@/logic/amountInput';
import {
  ALERT_AT_PERCENT_OPTIONS,
  DEFAULT_ALERT_AT_PERCENT,
  MIN_CATEGORY_BUDGET,
  validateCategoryBudgetAmount,
} from '@/logic/categoryBudget';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Category, CategoryBudget, CategoryRolloverPolicy } from '@/types';
import { formatMoney } from '@/utils/formatMoney';
import { AmountInput } from './AmountInput';
import { Button } from './Button';
import { NumericKeypad } from './NumericKeypad';
import { ToggleRow } from './ToggleRow';
import { TopBar } from './TopBar';

const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';
const AMOUNT_ERROR_MS = 3000;
const MAX_ERROR_TEXT = 'Số tiền tối đa 99.999.999đ';
const MIN_ERROR_TEXT = `Số tiền tối thiểu ${formatMoney(MIN_CATEGORY_BUDGET)}`;

export interface CategoryBudgetSheetValues {
  amount: number;
  rolloverPolicy: CategoryRolloverPolicy;
  alertAtPercent: number;
}

interface CategoryBudgetSheetProps {
  visible: boolean;
  category: Category | null;
  /** Hạn mức đã đặt trong tháng (sửa); `null` = đặt mới. */
  budget: CategoryBudget | null;
  /** Ghi hạn mức; ném lỗi nếu không lưu được (sheet hiện lỗi và giữ nguyên dữ liệu đã nhập). */
  onSave: (values: CategoryBudgetSheetValues) => Promise<void>;
  /** "Bỏ hạn mức này" (chỉ có khi đang sửa). */
  onDelete: () => Promise<void>;
  onClose: () => void;
}

/** CategoryBudgetSheet (M14): đặt/sửa/bỏ hạn mức của một danh mục chi cấp 1 trong tháng. */
export function CategoryBudgetSheet({ visible, category, budget, onSave, onDelete, onClose }: CategoryBudgetSheetProps) {
  const [amount, setAmount] = useState(0);
  const [carry, setCarry] = useState(false);
  const [alertAt, setAlertAt] = useState(DEFAULT_ALERT_AT_PERCENT);
  const [amountError, setAmountError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const mounted = useRef(true);
  const errorTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(errorTimer.current);
    };
  }, []);

  // Mỗi lần mở sheet: nạp lại hạn mức đang có, hoặc bắt đầu từ mặc định.
  useEffect(() => {
    if (!visible) return;
    setAmount(budget?.amount ?? 0);
    setCarry(budget?.rolloverPolicy === 'CARRY_LEFTOVER');
    setAlertAt(budget?.alertAtPercent ?? DEFAULT_ALERT_AT_PERCENT);
    setAmountError(undefined);
    setSubmitError(undefined);
    busyRef.current = false;
    setBusy(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, category?.id, budget?.id]);

  const editing = budget !== null;
  const canSave = validateCategoryBudgetAmount(amount) && !busy;
  const shownError =
    amountError ?? submitError ?? (amount > 0 && amount < MIN_CATEGORY_BUDGET ? MIN_ERROR_TEXT : undefined);

  const onKey = (key: AmountKey) => {
    if (busyRef.current) return;
    setSubmitError(undefined);
    const result = applyAmountKey(amount, key);
    setAmount(result.value);
    if (result.error === 'ERR_AMOUNT_MAX') {
      setAmountError(MAX_ERROR_TEXT);
      clearTimeout(errorTimer.current);
      errorTimer.current = setTimeout(() => setAmountError(undefined), AMOUNT_ERROR_MS);
    }
  };

  const run = async (action: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setSubmitError(undefined);
    try {
      await action();
    } catch {
      busyRef.current = false;
      if (!mounted.current) return;
      setBusy(false);
      setSubmitError(SAVE_ERROR_TEXT);
      return;
    }
    // Thành công: màn hình cha đóng sheet; mở khoá để lần mở sau dùng lại được.
    busyRef.current = false;
    if (mounted.current) setBusy(false);
  };

  const save = () => {
    if (!canSave) return;
    void run(() => onSave({ amount, rolloverPolicy: carry ? 'CARRY_LEFTOVER' : 'NONE', alertAtPercent: alertAt }));
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="Đóng" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <TopBar variant="sheet" title={`Hạn mức · ${category?.name ?? ''}`} onClose={onClose} />
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <AmountInput amount={amount} tone="expense" error={shownError} focused />
            <NumericKeypad onKey={onKey} onClear={() => !busyRef.current && setAmount(0)} disabled={busy} />

            <ToggleRow
              label="Chuyển phần dư sang tháng sau"
              description="Chỉ chuyển phần dư dương; chi lố không trừ sang tháng sau"
              value={carry}
              onValueChange={(next) => !busyRef.current && setCarry(next)}
              disabled={busy}
            />

            <View style={styles.alertBlock}>
              <Text style={styles.alertLabel}>Cảnh báo khi đã dùng</Text>
              <View style={styles.alertRow} accessibilityRole="radiogroup">
                {ALERT_AT_PERCENT_OPTIONS.map((percent) => {
                  const selected = percent === alertAt;
                  return (
                    <Pressable
                      key={percent}
                      onPress={() => !busyRef.current && setAlertAt(percent)}
                      disabled={busy}
                      accessibilityRole="radio"
                      accessibilityLabel={`${percent}%`}
                      accessibilityState={{ selected, checked: selected, disabled: busy }}
                      style={[styles.alertChip, selected ? styles.alertChipSelected : styles.alertChipIdle]}
                    >
                      <Text style={[styles.alertText, selected && styles.alertTextSelected]}>{`${percent}%`}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Button label="Lưu hạn mức" onPress={save} disabled={!canSave} />
            {editing ? (
              <Button label="Bỏ hạn mức này" variant="dangerText" onPress={() => void run(onDelete)} disabled={busy} />
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
  alertBlock: { gap: spacing.sm },
  alertLabel: { ...typography.body, color: colors.textPrimary },
  alertRow: { flexDirection: 'row', gap: spacing.sm },
  alertChip: {
    flex: 1,
    minHeight: spacing.touch,
    minWidth: spacing.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
  },
  alertChipIdle: { backgroundColor: colors.bgCard, borderColor: colors.border },
  alertChipSelected: { backgroundColor: colors.primaryLight, borderColor: colors.primary, borderWidth: 2 },
  alertText: { ...typography.body, color: colors.textPrimary },
  alertTextSelected: { color: colors.primary, fontWeight: '600' },
});
