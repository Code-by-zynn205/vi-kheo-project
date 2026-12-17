import { DEFAULT_WALLET_ID } from '@/logic/wallets';
import type { SqlDb } from './db';

export { DEFAULT_WALLET_ID };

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

/**
 * US23 (BR-40): 6 danh mục chi + `thu_nhap` là danh mục hệ thống, không xoá được.
 * Dùng chung cho migration v9 và `deleteAllData` (đặt lại về trạng thái ban đầu). `INSERT OR IGNORE` nên chạy lại an toàn.
 */
export const SEED_SYSTEM_CATEGORIES_SQL = `
  INSERT OR IGNORE INTO categories
    (id, kind, name, normalized_name, icon_key, color_key, parent_id, sort_order, is_system, hidden, created_at, updated_at)
  VALUES
    ('an_uong', 'EXPENSE', 'Ăn uống', 'ăn uống', 'an_uong', 'an_uong', NULL, 1, 1, 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
    ('di_chuyen', 'EXPENSE', 'Di chuyển', 'di chuyển', 'di_chuyen', 'di_chuyen', NULL, 2, 1, 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
    ('nha_tro', 'EXPENSE', 'Nhà trọ & Điện nước', 'nhà trọ & điện nước', 'nha_tro', 'nha_tro', NULL, 3, 1, 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
    ('hoc_tap', 'EXPENSE', 'Học tập & Tài liệu', 'học tập & tài liệu', 'hoc_tap', 'hoc_tap', NULL, 4, 1, 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
    ('mua_sam', 'EXPENSE', 'Mua sắm & Sinh hoạt', 'mua sắm & sinh hoạt', 'mua_sam', 'mua_sam', NULL, 5, 1, 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
    ('khac', 'EXPENSE', 'Khác', 'khác', 'khac', 'khac', NULL, 6, 1, 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
    ('thu_nhap', 'INCOME', 'Thu nhập', 'thu nhập', 'wallet', 'success', NULL, 1, 1, 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
`;

// US23 + US14 (E04 R2.2): danh mục tự tạo 2 cấp, gộp 24 giờ, hạn mức từng danh mục. Chỉ thêm bảng/chỉ mục, giữ nguyên dữ liệu v1–v8.
const migrateV8ToV9 = `
  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('EXPENSE', 'INCOME')),
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 30),
    normalized_name TEXT NOT NULL,
    icon_key TEXT NOT NULL,
    color_key TEXT NOT NULL,
    parent_id TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_system INTEGER NOT NULL DEFAULT 0,
    hidden INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS category_merges (
    id TEXT PRIMARY KEY,
    source_category_id TEXT NOT NULL,
    target_category_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('EXPENSE', 'INCOME')),
    snapshot_json TEXT NOT NULL,
    merged_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    undone_at TEXT
  );

  CREATE TABLE IF NOT EXISTS category_budgets (
    id TEXT PRIMARY KEY,
    month TEXT NOT NULL,
    category_id TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount BETWEEN 1000 AND 99999999),
    rollover_policy TEXT NOT NULL DEFAULT 'NONE' CHECK (rollover_policy IN ('NONE', 'CARRY_LEFTOVER')),
    alert_at_percent INTEGER NOT NULL DEFAULT 70 CHECK (alert_at_percent BETWEEN 50 AND 100),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(month, category_id)
  );

  CREATE INDEX IF NOT EXISTS idx_categories_kind_sort ON categories(kind, sort_order);
  CREATE INDEX IF NOT EXISTS idx_categories_parent ON categories(parent_id);
  CREATE INDEX IF NOT EXISTS idx_category_budgets_month ON category_budgets(month);
  CREATE INDEX IF NOT EXISTS idx_category_merges_expires ON category_merges(expires_at);

  ${SEED_SYSTEM_CATEGORIES_SQL}
  PRAGMA user_version = 9;
`;

// US12 (E14, E15): vay mượn bạn bè. Chỉ thêm bảng/chỉ mục, giữ nguyên dữ liệu v1–v9.
const migrateV9ToV10 = `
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
  PRAGMA user_version = 10;
`;

// US26: chế độ ngân sách & giao diện trên `settings`. Chỉ thêm cột có mặc định, giữ nguyên dữ liệu v1–v10.
const ADD_BUDGET_MODE_COLUMN =
  "ALTER TABLE settings ADD COLUMN budget_mode TEXT NOT NULL DEFAULT 'DAILY_ALLOWANCE' CHECK (budget_mode IN ('DAILY_ALLOWANCE', 'MONTHLY_ONLY'));";
