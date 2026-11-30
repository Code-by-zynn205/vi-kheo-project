import { loadTodayData } from '@/logic/loadTodayData';
import type { Transaction } from '@/types';

const today = '2026-11-20';

function expense(id: string, amount: number, time: string): Transaction {
  const timestamp = `${today}T${time}:00.000Z`;
  return {
    id,
    type: 'EXPENSE',
    amount,
    categoryId: 'an_uong',
    date: today,
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: null,
  };
}

test('đọc đúng ngày, giữ thứ tự các bản ghi cùng giờ, đưa khoản mới nhất lên trước', async () => {
  const morning = expense('morning', 12_000, '08:00');
  const firstAtNight = expense('first-night', 5_000, '18:30');
  const lastAtNight = expense('last-night', 30_000, '18:30');
  const items = [morning, lastAtNight, firstAtNight];
  const list = jest.fn(async (_from: string, _to: string) => items);

  expect(await loadTodayData(list, today)).toEqual({
    status: 'ok', items: [lastAtNight, firstAtNight, morning], totalExpense: 47_000,
  });
  expect(list).toHaveBeenCalledWith(today, today);
  expect(items).toEqual([morning, lastAtNight, firstAtNight]);
});

test('dữ liệu trống là kết quả đọc thành công với tổng 0đ', async () => {
  expect(await loadTodayData(async () => [], today))
    .toEqual({ status: 'ok', items: [], totalExpense: 0 });
});

test('chuyển lỗi đọc thành trạng thái error cho giao diện xử lý', async () => {
  const list = async () => { throw new Error('Lỗi đọc SQLite'); };
  expect(await loadTodayData(list, today)).toEqual({ status: 'error' });
});
