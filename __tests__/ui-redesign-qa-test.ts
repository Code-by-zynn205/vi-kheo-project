import { darkColors, lightColors } from '@/theme/colors';
import { elevation, radius } from '@/theme/spacing';
import { darkSurfaces, getSurfaces, lightSurfaces, resolveCategoryTint } from '@/theme/surfaces';
import { typography } from '@/theme/typography';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const a = luminance(fgHex);
  const b = luminance(bgHex);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe('UI Redesign Modern Fintech — Token, Độ nổi & Tương phản WCAG AA', () => {
  test('mọi điểm dừng gradient Hero và Splash đạt tương phản >= 4.5:1 với chữ onHero ở cả Light và Dark Mode', () => {
    for (const [scheme, surfaces] of [
      ['light', lightSurfaces],
      ['dark', darkSurfaces],
    ] as const) {
      const specs = [
        surfaces.hero.SAFE,
        surfaces.hero.WARNING,
        surfaces.hero.OVER,
        surfaces.hero.OUT_OF_BUDGET,
        surfaces.splash,
      ];
      for (const spec of specs) {
        expect(spec.stops.length).toBeGreaterThanOrEqual(2);
        for (const stop of [spec.base, ...spec.stops]) {
          const ratio = contrastRatio(surfaces.onHero, stop);
          expect({ scheme, stop, ratio }).toEqual(expect.objectContaining({ stop }));
          expect(ratio).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  test('mọi điểm dừng gradient nút Primary, FAB và Danger đạt tương phản >= 4.5:1 với onPrimary', () => {
    for (const [palette, surfaces] of [
      [lightColors, lightSurfaces],
      [darkColors, darkSurfaces],
    ] as const) {
      for (const spec of [surfaces.primaryBtn, surfaces.fab, surfaces.dangerBtn]) {
        for (const stop of [spec.base, ...spec.stops]) {
          expect(contrastRatio(palette.onPrimary, stop)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  test('thang độ nổi, bo góc mở rộng, tabular-nums và getSurfaces hoạt động đúng', () => {
    expect(elevation.sm.elevation).toBe(2);
    expect(elevation.md.elevation).toBe(5);
    expect(elevation.lg.elevation).toBe(9);
    expect(elevation.glow(lightColors.primary)).toMatchObject({
      shadowColor: lightColors.primary,
      elevation: 8,
    });
    expect(radius).toMatchObject({
      control: 12,
      badge: 12,
      button: 14,
      card: 16,
      hero: 22,
      tabBar: 22,
      logo: 28,
      pill: 999,
    });
    expect(typography.hero.fontVariant).toEqual(['tabular-nums']);
    expect(typography.body.fontVariant).toEqual(['tabular-nums']);
    expect(getSurfaces('light')).toBe(lightSurfaces);
    expect(getSurfaces('dark')).toBe(darkSurfaces);
  });

  test('resolveCategoryTint trả đúng màu tint 6 danh mục và fallback về khac cho mã lạ', () => {
    expect(resolveCategoryTint('an_uong', lightSurfaces)).toBe(lightSurfaces.categoryTints.an_uong);
    expect(resolveCategoryTint('primary', darkSurfaces)).toBe(darkSurfaces.categoryTints.primary);
    expect(resolveCategoryTint('unknown_key', lightSurfaces)).toBe(lightSurfaces.categoryTints.khac);
    expect(resolveCategoryTint(null, darkSurfaces)).toBe(darkSurfaces.categoryTints.khac);
  });
});
