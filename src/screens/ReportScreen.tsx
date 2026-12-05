import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DonutChart } from '@/components/DonutChart';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { ProgressBar } from '@/components/ProgressBar';
import { SegmentedControl, type SegmentedOption } from '@/components/SegmentedControl';
import { TopBar } from '@/components/TopBar';
import { useToday } from '@/hooks/useToday';
import { resolveCategoryMeta } from '@/logic/categories';
import { type CategoryReport, reportByCategory, type SplitsByTransactionId } from '@/logic/reportByCategory';
import {
  type CashflowSummary,
  type ReportPeriod,
  computeCashflowSummary,
  formatExpenseComparison,
  resolveReportPeriod,
  stepReportPeriod,
} from '@/logic/reportPeriods';
import { listCategories } from '@/storage/categories';
import { listSplitsByTransactions } from '@/storage/splits';
import { listTransactions } from '@/storage/transactions';
import { resolveCategoryColor, type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Category, CategoryId, Transaction } from '@/types';
import { formatDateRange } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const PERIOD_OPTIONS: readonly SegmentedOption<ReportPeriod>[] = [
  { value: 'week', label: 'Tuần này' },
  { value: 'month', label: 'Tháng này' },
];

// US22b: chỉ đọc các phần chia khi có ít nhất một khoản chia; best-effort (lỗi đọc thì báo cáo bỏ qua phần chia).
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

// US23: danh mục (kể cả đã ẩn) đọc best-effort; lỗi/không có thì báo cáo dùng 6 danh mục hệ thống như cũ.
async function readCategories(): Promise<Category[] | undefined> {
  try {
    const list = await listCategories({ includeHidden: true });
    return Array.isArray(list) && list.length > 0 ? list : undefined;
  } catch {
    return undefined;
  }
}

// Kết quả luôn kèm bộ lọc, kỳ và ngày của lần đọc, để không bao giờ ghép số của kỳ cũ với tiêu đề của kỳ mới.
type Loaded =
  | { status: 'ok'; period: ReportPeriod; offset: number; today: string; report: CategoryReport; cashflow: CashflowSummary; categories: Category[] | undefined }
  | { status: 'error'; period: ReportPeriod; offset: number; today: string };

