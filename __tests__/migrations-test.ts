import { getDb, initStorage } from '@/storage/db';
import { CURRENT_SCHEMA_VERSION, migrate } from '@/storage/migrations';
import { getSettings, updateSettings } from '@/storage/settings';
import { makeTestDb } from './helpers/sqljsDb';

let db: Awaited<ReturnType<typeof makeTestDb>>;

const RULE_INSERT = `INSERT INTO recurring_rules
  (id, type, amount, frequency, interval, start_date, day_of_month, posting_mode, remind_days_before, status,
   created_at, updated_at) VALUES (?, ?, ?, ?, ?, '2026-11-05', ?, ?, ?, ?, 'x', 'x')`;

beforeEach(async () => {
  db = await makeTestDb();
});

afterEach(() => db.close());

test('migration v1 tạo đủ bảng, chỉ mục ngày và nâng user_version từ 0 lên 12', async () => {
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 0 });
  await initStorage(db);
  expect(getDb()).toBe(db);
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
  expect(CURRENT_SCHEMA_VERSION).toBe(13);
  expect(await db.getAllAsync(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
  )).toEqual([
    { name: 'app_meta' },
    { name: 'backup_records' },
    { name: 'categories' },
    { name: 'category_budgets' },
    { name: 'category_merges' },
    { name: 'debt_payments' },
    { name: 'debts' },
    { name: 'goal_contributions' },
    { name: 'monthly_budgets' },
    { name: 'recurring_occurrences' },
    { name: 'recurring_rules' },
    { name: 'savings_goals' },
    { name: 'settings' },
    { name: 'settlements' },
    { name: 'split_expenses' },
    { name: 'split_groups' },
    { name: 'split_members' },
    { name: 'split_shares' },
    { name: 'tags' },
    { name: 'transaction_splits' },
    { name: 'transaction_tags' },
    { name: 'transactions' },
    { name: 'wallets' },
  ]);
  expect(await db.getAllAsync('PRAGMA index_info(idx_transactions_date)')).toEqual([
    expect.objectContaining({ name: 'date' }),
  ]);
  expect(await db.getAllAsync('PRAGMA index_info(idx_transaction_tags_tag)')).toEqual([
    expect.objectContaining({ name: 'tag_id' }),
  ]);
  expect(await db.getAllAsync('PRAGMA index_info(idx_transaction_splits_tx)')).toEqual([
    expect.objectContaining({ name: 'transaction_id' }),
  ]);
  expect(await db.getAllAsync('PRAGMA index_info(idx_transactions_budget_month)')).toEqual([
    expect.objectContaining({ name: 'budget_month' }),
  ]);
  expect(await db.getAllAsync('PRAGMA index_info(idx_categories_kind_sort)')).toEqual([
    expect.objectContaining({ name: 'kind' }),
    expect.objectContaining({ name: 'sort_order' }),
  ]);
});

test('migration chạy lại và gọi đồng thời giữ nguyên dữ liệu v1', async () => {
  await Promise.all([migrate(db), migrate(db)]);
  await db.runAsync('INSERT INTO app_meta VALUES (1, ?, ?)', ['install-1', '2026-11-26']);
  await migrate(db);
  expect(await db.getFirstAsync('SELECT * FROM app_meta')).toEqual({
    id: 1, install_id: 'install-1', first_open_date: '2026-11-26',
  });
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
});

test('migration v2/v3/v4/v5: DB v1 có dữ liệu được nâng lên v6, giữ nguyên 100% dữ liệu và thêm cột mời nhắc', async () => {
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
    transactions: await db.getAllAsync(
      `SELECT id, type, amount, category_id, note, date, created_at, updated_at, deleted_at
       FROM transactions ORDER BY id`,
    ),
    budgets: await db.getAllAsync(
      'SELECT month, amount, source, created_at, updated_at FROM monthly_budgets',
    ),
    appMeta: await db.getAllAsync('SELECT * FROM app_meta'),
  });
  const before = await snapshot();
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 1 });

  await migrate(db);

  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
  expect(await snapshot()).toEqual(before);
  expect(await db.getAllAsync('SELECT * FROM backup_records')).toEqual([]);
  // v4/v5: dữ liệu cũ nhận mặc định tương thích ngược; bảng định kỳ và nhãn rỗng.
  expect(await db.getAllAsync('SELECT id, source, recurring_occurrence_id FROM transactions ORDER BY id')).toEqual([
    { id: 't1', source: 'MANUAL', recurring_occurrence_id: null },
    { id: 't2', source: 'MANUAL', recurring_occurrence_id: null },
  ]);
  expect(await db.getFirstAsync('SELECT reserve_fixed_costs FROM monthly_budgets')).toEqual({ reserve_fixed_costs: 0 });
  expect(await db.getAllAsync('SELECT * FROM recurring_rules')).toEqual([]);
  expect(await db.getAllAsync('SELECT * FROM recurring_occurrences')).toEqual([]);
  expect(await db.getAllAsync('SELECT * FROM tags')).toEqual([]);
  expect(await db.getAllAsync('SELECT * FROM transaction_tags')).toEqual([]);
  expect(await db.getFirstAsync('SELECT * FROM settings')).toEqual({
    id: 1, reminder_enabled: 1, reminder_time: '20:30', week_starts_on: 'MONDAY',
    onboarding_done_at: '2026-11-20T01:00:00.000Z', reminder_invite_shown_at: null,
    budget_mode: 'DAILY_ALLOWANCE', theme_mode: 'SYSTEM', default_wallet_id: 'wallet_default',
    backup_reminder_snoozed_until: null,
  });
  expect(await db.getAllAsync('PRAGMA index_info(idx_transactions_date)')).toEqual([
    expect.objectContaining({ name: 'date' }),
  ]);

  // Chạy lại trên DB đã v6 không lỗi (ALTER/CREATE không chạy lần hai) và không đổi dữ liệu.
  await migrate(db);
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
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
  ['loại giao dịch viết thường', `INSERT INTO transactions
      (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at) VALUES (?, ?, ?, NULL, NULL, ?, ?, ?, NULL)`,
    ['bad', 'expense', 1, '2026-11-20', 'x', 'x']],
  ['ghi chú dài hơn 100 ký tự', `INSERT INTO transactions
      (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, NULL)`,
    ['bad', 'EXPENSE', 1, 'a'.repeat(101), '2026-11-20', 'x', 'x']],
  ['khoản chi vượt mức', `INSERT INTO transactions
      (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at) VALUES (?, ?, ?, NULL, NULL, ?, ?, ?, NULL)`,
    ['bad', 'EXPENSE', 100_000_000, '2026-11-20', 'x', 'x']],
  ['ngân sách bằng 0', `INSERT INTO monthly_budgets (month, amount, source, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)`, ['2026-11', 0, 'MANUAL', 'x', 'x']],
  ['quy tắc định kỳ có số tiền bằng 0', RULE_INSERT, ['r', 'EXPENSE', 0, 'MONTHLY', 1, 5, 'CONFIRM', 0, 'ACTIVE']],
  ['quy tắc định kỳ có chu kỳ lạ', RULE_INSERT, ['r', 'EXPENSE', 1000, 'HOURLY', 1, 5, 'CONFIRM', 0, 'ACTIVE']],
  ['quy tắc định kỳ có khoảng lặp 0', RULE_INSERT, ['r', 'EXPENSE', 1000, 'MONTHLY', 0, 5, 'CONFIRM', 0, 'ACTIVE']],
  ['quy tắc định kỳ có ngày trong tháng 32', RULE_INSERT, ['r', 'EXPENSE', 1000, 'MONTHLY', 1, 32, 'CONFIRM', 0, 'ACTIVE']],
  ['quy tắc định kỳ nhắc trước 8 ngày', RULE_INSERT, ['r', 'EXPENSE', 1000, 'MONTHLY', 1, 5, 'CONFIRM', 8, 'ACTIVE']],
  ['quy tắc định kỳ có chế độ ghi lạ', RULE_INSERT, ['r', 'EXPENSE', 1000, 'MONTHLY', 1, 5, 'MAYBE', 0, 'ACTIVE']],
  ['quy tắc định kỳ có trạng thái lạ', RULE_INSERT, ['r', 'EXPENSE', 1000, 'MONTHLY', 1, 5, 'CONFIRM', 0, 'DONE']],
  ['lần phát sinh có trạng thái lạ', `INSERT INTO recurring_occurrences
    (id, rule_id, due_date, expected_amount, status, created_at, updated_at) VALUES (?, 'r', '2026-11-05', 1000, ?, 'x', 'x')`,
    ['o', 'LATER']],
  ['id cài đặt khác 1', 'INSERT INTO settings (id) VALUES (?)', [2]],
  ['id thông tin cài đặt khác 1', 'INSERT INTO app_meta VALUES (?, ?, ?)', [2, 'id', '2026-11-20']],
] as const)('SQLite từ chối %s bằng CHECK', async (_name, source, params) => {
  await migrate(db);
  await expect(db.runAsync(source, params)).rejects.toThrow('CHECK constraint failed');
});

