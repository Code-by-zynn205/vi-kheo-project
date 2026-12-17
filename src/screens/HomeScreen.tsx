import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackupReminderCard } from '@/components/BackupReminderCard';
import { ConfirmRecurringSheet, PendingRecurringCard } from '@/components/ConfirmRecurringSheet';
import { DailyAllowanceCard } from '@/components/DailyAllowanceCard';
import { EmptyState } from '@/components/EmptyState';
import { Fab } from '@/components/Fab';
import { Icon } from '@/components/Icon';
import { Snackbar } from '@/components/Snackbar';
import { StreakCard } from '@/components/StreakCard';
import { TopBar } from '@/components/TopBar';
import { TransactionItem } from '@/components/TransactionItem';
import { useBootstrap } from '@/hooks/BootstrapContext';
import { useCategoryList } from '@/hooks/useCategoryList';
import { useToday } from '@/hooks/useToday';
import { useTodayTransactions } from '@/hooks/useTodayTransactions';
import { nextBackupSnoozeDate } from '@/logic/backupReminder';
import { syncReminders } from '@/reminder/scheduler';
import { updateSettings } from '@/storage/settings';
import { restoreTransaction } from '@/storage/transactions';
import { type ThemeColors } from '@/theme/colors';
import { useThemeSurfaces, useThemedStyles } from '@/theme/ThemeContext';
import { useHomeBudgetMode } from './useHomeBudgetMode';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatDayHeader } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const FAB_HEIGHT = 56;
const INVITE_MESSAGE = 'Muốn được nhắc ghi chép mỗi tối?';
const UNDO_ERROR_MESSAGE = 'Không hoàn tác được. Thử lại.';
const SNOOZE_ERROR_MESSAGE = 'Chưa lưu được. Thử lại.';

interface SnackbarState {
  key: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}
// Chừa chỗ dưới danh sách để nút nổi không che khoản chi cuối.
const LIST_BOTTOM_PADDING = FAB_HEIGHT + spacing.lg * 2;

/**
 * HomeScreen: thanh trên (+ icon cài đặt, US19) + "Chi tiêu hôm nay" + nút nổi (US01);
 * thẻ hạn mức `DailyAllowanceCard` đủ 5 trạng thái (US02 `NO_BUDGET`, US03 còn lại).
 * Liên kết "Xem các ngày trước" mở HistoryScreen (US08).
 */
