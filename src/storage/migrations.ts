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

const pendingMigrations = new WeakMap<SqlDb, Promise<void>>();

export function migrate(db: SqlDb): Promise<void> {
  const pending = pendingMigrations.get(db);
  if (pending) return pending;

  const migration = db.withTransactionAsync(async () => {
    const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    if (!version) throw new Error('Không đọc được phiên bản cơ sở dữ liệu.');
    if (version.user_version === 0) await db.execAsync(createSchemaV1);
  }).finally(() => pendingMigrations.delete(db));

  pendingMigrations.set(db, migration);
  return migration;
}
