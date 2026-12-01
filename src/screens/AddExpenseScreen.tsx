import { usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, ScrollView, StyleSheet, View, type HostInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmountInput } from '@/components/AmountInput';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { NoteInput } from '@/components/NoteInput';
import { NumericKeypad } from '@/components/NumericKeypad';
import { QuickCategoryChip } from '@/components/QuickCategoryChip';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Snackbar } from '@/components/Snackbar';
import { TagPickerButton, TagPickerSheet } from '@/components/TagPickerSheet';
import { TopBar } from '@/components/TopBar';
import { applyAmountKey, canSaveAmount, MAX_AMOUNT, type AmountKey } from '@/logic/amountInput';
import { DEFAULT_EXPENSE_CATEGORY } from '@/logic/categories';
import { createTransaction } from '@/logic/createTransaction';
import { shouldInviteReminder } from '@/logic/reminderSchedule';
import { useSwipeDownToClose } from '@/hooks/useSwipeDownToClose';
import { syncReminders } from '@/reminder/scheduler';
import { getSettings, updateSettings } from '@/storage/settings';
import { setTransactionTags } from '@/storage/tags';
import { countAllTransactions, saveTransaction } from '@/storage/transactions';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import type { CategoryId, TransactionType } from '@/types';
import { formatMoney } from '@/utils/formatMoney';

const AMOUNT_ERROR_MS = 3000;
const AMOUNT_ERROR_TEXT = `Số tiền tối đa ${formatMoney(MAX_AMOUNT)}`;
const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';

const MODE_OPTIONS = [
  { value: 'EXPENSE', label: 'Chi' },
  { value: 'INCOME', label: 'Thu' },
] as const;

/**
 * AddExpenseScreen: ghi khoản chi (US01) và khoản thu (US07) qua công tắc Chi | Thu.
 * Mặc định mở ở chế độ Chi; đổi chế độ giữ nguyên số tiền, ghi chú và danh mục đã chọn.
 */
