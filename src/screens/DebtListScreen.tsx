import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DebtCard } from '@/components/DebtCard';
import { EmptyState } from '@/components/EmptyState';
import { SegmentedControl, type SegmentedOption } from '@/components/SegmentedControl';
import { TopBar } from '@/components/TopBar';
import { useToday } from '@/hooks/useToday';
import { computeDebtSummary, summarizeDebtsByDirection, type DebtSummary } from '@/logic/debt';
import { listDebtPayments, listDebts } from '@/storage/debts';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Debt, DebtDirection, DebtPayment } from '@/types';
import { formatMoney } from '@/utils/formatMoney';

const LOAD_ERROR_TEXT = 'Không tải được dữ liệu. Thử lại.';
const SUMMARY_NOTE_TEXT = 'Vay mượn không làm đổi hạn mức chi tiêu hôm nay';

const DIRECTION_OPTIONS: readonly SegmentedOption<DebtDirection>[] = [
  { value: 'I_OWE', label: 'Mình nợ' },
  { value: 'OWED_TO_ME', label: 'Nợ mình' },
];

type ListState = { status: 'loading' } | { status: 'error' } | { status: 'ok'; debts: Debt[]; payments: DebtPayment[] };

/** Khoản còn nợ (đang mở / trả một phần) xếp trước; khoản đã trả hết / đã xoá nợ xuống cuối. */
function isActive(summary: DebtSummary): boolean {
  return summary.storedStatus === 'OPEN' || summary.storedStatus === 'PARTIALLY_PAID';
}

/** DebtListScreen (US12, M11): tổng còn nợ theo chiều + danh sách khoản vay mượn bạn bè. */
export function DebtListScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const today = useToday();
  const [state, setState] = useState<ListState>({ status: 'loading' });
  const [direction, setDirection] = useState<DebtDirection>('I_OWE');
  // Chỉ nhận kết quả của lần đọc mới nhất.
  const requestId = useRef(0);

  const load = useCallback(() => {
    const id = ++requestId.current;
    void (async () => {
      try {
        const [debts, payments] = await Promise.all([listDebts(), listDebtPayments()]);
        if (id !== requestId.current) return;
        setState({ status: 'ok', debts: debts ?? [], payments: payments ?? [] });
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

  const openForm = () => router.push({ pathname: '/debts/form', params: { direction } });
  const openDebt = (id: string) => router.push({ pathname: '/debts/[id]', params: { id } });

  const debts = state.status === 'ok' ? state.debts : [];
  const payments = state.status === 'ok' ? state.payments : [];
  const totals = summarizeDebtsByDirection(debts, payments, today);
  const summaries = debts
    .filter((debt) => debt.direction === direction)
    .map((debt) => computeDebtSummary(debt, payments, today));
  const rows = [...summaries.filter(isActive), ...summaries.filter((s) => !isActive(s))];

  const iOwe = direction === 'I_OWE';
  const totalText = iOwe
    ? `Tổng mình đang nợ: ${formatMoney(totals.iOweTotal)}`
    : `Tổng bạn đang nợ mình: ${formatMoney(totals.owedToMeTotal)}`;

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.topRow}>
        <View style={styles.topBar}>
          <TopBar variant="back-title" title="Vay mượn bạn bè" onBack={() => router.back()} />
        </View>
        <Pressable onPress={openForm} style={styles.addButton} accessibilityRole="button" accessibilityLabel="+ Thêm">
          <Text style={styles.addText}>+ Thêm</Text>
        </Pressable>
      </View>

      {state.status === 'error' ? (
        <EmptyState message={LOAD_ERROR_TEXT} actionLabel="Thử lại" onAction={load} />
      ) : state.status === 'ok' ? (
        <>
          <View style={styles.segmented}>
            <SegmentedControl options={DIRECTION_OPTIONS} value={direction} onChange={setDirection} />
          </View>
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.summary}>
              <Text
                style={[styles.summaryAmount, iOwe ? styles.owe : styles.owed]}
                numberOfLines={2}
                accessibilityRole="header"
              >
                {totalText}
              </Text>
              <Text style={styles.summaryNote}>{SUMMARY_NOTE_TEXT}</Text>
            </View>

            {rows.length === 0 ? (
              <EmptyState message="Không có khoản vay mượn nào" actionLabel="+ Ghi khoản vay mới" onAction={openForm} />
            ) : (
              <View style={styles.group}>
                {rows.map((summary) => (
                  <DebtCard key={summary.debt.id} summary={summary} onPress={() => openDebt(summary.debt.id)} />
                ))}
              </View>
            )}
          </ScrollView>
        </>
      ) : null}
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
  segmented: { paddingHorizontal: spacing.page, paddingBottom: spacing.md },
  content: { paddingHorizontal: spacing.page, paddingBottom: spacing.xl, gap: spacing.lg },
  summary: {
    gap: spacing.xs,
    padding: spacing.card,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    ...elevation.md,
  },
  summaryAmount: { ...typography.sectionTitle },
  owe: { color: colors.dangerText },
  owed: { color: colors.successText },
  summaryNote: { ...typography.caption, color: colors.textSecondary },
  group: { gap: spacing.sm },
});
