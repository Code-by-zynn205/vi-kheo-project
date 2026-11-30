import { applyAmountKey, canSaveAmount, clampNote } from '@/logic/amountInput';

test.each([
  [3, '5', 35],
  [35, '000', 35_000],
  [350, 'back', 35],
  [0, '0', 0],
  [0, '000', 0],
  [0, 'back', 0],
] as const)('bấm phím %s / %s cho giá trị %i', (current, key, value) => {
  expect(applyAmountKey(current, key)).toEqual({ value });
});

test('TC12: chỉ cho phép lưu số nguyên VND nằm trong khoảng hợp lệ', () => {
  expect(canSaveAmount(0)).toBe(false);
  expect(canSaveAmount(1)).toBe(true);
  expect(canSaveAmount(99_999_999)).toBe(true);
  expect(canSaveAmount(100_000_000)).toBe(false);
  expect(canSaveAmount(1.5)).toBe(false);
});

test('TC13: vượt 99.999.999đ giữ số tiền cũ và báo ERR_AMOUNT_MAX', () => {
  expect(applyAmountKey(10_000_000, '0')).toEqual({
    value: 10_000_000, error: 'ERR_AMOUNT_MAX',
  });
  expect(applyAmountKey(99_999_999, '1')).toEqual({
    value: 99_999_999, error: 'ERR_AMOUNT_MAX',
  });
  expect(applyAmountKey(9_999_999, '000')).toEqual({
    value: 9_999_999, error: 'ERR_AMOUNT_MAX',
  });
  expect(applyAmountKey(9_999_999, '9')).toEqual({ value: 99_999_999 });
});

test('TC15: giới hạn ghi chú 150 ký tự xuống 100 ký tự', () => {
  expect(clampNote('a'.repeat(150))).toBe('a'.repeat(100));
  expect(clampNote('Cơm trưa')).toBe('Cơm trưa');
});

test('cắt ghi chú theo ký tự Unicode để khớp độ dài SQLite', () => {
  expect(clampNote('a'.repeat(99) + '🙂b')).toBe('a'.repeat(99) + '🙂');
});
