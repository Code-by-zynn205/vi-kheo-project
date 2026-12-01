import type { Category, CategoryColorKey, CategoryIconKey, CategoryId, CategoryKind } from '@/types';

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

// ---------------------------------------------------------------------------------------------------------------------
// US23 (E04 R2.2): danh mục tự tạo tối đa 2 cấp. Hàm thuần, không đọc DB, không đọc đồng hồ.
// ---------------------------------------------------------------------------------------------------------------------

export const DEFAULT_INCOME_CATEGORY: CategoryId = 'thu_nhap';

export const MAX_CATEGORY_NAME_LENGTH = 30;

export const CATEGORY_ICON_KEYS: readonly CategoryIconKey[] = [
  'an_uong',
  'di_chuyen',
  'nha_tro',
  'hoc_tap',
  'mua_sam',
  'khac',
  'wallet',
  'bolt',
  'target',
];

export const CATEGORY_COLOR_KEYS: readonly CategoryColorKey[] = [
  'an_uong',
  'di_chuyen',
  'nha_tro',
  'hoc_tap',
  'mua_sam',
  'khac',
  'primary',
  'success',
];

const SEED_TIMESTAMP = '2026-01-01T00:00:00.000Z';

// Chuẩn hoá giống bản seed trong migration v9 (`normalized_name` = chữ thường).
function seedCategory(c: CategoryDefinition, colorKey: CategoryColorKey): Category {
  return {
    id: c.id,
    kind: 'EXPENSE',
    name: c.name,
    normalizedName: c.name.toLocaleLowerCase('vi-VN'),
    iconKey: c.iconKey as CategoryIconKey,
    colorKey,
    parentId: null,
    sortOrder: c.sortOrder,
    isSystem: true,
    hidden: false,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
  };
}

/** BR-40: 6 danh mục chi + `thu_nhap` là danh mục hệ thống (đúng bản seed của migration v9). */
export const SYSTEM_CATEGORIES: readonly Category[] = [
  ...CATEGORIES.map((c) => seedCategory(c, c.id as CategoryColorKey)),
  {
    id: DEFAULT_INCOME_CATEGORY,
    kind: 'INCOME',
    name: 'Thu nhập',
    normalizedName: 'thu nhập',
    iconKey: 'wallet',
    colorKey: 'success',
    parentId: null,
    sortOrder: 1,
    isSystem: true,
    hidden: false,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
  },
];

/** Chữ thường chuẩn hoá để chặn trùng tên trong cùng `(kind, parentId)`. */
export function normalizeCategoryName(name: string): string {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi-VN');
}

export type CategoryNameValidation =
  | { ok: true; trimmed: string; normalized: string }
  | { ok: false; error: 'EMPTY' | 'TOO_LONG' };

/** Tên hợp lệ khi sau trim còn 1..30 ký tự. */
export function validateCategoryName(name: string): CategoryNameValidation {
  const trimmed = name.normalize('NFC').trim();
  if (trimmed.length === 0) return { ok: false, error: 'EMPTY' };
  if (Array.from(trimmed).length > MAX_CATEGORY_NAME_LENGTH) return { ok: false, error: 'TOO_LONG' };
  return { ok: true, trimmed, normalized: normalizeCategoryName(trimmed) };
}

export function compareCategories(a: Category, b: Category): number {
  if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return 0;
}

export interface CategoryTreeNode {
  parent: Category;
  children: Category[];
}

/**
 * Cây 2 cấp của một `kind`: cha cấp 1 theo `sortOrder ASC, createdAt ASC`, con cùng thứ tự bên dưới cha.
 * Mặc định bỏ danh mục ẩn (màn nhập); `includeHidden` giữ cả danh mục ẩn (màn quản lý, báo cáo).
 */
export function buildCategoryTree(
  categories: readonly Category[],
  kind: CategoryKind,
  options: { includeHidden?: boolean } = {},
): CategoryTreeNode[] {
  const includeHidden = options.includeHidden === true;
  const visible = categories.filter((c) => c.kind === kind && (includeHidden || !c.hidden));
  const parents = visible.filter((c) => c.parentId === null).sort(compareCategories);
  return parents.map((parent) => ({
    parent,
    children: visible.filter((c) => c.parentId === parent.id).sort(compareCategories),
  }));
}

/** BR-43: danh mục con tính vào danh mục cha; danh mục cấp 1 hoặc không có trong danh sách trả lại chính nó. */
export function rollupCategoryIdToParent(categoryId: CategoryId, categories: readonly Category[]): CategoryId {
  const found = categories.find((c) => c.id === categoryId);
  return found?.parentId ?? categoryId;
}

/** AC5: giao dịch thuộc `targetCategoryId` hoặc một danh mục con của nó. */
export function matchesCategoryOrChildren(
  txCategoryId: CategoryId | null,
  targetCategoryId: CategoryId,
  categories: readonly Category[],
): boolean {
  if (txCategoryId === null) return false;
  if (txCategoryId === targetCategoryId) return true;
  return categories.some((c) => c.id === txCategoryId && c.parentId === targetCategoryId);
}

export interface CategoryMeta {
  id: CategoryId;
  name: string;
  iconKey: CategoryIconKey;
  colorKey: CategoryColorKey;
  parentId: CategoryId | null;
  isSystem: boolean;
  hidden: boolean;
}

/**
 * Tên/icon/màu để hiển thị. Ưu tiên `categories` truyền vào, rồi 7 danh mục hệ thống, cuối cùng về `khac`
 * (giao dịch cũ không có danh mục, hoặc mã lạ, không bao giờ làm vỡ giao diện).
 */
export function resolveCategoryMeta(categoryId: CategoryId | null, categories?: readonly Category[]): CategoryMeta {
  const found =
    categoryId === null
      ? undefined
      : (categories?.find((c) => c.id === categoryId) ?? SYSTEM_CATEGORIES.find((c) => c.id === categoryId));
  const category = found ?? (SYSTEM_CATEGORIES.find((c) => c.id === 'khac') as Category);
  return {
    id: category.id,
    name: category.name,
    iconKey: category.iconKey,
    colorKey: category.colorKey,
    parentId: category.parentId,
    isSystem: category.isSystem,
    hidden: category.hidden,
  };
}

/** `true` khi `categories` chính xác là 7 bản seed nguyên bản (bỏ qua mốc thời gian): không cần sao lưu. */
export function isPristineSystemCategories(categories: readonly Category[]): boolean {
  if (categories.length !== SYSTEM_CATEGORIES.length) return false;
  return SYSTEM_CATEGORIES.every((seed) => {
    const c = categories.find((x) => x.id === seed.id);
    return (
      c !== undefined &&
      c.kind === seed.kind &&
      c.name === seed.name &&
      c.normalizedName === seed.normalizedName &&
      c.iconKey === seed.iconKey &&
      c.colorKey === seed.colorKey &&
      c.parentId === seed.parentId &&
      c.sortOrder === seed.sortOrder &&
      c.isSystem === seed.isSystem &&
      c.hidden === seed.hidden
    );
  });
}
