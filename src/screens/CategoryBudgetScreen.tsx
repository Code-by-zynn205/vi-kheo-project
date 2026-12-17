import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  CategoryBudgetRow,
} from '@/components/CategoryBudgetRow';
import { CategoryBudgetSheet, type CategoryBudgetSheetValues } from '@/components/CategoryBudgetSheet';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { TopBar } from '@/components/TopBar';
import { useToday } from '@/hooks/useToday';
import {
  checkCategoryBudgetsExceedMonthly,
  computeCategoryBudgetRows,
  type CategoryBudgetRows,
} from '@/logic/categoryBudget';
import type { SplitsByTransactionId } from '@/logic/reportByCategory';
import { getBudget } from '@/storage/budgets';
import { listCategories } from '@/storage/categories';
import { deleteCategoryBudget, listCategoryBudgets, upsertCategoryBudget } from '@/storage/categoryBudgets';
import { listSplitsByTransactions } from '@/storage/splits';
import { listTransactions } from '@/storage/transactions';
import { resolveCategoryColor, type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Category, CategoryBudget, Transaction } from '@/types';
import { daysInMonth, formatMonthYear, monthOf, previousMonth } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const LOAD_ERROR_TEXT = 'Không tải được dữ liệu. Thử lại.';
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

// Chỉ đọc các phần chia khi có ít nhất một khoản chia; best-effort (lỗi đọc thì bỏ qua phần chia).
async function readSplits(transactions: readonly Transaction[]): Promise<SplitsByTransactionId | undefined> {
  const ids = transactions
    .filter((t) => t.hasSplits === true && t.type === 'EXPENSE' && t.deletedAt === null)
    .map((t) => t.id);
  if (ids.length === 0) return undefined;
  try {
    return await listSplitsByTransactions(ids);
  } catch {
    return undefined;
  }
}

interface Loaded {
  month: string;
  rows: CategoryBudgetRows;
  currentBudgets: CategoryBudget[];
  monthlyBudget: number | null;
}

type LoadState = { status: 'loading' } | { status: 'error' } | { status: 'ok'; data: Loaded };

