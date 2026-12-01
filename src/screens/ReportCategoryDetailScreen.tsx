import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/EmptyState';
import { TopBar } from '@/components/TopBar';
import { TransactionItem } from '@/components/TransactionItem';
import { CATEGORIES } from '@/logic/categories';
import { reportByCategory, type SplitsByTransactionId } from '@/logic/reportByCategory';
import { filterCategoryTransactions } from '@/logic/reportPeriods';
import { listSplitsByTransactions } from '@/storage/splits';
import { listTransactions } from '@/storage/transactions';
import { categoryColors, colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { CategoryId, Transaction } from '@/types';
import { formatDateRange } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DOT_SIZE = 12;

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
  | { status: 'ok'; key: string; items: Transaction[]; catTotal: number; percent: number }
  | { status: 'error'; key: string };

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** ReportCategoryDetailScreen (US25): các khoản chi của một danh mục trong kỳ đang xem ở ReportScreen. */
export function ReportCategoryDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ categoryId?: string; from?: string; to?: string }>();
  const rawCategory = firstParam(params.categoryId);
  const from = firstParam(params.from);
  const to = firstParam(params.to);

  const category = CATEGORIES.find((c) => c.id === rawCategory);
  const categoryId: CategoryId | undefined = category?.id;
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
        const splitsByTxId = await readSplits(all);
        const report = reportByCategory(all, range, splitsByTxId);
        const items = filterCategoryTransactions(all, categoryId, range, splitsByTxId);
        const catTotal = items.reduce((sum, t) => sum + t.amount, 0);
        const percent = report.total > 0 ? Math.round((catTotal * 100) / report.total) : 0;
        return { status: 'ok', key, items, catTotal, percent };
      })
      .catch((): Loaded => ({ status: 'error', key }))
      .then((result) => {
        if (reqId !== requestIdRef.current) return;
        setLoaded(result);
      });
  }, [categoryId, from, to, key]);

  // Quay về từ màn sửa/xoá thì đọc lại (focus lại màn này).
  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        requestIdRef.current += 1;
      };
    }, [load]),
  );

  const current = loaded !== null && loaded.key === key ? loaded : null;
  const title = category?.name ?? 'Chi tiết';

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TopBar
        variant="back-title"
        title={title}
        subtitle={valid ? formatDateRange({ from, to }) : undefined}
        onBack={() => router.back()}
      />

      {!valid || current === null ? null : current.status === 'error' ? (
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
                  style={[styles.dot, { backgroundColor: categoryId ? categoryColors[categoryId] : colors.border }]}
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
              onPress={() =>
                router.push({ pathname: '/edit/[id]', params: { id: item.id, from: 'report-detail' } })
              }
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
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
  },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: radius.pill },
  summaryName: { ...typography.body, color: colors.textPrimary, flex: 1, minWidth: 0 },
  summaryAmount: { ...typography.hero, color: colors.dangerText },
  summaryMeta: { ...typography.caption, color: colors.textSecondary },
});
