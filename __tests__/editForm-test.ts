import { isEdited, type EditableTransactionFields } from '@/logic/editForm';

const original: EditableTransactionFields = { amount: 30_000, categoryId: 'an_uong', note: 'cơm' };

describe('isEdited (US06 AC1, Review Focus #5)', () => {
  test('giống hệt bản gốc → false', () => {
    expect(isEdited(original, { ...original })).toBe(false);
  });

  test('đổi số tiền → true', () => {
    expect(isEdited(original, { ...original, amount: 35_000 })).toBe(true);
  });

  test('đổi danh mục → true', () => {
    expect(isEdited(original, { ...original, categoryId: 'di_chuyen' })).toBe(true);
  });

  test('đổi ghi chú → true', () => {
    expect(isEdited(original, { ...original, note: 'phở' })).toBe(true);
  });

  test('xoá hết ghi chú đang có → true', () => {
    expect(isEdited(original, { ...original, note: '' })).toBe(true);
  });

  test('thêm ghi chú vào khoản chưa có → true', () => {
    expect(
      isEdited({ amount: 30_000, categoryId: 'an_uong' }, { amount: 30_000, categoryId: 'an_uong', note: 'cơm' }),
    ).toBe(true);
  });

  test('đổi rồi đổi lại về giá trị gốc → false', () => {
    const changed = { ...original, amount: 35_000, note: 'phở' };
    expect(isEdited(original, changed)).toBe(true);
    expect(isEdited(original, { ...changed, amount: 30_000, note: 'cơm' })).toBe(false);
  });

  test('"cơm " so với "cơm" → false (dấu cách thừa cuối bị bỏ)', () => {
    expect(isEdited(original, { ...original, note: 'cơm ' })).toBe(false);
    expect(isEdited({ ...original, note: 'cơm ' }, original)).toBe(false);
  });

  test('dấu cách thừa đầu ghi chú cũng bị bỏ', () => {
    expect(isEdited(original, { ...original, note: '  cơm' })).toBe(false);
  });

  test.each([[undefined], [''], ['   ']])('ghi chú gốc không có và bản nháp là %p → false', (note) => {
    const base: EditableTransactionFields = { amount: 30_000, categoryId: 'an_uong' };
    expect(isEdited(base, { ...base, note })).toBe(false);
    expect(isEdited({ ...base, note }, base)).toBe(false);
  });

  test('khoản thu: categoryId null giữ nguyên → false, đổi số tiền → true', () => {
    const income: EditableTransactionFields = { amount: 1_200_000, categoryId: null };
    expect(isEdited(income, { ...income })).toBe(false);
    expect(isEdited(income, { ...income, amount: 1_300_000 })).toBe(true);
  });

  test('ghi chú dài hơn 100 ký tự được cắt như lúc lưu, nên không tính là đổi', () => {
    const long = 'a'.repeat(100);
    expect(isEdited({ ...original, note: long }, { ...original, note: `${long}bcd` })).toBe(false);
  });
});
