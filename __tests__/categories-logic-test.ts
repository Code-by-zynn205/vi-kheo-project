import {
  CATEGORIES,
  CATEGORY_COLOR_KEYS,
  CATEGORY_ICON_KEYS,
  DEFAULT_EXPENSE_CATEGORY,
  DEFAULT_INCOME_CATEGORY,
  MAX_CATEGORY_NAME_LENGTH,
  SYSTEM_CATEGORIES,
  buildCategoryTree,
  isPristineSystemCategories,
  matchesCategoryOrChildren,
  normalizeCategoryName,
  resolveCategoryMeta,
  rollupCategoryIdToParent,
  validateCategoryName,
} from '@/logic/categories';
import type { Category } from '@/types';

function cat(id: string, patch: Partial<Category> = {}): Category {
  return {
    id,
    kind: 'EXPENSE',
    name: id,
    normalizedName: id,
    iconKey: 'khac',
    colorKey: 'khac',
    parentId: null,
    sortOrder: 1,
    isSystem: false,
    hidden: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...patch,
  };
}

describe('hằng số danh mục (US23)', () => {
  test('giữ nguyên CATEGORIES và DEFAULT_EXPENSE_CATEGORY, bổ sung DEFAULT_INCOME_CATEGORY', () => {
    expect(CATEGORIES.map((c) => c.id)).toEqual(['an_uong', 'di_chuyen', 'nha_tro', 'hoc_tap', 'mua_sam', 'khac']);
    expect(DEFAULT_EXPENSE_CATEGORY).toBe('an_uong');
    expect(DEFAULT_INCOME_CATEGORY).toBe('thu_nhap');
    expect(MAX_CATEGORY_NAME_LENGTH).toBe(30);
  });

  test('SYSTEM_CATEGORIES: 6 danh mục chi + thu_nhap, đều isSystem, cấp 1, không ẩn', () => {
    expect(SYSTEM_CATEGORIES.map((c) => c.id)).toEqual([
      'an_uong', 'di_chuyen', 'nha_tro', 'hoc_tap', 'mua_sam', 'khac', 'thu_nhap',
    ]);
    expect(SYSTEM_CATEGORIES.every((c) => c.isSystem && c.parentId === null && !c.hidden)).toBe(true);
    expect(SYSTEM_CATEGORIES.find((c) => c.id === 'thu_nhap')).toMatchObject({
      kind: 'INCOME', name: 'Thu nhập', iconKey: 'wallet', colorKey: 'success', sortOrder: 1,
    });
    expect(SYSTEM_CATEGORIES.find((c) => c.id === 'nha_tro')).toMatchObject({
      name: 'Nhà trọ & Điện nước', normalizedName: 'nhà trọ & điện nước', sortOrder: 3,
    });
  });

  test('CATEGORY_ICON_KEYS / CATEGORY_COLOR_KEYS khớp spec', () => {
    expect(CATEGORY_ICON_KEYS).toEqual(['an_uong', 'di_chuyen', 'nha_tro', 'hoc_tap', 'mua_sam', 'khac', 'wallet', 'bolt', 'target']);
    expect(CATEGORY_COLOR_KEYS).toEqual(['an_uong', 'di_chuyen', 'nha_tro', 'hoc_tap', 'mua_sam', 'khac', 'primary', 'success']);
  });
});

describe('normalizeCategoryName / validateCategoryName (AC2, BR-40)', () => {
  test('chuẩn hoá: trim, gộp khoảng trắng, chữ thường theo vi-VN', () => {
    expect(normalizeCategoryName('  Cà   Phê  ')).toBe('cà phê');
    expect(normalizeCategoryName('ĂN UỐNG')).toBe('ăn uống');
  });

  test('chữ dựng sẵn và chữ tổ hợp cho cùng kết quả', () => {
    expect(normalizeCategoryName('Ca\u0300 phe\u0302')).toBe(normalizeCategoryName('C\u00e0 ph\u00ea'));
  });

  test('hợp lệ trả về tên đã trim và tên chuẩn hoá', () => {
    expect(validateCategoryName('  Cà phê  ')).toEqual({ ok: true, trimmed: 'Cà phê', normalized: 'cà phê' });
  });

  test('rỗng hoặc chỉ khoảng trắng → EMPTY', () => {
    expect(validateCategoryName('')).toEqual({ ok: false, error: 'EMPTY' });
    expect(validateCategoryName('   ')).toEqual({ ok: false, error: 'EMPTY' });
  });

  test('đúng 30 ký tự hợp lệ, 31 ký tự → TOO_LONG', () => {
    expect(validateCategoryName('a'.repeat(30)).ok).toBe(true);
    expect(validateCategoryName('a'.repeat(31))).toEqual({ ok: false, error: 'TOO_LONG' });
    // Đếm theo ký tự trong tên đã trim, không tính khoảng trắng hai đầu.
    expect(validateCategoryName(`  ${'a'.repeat(30)}  `).ok).toBe(true);
  });
});

