import {
  addDays,
  daysInMonth,
  formatDayHeader,
  formatFullDate,
  monthOf,
  nextMidnight,
  toLocalDate,
} from '@/utils/date';

test('lấy ngày giờ địa phương ngay trước và sau nửa đêm', () => {
  expect(toLocalDate(new Date(2026, 10, 20, 23, 59))).toBe('2026-11-20');
  expect(toLocalDate(new Date(2026, 0, 2, 0, 0, 1))).toBe('2026-01-02');
});

test('cộng ngày qua ranh giới tháng hoặc năm theo cả hai hướng', () => {
  expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
  expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
});

test.each([
  ['2026-11', 30],
  ['2027-02', 28],
  ['2028-02', 29],
  ['2026-12', 31],
] as const)('tháng %s có %i ngày', (month, count) => {
  expect(daysInMonth(month)).toBe(count);
});

test('lấy năm và tháng từ ngày ISO địa phương', () => {
  expect(monthOf('2026-11-20')).toBe('2026-11');
});

test.each([
  ['2026-11-20', 'Thứ Sáu, 20/11'],
  ['2026-11-22', 'Chủ Nhật, 22/11'],
  ['2026-01-05', 'Thứ Hai, 05/01'],
] as const)('hiển thị tiêu đề cho ngày %s', (date, header) => {
  expect(formatDayHeader(date)).toBe(header);
});

test('tìm nửa đêm địa phương kế tiếp mà không đổi thời điểm đầu vào', () => {
  const now = new Date(2026, 10, 20, 23, 59);
  expect(nextMidnight(now)).toEqual(new Date(2026, 10, 21, 0, 0));
  expect(now).toEqual(new Date(2026, 10, 20, 23, 59));
});

test('formatFullDate đổi YYYY-MM-DD sang dd/mm/yyyy', () => {
  expect(formatFullDate('2026-12-04')).toBe('04/12/2026');
  expect(formatFullDate('2026-11-28')).toBe('28/11/2026');
});
