import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DonutChart } from '@/components/DonutChart';
import { EmptyState } from '@/components/EmptyState';
import { ProgressBar } from '@/components/ProgressBar';
import { SegmentedControl, type SegmentedOption } from '@/components/SegmentedControl';
import { TopBar } from '@/components/TopBar';
import { useToday } from '@/hooks/useToday';
import { CATEGORIES } from '@/logic/categories';
import { type CategoryReport, reportByCategory } from '@/logic/reportByCategory';
import { listTransactions } from '@/storage/transactions';
import { categoryColors, colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatDateRange, monthRange, weekRange } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

type Period = 'week' | 'month';

const PERIOD_OPTIONS: readonly SegmentedOption<Period>[] = [
  { value: 'week', label: 'Tuần này' },
  { value: 'month', label: 'Tháng này' },
];

const CATEGORY_NAMES = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.name]));

// Kết quả luôn kèm bộ lọc và ngày của lần đọc, để không bao giờ ghép số của bộ lọc cũ với tiêu đề của bộ lọc mới.
type Loaded =
  | { status: 'ok'; period: Period; today: string; report: CategoryReport }
  | { status: 'error'; period: Period; today: string };

/** ReportScreen (US04): chi tiêu theo danh mục trong tuần/tháng này, mở từ tab `Báo cáo`. */
export function ReportScreen() {
  const router = useRouter();
  const today = useToday();
  const [period, setPeriod] = useState<Period>('month');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // Chỉ nhận kết quả của lần đọc mới nhất (đổi bộ lọc, mất focus hoặc bấm "Thử lại" giữa chừng).
  const requestIdRef = useRef(0);

  const range = period === 'week' ? weekRange(today) : monthRange(today);
  const rangeFrom = range.from;
  const rangeTo = range.to;

  const load = useCallback(() => {
    const reqId = ++requestIdRef.current;
    setLoaded(null);
    const loadRange = { from: rangeFrom, to: rangeTo };
    void listTransactions(loadRange.from, loadRange.to)
      .then((transactions): Loaded => ({
        status: 'ok',
        period,
        today,
        report: reportByCategory(transactions, loadRange),
      }))
      .catch((): Loaded => ({ status: 'error', period, today }))
      .then((result) => {
        if (reqId !== requestIdRef.current) return;
        setLoaded(result);
      });
  }, [period, today, rangeFrom, rangeTo]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        // Mất focus, đổi bộ lọc hoặc sang ngày mới: bỏ kết quả đang chờ và dữ liệu đang giữ.
        requestIdRef.current += 1;
        setLoaded(null);
      };
    }, [load]),
  );

  const current = loaded !== null && loaded.period === period && loaded.today === today ? loaded : null;
  const periodWord = period === 'week' ? 'tuần' : 'tháng';

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TopBar variant="title" title="Báo cáo" />

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        <View style={styles.filter}>
          <SegmentedControl options={PERIOD_OPTIONS} value={period} onChange={setPeriod} />
          <Text style={styles.range}>{formatDateRange(range)}</Text>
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
          <View style={styles.card}>
            <View style={styles.chart}>
              <DonutChart rows={current.report.rows} total={current.report.total} />
            </View>
            {current.report.rows.map((row) => (
              <View key={row.categoryId} style={styles.row}>
                <View style={styles.rowTop}>
                  <View style={styles.rowName}>
                    <View style={[styles.dot, { backgroundColor: categoryColors[row.categoryId] }]} />
                    <Text style={styles.name} numberOfLines={1}>
                      {CATEGORY_NAMES[row.categoryId]}
                    </Text>
                  </View>
                  <Text style={styles.percent}>{`${row.percent}%`}</Text>
                  <Text style={styles.amount}>{formatMoney(row.amount)}</Text>
                </View>
                <ProgressBar percent={row.percent} color={categoryColors[row.categoryId]} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const DOT_SIZE = 12;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: spacing.page, paddingBottom: spacing.xl, gap: spacing.lg },
  filter: { gap: spacing.sm },
  range: { ...typography.caption, color: colors.textSecondary },
  card: {
    padding: spacing.card,
    gap: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chart: { alignItems: 'center', paddingVertical: spacing.sm },
  row: { gap: spacing.sm },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowName: { flex: 1, minWidth: 0, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: radius.pill },
  name: { ...typography.body, color: colors.textPrimary, flex: 1, minWidth: 0, flexShrink: 1 },
  percent: { ...typography.caption, color: colors.textSecondary, flexShrink: 0 },
  amount: { ...typography.sectionTitle, color: colors.textPrimary, flexShrink: 0 },
});
