import { Pressable, StyleSheet, Text, View } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { Icon } from './Icon';

interface DateNavigatorProps {
  /** Nhãn ngày đang xem: "Hôm nay" hoặc "Thứ Năm, 19/11". */
  label: string;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onOpenCalendar: () => void;
}

/** Thanh chọn ngày của HistoryScreen: ‹ nhãn ngày › — bấm nhãn để mở lịch (US08). */
export function DateNavigator({ label, canPrev, canNext, onPrev, onNext, onOpenCalendar }: DateNavigatorProps) {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.row}>
      <Pressable
        onPress={onPrev}
        disabled={!canPrev}
        style={styles.arrow}
        accessibilityRole="button"
        accessibilityLabel="Ngày trước"
        accessibilityState={{ disabled: !canPrev }}
      >
        <Icon name="chevronLeft" color={canPrev ? colors.textPrimary : colors.border} />
      </Pressable>

      <Pressable
        onPress={onOpenCalendar}
        style={({ pressed }) => [styles.label, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`Chọn ngày, đang xem ${label}`}
      >
        <Text style={styles.labelText} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>

      <Pressable
        onPress={onNext}
        disabled={!canNext}
        style={styles.arrow}
        accessibilityRole="button"
        accessibilityLabel="Ngày sau"
        accessibilityState={{ disabled: !canNext }}
      >
        <Icon name="chevronRight" color={canNext ? colors.textPrimary : colors.border} />
      </Pressable>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.page,
    backgroundColor: colors.bgPage,
  },
  arrow: {
    width: spacing.touch,
    height: spacing.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    flex: 1,
    minHeight: spacing.touch,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  labelText: { ...typography.sectionTitle, color: colors.textPrimary, textAlign: 'center' },
  pressed: { opacity: 0.7 },
});
