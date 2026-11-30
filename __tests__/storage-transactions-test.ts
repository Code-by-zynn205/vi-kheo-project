import type { Transaction } from '@/types';
import { initStorage } from '@/storage/db';
import { listTransactions, saveTransaction } from '@/storage/transactions';
import { makeTestDb } from './helpers/sqljsDb';

const today = '2026-11-20';
const listToday = () => listTransactions(today, today);

function expense(id: string, time: string, patch: Partial<Transaction> = {}): Transaction {
  return {
    id,
    type: 'EXPENSE',
    amount: 20_000,
    categoryId: 'an_uong',
    date: today,
    createdAt: `${today}T${time}:00.000Z`,
    updatedAt: `${today}T${time}:00.000Z`,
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

test('đọc theo ngày và sắp xếp createdAt giảm dần, giao dịch cùng giờ thì ghi sau lên trước', async () => {
  const first = expense('first', '08:00');
  const lunch = expense('lunch', '12:05');
  const dinner = expense('dinner', '18:30');
  const last = expense('last', '18:30');
  await saveTransaction(first);
  await saveTransaction(lunch);
  await saveTransaction(dinner);
  await saveTransaction(last);
  await saveTransaction(expense('tomorrow', '08:00', { date: '2026-11-21' }));

  expect(await listToday()).toStrictEqual([last, dinner, lunch, first]);
  expect((await listTransactions(today, '2026-11-21')).map(({ id }) => id)).toContain('tomorrow');
});

test('lọc khoản đã xóa mềm trong SQLite', async () => {
  const active = expense('active', '08:00');
  await saveTransaction(active);
  await saveTransaction(expense('deleted', '09:00', { deletedAt: '2026-11-20T09:15:00.000Z' }));
  expect(await listToday()).toStrictEqual([active]);
});

test('đọc lại đủ trường, kể cả ký tự đặc biệt và danh mục null', async () => {
  const income = expense('income', '08:00', {
    type: 'INCOME', categoryId: null, note: "Tiền dạy O'Neil?",
  });
  await saveTransaction(income);
  expect(await listToday()).toStrictEqual([income]);
});

test('EC-11: ID trùng bị SQLite từ chối và bản ghi gốc còn nguyên', async () => {
  const first = expense('same', '08:00');
  await saveTransaction(first);
  await expect(saveTransaction(expense('same', '09:00'))).rejects.toThrow('UNIQUE constraint failed');
  expect(await listToday()).toStrictEqual([first]);
});

test('EC-13: SQLite từ chối số tiền 0 và không tạo bản ghi dở', async () => {
  await expect(saveTransaction(expense('invalid', '08:00', { amount: 0 })))
    .rejects.toThrow('CHECK constraint failed');
  expect(await db.getFirstAsync('SELECT count(*) AS count FROM transactions')).toEqual({ count: 0 });
});

test('khoản tiền lẻ bị từ chối tại lớp lưu trữ', async () => {
  await expect(saveTransaction(expense('fractional', '08:00', { amount: 1.5 })))
    .rejects.toThrow();
  expect(await listToday()).toEqual([]);
});
