import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DebtForgiveDialog } from '@/components/DebtForgiveDialog';
import { DebtPaymentSheet } from '@/components/DebtPaymentSheet';
import { DebtStatusChip } from '@/components/DebtCard';
import { EmptyState } from '@/components/EmptyState';
import { Snackbar } from '@/components/Snackbar';
import { TopBar } from '@/components/TopBar';
import { useToday } from '@/hooks/useToday';
import { computeDebtSummary } from '@/logic/debt';
import { syncReminders } from '@/reminder/scheduler';
import { addDebtPayment, deleteDebtPayment, forgiveDebt, getDebt, listDebtPayments } from '@/storage/debts';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Debt, DebtPayment } from '@/types';
import { formatFullDate } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const LOAD_ERROR_TEXT = 'Không tải được dữ liệu. Thử lại.';
const ACTION_ERROR_TEXT = 'Chưa lưu được. Thử lại.';

type DetailState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'missing' }
  | { status: 'ok'; debt: Debt; payments: DebtPayment[] };

/** Cập nhật lịch nhắc (BR-123) mà không chờ và không để lỗi lan ra màn hình. */
function refreshReminders(): void {
  try {
    void Promise.resolve(syncReminders()).catch(() => {});
  } catch {
    // Best-effort: lịch nhắc đồng bộ lại ở lần mở app sau.
  }
}