test('US24: DB v4 có dữ liệu được nâng lên v8, thêm tags/transaction_tags rỗng và giữ nguyên dữ liệu cũ', async () => {
  await migrate(db);
  await db.execAsync(`
    DROP TABLE split_groups; DROP TABLE split_members; DROP TABLE split_expenses;
    DROP TABLE split_shares; DROP TABLE settlements;
    DROP TABLE tags; DROP TABLE transaction_tags; DROP TABLE transaction_splits;
    DROP TABLE goal_contributions; DROP TABLE savings_goals;
    DROP INDEX idx_transactions_budget_month;
    ALTER TABLE transactions DROP COLUMN exclude_from_report;
    ALTER TABLE transactions DROP COLUMN budget_month;
    ALTER TABLE transactions DROP COLUMN has_splits;
    PRAGMA user_version = 4;
  `);
  await db.runAsync(
    `INSERT INTO transactions (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
    ['t1', 'EXPENSE', 35000, 'an_uong', 'phở', '2026-11-26', 'c1', 'u1'],
  );
  const before = await db.getAllAsync('SELECT * FROM transactions');

  await migrate(db);

  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
  expect(await db.getAllAsync('SELECT * FROM transactions')).toEqual(
    before.map((row) => ({ ...(row as object), exclude_from_report: 0, budget_month: null, has_splits: 0 })),
  );
  expect(await db.getAllAsync('SELECT * FROM tags')).toEqual([]);
  expect(await db.getAllAsync('SELECT * FROM transaction_tags')).toEqual([]);

  await migrate(db); // chạy lại trên v8 không lỗi
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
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

describe('migration v3 → v4 → v5 → v6 (US09a + US09b + US24 + US22)', () => {
  const v3Schema = `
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
      onboarding_done_at TEXT, reminder_invite_shown_at TEXT
    );
    CREATE TABLE app_meta (
      id INTEGER PRIMARY KEY CHECK (id = 1), install_id TEXT NOT NULL, first_open_date TEXT NOT NULL
    );
    CREATE TABLE backup_records (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, created_at TEXT NOT NULL, schema_version INTEGER NOT NULL,
      record_count INTEGER NOT NULL, checksum TEXT
    );
    CREATE INDEX idx_transactions_date ON transactions(date);
    PRAGMA user_version = 3;
  `;

  test('DB v3 có dữ liệu → v6: giữ 100% dữ liệu, thêm bảng định kỳ, bảng nhãn và cột v4', async () => {
    await db.execAsync(v3Schema);
    await db.runAsync(
      `INSERT INTO transactions (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at)
       VALUES ('t1', 'EXPENSE', 35000, 'an_uong', 'phở', '2026-11-26', 'c1', 'u1', NULL)`,
    );
    await db.runAsync("INSERT INTO monthly_budgets VALUES ('2026-11', 3000000, 'MANUAL', 'c', 'u')");

    await migrate(db);

    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
    expect(await db.getFirstAsync('SELECT * FROM transactions')).toEqual({
      id: 't1', type: 'EXPENSE', amount: 35000, category_id: 'an_uong', note: 'phở', date: '2026-11-26',
      created_at: 'c1', updated_at: 'u1', deleted_at: null, source: 'MANUAL', recurring_occurrence_id: null,
      exclude_from_report: 0, budget_month: null, has_splits: 0,
      wallet_id: 'wallet_default', transfer_peer_id: null, signed_delta: null,
    });
    expect(await db.getFirstAsync('SELECT * FROM monthly_budgets')).toEqual({
      month: '2026-11', amount: 3000000, source: 'MANUAL', created_at: 'c', updated_at: 'u', reserve_fixed_costs: 0,
    });
    expect(await db.getAllAsync('PRAGMA index_info(idx_recurring_occ_status)')).toEqual([
      expect.objectContaining({ name: 'status' }),
      expect.objectContaining({ name: 'due_date' }),
    ]);

    await migrate(db);
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
  });

  test('BR-52: UNIQUE(rule_id, due_date) chặn lần phát sinh trùng', async () => {
    await migrate(db);
    const insert = `INSERT INTO recurring_occurrences
      (id, rule_id, due_date, expected_amount, status, created_at, updated_at)
      VALUES (?, 'r1', '2026-11-05', 1200000, 'PENDING', 'x', 'x')`;
    await db.runAsync(insert, ['o1']);
    await expect(db.runAsync(insert, ['o2'])).rejects.toThrow('UNIQUE constraint failed');
  });

  test('quy tắc định kỳ hợp lệ nhận mặc định CONFIRM / ACTIVE / interval 1 / không ước tính / không cố định', async () => {
    await migrate(db);
    await db.runAsync(
      `INSERT INTO recurring_rules (id, type, amount, frequency, start_date, created_at, updated_at)
       VALUES ('r1', 'EXPENSE', 1200000, 'MONTHLY', '2026-11-05', 'x', 'x')`,
    );
    expect(await db.getFirstAsync('SELECT * FROM recurring_rules')).toEqual({
      id: 'r1', type: 'EXPENSE', amount: 1200000, amount_is_estimate: 0, category_id: null, note: null,
      frequency: 'MONTHLY', interval: 1, start_date: '2026-11-05', end_date: null, max_occurrences: null,
      day_of_month: null, posting_mode: 'CONFIRM', remind_days_before: 0, is_fixed_cost: 0, next_due_date: null,
      generated_count: 0, status: 'ACTIVE', created_at: 'x', updated_at: 'x',
    });
  });
});

describe('migration v5 → v6 → v7 → v8 (US11 mục tiêu tiết kiệm)', () => {
  const STAMP = '2026-11-30T10:00:00.000Z';

  async function buildV5(): Promise<void> {
    await initStorage(db);
    // Hạ về v5 bằng cách bỏ bảng US15, bảng/cột US22 và bảng US11 rồi đặt lại user_version.
    await db.execAsync(`
      DROP TABLE split_groups;
      DROP TABLE split_members;
      DROP TABLE split_expenses;
      DROP TABLE split_shares;
      DROP TABLE settlements;
      DROP TABLE transaction_splits;
      DROP INDEX idx_transactions_budget_month;
      ALTER TABLE transactions DROP COLUMN exclude_from_report;
      ALTER TABLE transactions DROP COLUMN budget_month;
      ALTER TABLE transactions DROP COLUMN has_splits;
      DROP INDEX idx_goal_contributions_goal;
      DROP TABLE goal_contributions;
      DROP TABLE savings_goals;
      PRAGMA user_version = 5;
    `);
    await db.runAsync(
      `INSERT INTO transactions (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at)
       VALUES ('t1', 'EXPENSE', 45000, 'an_uong', NULL, '2026-11-30', ?, ?, NULL)`,
      [STAMP, STAMP],
    );
  }

  test('DB v5 có dữ liệu → v8: giữ nguyên dữ liệu, thêm bảng US11 rỗng và chỉ mục', async () => {
    await buildV5();
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 5 });

    await migrate(db);

    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
    expect(await db.getFirstAsync('SELECT COUNT(*) AS n FROM transactions')).toEqual({ n: 1 });
    expect(await db.getFirstAsync('SELECT COUNT(*) AS n FROM savings_goals')).toEqual({ n: 0 });
    expect(await db.getFirstAsync('SELECT COUNT(*) AS n FROM goal_contributions')).toEqual({ n: 0 });
    expect(await db.getAllAsync('PRAGMA index_info(idx_goal_contributions_goal)')).toEqual([
      expect.objectContaining({ name: 'goal_id' }),
      expect.objectContaining({ name: 'date' }),
    ]);
    await migrate(db); // chạy lại không lỗi, không đổi dữ liệu
    expect(await db.getFirstAsync('SELECT COUNT(*) AS n FROM transactions')).toEqual({ n: 1 });
  });

  test('ràng buộc CHECK của savings_goals và goal_contributions', async () => {
    await initStorage(db);
    const insertGoal = (name: string, target: number, status = 'ACTIVE') =>
      db.runAsync(
        `INSERT INTO savings_goals (id, name, target_amount, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [`g-${name.length}-${target}-${status}`, name, target, status, STAMP, STAMP],
      );
    await insertGoal('Mua laptop', 10_000);
    await insertGoal('Mua laptop', 999_999_999);
    await expect(insertGoal('', 50_000)).rejects.toThrow();
    await expect(insertGoal('x'.repeat(41), 50_000)).rejects.toThrow();
    await expect(insertGoal('Quá nhỏ', 9_999)).rejects.toThrow();
    await expect(insertGoal('Quá lớn', 1_000_000_000)).rejects.toThrow();
    await expect(insertGoal('Sai trạng thái', 50_000, 'DONE')).rejects.toThrow();

    const insertContribution = (amount: number, direction: string, note: string | null = null) =>
      db.runAsync(
        `INSERT INTO goal_contributions (id, goal_id, amount, date, direction, note, created_at)
         VALUES (?, 'g', ?, '2026-12-01', ?, ?, ?)`,
        [`c-${amount}-${direction}-${note?.length ?? 0}`, amount, direction, note, STAMP],
      );
    await insertContribution(1, 'DEPOSIT');
    await insertContribution(999_999_999, 'WITHDRAW', 'x'.repeat(100));
    await expect(insertContribution(0, 'DEPOSIT')).rejects.toThrow();
    await expect(insertContribution(1_000_000_000, 'DEPOSIT')).rejects.toThrow();
    await expect(insertContribution(5, 'REFUND')).rejects.toThrow();
    await expect(insertContribution(5, 'DEPOSIT', 'x'.repeat(101))).rejects.toThrow();
  });
});

