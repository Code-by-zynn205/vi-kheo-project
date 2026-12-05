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
import { applyGoalAmountKey, GOAL_AMOUNT_MAX_ERROR_TEXT } from '@/components/ContributeSheet';
import { EmptyState } from '@/components/EmptyState';
import { NoteInput } from '@/components/NoteInput';
import { NumericKeypad } from '@/components/NumericKeypad';
import { QuickCategoryChip } from '@/components/QuickCategoryChip';
import { Snackbar } from '@/components/Snackbar';
import {
  OptionChip,
  SPLIT_STALE_WARNING,
  SplitCategoriesSheet,
  SplitSummary,
  sumSplits,
} from '@/components/SplitCategoriesSheet';
import { TagPickerButton, TagPickerSheet } from '@/components/TagPickerSheet';
import { TopBar } from '@/components/TopBar';
import { setReportDetailFeedback } from '@/hooks/reportDetailFeedback';
import { useSwipeDownToClose } from '@/hooks/useSwipeDownToClose';
import { buildTransferTitles, readWalletsSafely } from '@/hooks/useWallets';
import { applyAmountKey, canSaveAmount, MAX_AMOUNT, type AmountKey } from '@/logic/amountInput';
import { DEFAULT_EXPENSE_CATEGORY } from '@/logic/categories';
import { isEdited } from '@/logic/editForm';
import { nextMonthOf } from '@/logic/entryOptions';
import { MAX_WALLET_AMOUNT } from '@/logic/wallets';
import { syncReminders } from '@/reminder/scheduler';
import { listCategories } from '@/storage/categories';
import { getTransactionSplits, updateTransactionWithSplits } from '@/storage/splits';
import { getTransactionTags, setTransactionTags } from '@/storage/tags';
import { deleteTransaction, getTransaction, updateTransaction } from '@/storage/transactions';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Category, CategoryId, Transaction, TransactionSplitInput } from '@/types';
import { formatRecordedAt } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const AMOUNT_ERROR_MS = 3000;
const AMOUNT_ERROR_TEXT = `Số tiền tối đa ${formatMoney(MAX_AMOUNT)}`;
const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';
const DELETE_ERROR_TEXT = 'Chưa xoá được. Thử lại.';
const EXCLUDE_REPORT_NOTE = 'Vẫn trừ vào hạn mức ngày, chỉ ẩn khỏi biểu đồ báo cáo';

/** So sánh hai danh sách id nhãn không phụ thuộc thứ tự. */
function sameTagIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

/** So sánh hai bộ phần chia (cả `null`) theo danh mục, số tiền và ghi chú, đúng thứ tự. */
function sameSplits(a: readonly TransactionSplitInput[] | null, b: readonly TransactionSplitInput[] | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.length === b.length &&
    a.every((x, i) => x.categoryId === b[i]?.categoryId && x.amount === b[i]?.amount && (x.note ?? '') === (b[i]?.note ?? ''))
  );
}

/** Trạng thái đọc các phần chia hiện có của khoản `hasSplits` (best-effort). */
type SplitsStatus = 'loading' | 'ready' | 'failed';

type ReturnPath = '/' | '/history' | 'back';

type LoadState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; tx: Transaction };

/**
 * EditTransactionSheet (US06): sửa số tiền, danh mục (khoản chi) và ghi chú của một khoản, hoặc xoá khoản đó.
 * Không đổi loại Chi/Thu và không đổi ngày (BR-11). US13b: khoản chuyển tiền / đối chiếu chỉ sửa số tiền, ghi chú
 * hoặc xoá; cặp chuyển tiền được đồng bộ ở tầng lưu trữ (EC-17). Mở không có `id`, khoản không tồn tại hoặc đã xoá → đóng ngay.
 */
