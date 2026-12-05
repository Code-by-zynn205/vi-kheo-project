import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ConfirmRecurringSheet,
  PendingRecurringCard,
  type PendingOccurrence,
} from '@/components/ConfirmRecurringSheet';
import { EmptyState } from '@/components/EmptyState';
import { RecurringItem } from '@/components/RecurringItem';
import { TopBar } from '@/components/TopBar';
import { useCategoryList } from '@/hooks/useCategoryList';
import { useToday } from '@/hooks/useToday';
import { listPendingOccurrences, listRecurringRules } from '@/storage/recurring';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { RecurringRule, RecurringRuleStatus } from '@/types';

const LOAD_ERROR_TEXT = 'Không tải được dữ liệu. Thử lại.';

const GROUPS: readonly { status: RecurringRuleStatus; title: string }[] = [
  { status: 'ACTIVE', title: 'Đang chạy' },
  { status: 'PAUSED', title: 'Tạm dừng' },
  { status: 'ENDED', title: 'Đã kết thúc' },
];

type ListState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ok'; rules: RecurringRule[]; pending: PendingOccurrence[] };

/** RecurringListScreen (US09a): danh sách quy tắc chia nhóm Đang chạy / Tạm dừng / Đã kết thúc. */
export function RecurringListScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const today = useToday();
  const categories = useCategoryList();
  const [state, setState] = useState<ListState>({ status: 'loading' });
  const [sheetOpen, setSheetOpen] = useState(false);
  // Chỉ nhận kết quả của lần đọc mới nhất.
  const requestId = useRef(0);

  const load = useCallback(() => {
    const id = ++requestId.current;
    void (async () => {
      try {
        const rules = await listRecurringRules();
        // Kỳ chờ xác nhận là phần phụ: lỗi đọc không làm hỏng danh sách quy tắc.
        let pending: PendingOccurrence[] = [];
        try {
          pending = (await listPendingOccurrences()) ?? [];
        } catch {
          pending = [];
        }
        if (id === requestId.current) setState({ status: 'ok', rules: rules ?? [], pending });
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

  const pendingCount = state.status === 'ok' ? state.pending.length : 0;
  useEffect(() => {
    if (pendingCount === 0) setSheetOpen(false);
  }, [pendingCount]);

  const openForm = () => router.push('/recurring/form');
  const openRule = (id: string) => router.push({ pathname: '/recurring/form', params: { id } });

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.topRow}>
        <View style={styles.topBar}>
          <TopBar variant="back-title" title="Khoản định kỳ" onBack={() => router.back()} />
        </View>
        <Pressable
          onPress={openForm}
          style={styles.addButton}
          accessibilityRole="button"
          accessibilityLabel="+ Thêm"
        >
          <Text style={styles.addText}>+ Thêm</Text>
        </Pressable>
      </View>

      {state.status === 'error' ? (
        <EmptyState message={LOAD_ERROR_TEXT} actionLabel="Thử lại" onAction={load} />
      ) : state.status === 'ok' ? (
        state.rules.length === 0 && state.pending.length === 0 ? (
          <EmptyState message="Chưa có khoản định kỳ nào" actionLabel="+ Thêm khoản định kỳ" onAction={openForm} />
        ) : (
          <ScrollView contentContainerStyle={styles.content}>
            {state.pending.length > 0 ? (
              <PendingRecurringCard count={state.pending.length} onView={() => setSheetOpen(true)} />
            ) : null}
            {GROUPS.map((group) => {
              const rules = state.rules.filter((rule) => rule.status === group.status);
              if (rules.length === 0) return null;
              return (
                <View key={group.status} style={styles.group}>
                  <Text style={styles.groupTitle} accessibilityRole="header">
                    {group.title}
                  </Text>
                  {rules.map((rule) => (
                    <RecurringItem key={rule.id} rule={rule} categories={categories} onPress={() => openRule(rule.id)} />
                  ))}
                </View>
              );
            })}
          </ScrollView>
        )
      ) : null}

      {state.status === 'ok' && state.pending.length > 0 ? (
        <ConfirmRecurringSheet
          visible={sheetOpen}
          items={state.pending}
          today={today}
          onClose={() => setSheetOpen(false)}
          onChanged={load}
        />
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
  group: { gap: spacing.sm },
  groupTitle: { ...typography.sectionTitle, color: colors.textSecondary },
});
