import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BalanceRow } from '@/components/BalanceRow';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { SharedExpenseSheet } from '@/components/SharedExpenseSheet';
import { Snackbar } from '@/components/Snackbar';
import { TopBar } from '@/components/TopBar';
import { useToday } from '@/hooks/useToday';
import { getSplitGroupDetail, setSplitGroupStatus, type SplitGroupDetail } from '@/storage/splitGroups';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatFullDate } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const LOAD_ERROR_TEXT = 'Chưa tải được. Thử lại.';
const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';

type DetailState = { status: 'loading' } | { status: 'error' } | { status: 'ok'; detail: SplitGroupDetail };

interface ActivityItem {
  key: string;
  title: string;
  subtitle: string;
  date: string;
  createdAt: string;
}

function buildActivity(detail: SplitGroupDetail): ActivityItem[] {
  const names = new Map(detail.members.map((m) => [m.id, m.displayName]));
  const nameOf = (id: string) => names.get(id) ?? '?';
  const items: ActivityItem[] = [
    ...detail.expenses.map((e) => ({
      key: `e-${e.id}`,
      title: e.note ?? 'Khoản chung',
      subtitle: `${nameOf(e.payerMemberId)} trả ${formatMoney(e.amount)} · ${formatFullDate(e.date)}`,
      date: e.date,
      createdAt: e.createdAt,
    })),
    ...detail.settlements.map((s) => ({
      key: `s-${s.id}`,
      title: `${nameOf(s.fromMemberId)} trả ${nameOf(s.toMemberId)} ${formatMoney(s.amount)}`,
      subtitle: `Thanh toán · ${formatFullDate(s.date)}`,
      date: s.date,
      createdAt: s.createdAt,
    })),
  ];
  // Mới nhất trước.
  return items.sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)));
}

/** SplitGroupDetailScreen (US15, M12): số dư thành viên, khoản chung & thanh toán gần đây. */
export function SplitGroupDetailScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const today = useToday();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const groupId = typeof id === 'string' ? id : '';
  const [state, setState] = useState<DetailState>({ status: 'loading' });
  const [sheetOpen, setSheetOpen] = useState(false);
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const statusBusyRef = useRef(false);
  const requestId = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const load = useCallback(() => {
    const request = ++requestId.current;
    void (async () => {
      try {
        const detail = await getSplitGroupDetail(groupId);
        if (request === requestId.current) setState({ status: 'ok', detail });
      } catch {
        if (request === requestId.current) setState({ status: 'error' });
      }
    })();
  }, [groupId]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        requestId.current += 1;
      };
    }, [load]),
  );

  const onSaved = () => {
    setSheetOpen(false);
    setSnackbar('Đã ghi khoản chung');
    load();
  };

  const toggleArchived = async (detail: SplitGroupDetail) => {
    if (statusBusyRef.current) return;
    statusBusyRef.current = true;
    setStatusBusy(true);
    try {
      await setSplitGroupStatus(detail.group.id, detail.group.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE');
      load();
    } catch {
      if (mountedRef.current) setSnackbar(SAVE_ERROR_TEXT);
    } finally {
      statusBusyRef.current = false;
      if (mountedRef.current) setStatusBusy(false);
    }
  };

  const detail = state.status === 'ok' ? state.detail : null;
  const archived = detail?.group.status === 'ARCHIVED';
  const activity = detail ? buildActivity(detail) : [];

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.topRow}>
        <View style={styles.topBar}>
          <TopBar variant="back-title" title={detail?.group.name ?? 'Chia tiền nhóm'} onBack={() => router.back()} />
        </View>
        {detail ? (
          <Pressable
            onPress={() => router.push({ pathname: '/groups/settle', params: { id: groupId } })}
            style={styles.topAction}
            accessibilityRole="button"
            accessibilityLabel="Thanh toán"
          >
            <Text style={styles.topActionText}>Thanh toán</Text>
          </Pressable>
        ) : null}
      </View>

      {state.status === 'error' ? (
        <EmptyState message={LOAD_ERROR_TEXT} actionLabel="Thử lại" onAction={load} />
      ) : detail ? (
        <>
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.sectionTitle} accessibilityRole="header">
              Số dư thành viên
            </Text>
            <View style={styles.card}>
              {detail.balances.map((b) => (
                <BalanceRow key={b.memberId} displayName={b.displayName} isMe={b.isMe} balance={b.balance} />
              ))}
            </View>

            {archived ? null : <Button label="+ Ghi khoản chung" onPress={() => setSheetOpen(true)} />}

            <Text style={styles.sectionTitle} accessibilityRole="header">
              Gần đây
            </Text>
            {activity.length === 0 ? (
              <Text style={styles.empty}>Chưa có khoản chung hay thanh toán nào</Text>
            ) : (
              <View style={styles.card}>
                {activity.map((item, index) => (
                  <View key={item.key} style={[styles.activityRow, index > 0 && styles.activityDivider]}>
                    <Text style={styles.activityTitle}>{item.title}</Text>
                    <Text style={styles.activitySubtitle}>{item.subtitle}</Text>
                  </View>
                ))}
              </View>
            )}

            <Button
              label={archived ? 'Mở lại nhóm' : 'Lưu trữ nhóm'}
              variant="secondary"
              disabled={statusBusy}
              onPress={() => void toggleArchived(detail)}
            />
          </ScrollView>

          <SharedExpenseSheet
            visible={sheetOpen}
            groupId={groupId}
            members={detail.members}
            date={today}
            onSaved={onSaved}
            onClose={() => setSheetOpen(false)}
          />
        </>
      ) : null}

      <Snackbar message={snackbar ?? ''} visible={snackbar !== null} onDismiss={() => setSnackbar(null)} />
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  topRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bgPage },
  topBar: { flex: 1 },
  topAction: {
    minHeight: spacing.touch,
    minWidth: spacing.touch,
    paddingHorizontal: spacing.page,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topActionText: { ...typography.sectionTitle, color: colors.primary },
  content: { paddingHorizontal: spacing.page, paddingBottom: spacing.xl, gap: spacing.lg },
  sectionTitle: { ...typography.sectionTitle, color: colors.textPrimary },
  card: {
    paddingHorizontal: spacing.card,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    ...elevation.sm,
  },
  empty: { ...typography.body, color: colors.textSecondary },
  activityRow: { paddingVertical: spacing.md, gap: spacing.xs },
  activityDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  activityTitle: { ...typography.body, color: colors.textPrimary },
  activitySubtitle: { ...typography.caption, color: colors.textSecondary },
});
