/// <reference types="node" />

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { CATEGORIES } from '@/logic/categories';
import { categoryColors, colors, darkColors, getColors, lightColors } from '@/theme/colors';
import { radius, shadow, spacing } from '@/theme/spacing';
import { fontFamily, typography } from '@/theme/typography';

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.[jt]sx?$/.test(entry.name) ? [path] : [];
  });
}

test('design-system §4.2: bảng màu và ánh xạ màu danh mục khớp nguồn', () => {
  const skill = readFileSync('.agents/skills/design-system/SKILL.md', 'utf8');
  const section = skill.split('### 4.2 Design token')[1].split('### 4.3 Component')[0];
  const light = section.match(/:root\s*\{([^}]+)\}/)?.[1] ?? '';
  const entries = [...light.matchAll(/--color-([a-z-]+):\s*(#[0-9A-Fa-f]{6})\s*;/g)];
  expect(entries).toHaveLength(21);
  const expected = Object.fromEntries(entries.map(([, name, value]) => [
    name.replace(/-([a-z])/g, (_: string, letter: string) => letter.toUpperCase()),
    value,
  ]));
  const scrim = light.match(/--color-scrim:\s*(rgba\([^;]+\));/)?.[1];
  expect(scrim).toBe('rgba(17, 24, 39, 0.45)');
  expect(colors.scrim).toBe(scrim);
  expect(colors).toMatchObject(expected);
  expect(colors.onPrimary).toBe('#FFFFFF'); // SplashScreen.md §1 yêu cầu onPrimary.
  expect(categoryColors).toEqual({
    an_uong: colors.catAnUong,
    di_chuyen: colors.catDiChuyen,
    nha_tro: colors.catNhaTro,
    hoc_tap: colors.catHocTap,
    mua_sam: colors.catMuaSam,
    khac: colors.catKhac,
  });
});

test('US26 AC4: 21 mã hex và scrim của bảng tối khớp design-system §4.2', () => {
  const expected = {
    bgPage: '#111827', bgCard: '#1F2937', border: '#374151',
    textPrimary: '#F9FAFB', textSecondary: '#9CA3AF',
    primary: '#818CF8', onPrimary: '#111827', primaryLight: '#1E1B4B',
    success: '#34D399', warning: '#FBBF24', danger: '#F87171',
    successText: '#34D399', warningText: '#FBBF24', dangerText: '#F87171', warningLight: '#451A03',
    catAnUong: '#F97316', catDiChuyen: '#0EA5E9', catNhaTro: '#8B5CF6',
    catHocTap: '#14B8A6', catMuaSam: '#EC4899', catKhac: '#94A3B8',
    scrim: 'rgba(0, 0, 0, 0.65)',
  };
  const skill = readFileSync('.agents/skills/design-system/SKILL.md', 'utf8');
  const dark = skill.match(/\[data-theme="dark"\]\s*\{([^}]+)\}/)?.[1] ?? '';
  const entries = [...dark.matchAll(/--color-([a-z-]+):\s*(#[0-9A-Fa-f]{6}|rgba\([^;]+\));/g)];
  expect(entries.filter(([, , value]) => value.startsWith('#'))).toHaveLength(21);
  expect(entries).toHaveLength(22);
  expect(Object.fromEntries(entries.map(([, name, value]) => [
    name.replace(/-([a-z])/g, (_: string, letter: string) => letter.toUpperCase()), value,
  ]))).toEqual(expected);
  expect(darkColors).toEqual(expected);
  expect(getColors('dark')).toBe(darkColors);
  expect(getColors('light')).toBe(lightColors);
  expect(colors).toBe(lightColors);
});

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test.each(['successText', 'warningText', 'dangerText'] as const)(
  'US26 AC3: %s đạt tương phản 4,5:1 trên nền tối',
  (status) => {
    const text = luminance(darkColors[status]);
    for (const background of [darkColors.bgPage, darkColors.bgCard, darkColors.primaryLight]) {
      const bg = luminance(background);
      expect((Math.max(text, bg) + 0.05) / (Math.min(text, bg) + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  },
);

test('design-system §4.2: cỡ chữ, độ đậm, lề, bo góc và bóng', () => {
  expect(['Inter', 'Roboto', 'sans-serif']).toContain(fontFamily);
  expect(typography).toMatchObject({
    hero: { fontFamily, fontSize: 36, fontWeight: '700' },
    screenTitle: { fontFamily, fontSize: 20, fontWeight: '600' },
    sectionTitle: { fontFamily, fontSize: 16, fontWeight: '600' },
    body: { fontFamily, fontSize: 14, fontWeight: '400' },
    bodyStrong: { fontFamily, fontSize: 14, fontWeight: '600', lineHeight: 20 },
    caption: { fontFamily, fontSize: 12, fontWeight: '400' },
    captionStrong: { fontFamily, fontSize: 12, fontWeight: '600', lineHeight: 16 },
  });
  expect(spacing).toMatchObject({ page: 16, card: 16, touch: 48 });
  expect(radius).toMatchObject({ card: 16, control: 12 });
  expect(shadow).toMatchObject({
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
    shadowOpacity: 0.08,
  });
});

test('không viết cứng mã màu hex trong app, màn hình và component', () => {
  const files = ['src/app', 'src/screens', 'src/components'].flatMap(sourceFiles);
  expect(files.length).toBeGreaterThan(0);
  const matches = files.filter((path) => /#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\b/i.test(readFileSync(path, 'utf8')));
  expect(matches).toEqual([]);
});

test('không viết cứng fontWeight trong app, màn hình và component', () => {
  const files = ['src/app', 'src/screens', 'src/components'].flatMap(sourceFiles);
  expect(files.length).toBeGreaterThan(0);
  const matches = files.filter((path) => /\bfontWeight\s*:/.test(readFileSync(path, 'utf8')));
  expect(matches).toEqual([]);
});

test('chữ JSX và chuỗi nguồn giao diện không có emoji; danh mục đúng AC1', () => {
  const files = ['src/app', 'src/screens', 'src/components'].flatMap(sourceFiles);
  files.push('src/logic/categories.ts', 'src/utils/date.ts', 'src/utils/formatMoney.ts');
  const emoji = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u;
  const matches: string[] = [];

  for (const path of files) {
    const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
    function inspect(node: ts.Node): void {
      if ((ts.isStringLiteralLike(node) || ts.isJsxText(node) || ts.isTemplateLiteralToken(node)) && emoji.test(node.text)) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
        matches.push(`${path}:${line + 1}`);
      }
      ts.forEachChild(node, inspect);
    }
    inspect(source);
  }

  expect(matches).toEqual([]);
  expect(CATEGORIES.map(({ name }) => name)).toEqual([
    'Ăn uống', 'Di chuyển', 'Nhà trọ & Điện nước', 'Học tập & Tài liệu', 'Mua sắm & Sinh hoạt', 'Khác',
  ]);
});
