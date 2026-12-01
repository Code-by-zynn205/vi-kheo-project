import { isDeleteConfirmValid } from '@/logic/deleteConfirm';

test('D1 (AC4): chuỗi sai, thiếu, chữ thường hoặc đặt dấu sai vị trí không hợp lệ', () => {
  for (const input of ['', '   ', 'xoa', 'xoá', 'XO', 'XÓA', 'XOÁ thêm']) {
    expect(isDeleteConfirmValid(input)).toBe(false);
  }
});

test('D2 (AC5): XOÁ / XOA hợp lệ, bỏ khoảng trắng đầu cuối và chấp nhận dạng NFD', () => {
  for (const input of ['XOÁ', '  XOÁ  ', 'XOA', '  XOA  ', 'XOA\u0301']) {
    expect(isDeleteConfirmValid(input)).toBe(true);
  }
});
