import { getDb, initStorage } from '@/storage/db';
import { CURRENT_SCHEMA_VERSION, migrate } from '@/storage/migrations';
import { makeTestDb } from './helpers/sqljsDb';

let db: Awaited<ReturnType<typeof makeTestDb>>;

beforeEach(async () => {
  db = await makeTestDb();
});

afterEach(() => db.close());

test('migration v1 tạo đủ bảng, chỉ mục ngày và nâng user_version từ 0 lên 4', async () => {
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 0 });
  await initStorage(db);
  expect(getDb()).toBe(db);
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
  expect(CURRENT_SCHEMA_VERSION).toBe(4);
  expect(await db.getAllAsync(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
  )).toEqual([
    { name: 'app_meta' },
    { name: 'backup_records' },
    { name: 'monthly_budgets' },
    { name: 'settings' },
    { name: 'tags' },
    { name: 'transaction_tags' },
    { name: 'transactions' },
  ]);
  expect(await db.getAllAsync('PRAGMA index_info(idx_transactions_date)')).toEqual([
    expect.objectContaining({ name: 'date' }),
  ]);
  expect(await db.getAllAsync('PRAGMA index_info(idx_transaction_tags_tag)')).toEqual([
    expect.objectContaining({ name: 'tag_id' }),
  ]);
});

test('migration chạy lại và gọi đồng thời giữ nguyên dữ liệu v1', async () => {
  await Promise.all([migrate(db), migrate(db)]);
  await db.runAsync('INSERT INTO app_meta VALUES (1, ?, ?)', ['install-1', '2026-11-26']);
  await migrate(db);
  expect(await db.getFirstAsync('SELECT * FROM app_meta')).toEqual({
    id: 1, install_id: 'install-1', first_open_date: '2026-11-26',
  });
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 4 });
});

test('migration v2/v3: DB v1 có dữ liệu được nâng lên v4, giữ nguyên 100% dữ liệu và thêm cột mời nhắc', async () => {
  // Dựng DB đúng schema v1 (chưa có reminder_invite_shown_at) kèm dữ liệu thật.
  await db.execAsync(`
    CREATE TABLE transactions (
      id TEXT PRIMARY KEY, type TEXT NOT NULL CHECK (type IN ('EXPENSE', 'INCOME')),
      amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999), category_id TEXT,
      note TEXT CHECK (note IS NULL OR length(note) <= 100), date TEXT NOT NULL,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
    );
    CREATE TABLE monthly_budgets (
      month TEXT PRIMARY KEY, amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999),
      source TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE settings (
      id INTEGER PRIMARY KEY CHECK (id = 1), reminder_enabled INTEGER NOT NULL DEFAULT 0,
      reminder_time TEXT NOT NULL DEFAULT '21:00', week_starts_on TEXT NOT NULL DEFAULT 'MONDAY',
      onboarding_done_at TEXT
    );
    CREATE TABLE app_meta (
      id INTEGER PRIMARY KEY CHECK (id = 1), install_id TEXT NOT NULL, first_open_date TEXT NOT NULL
    );
    CREATE INDEX idx_transactions_date ON transactions(date);
    PRAGMA user_version = 1;
  `);
  await db.runAsync('INSERT INTO transactions VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)',
    ['t1', 'EXPENSE', 35000, 'an_uong', 'phở', '2026-11-26', 'c1', 'u1']);
  await db.runAsync('INSERT INTO transactions VALUES (?, ?, ?, NULL, NULL, ?, ?, ?, ?)',
    ['t2', 'INCOME', 500000, '2026-11-25', 'c2', 'u2', 'd2']);
  await db.runAsync('INSERT INTO monthly_budgets VALUES (?, ?, ?, ?, ?)',
    ['2026-11', 3000000, 'MANUAL', 'c3', 'u3']);
  await db.runAsync(
    'INSERT INTO settings (id, reminder_enabled, reminder_time, onboarding_done_at) VALUES (1, 1, ?, ?)',
    ['20:30', '2026-11-20T01:00:00.000Z']);
  await db.runAsync('INSERT INTO app_meta VALUES (1, ?, ?)', ['install-1', '2026-11-20']);
  const snapshot = async () => ({
    transactions: await db.getAllAsync('SELECT * FROM transactions ORDER BY id'),
    budgets: await db.getAllAsync('SELECT * FROM monthly_budgets'),
    appMeta: await db.getAllAsync('SELECT * FROM app_meta'),
  });
  const before = await snapshot();
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 1 });

  await migrate(db);

  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 4 });
  expect(await snapshot()).toEqual(before);
  expect(await db.getAllAsync('SELECT * FROM backup_records')).toEqual([]);
  expect(await db.getFirstAsync('SELECT * FROM settings')).toEqual({
    id: 1, reminder_enabled: 1, reminder_time: '20:30', week_starts_on: 'MONDAY',
    onboarding_done_at: '2026-11-20T01:00:00.000Z', reminder_invite_shown_at: null,
  });
  expect(await db.getAllAsync('PRAGMA index_info(idx_transactions_date)')).toEqual([
    expect.objectContaining({ name: 'date' }),
  ]);

  // Chạy lại trên DB đã v3 không lỗi (ALTER/CREATE không chạy lần hai) và không đổi dữ liệu.
  await migrate(db);
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 4 });
  expect(await snapshot()).toEqual(before);
});

