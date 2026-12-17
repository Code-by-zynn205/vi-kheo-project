import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import type { CategoryReportRow } from '@/logic/reportByCategory';
import { resolveCategoryColor, type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import type { CategoryId } from '@/types';
import { typography } from '@/theme/typography';
import { formatMoney } from '@/utils/formatMoney';

export interface DonutChartProps {
  rows: readonly CategoryReportRow[];
  total: number;
  size?: number;
  /** US23: màu cung theo danh mục (danh mục tự tạo có màu riêng); mặc định theo mã danh mục hệ thống. */
  colorOf?: (categoryId: CategoryId) => string;
  /** Danh mục đang được chạm chọn để làm nổi cung và hiện số ở tâm. */
  selectedCategoryId?: CategoryId | null;
  /** Tên hiển thị ở tâm khi đang chọn một danh mục. */
  selectedCategoryName?: string;
  /** Bấm trực tiếp vào cung danh mục. */
  onSelectCategory?: (categoryId: CategoryId) => void;
}

const DEFAULT_SIZE = 200;
const STROKE_WIDTH = 28;
const ACTIVE_EXTRA_STROKE = 6;

/**
 * Biểu đồ vành khuyên theo danh mục (design-system 4.3). Mỗi cung là một `Circle` nét đứt
 * (dash = độ dài cung) nên 1 danh mục 100% là vòng khép kín, không dính lỗi arc 360°.
 * Tỷ lệ lấy từ `amount / total` thật, không dùng `percent` đã làm tròn.
 */
export function DonutChart({
  rows,
  total,
  size = DEFAULT_SIZE,
  colorOf: colorOfProp,
  selectedCategoryId = null,
  selectedCategoryName,
  onSelectCategory,
}: DonutChartProps) {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const colorOf = colorOfProp ?? ((id: CategoryId) => resolveCategoryColor(id, colors));
  const center = size / 2;
  const radius = (size - STROKE_WIDTH - ACTIVE_EXTRA_STROKE) / 2;
  const circumference = 2 * Math.PI * radius;
  const hasData = Number.isFinite(total) && total > 0 && rows.length > 0;

  let offset = 0;
  const arcs = hasData
    ? rows.map((row) => {
        const length = Math.min(circumference, Math.max(0, (row.amount / total) * circumference));
        const arc = { row, length, start: offset };
        offset += length;
        return arc;
      })
    : [];

  const activeRow =
    selectedCategoryId !== null ? rows.find((row) => row.categoryId === selectedCategoryId) ?? null : null;
  const hasSelection = activeRow !== null;

  return (
    <View
      style={{ width: size, height: size }}
      accessibilityRole="image"
      accessibilityLabel={`Tổng chi ${formatMoney(total)}`}
    >
      <Svg width={size} height={size}>
        <Circle cx={center} cy={center} r={radius} stroke={colors.border} strokeWidth={STROKE_WIDTH} fill="none" />
        {arcs.length === 1 ? (
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke={colorOf(arcs[0].row.categoryId)}
            strokeWidth={hasSelection ? STROKE_WIDTH + ACTIVE_EXTRA_STROKE : STROKE_WIDTH}
            fill="none"
            onPress={onSelectCategory ? () => onSelectCategory(arcs[0].row.categoryId) : undefined}
          />
        ) : (
          arcs.map(({ row, length, start }) => {
            const isSelected = activeRow?.categoryId === row.categoryId;
            return (
              <Circle
                key={row.categoryId}
                cx={center}
                cy={center}
                r={radius}
                stroke={colorOf(row.categoryId)}
                strokeWidth={isSelected ? STROKE_WIDTH + ACTIVE_EXTRA_STROKE : STROKE_WIDTH}
                opacity={hasSelection && !isSelected ? 0.3 : 1}
                fill="none"
                strokeDasharray={`${length} ${circumference}`}
                strokeDashoffset={-start}
                rotation={-90}
                origin={`${center}, ${center}`}
                onPress={onSelectCategory ? () => onSelectCategory(row.categoryId) : undefined}
              />
            );
          })
        )}
      </Svg>
      <View style={[styles.center, { paddingHorizontal: STROKE_WIDTH + 6 }]} pointerEvents="none">
        <Text style={styles.label} numberOfLines={1}>
          {activeRow ? (selectedCategoryName ?? activeRow.categoryId) : 'Tổng chi'}
        </Text>
        <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          {formatMoney(activeRow ? activeRow.amount : total)}
        </Text>
        {activeRow ? (
          <Text style={[styles.percent, { color: colorOf(activeRow.categoryId) }]}>
            {`${activeRow.percent}%`}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { ...typography.caption, color: colors.textSecondary, textAlign: 'center' },
  value: { ...typography.sectionTitle, color: colors.textPrimary, textAlign: 'center' },
  percent: { ...typography.captionStrong, textAlign: 'center', marginTop: 2 },
});