describe('migration v6 → v7 → v8 (US22a + US22b)', () => {
  async function rewindToV6(): Promise<void> {
    await migrate(db);
    await db.execAsync(`
      DROP TABLE split_groups;
      DROP TABLE split_members;
      DROP TABLE split_expenses;
      DROP TABLE split_shares;
      DROP TABLE settlements;
      DROP TABLE transaction_splits;
      DROP INDEX idx_transactions_budget_month;
      ALTER TABLE transactions DROP COLUMN exclude_from_report;
      ALTER TABLE transactions DROP COLUMN budget_month;
      ALTER TABLE transactions DROP COLUMN has_splits;
      PRAGMA user_version = 6;
    `);
  }

  test('DB v6 có dữ liệu → v8: giữ 100% dữ liệu, cột mới nhận mặc định, bảng chia rỗng', async () => {
    await rewindToV6();
    await db.runAsync(
      `INSERT INTO transactions (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at)
       VALUES ('t1', 'EXPENSE', 35000, 'an_uong', 'phở', '2026-11-26', 'c1', 'u1', NULL)`,
    );
    const before = await db.getFirstAsync<Record<string, unknown>>('SELECT * FROM transactions');

    await migrate(db);

    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
    expect(await db.getFirstAsync('SELECT * FROM transactions')).toEqual({
      ...before, exclude_from_report: 0, budget_month: null, has_splits: 0,
    });
    expect(await db.getAllAsync('SELECT * FROM transaction_splits')).toEqual([]);

    await migrate(db); // chạy lại trên v8 không lỗi
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
  });

  test.each([
    ['số tiền 0', ['s1', 't1', 'an_uong', 0, null]],
    ['số tiền vượt 99.999.999', ['s1', 't1', 'an_uong', 100_000_000, null]],
    ['ghi chú dài hơn 100 ký tự', ['s1', 't1', 'an_uong', 1000, 'a'.repeat(101)]],
  ] as const)('SQLite từ chối phần chia với %s bằng CHECK', async (_name, params) => {
    await migrate(db);
    await expect(db.runAsync('INSERT INTO transaction_splits VALUES (?, ?, ?, ?, ?)', [...params]))
      .rejects.toThrow('CHECK constraint failed');
  });
});

