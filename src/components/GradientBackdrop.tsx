import { useId } from 'react';
import { StyleSheet, View } from 'react-native';

interface GradientBackdropProps {
  stops: readonly string[];
  withOrbs?: boolean;
  orbColorA?: string;
  orbColorB?: string;
  borderRadius?: number;
}

const IS_JEST = typeof process !== 'undefined' && Boolean(process.env?.JEST_WORKER_ID);

/**
 * Lớp nền gradient chéo 135 độ bằng SVG (không thêm gói native mới, chạy mượt trên Android).
 * Bọc ngoài bằng View `overflow: 'hidden'` không padding và dùng orb View riêng vì Android SVG
 * không nhận chuỗi `rgba(...)` trong `<Stop stopColor>`. Trong Jest trả null để giữ nguyên DOM test.
 */
export function GradientBackdrop({
  stops,
  withOrbs = false,
  orbColorA,
  orbColorB,
  borderRadius,
}: GradientBackdropProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  if (IS_JEST || stops.length === 0) return null;

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const SvgLib = require('react-native-svg') as typeof import('react-native-svg');
  const { Defs, LinearGradient, Rect, Stop, Svg } = SvgLib;
  const gradId = `g-${uid}`;
  const lastIndex = Math.max(1, stops.length - 1);

  return (
    <View
      pointerEvents="none"
      style={[styles.fill, borderRadius !== undefined && { borderRadius }]}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={styles.svg}
      >
        <Defs>
          <LinearGradient
            id={gradId}
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="0"
            x2="100"
            y2="100"
          >
            {stops.map((stopColor, index) => (
              <Stop
                key={`${index}-${stopColor}`}
                offset={`${Math.round((index / lastIndex) * 100)}%`}
                stopColor={stopColor}
                stopOpacity="1"
              />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${gradId})`} />
      </Svg>
      {withOrbs && orbColorA ? (
        <View style={[styles.orbTopRight, { backgroundColor: orbColorA }]} />
      ) : null}
      {withOrbs && orbColorB ? (
        <View style={[styles.orbBottomLeft, { backgroundColor: orbColorB }]} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
    zIndex: 0,
  },
  svg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  orbTopRight: {
    position: 'absolute',
    top: -48,
    right: -36,
    width: 156,
    height: 156,
    borderRadius: 999,
    opacity: 0.45,
  },
  orbBottomLeft: {
    position: 'absolute',
    bottom: -56,
    left: -40,
    width: 140,
    height: 140,
    borderRadius: 999,
    opacity: 0.38,
  },
});
