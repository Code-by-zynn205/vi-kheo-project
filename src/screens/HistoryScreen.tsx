import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CalendarSheet } from '@/components/CalendarSheet';
import { DateNavigator } from '@/components/DateNavigator';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { Snackbar } from '@/components/Snackbar';
import { TagChip } from '@/components/TagChip';
import { TopBar } from '@/components/TopBar';
import { TransactionItem } from '@/components/TransactionItem';
import { useCategoryList } from '@/hooks/useCategoryList';
import { useHistoryDay } from '@/hooks/useHistoryDay';
import { useToday } from '@/hooks/useToday';
import { collapseTransferPairs, useTransferTitles } from '@/hooks/useWallets';
import { CATEGORIES } from '@/logic/categories';
import {
  canStepNext,
  canStepPrev,
  clampHistoryDate,
  formatDaySummary,
  initialHistoryDate,
  stepHistoryDate,
  summarizeDay,
} from '@/logic/historyDay';
import {
  filterTransactions,
  hasActiveFilter,
  type HistoryDatePreset,
  type TransactionSearchFilter,
} from '@/logic/tagSearch';
import { syncReminders } from '@/reminder/scheduler';
import { ensureAppMeta } from '@/storage/appMeta';
import { listAllActiveTransactions, listTags, listTagsByTransactions } from '@/storage/tags';
import { listEntryDates, restoreTransaction } from '@/storage/transactions';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { CategoryId, Tag, Transaction, TransactionType } from '@/types';
import { formatDayHeader } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const UNDO_ERROR_MESSAGE = 'Không hoàn tác được. Thử lại.';
const LOAD_ERROR_MESSAGE = 'Không tải được dữ liệu. Thử lại.';
const EMPTY_DAY_MESSAGE = 'Ngày này không có khoản nào';
const NO_RESULT_MESSAGE = 'Không tìm thấy khoản nào phù hợp';
const CLEAR_FILTER_LABEL = 'Xoá bộ lọc';
const SEARCH_PLACEHOLDER = 'Tìm theo ghi chú, nhãn...';

type TypeFilter = TransactionType | 'ALL';
type CategoryFilter = CategoryId | 'ALL';

const TYPE_OPTIONS: readonly { value: TypeFilter; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'EXPENSE', label: 'Chi' },
  { value: 'INCOME', label: 'Thu' },
];

const DATE_OPTIONS: readonly { value: HistoryDatePreset; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'LAST_7_DAYS', label: '7 ngày' },
  { value: 'LAST_30_DAYS', label: '30 ngày' },
  { value: 'THIS_MONTH', label: 'Tháng này' },
];

const NO_TAGS_BY_TX: Record<string, Tag[]> = {};

interface SnackbarState {
  key: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

type MetaState = { status: 'loading' } | { status: 'ready'; minDate: string } | { status: 'error' };

type SearchData =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ok'; items: Transaction[]; tagsByTx: Record<string, Tag[]> };

/**
 * Dữ liệu cho chế độ tìm/lọc (US24): mọi khoản chưa xoá cùng nhãn của chúng. Chỉ đọc khi `active`; đọc lại mỗi lần
 * màn lấy lại focus (vd. quay về từ /edit/[id]) và khi gọi `reload()` (sau "Hoàn tác") để kết quả luôn mới (AC5).
 */
function useSearchData(active: boolean): { state: SearchData; reload: () => void } {
  const [state, setState] = useState<SearchData>({ status: 'loading' });
  const requestId = useRef(0);

  const load = useCallback(() => {
    const id = ++requestId.current;
    if (!active) {
      setState({ status: 'loading' });
      return;
    }
    (async () => {
      try {
        const items = await listAllActiveTransactions();
        const tagsByTx = await listTagsByTransactions(items.map((t) => t.id));
        if (id === requestId.current) setState({ status: 'ok', items, tagsByTx });
      } catch {
        if (id === requestId.current) setState({ status: 'error' });
      }
    })();
  }, [active]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        requestId.current += 1;
      };
    }, [load]),
  );

  return { state, reload: load };
}