describe('buildCategoryTree', () => {
  const categories = [
    cat('b', { sortOrder: 2 }),
    cat('a', { sortOrder: 1 }),
    cat('a2', { parentId: 'a', sortOrder: 2 }),
    cat('a1', { parentId: 'a', sortOrder: 1 }),
    cat('h', { sortOrder: 3, hidden: true }),
    cat('h1', { parentId: 'h', sortOrder: 1 }),
    cat('a3', { parentId: 'a', sortOrder: 3, hidden: true }),
    cat('in', { kind: 'INCOME', sortOrder: 1 }),
  ];

  test('cha theo sortOrder, con thụt dưới cha, bỏ danh mục ẩn và khác kind', () => {
    const tree = buildCategoryTree(categories, 'EXPENSE');
    expect(tree.map((n) => n.parent.id)).toEqual(['a', 'b']);
    expect(tree[0].children.map((c) => c.id)).toEqual(['a1', 'a2']);
    expect(tree[1].children).toEqual([]);
  });

  test('includeHidden giữ cả danh mục ẩn', () => {
    const tree = buildCategoryTree(categories, 'EXPENSE', { includeHidden: true });
    expect(tree.map((n) => n.parent.id)).toEqual(['a', 'b', 'h']);
    expect(tree[0].children.map((c) => c.id)).toEqual(['a1', 'a2', 'a3']);
    expect(tree[2].children.map((c) => c.id)).toEqual(['h1']);
  });

  test('bằng sortOrder thì theo createdAt tăng dần; kind INCOME tách riêng', () => {
    const tie = [
      cat('x', { createdAt: '2026-12-02T00:00:00.000Z' }),
      cat('y', { createdAt: '2026-12-01T00:00:00.000Z' }),
    ];
    expect(buildCategoryTree(tie, 'EXPENSE').map((n) => n.parent.id)).toEqual(['y', 'x']);
    expect(buildCategoryTree(categories, 'INCOME').map((n) => n.parent.id)).toEqual(['in']);
  });
});

describe('rollupCategoryIdToParent / matchesCategoryOrChildren (BR-43, AC5)', () => {
  const categories = [cat('cha'), cat('con', { parentId: 'cha' }), cat('khac2')];

  test('danh mục con → cha; cấp 1 hoặc mã lạ → chính nó', () => {
    expect(rollupCategoryIdToParent('con', categories)).toBe('cha');
    expect(rollupCategoryIdToParent('cha', categories)).toBe('cha');
    expect(rollupCategoryIdToParent('lạ', categories)).toBe('lạ');
  });

  test('xem chi tiết cha gồm giao dịch của cha và con; không gồm danh mục khác hay null', () => {
    expect(matchesCategoryOrChildren('cha', 'cha', categories)).toBe(true);
    expect(matchesCategoryOrChildren('con', 'cha', categories)).toBe(true);
    expect(matchesCategoryOrChildren('khac2', 'cha', categories)).toBe(false);
    expect(matchesCategoryOrChildren(null, 'cha', categories)).toBe(false);
    // Xem chi tiết con chỉ gồm chính con.
    expect(matchesCategoryOrChildren('cha', 'con', categories)).toBe(false);
  });
});

describe('resolveCategoryMeta', () => {
  test('ưu tiên danh mục truyền vào (tên/màu tuỳ biến)', () => {
    const custom = cat('uuid-1', { name: 'Cà phê', iconKey: 'bolt', colorKey: 'primary', parentId: 'an_uong' });
    expect(resolveCategoryMeta('uuid-1', [custom])).toEqual({
      id: 'uuid-1', name: 'Cà phê', iconKey: 'bolt', colorKey: 'primary', parentId: 'an_uong', isSystem: false, hidden: false,
    });
  });

  test('không truyền categories: dùng 7 danh mục hệ thống', () => {
    expect(resolveCategoryMeta('an_uong')).toMatchObject({ id: 'an_uong', name: 'Ăn uống', isSystem: true });
    expect(resolveCategoryMeta('thu_nhap')).toMatchObject({ id: 'thu_nhap', name: 'Thu nhập', colorKey: 'success' });
  });

  test('null hoặc mã lạ rơi về khac', () => {
    expect(resolveCategoryMeta(null).id).toBe('khac');
    expect(resolveCategoryMeta('ma-la', [cat('x')]).id).toBe('khac');
  });
});

describe('isPristineSystemCategories', () => {
  test('đúng 7 bản seed → true (bỏ qua mốc thời gian)', () => {
    expect(isPristineSystemCategories(SYSTEM_CATEGORIES.map((c) => ({ ...c, updatedAt: 'khác' })))).toBe(true);
  });

  test('có danh mục tự tạo, đổi tên, ẩn, đổi thứ tự hoặc thiếu mã → false', () => {
    expect(isPristineSystemCategories([...SYSTEM_CATEGORIES, cat('x')])).toBe(false);
    expect(isPristineSystemCategories(SYSTEM_CATEGORIES.map((c) => (c.id === 'khac' ? { ...c, name: 'Linh tinh' } : c)))).toBe(false);
    expect(isPristineSystemCategories(SYSTEM_CATEGORIES.map((c) => (c.id === 'khac' ? { ...c, hidden: true } : c)))).toBe(false);
    expect(isPristineSystemCategories(SYSTEM_CATEGORIES.map((c) => (c.id === 'khac' ? { ...c, sortOrder: 9 } : c)))).toBe(false);
    expect(isPristineSystemCategories(SYSTEM_CATEGORIES.slice(1))).toBe(false);
  });
});
