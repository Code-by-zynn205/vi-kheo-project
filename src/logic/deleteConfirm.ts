/**
 * BR-129 & Q20: chỉ hợp lệ khi chuỗi sau khi bỏ khoảng trắng đầu/cuối
 * bằng đúng 'XOÁ' (chữ hoa, có dấu ở Á) hoặc 'XOA' (chữ hoa, không dấu).
 * Không nhận chữ thường ('xoa', 'xoá') hoặc đặt dấu sai vị trí ('XÓA').
 */
export function isDeleteConfirmValid(input: string): boolean {
  const normalized = input.trim().normalize('NFC');
  return normalized === 'XOÁ' || normalized === 'XOA';
}