export function HomeScreen() {
  const styles = useThemedStyles(createStyles);
  const surfaces = useThemeSurfaces();
  const router = useRouter();
  const { saved, budgetSaved, inviteReminder, edited, deletedId, deletedAmount, restoredCount } = useLocalSearchParams<{
    saved?: string;
    budgetSaved?: string;
    inviteReminder?: string;
    edited?: string;
    deletedId?: string;
    deletedAmount?: string;
    restoredCount?: string;
  }>();
  const bootstrap = useBootstrap();
  const today = useToday();
  const data = useTodayTransactions(today);
  // US26: chế độ ngân sách đã chọn và số còn lại cả tháng.
  const budgetView = useHomeBudgetMode(today, data);
  // US23 AC4: danh mục tự tạo (kể cả đã ẩn) để hàng giao dịch hiện đúng tên và icon.
  const categories = useCategoryList();
  // US09a: sheet xác nhận các khoản định kỳ chờ ghi.
  const [recurringSheetOpen, setRecurringSheetOpen] = useState(false);
  // US27: khoá đồng bộ chống bấm "Để sau" nhiều lần trước khi lưu xong.
  const [snoozingBackup, setSnoozingBackup] = useState(false);
  const snoozingBackupRef = useRef(false);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  // Một thanh Snackbar duy nhất; `key` tăng dần để mỗi lần hiện mới (kể cả cùng nội dung) đếm lại đủ 8 giây.
  const [snackbar, setSnackbar] = useState<SnackbarState | null>(null);
  const snackbarCount = useRef(0);
  // Khoá đồng bộ theo id: hai cú bấm "Hoàn tác" cùng tick chỉ gọi `restoreTransaction` một lần, không chặn khoản khác.
  const undoingIds = useRef(new Set<string>());
  // Luôn gọi bản `reload` mới nhất khi hoàn tác xong (closure của Snackbar có thể sống qua nhiều lần render).
  const reloadRef = useRef(data.reload);
  reloadRef.current = data.reload;

  const showSnackbar = useCallback((state: Omit<SnackbarState, 'key'>): number => {
    snackbarCount.current += 1;
    const nextKey = snackbarCount.current;
    setSnackbar({ ...state, key: nextKey });
    return nextKey;
  }, []);

  // Quay về từ /add với inviteReminder=1 (sau khoản thứ 3, US05): lời mời bật nhắc thay cho "Đã lưu"; xoá cả hai tham số.
  useEffect(() => {
    if (inviteReminder === '1') {
      showSnackbar({
        message: INVITE_MESSAGE,
        actionLabel: 'Bật',
        onAction: () => router.push({ pathname: '/settings', params: { askReminder: '1' } }),
      });
      router.setParams({ saved: undefined, inviteReminder: undefined });
    }
  }, [inviteReminder, router, showSnackbar]);

  // Quay về từ /add với saved=1: hiện "Đã lưu" một lần rồi xoá tham số.
  useEffect(() => {
    if (saved === '1' && inviteReminder !== '1') {
      showSnackbar({ message: 'Đã lưu' });
      router.setParams({ saved: undefined });
    }
  }, [saved, inviteReminder, router, showSnackbar]);

  // Quay về từ /budget (mở từ nút "Đặt ngân sách tháng") với budgetSaved=1: cùng cơ chế với saved=1.
  useEffect(() => {
    if (budgetSaved === '1') {
      showSnackbar({ message: 'Đã cập nhật ngân sách' });
      router.setParams({ budgetSaved: undefined });
    }
  }, [budgetSaved, router, showSnackbar]);

  // Quay về từ /edit/[id] sau "Lưu thay đổi" (US06 AC2).
  useEffect(() => {
    if (edited === '1') {
      showSnackbar({ message: 'Đã lưu thay đổi' });
      router.setParams({ edited: undefined });
    }
  }, [edited, router, showSnackbar]);

  // Quay về từ /backup?from=onboarding sau khôi phục thành công (US27 AC3).
  useEffect(() => {
    if (restoredCount !== undefined) {
      showSnackbar({ message: `Đã khôi phục ${restoredCount} bản ghi` });
      router.setParams({ restoredCount: undefined });
    }
  }, [restoredCount, router, showSnackbar]);

  // Quay về từ /edit/[id] sau "Xoá khoản này": "Hoàn tác" trong 8 giây (US06 AC6 – AC8).
  useEffect(() => {
    if (!deletedId || deletedAmount === undefined) return;
    const id = deletedId;
    const amount = Number(deletedAmount);
    router.setParams({ deletedId: undefined, deletedAmount: undefined });
    if (!Number.isFinite(amount)) return;

    // Key của thanh Snackbar mà lần Hoàn tác này đang gắn; lỗi đến trễ chỉ được hiện lại khi chưa có thanh mới hơn.
    let activeKey = 0;

    const undo = async () => {
      if (undoingIds.current.has(id)) return;
      undoingIds.current.add(id);
      const expectedKey = activeKey;
      try {
        await restoreTransaction(id);
      } catch {
        undoingIds.current.delete(id);
        if (snackbarCount.current === expectedKey) {
          activeKey = showSnackbar({
            message: UNDO_ERROR_MESSAGE,
            actionLabel: 'Thử lại',
            onAction: () => {
              void undo();
            },
          });
        }
        return;
      }
      // Hoàn tác khoản duy nhất hôm nay thì bỏ nhắc 21:00 (Review Focus #4); best-effort.
      try {
        await syncReminders();
      } catch {
        // Bỏ qua: lịch sẽ được làm mới ở lần mở app sau.
      }
      undoingIds.current.delete(id);
      reloadRef.current();
    };

    activeKey = showSnackbar({
      message: `Đã xoá khoản ${formatMoney(amount)}`,
      actionLabel: 'Hoàn tác',
      onAction: () => {
        void undo();
      },
    });
  }, [deletedId, deletedAmount, router, showSnackbar]);

  const pendingCount = data.status === 'ok' ? data.pendingOccurrences.length : 0;
  // Hết kỳ chờ xác nhận thì đóng sheet (và không giữ trạng thái mở cho lần có kỳ chờ sau).
  useEffect(() => {
    if (pendingCount === 0) setRecurringSheetOpen(false);
  }, [pendingCount]);

  const openAdd = () => router.push('/add');
  const openHistory = () => router.push('/history');
  const openBudget = () => router.push({ pathname: '/budget', params: { from: 'home' } });
  const onDismissBackupReminder = async () => {
    if (snoozingBackupRef.current) return;
    snoozingBackupRef.current = true;
    setSnoozingBackup(true);
    try {
      await updateSettings({ backupReminderSnoozedUntil: nextBackupSnoozeDate(today) });
      reloadRef.current();
    } catch {
      if (mountedRef.current) showSnackbar({ message: SNOOZE_ERROR_MESSAGE });
    } finally {
      snoozingBackupRef.current = false;
      if (mountedRef.current) setSnoozingBackup(false);
    }
  };
  const hasError = bootstrap.status === 'error' || data.status === 'error';
  const retry = bootstrap.status === 'error' ? bootstrap.retry : data.reload;

  // US02 + US03: thẻ hạn mức luôn hiện khi đã đọc xong; tự là NO_BUDGET khi chưa có ngân sách tháng (AC6)
  // hoặc một trong SAFE / WARNING / OVER / OUT_OF_BUDGET khi đã có (AC2 – AC5).
  const allowanceCard =
    data.status === 'ok' ? (
      <View style={styles.cardSlot}>
        {/* Đang tính số cả tháng thì chưa vẽ thẻ, tránh nháy số hạn mức ngày. */}
        {budgetView.pending ? null : (
          <DailyAllowanceCard
            allowance={data.allowance}
            monthUsage={data.monthUsage}
            previousBudgetAmount={data.previousBudgetAmount}
            reservedSummary={data.reservedSummary}
            budgetMode={budgetView.budgetMode}
            monthlyRemaining={budgetView.monthlyRemaining}
            onSetBudget={openBudget}
          />
        )}
        {/* US16: ẩn khi chuỗi < 1; hôm nay chưa ghi mà hôm qua có ghi vẫn hiện (AC2). */}
        <View style={styles.streakSlot}>
          <StreakCard streak={data.streak} />
        </View>
        {/* US09a: chỉ hiện khi có kỳ định kỳ chờ xác nhận; không có thì không thêm gì vào cây giao diện. */}
        {data.pendingOccurrences.length > 0 ? (
          <View style={styles.pendingSlot}>
            <PendingRecurringCard count={data.pendingOccurrences.length} onView={() => setRecurringSheetOpen(true)} />
          </View>
        ) : null}
        {/* US27: thẻ nhắc sao lưu định kỳ, chỉ chiếm chỗ khi `visible === true`. */}
        {data.backupReminder.visible ? (
          <View style={styles.pendingSlot}>
            <BackupReminderCard
              state={data.backupReminder}
              busy={snoozingBackup}
              onBackupNow={() => router.push('/backup')}
              onDismiss={() => void onDismissBackupReminder()}
            />
          </View>
        ) : null}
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
          style={({ pressed }) => [styles.settingsButton, { borderColor: surfaces.cardBorder }, pressed && styles.pressed]}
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
            <HistoryLink onPress={openHistory} />
          </View>
        ) : (
          <FlatList
            data={data.items}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <TransactionItem
                transaction={item}
                categories={categories}
                transferTitle={data.transferTitles?.[item.id]}
                onPress={() => router.push({ pathname: '/edit/[id]', params: { id: item.id } })}
              />
            )}
            ItemSeparatorComponent={Separator}
            ListFooterComponent={<HistoryLink onPress={openHistory} />}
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

      {data.status === 'ok' && data.pendingOccurrences.length > 0 ? (
        <ConfirmRecurringSheet
          visible={recurringSheetOpen}
          items={data.pendingOccurrences}
          today={today}
          onClose={() => setRecurringSheetOpen(false)}
          onChanged={data.reload}
        />
      ) : null}

      <Snackbar
        key={snackbar?.key ?? 'idle'}
        message={snackbar?.message ?? ''}
        visible={snackbar !== null}
        actionLabel={snackbar?.actionLabel}
        onAction={snackbar?.onAction}
        onDismiss={() => setSnackbar((current) => (current && current.key === snackbar?.key ? null : current))}
        offset={FAB_HEIGHT + spacing.lg * 2}
      />
    </SafeAreaView>
  );
}