/** DebtDetailScreen (US12, M11): gốc / đã trả / còn lại, ghi nhận trả tiền, xoá nợ và lịch sử các lần trả. */
export function DebtDetailScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const today = useToday();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const debtId = typeof id === 'string' ? id : '';

  const [state, setState] = useState<DetailState>({ status: 'loading' });
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [forgiveOpen, setForgiveOpen] = useState(false);
  const [paymentToDelete, setPaymentToDelete] = useState<DebtPayment | null>(null);
  const [actionFailed, setActionFailed] = useState(false);

  const requestId = useRef(0);
  const busyRef = useRef(false);

  const load = useCallback((): Promise<void> => {
    const request = ++requestId.current;
    return (async () => {
      try {
        const debt = await getDebt(debtId);
        if (request !== requestId.current) return;
        if (debt === null) {
          setState({ status: 'missing' });
          return;
        }
        const payments = (await listDebtPayments(debtId)) ?? [];
        if (request === requestId.current) setState({ status: 'ok', debt, payments });
      } catch {
        if (request === requestId.current) setState({ status: 'error' });
      }
    })();
  }, [debtId]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        requestId.current += 1;
      };
    }, [load]),
  );

  const onPay = async (amount: number) => {
    try {
      await addDebtPayment({ debtId, amount, date: today });
    } catch (e) {
      // Dữ liệu có thể đã đổi (vd. lần trả khác ghi trước): tải lại để sheet hiện đúng số còn lại, rồi báo lỗi cho sheet.
      await load();
      throw e;
    }
    refreshReminders();
    setPaymentOpen(false);
    load();
  };

  const onForgive = (recordAsExpense: boolean) => {
    setForgiveOpen(false);
    if (busyRef.current) return;
    busyRef.current = true;
    void (async () => {
      try {
        await forgiveDebt(debtId, { recordAsExpense, date: today });
        refreshReminders();
        load();
      } catch {
        setActionFailed(true);
      } finally {
        busyRef.current = false;
      }
    })();
  };

  const onDeletePayment = () => {
    const payment = paymentToDelete;
    setPaymentToDelete(null);
    if (payment === null || busyRef.current) return;
    busyRef.current = true;
    void (async () => {
      try {
        // EC-20: storage tự tính lại trạng thái (SETTLED -> PARTIALLY_PAID / OPEN).
        await deleteDebtPayment(payment.id);
        refreshReminders();
        load();
      } catch {
        setActionFailed(true);
      } finally {
        busyRef.current = false;
      }
    })();
  };

  const debt = state.status === 'ok' ? state.debt : null;
  const summary = state.status === 'ok' ? computeDebtSummary(state.debt, state.payments, today) : null;
  const payments = state.status === 'ok' ? state.payments : [];
  const forgiven = debt?.status === 'FORGIVEN';
  const hasRemaining = summary !== null && !forgiven && summary.remainingAmount > 0;
  const remainingLabel = forgiven ? 'Đã xoá' : 'Còn lại';

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.topRow}>
        <View style={styles.topBar}>
          <TopBar variant="back-title" title={debt?.counterpartyName ?? 'Khoản vay'} onBack={() => router.back()} />
        </View>
        {debt && !forgiven ? (
          <Pressable
            onPress={() => router.push({ pathname: '/debts/form', params: { id: debt.id } })}
            style={styles.editButton}
            accessibilityRole="button"
            accessibilityLabel="Sửa"
          >
            <Text style={styles.editText}>Sửa</Text>
          </Pressable>
        ) : null}
      </View>

      {state.status === 'error' ? (
        <EmptyState message={LOAD_ERROR_TEXT} actionLabel="Thử lại" onAction={load} />
      ) : state.status === 'missing' ? (
        <EmptyState message="Không tìm thấy khoản vay này" actionLabel="Quay lại" onAction={() => router.back()} />
      ) : debt && summary ? (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.card}>
            <DebtStatusChip status={summary.displayStatus} />
            <Text style={styles.direction}>{debt.direction === 'I_OWE' ? 'Mình đi vay' : 'Mình cho vay'}</Text>
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Gốc</Text>
              <Text style={styles.statValue}>{formatMoney(debt.principal)}</Text>
            </View>
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Đã trả</Text>
              <Text style={styles.statValue}>{formatMoney(summary.paidAmount)}</Text>
            </View>
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>{remainingLabel}</Text>
              <Text style={[styles.statValue, styles.statRemaining]}>{formatMoney(summary.remainingAmount)}</Text>
            </View>
            <Text style={styles.hint}>{`Ngày vay: ${formatFullDate(debt.startDate)}`}</Text>
            {debt.dueDate !== null ? (
              <Text style={[styles.hint, summary.isOverdue && styles.hintOverdue]}>
                {`Hạn trả: ${formatFullDate(debt.dueDate)}`}
              </Text>
            ) : null}
          </View>

          <View style={styles.actions}>
            <Button label="Ghi nhận trả tiền" onPress={() => setPaymentOpen(true)} disabled={!hasRemaining} />
            {hasRemaining ? <Button label="Xoá nợ" variant="dangerText" onPress={() => setForgiveOpen(true)} /> : null}
          </View>

          <View style={styles.history}>
            <Text style={styles.historyTitle} accessibilityRole="header">
              Lịch sử trả tiền
            </Text>
            {payments.length === 0 ? <Text style={styles.empty}>Chưa có lần trả nào</Text> : null}
            {payments.map((payment) => (
              <View key={payment.id} style={styles.historyRow}>
                <View style={styles.historyTexts}>
                  <Text style={styles.historyAmount}>{formatMoney(payment.amount)}</Text>
                  <Text style={styles.historyDate}>{formatFullDate(payment.date)}</Text>
                </View>
                {forgiven ? null : (
                  <Pressable
                    onPress={() => setPaymentToDelete(payment)}
                    style={styles.deleteButton}
                    accessibilityRole="button"
                    accessibilityLabel={`Xoá lần trả ${formatMoney(payment.amount)} ngày ${formatFullDate(payment.date)}`}
                  >
                    <Text style={styles.deleteText}>Xoá</Text>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        </ScrollView>
      ) : null}

      <DebtPaymentSheet
        visible={paymentOpen}
        remainingAmount={summary?.remainingAmount ?? 0}
        onSubmit={onPay}
        onClose={() => setPaymentOpen(false)}
      />

      <DebtForgiveDialog
        visible={forgiveOpen}
        direction={debt?.direction ?? 'I_OWE'}
        remainingAmount={summary?.remainingAmount ?? 0}
        onConfirm={onForgive}
        onCancel={() => setForgiveOpen(false)}
      />

      <ConfirmDialog
        visible={paymentToDelete !== null}
        title="Xoá lần trả này?"
        message={
          paymentToDelete === null
            ? undefined
            : `Lần trả ${formatMoney(paymentToDelete.amount)} sẽ bị xoá và số còn lại được tính lại.`
        }
        confirmLabel="Xoá"
        cancelLabel="Giữ lại"
        onConfirm={onDeletePayment}
        onCancel={() => setPaymentToDelete(null)}
      />

      <Snackbar
        key={actionFailed ? 'action-failed' : 'idle'}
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
  editButton: {
    minHeight: spacing.touch,
    minWidth: spacing.touch,
    paddingHorizontal: spacing.page,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editText: { ...typography.sectionTitle, color: colors.primary },
  content: { paddingHorizontal: spacing.page, paddingBottom: spacing.xl, gap: spacing.lg },
  card: {
    gap: spacing.sm,
    padding: spacing.card,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    ...elevation.md,
  },
  direction: { ...typography.body, color: colors.textSecondary },
  statRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  statLabel: { ...typography.body, color: colors.textSecondary },
  statValue: { ...typography.sectionTitle, color: colors.textPrimary, flexShrink: 1, textAlign: 'right' },
  statRemaining: { ...typography.screenTitle },
  hint: { ...typography.caption, color: colors.textSecondary },
  hintOverdue: { color: colors.dangerText },
  actions: { gap: spacing.sm },
  history: { gap: spacing.sm },
  historyTitle: { ...typography.sectionTitle, color: colors.textSecondary },
  empty: { ...typography.body, color: colors.textSecondary },
  historyRow: {
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingLeft: spacing.md,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    ...elevation.sm,
  },
  historyTexts: { flex: 1, gap: spacing.xs, paddingVertical: spacing.sm },
  historyAmount: { ...typography.bodyStrong, color: colors.successText },
  historyDate: { ...typography.caption, color: colors.textSecondary },
  deleteButton: {
    minHeight: spacing.touch,
    minWidth: spacing.touch,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: { ...typography.bodyStrong, color: colors.dangerText },
});
