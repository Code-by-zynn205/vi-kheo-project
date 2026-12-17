import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useThemeColors } from '@/theme/ThemeContext';

export type IconName =
  | 'an_uong'
  | 'di_chuyen'
  | 'nha_tro'
  | 'hoc_tap'
  | 'mua_sam'
  | 'khac'
  | 'wallet'
  | 'home'
  | 'report'
  | 'close'
  | 'plus'
  | 'backspace'
  | 'back'
  | 'settings'
  | 'chevronLeft'
  | 'chevronRight'
  | 'bolt'
  | 'target'
  | 'lock'
  | 'warning';

const IS_JEST = typeof process !== 'undefined' && Boolean(process.env?.JEST_WORKER_ID);

// Path SVG nét tròn đều trên lưới 24 x 24 cho runtime thật.
const SVG_PATHS: Record<IconName, readonly string[]> = {
  an_uong: [
    'M3 11h18',
    'M5 11a7 7 0 0 0 14 0',
    'M8 3v4',
    'M12 3v4',
    'M16 3v4',
  ],
  di_chuyen: [
    'M4 7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7z',
    'M4 11h16',
    'M8 17v2',
    'M16 17v2',
  ],
  nha_tro: [
    'M3 10.5L12 3l9 7.5',
    'M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5',
    'M10 21v-6h4v6',
  ],
  hoc_tap: [
    'M4 19.5A2.5 2.5 0 0 1 6.5 17H20',
    'M6.5 3H20v18H6.5A2.5 2.5 0 0 1 4 18.5v-13A2.5 2.5 0 0 1 6.5 3z',
    'M10 8h6',
    'M10 12h4',
  ],
  mua_sam: [
    'M6 8h12l1 12H5L6 8z',
    'M9 8V6a3 3 0 0 1 6 0v2',
  ],
  khac: [
    'M6 12h.01',
    'M12 12h.01',
    'M18 12h.01',
  ],
  wallet: [
    'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6z',
    'M3 9h18',
    'M16.5 14.5h.01',
  ],
  home: [
    'M3 10.5L12 3l9 7.5',
    'M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5',
    'M10 21v-6h4v6',
  ],
  report: [
    'M12 20V10',
    'M18 20V4',
    'M6 20v-4',
    'M3 20h18',
  ],
  close: [
    'M6 6l12 12',
    'M18 6L6 18',
  ],
  plus: [
    'M12 5v14',
    'M5 12h14',
  ],
  backspace: [
    'M21 5H9l-6 7 6 7h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z',
    'M17 9.5l-5 5',
    'M12 9.5l5 5',
  ],
  back: [
    'M19 12H5',
    'M12 5l-7 7 7 7',
  ],
  settings: [
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.78 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.73 0-1.25.4-1.51 1z',
  ],
  chevronLeft: ['M15 6l-6 6 6 6'],
  chevronRight: ['M9 6l6 6-6 6'],
  bolt: ['M13 2L4 14h7l-1 8 10-12h-7l0-8z'],
  target: [
    'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
    'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    'M12 12h.01',
  ],
  lock: [
    'M5 11h14a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2z',
    'M8 11V7a4 4 0 1 1 8 0v4',
    'M12 15.5v1.5',
  ],
  warning: [
    'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z',
    'M12 9v4',
    'M12 17h.01',
  ],
};

// Fallback dựng bằng View cho môi trường test JSDOM.
type Shape =
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; r: number; filled?: boolean }
  | { kind: 'circle'; cx: number; cy: number; r: number; filled?: boolean };

const line = (x1: number, y1: number, x2: number, y2: number): Shape => ({ kind: 'line', x1, y1, x2, y2 });
const rect = (x: number, y: number, w: number, h: number, r = 0): Shape => ({ kind: 'rect', x, y, w, h, r });
const ring = (cx: number, cy: number, r: number): Shape => ({ kind: 'circle', cx, cy, r });
const dot = (cx: number, cy: number, r: number): Shape => ({ kind: 'circle', cx, cy, r, filled: true });