export function AddExpenseScreen() {
  const router = useRouter();

  const [mode, setMode] = useState<TransactionType>('EXPENSE');
  const [amount, setAmount] = useState(0);
  const [categoryId, setCategoryId] = useState<CategoryId>(DEFAULT_EXPENSE_CATEGORY);
  const [note, setNote] = useState('');
  const [amountError, setAmountError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [noteFocused, setNoteFocused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // US24: nhãn gắn cho khoản đang nhập (không bắt buộc).
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [tagPickerOpen, setTagPickerOpen] = useState(false);

  // Khoá đồng bộ chống bấm Lưu hai lần trước khi state kịp cập nhật (EC-11).
  const savingRef = useRef(false);
  const repeatRef = useRef<(() => void) | undefined>(undefined);
  const amountRef = useRef<HostInstance>(null);
  const amountErrorTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(amountErrorTimer.current), []);

  // AC1: ô số tiền là ô nhập hiện tại ngay khi mở. Đặt focus truy cập cho ô này; không mở bàn phím hệ thống
  // (số tiền nhập bằng NumericKeypad hiện sẵn).
  useEffect(() => {
    if (typeof findNodeHandle !== 'function' || typeof AccessibilityInfo?.setAccessibilityFocus !== 'function') return;
    const node = amountRef.current ? findNodeHandle(amountRef.current) : null;
    if (node != null) AccessibilityInfo.setAccessibilityFocus(node);
  }, []);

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

  // Đổi Chi <-> Thu giữ nguyên số tiền, ghi chú, danh mục (AC1); lỗi vượt mức của lần nhập trước thì xoá ngay.
  const onModeChange = (nextMode: TransactionType) => {
    if (savingRef.current || nextMode === mode) return;
    setMode(nextMode);
    setAmountError(undefined);
    clearTimeout(amountErrorTimer.current);
  };

  const isExpense = mode === 'EXPENSE';

  const onClose = () => router.back();
  // Vuốt xuống đi chung đường đóng với nút X (usePreventRemove quyết định hỏi hay đóng ngay).
  const swipeHandlers = useSwipeDownToClose(onClose);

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
      // Ngày của khoản chi/thu lấy tại lúc bấm Lưu, không phải lúc mở màn (Review Focus #1).
      const transaction = createTransaction(
        { type: mode, amount, categoryId: isExpense ? categoryId : null, note },
        new Date(),
      );
      await saveTransaction(transaction);

      // Nhãn (US24) là best-effort: khoản đã lưu thì lỗi gắn nhãn không được làm hỏng luồng lưu.
      if (selectedTagIds.length > 0) {
        try {
          await setTransactionTags(transaction.id, selectedTagIds);
        } catch {
          // Bỏ qua: khoản vẫn được lưu, chỉ thiếu nhãn.
        }
      }
    } catch {
      // Giữ nguyên sheet và số đã nhập, mở khoá nút để thử lại (AC13).
      savingRef.current = false;
      setSaving(false);
      setSaveFailed(true);
      return;
    }

    // Hẹn lại lịch nhắc theo khoản vừa ghi (best-effort: không bao giờ làm hỏng luồng lưu – US05).
    try {
      await syncReminders();
    } catch {
      // Bỏ qua: lịch sẽ được làm mới ở lần mở app sau.
    }

    // Lời mời bật nhắc sau khoản thứ 3, chỉ một lần (US05 AC2); lỗi ở bước kiểm tra cũng không chặn lưu.
    let shouldInvite = false;
    try {
      const [totalCreated, settings] = await Promise.all([countAllTransactions(), getSettings()]);
      if (
        shouldInviteReminder({
          totalCreated,
          reminderEnabled: settings.reminderEnabled,
          inviteShownAt: settings.reminderInviteShownAt,
        })
      ) {
        await updateSettings({ reminderInviteShownAt: new Date().toISOString() });
        shouldInvite = true;
      }
    } catch {
      // Không chặn luồng lưu giao dịch nếu kiểm tra mời nhắc gặp lỗi.
    }

    // Đã lưu: bỏ chặn đóng rồi về Home kèm saved=1 (nút Lưu giữ khoá tới khi sheet đóng).
    setLeaving(true);
    disablePrevention();
    router.dismissTo({
      pathname: '/',
      params: shouldInvite ? { saved: '1', inviteReminder: '1' } : { saved: '1' },
    });
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View {...swipeHandlers}>
        <View style={styles.handle} />
        <TopBar variant="sheet" title={isExpense ? 'Ghi khoản chi' : 'Ghi khoản thu'} onClose={onClose} />
      </View>

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
      >
        <SegmentedControl options={MODE_OPTIONS} value={mode} onChange={onModeChange} disabled={saving} />
        <AmountInput
          ref={amountRef}
          amount={amount}
          tone={isExpense ? 'expense' : 'income'}
          error={amountError}
          focused={!noteFocused}
        />
        {isExpense ? <QuickCategoryChip value={categoryId} onChange={setCategoryId} /> : null}
        <NoteInput
          placeholder={isExpense ? 'Ghi chú nhanh (không bắt buộc)…' : 'Ví dụ: lương làm thêm, nhà gửi'}
          value={note}
          onChange={setNote}
          onFocus={() => setNoteFocused(true)}
          onBlur={() => setNoteFocused(false)}
        />
        <TagPickerButton count={selectedTagIds.length} onPress={() => setTagPickerOpen(true)} disabled={saving} />
      </ScrollView>

      <View style={styles.footer}>
        <Button
          label={isExpense ? 'Lưu khoản chi' : 'Lưu khoản thu'}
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

      <TagPickerSheet
        visible={tagPickerOpen}
        selectedIds={selectedTagIds}
        onDone={(ids) => {
          setSelectedTagIds(ids);
          setTagPickerOpen(false);
        }}
        onClose={() => setTagPickerOpen(false)}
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
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    marginTop: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: spacing.page, paddingBottom: spacing.lg, gap: spacing.lg },
  footer: { paddingHorizontal: spacing.page, paddingBottom: spacing.sm, gap: spacing.sm },
});
