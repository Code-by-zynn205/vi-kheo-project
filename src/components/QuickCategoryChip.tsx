import { Pressable, StyleSheet, Text, View } from 'react-native';
import { buildCategoryTree, CATEGORIES } from '@/logic/categories';
import { resolveCategoryColor, type ThemeColors } from '@/theme/colors';
import { resolveCategoryTint } from '@/theme/surfaces';
import { useThemeColors, useThemeSurfaces, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { Category, CategoryId, CategoryKind } from '@/types';
import { Icon, type IconName } from './Icon';

const COLUMNS = 3;
const MANAGE_LABEL = 'Tuỳ chỉnh';

interface QuickCategoryChipProps {
  /** Danh mục đang chọn; `null` = chưa chọn (khoản thu không bắt buộc có danh mục - US23 AC7). */
  value: CategoryId | null;
  onChange: (categoryId: CategoryId) => void;
  /**
   * US23: danh mục động (cha cấp 1 và con đang hiện của `kind`). Không truyền thì hiện 6 danh mục chi hệ thống
   * như cũ.
   */
  categories?: readonly Category[];
  /** Loại danh mục cần hiện khi truyền `categories`; mặc định chi. */
  kind?: CategoryKind;
  /** Có hàm này thì cuối lưới có nút "Tuỳ chỉnh" (>= 48 x 48) mở màn quản lý danh mục. */
  onManagePress?: () => void;
  /** Có hàm này thì bấm lại danh mục đang chọn sẽ bỏ chọn (khoản thu: danh mục là tuỳ chọn). */
  onDeselect?: () => void;
}

interface ChipItem {
  id: CategoryId;
  name: string;
  iconKey: string;
  colorKey: string;
}

function toItems(categories: readonly Category[] | undefined, kind: CategoryKind): ChipItem[] {
  if (categories === undefined) {
    return CATEGORIES.map((c) => ({ id: c.id, name: c.name, iconKey: c.iconKey, colorKey: c.id }));
  }
  // Danh mục cha rồi tới các con của nó; danh mục ẩn không hiện ở màn nhập.
  return buildCategoryTree(categories, kind).flatMap(({ parent, children }) =>
    [parent, ...children].map((c) => ({ id: c.id, name: c.name, iconKey: c.iconKey, colorKey: c.colorKey })),
  );
}

/** Lưới chip danh mục (design-system 4.3): 3 cột, danh mục tự tạo (US23) và nút "Tuỳ chỉnh" ở cuối. */
export function QuickCategoryChip({
  value,
  onChange,
  categories,
  kind = 'EXPENSE',
  onManagePress,
  onDeselect,
}: QuickCategoryChipProps) {
  const colors = useThemeColors();
  const surfaces = useThemeSurfaces();
  const styles = useThemedStyles(createStyles);
  const items = toItems(categories, kind);
  const cells: (ChipItem | 'manage')[] = onManagePress ? [...items, 'manage'] : items;
  const rows: (ChipItem | 'manage' | null)[][] = [];
  for (let i = 0; i < cells.length; i += COLUMNS) {
    const row: (ChipItem | 'manage' | null)[] = cells.slice(i, i + COLUMNS);
    while (row.length < COLUMNS) row.push(null);
    rows.push(row);
  }

  return (
    <View style={styles.grid} accessibilityRole="radiogroup">
      {rows.map((row, rowIndex) => (
        <View key={rowIndex} style={styles.row}>
          {row.map((cell, cellIndex) => {
            if (cell === null) return <View key={`empty-${cellIndex}`} style={styles.spacer} />;
            if (cell === 'manage') {
              return (
                <Pressable
                  key="manage"
                  onPress={onManagePress}
                  accessibilityRole="button"
                  accessibilityLabel={MANAGE_LABEL}
                  style={({ pressed }) => [
                    styles.chip,
                    styles.chipIdle,
                    styles.manageChip,
                    pressed && styles.chipPressed,
                  ]}
                >
                  <Text style={styles.manageText}>{MANAGE_LABEL}</Text>
                </Pressable>
              );
            }
            const selected = cell.id === value;
            return (
              <Pressable
                key={cell.id}
                onPress={() => (selected && onDeselect ? onDeselect() : onChange(cell.id))}
                accessibilityRole="radio"
                accessibilityLabel={cell.name}
                accessibilityState={{ selected, checked: selected }}
                style={({ pressed }) => [
                  styles.chip,
                  selected ? styles.chipSelected : [styles.chipIdle, { borderColor: surfaces.cardBorder }],
                  pressed && styles.chipPressed,
                ]}
              >
                <View style={[styles.iconWrap, { backgroundColor: resolveCategoryTint(cell.colorKey, surfaces) }]}>
                  <Icon name={cell.iconKey as IconName} size={20} color={resolveCategoryColor(cell.colorKey, colors)} />
                </View>
                <Text numberOfLines={2} style={[styles.name, selected && styles.nameSelected]}>
                  {cell.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  grid: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  spacer: { flex: 1 },
  chip: {
    flex: 1,
    minHeight: 74,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radius.button,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  chipIdle: {
    backgroundColor: colors.bgCard,
    borderColor: colors.border,
    ...elevation.sm,
  },
  chipSelected: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
    borderWidth: 2,
    ...elevation.glow(colors.primary),
  },
  chipPressed: { transform: [{ scale: 0.96 }] },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: radius.badge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  manageChip: { borderStyle: 'dashed' },
  manageText: { ...typography.captionStrong, color: colors.primary, textAlign: 'center' },
  name: { ...typography.caption, color: colors.textPrimary, textAlign: 'center' },
  nameSelected: { ...typography.captionStrong, color: colors.primary },
});