describe('migration v7 → v8 (US15: chia tiền nhóm)', () => {
  test('DB v7 có dữ liệu → v8: giữ nguyên dữ liệu, thêm 5 bảng rỗng và 4 chỉ mục, chạy lại không lỗi', async () => {
    await migrate(db);
    await db.execAsync(`
      DROP TABLE split_groups; DROP TABLE split_members; DROP TABLE split_expenses;
      DROP TABLE split_shares; DROP TABLE settlements; PRAGMA user_version = 7;
    `);
    await db.runAsync(
      `INSERT INTO transactions (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at)
       VALUES ('t1', 'EXPENSE', 35000, 'an_uong', 'phở', '2026-11-26', 'c1', 'u1', NULL)`,
    );
    const before = await db.getAllAsync('SELECT * FROM transactions');

    await migrate(db);

    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
    expect(await db.getAllAsync('SELECT * FROM transactions')).toEqual(before);
    for (const table of ['split_groups', 'split_members', 'split_expenses', 'split_shares', 'settlements']) {
      expect(await db.getAllAsync(`SELECT * FROM ${table}`)).toEqual([]);
    }
    expect(await db.getAllAsync('PRAGMA index_info(idx_split_members_group)')).toEqual([
      expect.objectContaining({ name: 'group_id' }),
    ]);
    expect(await db.getAllAsync('PRAGMA index_info(idx_split_expenses_group)')).toEqual([
      expect.objectContaining({ name: 'group_id' }),
      expect.objectContaining({ name: 'date' }),
    ]);
    expect(await db.getAllAsync('PRAGMA index_info(idx_split_shares_expense)')).toEqual([
      expect.objectContaining({ name: 'expense_id' }),
    ]);
    expect(await db.getAllAsync('PRAGMA index_info(idx_settlements_group)')).toEqual([
      expect.objectContaining({ name: 'group_id' }),
      expect.objectContaining({ name: 'date' }),
    ]);

    await migrate(db);
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
    expect(await db.getAllAsync('SELECT * FROM transactions')).toEqual(before);
  });

  test('nhóm hợp lệ nhận mặc định ACTIVE; thành viên mặc định is_me = 0; khoản chung có danh mục khac', async () => {
    await migrate(db);
    await db.runAsync("INSERT INTO split_groups (id, name, created_at, updated_at) VALUES ('g1', 'Phòng 302', 'x', 'x')");
    await db.runAsync("INSERT INTO split_members (id, group_id, display_name, created_at) VALUES ('m1', 'g1', 'An', 'x')");
    await db.runAsync(
      `INSERT INTO split_expenses (id, group_id, payer_member_id, amount, split_method, date, created_at)
       VALUES ('e1', 'g1', 'm1', 100000, 'EQUAL', '2026-11-30', 'x')`,
    );
    expect(await db.getFirstAsync('SELECT status FROM split_groups')).toEqual({ status: 'ACTIVE' });
    expect(await db.getFirstAsync('SELECT is_me FROM split_members')).toEqual({ is_me: 0 });
    expect(await db.getFirstAsync('SELECT category_id, note, my_transaction_id, deleted_at FROM split_expenses')).toEqual({
      category_id: 'khac', note: null, my_transaction_id: null, deleted_at: null,
    });
  });

  test.each([
    ['tên nhóm rỗng', "INSERT INTO split_groups (id, name, created_at, updated_at) VALUES ('g', '', 'x', 'x')"],
    ['tên nhóm dài hơn 40 ký tự', `INSERT INTO split_groups (id, name, created_at, updated_at) VALUES ('g', '${'a'.repeat(41)}', 'x', 'x')`],
    ['trạng thái nhóm lạ', "INSERT INTO split_groups (id, name, status, created_at, updated_at) VALUES ('g', 'A', 'DELETED', 'x', 'x')"],
    ['tên thành viên rỗng', "INSERT INTO split_members (id, group_id, display_name, created_at) VALUES ('m', 'g', '', 'x')"],
    ['tên thành viên dài hơn 30 ký tự', `INSERT INTO split_members (id, group_id, display_name, created_at) VALUES ('m', 'g', '${'a'.repeat(31)}', 'x')`],
    ['khoản chung bằng 0', "INSERT INTO split_expenses (id, group_id, payer_member_id, amount, split_method, date, created_at) VALUES ('e', 'g', 'm', 0, 'EQUAL', 'd', 'x')"],
    ['khoản chung vượt mức', "INSERT INTO split_expenses (id, group_id, payer_member_id, amount, split_method, date, created_at) VALUES ('e', 'g', 'm', 100000000, 'EQUAL', 'd', 'x')"],
    ['cách chia lạ', "INSERT INTO split_expenses (id, group_id, payer_member_id, amount, split_method, date, created_at) VALUES ('e', 'g', 'm', 1000, 'RANDOM', 'd', 'x')"],
    ['ghi chú khoản chung dài hơn 100 ký tự', `INSERT INTO split_expenses (id, group_id, payer_member_id, amount, note, split_method, date, created_at) VALUES ('e', 'g', 'm', 1000, '${'a'.repeat(101)}', 'EQUAL', 'd', 'x')`],
    ['phần chia âm', "INSERT INTO split_shares (id, expense_id, member_id, share_amount) VALUES ('s', 'e', 'm', -1)"],
    ['thanh toán bằng 0', "INSERT INTO settlements (id, group_id, from_member_id, to_member_id, amount, date, created_at) VALUES ('s', 'g', 'a', 'b', 0, 'd', 'x')"],
    ['thanh toán vượt mức', "INSERT INTO settlements (id, group_id, from_member_id, to_member_id, amount, date, created_at) VALUES ('s', 'g', 'a', 'b', 100000000, 'd', 'x')"],
  ] as const)('SQLite từ chối %s bằng CHECK', async (_name, source) => {
    await migrate(db);
    await expect(db.runAsync(source)).rejects.toThrow('CHECK constraint failed');
  });

  test('phần chia 0đ và thanh toán hợp lệ được chấp nhận', async () => {
    await migrate(db);
    await db.runAsync("INSERT INTO split_shares (id, expense_id, member_id, share_amount, percent) VALUES ('s', 'e', 'm', 0, 12.5)");
    await db.runAsync(
      "INSERT INTO settlements (id, group_id, from_member_id, to_member_id, amount, date, created_at) VALUES ('st', 'g', 'a', 'b', 100000, '2026-11-30', 'x')",
    );
    expect(await db.getFirstAsync('SELECT share_amount, percent FROM split_shares')).toEqual({ share_amount: 0, percent: 12.5 });
    expect(await db.getFirstAsync('SELECT amount, note, deleted_at FROM settlements')).toEqual({
      amount: 100000, note: null, deleted_at: null,
    });
  });
});

