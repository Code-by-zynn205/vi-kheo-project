import { sumByType } from '@/logic/sums';
import type { Transaction } from '@/types';

const today = '2026-11-20';

function transaction(id: string, amount: number, patch: Partial<Transaction> = {}): Transaction {
  return {
    id,
    type: 'EXPENSE',
    amount,
    categoryId: 'an_uong',
    date: today,
    createdAt: '2026-11-20T08:00:00.000Z',
    updatedAt: '2026-11-20T08:00:00.000Z',
    deletedAt: null,
    ...patch,
  };
}

const items: readonly Transaction[] = [
  transaction('1', 12_000), transaction('2', 5_000), transaction('3', 30_000),
  transaction('income', 1_200_000, { type: 'INCOME', categoryId: null }),
  transaction('deleted', 40_000, { deletedAt: '2026-11-20T10:00:00.000Z' }),
  transaction('yesterday', 15_000, { date: '2026-11-19' }),
  transaction('tomorrow', 16_000, { date: '2026-11-21' }),
];

test('tổng theo loại, ngày và trạng thái xóa của giao dịch', () => {
  expect(sumByType(items, 'EXPENSE', today, today)).toBe(47_000);
  expect(sumByType(items, 'INCOME', today, today)).toBe(1_200_000);
});

test('tính cả hai đầu của khoảng ngày và trả 0 cho danh sách rỗng', () => {
  expect(sumByType(items, 'EXPENSE', '2026-11-19', today)).toBe(62_000);
  expect(sumByType([], 'EXPENSE', today, today)).toBe(0);
});
