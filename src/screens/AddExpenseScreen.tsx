import { useFocusEffect, usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, ScrollView, StyleSheet, Text, View, type HostInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmountInput } from '@/components/AmountInput';
import { Button } from '@/components/Button';
import { CalendarSheet } from '@/components/CalendarSheet';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { NoteInput } from '@/components/NoteInput';
import { NumericKeypad } from '@/components/NumericKeypad';
import { QuickCategoryChip } from '@/components/QuickCategoryChip';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Snackbar } from '@/components/Snackbar';
import { OptionChip, SplitCategoriesSheet, SplitSummary, sumSplits } from '@/components/SplitCategoriesSheet';
import { TagPickerButton, TagPickerSheet } from '@/components/TagPickerSheet';
import { TopBar } from '@/components/TopBar';
import { applyAmountKey, canSaveAmount, MAX_AMOUNT, type AmountKey } from '@/logic/amountInput';
import { DEFAULT_EXPENSE_CATEGORY } from '@/logic/categories';
import { createTransaction, type CreateTransactionInput } from '@/logic/createTransaction';
import { MAX_PAST_DAYS, nextMonthOf, validateEntryDate } from '@/logic/entryOptions';
import { DEFAULT_WALLET_ID } from '@/logic/wallets';
import { shouldInviteReminder } from '@/logic/reminderSchedule';
import { useSwipeDownToClose } from '@/hooks/useSwipeDownToClose';
import { readWalletsSafely } from '@/hooks/useWallets';
import { syncReminders } from '@/reminder/scheduler';
import { listCategories } from '@/storage/categories';
import { getSettings, updateSettings } from '@/storage/settings';
import { saveTransactionWithSplits } from '@/storage/splits';
import { setTransactionTags } from '@/storage/tags';
import { countAllTransactions, saveTransaction } from '@/storage/transactions';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Category, CategoryId, TransactionSplitInput, TransactionType, Wallet } from '@/types';
import { addDays, formatFullDate, toLocalDate } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const AMOUNT_ERROR_MS = 3000;
const AMOUNT_ERROR_TEXT = `Số tiền tối đa ${formatMoney(MAX_AMOUNT)}`;
const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';
const EXCLUDE_REPORT_NOTE = 'Vẫn trừ vào hạn mức ngày, chỉ ẩn khỏi biểu đồ báo cáo';

const MODE_OPTIONS = [
  { value: 'EXPENSE', label: 'Chi' },
  { value: 'INCOME', label: 'Thu' },
] as const;

interface WalletChoices {
  /** Chỉ ví đang hoạt động; rỗng khi không đọc được. */
  active: Wallet[];
  defaultId: string;
}

// US13a: best-effort — không đọc được ví hay cài đặt thì vẫn ghi vào ví khởi tạo như trước.
async function readWalletChoices(): Promise<WalletChoices> {
  const active = (await readWalletsSafely()).filter((w) => w.status === 'ACTIVE');
  // Chỉ có một ví đang dùng thì đó là ví ghi, không cần đọc cài đặt (`getSettings` có thể phải tạo dòng cài đặt).
  if (active.length === 1) return { active, defaultId: active[0].id };
  let defaultId = DEFAULT_WALLET_ID;
  try {
    defaultId = (await getSettings())?.defaultWalletId ?? DEFAULT_WALLET_ID;
  } catch {
    // Giữ ví khởi tạo.
  }
  return { active, defaultId };
}

/** Ví sẽ ghi: ví người dùng vừa chọn, không thì ví mặc định (đã lưu trữ thì lấy ví đang dùng đầu tiên). */
function resolveWalletId(picked: string | null, choices: WalletChoices): string {
  const { active, defaultId } = choices;
  if (picked !== null && active.some((w) => w.id === picked)) return picked;
  if (active.length === 0 || active.some((w) => w.id === defaultId)) return defaultId;
  return active[0].id;
}

