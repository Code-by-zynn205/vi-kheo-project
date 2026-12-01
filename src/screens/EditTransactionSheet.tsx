import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type HostInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmountInput } from '@/components/AmountInput';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { NoteInput } from '@/components/NoteInput';
import { NumericKeypad } from '@/components/NumericKeypad';
import { QuickCategoryChip } from '@/components/QuickCategoryChip';
import { Snackbar } from '@/components/Snackbar';
import { TagPickerButton, TagPickerSheet } from '@/components/TagPickerSheet';
import { TopBar } from '@/components/TopBar';
import { useSwipeDownToClose } from '@/hooks/useSwipeDownToClose';
import { applyAmountKey, canSaveAmount, MAX_AMOUNT, type AmountKey } from '@/logic/amountInput';
import { DEFAULT_EXPENSE_CATEGORY } from '@/logic/categories';
import { isEdited } from '@/logic/editForm';
import { syncReminders } from '@/reminder/scheduler';
import { getTransactionTags, setTransactionTags } from '@/storage/tags';
import { deleteTransaction, getTransaction, updateTransaction } from '@/storage/transactions';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { CategoryId, Transaction } from '@/types';
import { formatRecordedAt } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const AMOUNT_ERROR_MS = 3000;
const AMOUNT_ERROR_TEXT = `Số tiền tối đa ${formatMoney(MAX_AMOUNT)}`;
const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';
const DELETE_ERROR_TEXT = 'Chưa xoá được. Thử lại.';

/** So sánh hai danh sách id nhãn không phụ thuộc thứ tự. */
function sameTagIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

type ReturnPath = '/' | '/history' | 'back';

type LoadState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; tx: Transaction };

/**
 * EditTransactionSheet (US06): sửa số tiền, danh mục (khoản chi) và ghi chú của một khoản, hoặc xoá khoản đó.
 * Không đổi loại Chi/Thu và không đổi ngày (BR-11). Mở không có `id`, khoản không tồn tại hoặc đã xoá → đóng ngay.
 */
export function EditTransactionSheet() {
  const router = useRouter();
  const { id, from } = useLocalSearchParams<{ id?: string; from?: string }>();
  // Mở từ Lịch sử (US08) thì lưu/xoá xong quay về /history; mở từ chi tiết danh mục (US25) thì `router.back()`;
  // mặc định về Home (US06).
  const returnPath: ReturnPath = from === 'history' ? '/history' : from === 'report-detail' ? 'back' : '/';
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  // Chỉ đóng tự động đúng một lần dù effect chạy lại (Review Focus #3).
  const closedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const closeOnce = () => {
      if (closedRef.current) return;
      closedRef.current = true;
      router.back();
    };

    if (!id) {
      closeOnce();
      return;
    }

    setState({ status: 'loading' });
    getTransaction(id).then(
      (tx) => {
        if (cancelled) return;
        if (!tx || tx.deletedAt !== null) {
          closeOnce();
          return;
        }
        setState({ status: 'ready', tx });
      },
      () => {
        if (!cancelled) setState({ status: 'error' });
      },
    );

    return () => {
      cancelled = true;
    };
  }, [id, reloadKey, router]);

  if (state.status === 'ready') return <EditForm key={state.tx.id} tx={state.tx} returnPath={returnPath} />;

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      {state.status === 'error' ? (
        <>
          <TopBar variant="sheet" title="Sửa khoản" onClose={() => router.back()} />
          <EmptyState
            message="Không tải được giao dịch."
            actionLabel="Thử lại"
            onAction={() => setReloadKey((k) => k + 1)}
          />
        </>
      ) : null}
    </SafeAreaView>
  );
}

