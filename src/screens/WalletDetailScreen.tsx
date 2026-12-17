import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { ReconcileSheet } from '@/components/ReconcileSheet';
import { Snackbar } from '@/components/Snackbar';
import { TopBar } from '@/components/TopBar';
import { TransactionItem } from '@/components/TransactionItem';
import { TransferSheet } from '@/components/TransferSheet';
import { NEGATIVE_BALANCE_TEXT } from '@/components/WalletCard';
import { WALLET_TYPE_LABELS } from '@/components/WalletTypeChip';
import { consumeReportDetailFeedback } from '@/hooks/reportDetailFeedback';
import { useCategoryList } from '@/hooks/useCategoryList';
import { buildTransferTitles, useWallets, WALLET_LOAD_ERROR_TEXT } from '@/hooks/useWallets';
import { walletIdOf } from '@/logic/wallets';
import { syncReminders } from '@/reminder/scheduler';
import { restoreTransaction } from '@/storage/transactions';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatMoney } from '@/utils/formatMoney';

const UNDO_ERROR_TEXT = 'Không hoàn tác được. Thử lại.';

interface SnackbarState {
  key: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

/** WalletDetailScreen (US13a/US13b, M8): số dư, chuyển tiền, đối chiếu và giao dịch của riêng một ví. */
export function WalletDetailScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const data = useWallets();
  const categories = useCategoryList();
  const [transferOpen, setTransferOpen] = useState(false);
  const [reconcileOpen, setReconcileOpen] = useState(false);
  const [snackbar, setSnackbar] = useState<SnackbarState | null>(null);
  const snackbarCount = useRef(0);
  const undoing = useRef(false);

  const reload = data.reload;
  const showSnackbar = useCallback((state: Omit<SnackbarState, 'key'>) => {
    snackbarCount.current += 1;
    setSnackbar({ ...state, key: snackbarCount.current });
  }, []);

  const undo = useCallback(
    async (txId: string) => {
      if (undoing.current) return;
      undoing.current = true;
      try {
        await restoreTransaction(txId);
      } catch {
        undoing.current = false;
        showSnackbar({ message: UNDO_ERROR_TEXT, actionLabel: 'Thử lại', onAction: () => void undo(txId) });
        return;
      }
      try {
        await syncReminders();
      } catch {
        // Lịch nhắc sẽ được làm mới ở lần mở app sau.
      }
      undoing.current = false;
      reload();
    },
    [reload, showSnackbar],
  );

  // Quay về từ màn sửa khoản: hiện kết quả một lần, xoá thì cho "Hoàn tác" (US06).
  useFocusEffect(
    useCallback(() => {
      const feedback = consumeReportDetailFeedback();
      if (feedback?.type === 'edited') showSnackbar({ message: 'Đã lưu thay đổi' });
      if (feedback?.type === 'deleted') {
        showSnackbar({
          message: `Đã xoá khoản ${formatMoney(feedback.amount)}`,
          actionLabel: 'Hoàn tác',
          onAction: () => void undo(feedback.id),
        });
      }
    }, [showSnackbar, undo]),
  );

  const wallet = data.status === 'ok' ? data.wallets.find((w) => w.id === id) : undefined;
  const items = data.status === 'ok' && wallet ? data.transactions.filter((t) => walletIdOf(t) === wallet.id) : [];
  const titles = data.status === 'ok' ? buildTransferTitles(data.transactions, data.wallets) : {};
  const balance = data.status === 'ok' && wallet ? (data.balances[wallet.id] ?? 0) : 0;
  const isActive = wallet?.status === 'ACTIVE';