describe('migration v8 → v9 → v10 (US23 + US14: danh mục tự tạo, gộp 24h, hạn mức danh mục)', () => {
  async function downgradeToV8(): Promise<void> {
    await migrate(db);
    await db.execAsync(`
      DROP TABLE debts; DROP TABLE debt_payments;
      DROP TABLE categories; DROP TABLE category_merges; DROP TABLE category_budgets; PRAGMA user_version = 8;
    `);
  }

  test('DB v8 có dữ liệu → v10: giữ nguyên dữ liệu, seed 7 danh mục hệ thống, bảng gộp/hạn mức rỗng, chạy lại không lỗi', async () => {
    await downgradeToV8();
    await db.runAsync(
      `INSERT INTO transactions (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at)
       VALUES ('t1', 'EXPENSE', 35000, 'an_uong', 'phở', '2026-11-26', 'c1', 'u1', NULL)`,
    );
    const before = await db.getAllAsync('SELECT * FROM transactions');

    await migrate(db);
    await migrate(db);

    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
    expect(await db.getAllAsync('SELECT * FROM transactions')).toEqual(before);
    expect(await db.getAllAsync('SELECT * FROM category_merges')).toEqual([]);
    expect(await db.getAllAsync('SELECT * FROM category_budgets')).toEqual([]);
    expect(
      await db.getAllAsync(
        'SELECT id, kind, name, normalized_name, icon_key, color_key, parent_id, sort_order, is_system, hidden FROM categories ORDER BY kind, sort_order',
      ),
    ).toEqual([
      { id: 'an_uong', kind: 'EXPENSE', name: 'Ăn uống', normalized_name: 'ăn uống', icon_key: 'an_uong', color_key: 'an_uong', parent_id: null, sort_order: 1, is_system: 1, hidden: 0 },
      { id: 'di_chuyen', kind: 'EXPENSE', name: 'Di chuyển', normalized_name: 'di chuyển', icon_key: 'di_chuyen', color_key: 'di_chuyen', parent_id: null, sort_order: 2, is_system: 1, hidden: 0 },
      { id: 'nha_tro', kind: 'EXPENSE', name: 'Nhà trọ & Điện nước', normalized_name: 'nhà trọ & điện nước', icon_key: 'nha_tro', color_key: 'nha_tro', parent_id: null, sort_order: 3, is_system: 1, hidden: 0 },
      { id: 'hoc_tap', kind: 'EXPENSE', name: 'Học tập & Tài liệu', normalized_name: 'học tập & tài liệu', icon_key: 'hoc_tap', color_key: 'hoc_tap', parent_id: null, sort_order: 4, is_system: 1, hidden: 0 },
      { id: 'mua_sam', kind: 'EXPENSE', name: 'Mua sắm & Sinh hoạt', normalized_name: 'mua sắm & sinh hoạt', icon_key: 'mua_sam', color_key: 'mua_sam', parent_id: null, sort_order: 5, is_system: 1, hidden: 0 },
      { id: 'khac', kind: 'EXPENSE', name: 'Khác', normalized_name: 'khác', icon_key: 'khac', color_key: 'khac', parent_id: null, sort_order: 6, is_system: 1, hidden: 0 },
      { id: 'thu_nhap', kind: 'INCOME', name: 'Thu nhập', normalized_name: 'thu nhập', icon_key: 'wallet', color_key: 'success', parent_id: null, sort_order: 1, is_system: 1, hidden: 0 },
    ]);
    expect(await db.getAllAsync('PRAGMA index_info(idx_categories_parent)')).toEqual([
      expect.objectContaining({ name: 'parent_id' }),
    ]);
    expect(await db.getAllAsync('PRAGMA index_info(idx_category_budgets_month)')).toEqual([
      expect.objectContaining({ name: 'month' }),
    ]);
    expect(await db.getAllAsync('PRAGMA index_info(idx_category_merges_expires)')).toEqual([
      expect.objectContaining({ name: 'expires_at' }),
    ]);
  });

  test('seed dùng INSERT OR IGNORE: chạy lại migration không ghi đè danh mục hệ thống đã sửa', async () => {
    await migrate(db);
    await db.runAsync("UPDATE categories SET name = 'Cơm', hidden = 1 WHERE id = 'an_uong'");
    await db.execAsync('PRAGMA user_version = 8;');
    await migrate(db);
    expect(await db.getFirstAsync("SELECT name, hidden FROM categories WHERE id = 'an_uong'")).toEqual({ name: 'Cơm', hidden: 1 });
    expect(await db.getFirstAsync('SELECT COUNT(*) AS n FROM categories')).toEqual({ n: 7 });
  });

  test.each([
    ['tên danh mục rỗng', "INSERT INTO categories VALUES ('c', 'EXPENSE', '', '', 'khac', 'khac', NULL, 1, 0, 0, 'x', 'x')"],
    ['tên danh mục dài hơn 30 ký tự', `INSERT INTO categories VALUES ('c', 'EXPENSE', '${'a'.repeat(31)}', 'a', 'khac', 'khac', NULL, 1, 0, 0, 'x', 'x')`],
    ['kind lạ', "INSERT INTO categories VALUES ('c', 'OTHER', 'A', 'a', 'khac', 'khac', NULL, 1, 0, 0, 'x', 'x')"],
    ['kind gộp lạ', "INSERT INTO category_merges VALUES ('m', 'a', 'b', 'OTHER', '{}', 'x', 'y', NULL)"],
    ['hạn mức dưới 1.000đ', "INSERT INTO category_budgets VALUES ('b', '2026-12', 'an_uong', 999, 'NONE', 70, 'x', 'x')"],
    ['hạn mức vượt 99.999.999đ', "INSERT INTO category_budgets VALUES ('b', '2026-12', 'an_uong', 100000000, 'NONE', 70, 'x', 'x')"],
    ['chính sách chuyển dư lạ', "INSERT INTO category_budgets VALUES ('b', '2026-12', 'an_uong', 5000, 'ALL', 70, 'x', 'x')"],
    ['ngưỡng cảnh báo dưới 50', "INSERT INTO category_budgets VALUES ('b', '2026-12', 'an_uong', 5000, 'NONE', 49, 'x', 'x')"],
    ['ngưỡng cảnh báo trên 100', "INSERT INTO category_budgets VALUES ('b', '2026-12', 'an_uong', 5000, 'NONE', 101, 'x', 'x')"],
  ] as const)('SQLite từ chối %s bằng CHECK', async (_name, source) => {
    await migrate(db);
    await expect(db.runAsync(source)).rejects.toThrow('CHECK constraint failed');
  });

  test('UNIQUE(month, category_id) chặn hạn mức trùng; hạn mức hợp lệ nhận mặc định NONE / 70', async () => {
    await migrate(db);
    await db.runAsync("INSERT INTO category_budgets (id, month, category_id, amount, created_at, updated_at) VALUES ('b1', '2026-12', 'an_uong', 1000, 'x', 'x')");
    expect(await db.getFirstAsync('SELECT rollover_policy, alert_at_percent FROM category_budgets')).toEqual({
      rollover_policy: 'NONE', alert_at_percent: 70,
    });
    await expect(
      db.runAsync("INSERT INTO category_budgets (id, month, category_id, amount, created_at, updated_at) VALUES ('b2', '2026-12', 'an_uong', 2000, 'x', 'x')"),
    ).rejects.toThrow('UNIQUE constraint failed');
  });

  test('migration lỗi giữa chừng hoàn tác: user_version vẫn 8 và không để lại bảng mới', async () => {
    await downgradeToV8();
    await db.execAsync('CREATE TABLE categories (id TEXT)'); // Sai schema nên seed lỗi.
    await expect(migrate(db)).rejects.toThrow();
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 8 });
    expect(await db.getAllAsync("SELECT name FROM sqlite_master WHERE name IN ('category_budgets', 'category_merges')")).toEqual([]);
  });
});