const ADD_THEME_MODE_COLUMN =
  "ALTER TABLE settings ADD COLUMN theme_mode TEXT NOT NULL DEFAULT 'SYSTEM' CHECK (theme_mode IN ('SYSTEM', 'LIGHT', 'DARK'));";
export const migrateV10ToV11 = `
  ${ADD_BUDGET_MODE_COLUMN}
  ${ADD_THEME_MODE_COLUMN}
  PRAGMA user_version = 11;
`;

/** v10 → v11, chỉ thêm cột còn thiếu (ALTER TABLE ADD COLUMN không có IF NOT EXISTS). */
async function runMigrateV10ToV11(db: SqlDb): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(settings)');
  const names = new Set(columns.map((c) => c.name));
  if (!names.has('budget_mode') && !names.has('theme_mode')) {
    await db.execAsync(migrateV10ToV11);
    return;
  }
  const parts = [
    names.has('budget_mode') ? '' : ADD_BUDGET_MODE_COLUMN,
    names.has('theme_mode') ? '' : ADD_THEME_MODE_COLUMN,
    'PRAGMA user_version = 11;',
  ];
  await db.execAsync(parts.filter(Boolean).join(' '));
}

/**
 * US13a: seed ví mặc định. Dùng chung cho migration v12 và `deleteAllData`. `INSERT OR IGNORE` nên chạy lại an toàn.
 */
export const SEED_DEFAULT_WALLET_SQL = `
  INSERT OR IGNORE INTO wallets
    (id, name, normalized_name, type, opening_balance, include_in_budget, status, sort_order, created_at, updated_at)
  VALUES
    ('wallet_default', 'Ví chính', 'ví chính', 'CASH', 0, 1, 'ACTIVE', 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
`;

const CREATE_WALLETS_TABLE = `
  CREATE TABLE IF NOT EXISTS wallets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 30),
    normalized_name TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL CHECK (type IN ('CASH', 'BANK', 'EWALLET', 'SAVINGS', 'OTHER')),
    opening_balance INTEGER NOT NULL DEFAULT 0 CHECK (opening_balance BETWEEN 0 AND 999999999),
    include_in_budget INTEGER NOT NULL DEFAULT 1 CHECK (include_in_budget IN (0, 1)),
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_wallets_status_sort ON wallets(status, sort_order);
`;

const ADD_DEFAULT_WALLET_COLUMN =
  "ALTER TABLE settings ADD COLUMN default_wallet_id TEXT NOT NULL DEFAULT 'wallet_default';";

/**
 * Cột của `transactions` v12 theo đúng thứ tự (v1 → v4 → v7 → v12) kèm biểu thức mặc định khi bảng cũ thiếu cột.
 * Bảng cũ luôn đủ cột v1–v11 ở bước v11 → v12; biểu thức mặc định chỉ để rebuild chịu được DB dở dang.
 */
const TRANSACTION_V12_COLUMNS: ReadonlyArray<readonly [name: string, fallback: string]> = [
  ['id', 'NULL'],
  ['type', 'NULL'],
  ['amount', 'NULL'],
  ['category_id', 'NULL'],
  ['note', 'NULL'],
  ['date', 'NULL'],
  ['created_at', 'NULL'],
  ['updated_at', 'NULL'],
  ['deleted_at', 'NULL'],
  ['source', "'MANUAL'"],
  ['recurring_occurrence_id', 'NULL'],
  ['exclude_from_report', '0'],
  ['budget_month', 'NULL'],
  ['has_splits', '0'],
  ['wallet_id', `'${DEFAULT_WALLET_ID}'`],
  ['transfer_peer_id', 'NULL'],
  ['signed_delta', 'NULL'],
];

const CREATE_TRANSACTIONS_V12 = `
  CREATE TABLE transactions_v12 (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('EXPENSE', 'INCOME', 'TRANSFER_OUT', 'TRANSFER_IN', 'ADJUSTMENT')),
    amount INTEGER NOT NULL CHECK (
      amount BETWEEN 1 AND 999999999 AND (type NOT IN ('EXPENSE', 'INCOME') OR amount <= 99999999)
    ),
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
    has_splits INTEGER NOT NULL DEFAULT 0,
    wallet_id TEXT NOT NULL DEFAULT 'wallet_default',
    transfer_peer_id TEXT,
    signed_delta INTEGER
  );
`;

