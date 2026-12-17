import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DEFAULT_INCOME_CATEGORY, resolveCategoryMeta } from '@/logic/categories';
import { resolveCategoryColor, type ThemeColors } from '@/theme/colors';
import { resolveCategoryTint } from '@/theme/surfaces';
import { useThemeColors, useThemeSurfaces, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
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
  /** US13b: "<Từ ví> → <Đến ví>" cho dòng chuyển tiền (BR-02); vắng mặt thì hiện "Chuyển tiền". */
  transferTitle?: string;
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
  transferTitle,
}: TransactionItemProps) {
  const colors = useThemeColors();
  const surfaces = useThemeSurfaces();
  const styles = useThemedStyles(createStyles);
  const isExpense = transaction.type === 'EXPENSE';
  // US13b: chuyển tiền không phải thu/chi (không dấu +/−); đối chiếu mang dấu theo chênh lệch.
  const isTransfer = transaction.type === 'TRANSFER_OUT' || transaction.type === 'TRANSFER_IN';
  const isAdjustment = transaction.type === 'ADJUSTMENT';
  const signed = isAdjustment ? (transaction.signedDelta ?? transaction.amount) : 0;
  // US22b: khoản chia nhiều danh mục không có danh mục đơn, hiện nhãn "Nhiều danh mục (n)".
  const isSplit = isExpense && transaction.hasSplits === true && transaction.categoryId === null;
  // US23 AC4: khoản chi luôn hiện đúng tên/icon/màu danh mục (kể cả tự tạo đã ẩn); mã lạ thì về "Khác", không bao giờ "Khoản thu".
  // US23 AC7: khoản thu chỉ hiện icon/tên khi gắn đúng một danh mục thu; khoản thu cũ lệch sang danh mục chi vẫn là "Khoản thu".
  const incomeCategoryId =
    transaction.type === 'INCOME' && !isSplit && transaction.categoryId !== null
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
  const kindLabel = isTransfer ? (transferTitle ?? 'Chuyển tiền') : isAdjustment ? 'Đối chiếu số dư' : undefined;
  const title = isTransfer
    ? kindLabel!
    : (transaction.note ?? (isSplit ? splitLabel : category?.name) ?? kindLabel ?? 'Khoản thu');
  const amountText = isTransfer
    ? formatMoney(transaction.amount)
    : formatMoney(transaction.amount, isExpense || signed < 0 ? 'minus' : 'plus');
  // Dòng phụ: chuyển tiền giữ ghi chú; đối chiếu có ghi chú riêng vẫn nói rõ là đối chiếu.
  const detail = isTransfer ? transaction.note : isAdjustment && title !== kindLabel ? kindLabel : undefined;
  const amountStyle = isTransfer
    ? styles.neutral
    : isExpense || signed < 0
      ? styles.expense
      : styles.income;
  const hasTags = tags !== undefined && tags.length > 0;
  const tagsLabel = hasTags ? `, nhãn ${tags.map((tag) => tag.name).join(', ')}` : '';

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${title}, ${formatTime(transaction.createdAt)}, ${amountText}${tagsLabel}`}
      style={({ pressed }) => [
        styles.row,
        { borderColor: surfaces.cardBorder },
        onPress && pressed && styles.rowPressed,
      ]}
    >
      {category ? (
        <View style={[styles.iconBadge, { backgroundColor: resolveCategoryTint(meta?.colorKey, surfaces) }]}>
          <Icon name={category.iconKey as IconName} color={category.color} />
        </View>
      ) : null}
      <View style={styles.texts}>
        {/* Tên hai ví của một lần chuyển được xuống dòng để không mất ví đích. */}
        <Text style={styles.title} numberOfLines={isTransfer ? 2 : 1}>
          {title}
        </Text>
        <Text style={styles.time}>
          {transaction.note && category ? `${category.name} · ` : ''}
          {transaction.note && isSplit ? `${splitLabel} · ` : ''}
          {detail ? `${detail} · ` : ''}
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
      <Text style={[styles.amount, amountStyle]}>{amountText}</Text>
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
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    ...elevation.sm,
  },
  rowPressed: {
    opacity: 0.94,
    transform: [{ scale: 0.985 }],
  },
  iconBadge: {
    width: spacing.touch - 8,
    height: spacing.touch - 8,
    borderRadius: radius.badge,
    backgroundColor: colors.bgPage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flex: 1 },
  title: { ...typography.bodyStrong, color: colors.textPrimary },
  time: { ...typography.caption, color: colors.textSecondary },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  amount: { ...typography.sectionTitle, flexShrink: 0 },
  expense: { color: colors.dangerText },
  income: { color: colors.successText },
  neutral: { color: colors.textPrimary },
});