describe('migration v9 → v10 (US12: vay mượn bạn bè)', () => {
  test('DB v9 có dữ liệu → v10 (rồi v11): giữ nguyên dữ liệu, thêm 2 bảng rỗng và 2 chỉ mục, chạy lại không lỗi', async () => {
    expect(CURRENT_SCHEMA_VERSION).toBeGreaterThanOrEqual(10);
    await migrate(db);
    await db.execAsync('DROP TABLE debts; DROP TABLE debt_payments; PRAGMA user_version = 9;');
    await db.runAsync(
      `INSERT INTO transactions (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at)
       VALUES ('t1', 'EXPENSE', 35000, 'an_uong', 'phở', '2026-11-26', 'c1', 'u1', NULL)`,
    );
    const before = await db.getAllAsync('SELECT * FROM transactions');
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 9 });

    await migrate(db);

    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
    expect(await db.getAllAsync('SELECT * FROM transactions')).toEqual(before);
    expect(await db.getAllAsync('SELECT * FROM debts')).toEqual([]);
    expect(await db.getAllAsync('SELECT * FROM debt_payments')).toEqual([]);
    expect(await db.getAllAsync('PRAGMA index_info(idx_debts_direction_status)')).toEqual([
      expect.objectContaining({ name: 'direction' }),
      expect.objectContaining({ name: 'status' }),
    ]);
    expect(await db.getAllAsync('PRAGMA index_info(idx_debt_payments_debt)')).toEqual([
      expect.objectContaining({ name: 'debt_id' }),
      expect.objectContaining({ name: 'date' }),
    ]);

    await migrate(db);
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
    expect(await db.getAllAsync('SELECT * FROM transactions')).toEqual(before);
  });

  const DEBT_INSERT =
    "INSERT INTO debts (id, direction, counterparty_name, principal, start_date, created_at, updated_at) VALUES ('d', ?, ?, ?, '2026-11-30', 'x', 'x')";

  test('khoản vay hợp lệ nhận mặc định OPEN, affects_wallet = 0, due_date/note/forgive/deleted = NULL', async () => {
    await migrate(db);
    await db.runAsync(DEBT_INSERT, ['I_OWE', 'Nam', 500000]);
    expect(
      await db.getFirstAsync(
        'SELECT status, affects_wallet, due_date, note, forgive_transaction_id, deleted_at FROM debts',
      ),
    ).toEqual({ status: 'OPEN', affects_wallet: 0, due_date: null, note: null, forgive_transaction_id: null, deleted_at: null });
  });

  test.each([
    ['chiều sai', ['KHAC', 'Nam', 1000]],
    ['tên rỗng', ['I_OWE', '', 1000]],
    ['tên 41 ký tự', ['I_OWE', 'a'.repeat(41), 1000]],
    ['gốc 0', ['I_OWE', 'Nam', 0]],
    ['gốc vượt 99.999.999', ['I_OWE', 'Nam', 100000000]],
  ] as const)('SQLite từ chối khoản vay có %s bằng CHECK', async (_name, params) => {
    await migrate(db);
    await expect(db.runAsync(DEBT_INSERT, [...params])).rejects.toThrow('CHECK constraint failed');
  });

  test('SQLite từ chối status ngoài 4 giá trị (OVERDUE không được lưu — BR-74)', async () => {
    await migrate(db);
    await expect(
      db.runAsync(
        "INSERT INTO debts (id, direction, counterparty_name, principal, start_date, status, created_at, updated_at) VALUES ('d', 'I_OWE', 'Nam', 1000, '2026-11-30', 'OVERDUE', 'x', 'x')",
      ),
    ).rejects.toThrow('CHECK constraint failed');
    for (const status of ['OPEN', 'PARTIALLY_PAID', 'SETTLED', 'FORGIVEN']) {
      await db.runAsync(
        "INSERT INTO debts (id, direction, counterparty_name, principal, start_date, status, created_at, updated_at) VALUES (?, 'I_OWE', 'Nam', 1000, '2026-11-30', ?, 'x', 'x')",
        [`d-${status}`, status],
      );
    }
  });

  test.each([
    ['số tiền 0', 0, null],
    ['số tiền vượt mức', 100000000, null],
    ['ghi chú 101 ký tự', 1000, 'x'.repeat(101)],
  ] as const)('SQLite từ chối lần trả có %s bằng CHECK', async (_name, amount, note) => {
    await migrate(db);
    await expect(
      db.runAsync(
        "INSERT INTO debt_payments (id, debt_id, amount, date, note, created_at) VALUES ('p', 'd', ?, '2026-11-30', ?, 'x')",
        [amount, note],
      ),
    ).rejects.toThrow('CHECK constraint failed');
  });
});

describe('migration v10 → v11 (US26: chế độ ngân sách & giao diện)', () => {
  // Đưa DB về đúng dạng v10: bỏ 2 cột mới của settings.
  async function rewindToV10(): Promise<void> {
    await db.execAsync(
      'ALTER TABLE settings DROP COLUMN budget_mode; ALTER TABLE settings DROP COLUMN theme_mode; PRAGMA user_version = 10;',
    );
  }

  const settingsColumns = async () =>
    ((await db.getAllAsync('PRAGMA table_info(settings)')) as { name: string }[]).map((c) => c.name);

  test('DB v10 có dữ liệu → v11 (rồi v12): thêm 2 cột mặc định, giữ nguyên dữ liệu, chạy lại không lỗi', async () => {
    await migrate(db);
    await rewindToV10();
    expect(await settingsColumns()).not.toContain('budget_mode');
    await db.runAsync("INSERT INTO settings (id, reminder_enabled, reminder_time) VALUES (1, 1, '22:30')");
    await db.runAsync(
      `INSERT INTO transactions (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at)
       VALUES ('t1', 'EXPENSE', 35000, 'an_uong', 'phở', '2026-12-01', 'c1', 'u1', NULL)`,
    );
    const before = await db.getAllAsync('SELECT * FROM transactions');

    await migrate(db);

    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
    expect(await settingsColumns()).toEqual(expect.arrayContaining(['budget_mode', 'theme_mode']));
    expect(await db.getAllAsync('SELECT * FROM transactions')).toEqual(before);
    expect(await db.getFirstAsync('SELECT reminder_enabled, reminder_time, budget_mode, theme_mode FROM settings')).toEqual({
      reminder_enabled: 1, reminder_time: '22:30', budget_mode: 'DAILY_ALLOWANCE', theme_mode: 'SYSTEM',
    });

    await migrate(db);
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
  });

  test('CHECK chặn giá trị lạ cho budget_mode / theme_mode', async () => {
    await migrate(db);
    await db.runAsync('INSERT INTO settings (id) VALUES (1)');
    await expect(db.runAsync("UPDATE settings SET budget_mode = 'WEEKLY' WHERE id = 1")).rejects.toThrow();
    await expect(db.runAsync("UPDATE settings SET theme_mode = 'BLUE' WHERE id = 1")).rejects.toThrow();
    await db.runAsync("UPDATE settings SET budget_mode = 'MONTHLY_ONLY', theme_mode = 'DARK' WHERE id = 1");
    expect(await db.getFirstAsync('SELECT budget_mode, theme_mode FROM settings')).toEqual({
      budget_mode: 'MONTHLY_ONLY', theme_mode: 'DARK',
    });
  });

  test('DB v10 đã có sẵn một cột (dở dang) → chỉ thêm cột còn thiếu, không lỗi trùng cột', async () => {
    await migrate(db);
    await db.execAsync('ALTER TABLE settings DROP COLUMN theme_mode; PRAGMA user_version = 10;');
    await migrate(db);
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
    expect(await settingsColumns()).toEqual(expect.arrayContaining(['budget_mode', 'theme_mode']));
  });

  test('chỉ hạ user_version (cột đã có) → migrate không lỗi và giữ giá trị đã lưu', async () => {
    await migrate(db);
    await db.runAsync("INSERT INTO settings (id, budget_mode, theme_mode) VALUES (1, 'MONTHLY_ONLY', 'LIGHT')");
    await db.execAsync('PRAGMA user_version = 10;');
    await migrate(db);
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
    expect(await db.getFirstAsync('SELECT budget_mode, theme_mode FROM settings')).toEqual({
      budget_mode: 'MONTHLY_ONLY', theme_mode: 'LIGHT',
    });
  });
});