  const header = wallet ? (
    <View style={styles.header}>
      <View style={styles.summary}>
        <Text style={styles.summaryLabel}>{`Số dư hiện tại · ${WALLET_TYPE_LABELS[wallet.type]}`}</Text>
        <Text style={[styles.balance, balance < 0 && styles.negative]} numberOfLines={1} adjustsFontSizeToFit>
          {formatMoney(balance)}
        </Text>
        {balance < 0 ? <Text style={styles.warning}>{NEGATIVE_BALANCE_TEXT}</Text> : null}
      </View>
      {isActive ? (
        <View style={styles.actions}>
          <Button label="Chuyển tiền" onPress={() => setTransferOpen(true)} style={styles.action} />
          <Button
            label="Đối chiếu số dư"
            variant="secondary"
            onPress={() => setReconcileOpen(true)}
            style={styles.action}
          />
        </View>
      ) : (
        <Text style={styles.archivedNote}>Ví đã lưu trữ</Text>
      )}
      <Text style={styles.sectionTitle} accessibilityRole="header">
        Giao dịch của ví
      </Text>
    </View>
  ) : undefined;

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.topRow}>
        <View style={styles.topBar}>
          <TopBar variant="back-title" title={wallet?.name ?? 'Ví của tôi'} onBack={() => router.back()} />
        </View>
        {wallet ? (
          <Pressable
            onPress={() => router.push({ pathname: '/wallets/form', params: { id: wallet.id } })}
            style={styles.editButton}
            accessibilityRole="button"
            accessibilityLabel="Sửa ví"
          >
            <Text style={styles.editText}>Sửa ví</Text>
          </Pressable>
        ) : null}
      </View>

      {data.status === 'error' || (data.status === 'ok' && !wallet) ? (
        <EmptyState message={WALLET_LOAD_ERROR_TEXT} actionLabel="Thử lại" onAction={data.reload} />
      ) : data.status === 'ok' ? (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TransactionItem
              transaction={item}
              categories={categories}
              transferTitle={titles[item.id]}
              showDate
              onPress={() => router.push({ pathname: '/edit/[id]', params: { id: item.id, from: 'wallet' } })}
            />
          )}
          ItemSeparatorComponent={Separator}
          ListHeaderComponent={header}
          ListEmptyComponent={<Text style={styles.empty}>Ví này chưa có giao dịch nào</Text>}
          contentContainerStyle={styles.content}
        />
      ) : null}

      {data.status === 'ok' && wallet && isActive ? (
        <>
          <TransferSheet
            visible={transferOpen}
            wallets={data.active}
            initialFromId={wallet.id}
            onDone={() => {
              setTransferOpen(false);
              showSnackbar({ message: 'Đã chuyển tiền' });
              data.reload();
            }}
            onClose={() => setTransferOpen(false)}
          />
          <ReconcileSheet
            visible={reconcileOpen}
            walletId={wallet.id}
            balance={balance}
            onDone={() => {
              setReconcileOpen(false);
              showSnackbar({ message: 'Đã đối chiếu số dư' });
              data.reload();
            }}
            onClose={() => setReconcileOpen(false)}
          />
        </>
      ) : null}

      <Snackbar
        key={snackbar?.key ?? 'idle'}
        message={snackbar?.message ?? ''}
        visible={snackbar !== null}
        actionLabel={snackbar?.actionLabel}
        onAction={snackbar?.onAction}
        onDismiss={() => setSnackbar((current) => (current && current.key === snackbar?.key ? null : current))}
      />
    </SafeAreaView>
  );
}

function Separator() {
  const styles = useThemedStyles(createStyles);
  return <View style={styles.separator} />;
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
  content: { paddingHorizontal: spacing.page, paddingBottom: spacing.xl },
  header: { gap: spacing.md, paddingBottom: spacing.sm },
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
  balance: { ...typography.screenTitle, color: colors.textPrimary },
  negative: { color: colors.dangerText },
  warning: { ...typography.caption, color: colors.dangerText },
  // Xuống dòng khi chữ hệ thống lớn (màn 360px).
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  action: { flexGrow: 1 },
  archivedNote: { ...typography.body, color: colors.textSecondary },
  sectionTitle: { ...typography.sectionTitle, color: colors.textPrimary },
  empty: { ...typography.body, color: colors.textSecondary, textAlign: 'center', paddingVertical: spacing.xl },
  separator: { height: spacing.sm },
});
