import type { SqlDb } from './db';

const createSchemaV1 = `
  CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('EXPENSE', 'INCOME')),
    amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999),
    category_id TEXT,
    note TEXT CHECK (note IS NULL OR length(note) <= 100),
    date TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS monthly_budgets (
    month TEXT PRIMARY KEY,
    amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999),
    source TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    reminder_enabled INTEGER NOT NULL DEFAULT 0,
    reminder_time TEXT NOT NULL DEFAULT '21:00',
    week_starts_on TEXT NOT NULL DEFAULT 'MONDAY',
    onboarding_done_at TEXT
  );

  CREATE TABLE IF NOT EXISTS app_meta (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    install_id TEXT NOT NULL,
    first_open_date TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
  PRAGMA user_version = 1;
`;

// US05: ghi thời điểm đã mời bật nhắc để chỉ mời một lần. Chỉ thêm cột, giữ nguyên dữ liệu v1.
const migrateV1ToV2 = `
  ALTER TABLE settings ADD COLUMN reminder_invite_shown_at TEXT;
  PRAGMA user_version = 2;
`;

// US10 (E19): bảng lịch sử sao lưu. Chỉ thêm bảng, giữ nguyên dữ liệu v1/v2.
const migrateV2ToV3 = `
  CREATE TABLE IF NOT EXISTS backup_records (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('EXPORT_JSON_FULL', 'EXPORT_CSV', 'IMPORT_JSON')),
    created_at TEXT NOT NULL,
    schema_version INTEGER NOT NULL,
    record_count INTEGER NOT NULL,
    checksum TEXT
  );
  PRAGMA user_version = 3;
`;

// US09a + US09b: quy tắc / lần phát sinh định kỳ, nguồn giao dịch, dành sẵn khoản cố định. Chỉ thêm bảng/cột.
const migrateV3ToV4 = `
  CREATE TABLE IF NOT EXISTS recurring_rules (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('EXPENSE', 'INCOME')),
    amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999),
    amount_is_estimate INTEGER NOT NULL DEFAULT 0,
    category_id TEXT,
    note TEXT CHECK (note IS NULL OR length(note) <= 100),
    frequency TEXT NOT NULL CHECK (frequency IN ('DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY', 'YEARLY')),
    interval INTEGER NOT NULL DEFAULT 1 CHECK (interval >= 1),
    start_date TEXT NOT NULL,
    end_date TEXT,
    max_occurrences INTEGER CHECK (max_occurrences IS NULL OR max_occurrences >= 1),
    day_of_month INTEGER CHECK (day_of_month IS NULL OR day_of_month BETWEEN 1 AND 31),
    posting_mode TEXT NOT NULL DEFAULT 'CONFIRM' CHECK (posting_mode IN ('CONFIRM', 'AUTO')),
    remind_days_before INTEGER NOT NULL DEFAULT 0 CHECK (remind_days_before BETWEEN 0 AND 7),
    is_fixed_cost INTEGER NOT NULL DEFAULT 0,
    next_due_date TEXT,
    generated_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED', 'ENDED')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS recurring_occurrences (
    id TEXT PRIMARY KEY,
    rule_id TEXT NOT NULL,
    due_date TEXT NOT NULL,
    expected_amount INTEGER NOT NULL CHECK (expected_amount BETWEEN 1 AND 99999999),
    status TEXT NOT NULL CHECK (status IN ('PENDING', 'POSTED', 'SKIPPED')),
    transaction_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(rule_id, due_date)
  );

  CREATE INDEX IF NOT EXISTS idx_recurring_occ_status ON recurring_occurrences(status, due_date);
  ALTER TABLE transactions ADD COLUMN source TEXT NOT NULL DEFAULT 'MANUAL';
  ALTER TABLE transactions ADD COLUMN recurring_occurrence_id TEXT;
  ALTER TABLE monthly_budgets ADD COLUMN reserve_fixed_costs INTEGER NOT NULL DEFAULT 0;
  PRAGMA user_version = 4;
`;

// US24 (E08): nhãn và liên kết giao dịch–nhãn. Chỉ thêm bảng/chỉ mục, giữ nguyên dữ liệu v1–v4.
const migrateV4ToV5 = `
  CREATE TABLE IF NOT EXISTS tags (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 20),
    normalized_name TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS transaction_tags (
    transaction_id TEXT NOT NULL,
    tag_id TEXT NOT NULL,
    PRIMARY KEY (transaction_id, tag_id)
  );

  CREATE INDEX IF NOT EXISTS idx_transaction_tags_tag ON transaction_tags(tag_id);
  PRAGMA user_version = 5;
`;

// US11 (E12, E13): mục tiêu tiết kiệm và các lần góp/rút. Chỉ thêm bảng/chỉ mục, giữ nguyên dữ liệu v1–v5.
const migrateV5ToV6 = `
  CREATE TABLE IF NOT EXISTS savings_goals (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
    target_amount INTEGER NOT NULL CHECK (target_amount BETWEEN 10000 AND 999999999),
    target_date TEXT,
    reserve_monthly INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ACHIEVED', 'CANCELLED')),
    last_celebrated_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS goal_contributions (
    id TEXT PRIMARY KEY,
    goal_id TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 999999999),
    date TEXT NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('DEPOSIT', 'WITHDRAW')),
    note TEXT CHECK (note IS NULL OR length(note) <= 100),
    created_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_goal_contributions_goal ON goal_contributions(goal_id, date);
  PRAGMA user_version = 6;
`;

