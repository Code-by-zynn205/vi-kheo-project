import { CATEGORIES, DEFAULT_EXPENSE_CATEGORY } from '@/logic/categories';
import { createTransaction } from '@/logic/createTransaction';

const now = new Date(2026, 10, 21, 0, 0, 1);
const newId = () => 'transaction-1';
const expense = { type: 'EXPENSE', amount: 20_000 } as const;

test('sáu danh mục chi khớp thứ tự và tên ở danh mục hệ thống', () => {
  expect(CATEGORIES.map(({ id, kind, name, iconKey, sortOrder }) =>
    [id, kind, name, iconKey, sortOrder])).toEqual([
    ['an_uong', 'EXPENSE', 'Ăn uống', 'an_uong', 1],
    ['di_chuyen', 'EXPENSE', 'Di chuyển', 'di_chuyen', 2],
    ['nha_tro', 'EXPENSE', 'Nhà trọ & Điện nước', 'nha_tro', 3],
    ['hoc_tap', 'EXPENSE', 'Học tập & Tài liệu', 'hoc_tap', 4],
    ['mua_sam', 'EXPENSE', 'Mua sắm & Sinh hoạt', 'mua_sam', 5],
    ['khac', 'EXPENSE', 'Khác', 'khac', 6],
  ]);
  expect(DEFAULT_EXPENSE_CATEGORY).toBe('an_uong');
});

test('TC14: khoản chi thiếu danh mục mặc định là Ăn uống', () => {
  expect(createTransaction(expense, now, newId).categoryId).toBe('an_uong');
  expect(createTransaction({ ...expense, categoryId: null }, now, newId).categoryId).toBe('an_uong');
  expect(createTransaction({ ...expense, categoryId: 'hoc_tap' }, now, newId).categoryId).toBe('hoc_tap');
});

test('khoản thu dùng danh mục null', () => {
  const item = createTransaction({ type: 'INCOME', amount: 1_200_000, categoryId: 'khac' }, now, newId);
  expect(item).toMatchObject({ type: 'INCOME', categoryId: null, amount: 1_200_000 });
});

test.each([
  ['', undefined],
  ['   \t', undefined],
  ['  cơm  ', 'cơm'],
  [`  ${'a'.repeat(101)}  `, 'a'.repeat(100)],
  [`cơm${' '.repeat(100)}trưa`, 'cơm'],
] as const)('chuẩn hóa ghi chú %p', (note, expected) => {
  expect(createTransaction({ ...expense, note }, now, newId).note).toBe(expected);
});

test('00:00:01: lưu theo ngày mới tại thời điểm bấm và dùng ID được truyền vào', () => {
  const item = createTransaction(expense, now, newId);
  expect(item).toEqual({
    id: 'transaction-1',
    type: 'EXPENSE',
    amount: 20_000,
    categoryId: 'an_uong',
    date: '2026-11-21',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    deletedAt: null,
  });
});