/** Mọi chỉ mục của `transactions` v12 (DROP TABLE xoá chỉ mục cũ nên tạo lại đủ). */
const CREATE_TRANSACTION_INDEXES_V12 = `
  CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
  CREATE INDEX IF NOT EXISTS idx_transactions_budget_month ON transactions(budget_month);
  CREATE INDEX IF NOT EXISTS idx_transactions_occurrence ON transactions(recurring_occurrence_id);
  CREATE INDEX IF NOT EXISTS idx_transactions_wallet ON transactions(wallet_id, date);
  CREATE INDEX IF NOT EXISTS idx_transactions_transfer_peer ON transactions(transfer_peer_id);
`;

async function columnNames(db: SqlDb, table: string): Promise<Set<string>> {
  const columns = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  return new Set(columns.map((c) => c.name));
}

/**
 * US13a + US13b: v11 → v12, idempotent (chạy lại sau khi hạ `user_version` không lỗi, không mất dữ liệu).
 * Rebuild `transactions` (SQLite không sửa được CHECK bằng ALTER) để nới `type` (5 loại) và `amount` (<= 999.999.999
 * cho chuyển tiền / điều chỉnh số dư; thu/chi vẫn giữ trần 99.999.999 như v1–v11),
 * thêm `wallet_id` / `transfer_peer_id` / `signed_delta`; giữ 100% dòng và cột v1–v11, gán ví mặc định cho dòng cũ.
 * Chạy bên trong transaction của `migrate`, nên lỗi ở bất kỳ bước nào rollback toàn bộ.
 */
async function runMigrateV11ToV12(db: SqlDb): Promise<void> {
  await db.execAsync(CREATE_WALLETS_TABLE);
  await db.execAsync(SEED_DEFAULT_WALLET_SQL);

  if (!(await columnNames(db, 'settings')).has('default_wallet_id')) {
    await db.execAsync(ADD_DEFAULT_WALLET_COLUMN);
  }

  const txColumns = await columnNames(db, 'transactions');
  const needsRebuild = ['wallet_id', 'transfer_peer_id', 'signed_delta'].some((c) => !txColumns.has(c));
  if (needsRebuild) {
    // Không có khoá ngoại nào trỏ vào `transactions`; PRAGMA foreign_keys bên trong transaction là no-op của SQLite,
    // nên chỉ tắt/bật lại khi đang bật để giữ đúng trạng thái kết nối.
    const fk = await db.getFirstAsync<{ foreign_keys: number }>('PRAGMA foreign_keys');
    const fkWasOn = fk?.foreign_keys === 1;
    if (fkWasOn) await db.execAsync('PRAGMA foreign_keys = OFF;');

    const names = TRANSACTION_V12_COLUMNS.map(([name]) => name).join(', ');
    const select = TRANSACTION_V12_COLUMNS.map(([name, fallback]) => (txColumns.has(name) ? name : fallback)).join(', ');
    await db.execAsync('DROP TABLE IF EXISTS transactions_v12;');
    await db.execAsync(CREATE_TRANSACTIONS_V12);
    await db.execAsync(`INSERT INTO transactions_v12 (${names}) SELECT ${select} FROM transactions;`);
    await db.execAsync('DROP TABLE transactions; ALTER TABLE transactions_v12 RENAME TO transactions;');

    if (fkWasOn) await db.execAsync('PRAGMA foreign_keys = ON;');
  }
  await db.execAsync(CREATE_TRANSACTION_INDEXES_V12);
  await db.execAsync('PRAGMA user_version = 12;');
}

export const CURRENT_SCHEMA_VERSION = 13;

// US27: ngày hết hoãn nhắc sao lưu định kỳ trên `settings`. Chỉ thêm cột có mặc định null, giữ nguyên dữ liệu v1–v12.
const ADD_BACKUP_SNOOZE_COLUMN = 'ALTER TABLE settings ADD COLUMN backup_reminder_snoozed_until TEXT;';

/** US27: v12 → v13, idempotent, giữ nguyên dữ liệu v1–v12. */
async function runMigrateV12ToV13(db: SqlDb): Promise<void> {
  const cols = await columnNames(db, 'settings');
  if (!cols.has('backup_reminder_snoozed_until')) {
    await db.execAsync(ADD_BACKUP_SNOOZE_COLUMN);
  }
  await db.execAsync('PRAGMA user_version = 13;');
}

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
    if (current === 8) {
      await db.execAsync(migrateV8ToV9);
      current = 9;
    }
    if (current === 9) {
      await db.execAsync(migrateV9ToV10);
      current = 10;
    }
    if (current === 10) {
      await runMigrateV10ToV11(db);
      current = 11;
    }
    if (current === 11) {
      await runMigrateV11ToV12(db);
      current = 12;
    }
    if (current === 12) await runMigrateV12ToV13(db);
  }).finally(() => pendingMigrations.delete(db));

  pendingMigrations.set(db, migration);
  return migration;
}
