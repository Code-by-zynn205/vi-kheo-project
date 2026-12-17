import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/EmptyState';
import { Snackbar } from '@/components/Snackbar';
import { TopBar } from '@/components/TopBar';
import { TransactionItem } from '@/components/TransactionItem';
import { consumeReportDetailFeedback } from '@/hooks/reportDetailFeedback';
import { CATEGORIES, matchesCategoryOrChildren, resolveCategoryMeta } from '@/logic/categories';
import { reportByCategory, type SplitsByTransactionId } from '@/logic/reportByCategory';
import { filterCategoryTransactions } from '@/logic/reportPeriods';
import { syncReminders } from '@/reminder/scheduler';
import { listCategories } from '@/storage/categories';
import { listSplitsByTransactions } from '@/storage/splits';
import { listTransactions, restoreTransaction } from '@/storage/transactions';
import { resolveCategoryColor, type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Category, CategoryId, Transaction } from '@/types';
import { formatDateRange } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DOT_SIZE = 12;
const UNDO_ERROR_MESSAGE = 'Không hoàn tác được. Thử lại.';

interface SnackbarState {
  key: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

// US22b: chỉ đọc các phần chia khi có ít nhất một khoản chia; best-effort (lỗi đọc thì bỏ qua phần chia).
async function readSplits(transactions: readonly Transaction[]): Promise<SplitsByTransactionId | undefined> {
  const ids = transactions
    .filter((t) => t.hasSplits === true && t.type === 'EXPENSE' && t.deletedAt === null)
    .map((t) => t.id);
  if (ids.length === 0) return undefined;
  try {
    return await listSplitsByTransactions(ids);
  } catch {
    return undefined;
  }
}

// Kết quả luôn kèm khoá tham số của lần đọc, để không hiện số của danh mục/kỳ khác.
type Loaded =
  | {
      status: 'ok';
      key: string;
      items: Transaction[];
      catTotal: number;
      percent: number;
      categories: Category[] | undefined;
    }
  | { status: 'invalid'; key: string }
  | { status: 'error'; key: string };

// US23: danh mục (kể cả đã ẩn) đọc best-effort; lỗi/không có thì dùng 6 danh mục hệ thống như cũ.
async function readCategories(): Promise<Category[] | undefined> {
  try {
    const list = await listCategories({ includeHidden: true });
    return Array.isArray(list) && list.length > 0 ? list : undefined;
  } catch {
    return undefined;
  }
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** ReportCategoryDetailScreen (US25): các khoản chi của một danh mục trong kỳ đang xem ở ReportScreen. */
export function ReportCategoryDetailScreen() {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const params = useLocalSearchParams<{ categoryId?: string; from?: string; to?: string }>();
  const rawCategory = firstParam(params.categoryId);
  const from = firstParam(params.from);
  const to = firstParam(params.to);

  // Mã danh mục có hợp lệ hay không (kể cả danh mục tự tạo) chỉ biết sau khi đọc danh mục: xem `Loaded.invalid`.
  const categoryId: CategoryId | undefined = rawCategory !== undefined && rawCategory !== '' ? rawCategory : undefined;
  const valid =
    categoryId !== undefined &&
    from !== undefined &&
    to !== undefined &&
    DATE_PATTERN.test(from) &&
    DATE_PATTERN.test(to) &&
    from <= to;
  const key = `${categoryId ?? ''}|${from ?? ''}|${to ?? ''}`;

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // Chỉ nhận kết quả của lần đọc mới nhất (mất focus, đổi tham số hoặc bấm "Thử lại" giữa chừng).
  const requestIdRef = useRef(0);
  // Thiếu tham số hợp lệ thì đóng màn đúng một lần.
  const closedRef = useRef(false);

  useEffect(() => {
    if (valid || closedRef.current) return;
    closedRef.current = true;
    router.back();
  }, [valid, router]);

  const load = useCallback(() => {
    if (categoryId === undefined || from === undefined || to === undefined) return;
    const reqId = ++requestIdRef.current;
    const range = { from, to };
    void listTransactions(range.from, range.to)
      .then(async (all): Promise<Loaded> => {
        const categories = await readCategories();
        const known = categories ? categories.some((c) => c.id === categoryId) : CATEGORIES.some((c) => c.id === categoryId);
        if (!known) return { status: 'invalid', key };
        const splitsByTxId = await readSplits(all);
        const report = reportByCategory(all, range, splitsByTxId, categories);
        // AC5: xem danh mục cha thì gồm cả khoản của mọi danh mục con (BR-43).
        const memberIds = categories
          ? categories.filter((c) => matchesCategoryOrChildren(c.id, categoryId, categories)).map((c) => c.id)
          : [categoryId];
        const byId = new Map<string, Transaction>();
        for (const memberId of memberIds) {
          for (const t of filterCategoryTransactions(all, memberId, range, splitsByTxId)) {
            const prev = byId.get(t.id);
            // Khoản chia có phần ở cả cha và con: gộp thành một dòng, cộng các phần.
            byId.set(t.id, prev ? { ...prev, categoryId, amount: prev.amount + t.amount } : t);
          }
        }
        const items = [...byId.values()].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
        const catTotal = items.reduce((sum, t) => sum + t.amount, 0);
        const percent = report.total > 0 ? Math.round((catTotal * 100) / report.total) : 0;
        return { status: 'ok', key, items, catTotal, percent, categories };
      })
      .catch((): Loaded => ({ status: 'error', key }))
      .then((result) => {
        if (reqId !== requestIdRef.current) return;
        setLoaded(result);
      });
  }, [categoryId, from, to, key]);

  const [snackbar, setSnackbar] = useState<SnackbarState | null>(null);
  const snackbarCount = useRef(0);
  // Khoá đồng bộ theo id: hai cú bấm "Hoàn tác" cùng tick chỉ gọi `restoreTransaction` một lần.
  const undoingIds = useRef(new Set<string>());
  const loadRef = useRef(load);
  loadRef.current = load;

  const showSnackbar = useCallback((state: Omit<SnackbarState, 'key'>): number => {
    snackbarCount.current += 1;
    const nextKey = snackbarCount.current;
    setSnackbar({ ...state, key: nextKey });
    return nextKey;
  }, []);

  // Quay về từ màn sửa/xoá thì đọc lại (focus lại màn này) và báo kết quả (UI-BUG-02).
  useFocusEffect(
    useCallback(() => {
      load();
      const feedback = consumeReportDetailFeedback();
      if (feedback?.type === 'edited') {
        showSnackbar({ message: 'Đã lưu thay đổi' });
      } else if (feedback?.type === 'deleted') {
        const { id, amount } = feedback;
        // Key của thanh Snackbar mà lần Hoàn tác này đang gắn; lỗi đến trễ chỉ hiện khi chưa có thanh mới hơn.
        let activeKey = 0;
        const undo = async () => {
          if (undoingIds.current.has(id)) return;
          undoingIds.current.add(id);
          const expectedKey = activeKey;
          try {
            await restoreTransaction(id);
          } catch {
            undoingIds.current.delete(id);
            if (snackbarCount.current === expectedKey) {
              activeKey = showSnackbar({
                message: UNDO_ERROR_MESSAGE,
                actionLabel: 'Thử lại',
                onAction: () => {
                  void undo();
                },
              });
            }
            return;
          }
          // Hoàn tác có thể đổi việc hôm nay có khoản hay không → làm mới nhắc 21:00; best-effort.
          try {
            await syncReminders();
          } catch {
            // Bỏ qua: lịch sẽ được làm mới ở lần mở app sau.
          }
          undoingIds.current.delete(id);
          loadRef.current();
        };
        activeKey = showSnackbar({
          message: `Đã xoá khoản ${formatMoney(amount)}`,
          actionLabel: 'Hoàn tác',
          onAction: () => {
            void undo();
          },
        });
      }
      return () => {
        requestIdRef.current += 1;
      };
    }, [load, showSnackbar]),
  );

  const current = loaded !== null && loaded.key === key ? loaded : null;
  const categories = current !== null && current.status === 'ok' ? current.categories : undefined;
  const meta = current !== null && current.status === 'ok' && categoryId !== undefined ? resolveCategoryMeta(categoryId, categories) : null;
  const title = meta?.name ?? 'Chi tiết';

  // Mã danh mục không tồn tại: đóng màn đúng một lần.
  const invalidCategory = current !== null && current.status === 'invalid';
  useEffect(() => {
    if (!invalidCategory || closedRef.current) return;
    closedRef.current = true;
    router.back();
  }, [invalidCategory, router]);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TopBar
        variant="back-title"
        title={title}
        subtitle={valid ? formatDateRange({ from, to }) : undefined}
        onBack={() => router.back()}
      />

      {!valid || current === null || current.status === 'invalid' ? null : current.status === 'error' ? (
        <EmptyState message="Không tải được dữ liệu. Thử mở lại app." actionLabel="Thử lại" onAction={load} />
      ) : current.items.length === 0 ? (
        <EmptyState
          message="Không còn khoản chi nào trong mục này"
          actionLabel="Quay lại báo cáo"
          onAction={() => router.back()}
        />
      ) : (
        <FlatList
          data={current.items}
          keyExtractor={(item) => item.id}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={Separator}
          ListHeaderComponent={
            <View style={styles.summary}>
              <View style={styles.summaryTop}>
                <View
                  style={[styles.dot, { backgroundColor: meta ? resolveCategoryColor(meta.colorKey, colors) : colors.border }]}
                />
                <Text style={styles.summaryName} numberOfLines={1}>
                  {title}
                </Text>
              </View>
              <Text style={styles.summaryAmount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                {formatMoney(current.catTotal, 'minus')}
              </Text>
              <Text style={styles.summaryMeta}>{`${current.percent}% tổng chi · ${current.items.length} khoản`}</Text>
            </View>
          }
          renderItem={({ item }) => (
            <TransactionItem
              transaction={item}
              categories={categories}
              onPress={() =>
                router.push({ pathname: '/edit/[id]', params: { id: item.id, from: 'report-detail' } })
              }
            />
          )}
        />
      )}

      <Snackbar
        key={snackbar?.key ?? 'idle'}
        message={snackbar?.message ?? ''}
        visible={snackbar !== null}
        actionLabel={snackbar?.actionLabel}
        onAction={snackbar?.onAction}
        onDismiss={() => setSnackbar((current) => (current && current.key === snackbar?.key ? null : current))}
      />
    </SafeAreaView>
  );
}

function Separator() {
  const styles = useThemedStyles(createStyles);
  return <View style={styles.separator} />;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  list: { flex: 1 },
  listContent: { paddingHorizontal: spacing.page, paddingBottom: spacing.xl },
  separator: { height: spacing.sm },
  summary: {
    marginBottom: spacing.lg,
    padding: spacing.card,
    gap: spacing.sm,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    ...elevation.sm,
  },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: radius.pill },
  summaryName: { ...typography.body, color: colors.textPrimary, flex: 1, minWidth: 0 },
  summaryAmount: { ...typography.hero, color: colors.dangerText },
  summaryMeta: { ...typography.caption, color: colors.textSecondary },
});
