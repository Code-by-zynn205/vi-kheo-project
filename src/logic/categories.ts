import type { CategoryId } from '@/types';

export interface CategoryDefinition {
  id: CategoryId;
  kind: 'EXPENSE';
  name: string;
  iconKey: string;
  sortOrder: number;
}

export const DEFAULT_EXPENSE_CATEGORY: CategoryId = 'an_uong';

export const CATEGORIES: readonly CategoryDefinition[] = [
  { id: 'an_uong', kind: 'EXPENSE', name: 'Ăn uống', iconKey: 'an_uong', sortOrder: 1 },
  { id: 'di_chuyen', kind: 'EXPENSE', name: 'Di chuyển', iconKey: 'di_chuyen', sortOrder: 2 },
  { id: 'nha_tro', kind: 'EXPENSE', name: 'Nhà trọ & Điện nước', iconKey: 'nha_tro', sortOrder: 3 },
  { id: 'hoc_tap', kind: 'EXPENSE', name: 'Học tập & Tài liệu', iconKey: 'hoc_tap', sortOrder: 4 },
  { id: 'mua_sam', kind: 'EXPENSE', name: 'Mua sắm & Sinh hoạt', iconKey: 'mua_sam', sortOrder: 5 },
  { id: 'khac', kind: 'EXPENSE', name: 'Khác', iconKey: 'khac', sortOrder: 6 },
];