export function EditTransactionSheet() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { id, from } = useLocalSearchParams<{ id?: string; from?: string }>();
  // Mở từ Lịch sử (US08) thì lưu/xoá xong quay về /history; mở từ chi tiết danh mục (US25) thì `router.back()`;
  // mặc định về Home (US06).
  // Mở từ chi tiết ví (US13) cũng `router.back()` và nhận phản hồi như chi tiết danh mục.
  const returnPath: ReturnPath =
    from === 'history' ? '/history' : from === 'report-detail' || from === 'wallet' ? 'back' : '/';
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
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const isExpense = tx.type === 'EXPENSE';
  const isTransfer = tx.type === 'TRANSFER_OUT' || tx.type === 'TRANSFER_IN';
  const isAdjustment = tx.type === 'ADJUSTMENT';
  // US13b: chuyển tiền / đối chiếu không có danh mục, nhãn hay tuỳ chọn thu chi; trần số tiền theo ví.
  const isWalletEntry = isTransfer || isAdjustment;
  const adjustmentDown = isAdjustment && (tx.signedDelta ?? tx.amount) < 0;
  const amountAllowed = (value: number) =>
    isWalletEntry ? Number.isInteger(value) && value >= 1 && value <= MAX_WALLET_AMOUNT : canSaveAmount(value);
  const hadSplits = isExpense && tx.hasSplits === true;
  // US23 AC7: khoản thu có thể mang danh mục thu; khoản chi chia nhỏ thì không có danh mục.
  const originalCategory: CategoryId | null = isExpense
    ? hadSplits
      ? null
      : (tx.categoryId ?? DEFAULT_EXPENSE_CATEGORY)
    : tx.categoryId;

  const [amount, setAmount] = useState(tx.amount);
  const [transferTitle, setTransferTitle] = useState<string | undefined>();
  const [categoryId, setCategoryId] = useState<CategoryId>(tx.categoryId ?? DEFAULT_EXPENSE_CATEGORY);
  const [incomeCategoryId, setIncomeCategoryId] = useState<CategoryId | null>(isExpense ? null : tx.categoryId);
  // US23: danh mục (kể cả đã ẩn) đọc best-effort; chưa đọc được thì chip hiện 6 danh mục hệ thống như cũ.
  const [categories, setCategories] = useState<Category[] | undefined>(undefined);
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
  // US22b: các phần chia hiện có đọc best-effort khi mở. Chưa đọc xong (hoặc lỗi) thì khoá "Chỉnh chia" / "Bỏ chia nhỏ"
  // để không ghi đè phần chia cũ bằng dữ liệu rỗng.
  const [splitsStatus, setSplitsStatus] = useState<SplitsStatus>(hadSplits ? 'loading' : 'ready');
  const [originalSplits, setOriginalSplits] = useState<TransactionSplitInput[] | null>(null);
  const [splits, setSplits] = useState<TransactionSplitInput[] | null>(null);
  const [splitOpen, setSplitOpen] = useState(false);
  // US22a: tuỳ chọn báo cáo / quỹ tháng sau (ngày của khoản đã ghi không đổi – BR-11).
  const originalExclude = isExpense && tx.excludeFromReport === true;
  const originalNextMonth = !isExpense && Boolean(tx.budgetMonth);
  const [excludeFromReport, setExcludeFromReport] = useState(originalExclude);
  const [nextMonthIncome, setNextMonthIncome] = useState(originalNextMonth);

  // Khoá đồng bộ chống bấm đúp Lưu / Xoá trước khi state kịp cập nhật.
  const busyRef = useRef(false);
  const failureCount = useRef(0);
  const repeatRef = useRef<(() => void) | undefined>(undefined);
  const amountRef = useRef<HostInstance>(null);
  const amountErrorTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(amountErrorTimer.current), []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const list = await listCategories({ includeHidden: true });
        if (!cancelled && Array.isArray(list) && list.length > 0) setCategories(list);
      } catch {
        // Giữ danh mục mặc định.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Tên hai ví của lần chuyển, best-effort: không đọc được thì chỉ thiếu dòng này.
  useEffect(() => {
    const peerId = tx.transferPeerId;
    if (!isTransfer || !peerId) return;
    let cancelled = false;
    void (async () => {
      try {
        const [peer, wallets] = await Promise.all([getTransaction(peerId), readWalletsSafely()]);
        if (!cancelled && peer) setTransferTitle(buildTransferTitles([tx, peer], wallets)[tx.id]);
      } catch {
        // Bỏ qua.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isTransfer, tx]);

  useEffect(() => {
    if (isWalletEntry) return;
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
  }, [isWalletEntry, tx.id]);

  useEffect(() => {
    if (!hadSplits) return;
    let cancelled = false;
    Promise.resolve().then(() => getTransactionSplits(tx.id)).then(
        (rows) => {
          if (cancelled) return;
          const loaded = rows.map((row) => ({
            categoryId: row.categoryId,
            amount: row.amount,
            ...(row.note ? { note: row.note } : {}),
          }));
          setOriginalSplits(loaded);
          setSplits(loaded);
          setSplitsStatus('ready');
        },
        () => {
          if (!cancelled) setSplitsStatus('failed');
        },
      );
    return () => {
      cancelled = true;
    };
  }, [hadSplits, tx.id]);

  useEffect(() => {
    if (typeof findNodeHandle !== 'function' || typeof AccessibilityInfo?.setAccessibilityFocus !== 'function') return;
    const node = amountRef.current ? findNodeHandle(amountRef.current) : null;
    if (node != null) AccessibilityInfo.setAccessibilityFocus(node);
  }, []);

  // Review Focus #5: sửa rồi hoàn về giá trị gốc thì không còn là "đã sửa".
  // Còn chia nhỏ khi: khoản cũ chưa bị bỏ chia (kể cả lúc chưa đọc xong), hoặc khoản mới vừa được chia.
  const splitActive = isExpense && (hadSplits ? splitsStatus !== 'ready' || splits !== null : splits !== null);
  const draftCategory: CategoryId | null = isExpense ? (splitActive ? null : categoryId) : incomeCategoryId;
  // Danh mục ẩn không hiện ở chip (màn nhập) trừ khi khoản đang dùng nó (hoặc cha của nó): vẫn thấy và giữ được.
  const keepVisible = new Set<CategoryId>(
    [tx.categoryId, categories?.find((c) => c.id === tx.categoryId)?.parentId ?? null].filter(
      (id): id is CategoryId => id !== null,
    ),
  );
  const chipCategories = categories
    ?.filter((c) => !c.hidden || keepVisible.has(c.id))
    .map((c) => (c.hidden ? { ...c, hidden: false } : c));
  const incomeOptionCount = chipCategories?.filter((c) => c.kind === 'INCOME').length ?? 0;
  const contentEdited = isEdited(
    { amount: tx.amount, categoryId: originalCategory, note: tx.note },
    { amount, categoryId: draftCategory, note },
  );
  const tagsChanged = originalTagIds !== null && !sameTagIds(originalTagIds, selectedTagIds);
  const splitsChanged = isExpense && splitsStatus === 'ready' && !sameSplits(originalSplits, splits);
  const excludeChanged = isExpense && excludeFromReport !== originalExclude;
  const nextMonthChanged = !isExpense && nextMonthIncome !== originalNextMonth;
  const optionsChanged = excludeChanged || nextMonthChanged;
  // US22b AC4: đã chia mà số tiền cha lệch tổng các phần (hoặc chưa đọc được phần chia) thì khoá nút Lưu.
  const splitStale = splitActive && (splits !== null ? sumSplits(splits) !== amount : amount !== tx.amount);
  const dirty = contentEdited || tagsChanged || splitsChanged || optionsChanged;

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
      const result = isWalletEntry ? applyGoalAmountKey(amount, key) : applyAmountKey(amount, key);
      setAmount(result.value);
      if (result.error === 'ERR_AMOUNT_MAX') {
        setAmountError(isWalletEntry ? GOAL_AMOUNT_MAX_ERROR_TEXT : AMOUNT_ERROR_TEXT);
        clearTimeout(amountErrorTimer.current);
        amountErrorTimer.current = setTimeout(() => setAmountError(undefined), AMOUNT_ERROR_MS);
      }
    },
    [amount, isWalletEntry],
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
    if (busyRef.current || !dirty || !amountAllowed(amount) || splitStale) return;
    busyRef.current = true;
    setBusy(true);
    setFailure(null);

    try {
      if (contentEdited || splitsChanged || optionsChanged) {
        // Chỉ gắn các trường US22 khi chúng thật sự đổi: khoản không đụng tới tuỳ chọn mới giữ nguyên bản ghi cũ.
        const next: Transaction = {
          ...tx,
          amount,
          categoryId: draftCategory,
          note,
          ...(splitsChanged ? { hasSplits: splits !== null } : {}),
          ...(excludeChanged ? { excludeFromReport: excludeFromReport } : {}),
          ...(nextMonthChanged
            ? { budgetMonth: nextMonthIncome ? (tx.budgetMonth ?? nextMonthOf(tx.date)) : null }
            : {}),
        };
        if (splitsChanged) {
          await updateTransactionWithSplits(next, splits);
        } else {
          await updateTransaction(next);
        }
      }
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
    if (returnPath === 'back') {
      setReportDetailFeedback({ type: 'edited' });
      router.back();
    } else router.dismissTo({ pathname: returnPath, params: { edited: '1' } });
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
    if (returnPath === 'back') {
      setReportDetailFeedback({ type: 'deleted', id: tx.id, amount: tx.amount });
      router.back();
    } else router.dismissTo({ pathname: returnPath, params: { deletedId: tx.id, deletedAmount: String(tx.amount) } });
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View {...swipeHandlers}>
        <View style={styles.handle} />
        <TopBar
          variant="sheet"
          title={
            isTransfer ? 'Sửa chuyển tiền' : isAdjustment ? 'Sửa đối chiếu số dư' : isExpense ? 'Sửa khoản chi' : 'Sửa khoản thu'
          }
          onClose={onClose}
        />
        <Text style={styles.recordedAt}>{formatRecordedAt(tx.createdAt, tx.date)}</Text>
      </View>

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
      >
        {isTransfer ? (
          <View>
            {transferTitle ? <Text style={styles.walletTitle}>{transferTitle}</Text> : null}
            <Text style={styles.caption}>Sửa hoặc xoá sẽ áp dụng cho cả hai ví.</Text>
          </View>
        ) : null}
        {isAdjustment ? (
          <Text style={styles.caption}>
            {adjustmentDown ? 'Điều chỉnh giảm số dư ví' : 'Điều chỉnh tăng số dư ví'}
          </Text>
        ) : null}
        <AmountInput
          ref={amountRef}
          amount={amount}
          // `expense` là màu chữ trung tính: dùng cho cả chuyển tiền.
          tone={isExpense || isTransfer || adjustmentDown ? 'expense' : 'income'}
          error={amountError}
          focused={!noteFocused}
        />
        {isExpense && splitActive && splits !== null ? (
          <SplitSummary
            splits={splits}
            categories={categories}
            stale={splitStale}
            onEdit={() => setSplitOpen(true)}
            onClear={() => setSplits(null)}
            disabled={busy || splitsStatus !== 'ready'}
          />
        ) : null}
        {isExpense && splitActive && splits === null ? (
          // Đang đọc (hoặc không đọc được) các phần chia: chưa cho chỉnh để khỏi ghi đè dữ liệu cũ.
          <View style={styles.chipRow}>
            <Text style={styles.caption}>
              {splitsStatus === 'failed' ? 'Không tải được các phần chia' : 'Đang tải các phần chia…'}
            </Text>
            {splitStale ? (
              <Text style={styles.staleText} accessibilityRole="alert">
                {SPLIT_STALE_WARNING}
              </Text>
            ) : null}
          </View>
        ) : null}
        {isExpense && !splitActive ? (
          <QuickCategoryChip value={categoryId} onChange={onCategoryChange} categories={chipCategories} />
        ) : null}
        {tx.type === 'INCOME' && incomeOptionCount >= 2 ? (
          <QuickCategoryChip
            value={incomeCategoryId}
            onChange={(next) => !busyRef.current && setIncomeCategoryId(next)}
            onDeselect={() => !busyRef.current && setIncomeCategoryId(null)}
            categories={chipCategories}
            kind="INCOME"
          />
        ) : null}
        <NoteInput
          placeholder={
            isExpense
              ? 'Ghi chú nhanh (không bắt buộc)…'
              : isWalletEntry
                ? 'Ghi chú (không bắt buộc)…'
                : 'Ví dụ: lương làm thêm, nhà gửi'
          }
          value={note}
          onChange={(next) => {
            if (!busyRef.current) setNote(next);
          }}
          onFocus={() => setNoteFocused(true)}
          onBlur={() => setNoteFocused(false)}
        />
        {isWalletEntry ? null : (
          <View style={styles.chipRow}>
            {isExpense && !splitActive ? (
              <OptionChip label="Chia danh mục" onPress={() => setSplitOpen(true)} disabled={busy || amount <= 0} />
            ) : null}
            {isExpense ? (
              <OptionChip
                label="Không tính vào báo cáo"
                role="switch"
                active={excludeFromReport}
                onPress={() => setExcludeFromReport((v) => !v)}
                disabled={busy}
                hint={EXCLUDE_REPORT_NOTE}
              />
            ) : (
              <OptionChip
                label="Tính vào quỹ tháng sau"
                role="switch"
                active={nextMonthIncome}
                onPress={() => setNextMonthIncome((v) => !v)}
                disabled={busy}
              />
            )}
          </View>
        )}
        {isExpense && excludeFromReport ? <Text style={styles.caption}>{EXCLUDE_REPORT_NOTE}</Text> : null}
        {isWalletEntry ? null : (
          <TagPickerButton
            count={selectedTagIds.length}
            onPress={() => setTagPickerOpen(true)}
            disabled={busy || originalTagIds === null}
          />
        )}
        {/* Xoá không hỏi lại: có "Hoàn tác" 8 giây ở màn quay về thay thế (AC6); nằm cuối vùng cuộn, tách khỏi nút Lưu ghim ở dưới. */}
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
      </ScrollView>

      <View style={styles.footer}>
        <Button
          label="Lưu thay đổi"
          onPress={onSave}
          disabled={!dirty || !amountAllowed(amount) || busy || splitStale}
        />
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

      <SplitCategoriesSheet
        visible={splitOpen}
        totalAmount={amount}
        initialSplits={splits}
        defaultCategoryId={categoryId}
        categories={categories}
        onConfirm={(next) => {
          setSplits(next);
          setSplitOpen(false);
        }}
        onClose={() => setSplitOpen(false)}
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

const createStyles = (colors: ThemeColors) => StyleSheet.create({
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
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  caption: { ...typography.caption, color: colors.textSecondary },
  walletTitle: { ...typography.sectionTitle, color: colors.textPrimary },
  staleText: { ...typography.body, color: colors.dangerText },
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
