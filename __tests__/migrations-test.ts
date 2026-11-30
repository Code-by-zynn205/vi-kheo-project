import { getDb, initStorage } from '@/storage/db';
import { migrate } from '@/storage/migrations';
import { makeTestDb } from './helpers/sqljsDb';

let db: Awaited<ReturnType<typeof makeTestDb>>;

beforeEach(async () => {
  db = await makeTestDb();
});

afterEach(() => db.close());

test('migration v1 tạo đủ bảng, chỉ mục ngày và nâng user_version từ 0 lên 1', async () => {
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 0 });
  await initStorage(db);
  expect(getDb()).toBe(db);
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 1 });
  expect(await db.getAllAsync(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
  )).toEqual([
    { name: 'app_meta' },
    { name: 'monthly_budgets' },
    { name: 'settings' },
    { name: 'transactions' },
  ]);
  expect(await db.getAllAsync('PRAGMA index_info(idx_transactions_date)')).toEqual([
    expect.objectContaining({ name: 'date' }),
  ]);
});

test('migration chạy lại và gọi đồng thời giữ nguyên dữ liệu v1', async () => {
  await Promise.all([migrate(db), migrate(db)]);
  await db.runAsync('INSERT INTO app_meta VALUES (1, ?, ?)', ['install-1', '2026-11-26']);
  await migrate(db);
  expect(await db.getFirstAsync('SELECT * FROM app_meta')).toEqual({
    id: 1, install_id: 'install-1', first_open_date: '2026-11-26',
  });
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 1 });
});

test('migration thất bại khôi phục các bảng và user_version trước transaction', async () => {
  await db.execAsync('CREATE TABLE transactions (id TEXT PRIMARY KEY)');

  await expect(migrate(db)).rejects.toThrow('no such column: date');
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 0 });
  expect(await db.getAllAsync(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
  )).toEqual([{ name: 'transactions' }]);
});

test('khởi tạo thất bại giữ kết nối hiện tại và cho phép thử lại', async () => {
  await initStorage(db);
  const next = await makeTestDb();
  try {
    await next.execAsync('CREATE TABLE transactions (id TEXT PRIMARY KEY)');
    await expect(initStorage(next)).rejects.toThrow('no such column: date');
    expect(getDb()).toBe(db);

    await next.execAsync('DROP TABLE transactions');
    await initStorage(next);
    expect(getDb()).toBe(next);
  } finally {
    next.close();
  }
});

test.each([
  ['loại giao dịch viết thường', 'INSERT INTO transactions VALUES (?, ?, ?, NULL, NULL, ?, ?, ?, NULL)',
    ['bad', 'expense', 1, '2026-11-20', 'x', 'x']],
  ['ghi chú dài hơn 100 ký tự', 'INSERT INTO transactions VALUES (?, ?, ?, NULL, ?, ?, ?, ?, NULL)',
    ['bad', 'EXPENSE', 1, 'a'.repeat(101), '2026-11-20', 'x', 'x']],
  ['khoản chi vượt mức', 'INSERT INTO transactions VALUES (?, ?, ?, NULL, NULL, ?, ?, ?, NULL)',
    ['bad', 'EXPENSE', 100_000_000, '2026-11-20', 'x', 'x']],
  ['ngân sách bằng 0', 'INSERT INTO monthly_budgets VALUES (?, ?, ?, ?, ?)',
    ['2026-11', 0, 'MANUAL', 'x', 'x']],
  ['id cài đặt khác 1', 'INSERT INTO settings (id) VALUES (?)', [2]],
  ['id thông tin cài đặt khác 1', 'INSERT INTO app_meta VALUES (?, ?, ?)', [2, 'id', '2026-11-20']],
] as const)('SQLite từ chối %s bằng CHECK', async (_name, source, params) => {
  await migrate(db);
  await expect(db.runAsync(source, params)).rejects.toThrow('CHECK constraint failed');
});