const SHAPES: Record<IconName, readonly Shape[]> = {
  an_uong: [line(3, 11, 21, 11), rect(4, 5, 16, 15, 8), line(9, 3, 9, 7), line(15, 3, 15, 7)],
  di_chuyen: [rect(4, 3, 16, 15, 3), line(4, 10, 20, 10), dot(8, 20, 1.5), dot(16, 20, 1.5)],
  nha_tro: [line(2.5, 11, 12, 3), line(12, 3, 21.5, 11), rect(5, 11, 14, 10, 1), rect(10, 15, 4, 6)],
  hoc_tap: [rect(4, 3, 16, 18, 2), line(9, 3, 9, 21), line(12.5, 8, 16.5, 8), line(12.5, 12, 16.5, 12)],
  mua_sam: [line(9, 8, 9, 4), line(15, 8, 15, 4), line(9, 4, 15, 4), rect(4, 8, 16, 13, 2)],
  khac: [dot(5.5, 12, 2), dot(12, 12, 2), dot(18.5, 12, 2)],
  wallet: [rect(3, 5, 18, 15, 3), line(3, 9.5, 21, 9.5), dot(16.5, 14.5, 1.5)],
  home: [
    line(3, 11, 12, 3.5),
    line(12, 3.5, 21, 11),
    line(5.5, 9.5, 5.5, 20.5),
    line(18.5, 9.5, 18.5, 20.5),
    line(5.5, 20.5, 18.5, 20.5),
    line(10, 20.5, 10, 14.5),
    line(14, 20.5, 14, 14.5),
    line(10, 14.5, 14, 14.5),
  ],
  report: [line(6.5, 17, 6.5, 12), line(12, 17, 12, 5), line(17.5, 17, 17.5, 9), line(3, 21, 21, 21)],
  close: [line(6, 6, 18, 18), line(18, 6, 6, 18)],
  plus: [line(12, 5, 12, 19), line(5, 12, 19, 12)],
  backspace: [
    line(3, 12, 8, 6),
    line(3, 12, 8, 18),
    line(8, 6, 21, 6),
    line(8, 18, 21, 18),
    line(21, 6, 21, 18),
    line(12, 10, 16, 14),
    line(16, 10, 12, 14),
  ],
  back: [line(19, 12, 5, 12), line(11.5, 5.5, 5, 12), line(11.5, 18.5, 5, 12)],
  settings: [
    ring(12, 12, 7),
    ring(12, 12, 2.5),
    line(12, 2.5, 12, 5),
    line(12, 19, 12, 21.5),
    line(2.5, 12, 5, 12),
    line(19, 12, 21.5, 12),
  ],
  chevronLeft: [line(15, 5.5, 8.5, 12), line(8.5, 12, 15, 18.5)],
  chevronRight: [line(9, 5.5, 15.5, 12), line(15.5, 12, 9, 18.5)],
  bolt: [
    line(13, 2, 5, 13),
    line(5, 13, 11, 13),
    line(11, 13, 10, 22),
    line(10, 22, 19, 10),
    line(19, 10, 13, 10),
    line(13, 10, 13, 2),
  ],
  target: [ring(12, 12, 9.5), ring(12, 12, 5), dot(12, 12, 1.5)],
  lock: [
    rect(5, 11, 14, 10, 2),
    line(8, 11, 8, 7),
    line(8, 7, 10, 4),
    line(10, 4, 14, 4),
    line(14, 4, 16, 7),
    line(16, 7, 16, 11),
    dot(12, 16, 1.5),
  ],
  warning: [line(12, 3, 22, 20), line(22, 20, 2, 20), line(2, 20, 12, 3), line(12, 9, 12, 14), dot(12, 17, 1.2)],
};

interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
  /** Có nhãn thì trình đọc màn hình đọc icon; không có thì icon chỉ trang trí. */
  accessibilityLabel?: string;
}

export function Icon({ name, size = 24, color: colorProp, style, accessibilityLabel }: IconProps) {
  const colors = useThemeColors();
  const color = colorProp ?? colors.textPrimary;
  const scale = size / 24;
  const stroke = Math.max(1, 2 * scale);
  const labelled = accessibilityLabel !== undefined;

  if (!IS_JEST) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const SvgLib = require('react-native-svg') as typeof import('react-native-svg');
    const { Path, Svg } = SvgLib;
    const paths = SVG_PATHS[name] ?? SVG_PATHS.khac;
    return (
      <View
        style={[{ width: size, height: size }, style]}
        accessible={labelled}
        accessibilityRole={labelled ? 'image' : undefined}
        accessibilityLabel={accessibilityLabel}
        importantForAccessibility={labelled ? 'yes' : 'no-hide-descendants'}
        pointerEvents="none"
      >
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          {paths.map((d, index) => (
            <Path
              key={index}
              d={d}
              stroke={color}
              strokeWidth={name === 'khac' ? 2.6 : 2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </Svg>
      </View>
    );
  }

  return (
    <View
      style={[{ width: size, height: size }, style]}
      accessible={labelled}
      accessibilityRole={labelled ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      importantForAccessibility={labelled ? 'yes' : 'no-hide-descendants'}
      pointerEvents="none"
    >
      {(SHAPES[name] ?? SHAPES.khac).map((shape, index) => {
        if (shape.kind === 'line') {
          const dx = shape.x2 - shape.x1;
          const dy = shape.y2 - shape.y1;
          const length = Math.hypot(dx, dy) * scale + stroke;
          const midX = ((shape.x1 + shape.x2) / 2) * scale;
          const midY = ((shape.y1 + shape.y2) / 2) * scale;
          return (
            <View
              key={index}
              style={[
                styles.shape,
                {
                  left: midX - length / 2,
                  top: midY - stroke / 2,
                  width: length,
                  height: stroke,
                  borderRadius: stroke / 2,
                  backgroundColor: color,
                  transform: [{ rotate: `${(Math.atan2(dy, dx) * 180) / Math.PI}deg` }],
                },
              ]}
            />
          );
        }

        const box =
          shape.kind === 'rect'
            ? { x: shape.x, y: shape.y, w: shape.w, h: shape.h, r: shape.r }
            : { x: shape.cx - shape.r, y: shape.cy - shape.r, w: shape.r * 2, h: shape.r * 2, r: shape.r };
        return (
          <View
            key={index}
            style={[
              styles.shape,
              {
                left: box.x * scale,
                top: box.y * scale,
                width: box.w * scale,
                height: box.h * scale,
                borderRadius: box.r * scale,
              },
              shape.filled ? { backgroundColor: color } : { borderWidth: stroke, borderColor: color },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  shape: { position: 'absolute' },
});
