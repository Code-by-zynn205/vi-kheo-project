import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { Icon, type IconName } from '@/components/Icon';
import { SegmentedControl, type SegmentedOption } from '@/components/SegmentedControl';
import { Snackbar } from '@/components/Snackbar';
import { TopBar } from '@/components/TopBar';
import { buildCategoryTree, compareCategories } from '@/logic/categories';
import {
  listCategories,
  listUndoableCategoryMerges,
  reorderCategories,
  setCategoryHidden,
  undoCategoryMerge,
} from '@/storage/categories';
import { resolveCategoryColor, type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Category, CategoryKind, CategoryMergeRecord } from '@/types';

const LOAD_ERROR_TEXT = 'Không tải được dữ liệu. Thử lại.';
const ACTION_ERROR_TEXT = 'Chưa thực hiện được. Thử lại.';

const KIND_OPTIONS: readonly SegmentedOption<CategoryKind>[] = [
  { value: 'EXPENSE', label: 'Danh mục chi' },
  { value: 'INCOME', label: 'Danh mục thu' },
];

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ok'; categories: Category[]; merges: CategoryMergeRecord[] };

function nameOf(categories: readonly Category[], id: string): string {
  return categories.find((c) => c.id === id)?.name ?? '';
}

const MAX_TIMER_MS = 2_147_483_647;

