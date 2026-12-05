import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MAX_PAST_DAYS } from '@/logic/entryOptions';
import { isCrossBudgetTransfer } from '@/logic/transfers';
import { createTransferAtomic } from '@/storage/transfers';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Wallet } from '@/types';
import { addDays, formatFullDate, toLocalDate } from '@/utils/date';
import { AmountInput } from './AmountInput';
import { Button } from './Button';
import { CalendarSheet } from './CalendarSheet';
import { useGoalAmount } from './ContributeSheet';
import { NoteInput } from './NoteInput';
import { NumericKeypad } from './NumericKeypad';
import { OptionChip } from './SplitCategoriesSheet';
import { TopBar } from './TopBar';

export const SAME_WALLET_TEXT = 'Chọn hai ví khác nhau';
export const OUT_OF_BUDGET_NOTE = 'Chuyển sang ví ngoài ngân sách sẽ trừ khỏi quỹ tháng này';
export const INTO_BUDGET_NOTE = 'Chuyển từ ví ngoài ngân sách sẽ cộng vào quỹ tháng này';
const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';

interface TransferSheetProps {
  visible: boolean;
  /** Chỉ các ví đang hoạt động. */
  wallets: readonly Wallet[];
  /** Ví nguồn chọn sẵn khi mở. */
  initialFromId?: string;
  /** Đã ghi xong: màn cha đóng sheet và đọc lại dữ liệu. */
  onDone: () => void;
  onClose: () => void;
}

/** Sheet chuyển tiền giữa hai ví (US13b). Ghi cặp TRANSFER_OUT / TRANSFER_IN nguyên khối (BR-30). */
export function TransferSheet({ visible, wallets, initialFromId, onDone, onClose }: TransferSheetProps) {
  const styles = useThemedStyles(createStyles);
  const { amount, error: amountError, onKey, onClear, reset } = useGoalAmount();
  const [fromId, setFromId] = useState<string | undefined>();
  const [toId, setToId] = useState<string | undefined>();
  const [date, setDate] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [note, setNote] = useState('');
  const [noteFocused, setNoteFocused] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  // Khoá đồng bộ chống bấm "Lưu" hai lần (EC-11).
  const busyRef = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Mỗi lần mở sheet: bắt đầu lại, chọn sẵn ví nguồn và một ví đích khác.
  useEffect(() => {
    if (!visible) return;
    const from = wallets.find((w) => w.id === initialFromId) ?? wallets[0];
    const to = wallets.find((w) => w.id !== from?.id) ?? from;
    setFromId(from?.id);
    setToId(to?.id);
    reset(0);
    setDate(null);
    setCalendarOpen(false);
    setNote('');
    setNoteFocused(false);
    setFailed(false);
    busyRef.current = false;
    setBusy(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initialFromId]);

  const from = wallets.find((w) => w.id === fromId);
  const to = wallets.find((w) => w.id === toId);
  const sameWallet = from !== undefined && from.id === to?.id;
  const crossing = from && to && !sameWallet ? isCrossBudgetTransfer(from, to) : 'INTERNAL';
  const canSave = from !== undefined && to !== undefined && !sameWallet && amount >= 1 && !busy;
  const today = toLocalDate(new Date());

  const save = async () => {
    if (busyRef.current || !canSave || !from || !to) return;
    busyRef.current = true;
    setBusy(true);
    setFailed(false);
    try {
      await createTransferAtomic({
        fromWalletId: from.id,
        toWalletId: to.id,
        amount,
        date: date ?? toLocalDate(new Date()),
        note,
      });
    } catch {
      busyRef.current = false;
      if (!mounted.current) return;
      setBusy(false);
      setFailed(true);
      return;
    }
    // Giữ khoá cho tới khi sheet mở lại.
    onDone();
  };

  const close = () => {
    if (!busyRef.current) onClose();
  };

  const walletPicker = (title: string, selected: string | undefined, onSelect: (id: string) => void) => (
    <View style={styles.group}>
      <Text style={styles.groupTitle}>{title}</Text>
      <View style={styles.chips}>
        {wallets.map((w) => (
          <OptionChip
            key={w.id}
            label={w.name}
            hint={title}
            active={w.id === selected}
            onPress={() => {
              if (busyRef.current) return;
              setFailed(false);
              onSelect(w.id);
            }}
            disabled={busy}
          />
        ))}
      </View>
    </View>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={styles.scrim} onPress={close} accessibilityRole="button" accessibilityLabel="Đóng" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <TopBar variant="sheet" title="Chuyển tiền" onClose={close} />
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {walletPicker('Từ ví', fromId, setFromId)}
            {walletPicker('Đến ví', toId, setToId)}
            {sameWallet ? (
              <Text style={styles.error} accessibilityRole="alert">
                {SAME_WALLET_TEXT}
              </Text>
            ) : null}
            {crossing !== 'INTERNAL' ? (
              <Text style={styles.notice}>{crossing === 'OUT_OF_BUDGET' ? OUT_OF_BUDGET_NOTE : INTO_BUDGET_NOTE}</Text>
            ) : null}

            <AmountInput amount={amount} tone="expense" error={amountError} focused={!noteFocused} />
            {noteFocused ? null : (
              <NumericKeypad
                onKey={(key) => !busyRef.current && onKey(key)}
                onClear={() => !busyRef.current && onClear()}
                disabled={busy}
              />
            )}

            <View style={styles.chips}>
              <OptionChip
                label={date === null ? 'Hôm nay' : formatFullDate(date)}
                hint="Chọn ngày chuyển"
                active={date !== null}
                onPress={() => setCalendarOpen(true)}
                disabled={busy}
              />
            </View>
            <NoteInput
              placeholder="Ghi chú (không bắt buộc)…"
              value={note}
              onChange={setNote}
              onFocus={() => setNoteFocused(true)}
              onBlur={() => setNoteFocused(false)}
            />
          </ScrollView>

          <View style={styles.footer}>
            {failed ? (
              <Text style={styles.error} accessibilityRole="alert">
                {SAVE_ERROR_TEXT}
              </Text>
            ) : null}
            <Button label="Lưu" onPress={() => void save()} disabled={!canSave} />
          </View>
        </View>

        <CalendarSheet
          visible={calendarOpen}
          selectedDate={date ?? today}
          minDate={addDays(today, -MAX_PAST_DAYS)}
          maxDate={today}
          onSelectDate={(next) => setDate(next === toLocalDate(new Date()) ? null : next)}
          onClose={() => setCalendarOpen(false)}
        />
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
  content: { paddingHorizontal: spacing.page, paddingBottom: spacing.md, gap: spacing.md },
  group: { gap: spacing.sm },
  groupTitle: { ...typography.bodyStrong, color: colors.textPrimary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  error: { ...typography.caption, color: colors.dangerText },
  notice: { ...typography.body, color: colors.warningText },
  footer: { paddingHorizontal: spacing.page, paddingTop: spacing.sm, gap: spacing.sm },
});
