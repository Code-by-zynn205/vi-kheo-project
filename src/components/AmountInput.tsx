import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatMoney } from '@/utils/formatMoney';

interface AmountInputProps {
  amount: number;
  tone: 'expense' | 'income';
  /** Dòng lỗi dưới ô số tiền; chỉ hiện khi có giá trị. */
  error?: string;
}

/** Ô số tiền cỡ Hero, nhập bằng NumericKeypad (không dùng bàn phím hệ thống). */
export function AmountInput({ amount, tone, error }: AmountInputProps) {
  return (
    <View style={styles.container}>
      <Text
        style={[styles.amount, tone === 'income' ? styles.income : styles.expense]}
        numberOfLines={1}
        adjustsFontSizeToFit
        accessibilityRole="text"
        accessibilityLabel={`Số tiền ${formatMoney(amount)}`}
      >
        {formatMoney(amount)}
      </Text>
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

const styles = StyleSheet.create({
  container: { alignItems: 'center', paddingVertical: spacing.sm },
  amount: { ...typography.hero, textAlign: 'center', alignSelf: 'stretch' },
  expense: { color: colors.textPrimary },
  income: { color: colors.successText },
  // Giữ chỗ cho dòng lỗi để bố cục không nhảy khi lỗi hiện/ẩn.
  errorSlot: { minHeight: 20, justifyContent: 'center' },
  error: { ...typography.caption, color: colors.dangerText, textAlign: 'center' },
});
