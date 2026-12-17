import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ContributeSheet, type ContributeMode } from '@/components/ContributeSheet';
import { EmptyState } from '@/components/EmptyState';
import { ProgressBar } from '@/components/ProgressBar';
import { Snackbar } from '@/components/Snackbar';
import { goalDisplayStatus, StatusChip } from '@/components/StatusChip';
import { TopBar } from '@/components/TopBar';
import { useToday } from '@/hooks/useToday';
import { computeGoalProgress } from '@/logic/savingsGoal';
import { cancelGoal, contributeToGoal, getGoal, listGoalContributions } from '@/storage/goals';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { GoalContribution, SavingsGoal } from '@/types';
import { formatFullDate } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const LOAD_ERROR_TEXT = 'Không tải được dữ liệu. Thử lại.';
const ACTION_ERROR_TEXT = 'Chưa lưu được. Thử lại.';

type DetailState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'missing' }
  | { status: 'ok'; goal: SavingsGoal; contributions: GoalContribution[] };

/** GoalDetailScreen (US11, M10): tiến độ, góp/rút, lịch sử đóng góp và huỷ mục tiêu. */
export function GoalDetailScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const today = useToday();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const goalId = typeof id === 'string' ? id : '';

  const [state, setState] = useState<DetailState>({ status: 'loading' });
  const [sheetMode, setSheetMode] = useState<ContributeMode | null>(null);
  // BR-124: chỉ bung banner chúc mừng khi lần góp vừa thực hiện trả về `celebrated === true`.
  const [celebrated, setCelebrated] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);

  const requestId = useRef(0);
  const busyRef = useRef(false);

  const load = useCallback(() => {
    const request = ++requestId.current;
    void (async () => {
      try {
        const goal = await getGoal(goalId);
        if (request !== requestId.current) return;
        if (goal === null) {
          setState({ status: 'missing' });
          return;
        }
        const contributions = (await listGoalContributions(goalId)) ?? [];
        if (request === requestId.current) setState({ status: 'ok', goal, contributions });
      } catch {
        if (request === requestId.current) setState({ status: 'error' });
      }
    })();
  }, [goalId]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        requestId.current += 1;
      };
    }, [load]),
  );

  const onContribute = async (amount: number, note: string) => {
    if (sheetMode === null) return;
    const result = await contributeToGoal({
      goalId,
      amount,
      direction: sheetMode,
      date: today,
      ...(note === '' ? {} : { note }),
    });
    setCelebrated(result.celebrated);
    setSheetMode(null);
    load();
  };

  const onCancelGoal = () => {
    setCancelOpen(false);
    if (busyRef.current) return;
    busyRef.current = true;
    void (async () => {
      try {
        await cancelGoal(goalId, today);
        setCelebrated(false);
        load();
      } catch {
        setActionFailed(true);
      } finally {
        busyRef.current = false;
      }
    })();
  };

  const goal = state.status === 'ok' ? state.goal : null;
  const progress = state.status === 'ok' ? computeGoalProgress(state.goal, state.contributions, today) : null;
  const contributions = state.status === 'ok' ? state.contributions : [];
  const cancelled = goal?.status === 'CANCELLED';
  const displayStatus = goal && progress ? goalDisplayStatus(goal, progress) : null;

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.topRow}>
        <View style={styles.topBar}>
          <TopBar variant="back-title" title={goal?.name ?? 'Mục tiêu tiết kiệm'} onBack={() => router.back()} />
        </View>
        {goal && !cancelled ? (
          <Pressable
            onPress={() => router.push({ pathname: '/goals/form', params: { id: goal.id } })}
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
        <EmptyState message="Không tìm thấy mục tiêu này" actionLabel="Quay lại" onAction={() => router.back()} />
      ) : goal && progress && displayStatus ? (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.card}>
            <StatusChip status={displayStatus} />
            <Text style={styles.saved} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(progress.savedAmount)}
            </Text>
            <Text style={styles.target}>{`/ ${formatMoney(goal.targetAmount)} (${progress.percent}%)`}</Text>
            <ProgressBar percent={progress.percent} tone={displayStatus === 'BEHIND' ? 'warning' : 'safe'} />

            {goal.status === 'ACTIVE' && goal.targetDate !== null && progress.requiredMonthly !== null ? (
              displayStatus === 'BEHIND' ? (
                <View style={styles.warningBox}>
                  <Text style={styles.warningText}>
                    {`Đang chậm tiến độ — cần tăng mức góp lên ${formatMoney(progress.requiredMonthly)}/tháng`}
                  </Text>
                </View>
              ) : (
                <Text style={styles.hint}>
                  {`Cần góp ${formatMoney(progress.requiredMonthly)}/tháng để kịp hạn ${formatFullDate(goal.targetDate)}`}
                </Text>
              )
            ) : null}

            {goal.status === 'ACHIEVED' && celebrated ? (
              <View style={styles.celebrateBox} accessibilityLiveRegion="polite">
                <Text style={styles.celebrateText}>Chúc mừng! Bạn đã đạt mục tiêu này</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.actions}>
            <Button
              label="Góp thêm"
              onPress={() => setSheetMode('DEPOSIT')}
              disabled={cancelled}
              style={styles.action}
            />
            <Button
              label="Rút bớt"
              variant="secondary"
              onPress={() => setSheetMode('WITHDRAW')}
              disabled={cancelled || progress.savedAmount === 0}
              style={styles.action}
            />
          </View>

          {contributions.length > 0 ? (
            <View style={styles.history}>
              {contributions.map((c) => {
                const deposit = c.direction === 'DEPOSIT';
                return (
                  <View key={c.id} style={styles.historyRow}>
                    <View style={styles.historyTexts}>
                      <Text style={[styles.historyAmount, deposit ? styles.deposit : styles.withdraw]}>
                        {`${formatMoney(c.amount, deposit ? 'plus' : 'minus')} · ${deposit ? 'Góp vào' : 'Rút ra'}`}
                      </Text>
                      {c.note ? (
                        <Text style={styles.historyNote} numberOfLines={2}>
                          {c.note}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={styles.historyDate}>{formatFullDate(c.date)}</Text>
                  </View>
                );
              })}
            </View>
          ) : null}

          {cancelled ? null : (
            <Button label="Huỷ mục tiêu" variant="dangerText" onPress={() => setCancelOpen(true)} />
          )}
        </ScrollView>
      ) : null}

      <ContributeSheet
        visible={sheetMode !== null}
        mode={sheetMode ?? 'DEPOSIT'}
        savedAmount={progress?.savedAmount ?? 0}
        onSubmit={onContribute}
        onClose={() => setSheetMode(null)}
      />

      <ConfirmDialog
        visible={cancelOpen}
        title="Huỷ mục tiêu này?"
        message={`Số tiền đã góp (${formatMoney(progress?.savedAmount ?? 0)}) sẽ được tính trả lại vào quỹ chi tiêu.`}
        confirmLabel="Huỷ mục tiêu"
        cancelLabel="Giữ lại"
        onConfirm={onCancelGoal}
        onCancel={() => setCancelOpen(false)}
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
  saved: { ...typography.hero, color: colors.textPrimary },
  target: { ...typography.body, color: colors.textSecondary },
  hint: { ...typography.body, color: colors.textSecondary },
  warningBox: { padding: spacing.md, borderRadius: radius.control, backgroundColor: colors.warningLight },
  warningText: { ...typography.body, color: colors.warningText },
  celebrateBox: { padding: spacing.md, borderRadius: radius.control, backgroundColor: colors.primaryLight },
  celebrateText: { ...typography.sectionTitle, color: colors.primary },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1 },
  history: { gap: spacing.sm },
  historyRow: {
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    ...elevation.sm,
  },
  historyTexts: { flex: 1, gap: spacing.xs },
  historyAmount: { ...typography.bodyStrong },
  deposit: { color: colors.successText },
  withdraw: { color: colors.dangerText },
  historyNote: { ...typography.caption, color: colors.textSecondary },
  historyDate: { ...typography.caption, color: colors.textSecondary },
});
