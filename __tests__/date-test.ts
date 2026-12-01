import {
  addDays,
  daysInMonth,
  formatDayHeader,
  formatDateRange,
  formatFullDate,
  formatRecordedAt,
  monthOf,
  monthRange,
  nextMidnight,
  toLocalDate,
  weekRange,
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

describe('formatRecordedAt (US06 AC1)', () => {
  // Giờ dựng theo giờ địa phương để kết quả không phụ thuộc múi giờ máy chạy test.
  const local = (y: number, m: number, d: number, h: number, min: number) =>
    new Date(y, m - 1, d, h, min).toISOString();

  test('Thứ Sáu 20/11 lúc 12:05', () => {
    expect(formatRecordedAt(local(2026, 11, 20, 12, 5), '2026-11-20')).toBe('Ghi lúc 12:05, Thứ Sáu 20/11');
  });

  test('Chủ Nhật 22/11', () => {
    expect(formatRecordedAt(local(2026, 11, 22, 18, 30), '2026-11-22')).toBe('Ghi lúc 18:30, Chủ Nhật 22/11');
  });

  test('giờ và phút một chữ số được thêm số 0', () => {
    expect(formatRecordedAt(local(2026, 11, 23, 9, 5), '2026-11-23')).toBe('Ghi lúc 09:05, Thứ Hai 23/11');
  });

  test('thiếu date thì lấy ngày địa phương của createdAt', () => {
    expect(formatRecordedAt(local(2026, 11, 20, 0, 0))).toBe('Ghi lúc 00:00, Thứ Sáu 20/11');
  });

  test('dùng date đã lưu cho thứ và ngày, không suy từ createdAt', () => {
    expect(formatRecordedAt(local(2026, 11, 21, 7, 45), '2026-11-20')).toBe('Ghi lúc 07:45, Thứ Sáu 20/11');
  });

  test('chuỗi ISO có offset +07:00 hiển thị đúng giờ địa phương khi TZ = Asia/Ho_Chi_Minh', () => {
    const offsetMinutes = new Date('2026-11-20T12:05:00+07:00').getTimezoneOffset();
    if (offsetMinutes !== -420) return; // Chỉ kiểm khi máy chạy theo giờ Việt Nam.
    expect(formatRecordedAt('2026-11-20T12:05:00+07:00', '2026-11-20')).toBe('Ghi lúc 12:05, Thứ Sáu 20/11');
  });
});

describe('weekRange (Thứ Hai → Chủ Nhật, BR-05)', () => {
  test.each([
    ['2026-11-19', '2026-11-16', '2026-11-22'], // Thứ Năm (TC19)
    ['2026-11-22', '2026-11-16', '2026-11-22'], // Chủ Nhật thuộc tuần kết thúc hôm đó
    ['2026-11-16', '2026-11-16', '2026-11-22'], // Thứ Hai
    ['2026-11-30', '2026-11-30', '2026-12-06'], // qua tháng
    ['2026-12-31', '2026-12-28', '2027-01-03'], // qua năm
    ['2027-01-01', '2026-12-28', '2027-01-03'],
  ] as const)('tuần chứa %s là %s → %s', (today, from, to) => {
    expect(weekRange(today)).toEqual({ from, to });
  });
});

describe('monthRange', () => {
  test.each([
    ['2026-11-19', '2026-11-01', '2026-11-30'],
    ['2026-12-05', '2026-12-01', '2026-12-31'],
    ['2027-02-10', '2027-02-01', '2027-02-28'],
    ['2028-02-29', '2028-02-01', '2028-02-29'],
    ['2026-11-01', '2026-11-01', '2026-11-30'],
  ] as const)('tháng chứa %s là %s → %s', (today, from, to) => {
    expect(monthRange(today)).toEqual({ from, to });
  });
});

test('formatDateRange hiển thị dd/mm – dd/mm với dấu en-dash', () => {
  expect(formatDateRange({ from: '2026-11-01', to: '2026-11-30' })).toBe('01/11 \u2013 30/11');
  expect(formatDateRange({ from: '2026-11-16', to: '2026-11-22' })).toBe('16/11 \u2013 22/11');
  expect(formatDateRange({ from: '2026-12-28', to: '2027-01-03' })).toBe('28/12 \u2013 03/01');
});
