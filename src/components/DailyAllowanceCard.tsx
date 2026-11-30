import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { Button } from './Button';

interface DailyAllowanceCardProps {
  /** US02 chỉ dựng `NO_BUDGET`; các trạng thái SAFE / WARNING / OVER / OUT_OF_BUDGET thuộc US03. */
  status: 'NO_BUDGET';
  onSetBudget: () => void;
}

export function DailyAllowanceCard({ onSetBudget }: DailyAllowanceCardProps) {
  // NO_BUDGET: thay số Hero bằng lời mời đặt ngân sách và ẩn ProgressBar (AC6, TC10).
  return (
    <View style={styles.card}>
      <Text style={styles.message}>Đặt ngân sách để biết hôm nay được tiêu bao nhiêu</Text>
      <Button label="Đặt ngân sách tháng" onPress={onSetBudget} style={styles.action} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.card,
    gap: spacing.md,
    borderRadius: radius.card,
    backgroundColor: colors.primaryLight,
  },
  message: { ...typography.sectionTitle, color: colors.textPrimary },
  action: { alignSelf: 'stretch' },
});