interface SheetTarget {
  category: Category;
  budget: CategoryBudget | null;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** CategoryBudgetScreen (US14, M14): hạn mức chi theo từng danh mục cấp 1 trong tháng. */
export function CategoryBudgetScreen() {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const today = useToday();
  const params = useLocalSearchParams<{ month?: string }>();
  const rawMonth = firstParam(params.month);
  const month = rawMonth !== undefined && MONTH_PATTERN.test(rawMonth) ? rawMonth : monthOf(today);

  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const requestId = useRef(0);

  const load = useCallback(() => {
    const id = ++requestId.current;
    void (async () => {
      try {
        const prev = previousMonth(month);
        const [categories, currentBudgets, prevBudgets, transactions] = await Promise.all([
          listCategories({ includeHidden: true }),
          listCategoryBudgets(month),
          listCategoryBudgets(prev),
          listTransactions(`${prev}-01`, `${month}-${String(daysInMonth(month)).padStart(2, '0')}`),
        ]);
        const splits = await readSplits(transactions ?? []);
        // Ngân sách tháng là best-effort: không có hoặc lỗi đọc thì không cảnh báo tổng (BR-26).
        const monthly = await getBudget(month).catch(() => null);
        if (id !== requestId.current) return;
        const rows = computeCategoryBudgetRows({
          month,
          categories: categories ?? [],
          currentBudgets: currentBudgets ?? [],
          prevBudgets: prevBudgets ?? [],
          currentMonthTransactions: transactions ?? [],
          currentMonthSplits: splits,
          prevMonthTransactions: transactions ?? [],
          prevMonthSplits: splits,
        });
        setState({
          status: 'ok',
          data: { month, rows, currentBudgets: currentBudgets ?? [], monthlyBudget: monthly?.amount ?? null },
        });
      } catch {
        if (id === requestId.current) setState({ status: 'error' });
      }
    })();
  }, [month]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        requestId.current += 1;
      };
    }, [load]),
  );

  const onSave = async (target: SheetTarget, values: CategoryBudgetSheetValues) => {
    await upsertCategoryBudget({ month, categoryId: target.category.id, ...values });
    setSheet(null);
    load();
  };

  const onDelete = async (target: SheetTarget) => {
    await deleteCategoryBudget(month, target.category.id);
    setSheet(null);
    load();
  };

  const openDetail = (categoryId: string) =>
    router.push({
      pathname: '/report-category',
      params: { categoryId, from: `${month}-01`, to: `${month}-${String(daysInMonth(month)).padStart(2, '0')}` },
    });

  const data = state.status === 'ok' ? state.data : null;
  const exceed = data === null ? null : checkCategoryBudgetsExceedMonthly(data.currentBudgets, data.monthlyBudget);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <TopBar
        variant="back-title"
        title={`Hạn mức danh mục · Tháng ${formatMonthYear(month)}`}
        onBack={() => router.back()}
      />

      {state.status === 'error' ? (
        <EmptyState message={LOAD_ERROR_TEXT} actionLabel="Thử lại" onAction={load} />
      ) : data !== null ? (
        <ScrollView style={styles.body} contentContainerStyle={styles.content}>
          {exceed !== null && exceed.exceeds && data.monthlyBudget !== null ? (
            <View style={styles.warning} accessibilityRole="alert">
              <Text style={styles.warningText}>
                {`Tổng hạn mức danh mục (${formatMoney(exceed.totalCategoryBudgets)}) đang lớn hơn ngân sách tháng (${formatMoney(data.monthlyBudget)})`}
              </Text>
            </View>
          ) : null}

          {data.rows.budgetedRows.length === 0 ? (
            <Text style={styles.hint}>Chưa có hạn mức nào. Chạm một danh mục bên dưới để đặt.</Text>
          ) : (
            data.rows.budgetedRows.map((row) => (
              <CategoryBudgetRow
                key={row.category.id}
                row={row}
                onPress={() => setSheet({ category: row.category, budget: row.budget })}
                onViewDetail={() => openDetail(row.category.id)}
              />
            ))
          )}

          {data.rows.unbudgetedCategories.length > 0 ? (
            <View style={styles.group}>
              <Text style={styles.groupTitle} accessibilityRole="header">
                Chưa đặt hạn mức
              </Text>
              <View style={styles.card}>
                {data.rows.unbudgetedCategories.map((category) => (
                  <Pressable
                    key={category.id}
                    onPress={() => setSheet({ category, budget: null })}
                    style={({ pressed }) => [styles.unbudgetedRow, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel={`Đặt hạn mức ${category.name}`}
                  >
                    <View style={[styles.dot, { backgroundColor: resolveCategoryColor(category.colorKey, colors) }]} />
                    <Text style={styles.unbudgetedName} numberOfLines={1}>
                      {category.name}
                    </Text>
                    <Icon name="chevronRight" size={16} color={colors.textSecondary} />
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
        </ScrollView>
      ) : null}

      <CategoryBudgetSheet
        visible={sheet !== null}
        category={sheet?.category ?? null}
        budget={sheet?.budget ?? null}
        onSave={(values) => (sheet ? onSave(sheet, values) : Promise.resolve())}
        onDelete={() => (sheet ? onDelete(sheet) : Promise.resolve())}
        onClose={() => setSheet(null)}
      />
    </SafeAreaView>
  );
}

const DOT_SIZE = 12;

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  body: { flex: 1 },
  content: { paddingHorizontal: spacing.page, paddingBottom: spacing.xl, gap: spacing.lg },
  warning: {
    padding: spacing.card,
    borderRadius: radius.card,
    backgroundColor: colors.warningLight,
    borderWidth: 1,
    borderColor: colors.warningText,
  },
  warningText: { ...typography.body, color: colors.warningText },
  hint: { ...typography.body, color: colors.textSecondary },
  group: { gap: spacing.sm },
  groupTitle: { ...typography.sectionTitle, color: colors.textSecondary },
  card: {
    paddingHorizontal: spacing.card,
    paddingVertical: spacing.xs,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    ...elevation.sm,
  },
  unbudgetedRow: {
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  pressed: { opacity: 0.7 },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: radius.pill },
  unbudgetedName: { ...typography.body, color: colors.textPrimary, flex: 1, minWidth: 0 },
});
