import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { applyAmountKey, MAX_AMOUNT, type AmountKey } from '@/logic/amountInput';
import type { SettlementSuggestion } from '@/logic/splitGroup';
import { recordSettlement, SplitGroupError } from '@/storage/splitGroups';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatFullDate } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';
import { AmountInput } from './AmountInput';
import { Button } from './Button';
import { NumericKeypad } from './NumericKeypad';
import { TopBar } from './TopBar';

const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';

interface SettlementSheetProps {
  visible: boolean;
  groupId: string;
  /** Gợi ý đang ghi nhận; `null` khi sheet đóng. */
  suggestion: SettlementSuggestion | null;
  /** Ngày thanh toán (`YYYY-MM-DD`). */
  date: string;
  onSaved: () => void;
  onClose: () => void;
}

/** Sheet "Ghi nhận thanh toán" (US15, AC6): xác nhận hoặc sửa số tiền (trả một phần) rồi ghi `Settlement`. */
export function SettlementSheet({ visible, groupId, suggestion, date, onSaved, onClose }: SettlementSheetProps) {
  const styles = useThemedStyles(createStyles);
  const [amount, setAmount] = useState(suggestion?.amount ?? 0);
  const [amountError, setAmountError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | undefined>();
  // Khoá đồng bộ chống bấm đúp "Xác nhận thanh toán" cùng tick.
  const busyRef = useRef(false);
  const suggestionRef = useRef(suggestion);
  suggestionRef.current = suggestion;

  useEffect(() => {
    if (!visible) return;
    setAmount(suggestionRef.current?.amount ?? 0);
    setAmountError(undefined);
    setSaving(false);
    setSaveError(undefined);
    busyRef.current = false;
  }, [visible, suggestion?.fromMemberId, suggestion?.toMemberId, suggestion?.amount]);

  const maxAmount = suggestion?.amount ?? MAX_AMOUNT;

  const onKey = (key: AmountKey) => {
    if (busyRef.current) return;
    const result = applyAmountKey(amount, key);
    if (result.error === 'ERR_AMOUNT_MAX' || result.value > maxAmount) {
      setAmountError(`Số tiền tối đa ${formatMoney(maxAmount)}`);
      return;
    }
    setAmount(result.value);
    setAmountError(undefined);
  };

  const onConfirm = async () => {
    if (busyRef.current || !suggestion || amount < 1) return;
    busyRef.current = true;
    setSaving(true);
    setSaveError(undefined);
    try {
      await recordSettlement({
        groupId,
        fromMemberId: suggestion.fromMemberId,
        toMemberId: suggestion.toMemberId,
        amount,
        date,
      });
      busyRef.current = false;
      setSaving(false);
      onSaved();
    } catch (e) {
      busyRef.current = false;
      setSaving(false);
      setSaveError(e instanceof SplitGroupError ? e.message : SAVE_ERROR_TEXT);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="Đóng ghi nhận thanh toán" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.handle} />
          <TopBar variant="sheet" title="Ghi nhận thanh toán" onClose={onClose} />

          {suggestion ? (
            <Text style={styles.summary}>{`${suggestion.fromName} trả ${suggestion.toName}`}</Text>
          ) : null}
          <Text style={styles.date}>{`Ngày ${formatFullDate(date)}`}</Text>

          <AmountInput amount={amount} tone="expense" error={amountError} focused />
          <NumericKeypad onKey={onKey} onClear={() => !busyRef.current && setAmount(0)} disabled={saving} />

          {saveError ? (
            <Text style={styles.error} accessibilityRole="alert">
              {saveError}
            </Text>
          ) : null}
          <Button label="Xác nhận thanh toán" onPress={onConfirm} disabled={saving || amount < 1 || !suggestion} />
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.scrim },
  sheet: {
    backgroundColor: colors.bgCard,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    paddingHorizontal: spacing.page,
    paddingBottom: spacing.xl,
    gap: spacing.sm,
    maxHeight: '94%',
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    marginTop: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  summary: { ...typography.sectionTitle, color: colors.textPrimary },
  date: { ...typography.body, color: colors.textSecondary },
  error: { ...typography.caption, color: colors.dangerText },
});