/** ReportScreen (US04 + US25): chi tiêu theo danh mục, chọn kỳ quá khứ, tóm tắt thu – chi, mở chi tiết danh mục. */
export function ReportScreen() {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const today = useToday();
  const [period, setPeriod] = useState<ReportPeriod>('month');
  const [offset, setOffset] = useState(0);
  // Chưa đọc được (hoặc lỗi) thì coi như mở app hôm nay: chỉ xem được kỳ hiện tại.
  const [firstOpenDate, setFirstOpenDate] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // Chỉ nhận kết quả của lần đọc mới nhất (đổi bộ lọc/kỳ, mất focus hoặc bấm "Thử lại" giữa chừng).
  const requestIdRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    // Nạp trễ + best-effort: lỗi đọc/thiếu module thì coi như mở app hôm nay (chỉ xem được kỳ hiện tại).
    import('@/storage/appMeta')
      .then(({ ensureAppMeta }) => ensureAppMeta(today))
      .then((meta) => meta.firstOpenDate)
      .catch(() => today)
      .then((date) => {
        if (!cancelled) setFirstOpenDate(date);
      });
    return () => {
      cancelled = true;
    };
  }, [today]);

  const minDate = firstOpenDate ?? today;
  const periodWindow = resolveReportPeriod(period, offset, today, minDate);
  const windowOffset = periodWindow.offset;
  const rangeFrom = periodWindow.range.from;
  const rangeTo = periodWindow.range.to;
  const prevFrom = periodWindow.prevMonthRange?.from ?? null;
  const prevTo = periodWindow.prevMonthRange?.to ?? null;

  const load = useCallback(() => {
    const reqId = ++requestIdRef.current;
    setLoaded(null);
    const loadRange = { from: rangeFrom, to: rangeTo };
    const prevRange = prevFrom !== null && prevTo !== null ? { from: prevFrom, to: prevTo } : null;
    void listTransactions(prevRange ? prevRange.from : loadRange.from, loadRange.to)
      .then(async (transactions): Promise<Loaded> => {
        const splitsByTxId = await readSplits(transactions);
        const categories = await readCategories();
        return {
          status: 'ok',
          period,
          offset: windowOffset,
          today,
          report: reportByCategory(transactions, loadRange, splitsByTxId, categories),
          categories,
          cashflow: computeCashflowSummary(transactions, loadRange, prevRange),
        };
      })
      .catch((): Loaded => ({ status: 'error', period, offset: windowOffset, today }))
      .then((result) => {
        if (reqId !== requestIdRef.current) return;
        setLoaded(result);
      });
  }, [period, windowOffset, today, rangeFrom, rangeTo, prevFrom, prevTo]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        // Mất focus, đổi bộ lọc/kỳ hoặc sang ngày mới: bỏ kết quả đang chờ và dữ liệu đang giữ.
        requestIdRef.current += 1;
        setLoaded(null);
      };
    }, [load]),
  );

  const current =
    loaded !== null && loaded.period === period && loaded.offset === windowOffset && loaded.today === today
      ? loaded
      : null;
  const periodWord = period === 'week' ? 'tuần' : 'tháng';

  // Kẹp biên ngay trong updater để hai lần bấm liên tiếp không vượt biên.
  const goPrev = () => setOffset((prev) => stepReportPeriod(period, prev, -1, today, minDate).offset);
  const goNext = () => setOffset((prev) => stepReportPeriod(period, prev, 1, today, minDate).offset);
  const changePeriod = (next: ReportPeriod) => {
    setPeriod(next);
    setOffset(0);
  };

  const reportCategories = current !== null && current.status === 'ok' ? current.categories : undefined;
  const nameOf = (id: CategoryId) => resolveCategoryMeta(id, reportCategories).name;
  const colorOf = (id: CategoryId) => resolveCategoryColor(resolveCategoryMeta(id, reportCategories).colorKey, colors);

  const comparison = current !== null && current.status === 'ok' ? formatExpenseComparison(current.cashflow) : null;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TopBar variant="title" title="Báo cáo" />

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        <View style={styles.filter}>
          <SegmentedControl options={PERIOD_OPTIONS} value={period} onChange={changePeriod} />
          <View style={styles.navigator}>
            <Pressable
              onPress={goPrev}
              disabled={!periodWindow.canPrev}
              style={styles.arrow}
              accessibilityRole="button"
              accessibilityLabel="Kỳ trước"
              accessibilityState={{ disabled: !periodWindow.canPrev }}
            >
              <Icon name="chevronLeft" color={periodWindow.canPrev ? colors.textPrimary : colors.border} />
            </Pressable>
            <Text style={styles.navLabel} numberOfLines={1} accessibilityRole="header">
              {periodWindow.label}
            </Text>
            <Pressable
              onPress={goNext}
              disabled={!periodWindow.canNext}
              style={styles.arrow}
              accessibilityRole="button"
              accessibilityLabel="Kỳ sau"
              accessibilityState={{ disabled: !periodWindow.canNext }}
            >
              <Icon name="chevronRight" color={periodWindow.canNext ? colors.textPrimary : colors.border} />
            </Pressable>
          </View>
          {period === 'month' ? <Text style={styles.range}>{formatDateRange(periodWindow.range)}</Text> : null}
        </View>

        {current === null ? null : current.status === 'error' ? (
          <EmptyState message="Không tải được báo cáo." actionLabel="Thử lại" onAction={load} />
        ) : current.report.total === 0 ? (
          <EmptyState
            message={`Chưa có khoản chi nào trong ${periodWord} này`}
            actionLabel="+ Ghi khoản chi"
            onAction={() => router.push('/add')}
          />
        ) : (
          <>
            <View style={styles.card}>
              <View style={styles.chart}>
                <DonutChart rows={current.report.rows} total={current.report.total} colorOf={colorOf} />
              </View>
              <Text style={styles.topLine}>
                {`${nameOf(current.report.rows[0].categoryId)} là danh mục chi nhiều nhất (${current.report.rows[0].percent}%)`}
              </Text>
              {current.report.rows.map((row) => (
                <Pressable
                  key={row.categoryId}
                  onPress={() =>
                    router.push({
                      pathname: '/report-category',
                      params: { categoryId: row.categoryId, from: rangeFrom, to: rangeTo },
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={nameOf(row.categoryId)}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                >
                  <View style={styles.rowMain}>
                    <View style={styles.rowTop}>
                      <View style={styles.rowName}>
                        <View style={[styles.dot, { backgroundColor: colorOf(row.categoryId) }]} />
                        <Text style={styles.name} numberOfLines={1}>
                          {nameOf(row.categoryId)}
                        </Text>
                      </View>
                      <Text style={styles.percent}>{`${row.percent}%`}</Text>
                      <Text style={styles.amount}>{formatMoney(row.amount)}</Text>
                    </View>
                    <ProgressBar percent={row.percent} color={colorOf(row.categoryId)} />
                  </View>
                  <Icon name="chevronRight" size={16} color={colors.textSecondary} />
                </Pressable>
              ))}
            </View>

            {period === 'month' ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Thu – Chi kỳ này</Text>
                <View style={styles.cashflow}>
                  <View style={styles.cashCol}>
                    <Text style={styles.cashLabel}>Tổng thu</Text>
                    <Text
                      style={[styles.cashValue, { color: colors.successText }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.7}
                    >
                      {formatMoney(current.cashflow.totalIncome, 'plus')}
                    </Text>
                  </View>
                  <View style={styles.cashCol}>
                    <Text style={styles.cashLabel}>Tổng chi</Text>
                    <Text
                      style={[styles.cashValue, { color: colors.dangerText }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.7}
                    >
                      {current.cashflow.totalExpense > 0
                        ? formatMoney(current.cashflow.totalExpense, 'minus')
                        : formatMoney(0)}
                    </Text>
                  </View>
                  <View style={styles.cashCol}>
                    <Text style={styles.cashLabel}>Chênh lệch</Text>
                    <Text
                      style={[
                        styles.cashValue,
                        { color: current.cashflow.net >= 0 ? colors.successText : colors.dangerText },
                      ]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.7}
                    >
                      {current.cashflow.net >= 0
                        ? formatMoney(current.cashflow.net, 'plus')
                        : formatMoney(-current.cashflow.net, 'minus')}
                    </Text>
                  </View>
                </View>
                {comparison !== null ? <Text style={styles.comparison}>{comparison}</Text> : null}
              </View>
            ) : null}
          </>
        )}
        {current !== null && current.status === 'ok' ? (
          <Button label="Hạn mức danh mục" variant="secondary" onPress={() => router.push('/category-budgets')} />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const DOT_SIZE = 12;

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: spacing.page, paddingBottom: spacing.xl, gap: spacing.lg },
  filter: { gap: spacing.sm },
  navigator: { flexDirection: 'row', alignItems: 'center' },
  arrow: { width: spacing.touch, height: spacing.touch, alignItems: 'center', justifyContent: 'center' },
  navLabel: { ...typography.sectionTitle, color: colors.textPrimary, flex: 1, textAlign: 'center' },
  range: { ...typography.caption, color: colors.textSecondary, textAlign: 'center' },
  card: {
    padding: spacing.card,
    gap: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chart: { alignItems: 'center', paddingVertical: spacing.sm },
  topLine: { ...typography.body, color: colors.textPrimary, textAlign: 'center' },
  row: { minHeight: spacing.touch, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowMain: { flex: 1, minWidth: 0, gap: spacing.sm },
  pressed: { opacity: 0.7 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowName: { flex: 1, minWidth: 0, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: radius.pill },
  name: { ...typography.body, color: colors.textPrimary, flex: 1, minWidth: 0, flexShrink: 1 },
  percent: { ...typography.caption, color: colors.textSecondary, flexShrink: 0 },
  amount: { ...typography.sectionTitle, color: colors.textPrimary, flexShrink: 0 },
  cardTitle: { ...typography.sectionTitle, color: colors.textPrimary },
  cashflow: { flexDirection: 'row', gap: spacing.sm },
  cashCol: { flex: 1, minWidth: 0, gap: spacing.xs },
  cashLabel: { ...typography.caption, color: colors.textSecondary },
  cashValue: { ...typography.sectionTitle },
  comparison: { ...typography.body, color: colors.textSecondary },
});
