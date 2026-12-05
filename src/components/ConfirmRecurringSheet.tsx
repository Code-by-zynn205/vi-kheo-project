import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { applyAmountKey, canSaveAmount, type AmountKey } from '@/logic/amountInput';
import { syncReminders } from '@/reminder/scheduler';
import { confirmOccurrence, skipOccurrence } from '@/storage/recurring';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { RecurringOccurrence, RecurringRule } from '@/types';
import { formatMoney } from '@/utils/formatMoney';
import { AmountInput } from './AmountInput';
import { Button } from './Button';
import { NumericKeypad } from './NumericKeypad';
import { formatShortDate, recurringTitle } from './RecurringItem';

export interface PendingOccurrence {
  occurrence: RecurringOccurrence;
  rule: RecurringRule;
}

const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';
const MS_PER_DAY = 86_400_000;

function overdueDays(dueDate: string, today: string): number {
  const diff = Date.parse(`${today}T00:00:00.000Z`) - Date.parse(`${dueDate}T00:00:00.000Z`);
  return Math.max(0, Math.round(diff / MS_PER_DAY));
}

interface PendingRecurringCardProps {
  count: number;
  onView: () => void;
}

/** Thẻ nhắc "Có <n> khoản định kỳ cần xác nhận" + nút "Xem" (HomeScreen, RecurringListScreen). */
export function PendingRecurringCard({ count, onView }: PendingRecurringCardProps) {
  const cardStyles = useThemedStyles(createCardStyles);
  return (
    <View style={cardStyles.card}>
      <Text style={cardStyles.text}>{`Có ${count} khoản định kỳ cần xác nhận`}</Text>
      <Button label="Xem" variant="secondary" onPress={onView} />
    </View>
  );
}

const createCardStyles = (colors: ThemeColors) => StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.card,
    borderRadius: radius.card,
    backgroundColor: colors.warningLight,
  },
  text: { ...typography.body, color: colors.warningText, flex: 1 },
});

interface ConfirmRecurringSheetProps {
  visible: boolean;
  items: readonly PendingOccurrence[];
  /** Ngày hôm nay `YYYY-MM-DD`, để ghi chú kỳ quá hạn. */
  today: string;
  onClose: () => void;
  /** Gọi sau khi một kỳ được ghi hoặc bỏ qua (cha đọc lại danh sách). */
  onChanged: () => void;
}

/**
 * ConfirmRecurringSheet (US09a AC4): liệt kê mọi kỳ `PENDING` (kể cả quá hạn, BR-55) với hai nút
 * "Xác nhận ghi" / "Bỏ qua kỳ này"; chạm số tiền để sửa trước khi ghi (tiền điện, nước thay đổi).
 */
