import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CalendarSheet } from '@/components/CalendarSheet';
import { DateNavigator } from '@/components/DateNavigator';
import { EmptyState } from '@/components/EmptyState';
import { Snackbar } from '@/components/Snackbar';
import { TopBar } from '@/components/TopBar';
import { TransactionItem } from '@/components/TransactionItem';
import { useHistoryDay } from '@/hooks/useHistoryDay';
import { useToday } from '@/hooks/useToday';
import {
  canStepNext,
  canStepPrev,
  clampHistoryDate,
  formatDaySummary,
  initialHistoryDate,
  stepHistoryDate,
} from '@/logic/historyDay';
import { syncReminders } from '@/reminder/scheduler';
import { ensureAppMeta } from '@/storage/appMeta';
import { restoreTransaction } from '@/storage/transactions';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatDayHeader } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const UNDO_ERROR_MESSAGE = 'Không hoàn tác được. Thử lại.';
const LOAD_ERROR_MESSAGE = 'Không tải được dữ liệu. Thử lại.';
const EMPTY_DAY_MESSAGE = 'Ngày này không có khoản nào';

interface SnackbarState {
  key: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

type MetaState = { status: 'loading' } | { status: 'ready'; firstOpenDate: string } | { status: 'error' };

/**
 * HistoryScreen (US08): xem giao dịch theo từng ngày, mặc định ở hôm qua; lùi/tiến từng ngày hoặc chọn từ lịch,
 * chỉ trong [firstOpenDate, hôm nay]. Bấm một khoản để sửa/xoá (EditTransactionSheet, `from='history'`).
 */
export function HistoryScreen() {
  const router = useRouter();
  const { edited, deletedId, deletedAmount } = useLocalSearchParams<{
    edited?: string;
    deletedId?: string;
    deletedAmount?: string;
  }>();
  const today = useToday();

  const [meta, setMeta] = useState<MetaState>({ status: 'loading' });
  const [metaKey, setMetaKey] = useState(0);
  // Ngày đang xem; null cho tới khi đọc xong `firstOpenDate`.
  const [selected, setSelected] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    ensureAppMeta(today).then(
      (appMeta) => {
        if (cancelled) return;
        setMeta({ status: 'ready', firstOpenDate: appMeta.firstOpenDate });
        // Chỉ đặt ngày mặc định một lần (AC1, AC2); qua nửa đêm giữ ngày đang xem.
        setSelected((current) => current ?? initialHistoryDate(today, appMeta.firstOpenDate));
      },
      () => {
        if (!cancelled) setMeta({ status: 'error' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [today, metaKey]);

  const retryMeta = () => {
    setMeta({ status: 'loading' });
    setMetaKey((k) => k + 1);
  };

  const ready = meta.status === 'ready' && selected !== null;
  const maxDate = today;
  const minDate = meta.status === 'ready' && meta.firstOpenDate <= today ? meta.firstOpenDate : today;
  // Kẹp lại phòng khi `today` đổi (qua nửa đêm) hoặc dữ liệu lệch: không bao giờ vượt [minDate, maxDate].
  const selectedDate = ready ? clampHistoryDate(selected, minDate, maxDate) : null;

  const data = useHistoryDay(selectedDate);

  // Một thanh Snackbar duy nhất; `key` tăng dần để mỗi lần hiện mới (kể cả cùng nội dung) đếm lại đủ 8 giây.
  const [snackbar, setSnackbar] = useState<SnackbarState | null>(null);
  const snackbarCount = useRef(0);
  // Khoá đồng bộ theo id: hai cú bấm "Hoàn tác" cùng tick chỉ gọi `restoreTransaction` một lần.
  const undoingIds = useRef(new Set<string>());
  const reloadRef = useRef(data.reload);
  reloadRef.current = data.reload;

  const showSnackbar = useCallback((state: Omit<SnackbarState, 'key'>): number => {
    snackbarCount.current += 1;
    const nextKey = snackbarCount.current;
    setSnackbar({ ...state, key: nextKey });
    return nextKey;
  }, []);

  // Quay về từ /edit/[id] sau "Lưu thay đổi".
  useEffect(() => {
    if (edited === '1') {
      showSnackbar({ message: 'Đã lưu thay đổi' });
      router.setParams({ edited: undefined });
    }
  }, [edited, router, showSnackbar]);

  // Quay về từ /edit/[id] sau "Xoá khoản này": "Hoàn tác" trong 8 giây.
  useEffect(() => {
    if (!deletedId || deletedAmount === undefined) return;
    const id = deletedId;
    const amount = Number(deletedAmount);
    router.setParams({ deletedId: undefined, deletedAmount: undefined });
    if (!Number.isFinite(amount)) return;

    // Key của thanh Snackbar mà lần Hoàn tác này đang gắn; lỗi đến trễ chỉ được hiện khi chưa có thanh mới hơn.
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
      // Hoàn tác có thể đổi việc hôm nay có khoản hay không → làm mới nhắc 21:00; best-effort.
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

  const step = (delta: number) => {
    if (selectedDate === null) return;
    setSelected(stepHistoryDate(selectedDate, delta, minDate, maxDate));
  };

  const hasError = meta.status === 'error' || data.status === 'error';
  const retry = meta.status === 'error' ? retryMeta : data.reload;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TopBar variant="back-title" title="Lịch sử" onBack={() => router.back()} />

      {hasError ? (
        <EmptyState message={LOAD_ERROR_MESSAGE} actionLabel="Thử lại" onAction={retry} />
      ) : selectedDate === null ? null : (
        <>
          <DateNavigator
            label={selectedDate === today ? 'Hôm nay' : formatDayHeader(selectedDate)}
            canPrev={canStepPrev(selectedDate, minDate)}
            canNext={canStepNext(selectedDate, maxDate)}
            onPrev={() => step(-1)}
            onNext={() => step(1)}
            onOpenCalendar={() => setCalendarOpen(true)}
          />

          {data.status === 'ok' ? (
            <>
              <Text style={styles.summary}>{formatDaySummary(data.summary)}</Text>
              {data.items.length === 0 ? (
                // EmptyState bắt buộc có nút; ngày trống không có nút hành động (AC6) nên dựng cùng bố cục tại đây.
                <View style={styles.empty}>
                  <Text style={styles.emptyText}>{EMPTY_DAY_MESSAGE}</Text>
                </View>
              ) : (
                <FlatList
                  data={data.items}
                  keyExtractor={(item) => item.id}
                  renderItem={({ item }) => (
                    <TransactionItem
                      transaction={item}
                      onPress={() =>
                        router.push({ pathname: '/edit/[id]', params: { id: item.id, from: 'history' } })
                      }
                    />
                  )}
                  ItemSeparatorComponent={Separator}
                  contentContainerStyle={styles.listContent}
                  style={styles.list}
                />
              )}
            </>
          ) : null}

          <CalendarSheet
            visible={calendarOpen}
            selectedDate={selectedDate}
            minDate={minDate}
            maxDate={maxDate}
            onSelectDate={(date) => setSelected(clampHistoryDate(date, minDate, maxDate))}
            onClose={() => setCalendarOpen(false)}
          />
        </>
      )}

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
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  summary: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: spacing.page,
    paddingBottom: spacing.sm,
  },
  list: { flex: 1 },
  listContent: { paddingHorizontal: spacing.page, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  separator: { height: spacing.sm },
  empty: { alignItems: 'center', paddingVertical: spacing.xxl, paddingHorizontal: spacing.page },
  emptyText: { ...typography.body, color: colors.textSecondary, textAlign: 'center' },
});
