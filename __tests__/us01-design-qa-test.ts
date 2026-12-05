/// <reference types="node" />

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { CATEGORIES } from '@/logic/categories';
import { categoryColors, colors } from '@/theme/colors';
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

test('không viết cứng mã màu hex sáu chữ số trong màn hình và component', () => {
  const files = ['src/screens', 'src/components'].flatMap(sourceFiles);
  expect(files.length).toBeGreaterThan(0);
  const matches = files.filter((path) => /#[0-9A-Fa-f]{6}/.test(readFileSync(path, 'utf8')));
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
