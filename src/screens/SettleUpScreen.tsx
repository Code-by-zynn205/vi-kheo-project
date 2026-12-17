import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/EmptyState';
import { SettlementSheet } from '@/components/SettlementSheet';
import { Snackbar } from '@/components/Snackbar';
import { TopBar } from '@/components/TopBar';
import { useToday } from '@/hooks/useToday';
import type { SettlementSuggestion } from '@/logic/splitGroup';
import { getSplitGroupDetail } from '@/storage/splitGroups';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatMoney } from '@/utils/formatMoney';

const LOAD_ERROR_TEXT = 'Chưa tải được. Thử lại.';

type SuggestState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ok'; suggestions: SettlementSuggestion[] };

/** SettleUpScreen (US15, BR-83): gợi ý thanh toán tối thiểu số lượt chuyển + nút "Ghi nhận". */
export function SettleUpScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const today = useToday();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const groupId = typeof id === 'string' ? id : '';
  const [state, setState] = useState<SuggestState>({ status: 'loading' });
  const [selected, setSelected] = useState<SettlementSuggestion | null>(null);
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const requestId = useRef(0);

  const load = useCallback(() => {
    const request = ++requestId.current;
    void (async () => {
      try {
        const detail = await getSplitGroupDetail(groupId);
        if (request === requestId.current) setState({ status: 'ok', suggestions: detail.suggestions });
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
    setSelected(null);
    setSnackbar('Đã ghi nhận thanh toán');
    load();
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <TopBar variant="back-title" title="Gợi ý thanh toán" onBack={() => router.back()} />

      {state.status === 'error' ? (
        <EmptyState message={LOAD_ERROR_TEXT} actionLabel="Thử lại" onAction={load} />
      ) : state.status === 'ok' ? (
        state.suggestions.length === 0 ? (
          <View style={styles.doneBlock}>
            <Text style={styles.doneText}>Mọi người đã thanh toán xong</Text>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.content}>
            {state.suggestions.map((s) => (
              <View key={`${s.fromMemberId}-${s.toMemberId}`} style={styles.row}>
                <Text style={styles.rowText}>{`${s.fromName} trả ${s.toName} ${formatMoney(s.amount)}`}</Text>
                <Pressable
                  onPress={() => setSelected(s)}
                  accessibilityRole="button"
                  accessibilityLabel={`Ghi nhận: ${s.fromName} trả ${s.toName} ${formatMoney(s.amount)}`}
                  style={styles.action}
                >
                  <Text style={styles.actionText}>Ghi nhận</Text>
                </Pressable>
              </View>
            ))}
          </ScrollView>
        )
      ) : null}

      <SettlementSheet
        visible={selected !== null}
        groupId={groupId}
        suggestion={selected}
        date={today}
        onSaved={onSaved}
        onClose={() => setSelected(null)}
      />
      <Snackbar message={snackbar ?? ''} visible={snackbar !== null} onDismiss={() => setSnackbar(null)} />
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  content: { paddingHorizontal: spacing.page, paddingBottom: spacing.xl, gap: spacing.md },
  row: {
    minHeight: 64,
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
  rowText: { ...typography.body, flex: 1, color: colors.textPrimary },
  action: {
    minHeight: spacing.touch,
    minWidth: spacing.touch,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.control,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { ...typography.sectionTitle, color: colors.primary },
  doneBlock: { alignItems: 'center', paddingVertical: spacing.xxl, paddingHorizontal: spacing.page },
  doneText: { ...typography.body, color: colors.successText, textAlign: 'center' },
});