function EditForm({ tx, returnPath }: { tx: Transaction; returnPath: ReturnPath }) {
  const router = useRouter();
  const isExpense = tx.type === 'EXPENSE';
  const originalCategory: CategoryId | null = isExpense ? (tx.categoryId ?? DEFAULT_EXPENSE_CATEGORY) : null;

  const [amount, setAmount] = useState(tx.amount);
  const [categoryId, setCategoryId] = useState<CategoryId>(tx.categoryId ?? DEFAULT_EXPENSE_CATEGORY);
  const [note, setNote] = useState(tx.note ?? '');
  const [amountError, setAmountError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ key: number; message: string } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [noteFocused, setNoteFocused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // US24: nhãn hiện có đọc best-effort khi mở. Chưa đọc xong (hoặc đọc lỗi) thì khoá nút "Gắn nhãn" để không ghi đè nhãn cũ.
  const [originalTagIds, setOriginalTagIds] = useState<string[] | null>(null);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [tagPickerOpen, setTagPickerOpen] = useState(false);

  // Khoá đồng bộ chống bấm đúp Lưu / Xoá trước khi state kịp cập nhật.
  const busyRef = useRef(false);
  const failureCount = useRef(0);
  const repeatRef = useRef<(() => void) | undefined>(undefined);
  const amountRef = useRef<HostInstance>(null);
  const amountErrorTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(amountErrorTimer.current), []);

  useEffect(() => {
    let cancelled = false;
    getTransactionTags(tx.id).then(
      (tags) => {
        if (cancelled) return;
        const ids = tags.map((tag) => tag.id);
        setOriginalTagIds(ids);
        setSelectedTagIds(ids);
      },
      () => {
        // Best-effort: không đọc được nhãn thì vẫn sửa được phần còn lại, chỉ khoá việc gắn nhãn.
      },
    );
    return () => {
      cancelled = true;
    };
  }, [tx.id]);

  useEffect(() => {
    if (typeof findNodeHandle !== 'function' || typeof AccessibilityInfo?.setAccessibilityFocus !== 'function') return;
    const node = amountRef.current ? findNodeHandle(amountRef.current) : null;
    if (node != null) AccessibilityInfo.setAccessibilityFocus(node);
  }, []);

  // Review Focus #5: sửa rồi hoàn về giá trị gốc thì không còn là "đã sửa".
  const draftCategory: CategoryId | null = isExpense ? categoryId : null;
  const contentEdited = isEdited(
    { amount: tx.amount, categoryId: originalCategory, note: tx.note },
    { amount, categoryId: draftCategory, note },
  );
  const tagsChanged = originalTagIds !== null && !sameTagIds(originalTagIds, selectedTagIds);
  const dirty = contentEdited || tagsChanged;

  const showFailure = (message: string) => {
    failureCount.current += 1;
    setFailure({ key: failureCount.current, message });
  };

  // Mọi đường đóng (nút X, nút Back, vuốt xuống) đi qua đây: có thay đổi chưa lưu thì hỏi trước (AC10).
  const disablePrevention = usePreventRemove(!leaving && (dirty || busy), ({ repeat }) => {
    if (busyRef.current) return;
    repeatRef.current = repeat;
    setConfirmOpen(true);
  });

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

  const onClearAmount = useCallback(() => {
    if (busyRef.current) return;
    setAmount(0);
  }, []);

  const onCategoryChange = (next: CategoryId) => {
    if (busyRef.current) return;
    setCategoryId(next);
  };

  const onClose = () => router.back();
  const swipeHandlers = useSwipeDownToClose(onClose);

  const onDiscard = () => {
    setConfirmOpen(false);
    setLeaving(true);
    repeatRef.current?.();
  };

  const onSave = async () => {
    if (busyRef.current || !dirty || !canSaveAmount(amount)) return;
    busyRef.current = true;
    setBusy(true);
    setFailure(null);

    try {
      if (contentEdited) await updateTransaction({ ...tx, amount, categoryId: draftCategory, note });
      if (tagsChanged) await setTransactionTags(tx.id, selectedTagIds);
    } catch {
      // Giữ nguyên bản nháp đang sửa, mở khoá để thử lại.
      busyRef.current = false;
      setBusy(false);
      showFailure(SAVE_ERROR_TEXT);
      return;
    }

    setLeaving(true);
    disablePrevention();
    if (returnPath === 'back') router.back();
    else router.dismissTo({ pathname: returnPath, params: { edited: '1' } });
  };

  const onDelete = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setFailure(null);

    try {
      await deleteTransaction(tx.id);
    } catch {
      busyRef.current = false;
      setBusy(false);
      showFailure(DELETE_ERROR_TEXT);
      return;
    }

    // Xoá khoản duy nhất hôm nay thì cần hẹn lại nhắc 21:00 (Review Focus #4); best-effort.
    try {
      await syncReminders();
    } catch {
      // Bỏ qua: lịch sẽ được làm mới ở lần mở app sau.
    }

    // Số tiền lấy từ bản ghi đã lưu (Review Focus #2), không phải bản nháp.
    setLeaving(true);
    disablePrevention();
    if (returnPath === 'back') router.back();
    else router.dismissTo({ pathname: returnPath, params: { deletedId: tx.id, deletedAmount: String(tx.amount) } });
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View {...swipeHandlers}>
        <View style={styles.handle} />
        <TopBar variant="sheet" title={isExpense ? 'Sửa khoản chi' : 'Sửa khoản thu'} onClose={onClose} />
        <Text style={styles.recordedAt}>{formatRecordedAt(tx.createdAt, tx.date)}</Text>
      </View>

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
      >
        <AmountInput
          ref={amountRef}
          amount={amount}
          tone={isExpense ? 'expense' : 'income'}
          error={amountError}
          focused={!noteFocused}
        />
        {isExpense ? <QuickCategoryChip value={categoryId} onChange={onCategoryChange} /> : null}
        <NoteInput
          placeholder={isExpense ? 'Ghi chú nhanh (không bắt buộc)…' : 'Ví dụ: lương làm thêm, nhà gửi'}
          value={note}
          onChange={(next) => {
            if (!busyRef.current) setNote(next);
          }}
          onFocus={() => setNoteFocused(true)}
          onBlur={() => setNoteFocused(false)}
        />
        <TagPickerButton
          count={selectedTagIds.length}
          onPress={() => setTagPickerOpen(true)}
          disabled={busy || originalTagIds === null}
        />
      </ScrollView>

      <View style={styles.footer}>
        <Button label="Lưu thay đổi" onPress={onSave} disabled={!dirty || !canSaveAmount(amount) || busy} />
        {/* Xoá không hỏi lại: có "Hoàn tác" 8 giây ở Home thay thế (AC6); cách nút chính ≥ 24px để khó bấm nhầm. */}
        <Pressable
          onPress={onDelete}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Xoá khoản này"
          accessibilityState={{ disabled: busy }}
          style={({ pressed }) => [styles.deleteButton, pressed && !busy && styles.pressed]}
        >
          <Text style={[styles.deleteLabel, busy && styles.deleteLabelDisabled]}>Xoá khoản này</Text>
        </Pressable>
        {noteFocused ? null : <NumericKeypad onKey={onKey} onClear={onClearAmount} disabled={busy} />}
      </View>

      {/* Đặt ở đầu màn hình để không che nút Lưu / Xoá và bàn phím số. */}
      <Snackbar
        key={failure?.key ?? 'idle'}
        message={failure?.message ?? ''}
        visible={failure !== null}
        onDismiss={() => setFailure(null)}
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
        title="Bỏ thay đổi?"
        confirmLabel="Bỏ"
        cancelLabel="Tiếp tục sửa"
        confirmVariant="dangerText"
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
  recordedAt: { ...typography.caption, color: colors.textSecondary, paddingHorizontal: spacing.page },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: spacing.page, paddingTop: spacing.lg, paddingBottom: spacing.lg, gap: spacing.lg },
  footer: { paddingHorizontal: spacing.page, paddingBottom: spacing.sm, gap: spacing.sm },
  deleteButton: {
    marginTop: spacing.xl,
    minHeight: spacing.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
  deleteLabel: { ...typography.sectionTitle, color: colors.dangerText, textAlign: 'center' },
  deleteLabelDisabled: { color: colors.textSecondary },
});
