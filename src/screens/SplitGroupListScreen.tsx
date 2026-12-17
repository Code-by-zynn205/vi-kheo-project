import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/EmptyState';
import { MemberAvatar } from '@/components/MemberAvatar';
import { TopBar } from '@/components/TopBar';
import { listSplitGroups, type SplitGroupSummary } from '@/storage/splitGroups';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatMoney } from '@/utils/formatMoney';

const LOAD_ERROR_TEXT = 'Chưa tải được. Thử lại.';
const AVATAR_OVERLAP = -12;
const MAX_AVATARS = 2;

type ListState = { status: 'loading' } | { status: 'error' } | { status: 'ok'; groups: SplitGroupSummary[] };

function balanceText(balance: number): string {
  if (balance > 0) return `Bạn được nhận ${formatMoney(balance, 'plus')}`;
  if (balance < 0) return `Bạn cần trả ${formatMoney(balance)}`;
  return 'Đã cân bằng';
}

function GroupCard({ summary, onPress }: { summary: SplitGroupSummary; onPress: () => void }) {
  const styles = useThemedStyles(createStyles);
  const { group, members, myBalance } = summary;
  const text = balanceText(myBalance);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${group.name}. ${text}`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.cardTexts}>
        <Text style={styles.groupName} numberOfLines={1}>
          {group.name}
        </Text>
        <Text style={[styles.balance, myBalance > 0 ? styles.plus : myBalance < 0 ? styles.minus : styles.zero]}>
          {text}
        </Text>
      </View>
      <View style={styles.avatars}>
        {members.slice(0, MAX_AVATARS).map((m, index) => (
          <MemberAvatar
            key={m.id}
            displayName={m.displayName}
            isMe={m.isMe}
            style={index > 0 ? { marginLeft: AVATAR_OVERLAP } : undefined}
          />
        ))}
      </View>
    </Pressable>
  );
}

/** SplitGroupListScreen (US15, M12): thẻ nhóm ACTIVE ở trên, ARCHIVED thu gọn ở dưới. */
export function SplitGroupListScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [state, setState] = useState<ListState>({ status: 'loading' });
  const [archivedOpen, setArchivedOpen] = useState(false);
  // Chỉ nhận kết quả của lần đọc mới nhất.
  const requestId = useRef(0);

  const load = useCallback(() => {
    const id = ++requestId.current;
    void (async () => {
      try {
        const groups = await listSplitGroups();
        if (id === requestId.current) setState({ status: 'ok', groups: groups ?? [] });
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

  const openForm = () => router.push('/groups/form');
  const openGroup = (id: string) => router.push({ pathname: '/groups/[id]', params: { id } });

  const active = state.status === 'ok' ? state.groups.filter((g) => g.group.status === 'ACTIVE') : [];
  const archived = state.status === 'ok' ? state.groups.filter((g) => g.group.status === 'ARCHIVED') : [];

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.topRow}>
        <View style={styles.topBar}>
          <TopBar variant="back-title" title="Chia tiền nhóm" onBack={() => router.back()} />
        </View>
        <Pressable onPress={openForm} style={styles.addButton} accessibilityRole="button" accessibilityLabel="+ Tạo nhóm">
          <Text style={styles.addText}>+ Tạo nhóm</Text>
        </Pressable>
      </View>

      {state.status === 'error' ? (
        <EmptyState message={LOAD_ERROR_TEXT} actionLabel="Thử lại" onAction={load} />
      ) : state.status === 'ok' ? (
        state.groups.length === 0 ? (
          <EmptyState message="Chưa có nhóm chia tiền nào" actionLabel="+ Tạo nhóm đầu tiên" onAction={openForm} />
        ) : (
          <ScrollView contentContainerStyle={styles.content}>
            {active.map((summary) => (
              <GroupCard key={summary.group.id} summary={summary} onPress={() => openGroup(summary.group.id)} />
            ))}
            {archived.length > 0 ? (
              <View style={styles.archived}>
                <Pressable
                  onPress={() => setArchivedOpen((open) => !open)}
                  accessibilityRole="button"
                  accessibilityLabel={`Đã lưu trữ (${archived.length})`}
                  accessibilityState={{ expanded: archivedOpen }}
                  style={styles.archivedHeader}
                >
                  <Text style={styles.archivedTitle}>{`Đã lưu trữ (${archived.length})`}</Text>
                </Pressable>
                {archivedOpen
                  ? archived.map((summary) => (
                      <GroupCard key={summary.group.id} summary={summary} onPress={() => openGroup(summary.group.id)} />
                    ))
                  : null}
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
  content: { paddingHorizontal: spacing.page, paddingBottom: spacing.xl, gap: spacing.md },
  card: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.card,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    ...elevation.sm,
  },
  pressed: { opacity: 0.94, transform: [{ scale: 0.985 }] },
  cardTexts: { flex: 1, gap: spacing.xs },
  groupName: { ...typography.sectionTitle, color: colors.textPrimary },
  balance: { ...typography.body },
  plus: { color: colors.successText },
  minus: { color: colors.dangerText },
  zero: { color: colors.textSecondary },
  avatars: { flexDirection: 'row', alignItems: 'center' },
  archived: { gap: spacing.md },
  archivedHeader: { minHeight: spacing.touch, justifyContent: 'center' },
  archivedTitle: { ...typography.sectionTitle, color: colors.textSecondary },
});
