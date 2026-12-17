import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AllocationBar } from '@/components/AllocationBar';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { Snackbar } from '@/components/Snackbar';
import { TopBar } from '@/components/TopBar';
import { TransferSheet } from '@/components/TransferSheet';
import { WalletCard } from '@/components/WalletCard';
import { useWallets, WALLET_LOAD_ERROR_TEXT } from '@/hooks/useWallets';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Wallet } from '@/types';
import { formatMoney } from '@/utils/formatMoney';

const SUGGESTION_TEXT = 'Thêm ví ngân hàng hoặc ví điện tử để biết mỗi nơi còn bao nhiêu tiền.';

/** WalletListScreen (US13a, M8): tổng tài sản tính ngân sách, chuyển tiền và danh sách ví. */
export function WalletListScreen() {
  const styles = useThemedStyles(createStyles);
  const colors = useThemeColors();
  const router = useRouter();
  const data = useWallets();
  const [transferOpen, setTransferOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [transferred, setTransferred] = useState(false);

  const openForm = () => router.push('/wallets/form');
  const openWallet = (id: string) => router.push({ pathname: '/wallets/[id]', params: { id } });

  const card = (wallet: Wallet, balance: number, isDefault: boolean) => (
    <WalletCard
      key={wallet.id}
      wallet={wallet}
      balance={balance}
      isDefault={isDefault}
      onPress={() => openWallet(wallet.id)}
    />
  );

  const walletSegmentPalette = [
    colors.primary,
    colors.success,
    colors.catDiChuyen,
    colors.catNhaTro,
    colors.catAnUong,
  ];
  const positiveWalletSegments =
    data.status === 'ok'
      ? data.active
          .map((w, index) => ({
            key: w.id,
            label: w.name,
            amount: Math.max(0, data.balances[w.id] ?? 0),
            color: walletSegmentPalette[index % walletSegmentPalette.length],
          }))
          .filter((s) => s.amount > 0)
      : [];

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.topRow}>
        <View style={styles.topBar}>
          <TopBar variant="back-title" title="Ví của tôi" onBack={() => router.back()} />
        </View>
        <Pressable onPress={openForm} style={styles.addButton} accessibilityRole="button" accessibilityLabel="+ Thêm ví">
          <Text style={styles.addText}>+ Thêm ví</Text>
        </Pressable>
      </View>

      {data.status === 'error' ? (
        <EmptyState message={WALLET_LOAD_ERROR_TEXT} actionLabel="Thử lại" onAction={data.reload} />
      ) : data.status === 'ok' ? (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.summary}>
            <Text style={styles.summaryLabel}>Tổng tài sản tính ngân sách</Text>
            <Text
              style={[styles.summaryAmount, data.totalBudgetAssets < 0 && styles.negative]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatMoney(data.totalBudgetAssets)}
            </Text>
            {positiveWalletSegments.length >= 2 ? (
              <AllocationBar segments={positiveWalletSegments} title="Phân bổ theo ví" />
            ) : null}
            <Button label="Chuyển tiền" variant="secondary" onPress={() => setTransferOpen(true)} />
          </View>

          {data.active.map((w) => card(w, data.balances[w.id] ?? 0, w.id === data.defaultWalletId))}

          {data.onlySeedWallet ? (
            <View style={styles.suggestion}>
              <Text style={styles.suggestionText}>{SUGGESTION_TEXT}</Text>
              <Button label="Thêm ví" variant="text" onPress={openForm} />
            </View>
          ) : null}

          {data.archived.length > 0 ? (
            <View style={styles.archived}>
              <Pressable
                onPress={() => setShowArchived((v) => !v)}
                style={styles.archivedHeader}
                accessibilityRole="button"
                accessibilityLabel="Ví đã lưu trữ"
                accessibilityState={{ expanded: showArchived }}
              >
                <Text style={styles.archivedTitle}>Ví đã lưu trữ</Text>
                <View style={showArchived ? styles.chevronOpen : undefined}>
                  <Icon name="chevronRight" color={colors.textSecondary} />
                </View>
              </Pressable>
              {showArchived ? data.archived.map((w) => card(w, data.balances[w.id] ?? 0, false)) : null}
            </View>
          ) : null}
        </ScrollView>
      ) : null}

      {data.status === 'ok' ? (
        <TransferSheet
          visible={transferOpen}
          wallets={data.active}
          initialFromId={data.defaultWalletId}
          onDone={() => {
            setTransferOpen(false);
            setTransferred(true);
            data.reload();
          }}
          onClose={() => setTransferOpen(false)}
        />
      ) : null}

      <Snackbar message="Đã chuyển tiền" visible={transferred} onDismiss={() => setTransferred(false)} />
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
  summary: {
    gap: spacing.sm,
    padding: spacing.card,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    ...elevation.md,
  },
  summaryLabel: { ...typography.body, color: colors.textSecondary },
  summaryAmount: { ...typography.screenTitle, color: colors.textPrimary },
  negative: { color: colors.dangerText },
  suggestion: {
    gap: spacing.sm,
    padding: spacing.card,
    borderRadius: radius.card,
    backgroundColor: colors.primaryLight,
  },
  suggestionText: { ...typography.body, color: colors.textPrimary },
  archived: { gap: spacing.sm },
  archivedHeader: {
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  archivedTitle: { ...typography.sectionTitle, color: colors.textSecondary, flexShrink: 1 },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
});
