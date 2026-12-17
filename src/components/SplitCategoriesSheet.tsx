import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { applyAmountKey, clampNote, MAX_AMOUNT, type AmountKey } from '@/logic/amountInput';
import { CATEGORIES, DEFAULT_EXPENSE_CATEGORY, resolveCategoryMeta } from '@/logic/categories';
import { MAX_SPLIT_ROWS, MIN_SPLIT_ROWS, validateSplits } from '@/logic/entryOptions';
import { resolveCategoryColor, type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Category, CategoryId, TransactionSplitInput } from '@/types';
import { formatMoney } from '@/utils/formatMoney';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { NumericKeypad } from './NumericKeypad';
import { TopBar } from './TopBar';

const AMOUNT_ERROR_MS = 3000;
const AMOUNT_ERROR_TEXT = `Số tiền tối đa ${formatMoney(MAX_AMOUNT)}`;
const NOTE_PLACEHOLDER = 'Ghi chú (không bắt buộc)';

/** Văn bản dùng chung cho AddExpenseScreen / EditTransactionSheet (SplitCategoriesSheet.md mục 3, 4). */
export const SPLIT_STALE_WARNING = 'Số tiền đã đổi, cần chia lại danh mục';

/** Tên danh mục để hiển thị: ưu tiên danh mục tự tạo (`categories`), rồi 7 danh mục hệ thống, mã lạ thì về "Khác". */
function categoryName(id: CategoryId, categories?: readonly Category[]): string {
  return resolveCategoryMeta(id, categories).name;
}

/** Danh mục chi chọn được: chưa ẩn (đã ẩn vẫn hiện nếu một phần đang dùng nó); không có `categories` thì 6 danh mục hệ thống. */
function expenseOptions(
  categories: readonly Category[] | undefined,
  usedIds: ReadonlySet<CategoryId>,
): readonly Pick<Category, 'id'>[] {
  return categories ? categories.filter((c) => c.kind === 'EXPENSE' && (!c.hidden || usedIds.has(c.id))) : CATEGORIES;
}

/** Danh mục chi đầu tiên chưa có trong `used`; hết chỗ thì về danh mục mặc định. */
function pickUnused(
  categories: readonly Category[] | undefined,
  used: ReadonlySet<CategoryId>,
): CategoryId {
  return expenseOptions(categories, used).find((c) => !used.has(c.id))?.id ?? DEFAULT_EXPENSE_CATEGORY;
}

/** Tổng các phần chia (số nguyên VND). */
export function sumSplits(splits: readonly TransactionSplitInput[]): number {
  return splits.reduce((acc, s) => acc + s.amount, 0);
}

interface DraftRow {
  key: number;
  categoryId: CategoryId;
  amount: number;
  note: string;
}

interface SplitCategoriesSheetProps {
  visible: boolean;
  /** Số tiền khoản cha: tổng các phần phải bằng đúng số này (BR-14). */
  totalAmount: number;
  /** Các phần đã chia trước đó (mở lại để chỉnh); không có thì mở 2 phần trống. */
  initialSplits?: readonly TransactionSplitInput[] | null;
  /** Danh mục đang chọn ở màn ghi, dùng làm danh mục của phần đầu khi mở mới. */
  defaultCategoryId?: CategoryId;
  /** US23: danh mục (kể cả tự tạo) để chọn và hiện tên/icon/màu; không truyền thì dùng 6 danh mục chi hệ thống. */
  categories?: readonly Category[];
  onConfirm: (splits: TransactionSplitInput[]) => void;
  onClose: () => void;
}

