import type { TextStyle } from 'react-native';

// 'Inter' không được đóng gói trong MVP; Android dùng Roboto qua 'sans-serif'.
export const fontFamily = 'sans-serif';

type TypographyToken = Pick<TextStyle, 'fontFamily' | 'fontSize' | 'fontWeight' | 'lineHeight'>;

// design-system mục 4.2: Hero 36/700 · Tiêu đề màn hình 20/600 · Tiêu đề mục 16/600 · Nội dung 14/400 · Chú thích 12/400.
export const typography = {
  hero: { fontFamily, fontSize: 36, fontWeight: '700', lineHeight: 44 },
  screenTitle: { fontFamily, fontSize: 20, fontWeight: '600', lineHeight: 28 },
  sectionTitle: { fontFamily, fontSize: 16, fontWeight: '600', lineHeight: 24 },
  body: { fontFamily, fontSize: 14, fontWeight: '400', lineHeight: 20 },
  caption: { fontFamily, fontSize: 12, fontWeight: '400', lineHeight: 16 },
  bodyStrong: { fontFamily, fontSize: 14, fontWeight: '600', lineHeight: 20 },
  captionStrong: { fontFamily, fontSize: 12, fontWeight: '600', lineHeight: 16 },
} as const satisfies Record<string, TypographyToken>;
