import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { CategoryHideDialog } from '@/components/CategoryHideDialog';
import { CategoryMergeDialog } from '@/components/CategoryMergeDialog';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { Icon, type IconName } from '@/components/Icon';
import { SegmentedControl, type SegmentedOption } from '@/components/SegmentedControl';
import { Snackbar } from '@/components/Snackbar';
import { TextField } from '@/components/TextField';
import { TopBar } from '@/components/TopBar';
import { CATEGORY_COLOR_KEYS, CATEGORY_ICON_KEYS, MAX_CATEGORY_NAME_LENGTH, validateCategoryName } from '@/logic/categories';
import {
  countCategoryUsage,
  createCategory,
  deleteCategory,
  getCategory,
  listCategories,
  mergeCategories,
  setCategoryHidden,
  updateCategory,
} from '@/storage/categories';
import { resolveCategoryColor, type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Category, CategoryColorKey, CategoryIconKey, CategoryId, CategoryKind } from '@/types';

const LOAD_ERROR_TEXT = 'Không tải được dữ liệu. Thử lại.';
const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';
const DUPLICATE_TEXT = 'Tên này đã có';
const NAME_TOO_LONG_TEXT = `Tên tối đa ${MAX_CATEGORY_NAME_LENGTH} ký tự`;

const KIND_OPTIONS: readonly SegmentedOption<CategoryKind>[] = [
  { value: 'EXPENSE', label: 'Chi' },
  { value: 'INCOME', label: 'Thu' },
];

const ICON_LABELS: Record<CategoryIconKey, string> = {
  an_uong: 'Ăn uống',
  di_chuyen: 'Di chuyển',
  nha_tro: 'Nhà',
  hoc_tap: 'Học tập',
  mua_sam: 'Mua sắm',
  khac: 'Khác',
  wallet: 'Ví',
  bolt: 'Tia chớp',
  target: 'Mục tiêu',
};

