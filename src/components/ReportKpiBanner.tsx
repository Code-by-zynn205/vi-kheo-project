import { StyleSheet, Text, View } from 'react-native';
import type { ReportInsights } from '@/logic/reportInsights';
import type { CashflowSummary, ReportPeriod } from '@/logic/reportPeriods';
import { useThemeSurfaces } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatMoney } from '@/utils/formatMoney';
import { GradientBackdrop } from './GradientBackdrop';

interface ReportKpiBannerProps {
  totalExpense: number;
  period: ReportPeriod;
  insights: ReportInsights;
  cashflow: CashflowSummary;
}

function comparisonBadgeText(cashflow: CashflowSummary): string | null {
  if (cashflow.changePercent === null || cashflow.direction === null) return null;
  const pct = Math.abs(cashflow.changePercent);
  if (cashflow.direction === 'DOWN') return `Giảm ${pct}% so với kỳ trước`;
  if (cashflow.direction === 'UP') return `Tăng ${pct}% so với kỳ trước`;
  return 'Bằng kỳ trước';
}

/** Thẻ KPI nổi gradient ở đầu màn hình Báo cáo: tổng chi, TB/ngày, cao điểm và tỷ lệ giữ lại. */
export function ReportKpiBanner({ totalExpense, period, insights, cashflow }: ReportKpiBannerProps) {
  const surfaces = useThemeSurfaces();
  const heroGradient = surfaces.hero.SAFE;
  const badgeText = period === 'month' ? comparisonBadgeText(cashflow) : null;
  const thirdKpiLabel = insights.savingsRatePercent !== null ? 'Giữ lại' : 'Số khoản';
  const thirdKpiValue =
    insights.savingsRatePercent !== null
      ? `${insights.savingsRatePercent >= 0 ? '+' : '−'}${Math.abs(insights.savingsRatePercent)}%`
      : `${insights.txCount} khoản`;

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

      <View style={styles.topRow}>
        <Text style={[styles.label, { color: surfaces.onHeroMuted }]}>
          {period === 'month' ? 'Chi tiêu tháng này' : 'Chi tiêu tuần này'}
        </Text>
        {badgeText ? (
          <View
            style={[
              styles.badge,
              { backgroundColor: surfaces.heroBadgeBg, borderColor: surfaces.heroBadgeBorder },
            ]}
          >
            <Text style={[styles.badgeText, { color: surfaces.onHero }]}>{badgeText}</Text>
          </View>
        ) : null}
      </View>

      <Text style={[styles.hero, { color: surfaces.onHero }]} numberOfLines={1} adjustsFontSizeToFit>
        {formatMoney(totalExpense, 'minus')}
      </Text>

      <View style={styles.miniRow}>
        <View
          style={[
            styles.miniTile,
            { backgroundColor: surfaces.heroBadgeBg, borderColor: surfaces.heroBadgeBorder },
          ]}
        >
          <Text style={[styles.miniLabel, { color: surfaces.onHeroMuted }]} numberOfLines={1}>
            TB / ngày
          </Text>
          <Text style={[styles.miniValue, { color: surfaces.onHero }]} numberOfLines={1} adjustsFontSizeToFit>
            {formatMoney(insights.avgPerDay)}
          </Text>
        </View>

        <View
          style={[
            styles.miniTile,
            { backgroundColor: surfaces.heroBadgeBg, borderColor: surfaces.heroBadgeBorder },
          ]}
        >
          <Text style={[styles.miniLabel, { color: surfaces.onHeroMuted }]} numberOfLines={1}>
            Cao điểm
          </Text>
          <Text style={[styles.miniValue, { color: surfaces.onHero }]} numberOfLines={1} adjustsFontSizeToFit>
            {insights.peakBucket ? insights.peakBucket.label : '—'}
          </Text>
        </View>

        <View
          style={[
            styles.miniTile,
            { backgroundColor: surfaces.heroBadgeBg, borderColor: surfaces.heroBadgeBorder },
          ]}
        >
          <Text style={[styles.miniLabel, { color: surfaces.onHeroMuted }]} numberOfLines={1}>
            {thirdKpiLabel}
          </Text>
          <Text style={[styles.miniValue, { color: surfaces.onHero }]} numberOfLines={1} adjustsFontSizeToFit>
            {thirdKpiValue}
          </Text>
        </View>
      </View>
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
  topRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    zIndex: 1,
  },
  label: { ...typography.bodyStrong },
  badge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  badgeText: { ...typography.captionStrong },
  hero: { ...typography.hero, zIndex: 1 },
  miniRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
    zIndex: 1,
  },
  miniTile: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.button,
    borderWidth: 1,
    gap: 2,
  },
  miniLabel: { ...typography.caption },
  miniValue: { ...typography.bodyStrong },
});
