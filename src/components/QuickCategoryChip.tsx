import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CATEGORIES } from '@/logic/categories';
import { categoryColors, colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { CategoryId } from '@/types';
import { Icon, type IconName } from './Icon';

interface QuickCategoryChipProps {
  value: CategoryId;
  onChange: (categoryId: CategoryId) => void;
}

/** Lưới 3 x 2 chip danh mục chi (design-system 4.3). */
export function QuickCategoryChip({ value, onChange }: QuickCategoryChipProps) {
  const rows = [CATEGORIES.slice(0, 3), CATEGORIES.slice(3, 6)];

  return (
    <View style={styles.grid} accessibilityRole="radiogroup">
      {rows.map((row, rowIndex) => (
        <View key={rowIndex} style={styles.row}>
          {row.map((category) => {
            const selected = category.id === value;
            return (
              <Pressable
                key={category.id}
                onPress={() => onChange(category.id)}
                accessibilityRole="radio"
                accessibilityLabel={category.name}
                accessibilityState={{ selected, checked: selected }}
                style={[styles.chip, selected ? styles.chipSelected : styles.chipIdle]}
              >
                <Icon name={category.iconKey as IconName} color={categoryColors[category.id]} />
                <Text
                  numberOfLines={2}
                  style={[styles.name, selected && styles.nameSelected]}
                >
                  {category.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  chip: {
    flex: 1,
    minHeight: 72,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  chipIdle: { backgroundColor: colors.bgCard, borderColor: colors.border },
  chipSelected: { backgroundColor: colors.primaryLight, borderColor: colors.primary, borderWidth: 2 },
  name: { ...typography.caption, color: colors.textPrimary, textAlign: 'center' },
  nameSelected: { color: colors.primary, fontWeight: '600' },
});