describe('settings v11 (US26: getSettings / updateSettings)', () => {
  beforeEach(async () => {
    await initStorage(db);
  });

  test('getSettings luôn trả budgetMode / themeMode mặc định', async () => {
    expect(await getSettings()).toMatchObject({ reminderTime: '21:00', budgetMode: 'DAILY_ALLOWANCE', themeMode: 'SYSTEM' });
  });

  test('updateSettings ghi reminderTime / budgetMode / themeMode, bỏ qua thì giữ nguyên', async () => {
    await updateSettings({ reminderTime: '20:30', budgetMode: 'MONTHLY_ONLY', themeMode: 'DARK' });
    expect(await getSettings()).toMatchObject({ reminderTime: '20:30', budgetMode: 'MONTHLY_ONLY', themeMode: 'DARK' });
    await updateSettings({ reminderEnabled: true });
    expect(await getSettings()).toMatchObject({
      reminderEnabled: true, reminderTime: '20:30', budgetMode: 'MONTHLY_ONLY', themeMode: 'DARK',
    });
    await updateSettings({ themeMode: 'LIGHT' });
    expect(await getSettings()).toMatchObject({ budgetMode: 'MONTHLY_ONLY', themeMode: 'LIGHT' });
    await updateSettings({ budgetMode: 'DAILY_ALLOWANCE', reminderTime: '00:00' });
    expect(await getSettings()).toMatchObject({ budgetMode: 'DAILY_ALLOWANCE', reminderTime: '00:00' });
    await updateSettings({ reminderTime: '23:59' });
    expect((await getSettings()).reminderTime).toBe('23:59');
  });

  test.each(['24:00', '21:60', '9:00', '21:0', '', '21:00:00', 'abc'])(
    'reminderTime %p sai → RangeError, không đổi DB',
    async (value) => {
      await updateSettings({ reminderTime: '22:00' });
      await expect(updateSettings({ reminderTime: value })).rejects.toBeInstanceOf(RangeError);
      expect((await getSettings()).reminderTime).toBe('22:00');
    },
  );

  test('budgetMode / themeMode lạ → RangeError, không đổi DB', async () => {
    await expect(updateSettings({ budgetMode: 'WEEKLY' as never })).rejects.toBeInstanceOf(RangeError);
    await expect(updateSettings({ themeMode: 'BLUE' as never, reminderEnabled: true })).rejects.toBeInstanceOf(RangeError);
    expect(await getSettings()).toMatchObject({ reminderEnabled: false, budgetMode: 'DAILY_ALLOWANCE', themeMode: 'SYSTEM' });
  });
});

