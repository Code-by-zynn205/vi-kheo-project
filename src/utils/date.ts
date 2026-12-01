const daysOfWeek = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
];

export function toLocalDate(d: Date): string {
  const year = String(d.getFullYear()).padStart(4, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(date: string, n: number): string {
  // Ngày không kèm giờ dùng UTC cho phép tính lịch, tránh ảnh hưởng đổi múi giờ.
  const day = new Date(`${date}T00:00:00.000Z`);
  day.setUTCDate(day.getUTCDate() + n);
  return day.toISOString().slice(0, 10);
}

export function daysInMonth(month: string): number {
  const day = new Date(`${month}-01T00:00:00.000Z`);
  day.setUTCMonth(day.getUTCMonth() + 1, 0);
  return day.getUTCDate();
}

export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** Tháng liền trước của 'YYYY-MM', có xử lý qua năm ('2027-01' → '2026-12'). */
export function previousMonth(month: string): string {
  const first = new Date(`${month}-01T00:00:00.000Z`);
  first.setUTCMonth(first.getUTCMonth() - 1);
  return first.toISOString().slice(0, 7);
}

/** 'YYYY-MM' → 'mm/yyyy'. */
export function formatMonthYear(month: string): string {
  return `${month.slice(5, 7)}/${month.slice(0, 4)}`;
}

export function formatDayHeader(date: string): string {
  const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  return `${daysOfWeek[weekday]}, ${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

// 'YYYY-MM-DD' -> 'dd/mm/yyyy' (US19: "Ngày bắt đầu", "Ngày thứ 7").
export function formatFullDate(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
}

/** "Ghi lúc 12:05, Thứ Sáu 20/11": giờ phút theo giờ địa phương của createdAt, thứ + dd/mm theo date. */
export function formatRecordedAt(createdAt: string, date?: string): string {
  const created = new Date(createdAt);
  const day = date ?? toLocalDate(created);
  const time = `${String(created.getHours()).padStart(2, '0')}:${String(created.getMinutes()).padStart(2, '0')}`;
  const weekday = daysOfWeek[new Date(`${day}T00:00:00.000Z`).getUTCDay()];
  return `Ghi lúc ${time}, ${weekday} ${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

export function nextMidnight(now: Date): Date {
  const midnight = new Date(now.getTime());
  midnight.setHours(24, 0, 0, 0);
  return midnight;
}

export interface DateRange {
  from: string;
  to: string;
}

/** Tuần Thứ Hai → Chủ Nhật chứa `today` (BR-05). Chủ Nhật thuộc tuần kết thúc hôm đó. */
export function weekRange(today: string): DateRange {
  const weekday = new Date(`${today}T00:00:00.000Z`).getUTCDay(); // 0 = Chủ Nhật
  const sinceMonday = (weekday + 6) % 7;
  const from = addDays(today, -sinceMonday);
  return { from, to: addDays(from, 6) };
}

/** Từ ngày 01 đến ngày cuối của tháng chứa `today`. */
export function monthRange(today: string): DateRange {
  const month = monthOf(today);
  return { from: `${month}-01`, to: `${month}-${String(daysInMonth(month)).padStart(2, '0')}` };
}

/** { from, to } → 'dd/mm – dd/mm' (dấu en-dash U+2013 có khoảng trắng hai bên). */
export function formatDateRange(range: DateRange): string {
  const short = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
  return `${short(range.from)} \u2013 ${short(range.to)}`;
}
