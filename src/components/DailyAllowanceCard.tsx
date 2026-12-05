import { StyleSheet, Text, View } from 'react-native';
import type { DailyAllowance, DailyAllowanceStatus, MonthlyRemaining, MonthUsage } from '@/logic/dailyAllowance';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { BudgetMode } from '@/types';
import { formatMoney } from '@/utils/formatMoney';
import { Button } from './Button';
import { ProgressBar, type ProgressTone } from './ProgressBar';

interface DailyAllowanceCardProps {
  /** Thiếu hoặc `NO_BUDGET` → lời mời đặt ngân sách (US02); 4 trạng thái còn lại thuộc US03. */
  allowance?: DailyAllowance;
  monthUsage?: MonthUsage | null;
  /** Ngân sách tháng trước (US21): chỉ dùng làm gợi ý khi `NO_BUDGET`. */
  previousBudgetAmount?: number | null;
  /** US09b: khi có và `total > 0`, hiện dòng "Đang dành sẵn ..." cho khoản cố định chưa chi. */
  reservedSummary?: { total: number; count: number } | null;
  /** US26: `MONTHLY_ONLY` hiện ngân sách tháng còn lại thay cho hạn mức ngày (cần `monthlyRemaining`). */
  budgetMode?: BudgetMode;
  monthlyRemaining?: MonthlyRemaining | null;
  onSetBudget: () => void;
}

const HERO_COLOR_KEYS = {
  SAFE: 'successText',
  WARNING: 'warningText',
  OVER: 'dangerText',
  OUT_OF_BUDGET: 'dangerText',
} as const satisfies Record<Exclude<DailyAllowanceStatus, 'NO_BUDGET'>, keyof ThemeColors>;

function barTone(status: DailyAllowanceStatus): ProgressTone {
  if (status === 'OVER' || status === 'OUT_OF_BUDGET') return 'danger';
  if (status === 'WARNING') return 'warning';
  return 'safe';
}

function subLine(allowance: DailyAllowance): string | null {
  switch (allowance.status) {
    case 'WARNING':
      return 'Sắp chạm hạn mức hôm nay';
    case 'OVER':
      return `Đã vượt ${formatMoney(allowance.overBy)}`;
    case 'OUT_OF_BUDGET':
      // Q17: đã vượt ngân sách tháng thì nói rõ số vượt; vừa đúng hết thì giữ câu cũ.
      return allowance.overBy > 0 ? `Đã vượt ngân sách tháng ${formatMoney(allowance.overBy)}` : 'Đã dùng hết ngân sách tháng';
    default:
      return null;
  }
}

function monthlySubLine(monthly: MonthlyRemaining): string | null {
  switch (monthly.status) {
    case 'WARNING':
      return 'Sắp chạm ngân sách tháng';
    case 'OVER':
      return `Đã vượt ngân sách tháng ${formatMoney(monthly.overBy)}`;
    case 'OUT_OF_BUDGET':
      return 'Đã dùng hết ngân sách tháng';
    default:
      return null;
  }
}

export function DailyAllowanceCard({
  allowance,
  monthUsage = null,
  previousBudgetAmount = null,
  reservedSummary = null,
  budgetMode = 'DAILY_ALLOWANCE',
  monthlyRemaining = null,
  onSetBudget,
}: DailyAllowanceCardProps) {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  if (!allowance || allowance.status === 'NO_BUDGET') {
    // NO_BUDGET: thay số Hero bằng lời mời đặt ngân sách và ẩn ProgressBar (AC6, TC10).
    return (
      <View style={styles.card}>
        <Text style={styles.message}>Đặt ngân sách để biết hôm nay được tiêu bao nhiêu</Text>
        {previousBudgetAmount !== null && previousBudgetAmount > 0 ? (
          <Text style={styles.hint}>{`Tháng trước bạn đặt ${formatMoney(previousBudgetAmount)}`}</Text>
        ) : null}
        <Button label="Đặt ngân sách tháng" onPress={onSetBudget} style={styles.action} />
      </View>
    );
  }

  const monthly =
    budgetMode === 'MONTHLY_ONLY' && monthlyRemaining !== null && monthlyRemaining.status !== 'NO_BUDGET'
      ? monthlyRemaining
      : null;
  const status = (monthly ?? allowance).status as Exclude<DailyAllowanceStatus, 'NO_BUDGET'>;
  const heroText = monthly
    ? formatMoney(monthly.remainingMonth ?? 0)
    : formatMoney(status === 'OUT_OF_BUDGET' ? 0 : (allowance.remainingToday ?? 0));
  const sub = monthly ? monthlySubLine(monthly) : subLine(allowance);
  const overHundred = monthUsage !== null && monthUsage.percent > 100;
  const tone: ProgressTone = overHundred ? 'danger' : barTone(status);

  return (
    <View style={styles.card}>
      <Text style={styles.label}>{monthly ? 'Ngân sách tháng còn lại' : 'Hôm nay còn được tiêu'}</Text>
      <Text style={[styles.hero, { color: colors[HERO_COLOR_KEYS[status]] }]} numberOfLines={1} adjustsFontSizeToFit>
        {heroText}
      </Text>
      {sub !== null ? <Text style={styles.subLine}>{sub}</Text> : null}
      {reservedSummary && reservedSummary.total > 0 ? (
        <Text style={styles.subLine}>{`Đang dành sẵn ${formatMoney(reservedSummary.total)} cho ${reservedSummary.count} khoản cố định`}</Text>
      ) : null}
      {monthUsage !== null ? (
        <View style={styles.usage}>
          <ProgressBar percent={monthUsage.percent} tone={tone} />
          <Text style={[styles.usageText, overHundred && styles.usageTextDanger]}>
            {`Ngân sách tháng đã dùng ${monthUsage.percent}% (${formatMoney(monthUsage.used)} / ${formatMoney(monthUsage.base)})`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  card: {
    padding: spacing.card,
    gap: spacing.sm,
    borderRadius: radius.card,
    backgroundColor: colors.primaryLight,
  },
  message: { ...typography.sectionTitle, color: colors.textPrimary },
  hint: { ...typography.caption, color: colors.textSecondary },
  action: { alignSelf: 'stretch' },
  label: { ...typography.body, color: colors.textPrimary },
  hero: { ...typography.hero },
  subLine: { ...typography.caption, color: colors.textSecondary },
  usage: { gap: spacing.xs, marginTop: spacing.xs },
  usageText: { ...typography.caption, color: colors.textSecondary },
  usageTextDanger: { color: colors.dangerText },
});
