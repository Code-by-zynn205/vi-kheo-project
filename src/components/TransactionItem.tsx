import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DEFAULT_INCOME_CATEGORY, resolveCategoryMeta } from '@/logic/categories';
import { resolveCategoryColor, type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Category, Tag, Transaction } from '@/types';
import { formatMoney } from '@/utils/formatMoney';
import { Icon, type IconName } from './Icon';
import { TagChip } from './TagChip';

interface TransactionItemProps {
  transaction: Transaction;
  /** Bấm để sửa (US06) – chưa truyền ở US01 nên hàng không bấm được. */
  onPress?: () => void;
  /** US24: nhãn của khoản, hiện thành hàng `TagChip` nhỏ dưới dòng thời gian. */
  tags?: readonly Tag[];
  /** US24: kết quả tìm/lọc nhiều ngày thì hiện thêm `DD/MM` cạnh giờ. */
  showDate?: boolean;
  /** US22b: số phần của khoản chia nhiều danh mục, hiện ở nhãn "Nhiều danh mục (n)". */
  splitCount?: number;
  /** US23: danh mục tự tạo để hiện tên/icon/màu của chúng (không truyền = chỉ 6 danh mục hệ thống). */
  categories?: readonly Category[];
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 'YYYY-MM-DD' -> 'DD/MM'. */
function formatDayMonth(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

export function TransactionItem({
  transaction,
  onPress,
  tags,
  showDate = false,
  splitCount,
  categories,
}: TransactionItemProps) {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const isExpense = transaction.type === 'EXPENSE';
  // US22b: khoản chia nhiều danh mục không có danh mục đơn, hiện nhãn "Nhiều danh mục (n)".
  const isSplit = isExpense && transaction.hasSplits === true && transaction.categoryId === null;
  // US23 AC4: khoản chi luôn hiện đúng tên/icon/màu danh mục (kể cả tự tạo đã ẩn); mã lạ thì về "Khác", không bao giờ "Khoản thu".
  // US23 AC7: khoản thu chỉ hiện icon/tên khi gắn đúng một danh mục thu; khoản thu cũ lệch sang danh mục chi vẫn là "Khoản thu".
  const incomeCategoryId =
    !isExpense && !isSplit && transaction.categoryId !== null
      ? categories
        ? categories.find((c) => c.id === transaction.categoryId && c.kind === 'INCOME')?.id
        : transaction.categoryId === DEFAULT_INCOME_CATEGORY
          ? transaction.categoryId
          : undefined
      : undefined;
  const meta = isExpense && !isSplit
    ? resolveCategoryMeta(transaction.categoryId, categories)
    : incomeCategoryId !== undefined
      ? resolveCategoryMeta(incomeCategoryId, categories)
      : undefined;
  const category = meta ? { name: meta.name, iconKey: meta.iconKey, color: resolveCategoryColor(meta.colorKey, colors) } : undefined;
  const splitLabel = splitCount === undefined ? 'Nhiều danh mục' : `Nhiều danh mục (${splitCount})`;
  const title = transaction.note ?? (isSplit ? splitLabel : category?.name) ?? 'Khoản thu';
  const amountText = formatMoney(transaction.amount, isExpense ? 'minus' : 'plus');
  const hasTags = tags !== undefined && tags.length > 0;
  const tagsLabel = hasTags ? `, nhãn ${tags.map((tag) => tag.name).join(', ')}` : '';

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${title}, ${formatTime(transaction.createdAt)}, ${amountText}${tagsLabel}`}
      style={styles.row}
    >
      {category ? (
        <View style={styles.iconBadge}>
          <Icon name={category.iconKey as IconName} color={category.color} />
        </View>
      ) : null}
      <View style={styles.texts}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.time}>
          {transaction.note && category ? `${category.name} · ` : ''}
          {transaction.note && isSplit ? `${splitLabel} · ` : ''}
          {showDate ? `${formatDayMonth(transaction.date)} ` : ''}
          {formatTime(transaction.createdAt)}
        </Text>
        {hasTags ? (
          <View style={styles.tags}>
            {tags.map((tag) => (
              <TagChip key={tag.id} name={tag.name} color={tag.color} size="sm" />
            ))}
          </View>
        ) : null}
      </View>
      <Text style={[styles.amount, isExpense ? styles.expense : styles.income]}>{amountText}</Text>
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.card,
    paddingVertical: spacing.md,
    borderRadius: radius.control,
    backgroundColor: colors.bgCard,
  },
  iconBadge: {
    width: spacing.touch - 8,
    height: spacing.touch - 8,
    borderRadius: radius.pill,
    backgroundColor: colors.bgPage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flex: 1 },
  title: { ...typography.body, color: colors.textPrimary },
  time: { ...typography.caption, color: colors.textSecondary },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  amount: { ...typography.sectionTitle, flexShrink: 0 },
  expense: { color: colors.dangerText },
  income: { color: colors.successText },
});