/**
 * Danh sách nhãn cho vùng chọn bộ lọc. Chỉ đọc khi vùng lọc được mở (chế độ từng ngày không tốn thêm lượt đọc nào),
 * và đọc lại mỗi lần lấy lại focus sau đó. Lỗi đọc thì coi như chưa có nhãn.
 */
function useTagList(enabled: boolean): Tag[] {
  const [tags, setTags] = useState<Tag[]>([]);
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return undefined;
      let cancelled = false;
      listTags().then(
        (rows) => {
          if (!cancelled) setTags(rows);
        },
        () => {},
      );
      return () => {
        cancelled = true;
      };
    }, [enabled]),
  );
  return tags;
}

/**
 * HistoryScreen (US08 + US24): xem giao dịch theo từng ngày, mặc định ở hôm qua; lùi/tiến từng ngày hoặc chọn từ lịch,
 * chỉ trong [firstOpenDate, hôm nay]. Gõ từ khoá hoặc bật bộ lọc thì chuyển sang danh sách kết quả nhiều ngày; xoá bộ lọc
 * thì quay lại đúng ngày đang xem. Bấm một khoản để sửa/xoá (EditTransactionSheet, `from='history'`).
 */
export function HistoryScreen() {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { edited, deletedId, deletedAmount } = useLocalSearchParams<{
    edited?: string;
    deletedId?: string;
    deletedAmount?: string;
  }>();
  const today = useToday();

  const [meta, setMeta] = useState<MetaState>({ status: 'loading' });
  const [metaKey, setMetaKey] = useState(0);
  // Ngày đang xem; null cho tới khi đọc xong `firstOpenDate`. Không bị đụng tới khi tìm/lọc nên xoá bộ lọc là về đúng ngày này.
  const [selected, setSelected] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);

  // US24: tìm kiếm & bộ lọc. Không có bộ lọc nào thì giữ nguyên chế độ duyệt từng ngày (US08).
  const [keyword, setKeyword] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [datePreset, setDatePreset] = useState<HistoryDatePreset>('ALL');
  const [filterOpen, setFilterOpen] = useState(false);
  const filter: TransactionSearchFilter = useMemo(
    () => ({ keyword, type: typeFilter, categoryId: categoryFilter, tagIds, datePreset, today }),
    [keyword, typeFilter, categoryFilter, tagIds, datePreset, today],
  );
  const searching = hasActiveFilter(filter);
  const activeFilterCount =
    (typeFilter !== 'ALL' ? 1 : 0) + (categoryFilter !== 'ALL' ? 1 : 0) + tagIds.length + (datePreset !== 'ALL' ? 1 : 0);
  // Mở vùng lọc một lần là giữ danh sách nhãn (cần tên nhãn cho thanh chip kể cả khi đã đóng vùng lọc).
  const [tagsNeeded, setTagsNeeded] = useState(false);
  const allTags = useTagList(tagsNeeded || filterOpen);
  useEffect(() => {
    if (filterOpen) setTagsNeeded(true);
  }, [filterOpen]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const appMeta = await ensureAppMeta(today);
      // US22a: khoản ghi bù có thể sớm hơn ngày cài app; kéo minDate lùi tới khoản sớm nhất (không sửa first_open_date).
      let earliestDate: string | undefined;
      try {
        earliestDate = (await listEntryDates('0000-01-01', today))[0];
      } catch {
        earliestDate = undefined;
      }
      return earliestDate && earliestDate < appMeta.firstOpenDate ? earliestDate : appMeta.firstOpenDate;
    };
    load().then(
      (effectiveMinDate) => {
        if (cancelled) return;
        setMeta({ status: 'ready', minDate: effectiveMinDate });
        // Chỉ đặt ngày mặc định một lần (AC1, AC2); qua nửa đêm giữ ngày đang xem.
        setSelected((current) => current ?? initialHistoryDate(today, effectiveMinDate));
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
  const minDate = meta.status === 'ready' && meta.minDate <= today ? meta.minDate : today;
  // Kẹp lại phòng khi `today` đổi (qua nửa đêm) hoặc dữ liệu lệch: không bao giờ vượt [minDate, maxDate].
  const selectedDate = ready ? clampHistoryDate(selected, minDate, maxDate) : null;

  const data = useHistoryDay(selectedDate);
  // US23 AC4: danh mục tự tạo (kể cả đã ẩn) để hàng giao dịch hiện đúng tên và icon.
  const categories = useCategoryList();
  const search = useSearchData(searching);

  // Nhãn của các khoản trong chế độ từng ngày (best-effort: lỗi thì chỉ không hiện nhãn).
  const [dayTags, setDayTags] = useState<Record<string, Tag[]>>(NO_TAGS_BY_TX);
  const dayItems = data.status === 'ok' ? data.items : null;
  useEffect(() => {
    if (dayItems === null || dayItems.length === 0) return;
    let cancelled = false;
    listTagsByTransactions(dayItems.map((t) => t.id)).then(
      (map) => {
        if (!cancelled) setDayTags(map);
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [dayItems]);

  const result = useMemo(
    () => (search.state.status === 'ok' ? filterTransactions(search.state.items, search.state.tagsByTx, filter) : null),
    [search.state, filter],
  );

  // US13b (BR-02): một lần chuyển tiền là một hàng "<Từ ví> → <Đến ví>", ở cả chế độ từng ngày lẫn tìm/lọc.
  const dayRows = useMemo(() => (dayItems ? collapseTransferPairs(dayItems) : []), [dayItems]);
  const resultRows = useMemo(() => (result ? collapseTransferPairs(result.items) : []), [result]);
  // Tổng của kết quả chỉ gồm chi và thu thật: chuyển tiền và đối chiếu không phải thu nhập (BR-02, BR-15).
  const resultSummary = useMemo(() => (result ? summarizeDay(result.items) : null), [result]);
  const searchItems = search.state.status === 'ok' ? search.state.items : null;
  const transferTitles = useTransferTitles(
    searching ? (result?.items ?? null) : dayItems,
    searching ? searchItems : dayItems,
  );

  const clearFilter = () => {
    setKeyword('');
    setTypeFilter('ALL');
    setCategoryFilter('ALL');
    setTagIds([]);
    setDatePreset('ALL');
    setFilterOpen(false);
  };
  const toggleTagFilter = (id: string) =>
    setTagIds((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));

  // Một thanh Snackbar duy nhất; `key` tăng dần để mỗi lần hiện mới (kể cả cùng nội dung) đếm lại đủ 8 giây.
  const [snackbar, setSnackbar] = useState<SnackbarState | null>(null);
  const snackbarCount = useRef(0);
  // Khoá đồng bộ theo id: hai cú bấm "Hoàn tác" cùng tick chỉ gọi `restoreTransaction` một lần.
  const undoingIds = useRef(new Set<string>());
  // Hoàn tác xong phải làm mới cả chế độ từng ngày lẫn kết quả tìm/lọc (AC5).
  const reloadRef = useRef(() => {});
  reloadRef.current = () => {
    data.reload();
    search.reload();
  };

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

  const hasError = meta.status === 'error' || (!searching && data.status === 'error');
  const retry = meta.status === 'error' ? retryMeta : data.reload;

  // US23: bảng lọc dùng danh mục thật (chi và thu, bỏ danh mục ẩn trừ khi đang được chọn); không đọc được thì về danh mục hệ thống.
  const filterCategories: readonly { id: CategoryId; name: string }[] = categories
    ? categories.filter((c) => !c.hidden || c.id === categoryFilter)
    : CATEGORIES;

  // Nhãn các bộ lọc đang áp dụng (chỉ để hiển thị trên thanh chip).
  const appliedLabels = [
    ...(keyword.trim().length > 0 ? [`"${keyword.trim()}"`] : []),
    ...TYPE_OPTIONS.filter((o) => o.value !== 'ALL' && o.value === typeFilter).map((o) => o.label),
    ...(categories ?? CATEGORIES).filter((c) => c.id === categoryFilter).map((c) => c.name),
    ...tagIds.flatMap((id) => allTags.filter((t) => t.id === id).map((t) => `#${t.name}`)),
    ...DATE_OPTIONS.filter((o) => o.value !== 'ALL' && o.value === datePreset).map((o) => o.label),
  ];

  const openEdit = (id: string) => router.push({ pathname: '/edit/[id]', params: { id, from: 'history' } });

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TopBar variant="back-title" title="Lịch sử" onBack={() => router.back()} />

      {meta.status === 'error' ? (
        <EmptyState message={LOAD_ERROR_MESSAGE} actionLabel="Thử lại" onAction={retryMeta} />
      ) : (
        <>
          <View style={styles.searchRow}>
            <View style={styles.searchField}>
              <TextInput
                value={keyword}
                onChangeText={setKeyword}
                placeholder={SEARCH_PLACEHOLDER}
                placeholderTextColor={colors.textSecondary}
                accessibilityLabel={SEARCH_PLACEHOLDER}
                returnKeyType="search"
                style={styles.searchInput}
              />
              {keyword.length > 0 ? (
                <Pressable
                  onPress={() => setKeyword('')}
                  accessibilityRole="button"
                  accessibilityLabel="Xoá tìm kiếm"
                  style={styles.clearKeyword}
                >
                  <Icon name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              ) : null}
            </View>
            <Pressable
              onPress={() => setFilterOpen((open) => !open)}
              accessibilityRole="button"
              accessibilityLabel="Lọc"
              accessibilityState={{ selected: filterOpen }}
              style={[styles.filterButton, (filterOpen || activeFilterCount > 0) && styles.filterButtonActive]}
            >
              <Text style={[styles.filterLabel, (filterOpen || activeFilterCount > 0) && styles.filterLabelActive]}>
                Lọc
              </Text>
              {activeFilterCount > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{String(activeFilterCount)}</Text>
                </View>
              ) : null}
            </Pressable>
          </View>

          {filterOpen ? (
            <ScrollView
              style={styles.panel}
              contentContainerStyle={styles.panelContent}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.groupTitle}>Loại</Text>
              <View style={styles.optionRow}>
                {TYPE_OPTIONS.map((option) => (
                  <OptionChip
                    key={option.value}
                    group="Loại"
                    label={option.label}
                    selected={typeFilter === option.value}
                    onPress={() => setTypeFilter(option.value)}
                  />
                ))}
              </View>

              <Text style={styles.groupTitle}>Danh mục</Text>
              <View style={styles.optionRow}>
                <OptionChip
                  group="Danh mục"
                  label="Tất cả"
                  selected={categoryFilter === 'ALL'}
                  onPress={() => setCategoryFilter('ALL')}
                />
                {filterCategories.map((category) => (
                  <OptionChip
                    key={category.id}
                    group="Danh mục"
                    label={category.name}
                    selected={categoryFilter === category.id}
                    onPress={() => setCategoryFilter(category.id)}
                  />
                ))}
              </View>

              <Text style={styles.groupTitle}>Nhãn</Text>
              {allTags.length === 0 ? (
                <Text style={styles.panelHint}>Chưa có nhãn nào</Text>
              ) : (
                <View style={styles.optionRow}>
                  {allTags.map((tag) => (
                    <TagChip
                      key={tag.id}
                      name={tag.name}
                      color={tag.color}
                      selected={tagIds.includes(tag.id)}
                      onPress={() => toggleTagFilter(tag.id)}
                    />
                  ))}
                </View>
              )}

              <Text style={styles.groupTitle}>Khoảng ngày</Text>
              <View style={styles.optionRow}>
                {DATE_OPTIONS.map((option) => (
                  <OptionChip
                    key={option.value}
                    group="Khoảng ngày"
                    label={option.label}
                    selected={datePreset === option.value}
                    onPress={() => setDatePreset(option.value)}
                  />
                ))}
              </View>
            </ScrollView>
          ) : null}

          {searching ? (
            <>
              <View style={styles.appliedBar}>
                {appliedLabels.map((label, index) => (
                  <View key={`${index}-${label}`} style={styles.appliedChip}>
                    <Text style={styles.appliedText} numberOfLines={1}>
                      {label}
                    </Text>
                  </View>
                ))}
                <Pressable
                  onPress={clearFilter}
                  accessibilityRole="button"
                  accessibilityLabel={CLEAR_FILTER_LABEL}
                  style={styles.clearButton}
                >
                  <Text style={styles.clearLabel}>{CLEAR_FILTER_LABEL}</Text>
                </Pressable>
              </View>

              {search.state.status === 'error' ? (
                <EmptyState message={LOAD_ERROR_MESSAGE} actionLabel="Thử lại" onAction={search.reload} />
              ) : result === null || resultSummary === null ? null : result.count === 0 ? (
                <EmptyState message={NO_RESULT_MESSAGE} actionLabel={CLEAR_FILTER_LABEL} onAction={clearFilter} />
              ) : (
                <>
                  <Text style={styles.summary}>
                    {`${resultRows.length} khoản · Chi ${formatMoney(resultSummary.totalExpense, 'minus')} · Thu ${formatMoney(resultSummary.totalIncome, 'plus')}`}
                  </Text>
                  <FlatList
                    data={resultRows}
                    keyExtractor={(item) => item.id}
                    renderItem={({ item }) => (
                      <TransactionItem
                        transaction={item}
                        categories={categories}
                        showDate
                        transferTitle={transferTitles[item.id]}
                        tags={search.state.status === 'ok' ? search.state.tagsByTx[item.id] : undefined}
                        onPress={() => openEdit(item.id)}
                      />
                    )}
                    ItemSeparatorComponent={Separator}
                    contentContainerStyle={styles.listContent}
                    style={styles.list}
                  />
                </>
              )}
            </>
          ) : hasError ? (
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
                      data={dayRows}
                      keyExtractor={(item) => item.id}
                      renderItem={({ item }) => (
                        <TransactionItem
                          transaction={item}
                          categories={categories}
                          tags={dayTags[item.id]}
                          transferTitle={transferTitles[item.id]}
                          onPress={() => openEdit(item.id)}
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
  const styles = useThemedStyles(createStyles);
  return <View style={styles.separator} />;
}

/** Chip chọn một giá trị trong vùng bộ lọc (vùng bấm >= 48px); nhãn truy cập kèm tên nhóm để không trùng "Tất cả". */
function OptionChip({
  group,
  label,
  selected,
  onPress,
}: {
  group: string;
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${group}: ${label}`}
      accessibilityState={{ selected }}
      style={[styles.option, selected ? styles.optionSelected : styles.optionIdle]}
    >
      <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.page,
    paddingBottom: spacing.sm,
  },
  searchField: {
    flex: 1,
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
    ...elevation.sm,
  },
  searchInput: {
    flex: 1,
    minHeight: spacing.touch,
    paddingHorizontal: spacing.md,
    ...typography.body,
    color: colors.textPrimary,
  },
  clearKeyword: { width: spacing.touch, height: spacing.touch, alignItems: 'center', justifyContent: 'center' },
  filterButton: {
    minHeight: spacing.touch,
    minWidth: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
    ...elevation.sm,
  },
  filterButtonActive: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  filterLabel: { ...typography.body, color: colors.textPrimary },
  filterLabelActive: { ...typography.bodyStrong, color: colors.primary },
  badge: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  badgeText: { ...typography.caption, color: colors.onPrimary },
  panel: {
    flexGrow: 0,
    maxHeight: 320,
    marginHorizontal: spacing.page,
    marginBottom: spacing.sm,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
    ...elevation.md,
  },
  panelContent: { padding: spacing.md, gap: spacing.sm },
  groupTitle: { ...typography.sectionTitle, color: colors.textPrimary },
  panelHint: { ...typography.caption, color: colors.textSecondary },
  optionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  option: {
    minHeight: spacing.touch,
    minWidth: spacing.touch,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  optionIdle: { backgroundColor: colors.bgCard, borderColor: colors.border },
  optionSelected: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  optionText: { ...typography.body, color: colors.textPrimary },
  optionTextSelected: { ...typography.bodyStrong, color: colors.primary },
  appliedBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.page,
    paddingBottom: spacing.sm,
  },
  appliedChip: {
    maxWidth: '100%',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryLight,
  },
  appliedText: { ...typography.caption, color: colors.primary },
  clearButton: { minHeight: spacing.touch, minWidth: spacing.touch, justifyContent: 'center', paddingHorizontal: spacing.sm },
  clearLabel: { ...typography.bodyStrong, color: colors.primary },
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
