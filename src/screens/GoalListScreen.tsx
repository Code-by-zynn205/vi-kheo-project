import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/EmptyState';
import { GoalCard } from '@/components/GoalCard';
import { TopBar } from '@/components/TopBar';
import { useToday } from '@/hooks/useToday';
import { computeGoalProgress, type GoalProgress } from '@/logic/savingsGoal';
import { listGoalContributions, listGoals } from '@/storage/goals';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { GoalContribution, SavingsGoal } from '@/types';
import { formatMoney } from '@/utils/formatMoney';

const LOAD_ERROR_TEXT = 'Không tải được dữ liệu. Thử lại.';

interface GoalEntry {
  goal: SavingsGoal;
  contributions: GoalContribution[];
}

type ListState = { status: 'loading' } | { status: 'error' } | { status: 'ok'; entries: GoalEntry[] };

/** GoalListScreen (US11, M10): tổng đã tiết kiệm + danh sách mục tiêu chia nhóm. */
export function GoalListScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const today = useToday();
  const [state, setState] = useState<ListState>({ status: 'loading' });
  // Chỉ nhận kết quả của lần đọc mới nhất.
  const requestId = useRef(0);

  const load = useCallback(() => {
    const id = ++requestId.current;
    void (async () => {
      try {
        const [goals, contributions] = await Promise.all([listGoals(), listGoalContributions()]);
        if (id !== requestId.current) return;
        const all = contributions ?? [];
        setState({
          status: 'ok',
          entries: (goals ?? []).map((goal) => ({ goal, contributions: all.filter((c) => c.goalId === goal.id) })),
        });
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

  const openForm = () => router.push('/goals/form');
  const openGoal = (id: string) => router.push({ pathname: '/goals/[id]', params: { id } });

  const rows = state.status === 'ok' ? state.entries.map((e) => ({ ...e, progress: computeGoalProgress(e.goal, e.contributions, today) })) : [];
  const active = rows.filter((r) => r.goal.status === 'ACTIVE');
  const finished = rows.filter((r) => r.goal.status !== 'ACTIVE');
  const totalSaved = rows.reduce((sum, r) => sum + (r.goal.status === 'CANCELLED' ? 0 : r.progress.savedAmount), 0);

  const renderCards = (items: readonly { goal: SavingsGoal; progress: GoalProgress }[]) =>
    items.map((r) => <GoalCard key={r.goal.id} goal={r.goal} progress={r.progress} onPress={() => openGoal(r.goal.id)} />);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.topRow}>
        <View style={styles.topBar}>
          <TopBar variant="back-title" title="Mục tiêu tiết kiệm" onBack={() => router.back()} />
        </View>
        <Pressable onPress={openForm} style={styles.addButton} accessibilityRole="button" accessibilityLabel="+ Thêm">
          <Text style={styles.addText}>+ Thêm</Text>
        </Pressable>
      </View>

      {state.status === 'error' ? (
        <EmptyState message={LOAD_ERROR_TEXT} actionLabel="Thử lại" onAction={load} />
      ) : state.status === 'ok' ? (
        rows.length === 0 ? (
          <EmptyState message="Chưa có mục tiêu tiết kiệm nào" actionLabel="+ Tạo mục tiêu đầu tiên" onAction={openForm} />
        ) : (
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.summary}>
              <Text style={styles.summaryLabel}>Tổng đã tiết kiệm</Text>
              <Text style={styles.summaryAmount} numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(totalSaved)}
              </Text>
              <Text style={styles.summarySub}>{`${active.length} mục tiêu đang chạy`}</Text>
            </View>

            {active.length > 0 ? (
              <View style={styles.group}>
                <Text style={styles.groupTitle} accessibilityRole="header">
                  Đang thực hiện
                </Text>
                {renderCards(active)}
              </View>
            ) : null}

            {finished.length > 0 ? (
              <View style={styles.group}>
                <Text style={styles.groupTitle} accessibilityRole="header">
                  Đã hoàn thành & Đã huỷ
                </Text>
                {renderCards(finished)}
              </View>
            ) : null}
          </ScrollView>
        )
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
  summaryLabel: { ...typography.body, color: colors.textSecondary },
  summaryAmount: { ...typography.screenTitle, color: colors.textPrimary },
  summarySub: { ...typography.caption, color: colors.textSecondary },
  group: { gap: spacing.sm },
  groupTitle: { ...typography.sectionTitle, color: colors.textSecondary },
});