function SectionHeader({ totalExpense }: { totalExpense: number }) {
  const styles = useThemedStyles(createStyles);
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

function HistoryLink({ onPress }: { onPress: () => void }) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable onPress={onPress} style={styles.historyLink} accessibilityRole="button">
      <Text style={styles.historyLinkText}>Xem các ngày trước</Text>
    </Pressable>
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
  // Icon 24px nằm giữa vùng bấm 48px; bù lề để icon cách mép phải đúng lề trang.
  settingsButton: {
    width: spacing.touch,
    height: spacing.touch,
    borderRadius: radius.pill,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.page - (spacing.touch - 24) / 2,
    ...elevation.sm,
  },
  pressed: { opacity: 0.9, transform: [{ scale: 0.94 }] },
  list: { flex: 1 },
  emptyWrap: { paddingHorizontal: spacing.page },
  cardSlot: { paddingTop: spacing.sm, paddingBottom: spacing.sm },
  // Chỉ chừa khoảng cách khi thẻ chuỗi thật sự hiện: slot rỗng không có chiều cao.
  streakSlot: { marginTop: spacing.sm },
  pendingSlot: { marginTop: spacing.sm },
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
  historyLink: { minHeight: spacing.touch, alignItems: 'center', justifyContent: 'center' },
  historyLinkText: { ...typography.sectionTitle, color: colors.primary },
  fabSlot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: spacing.lg,
    alignItems: 'center',
  },
});
