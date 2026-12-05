import { Pressable, StyleSheet, Text, View } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { RecurringFrequency } from '@/types';

export const FREQUENCY_OPTIONS: readonly { value: RecurringFrequency; label: string }[] = [
  { value: 'DAILY', label: 'Hằng ngày' },
  { value: 'WEEKLY', label: 'Hằng tuần' },
  { value: 'BIWEEKLY', label: 'Hai tuần' },
  { value: 'MONTHLY', label: 'Hằng tháng' },
  { value: 'YEARLY', label: 'Hằng năm' },
];

/** BR-50: ngày 29 – 31 có thể không tồn tại ở tháng ngắn. */
export const SHORT_MONTH_NOTE = 'Tháng ngắn hơn sẽ tự dùng ngày cuối tháng';

const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);

interface FrequencyPickerProps {
  value: RecurringFrequency;
  onChange: (value: RecurringFrequency) => void;
  /** Ngày trong tháng 1 – 31; chỉ dùng khi `value === 'MONTHLY'`. */
  dayOfMonth: number;
  onDayChange: (day: number) => void;
  disabled?: boolean;
}

/** Chọn chu kỳ lặp; chu kỳ tháng có thêm lưới chọn ngày 1 – 31 (vùng bấm 48 x 48). */
export function FrequencyPicker({ value, onChange, dayOfMonth, onDayChange, disabled = false }: FrequencyPickerProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.container}>
      <View style={styles.chips} accessibilityRole="radiogroup">
        {FREQUENCY_OPTIONS.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              onPress={() => {
                if (!disabled && !selected) onChange(option.value);
              }}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ selected, checked: selected, disabled }}
              style={[styles.chip, selected ? styles.chipSelected : styles.chipIdle]}
            >
              <Text style={selected ? styles.chipTextSelected : styles.chipText} numberOfLines={1}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {value === 'MONTHLY' ? (
        <View style={styles.dayBlock}>
          <Text style={styles.dayLabel}>Ngày trong tháng</Text>
          <View style={styles.dayGrid}>
            {DAYS.map((day) => {
              const selected = day === dayOfMonth;
              return (
                <Pressable
                  key={day}
                  onPress={() => {
                    if (!disabled) onDayChange(day);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Ngày ${day}`}
                  accessibilityState={{ selected, disabled }}
                  style={styles.dayCell}
                >
                  <View style={[styles.dayCircle, selected && styles.dayCircleSelected]}>
                    <Text style={[styles.dayText, selected && styles.dayTextSelected]}>{day}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          {dayOfMonth >= 29 ? <Text style={styles.note}>{SHORT_MONTH_NOTE}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: spacing.touch,
    minWidth: spacing.touch,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipIdle: { backgroundColor: colors.bgCard, borderColor: colors.border },
  chipSelected: { backgroundColor: colors.primaryLight, borderColor: colors.primary, borderWidth: 2 },
  chipText: { ...typography.body, color: colors.textPrimary },
  chipTextSelected: { ...typography.sectionTitle, color: colors.primary },
  dayBlock: { gap: spacing.sm },
  dayLabel: { ...typography.body, color: colors.textSecondary },
  dayGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  dayCell: { width: spacing.touch, height: spacing.touch, alignItems: 'center', justifyContent: 'center' },
  dayCircle: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleSelected: { backgroundColor: colors.primary },
  dayText: { ...typography.body, color: colors.textPrimary },
  dayTextSelected: { ...typography.bodyStrong, color: colors.onPrimary },
  note: { ...typography.caption, color: colors.textSecondary },
});
