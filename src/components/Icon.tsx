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

// Icon nét 2px trên lưới 24 x 24, dựng bằng View (không thêm thư viện SVG, không emoji).
type Shape =
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; r: number; filled?: boolean }
  | { kind: 'circle'; cx: number; cy: number; r: number; filled?: boolean };

const line = (x1: number, y1: number, x2: number, y2: number): Shape => ({ kind: 'line', x1, y1, x2, y2 });
const rect = (x: number, y: number, w: number, h: number, r = 0): Shape => ({ kind: 'rect', x, y, w, h, r });
const ring = (cx: number, cy: number, r: number): Shape => ({ kind: 'circle', cx, cy, r });
const dot = (cx: number, cy: number, r: number): Shape => ({ kind: 'circle', cx, cy, r, filled: true });

const SHAPES: Record<IconName, readonly Shape[]> = {
  // Bát cơm có hơi nóng.
  an_uong: [line(3, 11, 21, 11), rect(4, 5, 16, 15, 8), line(9, 3, 9, 7), line(15, 3, 15, 7)],
  // Xe buýt.
  di_chuyen: [rect(4, 3, 16, 15, 3), line(4, 10, 20, 10), dot(8, 20, 1.5), dot(16, 20, 1.5)],
  // Ngôi nhà.
  nha_tro: [line(2.5, 11, 12, 3), line(12, 3, 21.5, 11), rect(5, 11, 14, 10, 1), rect(10, 15, 4, 6)],
  // Quyển sách.
  hoc_tap: [rect(4, 3, 16, 18, 2), line(9, 3, 9, 21), line(12.5, 8, 16.5, 8), line(12.5, 12, 16.5, 12)],
  // Túi mua sắm.
  mua_sam: [line(9, 8, 9, 4), line(15, 8, 15, 4), line(9, 4, 15, 4), rect(4, 8, 16, 13, 2)],
  // Ba chấm.
  khac: [dot(5.5, 12, 2), dot(12, 12, 2), dot(18.5, 12, 2)],
  // Ví.
  wallet: [rect(3, 5, 18, 15, 3), line(3, 9.5, 21, 9.5), dot(16.5, 14.5, 1.5)],
  // Trang chủ (tab): mái nhà, thân nhà và cửa.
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
  // Báo cáo (tab): ba cột cao thấp trên trục đáy.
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
  // Tia chớp (onboarding trang 1).
  bolt: [
    line(13, 2, 5, 13),
    line(5, 13, 11, 13),
    line(11, 13, 10, 22),
    line(10, 22, 19, 10),
    line(19, 10, 13, 10),
    line(13, 10, 13, 2),
  ],
  // Mục tiêu (onboarding trang 2).
  target: [ring(12, 12, 9.5), ring(12, 12, 5), dot(12, 12, 1.5)],
  // Ổ khoá (onboarding trang 3).
  lock: [
    rect(5, 11, 14, 10, 2),
    line(8, 11, 8, 7),
    line(8, 7, 10, 4),
    line(10, 4, 14, 4),
    line(14, 4, 16, 7),
    line(16, 7, 16, 11),
    dot(12, 16, 1.5),
  ],
  // Tam giác cảnh báo có dấu chấm than (US20).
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
          // Kéo dài thêm một nét để đầu mút bo tròn khít nhau.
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
