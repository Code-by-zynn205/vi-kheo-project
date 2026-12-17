import { StyleSheet, Text, View } from 'react-native';
import type { DailyAllowance, DailyAllowanceStatus, MonthlyRemaining, MonthUsage } from '@/logic/dailyAllowance';
import { useThemeSurfaces } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import type { BudgetMode } from '@/types';
import { formatMoney } from '@/utils/formatMoney';
import { Button } from './Button';
import { GradientBackdrop } from './GradientBackdrop';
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

const STATUS_LABELS: Record<Exclude<DailyAllowanceStatus, 'NO_BUDGET'>, string> = {
  SAFE: 'An toàn',
  WARNING: 'Cảnh báo',
  OVER: 'Vượt mức',
  OUT_OF_BUDGET: 'Hết ngân sách',
};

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
  const surfaces = useThemeSurfaces();

  if (!allowance || allowance.status === 'NO_BUDGET') {
    const heroGradient = surfaces.hero.SAFE;
    // NO_BUDGET: thay số Hero bằng lời mời đặt ngân sách và ẩn ProgressBar (AC6, TC10).
    return (
      <View
        style={[
          styles.card,
          {
            backgroundColor: heroGradient.base,
            borderColor: surfaces.specularBorder,
            ...elevation.glow(heroGradient.base),
          },
        ]}
      >
        <GradientBackdrop
          stops={heroGradient.stops}
          withOrbs
          orbColorA={surfaces.heroOrbPrimary}
          orbColorB={surfaces.heroOrbSecondary}
          borderRadius={radius.hero}
        />
        <Text style={[styles.message, { color: surfaces.onHero }]}>
          Đặt ngân sách để biết hôm nay được tiêu bao nhiêu
        </Text>
        {previousBudgetAmount !== null && previousBudgetAmount > 0 ? (
          <Text style={[styles.hint, { color: surfaces.onHeroMuted }]}>
            {`Tháng trước bạn đặt ${formatMoney(previousBudgetAmount)}`}
          </Text>
        ) : null}
        <Button label="Đặt ngân sách tháng" variant="secondary" onPress={onSetBudget} style={styles.action} />
      </View>
    );
  }

  const monthly =
    budgetMode === 'MONTHLY_ONLY' && monthlyRemaining !== null && monthlyRemaining.status !== 'NO_BUDGET'
      ? monthlyRemaining
      : null;
  const status = (monthly ?? allowance).status as Exclude<DailyAllowanceStatus, 'NO_BUDGET'>;
  const heroGradient = surfaces.hero[status];
  const heroText = monthly
    ? formatMoney(monthly.remainingMonth ?? 0)
    : formatMoney(status === 'OUT_OF_BUDGET' ? 0 : (allowance.remainingToday ?? 0));
  const sub = monthly ? monthlySubLine(monthly) : subLine(allowance);
  const overHundred = monthUsage !== null && monthUsage.percent > 100;
  const tone: ProgressTone = overHundred ? 'danger' : barTone(status);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: heroGradient.base,
          borderColor: surfaces.specularBorder,
          ...elevation.glow(heroGradient.base),
        },
      ]}
    >
      <GradientBackdrop
        stops={heroGradient.stops}
        withOrbs
        orbColorA={surfaces.heroOrbPrimary}
        orbColorB={surfaces.heroOrbSecondary}
        borderRadius={radius.hero}
      />
      {/* Nhãn giữ là con trực tiếp của thẻ Hero và đứng ngay trước Hero text để giữ cấu trúc DOM của test hiện có. */}
      <Text style={[styles.label, { color: surfaces.onHeroMuted }]}>
        {monthly ? 'Ngân sách tháng còn lại' : 'Hôm nay còn được tiêu'}
      </Text>
      <Text style={[styles.hero, { color: surfaces.onHero }]} numberOfLines={1} adjustsFontSizeToFit>
        {heroText}
      </Text>
      <View
        style={[
          styles.badge,
          { backgroundColor: surfaces.heroBadgeBg, borderColor: surfaces.heroBadgeBorder },
        ]}
      >
        <Text style={[styles.badgeText, { color: surfaces.onHero }]}>{STATUS_LABELS[status]}</Text>
      </View>
      {sub !== null ? <Text style={[styles.subLine, { color: surfaces.onHeroMuted }]}>{sub}</Text> : null}
      {reservedSummary && reservedSummary.total > 0 ? (
        <Text style={[styles.subLine, { color: surfaces.onHeroMuted }]}>
          {`Đang dành sẵn ${formatMoney(reservedSummary.total)} cho ${reservedSummary.count} khoản cố định`}
        </Text>
      ) : null}
      {monthUsage !== null ? (
        <View style={styles.usage}>
          <ProgressBar percent={monthUsage.percent} tone={tone} variant="onHero" />
          <Text style={[styles.usageText, { color: overHundred ? surfaces.heroOverFill : surfaces.onHeroMuted }]}>
            {`Ngân sách tháng đã dùng ${monthUsage.percent}% (${formatMoney(monthUsage.used)} / ${formatMoney(monthUsage.base)})`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.xl - spacing.xs,
    gap: spacing.sm,
    borderRadius: radius.hero,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  message: { ...typography.sectionTitle, zIndex: 1 },
  hint: { ...typography.caption, zIndex: 1 },
  action: { alignSelf: 'stretch', zIndex: 1, marginTop: spacing.xs },
  label: { ...typography.bodyStrong, paddingRight: 112, zIndex: 1 },
  badge: {
    position: 'absolute',
    top: spacing.lg,
    right: spacing.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    zIndex: 1,
  },
  badgeText: { ...typography.captionStrong },
  hero: { ...typography.hero, zIndex: 1 },
  subLine: { ...typography.captionStrong, zIndex: 1 },
  usage: { gap: spacing.xs, marginTop: spacing.xs, zIndex: 1 },
  usageText: { ...typography.caption },
});
