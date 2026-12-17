import type { CategoryId } from '@/types';

export interface GradientSpec {
  readonly base: string;
  readonly stops: readonly [string, string] | readonly [string, string, string];
}

export interface ThemeSurfaces {
  readonly hero: {
    readonly SAFE: GradientSpec;
    readonly WARNING: GradientSpec;
    readonly OVER: GradientSpec;
    readonly OUT_OF_BUDGET: GradientSpec;
  };
  readonly primaryBtn: GradientSpec;
  readonly dangerBtn: GradientSpec;
  readonly fab: GradientSpec;
  readonly splash: GradientSpec;
  readonly onHero: string;
  readonly onHeroMuted: string;
  readonly heroTrack: string;
  readonly heroProgressFill: string;
  readonly heroOverFill: string;
  readonly heroBadgeBg: string;
  readonly heroBadgeBorder: string;
  readonly heroOrbPrimary: string;
  readonly heroOrbSecondary: string;
  readonly specularBorder: string;
  readonly cardBorder: string;
  readonly categoryTints: Readonly<Record<CategoryId | 'primary' | 'success', string>>;
}

// Nguồn chuẩn: .agents/skills/design-system/SKILL.md mục 4.2b.
export const lightSurfaces: ThemeSurfaces = {
  hero: {
    SAFE: { base: '#4F46E5', stops: ['#4F46E5', '#4338CA', '#6D28D9'] },
    WARNING: { base: '#B45309', stops: ['#B45309', '#C2410C', '#9A3412'] },
    OVER: { base: '#DC2626', stops: ['#DC2626', '#BE123C', '#9F1239'] },
    OUT_OF_BUDGET: { base: '#DC2626', stops: ['#DC2626', '#BE123C', '#9F1239'] },
  },
  primaryBtn: { base: '#4F46E5', stops: ['#4F46E5', '#4338CA'] },
  dangerBtn: { base: '#DC2626', stops: ['#DC2626', '#BE123C'] },
  fab: { base: '#4F46E5', stops: ['#4F46E5', '#6D28D9'] },
  splash: { base: '#4F46E5', stops: ['#4F46E5', '#4338CA', '#6D28D9'] },
  onHero: '#FFFFFF',
  onHeroMuted: 'rgba(255, 255, 255, 0.86)',
  heroTrack: 'rgba(255, 255, 255, 0.24)',
  heroProgressFill: '#FFFFFF',
  heroOverFill: '#FEF08A',
  heroBadgeBg: 'rgba(255, 255, 255, 0.2)',
  heroBadgeBorder: 'rgba(255, 255, 255, 0.34)',
  heroOrbPrimary: 'rgba(255, 255, 255, 0.28)',
  heroOrbSecondary: 'rgba(196, 181, 253, 0.24)',
  specularBorder: 'rgba(255, 255, 255, 0.26)',
  cardBorder: 'rgba(15, 23, 42, 0.08)',
  categoryTints: {
    an_uong: 'rgba(249, 115, 22, 0.14)',
    di_chuyen: 'rgba(14, 165, 233, 0.14)',
    nha_tro: 'rgba(139, 92, 246, 0.14)',
    hoc_tap: 'rgba(20, 184, 166, 0.14)',
    mua_sam: 'rgba(236, 72, 153, 0.14)',
    khac: 'rgba(148, 163, 184, 0.16)',
    primary: 'rgba(79, 70, 229, 0.12)',
    success: 'rgba(16, 185, 129, 0.14)',
  },
};

export const darkSurfaces: ThemeSurfaces = {
  hero: {
    SAFE: { base: '#3730A3', stops: ['#3730A3', '#4F46E5', '#5B21B6'] },
    WARNING: { base: '#92400E', stops: ['#92400E', '#B45309', '#9A3412'] },
    OVER: { base: '#B91C1C', stops: ['#B91C1C', '#9F1239', '#881337'] },
    OUT_OF_BUDGET: { base: '#B91C1C', stops: ['#B91C1C', '#9F1239', '#881337'] },
  },
  primaryBtn: { base: '#818CF8', stops: ['#818CF8', '#A5B4FC'] },
  dangerBtn: { base: '#F87171', stops: ['#F87171', '#FB7185'] },
  fab: { base: '#818CF8', stops: ['#818CF8', '#A5B4FC'] },
  splash: { base: '#3730A3', stops: ['#3730A3', '#4F46E5', '#5B21B6'] },
  onHero: '#FFFFFF',
  onHeroMuted: 'rgba(255, 255, 255, 0.86)',
  heroTrack: 'rgba(255, 255, 255, 0.22)',
  heroProgressFill: '#FFFFFF',
  heroOverFill: '#FEF08A',
  heroBadgeBg: 'rgba(255, 255, 255, 0.18)',
  heroBadgeBorder: 'rgba(255, 255, 255, 0.28)',
  heroOrbPrimary: 'rgba(255, 255, 255, 0.22)',
  heroOrbSecondary: 'rgba(167, 139, 250, 0.22)',
  specularBorder: 'rgba(255, 255, 255, 0.18)',
  cardBorder: 'rgba(255, 255, 255, 0.1)',
  categoryTints: {
    an_uong: 'rgba(249, 115, 22, 0.2)',
    di_chuyen: 'rgba(14, 165, 233, 0.2)',
    nha_tro: 'rgba(139, 92, 246, 0.2)',
    hoc_tap: 'rgba(20, 184, 166, 0.2)',
    mua_sam: 'rgba(236, 72, 153, 0.2)',
    khac: 'rgba(148, 163, 184, 0.2)',
    primary: 'rgba(129, 140, 248, 0.2)',
    success: 'rgba(52, 211, 153, 0.2)',
  },
};

export function getSurfaces(scheme: 'light' | 'dark'): ThemeSurfaces {
  return scheme === 'dark' ? darkSurfaces : lightSurfaces;
}

export function resolveCategoryTint(
  colorKeyOrId?: string | null,
  surfaces: ThemeSurfaces = lightSurfaces,
): string {
  if (colorKeyOrId != null && Object.prototype.hasOwnProperty.call(surfaces.categoryTints, colorKeyOrId)) {
    return surfaces.categoryTints[colorKeyOrId as keyof ThemeSurfaces['categoryTints']];
  }
  return surfaces.categoryTints.khac;
}