test('migration v1 → v2 thất bại hoàn tác và giữ user_version = 1', async () => {
  await db.execAsync(`
    CREATE TABLE settings (id INTEGER PRIMARY KEY, reminder_invite_shown_at TEXT);
    PRAGMA user_version = 1;
  `);
  await expect(migrate(db)).rejects.toThrow('duplicate column name');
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

test('US24: DB v3 có dữ liệu được nâng lên v4, thêm tags/transaction_tags rỗng và giữ nguyên dữ liệu cũ', async () => {
  await migrate(db);
  await db.execAsync('DROP TABLE tags; DROP TABLE transaction_tags; PRAGMA user_version = 3;');
  await db.runAsync('INSERT INTO transactions VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)',
    ['t1', 'EXPENSE', 35000, 'an_uong', 'phở', '2026-11-26', 'c1', 'u1']);
  const before = await db.getAllAsync('SELECT * FROM transactions');

  await migrate(db);

  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 4 });
  expect(await db.getAllAsync('SELECT * FROM transactions')).toEqual(before);
  expect(await db.getAllAsync('SELECT * FROM tags')).toEqual([]);
  expect(await db.getAllAsync('SELECT * FROM transaction_tags')).toEqual([]);

  await migrate(db); // chạy lại trên v4 không lỗi
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 4 });
});

test.each([
  ['tên nhãn rỗng', 'INSERT INTO tags VALUES (?, ?, ?, ?, ?)', ['g1', '', 'x', 'primary', 'c']],
  ['tên nhãn dài hơn 20 ký tự', 'INSERT INTO tags VALUES (?, ?, ?, ?, ?)', ['g1', 'a'.repeat(21), 'x', 'primary', 'c']],
] as const)('US24: SQLite từ chối %s bằng CHECK', async (_name, source, params) => {
  await migrate(db);
  await expect(db.runAsync(source, params)).rejects.toThrow('CHECK constraint failed');
});

test('US24: normalized_name UNIQUE và PRIMARY KEY (transaction_id, tag_id) chặn trùng', async () => {
  await migrate(db);
  await db.runAsync('INSERT INTO tags VALUES (?, ?, ?, ?, ?)', ['g1', 'Đồ Án', 'do an', 'primary', 'c']);
  await expect(db.runAsync('INSERT INTO tags VALUES (?, ?, ?, ?, ?)', ['g2', 'do an', 'do an', 'khac', 'c']))
    .rejects.toThrow('UNIQUE constraint failed');
  await db.runAsync('INSERT INTO transaction_tags VALUES (?, ?)', ['t1', 'g1']);
  await expect(db.runAsync('INSERT INTO transaction_tags VALUES (?, ?)', ['t1', 'g1']))
    .rejects.toThrow('UNIQUE constraint failed');
});