/** CategoryManageScreen (US23, M13): danh mục chi/thu 2 cấp, sắp xếp, ẩn/hiện, hoàn tác gộp trong 24 giờ. */
export function CategoryManageScreen() {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [kind, setKind] = useState<CategoryKind>('EXPENSE');
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [hiddenOpen, setHiddenOpen] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);
  // Chỉ nhận kết quả của lần đọc mới nhất; khoá chống bấm đúp khi đang ghi.
  const requestId = useRef(0);
  const busyRef = useRef(false);
  // Mốc "bây giờ" để ẩn nút "Hoàn tác" đúng lúc quá 24 giờ kể cả khi màn hình vẫn mở (AC6).
  const [nowMs, setNowMs] = useState(() => Date.now());

  const load = useCallback(() => {
    const id = ++requestId.current;
    void (async () => {
      try {
        const [categories, merges] = await Promise.all([
          listCategories({ includeHidden: true }),
          listUndoableCategoryMerges().catch(() => [] as CategoryMergeRecord[]),
        ]);
        if (id !== requestId.current) return;
        setNowMs(Date.now());
        setState({ status: 'ok', categories: categories ?? [], merges: merges ?? [] });
      } catch {
        if (id === requestId.current) setState({ status: 'error' });
      }
    })();
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        requestId.current += 1;
      };
    }, [load]),
  );

  const categories = state.status === 'ok' ? state.categories : [];
  const allMerges = state.status === 'ok' ? state.merges : [];
  const merges = allMerges.filter((m) => m.kind === kind && Date.parse(m.expiresAt) >= nowMs);

  // Hẹn giờ theo bản gộp sắp hết hạn gần nhất: tới mốc thì bỏ banner và đọc lại danh sách.
  useEffect(() => {
    const soonest = allMerges
      .map((m) => Date.parse(m.expiresAt))
      .filter((t) => Number.isFinite(t) && t >= nowMs)
      .reduce((min, t) => Math.min(min, t), Number.POSITIVE_INFINITY);
    if (!Number.isFinite(soonest)) return undefined;
    // Giới hạn trần để không tràn bộ đếm 32-bit của setTimeout; chưa tới hạn thì lần chạy sau hẹn tiếp.
    const delay = Math.min(Math.max(1, soonest - Date.now() + 1), MAX_TIMER_MS);
    const timer = setTimeout(() => {
      setNowMs(Date.now());
      load();
    }, delay);
    return () => clearTimeout(timer);
  }, [allMerges, nowMs, load]);
  const tree = buildCategoryTree(categories, kind);
  // Mục "Đã ẩn": danh mục đang ẩn, cùng con còn hiện của một danh mục cha đang ẩn (không để mất khỏi danh sách).
  const hiddenParentIds = new Set(categories.filter((c) => c.kind === kind && c.hidden).map((c) => c.id));
  const hiddenList = categories
    .filter((c) => c.kind === kind && (c.hidden || (c.parentId !== null && hiddenParentIds.has(c.parentId))))
    .sort(compareCategories);

  const guarded = async (action: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setActionFailed(false);
    try {
      await action();
    } catch {
      setActionFailed(true);
    } finally {
      busyRef.current = false;
      load();
    }
  };

  const openForm = (id?: string) =>
    router.push({ pathname: '/categories/form', params: id === undefined ? { kind } : { id } });

  const move = (parentId: string, delta: -1 | 1) => {
    // Đổi chỗ với danh mục cha liền kề đang hiện; danh mục ẩn giữ nguyên vị trí tương đối.
    const all = buildCategoryTree(categories, kind, { includeHidden: true }).map((n) => n.parent);
    const visible = tree.map((n) => n.parent.id);
    const at = visible.indexOf(parentId);
    const neighbor = visible[at + delta];
    if (at < 0 || neighbor === undefined) return;
    const order = all.map((c) => c.id);
    const i = order.indexOf(parentId);
    const j = order.indexOf(neighbor);
    [order[i], order[j]] = [order[j], order[i]];
    void guarded(() => reorderCategories(order));
  };

  const undo = (mergeId: string) => void guarded(() => undoCategoryMerge(mergeId));
  const unhide = (id: string) => void guarded(() => setCategoryHidden(id, false).then(() => undefined));

  const renderRow = (category: Category, options: { child: boolean; index: number; count: number }) => (
    <View key={category.id} style={[styles.row, options.child && styles.rowChild]}>
      <Pressable
        onPress={() => openForm(category.id)}
        style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={category.name}
      >
        <View style={[styles.iconBox, { borderColor: resolveCategoryColor(category.colorKey, colors) }]}>
          <Icon name={category.iconKey as IconName} size={20} color={resolveCategoryColor(category.colorKey, colors)} />
        </View>
        <Text style={styles.name} numberOfLines={1}>
          {category.name}
        </Text>
        {category.isSystem ? <Text style={styles.tag}>Hệ thống</Text> : null}
        {category.hidden ? <Text style={styles.tag}>Đang ẩn</Text> : null}
      </Pressable>
      {!options.child && options.count > 0 ? (
        <View style={styles.moves}>
          <Pressable
            onPress={() => move(category.id, -1)}
            disabled={options.index === 0}
            style={styles.moveButton}
            accessibilityRole="button"
            accessibilityLabel={`Chuyển ${category.name} lên`}
            accessibilityState={{ disabled: options.index === 0 }}
          >
            <Icon
              name="chevronRight"
              color={options.index === 0 ? colors.border : colors.textPrimary}
              style={styles.rotateUp}
            />
          </Pressable>
          <Pressable
            onPress={() => move(category.id, 1)}
            disabled={options.index === options.count - 1}
            style={styles.moveButton}
            accessibilityRole="button"
            accessibilityLabel={`Chuyển ${category.name} xuống`}
            accessibilityState={{ disabled: options.index === options.count - 1 }}
          >
            <Icon
              name="chevronRight"
              color={options.index === options.count - 1 ? colors.border : colors.textPrimary}
              style={styles.rotateDown}
            />
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.topRow}>
        <View style={styles.topBar}>
          <TopBar variant="back-title" title="Quản lý danh mục" onBack={() => router.back()} />
        </View>
        <Pressable
          onPress={() => openForm()}
          style={styles.addButton}
          accessibilityRole="button"
          accessibilityLabel="+ Thêm"
        >
          <Text style={styles.addText}>+ Thêm</Text>
        </Pressable>
      </View>

      {state.status === 'error' ? (
        <EmptyState message={LOAD_ERROR_TEXT} actionLabel="Thử lại" onAction={load} />
      ) : state.status === 'ok' ? (
        <ScrollView style={styles.body} contentContainerStyle={styles.content}>
          <SegmentedControl options={KIND_OPTIONS} value={kind} onChange={setKind} />

          {merges.map((merge) => (
            <View key={merge.id} style={styles.banner}>
              <Text style={styles.bannerText}>
                {`Đã gộp ${nameOf(categories, merge.sourceCategoryId)} vào ${nameOf(categories, merge.targetCategoryId)}`}
              </Text>
              <Button label="Hoàn tác" variant="text" onPress={() => undo(merge.id)} />
            </View>
          ))}

          <View style={styles.card}>
            {tree.map(({ parent, children }, index) => (
              <View key={parent.id}>
                {renderRow(parent, { child: false, index, count: tree.length })}
                {children.map((child) => renderRow(child, { child: true, index: 0, count: 0 }))}
              </View>
            ))}
          </View>

          {hiddenList.length > 0 ? (
            <View style={styles.card}>
              <Pressable
                onPress={() => setHiddenOpen((open) => !open)}
                style={styles.hiddenHeader}
                accessibilityRole="button"
                accessibilityLabel={`Đã ẩn (${hiddenList.length})`}
                accessibilityState={{ expanded: hiddenOpen }}
              >
                <Text style={styles.hiddenTitle}>{`Đã ẩn (${hiddenList.length})`}</Text>
                <Icon name="chevronRight" color={colors.textSecondary} style={hiddenOpen ? styles.rotateDown : undefined} />
              </Pressable>
              {hiddenOpen
                ? hiddenList.map((category) => (
                    <View key={category.id} style={styles.hiddenRow}>
                      <View style={styles.hiddenName}>{renderRow(category, { child: false, index: 0, count: 0 })}</View>
                      {category.hidden ? (
                        <Button
                          label="Hiện lại"
                          variant="text"
                          onPress={() => unhide(category.id)}
                          accessibilityLabel={`Hiện lại ${category.name}`}
                        />
                      ) : null}
                    </View>
                  ))
                : null}
            </View>
          ) : null}
        </ScrollView>
      ) : null}

      <Snackbar
        key={actionFailed ? 'failed' : 'idle'}
        message={ACTION_ERROR_TEXT}
        visible={actionFailed}
        onDismiss={() => setActionFailed(false)}
        placement="top"
        offset={64}
      />
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  topRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bgPage },
  topBar: { flex: 1 },
  addButton: {
    minHeight: spacing.touch,
    minWidth: spacing.touch,
    paddingHorizontal: spacing.page,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { ...typography.sectionTitle, color: colors.primary },
  body: { flex: 1 },
  content: { paddingHorizontal: spacing.page, paddingBottom: spacing.xl, gap: spacing.lg },
  banner: {
    padding: spacing.card,
    gap: spacing.xs,
    borderRadius: radius.card,
    backgroundColor: colors.primaryLight,
  },
  bannerText: { ...typography.body, color: colors.textPrimary },
  card: {
    paddingHorizontal: spacing.card,
    paddingVertical: spacing.xs,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    ...elevation.sm,
  },
  row: { minHeight: spacing.touch, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  rowChild: { paddingLeft: spacing.xl },
  rowMain: {
    flex: 1,
    minWidth: 0,
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  pressed: { opacity: 0.7 },
  iconBox: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  name: { ...typography.body, color: colors.textPrimary, flexShrink: 1, minWidth: 0 },
  tag: { ...typography.caption, color: colors.textSecondary, flexShrink: 0 },
  moves: { flexDirection: 'row' },
  moveButton: { width: spacing.touch, height: spacing.touch, alignItems: 'center', justifyContent: 'center' },
  rotateUp: { transform: [{ rotate: '-90deg' }] },
  rotateDown: { transform: [{ rotate: '90deg' }] },
  hiddenHeader: {
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  hiddenTitle: { ...typography.sectionTitle, color: colors.textSecondary },
  hiddenRow: { flexDirection: 'row', alignItems: 'center' },
  hiddenName: { flex: 1, minWidth: 0 },
});