export function ConfirmRecurringSheet({ visible, items, today, onClose, onChanged }: ConfirmRecurringSheetProps) {
  const styles = useThemedStyles(createStyles);
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // Khoá đồng bộ chống bấm đúp cùng tick trước khi state kịp cập nhật.
  const busyRef = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Đóng sheet thì bỏ trạng thái sửa số tiền dở dang.
  useEffect(() => {
    if (!visible) {
      setEditingId(null);
      setFailed(false);
    }
  }, [visible]);

  const run = async (action: () => Promise<unknown>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setFailed(false);
    try {
      await action();
    } catch (error) {
      // Kỳ đã được xử lý ở nơi khác (bấm đúp, mở hai màn): coi như xong, chỉ đọc lại danh sách.
      if (!(error instanceof Error && error.message === 'ERR_OCCURRENCE_NOT_PENDING')) {
        busyRef.current = false;
        if (mounted.current) {
          setBusy(false);
          setFailed(true);
        }
        return;
      }
    }
    // Cập nhật lịch nhắc 20:00 (best-effort, không bao giờ chặn luồng).
    try {
      await syncReminders();
    } catch {
      // Bỏ qua: lịch sẽ được làm mới ở lần mở app sau.
    }
    busyRef.current = false;
    if (mounted.current) setBusy(false);
    onChanged();
  };

  const onConfirm = (item: PendingOccurrence) =>
    run(() => confirmOccurrence(item.occurrence.id, overrides[item.occurrence.id]));
  const onSkip = (item: PendingOccurrence) => run(() => skipOccurrence(item.occurrence.id));

  const editing = editingId === null ? undefined : items.find((item) => item.occurrence.id === editingId);

  const onKey = (key: AmountKey) => setDraft((current) => applyAmountKey(current, key).value);

  const finishEdit = () => {
    if (editing && canSaveAmount(draft)) {
      setOverrides((current) => ({ ...current, [editing.occurrence.id]: draft }));
    }
    setEditingId(null);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="Đóng" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.handle} />

          {editing ? (
            <View style={styles.editPanel}>
              <Text style={styles.editTitle} numberOfLines={1}>
                {recurringTitle(editing.rule)}
              </Text>
              <AmountInput amount={draft} tone={editing.rule.type === 'INCOME' ? 'income' : 'expense'} focused />
              <NumericKeypad onKey={onKey} onClear={() => setDraft(0)} />
              <Button label="Xong" onPress={finishEdit} disabled={!canSaveAmount(draft)} />
              <Button label="Huỷ" variant="text" onPress={() => setEditingId(null)} />
            </View>
          ) : (
            <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
              {items.map((item) => {
                const { occurrence, rule } = item;
                const isExpense = rule.type === 'EXPENSE';
                const amount = overrides[occurrence.id] ?? occurrence.expectedAmount;
                const late = overdueDays(occurrence.dueDate, today);
                const amountText = formatMoney(amount, isExpense ? 'minus' : 'plus');
                return (
                  <View key={occurrence.id} style={styles.card}>
                    <View style={styles.cardTop}>
                      <View style={styles.texts}>
                        <Text style={styles.title} numberOfLines={1}>
                          {recurringTitle(rule)}
                        </Text>
                        <Text style={styles.due}>
                          {`Hạn ${formatShortDate(occurrence.dueDate)}${late > 0 ? ` · quá hạn ${late} ngày` : ''}`}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => {
                          if (busyRef.current) return;
                          setDraft(amount);
                          setEditingId(occurrence.id);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`Sửa số tiền ${amountText}`}
                        style={styles.amountButton}
                      >
                        <Text style={[styles.amount, isExpense ? styles.expense : styles.income]}>{amountText}</Text>
                      </Pressable>
                    </View>
                    <View style={styles.actions}>
                      <Button label="Xác nhận ghi" onPress={() => void onConfirm(item)} disabled={busy} style={styles.action} />
                      <Button label="Bỏ qua kỳ này" variant="text" onPress={() => void onSkip(item)} disabled={busy} />
                    </View>
                  </View>
                );
              })}
              {failed ? (
                <Text style={styles.error} accessibilityLiveRegion="polite">
                  {SAVE_ERROR_TEXT}
                </Text>
              ) : null}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.scrim },
  sheet: {
    maxHeight: '88%',
    backgroundColor: colors.bgCard,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    paddingHorizontal: spacing.page,
    paddingBottom: spacing.xl,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  list: { gap: spacing.md, paddingBottom: spacing.sm },
  card: {
    padding: spacing.card,
    gap: spacing.sm,
    borderRadius: radius.card,
    backgroundColor: colors.bgPage,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  texts: { flex: 1, gap: spacing.xs },
  title: { ...typography.sectionTitle, color: colors.textPrimary },
  due: { ...typography.caption, color: colors.textSecondary },
  amountButton: { minHeight: spacing.touch, minWidth: spacing.touch, alignItems: 'flex-end', justifyContent: 'center' },
  amount: { ...typography.sectionTitle },
  expense: { color: colors.dangerText },
  income: { color: colors.successText },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  action: { flexGrow: 1 },
  error: { ...typography.body, color: colors.dangerText, textAlign: 'center' },
  editPanel: { gap: spacing.sm },
  editTitle: { ...typography.sectionTitle, color: colors.textPrimary, textAlign: 'center' },
});
