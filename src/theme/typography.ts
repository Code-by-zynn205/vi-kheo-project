import type { TextStyle } from 'react-native';

// 'Inter' không được đóng gói trong MVP; Android dùng Roboto qua 'sans-serif'.
export const fontFamily = 'sans-serif';

type TypographyToken = Pick<TextStyle, 'fontFamily' | 'fontSize' | 'fontWeight' | 'lineHeight' | 'fontVariant'>;

const TABULAR = ['tabular-nums'] as const;

// design-system mục 4.2 & 4.2b: Hero 36/700 · Tiêu đề màn hình 20/600 · Tiêu đề mục 16/600 · Nội dung 14/400 · Chú thích 12/400.
export const typography = {
  hero: { fontFamily, fontSize: 36, fontWeight: '700', lineHeight: 44, fontVariant: [...TABULAR] },
  screenTitle: { fontFamily, fontSize: 20, fontWeight: '600', lineHeight: 28, fontVariant: [...TABULAR] },
  sectionTitle: { fontFamily, fontSize: 16, fontWeight: '600', lineHeight: 24, fontVariant: [...TABULAR] },
  body: { fontFamily, fontSize: 14, fontWeight: '400', lineHeight: 20, fontVariant: [...TABULAR] },
  caption: { fontFamily, fontSize: 12, fontWeight: '400', lineHeight: 16, fontVariant: [...TABULAR] },
  bodyStrong: { fontFamily, fontSize: 14, fontWeight: '600', lineHeight: 20, fontVariant: [...TABULAR] },
  captionStrong: { fontFamily, fontSize: 12, fontWeight: '600', lineHeight: 16, fontVariant: [...TABULAR] },
} as const satisfies Record<string, TypographyToken>;
