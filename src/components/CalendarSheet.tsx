import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { canStepNextMonth, canStepPrevMonth, monthCalendarGrid } from '@/logic/historyDay';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatMonthYear, monthOf } from '@/utils/date';
import { Icon } from './Icon';

interface CalendarSheetProps {
  visible: boolean;
  selectedDate: string;
  /** Ngày sớm nhất chọn được (firstOpenDate). */
  minDate: string;
  /** Ngày muộn nhất chọn được (hôm nay). */
  maxDate: string;
  onSelectDate: (date: string) => void;
  onClose: () => void;
}

/** 'YYYY-MM' lùi/tiến `delta` tháng, có xử lý qua năm. */
function shiftMonth(month: string, delta: number): string {
  const first = new Date(`${month}-01T00:00:00.000Z`);
  first.setUTCMonth(first.getUTCMonth() + delta);
  return first.toISOString().slice(0, 7);
}

// BR-05: tuần bắt đầu Thứ Hai.
const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

/** Lịch chọn ngày dạng bottom sheet; chỉ chọn được ngày trong [minDate, maxDate] (US08 AC4). */
export function CalendarSheet({ visible, selectedDate, minDate, maxDate, onSelectDate, onClose }: CalendarSheetProps) {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const [displayMonth, setDisplayMonth] = useState(() => monthOf(selectedDate));

  // Mỗi lần mở lịch, hiện đúng tháng của ngày đang xem.
  useEffect(() => {
    if (visible) setDisplayMonth(monthOf(selectedDate));
  }, [visible, selectedDate]);

  const canPrevMonth = canStepPrevMonth(displayMonth, minDate);
  const canNextMonth = canStepNextMonth(displayMonth, maxDate);
  const weeks = monthCalendarGrid(displayMonth, minDate, maxDate);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="Đóng lịch" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.handle} />

          <View style={styles.monthRow}>
            <Pressable
              onPress={() => setDisplayMonth((month) => (canStepPrevMonth(month, minDate) ? shiftMonth(month, -1) : month))}
              disabled={!canPrevMonth}
              style={styles.monthArrow}
              accessibilityRole="button"
              accessibilityLabel="Tháng trước"
              accessibilityState={{ disabled: !canPrevMonth }}
            >
              <Icon name="chevronLeft" color={canPrevMonth ? colors.textPrimary : colors.border} />
            </Pressable>
            <Text style={styles.monthTitle} accessibilityRole="header">
              {`Tháng ${formatMonthYear(displayMonth)}`}
            </Text>
            <Pressable
              onPress={() => setDisplayMonth((month) => (canStepNextMonth(month, maxDate) ? shiftMonth(month, 1) : month))}
              disabled={!canNextMonth}
              style={styles.monthArrow}
              accessibilityRole="button"
              accessibilityLabel="Tháng sau"
              accessibilityState={{ disabled: !canNextMonth }}
            >
              <Icon name="chevronRight" color={canNextMonth ? colors.textPrimary : colors.border} />
            </Pressable>
          </View>

          <View style={styles.week}>
            {WEEKDAY_LABELS.map((label) => (
              <View key={label} style={styles.weekdayCell}>
                <Text style={styles.weekdayText}>{label}</Text>
              </View>
            ))}
          </View>

          {weeks.map((week, weekIndex) => (
            <View key={`${displayMonth}-${weekIndex}`} style={styles.week}>
              {week.map((cell, cellIndex) => {
                if (cell.date === null) return <View key={cellIndex} style={styles.dayCell} />;
                const date = cell.date;
                const selected = date === selectedDate;
                return (
                  <Pressable
                    key={date}
                    disabled={cell.disabled}
                    onPress={() => {
                      onSelectDate(date);
                      onClose();
                    }}
                    style={styles.dayCell}
                    accessibilityRole="button"
                    accessibilityLabel={`Ngày ${cell.day}`}
                    accessibilityState={{ disabled: cell.disabled, selected }}
                  >
                    <View style={[styles.dayCircle, selected && styles.dayCircleSelected]}>
                      <Text
                        style={[
                          styles.dayText,
                          selected && styles.dayTextSelected,
                          cell.disabled && styles.dayTextDisabled,
                        ]}
                      >
                        {cell.day}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.scrim },
  sheet: {
    backgroundColor: colors.bgCard,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    marginTop: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  monthRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm },
  monthArrow: {
    width: spacing.touch,
    height: spacing.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: { flex: 1, ...typography.sectionTitle, color: colors.textPrimary, textAlign: 'center' },
  week: { flexDirection: 'row' },
  weekdayCell: { flex: 1, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  weekdayText: { ...typography.caption, color: colors.textSecondary },
  dayCell: { flex: 1, minHeight: spacing.touch, alignItems: 'center', justifyContent: 'center' },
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
  dayTextDisabled: { color: colors.textSecondary, opacity: 0.4 },
});