describe('migration v11 → v12 (US13a + US13b: đa ví, chuyển tiền, đối chiếu số dư)', () => {
  // Dựng lại đúng bảng `transactions` v11 (CHECK cũ, chưa có 3 cột ví) — như DB thật đã chạy v1 → v11.
  const V11_TRANSACTIONS = `
    CREATE TABLE transactions (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL CHECK (type IN ('EXPENSE', 'INCOME')),
      amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999),
      category_id TEXT,
      note TEXT CHECK (note IS NULL OR length(note) <= 100),
      date TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      source TEXT NOT NULL DEFAULT 'MANUAL',
      recurring_occurrence_id TEXT,
      exclude_from_report INTEGER NOT NULL DEFAULT 0,
      budget_month TEXT,
      has_splits INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX idx_transactions_date ON transactions(date);
    CREATE INDEX idx_transactions_budget_month ON transactions(budget_month);
  `;

  async function rewindToV11(): Promise<void> {
    await db.execAsync(`
      DROP TABLE transactions;
      ${V11_TRANSACTIONS}
      DROP TABLE wallets;
      ALTER TABLE settings DROP COLUMN default_wallet_id;
      ALTER TABLE settings DROP COLUMN backup_reminder_snoozed_until;
      PRAGMA user_version = 11;
    `);
  }

  const V11_COLUMNS =
    'id, type, amount, category_id, note, date, created_at, updated_at, deleted_at, source, recurring_occurrence_id, ' +
    'exclude_from_report, budget_month, has_splits';

  async function seedV11Data(): Promise<void> {
    await db.runAsync(
      "INSERT INTO settings (id, reminder_enabled, reminder_time, budget_mode, theme_mode) VALUES (1, 1, '20:15', 'MONTHLY_ONLY', 'DARK')",
    );
    await db.execAsync(`
      INSERT INTO transactions (${V11_COLUMNS}) VALUES
        ('t1', 'EXPENSE', 35000, 'an_uong', 'phở', '2026-12-01', 'c1', 'u1', NULL, 'MANUAL', NULL, 0, NULL, 0),
        ('t2', 'INCOME', 2000000, 'thu_nhap', NULL, '2026-11-30', 'c2', 'u2', NULL, 'RECURRING', 'occ-1', 0, '2026-12', 0),
        ('t3', 'EXPENSE', 99999999, NULL, 'chia', '2026-12-02', 'c3', 'u3', NULL, 'SPLIT', NULL, 1, NULL, 1),
        ('t4', 'EXPENSE', 50000, 'khac', NULL, '2026-12-03', 'c4', 'u4', 'd4', 'DEBT', NULL, 0, NULL, 0);
      INSERT INTO transaction_splits (id, transaction_id, category_id, amount, note) VALUES
        ('s1', 't3', 'an_uong', 60000000, NULL), ('s2', 't3', 'hoc_tap', 39999999, 'sách');
      INSERT INTO tags (id, name, normalized_name, color, created_at) VALUES ('g1', 'ăn sáng', 'an sang', 'primary', 'c');
      INSERT INTO transaction_tags (transaction_id, tag_id) VALUES ('t1', 'g1');
    `);
  }

  const snapshot = async () => ({
    transactions: await db.getAllAsync(`SELECT ${V11_COLUMNS} FROM transactions ORDER BY id`),
    splits: await db.getAllAsync('SELECT * FROM transaction_splits ORDER BY id'),
    tags: await db.getAllAsync('SELECT * FROM tags'),
    links: await db.getAllAsync('SELECT * FROM transaction_tags'),
    settings: await db.getAllAsync('SELECT reminder_enabled, reminder_time, budget_mode, theme_mode FROM settings'),
    rowids: await db.getAllAsync('SELECT rowid AS r, id FROM transactions ORDER BY rowid'),
  });

  const indexNames = async () =>
    (
      (await db.getAllAsync(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'transactions' AND name LIKE 'idx_%' ORDER BY name",
      )) as { name: string }[]
    ).map((r) => r.name);

  const insertTx = (id: string, type: string, amount: number) =>
    db.runAsync(
      `INSERT INTO transactions (id, type, amount, category_id, date, created_at, updated_at)
       VALUES (?, ?, ?, NULL, '2026-12-05', 'c', 'u')`,
      [id, type, amount],
    );

  test('CURRENT_SCHEMA_VERSION = 13; DB v11 có giao dịch + phần chia + nhãn → lên v13 giữ 100% dữ liệu, gán wallet_default', async () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(13);
    await migrate(db);
    await rewindToV11();
    await seedV11Data();
    const before = await snapshot();

    await migrate(db);

    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 13 });
    expect(await snapshot()).toEqual(before);
    expect(await db.getAllAsync('SELECT id, wallet_id, transfer_peer_id, signed_delta FROM transactions ORDER BY id')).toEqual(
      ['t1', 't2', 't3', 't4'].map((id) => ({ id, wallet_id: 'wallet_default', transfer_peer_id: null, signed_delta: null })),
    );
    expect(await db.getAllAsync('SELECT * FROM wallets')).toEqual([
      {
        id: 'wallet_default', name: 'Ví chính', normalized_name: 'ví chính', type: 'CASH', opening_balance: 0,
        include_in_budget: 1, status: 'ACTIVE', sort_order: 1,
        created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z',
      },
    ]);
    expect(await db.getFirstAsync('SELECT default_wallet_id FROM settings')).toEqual({ default_wallet_id: 'wallet_default' });
    expect(await indexNames()).toEqual([
      'idx_transactions_budget_month',
      'idx_transactions_date',
      'idx_transactions_occurrence',
      'idx_transactions_transfer_peer',
      'idx_transactions_wallet',
    ]);
    expect(await db.getAllAsync('PRAGMA index_info(idx_transactions_wallet)')).toEqual([
      expect.objectContaining({ name: 'wallet_id' }),
      expect.objectContaining({ name: 'date' }),
    ]);
    expect(await db.getAllAsync('PRAGMA index_info(idx_transactions_transfer_peer)')).toEqual([
      expect.objectContaining({ name: 'transfer_peer_id' }),
    ]);
    expect(await db.getAllAsync('PRAGMA index_info(idx_transactions_occurrence)')).toEqual([
      expect.objectContaining({ name: 'recurring_occurrence_id' }),
    ]);
    expect(await db.getAllAsync('PRAGMA index_info(idx_wallets_status_sort)')).toEqual([
      expect.objectContaining({ name: 'status' }),
      expect.objectContaining({ name: 'sort_order' }),
    ]);
    expect(await db.getFirstAsync("SELECT name FROM sqlite_master WHERE name = 'transactions_v12'")).toBeNull();
  });

  test('chạy lại (hạ user_version về 11 hoặc 10) không rebuild lần hai, không lỗi trùng cột, giữ dữ liệu v12', async () => {
    await migrate(db);
    await rewindToV11();
    await seedV11Data();
    await migrate(db);
    await db.runAsync("UPDATE transactions SET wallet_id = 'w2' WHERE id = 't1'");
    await db.runAsync("UPDATE settings SET default_wallet_id = 'w2'");
    const before = await db.getAllAsync('SELECT * FROM transactions ORDER BY id');

    await db.execAsync('PRAGMA user_version = 11;');
    await migrate(db);
    await db.execAsync('PRAGMA user_version = 10;');
    await migrate(db);

    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 13 });
    expect(await db.getAllAsync('SELECT * FROM transactions ORDER BY id')).toEqual(before);
    expect(await db.getFirstAsync('SELECT default_wallet_id FROM settings')).toEqual({ default_wallet_id: 'w2' });
    expect(await db.getFirstAsync('SELECT COUNT(*) AS c FROM wallets')).toEqual({ c: 1 });
  });

  test('DB dở dang: settings đã có default_wallet_id nhưng transactions chưa rebuild → chỉ làm phần còn thiếu', async () => {
    await migrate(db);
    await db.execAsync(`DROP TABLE transactions; ${V11_TRANSACTIONS} PRAGMA user_version = 11;`);
    await insertTx('t1', 'EXPENSE', 1000);
    await migrate(db);
    expect(await db.getFirstAsync('SELECT id, wallet_id FROM transactions')).toEqual({ id: 't1', wallet_id: 'wallet_default' });
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 13 });
  });

  test('DB v10 có dữ liệu → v12 một lượt (v11 rồi v12)', async () => {
    await migrate(db);
    await rewindToV11();
    await db.execAsync(
      'ALTER TABLE settings DROP COLUMN budget_mode; ALTER TABLE settings DROP COLUMN theme_mode; PRAGMA user_version = 10;',
    );
    await db.runAsync("INSERT INTO settings (id, reminder_time) VALUES (1, '22:00')");
    await insertTx('t1', 'INCOME', 500000);
    await migrate(db);
    expect(await db.getFirstAsync('SELECT reminder_time, budget_mode, theme_mode, default_wallet_id FROM settings')).toEqual({
      reminder_time: '22:00', budget_mode: 'DAILY_ALLOWANCE', theme_mode: 'SYSTEM', default_wallet_id: 'wallet_default',
    });
    expect(await db.getFirstAsync('SELECT type, amount, wallet_id FROM transactions')).toEqual({
      type: 'INCOME', amount: 500000, wallet_id: 'wallet_default',
    });
  });

  test('CHECK v12: nhận 5 loại; thu/chi vẫn trần 99.999.999; chuyển tiền / điều chỉnh tới 999.999.999', async () => {
    await migrate(db);
    for (const type of ['TRANSFER_OUT', 'TRANSFER_IN', 'ADJUSTMENT']) await insertTx(`ok-${type}`, type, 999_999_999);
    await insertTx('ok-expense', 'EXPENSE', 99_999_999);
    await expect(insertTx('bad-type', 'REFUND', 1)).rejects.toThrow();
    await expect(insertTx('bad-expense', 'EXPENSE', 100_000_000)).rejects.toThrow();
    await expect(insertTx('bad-income', 'INCOME', 100_000_000)).rejects.toThrow();
    await expect(insertTx('bad-adj', 'ADJUSTMENT', 1_000_000_000)).rejects.toThrow();
    await expect(insertTx('zero', 'TRANSFER_IN', 0)).rejects.toThrow();
  });

  test('CHECK của wallets: loại, trạng thái, số dư ban đầu, tên trùng chuẩn hoá', async () => {
    await migrate(db);
    const insert = (id: string, normalized: string, type = 'BANK', opening = 0, status = 'ACTIVE') =>
      db.runAsync(
        `INSERT INTO wallets (id, name, normalized_name, type, opening_balance, status, created_at, updated_at)
         VALUES (?, 'X', ?, ?, ?, ?, 'c', 'u')`,
        [id, normalized, type, opening, status],
      );
    await insert('w1', 'x');
    await expect(insert('w2', 'x')).rejects.toThrow();
    await expect(insert('w3', 'y', 'CRYPTO')).rejects.toThrow();
    await expect(insert('w4', 'z', 'BANK', -1)).rejects.toThrow();
    await expect(insert('w5', 'k', 'BANK', 1_000_000_000)).rejects.toThrow();
    await expect(insert('w6', 'm', 'BANK', 0, 'DELETED')).rejects.toThrow();
    expect(await db.getFirstAsync("SELECT include_in_budget, sort_order FROM wallets WHERE id = 'w1'")).toEqual({
      include_in_budget: 1, sort_order: 0,
    });
  });

  test('migration lỗi giữa chừng hoàn tác: user_version vẫn 11, transactions giữ schema v11', async () => {
    await migrate(db);
    await rewindToV11();
    await insertTx('t1', 'EXPENSE', 1000);
    await db.execAsync('CREATE TABLE wallets (id TEXT PRIMARY KEY);'); // thiếu cột → seed lỗi
    await expect(migrate(db)).rejects.toThrow();
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 11 });
    const columns = ((await db.getAllAsync('PRAGMA table_info(transactions)')) as { name: string }[]).map((c) => c.name);
    expect(columns).not.toContain('wallet_id');
    expect(await db.getFirstAsync('SELECT id FROM transactions')).toEqual({ id: 't1' });
  });
});

describe('migration v12 → v13 (US27)', () => {
  test('DB v12 có dữ liệu → v13 thêm backup_reminder_snoozed_until mặc định null, giữ nguyên dữ liệu và idempotent', async () => {
    await migrate(db);
    await db.execAsync(
      'ALTER TABLE settings DROP COLUMN backup_reminder_snoozed_until; PRAGMA user_version = 12;',
    );
    await db.runAsync("INSERT INTO settings (id, reminder_time) VALUES (1, '20:45')");

    await migrate(db);
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 13 });
    expect(await db.getFirstAsync('SELECT reminder_time, backup_reminder_snoozed_until FROM settings')).toEqual({
      reminder_time: '20:45',
      backup_reminder_snoozed_until: null,
    });

    await db.runAsync("UPDATE settings SET backup_reminder_snoozed_until = '2026-12-24' WHERE id = 1");
    await db.execAsync('PRAGMA user_version = 12;');
    await migrate(db);
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 13 });
    expect(await db.getFirstAsync('SELECT backup_reminder_snoozed_until FROM settings')).toEqual({
      backup_reminder_snoozed_until: '2026-12-24',
    });
  });
});
