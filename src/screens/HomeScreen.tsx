import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DailyAllowanceCard } from '@/components/DailyAllowanceCard';
import { EmptyState } from '@/components/EmptyState';
import { Fab } from '@/components/Fab';
import { Icon } from '@/components/Icon';
import { Snackbar } from '@/components/Snackbar';
import { TopBar } from '@/components/TopBar';
import { TransactionItem } from '@/components/TransactionItem';
import { useBootstrap } from '@/hooks/BootstrapContext';
import { useToday } from '@/hooks/useToday';
import { useTodayTransactions } from '@/hooks/useTodayTransactions';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatDayHeader } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const FAB_HEIGHT = 56;
const INVITE_MESSAGE = 'Muốn được nhắc ghi chép mỗi tối?';
// Chừa chỗ dưới danh sách để nút nổi không che khoản chi cuối.
const LIST_BOTTOM_PADDING = FAB_HEIGHT + spacing.lg * 2;

/**
 * HomeScreen: thanh trên (+ icon cài đặt, US19) + "Chi tiêu hôm nay" + nút nổi (US01);
 * thẻ hạn mức `DailyAllowanceCard` đủ 5 trạng thái (US02 `NO_BUDGET`, US03 còn lại).
 * Chưa có lịch sử (US08).
 */
export function HomeScreen() {
  const router = useRouter();
  const { saved, budgetSaved, inviteReminder } = useLocalSearchParams<{
    saved?: string;
    budgetSaved?: string;
    inviteReminder?: string;
  }>();
  const bootstrap = useBootstrap();
  const today = useToday();
  const data = useTodayTransactions(today);
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);

  // Quay về từ /add với inviteReminder=1 (sau khoản thứ 3, US05): lời mời bật nhắc thay cho "Đã lưu"; xoá cả hai tham số.
  useEffect(() => {
    if (inviteReminder === '1') {
      setInviteOpen(true);
      router.setParams({ saved: undefined, inviteReminder: undefined });
    }
  }, [inviteReminder, router]);

  // Quay về từ /add với saved=1: hiện "Đã lưu" một lần rồi xoá tham số.
  useEffect(() => {
    if (saved === '1' && inviteReminder !== '1') {
      setSnackbar('Đã lưu');
      router.setParams({ saved: undefined });
    }
  }, [saved, inviteReminder, router]);

  // Quay về từ /budget (mở từ nút "Đặt ngân sách tháng") với budgetSaved=1: cùng cơ chế với saved=1.
  useEffect(() => {
    if (budgetSaved === '1') {
      setSnackbar('Đã cập nhật ngân sách');
      router.setParams({ budgetSaved: undefined });
    }
  }, [budgetSaved, router]);

  const openAdd = () => router.push('/add');
  const openBudget = () => router.push({ pathname: '/budget', params: { from: 'home' } });
  const hasError = bootstrap.status === 'error' || data.status === 'error';
  const retry = bootstrap.status === 'error' ? bootstrap.retry : data.reload;

  // US02 + US03: thẻ hạn mức luôn hiện khi đã đọc xong; tự là NO_BUDGET khi chưa có ngân sách tháng (AC6)
  // hoặc một trong SAFE / WARNING / OVER / OUT_OF_BUDGET khi đã có (AC2 – AC5).
  const allowanceCard =
    data.status === 'ok' ? (
      <View style={styles.cardSlot}>
        <DailyAllowanceCard allowance={data.allowance} monthUsage={data.monthUsage} onSetBudget={openBudget} />
      </View>
    ) : null;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.topRow}>
        <View style={styles.topBar}>
          <TopBar variant="title" title="Hôm nay" subtitle={formatDayHeader(today)} />
        </View>
        <Pressable
          onPress={() => router.push('/settings')}
          style={styles.settingsButton}
          accessibilityRole="button"
          accessibilityLabel="Cài đặt"
        >
          <Icon name="settings" />
        </Pressable>
      </View>

      {hasError ? (
        <EmptyState message="Không tải được dữ liệu. Thử mở lại app." actionLabel="Thử lại" onAction={retry} />
      ) : data.status === 'ok' ? (
        data.items.length === 0 ? (
          <View style={styles.emptyWrap}>
            {allowanceCard}
            <EmptyState message="Chưa có khoản chi nào hôm nay" actionLabel="+ Ghi khoản chi" onAction={openAdd} />
          </View>
        ) : (
          <FlatList
            data={data.items}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => <TransactionItem transaction={item} />}
            ItemSeparatorComponent={Separator}
            ListHeaderComponent={
              <>
                {allowanceCard}
                <SectionHeader totalExpense={data.totalExpense} />
              </>
            }
            contentContainerStyle={styles.listContent}
            style={styles.list}
          />
        )
      ) : null}

      {!hasError && data.status === 'ok' ? (
        <View style={styles.fabSlot} pointerEvents="box-none">
          <Fab label="+ Ghi khoản chi" onPress={openAdd} />
        </View>
      ) : null}

      <Snackbar
        message={inviteOpen ? INVITE_MESSAGE : (snackbar ?? '')}
        visible={inviteOpen || snackbar !== null}
        actionLabel={inviteOpen ? 'Bật' : undefined}
        onAction={inviteOpen ? () => router.push({ pathname: '/settings', params: { askReminder: '1' } }) : undefined}
        onDismiss={() => {
          setInviteOpen(false);
          setSnackbar(null);
        }}
        offset={FAB_HEIGHT + spacing.lg * 2}
      />
    </SafeAreaView>
  );
}

function SectionHeader({ totalExpense }: { totalExpense: number }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        Chi tiêu hôm nay
      </Text>
      {/* Hôm nay chỉ có khoản thu: hiện "0đ" trung tính, không phải "−0đ" (US07 AC5). */}
      {totalExpense > 0 ? (
        <Text style={styles.sectionTotal}>{formatMoney(totalExpense, 'minus')}</Text>
      ) : (
        <Text style={styles.sectionTotalZero}>{formatMoney(0)}</Text>
      )}
    </View>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  topRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bgPage },
  topBar: { flex: 1 },
  // Icon 24px nằm giữa vùng bấm 48px; bù lề để icon cách mép phải đúng lề trang.
  settingsButton: {
    width: spacing.touch,
    height: spacing.touch,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.page - (spacing.touch - 24) / 2,
  },
  list: { flex: 1 },
  emptyWrap: { paddingHorizontal: spacing.page },
  cardSlot: { paddingTop: spacing.sm, paddingBottom: spacing.sm },
  listContent: { paddingHorizontal: spacing.page, paddingBottom: LIST_BOTTOM_PADDING },
  sectionHeader: {
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  sectionTitle: { ...typography.sectionTitle, color: colors.textPrimary, flexShrink: 1 },
  sectionTotal: { ...typography.sectionTitle, color: colors.dangerText },
  sectionTotalZero: { ...typography.sectionTitle, color: colors.textSecondary },
  separator: { height: spacing.sm },
  fabSlot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: spacing.lg,
    alignItems: 'center',
  },
});
