import { Pressable, StyleSheet, Text, View } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Cho nhãn dài xuống tối đa 2 dòng thay vì cắt "…" (US26: chế độ ngân sách). */
  wrap?: boolean;
}

/** Công tắc phân đoạn dùng chung (design-system 4.3): Chi | Thu ở AddExpenseScreen, các tab của ReportScreen. */
export function SegmentedControl<T extends string>({ options, value, onChange, disabled = false, wrap = false }: SegmentedControlProps<T>) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.container}>
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => {
              if (disabled || isSelected) return;
              onChange(option.value);
            }}
            accessibilityRole="button"
            accessibilityLabel={option.label}
            accessibilityState={{ selected: isSelected, disabled }}
            style={[styles.item, isSelected ? styles.itemSelected : styles.itemIdle]}
          >
            <Text
              style={[isSelected ? styles.labelSelected : styles.labelIdle, wrap && styles.labelWrap]}
              numberOfLines={wrap ? 2 : 1}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
    overflow: 'hidden',
  },
  item: {
    flex: 1,
    minHeight: spacing.touch,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  itemSelected: { backgroundColor: colors.primary },
  itemIdle: { backgroundColor: 'transparent' },
  labelSelected: { ...typography.sectionTitle, color: colors.onPrimary },
  labelIdle: { ...typography.body, color: colors.textSecondary },
  labelWrap: { textAlign: 'center' },
});
