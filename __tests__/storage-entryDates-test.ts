import type { Transaction } from '@/types';
import { initStorage } from '@/storage/db';
import { listEntryDates, saveTransaction } from '@/storage/transactions';
import { makeTestDb } from './helpers/sqljsDb';

function tx(id: string, date: string, patch: Partial<Transaction> = {}): Transaction {
  return {
    id,
    type: 'EXPENSE',
    amount: 20_000,
    categoryId: 'an_uong',
    date,
    createdAt: `${date}T08:00:00.000Z`,
    updatedAt: `${date}T08:00:00.000Z`,
    deletedAt: null,
    ...patch,
  };
}

let db: Awaited<ReturnType<typeof makeTestDb>>;

beforeEach(async () => {
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => db.close());

test('T5/AC6: trả ngày duy nhất tăng dần, tính cả khoản thu, bỏ khoản đã xoá mềm', async () => {
  await saveTransaction(tx('a', '2026-12-04'));
  await saveTransaction(tx('b', '2026-12-04', { amount: 35_000 }));
  await saveTransaction(tx('c', '2026-12-05', { type: 'INCOME', categoryId: null }));
  await saveTransaction(tx('d', '2026-12-08', { deletedAt: '2026-12-08T09:00:00.000Z' }));

  await expect(listEntryDates('2026-12-04', '2026-12-10')).resolves.toEqual(['2026-12-04', '2026-12-05']);
});

test('bỏ ngày ngoài khoảng [fromDate, toDate], giữ cả hai đầu mút', async () => {
  await saveTransaction(tx('before', '2026-12-03'));
  await saveTransaction(tx('from', '2026-12-04'));
  await saveTransaction(tx('to', '2026-12-10'));
  await saveTransaction(tx('after', '2026-12-11'));

  await expect(listEntryDates('2026-12-04', '2026-12-10')).resolves.toEqual(['2026-12-04', '2026-12-10']);
});

test('ngày chỉ có khoản đã xoá thì không xuất hiện; không có dữ liệu → mảng rỗng', async () => {
  await expect(listEntryDates('2026-12-04', '2026-12-10')).resolves.toEqual([]);
  await saveTransaction(tx('x', '2026-12-06', { deletedAt: '2026-12-06T10:00:00.000Z' }));
  await expect(listEntryDates('2026-12-04', '2026-12-10')).resolves.toEqual([]);
});

test('BR-126: kết quả chỉ là chuỗi ngày, không kèm số tiền hay danh mục', async () => {
  await saveTransaction(tx('a', '2026-12-04'));
  const result = await listEntryDates('2026-12-04', '2026-12-04');
  expect(result).toEqual(['2026-12-04']);
  expect(typeof result[0]).toBe('string');
});
