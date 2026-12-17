import type { Ref } from 'react';
import { StyleSheet, Text, View, type HostInstance } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemeSurfaces, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatMoney } from '@/utils/formatMoney';

interface AmountInputProps {
  amount: number;
  tone: 'expense' | 'income';
  /** Dòng lỗi dưới ô số tiền; chỉ hiện khi có giá trị. */
  error?: string;
  /** Ô đang là ô nhập hiện tại (nhận phím từ NumericKeypad): gạch chân màu chính. */
  focused?: boolean;
  /** Ref tới ô số tiền để màn hình đặt focus ban đầu (AC1). */
  ref?: Ref<HostInstance>;
}

/** Ô số tiền cỡ Hero, nhập bằng NumericKeypad (không dùng bàn phím hệ thống). */
export function AmountInput({ amount, tone, error, focused = false, ref }: AmountInputProps) {
  const styles = useThemedStyles(createStyles);
  const surfaces = useThemeSurfaces();
  return (
    <View style={styles.container}>
      <View
        ref={ref}
        accessible
        focusable
        accessibilityRole="text"
        accessibilityLabel={`Số tiền ${formatMoney(amount)}`}
        accessibilityState={{ selected: focused }}
        style={[
          styles.field,
          { borderColor: surfaces.cardBorder },
          focused ? styles.fieldFocused : styles.fieldIdle,
        ]}
      >
        <Text
          style={[styles.amount, tone === 'income' ? styles.income : styles.expense]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {formatMoney(amount)}
        </Text>
      </View>
      <View style={styles.errorSlot}>
        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { alignItems: 'center', paddingVertical: spacing.xs },
  field: {
    alignSelf: 'stretch',
    backgroundColor: colors.bgCard,
    borderRadius: radius.card,
    borderWidth: 1,
    borderBottomWidth: 2,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    ...elevation.sm,
  },
  fieldFocused: { borderBottomColor: colors.primary },
  fieldIdle: { borderBottomColor: colors.border },
  amount: { ...typography.hero, textAlign: 'center' },
  expense: { color: colors.textPrimary },
  income: { color: colors.successText },
  // Giữ chỗ cho dòng lỗi để bố cục không nhảy khi lỗi hiện/ẩn.
  errorSlot: { minHeight: 20, justifyContent: 'center' },
  error: { ...typography.caption, color: colors.dangerText, textAlign: 'center' },
});