// US22a + US22b (E01 R2, E07): ghi quá khứ / loại khỏi báo cáo / thu tháng sau và chia nhiều danh mục. Chỉ thêm cột/bảng/chỉ mục.
const migrateV6ToV7 = `
  ALTER TABLE transactions ADD COLUMN exclude_from_report INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE transactions ADD COLUMN budget_month TEXT;
  ALTER TABLE transactions ADD COLUMN has_splits INTEGER NOT NULL DEFAULT 0;

  CREATE TABLE IF NOT EXISTS transaction_splits (
    id TEXT PRIMARY KEY,
    transaction_id TEXT NOT NULL,
    category_id TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999),
    note TEXT CHECK (note IS NULL OR length(note) <= 100)
  );

  CREATE INDEX IF NOT EXISTS idx_transaction_splits_tx ON transaction_splits(transaction_id);
  CREATE INDEX IF NOT EXISTS idx_transactions_budget_month ON transactions(budget_month);
  PRAGMA user_version = 7;
`;

// US15 (E16, E17, E18): chia tiền nhóm. Chỉ thêm bảng/chỉ mục, giữ nguyên dữ liệu v1–v7.
const migrateV7ToV8 = `
  CREATE TABLE IF NOT EXISTS split_groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS split_members (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    display_name TEXT NOT NULL CHECK (length(display_name) BETWEEN 1 AND 30),
    is_me INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS split_expenses (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    payer_member_id TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999),
    note TEXT CHECK (note IS NULL OR length(note) <= 100),
    category_id TEXT NOT NULL DEFAULT 'khac',
    split_method TEXT NOT NULL CHECK (split_method IN ('EQUAL', 'EXACT', 'PERCENT')),
    date TEXT NOT NULL,
    my_transaction_id TEXT,
    created_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS split_shares (
    id TEXT PRIMARY KEY,
    expense_id TEXT NOT NULL,
    member_id TEXT NOT NULL,
    share_amount INTEGER NOT NULL CHECK (share_amount >= 0),
    percent REAL
  );

  CREATE TABLE IF NOT EXISTS settlements (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    from_member_id TEXT NOT NULL,
    to_member_id TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999),
    date TEXT NOT NULL,
    note TEXT CHECK (note IS NULL OR length(note) <= 100),
    created_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_split_members_group ON split_members(group_id);
  CREATE INDEX IF NOT EXISTS idx_split_expenses_group ON split_expenses(group_id, date);
  CREATE INDEX IF NOT EXISTS idx_split_shares_expense ON split_shares(expense_id);
  CREATE INDEX IF NOT EXISTS idx_settlements_group ON settlements(group_id, date);
  PRAGMA user_version = 8;
`;

// US12 (E14, E15): vay mượn bạn bè. Chỉ thêm bảng/chỉ mục, giữ nguyên dữ liệu v1–v8.
const migrateV8ToV9 = `
  CREATE TABLE IF NOT EXISTS debts (
    id TEXT PRIMARY KEY,
    direction TEXT NOT NULL CHECK (direction IN ('I_OWE', 'OWED_TO_ME')),
    counterparty_name TEXT NOT NULL CHECK (length(counterparty_name) BETWEEN 1 AND 40),
    principal INTEGER NOT NULL CHECK (principal BETWEEN 1 AND 99999999),
    start_date TEXT NOT NULL,
    due_date TEXT,
    note TEXT CHECK (note IS NULL OR length(note) <= 100),
    affects_wallet INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'PARTIALLY_PAID', 'SETTLED', 'FORGIVEN')),
    forgive_transaction_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS debt_payments (
    id TEXT PRIMARY KEY,
    debt_id TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999),
    date TEXT NOT NULL,
    note TEXT CHECK (note IS NULL OR length(note) <= 100),
    created_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_debts_direction_status ON debts(direction, status);
  CREATE INDEX IF NOT EXISTS idx_debt_payments_debt ON debt_payments(debt_id, date);
  PRAGMA user_version = 9;
`;

export const CURRENT_SCHEMA_VERSION = 9;

const pendingMigrations = new WeakMap<SqlDb, Promise<void>>();

export function migrate(db: SqlDb): Promise<void> {
  const pending = pendingMigrations.get(db);
  if (pending) return pending;

  const migration = db.withTransactionAsync(async () => {
    const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    if (!version) throw new Error('Không đọc được phiên bản cơ sở dữ liệu.');
    let current = version.user_version;
    if (current === 0) {
      await db.execAsync(createSchemaV1);
      current = 1;
    }
    if (current === 1) {
      await db.execAsync(migrateV1ToV2);
      current = 2;
    }
    if (current === 2) {
      await db.execAsync(migrateV2ToV3);
      current = 3;
    }
    if (current === 3) {
      await db.execAsync(migrateV3ToV4);
      current = 4;
    }
    if (current === 4) {
      await db.execAsync(migrateV4ToV5);
      current = 5;
    }
    if (current === 5) {
      await db.execAsync(migrateV5ToV6);
      current = 6;
    }
    if (current === 6) {
      await db.execAsync(migrateV6ToV7);
      current = 7;
    }
    if (current === 7) {
      await db.execAsync(migrateV7ToV8);
      current = 8;
    }
    if (current === 8) await db.execAsync(migrateV8ToV9);
  }).finally(() => pendingMigrations.delete(db));

  pendingMigrations.set(db, migration);
  return migration;
}