/**
 * AddExpenseScreen: ghi khoản chi (US01) và khoản thu (US07) qua công tắc Chi | Thu.
 * Mặc định mở ở chế độ Chi; đổi chế độ giữ nguyên số tiền, ghi chú và danh mục đã chọn.
 */
export function AddExpenseScreen() {
  const styles = useThemedStyles(createStyles);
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
  // US22a: ngày ghi. `null` = hôm nay (lấy tại lúc bấm Lưu, luồng ghi nhanh không đổi).
  const [entryDate, setEntryDate] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | undefined>();
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [excludeFromReport, setExcludeFromReport] = useState(false);
  const [nextMonthIncome, setNextMonthIncome] = useState(false);
  // US22b: các phần chia danh mục; `null` = không chia (một danh mục như cũ).
  const [splits, setSplits] = useState<TransactionSplitInput[] | null>(null);
  const [splitOpen, setSplitOpen] = useState(false);
  // US23: danh mục đang hiện (cha + con, chi + thu). Chưa đọc được thì dùng 6 danh mục chi hệ thống như cũ.
  const [categories, setCategories] = useState<Category[] | undefined>(undefined);
  // US23 AC7: danh mục của khoản thu là tuỳ chọn; để trống thì lưu như trước (không danh mục).
  const [incomeCategoryId, setIncomeCategoryId] = useState<CategoryId | null>(null);
  // US13a: ví ghi khoản. Chip chọn ví là phụ: không chạm vẫn ghi vào ví mặc định (AC6).
  const [walletChoices, setWalletChoices] = useState<WalletChoices | null>(null);
  const [pickedWalletId, setPickedWalletId] = useState<string | null>(null);
  const [walletPickerOpen, setWalletPickerOpen] = useState(false);
  const walletChoicesRef = useRef<WalletChoices | null>(null);
  const walletLoadRef = useRef<Promise<WalletChoices> | null>(null);

  // Khoá đồng bộ chống bấm Lưu hai lần trước khi state kịp cập nhật (EC-11).
  const savingRef = useRef(false);
  const repeatRef = useRef<(() => void) | undefined>(undefined);
  const amountRef = useRef<HostInstance>(null);
  const amountErrorTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(amountErrorTimer.current), []);

  // Best-effort: lỗi đọc (hoặc chưa có bảng) thì giữ 6 danh mục hệ thống, không chặn việc ghi khoản.
  // Đọc lại mỗi lần màn lấy lại focus để danh mục vừa tạo ở màn "Tuỳ chỉnh" hiện ngay khi quay về.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void (async () => {
        try {
          const list = await listCategories();
          if (!cancelled && Array.isArray(list) && list.length > 0) setCategories(list);
        } catch {
          // Giữ danh mục mặc định.
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const load = readWalletChoices();
      walletLoadRef.current = load;
      void load.then((choices) => {
        if (cancelled) return;
        walletChoicesRef.current = choices;
        setWalletChoices(choices);
      });
      return () => {
        cancelled = true;
      };
    }, []),
  );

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
  // Chỉ hiện chọn danh mục thu khi có từ 2 danh mục thu trở lên (còn mỗi "Thu nhập" thì giữ màn thu như cũ).
  const incomeOptionCount = categories?.filter((c) => c.kind === 'INCOME' && !c.hidden).length ?? 0;
  const today = toLocalDate(new Date());
  // US22b AC4: đã chia nhưng số tiền cha đổi làm lệch tổng thì cảnh báo và khoá nút Lưu.
  const activeSplits = isExpense ? splits : null;
  const splitStale = activeSplits !== null && sumSplits(activeSplits) !== amount;

  const onSelectDate = (date: string) => {
    const nowDate = toLocalDate(new Date());
    const check = validateEntryDate(date, nowDate);
    if (!check.ok) {
      setDateError(check.message);
      return;
    }
    setDateError(undefined);
    setEntryDate(date === nowDate ? null : date);
  };

  const selectedWalletId = walletChoices ? resolveWalletId(pickedWalletId, walletChoices) : null;
  const selectedWallet = walletChoices?.active.find((w) => w.id === selectedWalletId);
  // Chỉ có một ví thì không có gì để chọn: màn nhập giữ như cũ.
  const showWalletChip = (walletChoices?.active.length ?? 0) >= 2 && selectedWallet !== undefined;

  const onClose = () => router.back();
  // Vuốt xuống đi chung đường đóng với nút X (usePreventRemove quyết định hỏi hay đóng ngay).
  const swipeHandlers = useSwipeDownToClose(onClose);

  const onDiscard = () => {
    setConfirmOpen(false);
    setLeaving(true);
    repeatRef.current?.();
  };

  const onSave = async () => {
    if (savingRef.current || !canSaveAmount(amount) || splitStale) return;

    // Ngày của khoản chi/thu lấy tại lúc bấm Lưu, không phải lúc mở màn (Review Focus #1).
    const now = new Date();
    if (entryDate !== null) {
      const check = validateEntryDate(entryDate, toLocalDate(now));
      if (!check.ok) {
        setDateError(check.message);
        return;
      }
    }

    savingRef.current = true;
    setSaving(true);
    setSaveFailed(false);

    try {
      // Chỉ gắn các trường US22 khi người dùng chạm vào tuỳ chọn tương ứng: luồng ghi nhanh giữ nguyên đầu vào cũ.
      const input: CreateTransactionInput = {
        type: mode,
        amount,
        categoryId: isExpense ? categoryId : null,
        note,
        ...(entryDate !== null ? { date: entryDate } : {}),
        ...(isExpense && excludeFromReport ? { excludeFromReport: true } : {}),
        ...(!isExpense && nextMonthIncome ? { budgetMonth: nextMonthOf(entryDate ?? toLocalDate(now)) } : {}),
        ...(activeSplits !== null ? { hasSplits: true } : {}),
      };
      // Bấm Lưu trước khi đọc xong ví thì chờ, để không ghi nhầm ra khỏi ví mặc định.
      const choices = walletChoicesRef.current ??
        (await walletLoadRef.current) ?? { active: [], defaultId: DEFAULT_WALLET_ID };
      const created = { ...createTransaction(input, now), walletId: resolveWalletId(pickedWalletId, choices) };
      // US23 AC7: khoản thu giữ danh mục thu người dùng đã chọn (không chọn thì vẫn không có danh mục).
      const transaction =
        !isExpense && incomeCategoryId !== null ? { ...created, categoryId: incomeCategoryId } : created;
      if (activeSplits !== null) {
        await saveTransactionWithSplits(transaction, activeSplits);
      } else {
        await saveTransaction(transaction);
      }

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
        {activeSplits !== null ? (
          <SplitSummary
            splits={activeSplits}
            categories={categories}
            stale={splitStale}
            onEdit={() => setSplitOpen(true)}
            onClear={() => setSplits(null)}
            disabled={saving}
          />
        ) : null}
        {isExpense && splits === null ? (
          <QuickCategoryChip
            value={categoryId}
            onChange={setCategoryId}
            categories={categories}
            onManagePress={() => router.push('/categories')}
          />
        ) : null}
        {!isExpense && incomeOptionCount >= 2 ? (
          <View style={styles.incomeCategory}>
            <Text style={styles.caption}>Danh mục thu (không bắt buộc)</Text>
            <QuickCategoryChip
              value={incomeCategoryId}
              onChange={setIncomeCategoryId}
              onDeselect={() => setIncomeCategoryId(null)}
              categories={categories}
              kind="INCOME"
              onManagePress={() => router.push('/categories')}
            />
          </View>
        ) : null}
        <NoteInput
          placeholder={isExpense ? 'Ghi chú nhanh (không bắt buộc)…' : 'Ví dụ: lương làm thêm, nhà gửi'}
          value={note}
          onChange={setNote}
          onFocus={() => setNoteFocused(true)}
          onBlur={() => setNoteFocused(false)}
        />
        <View style={styles.chipRow}>
          {showWalletChip ? (
            <OptionChip
              label={`Ví: ${selectedWallet.name}`}
              active={walletPickerOpen}
              onPress={() => setWalletPickerOpen((v) => !v)}
              disabled={saving}
              hint="Chọn ví ghi khoản"
            />
          ) : null}
          <OptionChip
            label={entryDate === null ? 'Hôm nay' : formatFullDate(entryDate)}
            active={entryDate !== null}
            onPress={() => setCalendarOpen(true)}
            disabled={saving}
            hint="Chọn ngày ghi khoản"
          />
          {isExpense && splits === null ? (
            <OptionChip label="Chia danh mục" onPress={() => setSplitOpen(true)} disabled={saving || amount <= 0} />
          ) : null}
          {isExpense ? (
            <OptionChip
              label="Không tính vào báo cáo"
              role="switch"
              active={excludeFromReport}
              onPress={() => setExcludeFromReport((v) => !v)}
              disabled={saving}
              hint={EXCLUDE_REPORT_NOTE}
            />
          ) : (
            <OptionChip
              label="Tính vào quỹ tháng sau"
              role="switch"
              active={nextMonthIncome}
              onPress={() => setNextMonthIncome((v) => !v)}
              disabled={saving}
            />
          )}
        </View>
        {showWalletChip && walletPickerOpen ? (
          <View style={styles.walletPicker}>
            <Text style={styles.caption}>{isExpense ? 'Chi từ ví' : 'Thu vào ví'}</Text>
            <View style={styles.chipRow}>
              {walletChoices!.active.map((wallet) => (
                <OptionChip
                  key={wallet.id}
                  label={wallet.name}
                  active={wallet.id === selectedWalletId}
                  onPress={() => {
                    setPickedWalletId(wallet.id);
                    setWalletPickerOpen(false);
                  }}
                  disabled={saving}
                />
              ))}
            </View>
          </View>
        ) : null}
        {entryDate !== null ? (
          <Text style={styles.caption}>{`Khoản này sẽ tính vào ngày ${entryDate.slice(8, 10)}/${entryDate.slice(5, 7)}`}</Text>
        ) : null}
        {dateError ? (
          <Text style={styles.errorText} accessibilityRole="alert">
            {dateError}
          </Text>
        ) : null}
        {isExpense && excludeFromReport ? <Text style={styles.caption}>{EXCLUDE_REPORT_NOTE}</Text> : null}
        <TagPickerButton count={selectedTagIds.length} onPress={() => setTagPickerOpen(true)} disabled={saving} />
      </ScrollView>

      <View style={styles.footer}>
        <Button
          label={isExpense ? 'Lưu khoản chi' : 'Lưu khoản thu'}
          onPress={onSave}
          disabled={!canSaveAmount(amount) || saving || splitStale}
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

      <CalendarSheet
        visible={calendarOpen}
        selectedDate={entryDate ?? today}
        minDate={addDays(today, -MAX_PAST_DAYS)}
        maxDate={today}
        onSelectDate={onSelectDate}
        onClose={() => setCalendarOpen(false)}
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
        title="Bỏ khoản đang nhập?"
        confirmLabel="Bỏ"
        cancelLabel="Tiếp tục nhập"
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
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: spacing.page, paddingBottom: spacing.lg, gap: spacing.lg },
  incomeCategory: { gap: spacing.sm },
  walletPicker: { gap: spacing.sm },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  caption: { ...typography.caption, color: colors.textSecondary },
  errorText: { ...typography.caption, color: colors.dangerText },
  footer: { paddingHorizontal: spacing.page, paddingBottom: spacing.sm, gap: spacing.sm },
});