/** Sheet chia một khoản chi vào 2–6 danh mục (US22b, SplitCategoriesSheet.md mục 2). */
export function SplitCategoriesSheet({
  visible,
  totalAmount,
  initialSplits,
  defaultCategoryId,
  categories,
  onConfirm,
  onClose,
}: SplitCategoriesSheetProps) {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [activeKey, setActiveKey] = useState<number | null>(null);
  const [pickerKey, setPickerKey] = useState<number | null>(null);
  const [noteFocused, setNoteFocused] = useState(false);
  const [amountError, setAmountError] = useState<string | undefined>();
  const keyCounter = useRef(0);
  const errorTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const initialRef = useRef({ initialSplits, defaultCategoryId, totalAmount, categories });
  initialRef.current = { initialSplits, defaultCategoryId, totalAmount, categories };

  useEffect(() => () => clearTimeout(errorTimer.current), []);

  // Mỗi lần mở: dựng lại bản nháp từ các phần đã chia (nếu có) hoặc 2 phần trống.
  useEffect(() => {
    if (!visible) return;
    const { initialSplits: initial, defaultCategoryId: fallback } = initialRef.current;
    const nextKey = () => ++keyCounter.current;
    let draft: DraftRow[];
    if (initial && initial.length >= MIN_SPLIT_ROWS) {
      draft = initial.map((s) => ({ key: nextKey(), categoryId: s.categoryId, amount: s.amount, note: s.note ?? '' }));
    } else {
      const first = fallback ?? DEFAULT_EXPENSE_CATEGORY;
      const second = pickUnused(initialRef.current.categories, new Set([first]));
      draft = [
        { key: nextKey(), categoryId: first, amount: Math.max(0, initialRef.current.totalAmount), note: '' },
        { key: nextKey(), categoryId: second, amount: 0, note: '' },
      ];
    }
    setRows(draft);
    setActiveKey(draft[0]?.key ?? null);
    setPickerKey(null);
    setNoteFocused(false);
    setAmountError(undefined);
  }, [visible]);

  const options = expenseOptions(categories, new Set(rows.map((r) => r.categoryId)));

  const sum = rows.reduce((acc, r) => acc + r.amount, 0);
  const remaining = totalAmount - sum;
  const inputs: TransactionSplitInput[] = rows.map((r) => {
    const note = r.note.trim();
    return { categoryId: r.categoryId, amount: r.amount, ...(note ? { note } : {}) };
  });
  const validation = validateSplits(totalAmount, inputs);
  // ERR_SPLIT_SUM_MISMATCH khi tổng chưa khớp; các lỗi khác (phần 0đ) lấy nguyên thông báo từ validateSplits.
  const errorLine = remaining !== 0 ? `Tổng các phần phải bằng ${formatMoney(totalAmount)}` : validation.ok ? null : validation.message;

  const summary =
    remaining === 0
      ? { text: `Đã khớp tổng ${formatMoney(totalAmount)}`, style: styles.summaryOk }
      : remaining < 0
        ? { text: `Vượt tổng ${formatMoney(-remaining)}`, style: styles.summaryOver }
        : {
            text: `Đã chia: ${formatMoney(sum)} · Còn lại: ${formatMoney(remaining)}`,
            style: styles.summaryText,
          };

  const onKey = useCallback(
    (key: AmountKey) => {
      if (activeKey === null) return;
      setRows((current) =>
        current.map((r) => {
          if (r.key !== activeKey) return r;
          const result = applyAmountKey(r.amount, key);
          if (result.error === 'ERR_AMOUNT_MAX') {
            setAmountError(AMOUNT_ERROR_TEXT);
            clearTimeout(errorTimer.current);
            errorTimer.current = setTimeout(() => setAmountError(undefined), AMOUNT_ERROR_MS);
          }
          return { ...r, amount: result.value };
        }),
      );
    },
    [activeKey],
  );

  const onClearAmount = useCallback(() => {
    if (activeKey === null) return;
    setRows((current) => current.map((r) => (r.key === activeKey ? { ...r, amount: 0 } : r)));
  }, [activeKey]);

  const updateRow = (key: number, patch: Partial<DraftRow>) =>
    setRows((current) => current.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const addRow = () => {
    if (rows.length >= MAX_SPLIT_ROWS) return;
    const used = new Set(rows.map((r) => r.categoryId));
    const categoryId = pickUnused(categories, used);
    const key = ++keyCounter.current;
    setRows((current) => [...current, { key, categoryId, amount: 0, note: '' }]);
    setActiveKey(key);
    setPickerKey(null);
  };

  const removeRow = (key: number) => {
    if (rows.length <= MIN_SPLIT_ROWS) return;
    const next = rows.filter((r) => r.key !== key);
    setRows(next);
    if (activeKey === key) setActiveKey(next[0]?.key ?? null);
    if (pickerKey === key) setPickerKey(null);
  };

  const onConfirmPress = () => {
    if (!validation.ok) return;
    onConfirm(inputs);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']} accessibilityViewIsModal>
        <TopBar variant="sheet" title="Chia nhiều danh mục" onClose={onClose} />

        <View style={styles.summaryBar}>
          <Text style={styles.totalText}>{`Tổng khoản chi: ${formatMoney(totalAmount)}`}</Text>
          <Text style={[styles.summaryBase, summary.style]} accessibilityLiveRegion="polite">
            {summary.text}
          </Text>
        </View>

        <ScrollView
          style={styles.body}
          contentContainerStyle={styles.bodyContent}
          keyboardShouldPersistTaps="handled"
        >
          {rows.map((row, index) => {
            const active = row.key === activeKey;
            const pickerOpen = row.key === pickerKey;
            const meta = resolveCategoryMeta(row.categoryId, categories);
            const name = meta.name;
            return (
              <View key={row.key} style={[styles.row, active && styles.rowActive]}>
                <View style={styles.rowHead}>
                  <Pressable
                    onPress={() => {
                      setActiveKey(row.key);
                      setPickerKey(pickerOpen ? null : row.key);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Danh mục phần ${index + 1}: ${name}`}
                    accessibilityState={{ expanded: pickerOpen }}
                    style={styles.categoryButton}
                  >
                    <Icon name={meta.iconKey as IconName} color={resolveCategoryColor(meta.colorKey, colors)} />
                    <Text style={styles.categoryName} numberOfLines={1}>
                      {name}
                    </Text>
                  </Pressable>
                  {rows.length > MIN_SPLIT_ROWS ? (
                    <Pressable
                      onPress={() => removeRow(row.key)}
                      accessibilityRole="button"
                      accessibilityLabel={`Xoá phần ${index + 1}`}
                      style={styles.deleteButton}
                    >
                      <Icon name="close" color={colors.textSecondary} />
                    </Pressable>
                  ) : null}
                </View>

                {pickerOpen ? (
                  <View style={styles.picker} accessibilityRole="radiogroup">
                    {options.map((option) => {
                      const category = resolveCategoryMeta(option.id, categories);
                      const selected = category.id === row.categoryId;
                      return (
                        <Pressable
                          key={option.id}
                          onPress={() => {
                            updateRow(row.key, { categoryId: category.id });
                            setPickerKey(null);
                          }}
                          accessibilityRole="radio"
                          accessibilityLabel={category.name}
                          accessibilityState={{ selected, checked: selected }}
                          style={[styles.pickerChip, selected ? styles.pickerChipSelected : styles.pickerChipIdle]}
                        >
                          <Icon name={category.iconKey as IconName} color={resolveCategoryColor(category.colorKey, colors)} size={20} />
                          <Text style={[styles.pickerName, selected && styles.pickerNameSelected]} numberOfLines={1}>
                            {category.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}

                <View style={styles.rowFields}>
                  <Pressable
                    onPress={() => {
                      setActiveKey(row.key);
                      setPickerKey(null);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Số tiền phần ${index + 1}: ${formatMoney(row.amount)}`}
                    accessibilityState={{ selected: active }}
                    style={[styles.amountField, active ? styles.amountFieldActive : styles.amountFieldIdle]}
                  >
                    <Text style={styles.amountText} numberOfLines={1}>
                      {formatMoney(row.amount)}
                    </Text>
                  </Pressable>
                  <TextInput
                    value={row.note}
                    onChangeText={(text) => updateRow(row.key, { note: clampNote(text) })}
                    onFocus={() => {
                      setActiveKey(row.key);
                      setNoteFocused(true);
                    }}
                    onBlur={() => setNoteFocused(false)}
                    placeholder={NOTE_PLACEHOLDER}
                    placeholderTextColor={colors.textSecondary}
                    returnKeyType="done"
                    submitBehavior="blurAndSubmit"
                    accessibilityLabel={`Ghi chú phần ${index + 1}`}
                    style={styles.noteInput}
                  />
                </View>
              </View>
            );
          })}

          {rows.length < MAX_SPLIT_ROWS ? (
            <Button label="+ Thêm danh mục" variant="secondary" onPress={addRow} />
          ) : null}
        </ScrollView>

        <View style={styles.footer}>
          {amountError ? (
            <Text style={styles.errorText} accessibilityRole="alert">
              {amountError}
            </Text>
          ) : null}
          {errorLine ? (
            <Text style={styles.errorText} accessibilityRole="alert">
              {errorLine}
            </Text>
          ) : null}
          <Button label="Xác nhận chia" onPress={onConfirmPress} disabled={!validation.ok} />
          {noteFocused ? null : <NumericKeypad onKey={onKey} onClear={onClearAmount} />}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

interface OptionChipProps {
  label: string;
  onPress: () => void;
  /** Đang bật (công tắc) hoặc đã chọn (ví dụ ngày quá khứ): nền và viền màu chính. */
  active?: boolean;
  disabled?: boolean;
  /** `switch` cho công tắc bật/tắt; mặc định `button`. */
  role?: 'button' | 'switch';
  hint?: string;
}

/** Chip tuỳ chọn gọn cao 48px dưới ô ghi chú (AddExpenseScreen / EditTransactionSheet). */
export function OptionChip({ label, onPress, active = false, disabled = false, role = 'button', hint }: OptionChipProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={role === 'switch' ? { checked: active, disabled } : { selected: active, disabled }}
      style={({ pressed }) => [
        styles.chip,
        active && styles.chipActive,
        disabled && styles.chipDisabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <Text style={[styles.chipLabel, active && styles.chipLabelActive, disabled && styles.chipLabelDisabled]}>
        {label}
      </Text>
    </Pressable>
  );
}

interface SplitSummaryProps {
  splits: readonly TransactionSplitInput[];
  /** US23: danh mục tự tạo để hiện đúng tên. */
  categories?: readonly Category[];
  /** Tổng các phần không còn khớp số tiền cha (BR-14): hiện cảnh báo, caller khoá nút Lưu. */
  stale: boolean;
  onEdit: () => void;
  onClear: () => void;
  disabled?: boolean;
}

/** Tóm tắt "Đã chia k danh mục" kèm nút "Chỉnh chia" và "Bỏ chia nhỏ" (thay QuickCategoryChip khi đã chia). */
export function SplitSummary({ splits, categories, stale, onEdit, onClear, disabled = false }: SplitSummaryProps) {
  const styles = useThemedStyles(createStyles);
  const names = splits.map((s) => `${categoryName(s.categoryId, categories)} ${formatMoney(s.amount)}`).join(', ');
  return (
    <View style={styles.summaryCard}>
      <Text style={styles.summaryCardText}>{`Đã chia ${splits.length} danh mục: ${names}`}</Text>
      {stale ? (
        <Text style={styles.staleText} accessibilityRole="alert">
          {SPLIT_STALE_WARNING}
        </Text>
      ) : null}
      <View style={styles.summaryActions}>
        <Button label="Chỉnh chia" variant="secondary" onPress={onEdit} disabled={disabled} style={styles.flex} />
        <Button label="Bỏ chia nhỏ" variant="text" onPress={onClear} disabled={disabled} style={styles.flex} />
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  summaryBar: {
    paddingHorizontal: spacing.page,
    paddingVertical: spacing.sm,
    gap: spacing.xs,
    backgroundColor: colors.bgCard,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  totalText: { ...typography.sectionTitle, color: colors.textPrimary },
  summaryBase: { ...typography.body },
  summaryText: { color: colors.textSecondary },
  summaryOk: { color: colors.successText },
  summaryOver: { color: colors.dangerText },
  body: { flex: 1 },
  bodyContent: { padding: spacing.page, gap: spacing.md },
  row: {
    padding: spacing.md,
    gap: spacing.sm,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
  },
  rowActive: { borderColor: colors.primary },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  categoryButton: {
    flex: 1,
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.control,
    backgroundColor: colors.bgPage,
  },
  categoryName: { flex: 1, ...typography.body, color: colors.textPrimary },
  deleteButton: {
    width: spacing.touch,
    height: spacing.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  picker: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pickerChip: {
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.control,
    borderWidth: 1,
  },
  pickerChipIdle: { backgroundColor: colors.bgCard, borderColor: colors.border },
  pickerChipSelected: { backgroundColor: colors.primaryLight, borderColor: colors.primary, borderWidth: 2 },
  pickerName: { ...typography.caption, color: colors.textPrimary, flexShrink: 1 },
  pickerNameSelected: { ...typography.captionStrong, color: colors.primary },
  rowFields: { flexDirection: 'row', gap: spacing.sm },
  amountField: {
    flex: 2,
    minHeight: spacing.touch,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.control,
    borderWidth: 1,
    backgroundColor: colors.bgCard,
  },
  amountFieldIdle: { borderColor: colors.border },
  amountFieldActive: { borderColor: colors.primary, borderWidth: 2 },
  amountText: { ...typography.sectionTitle, color: colors.textPrimary },
  noteInput: {
    flex: 3,
    minHeight: spacing.touch,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
    ...typography.body,
    color: colors.textPrimary,
  },
  footer: {
    paddingHorizontal: spacing.page,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
    backgroundColor: colors.bgPage,
  },
  errorText: { ...typography.body, color: colors.dangerText },
  chip: {
    minHeight: spacing.touch,
    paddingHorizontal: spacing.md,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
    ...elevation.sm,
  },
  chipActive: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  chipDisabled: { opacity: 0.5 },
  chipLabel: { ...typography.body, color: colors.textPrimary },
  chipLabelActive: { ...typography.bodyStrong, color: colors.primary },
  chipLabelDisabled: { color: colors.textSecondary },
  pressed: { opacity: 0.9, transform: [{ scale: 0.96 }] },
  summaryCard: {
    gap: spacing.sm,
    padding: spacing.card,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
    ...elevation.sm,
  },
  summaryCardText: { ...typography.body, color: colors.textPrimary },
  staleText: { ...typography.body, color: colors.dangerText },
  summaryActions: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