function errorCode(error: unknown): string {
  return error instanceof Error ? error.message : '';
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** CategoryFormScreen (US23, M13): thêm hoặc sửa danh mục; sửa có ẩn/hiện, gộp và xoá. */
export function CategoryFormScreen() {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; kind?: string }>();
  const id = firstParam(params.id);
  const editing = typeof id === 'string' && id.length > 0;

  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>(editing ? 'loading' : 'ready');
  const [categories, setCategories] = useState<Category[]>([]);
  const [category, setCategory] = useState<Category | null>(null);
  const [kind, setKind] = useState<CategoryKind>(firstParam(params.kind) === 'INCOME' ? 'INCOME' : 'EXPENSE');
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState<CategoryId | null>(null);
  const [iconKey, setIconKey] = useState<CategoryIconKey>('khac');
  const [colorKey, setColorKey] = useState<CategoryColorKey>('primary');
  const [nameError, setNameError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ key: number; text: string } | null>(null);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [hideDialog, setHideDialog] = useState<{ count: number } | null>(null);

  const busyRef = useRef(false);
  const mounted = useRef(true);
  const messageKey = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(() => {
    void (async () => {
      try {
        const all = await listCategories({ includeHidden: true });
        let current: Category | null = null;
        if (editing && typeof id === 'string') {
          current = (await getCategory(id)) ?? null;
          if (current === null) throw new Error('ERR_CATEGORY_NOT_FOUND');
        }
        if (!mounted.current) return;
        setCategories(all ?? []);
        if (current !== null) {
          setCategory(current);
          setKind(current.kind);
          setName(current.name);
          setParentId(current.parentId);
          setIconKey(current.iconKey);
          setColorKey(current.colorKey);
        }
        setLoadState('ready');
      } catch {
        if (mounted.current) setLoadState('error');
      }
    })();
  }, [editing, id]);

  useEffect(() => {
    if (editing) setLoadState('loading');
    load();
  }, [editing, load]);

  const notify = (text: string) => {
    messageKey.current += 1;
    setMessage({ key: messageKey.current, text });
  };

  const hasChildren = category !== null && categories.some((c) => c.parentId === category.id);
  // Chỉ danh mục cấp 1 cùng loại, chưa ẩn (trừ cha hiện tại) mới làm cha được; danh mục hệ thống/đã có con luôn ở cấp 1.
  // US23 AC3: danh mục hệ thống chỉ cho đổi tên hiển thị và ẩn/hiện; không đổi biểu tượng, màu, cha, gộp hay xoá.
  const systemLocked = category !== null && category.isSystem;
  const canChooseParent = !(category !== null && (category.isSystem || hasChildren));
  const parentOptions = categories.filter(
    (c) => c.kind === kind && c.parentId === null && c.id !== category?.id && (!c.hidden || c.id === parentId),
  );

  const nameCheck = validateCategoryName(name);
  const tooLong = !nameCheck.ok && nameCheck.error === 'TOO_LONG';
  const canSave = nameCheck.ok && !busy;

  const run = async (action: () => Promise<void>, failureText = SAVE_ERROR_TEXT) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await action();
    } catch (error) {
      const code = errorCode(error);
      if (!mounted.current) return;
      if (code === 'ERR_NAME_DUPLICATE') setNameError(DUPLICATE_TEXT);
      else if (code === 'ERR_NAME_TOO_LONG') setNameError(NAME_TOO_LONG_TEXT);
      else if (code === 'ERR_NAME_EMPTY') setNameError('Nhập tên danh mục');
      else if (code === 'ERR_CATEGORY_HAS_CHILDREN') notify('Hãy xoá hoặc chuyển các danh mục con trước');
      else notify(failureText);
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const onSave = () => {
    if (!nameCheck.ok) return;
    const trimmed = nameCheck.trimmed;
    setNameError(undefined);
    void run(async () => {
      if (category !== null) {
        await updateCategory(category.id, { name: trimmed, iconKey, colorKey, parentId });
      } else {
        await createCategory({ kind, name: trimmed, iconKey, colorKey, parentId });
      }
      router.back();
    });
  };

  const onToggleHidden = () => {
    if (category === null) return;
    void run(async () => {
      const updated = await setCategoryHidden(category.id, !category.hidden);
      if (mounted.current) {
        setCategory(updated);
        setCategories((list) => list.map((c) => (c.id === updated.id ? updated : c)));
      }
    });
  };

  const onDeletePress = () => {
    if (category === null || busyRef.current) return;
    void run(async () => {
      const count = await countCategoryUsage(category.id);
      if (!mounted.current) return;
      if (count > 0) setHideDialog({ count });
      else setDeleteOpen(true);
    }, 'Chưa xoá được. Thử lại.');
  };

  const onConfirmDelete = () => {
    setDeleteOpen(false);
    if (category === null) return;
    void run(async () => {
      try {
        await deleteCategory(category.id);
      } catch (error) {
        // Có giao dịch mới được ghi giữa chừng: chuyển sang đề nghị ẩn (BR-41).
        if (errorCode(error) === 'ERR_CATEGORY_HAS_TRANSACTIONS') {
          const count = await countCategoryUsage(category.id);
          if (mounted.current) setHideDialog({ count });
          return;
        }
        throw error;
      }
      router.back();
    }, 'Chưa xoá được. Thử lại.');
  };

  const onHideFromDialog = () => {
    setHideDialog(null);
    if (category === null) return;
    void run(async () => {
      await setCategoryHidden(category.id, true);
      router.back();
    });
  };

  const onMerge = async (targetId: CategoryId) => {
    if (category === null) return;
    await mergeCategories(category.id, targetId);
    setMergeOpen(false);
    router.back();
  };

  const renderChip = (label: string, selected: boolean, onPress: () => void, key: string) => (
    <Pressable
      key={key}
      onPress={onPress}
      disabled={busy}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected, checked: selected, disabled: busy }}
      style={[styles.pill, selected ? styles.pillSelected : styles.pillIdle]}
    >
      <Text style={[styles.pillText, selected && styles.pillTextSelected]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <TopBar variant="back-title" title={editing ? 'Sửa danh mục' : 'Thêm danh mục'} onBack={() => router.back()} />

      {loadState === 'error' ? (
        <EmptyState message={LOAD_ERROR_TEXT} actionLabel="Thử lại" onAction={load} />
      ) : loadState === 'ready' ? (
        <>
          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
            <SegmentedControl
              options={KIND_OPTIONS}
              value={kind}
              onChange={(next) => {
                setKind(next);
                setParentId(null);
              }}
              disabled={editing || busy}
            />

            <TextField
              label="Tên danh mục"
              value={name}
              onChangeText={(text) => {
                setName(text);
                setNameError(undefined);
              }}
              placeholder="Ví dụ: Cà phê, Học phí"
              error={nameError ?? (tooLong ? NAME_TOO_LONG_TEXT : undefined)}
              editable={!busy}
            />

            {canChooseParent ? (
              <View style={styles.group}>
                <Text style={styles.groupLabel}>Danh mục cha (không bắt buộc)</Text>
                <View style={styles.pills} accessibilityRole="radiogroup">
                  {renderChip('Không có', parentId === null, () => setParentId(null), 'none')}
                  {parentOptions.map((p) => renderChip(p.name, parentId === p.id, () => setParentId(p.id), p.id))}
                </View>
              </View>
            ) : null}

            {!systemLocked ? (
              <>
              <View style={styles.group}>
                <Text style={styles.groupLabel}>Biểu tượng</Text>
                <View style={styles.grid} accessibilityRole="radiogroup">
                  {CATEGORY_ICON_KEYS.map((key) => {
                    const selected = key === iconKey;
                    return (
                      <Pressable
                        key={key}
                        onPress={() => setIconKey(key)}
                        disabled={busy}
                        accessibilityRole="radio"
                        accessibilityLabel={`Biểu tượng ${ICON_LABELS[key]}`}
                        accessibilityState={{ selected, checked: selected, disabled: busy }}
                        style={[styles.cell, selected ? styles.cellSelected : styles.cellIdle]}
                      >
                        <Icon name={key as IconName} color={resolveCategoryColor(colorKey, colors)} />
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.group}>
                <Text style={styles.groupLabel}>Màu</Text>
                <View style={styles.grid} accessibilityRole="radiogroup">
                  {CATEGORY_COLOR_KEYS.map((key, index) => {
                    const selected = key === colorKey;
                    return (
                      <Pressable
                        key={key}
                        onPress={() => setColorKey(key)}
                        disabled={busy}
                        accessibilityRole="radio"
                        accessibilityLabel={`Màu ${index + 1}`}
                        accessibilityState={{ selected, checked: selected, disabled: busy }}
                        style={[styles.cell, selected ? styles.cellSelected : styles.cellIdle]}
                      >
                        <View style={[styles.swatch, { backgroundColor: resolveCategoryColor(key, colors) }]} />
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              </>
            ) : null}

            {category !== null ? (
              <View style={styles.actions}>
                <Button
                  label={category.hidden ? 'Hiện lại danh mục' : 'Ẩn danh mục'}
                  variant="secondary"
                  onPress={onToggleHidden}
                  disabled={busy}
                />
                {!hasChildren && !category.isSystem ? (
                  <Button label="Gộp vào danh mục khác" variant="secondary" onPress={() => setMergeOpen(true)} disabled={busy} />
                ) : null}
                {!category.isSystem ? (
                  <Button label="Xoá danh mục" variant="dangerText" onPress={onDeletePress} disabled={busy} />
                ) : null}
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            <Button label="Lưu danh mục" onPress={onSave} disabled={!canSave} />
          </View>
        </>
      ) : null}

      {category !== null ? (
        <CategoryMergeDialog
          visible={mergeOpen}
          source={category}
          categories={categories}
          onConfirm={onMerge}
          onCancel={() => setMergeOpen(false)}
        />
      ) : null}

      <CategoryHideDialog
        visible={hideDialog !== null}
        count={hideDialog?.count ?? 0}
        onHide={onHideFromDialog}
        onCancel={() => setHideDialog(null)}
      />

      <ConfirmDialog
        visible={deleteOpen}
        title="Xoá danh mục này?"
        message="Danh mục chưa có giao dịch nên xoá được. Hạn mức của danh mục cũng sẽ bị bỏ."
        confirmLabel="Xoá danh mục"
        cancelLabel="Huỷ"
        onConfirm={onConfirmDelete}
        onCancel={() => setDeleteOpen(false)}
      />

      {/* Đặt ở đầu màn hình để không che nút Lưu. */}
      <Snackbar
        key={message?.key ?? 'idle'}
        message={message?.text ?? ''}
        visible={message !== null}
        onDismiss={() => setMessage(null)}
        placement="top"
        offset={64}
      />
    </SafeAreaView>
  );
}

const CELL = spacing.touch;

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: spacing.page, paddingBottom: spacing.lg, gap: spacing.lg },
  group: { gap: spacing.sm },
  groupLabel: { ...typography.body, color: colors.textPrimary },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pill: {
    minHeight: spacing.touch,
    minWidth: spacing.touch,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    ...elevation.sm,
  },
  pillIdle: { backgroundColor: colors.bgCard, borderColor: colors.border },
  pillSelected: { backgroundColor: colors.primaryLight, borderColor: colors.primary, borderWidth: 2 },
  pillText: { ...typography.body, color: colors.textPrimary },
  pillTextSelected: { ...typography.bodyStrong, color: colors.primary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cell: {
    width: CELL,
    height: CELL,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.button,
    borderWidth: 1,
    ...elevation.sm,
  },
  cellIdle: { backgroundColor: colors.bgCard, borderColor: colors.border },
  cellSelected: { backgroundColor: colors.primaryLight, borderColor: colors.primary, borderWidth: 3 },
  swatch: { width: 28, height: 28, borderRadius: radius.pill },
  actions: { gap: spacing.sm },
  footer: { paddingHorizontal: spacing.page, paddingBottom: spacing.sm },
});
