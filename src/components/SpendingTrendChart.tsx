import { useEffect, useId, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ReportInsights } from '@/logic/reportInsights';
import type { ReportPeriod } from '@/logic/reportPeriods';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemeSurfaces, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { formatMoney } from '@/utils/formatMoney';

interface SpendingTrendChartProps {
  insights: ReportInsights;
  period: ReportPeriod;
}

type TrendMode = 'bar' | 'area';

const IS_JEST = typeof process !== 'undefined' && Boolean(process.env?.JEST_WORKER_ID);

const CHART_WIDTH = 300;
const CHART_HEIGHT = 132;
const PAD_X = 12;
const PAD_TOP = 14;
const PAD_BOTTOM = 16;

function findDefaultIndex(insights: ReportInsights): number {
  if (!insights.peakBucket) return 0;
  const idx = insights.buckets.findIndex((b) => b.key === insights.peakBucket?.key);
  return idx >= 0 ? idx : 0;
}

/**
 * Biểu đồ xu hướng chi tiêu theo ngày (tuần) / tuần (tháng) có công tắc Cột | Đường,
 * đường tham chiếu mức trung bình và thẻ Tooltip khi chạm vào từng mốc.
 */
export function SpendingTrendChart({ insights, period }: SpendingTrendChartProps) {
  const colors = useThemeColors();
  const surfaces = useThemeSurfaces();
  const styles = useThemedStyles(createStyles);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const [mode, setMode] = useState<TrendMode>('bar');
  const [selectedIndex, setSelectedIndex] = useState<number>(() => findDefaultIndex(insights));

  useEffect(() => {
    setSelectedIndex(findDefaultIndex(insights));
  }, [insights]);

  const buckets = insights.buckets;
  if (buckets.length === 0) return null;

  const safeIndex = Math.min(buckets.length - 1, Math.max(0, selectedIndex));
  const active = buckets[safeIndex];
  const highThreshold = insights.avgPerBucket > 0 ? Math.round(insights.avgPerBucket * 1.25) : 0;
  const isHigh = active.amount > 0 && highThreshold > 0 && active.amount > highThreshold;

  const renderSvgChart = () => {
    if (IS_JEST) return null;

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const SvgLib = require('react-native-svg') as typeof import('react-native-svg');
    const { Circle, Defs, Line, LinearGradient, Path, Rect, Stop, Svg } = SvgLib;

    const plotW = CHART_WIDTH - PAD_X * 2;
    const plotH = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;
    const maxVal = Math.max(insights.maxAmount, insights.avgPerBucket, 1) * 1.12;
    const stepX = plotW / buckets.length;
    const baselineY = PAD_TOP + plotH;
    const avgY = insights.avgPerBucket > 0 ? PAD_TOP + plotH - (insights.avgPerBucket / maxVal) * plotH : null;

    const points = buckets.map((bucket, index) => {
      const x = PAD_X + stepX * index + stepX / 2;
      const barH = bucket.amount > 0 ? Math.max(6, (bucket.amount / maxVal) * plotH) : 3;
      const y = baselineY - barH;
      const overAvg = bucket.amount > 0 && highThreshold > 0 && bucket.amount > highThreshold;
      return { bucket, index, x, y, barH, overAvg };
    });

    const gradSafeId = `ts-${uid}`;
    const gradWarnId = `tw-${uid}`;
    const gradAreaId = `ta-${uid}`;
    const barWidth = Math.min(26, Math.max(14, Math.floor(stepX * 0.56)));

    let curvePath = '';
    let areaPath = '';
    if (mode === 'area' && points.length > 0) {
      curvePath = `M ${points[0].x} ${points[0].y}`;
      for (let i = 0; i < points.length - 1; i += 1) {
        const cpx = (points[i].x + points[i + 1].x) / 2;
        curvePath += ` C ${cpx} ${points[i].y}, ${cpx} ${points[i + 1].y}, ${points[i + 1].x} ${points[i + 1].y}`;
      }
      areaPath = `${curvePath} L ${points[points.length - 1].x} ${baselineY} L ${points[0].x} ${baselineY} Z`;
    }

    return (
      <View style={styles.svgWrap}>
        <Svg width="100%" height={CHART_HEIGHT} viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}>
          <Defs>
            <LinearGradient id={gradSafeId} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={String(CHART_HEIGHT)}>
              <Stop offset="0%" stopColor={surfaces.primaryBtn.stops[0]} stopOpacity="1" />
              <Stop offset="100%" stopColor={surfaces.primaryBtn.stops[1]} stopOpacity="1" />
            </LinearGradient>
            <LinearGradient id={gradWarnId} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={String(CHART_HEIGHT)}>
              <Stop offset="0%" stopColor={colors.warning} stopOpacity="1" />
              <Stop offset="100%" stopColor={colors.danger} stopOpacity="1" />
            </LinearGradient>
            <LinearGradient id={gradAreaId} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={String(CHART_HEIGHT)}>
              <Stop offset="0%" stopColor={colors.primary} stopOpacity="0.34" />
              <Stop offset="100%" stopColor={colors.primary} stopOpacity="0.02" />
            </LinearGradient>
          </Defs>

          <Line x1={PAD_X} y1={baselineY} x2={CHART_WIDTH - PAD_X} y2={baselineY} stroke={colors.border} strokeWidth={1} />
          {avgY !== null ? (
            <Line
              x1={PAD_X}
              y1={avgY}
              x2={CHART_WIDTH - PAD_X}
              y2={avgY}
              stroke={colors.warning}
              strokeWidth={1.5}
              strokeDasharray="5 4"
            />
          ) : null}

          {mode === 'bar'
            ? points.map((p) => {
                const isSelected = p.index === safeIndex;
                return (
                  <Rect
                    key={p.bucket.key}
                    x={p.x - barWidth / 2}
                    y={p.y}
                    width={barWidth}
                    height={p.barH}
                    rx={6}
                    fill={p.bucket.amount === 0 ? colors.border : p.overAvg ? `url(#${gradWarnId})` : `url(#${gradSafeId})`}
                    opacity={isSelected ? 1 : 0.68}
                    stroke={isSelected ? colors.textPrimary : 'none'}
                    strokeWidth={isSelected ? 1.5 : 0}
                    onPress={() => setSelectedIndex(p.index)}
                  />
                );
              })
            : (
              <>
                <Path d={areaPath} fill={`url(#${gradAreaId})`} />
                <Path d={curvePath} fill="none" stroke={colors.primary} strokeWidth={3} strokeLinecap="round" />
                {points.map((p) => {
                  const isSelected = p.index === safeIndex;
                  return (
                    <Circle
                      key={p.bucket.key}
                      cx={p.x}
                      cy={p.y}
                      r={isSelected ? 6 : 4}
                      fill={p.overAvg ? colors.danger : colors.primary}
                      stroke={colors.bgCard}
                      strokeWidth={2}
                      onPress={() => setSelectedIndex(p.index)}
                    />
                  );
                })}
              </>
            )}
        </Svg>
      </View>
    );
  };

  return (
    <View style={[styles.card, { borderColor: surfaces.cardBorder }]}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text style={styles.title}>
            {period === 'week' ? 'Chi tiêu từng ngày trong tuần' : 'Xu hướng chi theo tuần'}
          </Text>
          <Text style={styles.subtitle}>
            {`Nét đứt: TB ${formatMoney(insights.avgPerBucket)}/${period === 'week' ? 'ngày' : 'tuần'}`}
          </Text>
        </View>
        <View style={[styles.toggleWrap, { borderColor: surfaces.cardBorder }]}>
          <Pressable
            onPress={() => setMode('bar')}
            accessibilityRole="button"
            accessibilityLabel="Biểu đồ cột"
            accessibilityState={{ selected: mode === 'bar' }}
            style={[styles.toggleBtn, mode === 'bar' && styles.toggleBtnActive]}
          >
            <Text style={[styles.toggleText, mode === 'bar' && styles.toggleTextActive]}>Cột</Text>
          </Pressable>
          <Pressable
            onPress={() => setMode('area')}
            accessibilityRole="button"
            accessibilityLabel="Biểu đồ đường"
            accessibilityState={{ selected: mode === 'area' }}
            style={[styles.toggleBtn, mode === 'area' && styles.toggleBtnActive]}
          >
            <Text style={[styles.toggleText, mode === 'area' && styles.toggleTextActive]}>Đường</Text>
          </Pressable>
        </View>
      </View>

      {/* Tooltip mốc đang chọn */}
      <View style={[styles.tooltip, isHigh ? styles.tooltipWarn : styles.tooltipNormal]}>
        <View style={styles.tooltipLeft}>
          <Text style={styles.tooltipDate}>{active.detailLabel}</Text>
          <Text style={styles.tooltipCount}>{`${active.count} khoản chi`}</Text>
        </View>
        <View style={styles.tooltipRight}>
          <Text style={[styles.tooltipAmount, { color: isHigh ? colors.dangerText : colors.primary }]}>
            {active.amount > 0 ? formatMoney(active.amount, 'minus') : formatMoney(0)}
          </Text>
          <Text style={[styles.tooltipStatus, { color: isHigh ? colors.dangerText : colors.successText }]}>
            {active.amount === 0 ? 'Không chi' : isHigh ? 'Cao hơn TB' : 'Ổn định'}
          </Text>
        </View>
      </View>

      {renderSvgChart()}

      {/* Hàng chọn mốc tương tác */}
      <View style={styles.bucketRow}>
        {buckets.map((bucket, index) => {
          const isSelected = index === safeIndex;
          return (
            <Pressable
              key={bucket.key}
              onPress={() => setSelectedIndex(index)}
              accessibilityRole="button"
              accessibilityLabel={`Mốc ${bucket.detailLabel}`}
              accessibilityState={{ selected: isSelected }}
              style={[styles.bucketPill, isSelected && styles.bucketPillActive]}
            >
              <Text style={[styles.bucketText, isSelected && styles.bucketTextActive]}>{bucket.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  card: {
    padding: spacing.card,
    gap: spacing.md,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    ...elevation.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titleBlock: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...typography.sectionTitle, color: colors.textPrimary },
  subtitle: { ...typography.caption, color: colors.textSecondary },
  toggleWrap: {
    flexDirection: 'row',
    padding: 3,
    gap: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    backgroundColor: colors.bgPage,
  },
  toggleBtn: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleBtnActive: { backgroundColor: colors.primary },
  toggleText: { ...typography.captionStrong, color: colors.textSecondary },
  toggleTextActive: { color: colors.onPrimary },
  tooltip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.control,
  },
  tooltipNormal: { backgroundColor: colors.primaryLight },
  tooltipWarn: { backgroundColor: colors.warningLight },
  tooltipLeft: { gap: 2 },
  tooltipDate: { ...typography.bodyStrong, color: colors.textPrimary },
  tooltipCount: { ...typography.caption, color: colors.textSecondary },
  tooltipRight: { alignItems: 'flex-end', gap: 2 },
  tooltipAmount: { ...typography.bodyStrong },
  tooltipStatus: { ...typography.captionStrong },
  svgWrap: { width: '100%' },
  bucketRow: { flexDirection: 'row', gap: spacing.xs },
  bucketPill: {
    flex: 1,
    minHeight: 38,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgPage,
  },
  bucketPillActive: {
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  bucketText: { ...typography.captionStrong, color: colors.textSecondary },
  bucketTextActive: { color: colors.primary },
});
