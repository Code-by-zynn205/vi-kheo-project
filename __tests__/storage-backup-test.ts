import { createHash } from 'node:crypto';
import {
  buildBackupPayload,
  parseBackupJson,
  serializeBackupData,
  type BackupData,
  type BackupPayload,
} from '@/logic/backup';
import { ensureAppMeta } from '@/storage/appMeta';
import {
  exportSnapshot,
  getLastBackupRecord,
  importSnapshotAtomic,
  recordBackup,
} from '@/storage/backup';
import { initStorage } from '@/storage/db';
import { CURRENT_SCHEMA_VERSION, migrate } from '@/storage/migrations';
import { deleteAllData } from '@/storage/reset';
import { getTransactionSplits, saveTransactionWithSplits } from '@/storage/splits';
import { getSettings, updateSettings } from '@/storage/settings';
import { createTag, getTransactionTags, listTags, setTransactionTags } from '@/storage/tags';
import { getTransaction, listAllActiveTransactions, saveTransaction } from '@/storage/transactions';
import { createTransferAtomic, reconcileWalletBalance } from '@/storage/transfers';
import { archiveWallet, createWallet, getWallet, listWallets, updateWallet } from '@/storage/wallets';
import { SEED_DEFAULT_WALLET, computeAllWalletBalances } from '@/logic/wallets';
import { getBudget, setBudget } from '@/storage/budgets';
import {
  createCategory,
  getCategory,
  listCategories,
  mergeCategories,
  setCategoryHidden,
  updateCategory,
} from '@/storage/categories';
import { getCategoryBudget, listCategoryBudgets, upsertCategoryBudget } from '@/storage/categoryBudgets';
import type { GoalContribution, MonthlyBudget, SavingsGoal, Transaction } from '@/types';
import { makeTestDb } from './helpers/sqljsDb';

jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));

type TestDb = Awaited<ReturnType<typeof makeTestDb>>;

const OLD = '2026-11-20T08:00:00.000Z';
const MID = '2026-11-25T08:00:00.000Z';
const NEW = '2026-11-30T08:00:00.000Z';
const NOW = new Date('2026-12-01T03:00:00.000Z');

let db: TestDb;
const extraDbs: TestDb[] = [];

async function freshDb(): Promise<TestDb> {
  const next = await makeTestDb();
  extraDbs.push(next);
  return next;
}

function tx(id: string, patch: Partial<Transaction> = {}): Transaction {
  return {
    id,
    type: 'EXPENSE',
    amount: 35_000,
    categoryId: 'an_uong',
    date: '2026-11-30',
    createdAt: OLD,
    updatedAt: OLD,
    deletedAt: null,
    ...patch,
  };
}

function budget(month: string, amount: number, updatedAt: string): MonthlyBudget {
  return { month, amount, source: 'MANUAL', createdAt: OLD, updatedAt };
}

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
const verify = (dataJson: string, expected: string) => sha256(dataJson) === expected;

function toPayload(data: BackupData, schemaVersion = CURRENT_SCHEMA_VERSION): BackupPayload {
  return buildBackupPayload(data, schemaVersion, NOW.toISOString(), sha256(serializeBackupData(data)));
}

async function seedSource(): Promise<void> {
  await saveTransaction(tx('t1', { note: 'phở', updatedAt: MID }));
  await saveTransaction(tx('t2', { type: 'INCOME', categoryId: null, amount: 2_000_000 }));
  await saveTransaction(tx('t3', { amount: 10_000, deletedAt: MID, updatedAt: MID }));
  await setBudget(budget('2026-10', 2_500_000, OLD));
  await setBudget(budget('2026-11', 3_000_000, MID));
  await updateSettings({ reminderEnabled: true, reminderTime: '20:30', onboardingDoneAt: OLD, reminderInviteShownAt: MID });
  await ensureAppMeta('2026-11-01', () => 'install-source');
}

async function tableDump(target: TestDb) {
  return {
    transactions: await target.getAllAsync('SELECT * FROM transactions ORDER BY id'),
    budgets: await target.getAllAsync('SELECT * FROM monthly_budgets ORDER BY month'),
    settings: await target.getAllAsync('SELECT * FROM settings'),
    appMeta: await target.getAllAsync('SELECT * FROM app_meta'),
    backups: await target.getAllAsync('SELECT * FROM backup_records'),
  };
}

beforeEach(async () => {
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => {
  db.close();
  for (const extra of extraDbs.splice(0)) extra.close();
});

describe('exportSnapshot', () => {
  test('đọc đủ dữ liệu gồm xoá mềm, không có install_id, schemaVersion từ SQLite', async () => {
    await seedSource();
    const snapshot = await exportSnapshot(NOW);

    expect(snapshot.exportedAt).toBe(NOW.toISOString());
    expect(snapshot.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(snapshot.data.transactions.map((t) => t.id).sort()).toEqual(['t1', 't2', 't3']);
    expect(snapshot.data.transactions.find((t) => t.id === 't3')?.deletedAt).toBe(MID);
    expect(snapshot.data.monthlyBudgets.map((b) => b.month)).toEqual(['2026-10', '2026-11']);
    expect(snapshot.data.settings).toEqual({
      budgetMode: 'DAILY_ALLOWANCE',
      themeMode: 'SYSTEM',
      defaultWalletId: 'wallet_default',
      reminderEnabled: true,
      reminderTime: '20:30',
      weekStartsOn: 'MONDAY',
      onboardingDoneAt: OLD,
      reminderInviteShownAt: MID,
    });
    expect(snapshot.data.appMeta).toEqual({ firstOpenDate: '2026-11-01' });
    expect(JSON.stringify(snapshot)).not.toContain('install-source');
    expect(JSON.stringify(snapshot)).not.toMatch(/install/i);
  });
});

describe('B1: xuất JSON rồi khôi phục lên DB trống', () => {
  test('mọi giao dịch, ngân sách, cài đặt và firstOpenDate khớp 100%, file qua parseBackupJson', async () => {
    await seedSource();
    const snapshot = await exportSnapshot(NOW);
    const raw = JSON.stringify(toPayload(snapshot.data, snapshot.schemaVersion));
    const parsed = parseBackupJson(raw, CURRENT_SCHEMA_VERSION, verify);
    if (!parsed.ok) throw new Error(`parse lỗi: ${parsed.code}`);
    const sourceTransactions = await db.getAllAsync('SELECT * FROM transactions ORDER BY id');
    const sourceBudgets = await db.getAllAsync('SELECT * FROM monthly_budgets ORDER BY month');

    // Máy mới: đã khởi tạo, đã có app_meta với ngày mở hôm nay (muộn hơn file).
    const target = await freshDb();
    await initStorage(target);
    await ensureAppMeta('2026-12-01', () => 'install-target');

    const summary = await importSnapshotAtomic(parsed.payload, CURRENT_SCHEMA_VERSION, NOW, () => 'record-1');

    expect(summary).toEqual({ importedTransactions: 3, importedBudgets: 2, totalProcessed: 5 });
    expect(await target.getAllAsync('SELECT * FROM transactions ORDER BY id')).toEqual(sourceTransactions);
    expect(await target.getAllAsync('SELECT * FROM monthly_budgets ORDER BY month')).toEqual(sourceBudgets);
    expect(await getSettings()).toEqual({ ...snapshot.data.settings, backupReminderSnoozedUntil: null });
    expect(await target.getFirstAsync('SELECT * FROM app_meta')).toEqual({
      id: 1,
      install_id: 'install-target', // BR-128: không mang installId của máy cũ
      first_open_date: '2026-11-01',
    });
    expect(await getLastBackupRecord()).toEqual({
      id: 'record-1',
      kind: 'IMPORT_JSON',
      createdAt: NOW.toISOString(),
      schemaVersion: CURRENT_SCHEMA_VERSION,
      recordCount: 5,
      checksum: parsed.payload.checksum,
    });
  });

  test('DB hoàn toàn chưa có app_meta: tạo mới với firstOpenDate của file và installId của máy', async () => {
    await seedSource();
    const snapshot = await exportSnapshot(NOW);
    const target = await freshDb();
    await initStorage(target);

    await importSnapshotAtomic(toPayload(snapshot.data), CURRENT_SCHEMA_VERSION, NOW, () => 'new-install');

    expect(await target.getFirstAsync('SELECT * FROM app_meta')).toEqual({
      id: 1,
      install_id: 'new-install',
      first_open_date: '2026-11-01',
    });
  });
});

describe('B4: gộp xung đột theo updatedAt (BR-93)', () => {
  test('transactions và monthly_budgets: bản file mới hơn thắng, bản file cũ hơn thua, id mới được thêm', async () => {
    await saveTransaction(tx('newer-in-file', { amount: 1_000, updatedAt: OLD }));
    await saveTransaction(tx('older-in-file', { amount: 2_000, updatedAt: NEW, note: 'máy' }));
    await saveTransaction(tx('same-time', { amount: 3_000, updatedAt: MID }));
    await setBudget(budget('2026-09', 1_000_000, OLD));
    await setBudget(budget('2026-10', 2_000_000, NEW));
    await setBudget(budget('2026-08', 500_000, MID));
    await ensureAppMeta('2026-11-10', () => 'install-local');

    const data: BackupData = {
      transactions: [
        tx('newer-in-file', { amount: 9_000, note: 'từ file', updatedAt: NEW, deletedAt: NEW }),
        tx('older-in-file', { amount: 8_000, updatedAt: OLD }),
        tx('same-time', { amount: 7_000, updatedAt: MID }),
        tx('only-in-file', { amount: 6_000, updatedAt: MID }),
      ],
      monthlyBudgets: [
        budget('2026-09', 1_111_111, NEW),
        budget('2026-10', 2_222_222, OLD),
        budget('2026-08', 555_555, MID),
        budget('2026-07', 700_000, OLD),
      ],
      settings: { reminderEnabled: false, reminderTime: '21:00', weekStartsOn: 'MONDAY', onboardingDoneAt: null, reminderInviteShownAt: null },
      appMeta: { firstOpenDate: '2026-11-15' },
    };

    const summary = await importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW, () => 'rec');

    expect(summary).toEqual({ importedTransactions: 2, importedBudgets: 2, totalProcessed: 8 });
    // Giao dịch: file mới hơn ghi đè mọi cột kể cả deleted_at.
    expect(await getTransaction('newer-in-file')).toMatchObject({ amount: 9_000, note: 'từ file', updatedAt: NEW, deletedAt: NEW });
    expect(await getTransaction('older-in-file')).toMatchObject({ amount: 2_000, note: 'máy', updatedAt: NEW });
    expect(await getTransaction('same-time')).toMatchObject({ amount: 3_000 });
    expect(await getTransaction('only-in-file')).toMatchObject({ amount: 6_000 });
    // Ngân sách.
    expect(await getBudget('2026-09')).toMatchObject({ amount: 1_111_111, updatedAt: NEW });
    expect(await getBudget('2026-10')).toMatchObject({ amount: 2_000_000, updatedAt: NEW });
    expect(await getBudget('2026-08')).toMatchObject({ amount: 500_000 });
    expect(await getBudget('2026-07')).toMatchObject({ amount: 700_000 });
    expect(await db.getAllAsync('SELECT month FROM monthly_budgets')).toHaveLength(4);
  });

  test('so sánh theo thời điểm thật, không theo chuỗi, khi hai ISO khác múi giờ', async () => {
    await saveTransaction(tx('tz', { amount: 1_000, updatedAt: '2026-11-30T10:00:00.000Z' }));
    const data: BackupData = {
      transactions: [tx('tz', { amount: 2_000, updatedAt: '2026-11-30T16:30:00.000+07:00' })], // = 09:30Z, cũ hơn
      monthlyBudgets: [],
      settings: { reminderEnabled: false, reminderTime: '21:00', weekStartsOn: 'MONDAY', onboardingDoneAt: null, reminderInviteShownAt: null },
      appMeta: { firstOpenDate: '2026-11-30' },
    };
    await importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW);
    expect(await getTransaction('tz')).toMatchObject({ amount: 1_000 });
  });
});

describe('firstOpenDate và install_id', () => {
  const emptyData = (firstOpenDate: string): BackupData => ({
    transactions: [],
    monthlyBudgets: [],
    settings: { reminderEnabled: false, reminderTime: '21:00', weekStartsOn: 'MONDAY', onboardingDoneAt: null, reminderInviteShownAt: null },
    appMeta: { firstOpenDate },
  });

  test('file có firstOpenDate sớm hơn → lùi về sớm hơn, giữ install_id máy', async () => {
    await ensureAppMeta('2026-11-20', () => 'install-local');
    await importSnapshotAtomic(toPayload(emptyData('2026-11-05')), CURRENT_SCHEMA_VERSION, NOW);
    expect(await db.getFirstAsync('SELECT * FROM app_meta')).toEqual({
      id: 1, install_id: 'install-local', first_open_date: '2026-11-05',
    });
  });

  test('file có firstOpenDate muộn hơn → giữ ngày sớm hơn trên máy', async () => {
    await ensureAppMeta('2026-11-20', () => 'install-local');
    await importSnapshotAtomic(toPayload(emptyData('2026-11-28')), CURRENT_SCHEMA_VERSION, NOW);
    expect(await db.getFirstAsync('SELECT * FROM app_meta')).toEqual({
      id: 1, install_id: 'install-local', first_open_date: '2026-11-20',
    });
  });
});

describe('settings khi khôi phục', () => {
  test('cập nhật nhắc nhở, giữ mốc onboarding trên máy khi file không có, bỏ giờ nhắc sai định dạng', async () => {
    await updateSettings({ onboardingDoneAt: OLD, reminderTime: '19:00' });
    const data: BackupData = {
      transactions: [],
      monthlyBudgets: [],
      settings: { reminderEnabled: true, reminderTime: '25:99', weekStartsOn: 'MONDAY', onboardingDoneAt: null, reminderInviteShownAt: MID },
      appMeta: { firstOpenDate: '2026-11-01' },
    };
    await importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW);
    expect(await getSettings()).toEqual({
      budgetMode: 'DAILY_ALLOWANCE',
      themeMode: 'SYSTEM',
      defaultWalletId: 'wallet_default',
      reminderEnabled: true,
      reminderTime: '19:00',
      weekStartsOn: 'MONDAY',
      onboardingDoneAt: OLD,
      reminderInviteShownAt: MID,
      backupReminderSnoozedUntil: null,
    });
  });
});

describe('nâng cấp schema và từ chối bản mới hơn', () => {
  test('payload v1 (settings thiếu reminderInviteShownAt) được tự nâng cấp và khôi phục sạch (B5)', async () => {
    const base = toPayload({
      transactions: [tx('v1-tx', { note: 'cũ' })],
      monthlyBudgets: [budget('2026-11', 1_500_000, OLD)],
      settings: { reminderEnabled: true, reminderTime: '20:00', weekStartsOn: 'MONDAY', onboardingDoneAt: OLD, reminderInviteShownAt: null },
      appMeta: { firstOpenDate: '2026-11-01' },
    }, 1);
    const { reminderInviteShownAt: _omit, ...v1Settings } = base.data.settings;
    const v1 = { ...base, data: { ...base.data, settings: v1Settings } } as unknown as BackupPayload;

    const summary = await importSnapshotAtomic(v1, CURRENT_SCHEMA_VERSION, NOW, () => 'rec-v1');

    expect(summary).toEqual({ importedTransactions: 1, importedBudgets: 1, totalProcessed: 2 });
    expect(await getTransaction('v1-tx')).toMatchObject({ note: 'cũ', amount: 35_000 });
    expect(await getSettings()).toMatchObject({ reminderEnabled: true, reminderTime: '20:00', reminderInviteShownAt: null });
    expect(await getLastBackupRecord()).toMatchObject({ id: 'rec-v1', schemaVersion: CURRENT_SCHEMA_VERSION });
  });

  test('schemaVersion lớn hơn bản app → ném lỗi và không đụng DB', async () => {
    await seedSource();
    const before = await tableDump(db);
    const newer = toPayload((await exportSnapshot(NOW)).data, CURRENT_SCHEMA_VERSION + 1);
    await expect(importSnapshotAtomic(newer)).rejects.toThrow('ERR_IMPORT_NEWER_SCHEMA');
    expect(await tableDump(db)).toEqual(before);
  });
});

describe('EC-13: lỗi giữa chừng rollback toàn bộ', () => {
  test('trigger làm lỗi ở bước ghi backup_records → mọi thay đổi trước đó bị hoàn tác', async () => {
    await saveTransaction(tx('local', { amount: 4_000, updatedAt: OLD }));
    await setBudget(budget('2026-10', 2_000_000, OLD));
    await updateSettings({ reminderEnabled: false, reminderTime: '19:00' });
    await ensureAppMeta('2026-11-20', () => 'install-local');
    await db.execAsync(`
      CREATE TRIGGER fail_backup_insert BEFORE INSERT ON backup_records
      BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
    `);
    const before = await tableDump(db);

    const data: BackupData = {
      transactions: [tx('local', { amount: 9_999, updatedAt: NEW }), tx('brand-new')],
      monthlyBudgets: [budget('2026-10', 9_000_000, NEW), budget('2026-09', 1_000_000, NEW)],
      settings: { reminderEnabled: true, reminderTime: '07:00', weekStartsOn: 'MONDAY', onboardingDoneAt: NEW, reminderInviteShownAt: NEW },
      appMeta: { firstOpenDate: '2026-01-01' },
    };

    await expect(importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW)).rejects.toThrow('simulated failure');

    expect(await tableDump(db)).toEqual(before);
    expect(await getTransaction('brand-new')).toBeNull();
    expect(await getTransaction('local')).toMatchObject({ amount: 4_000 });
    expect(await getLastBackupRecord()).toBeNull();
  });

  test('dữ liệu vi phạm CHECK của SQLite (số tiền 0) cũng rollback hết', async () => {
    await saveTransaction(tx('local'));
    const before = await tableDump(db);
    const data: BackupData = {
      transactions: [tx('ok-first'), tx('bad', { amount: 0 })],
      monthlyBudgets: [],
      settings: { reminderEnabled: false, reminderTime: '21:00', weekStartsOn: 'MONDAY', onboardingDoneAt: null, reminderInviteShownAt: null },
      appMeta: { firstOpenDate: '2026-11-01' },
    };
    await expect(importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW)).rejects.toThrow('CHECK constraint failed');
    expect(await tableDump(db)).toEqual(before);
  });
});

describe('recordBackup & getLastBackupRecord', () => {
  test('chưa có bản ghi → null; lấy dòng mới nhất theo created_at rồi thứ tự ghi', async () => {
    expect(await getLastBackupRecord()).toBeNull();

    const csv = await recordBackup(
      { kind: 'EXPORT_CSV', createdAt: MID, schemaVersion: 3, recordCount: 2, checksum: null },
      () => 'csv-1',
    );
    expect(csv).toEqual({ id: 'csv-1', kind: 'EXPORT_CSV', createdAt: MID, schemaVersion: 3, recordCount: 2, checksum: null });
    await recordBackup({ kind: 'EXPORT_JSON_FULL', createdAt: NEW, schemaVersion: 3, recordCount: 7, checksum: 'abc' }, () => 'json-1');
    await recordBackup({ kind: 'EXPORT_JSON_FULL', createdAt: OLD, schemaVersion: 3, recordCount: 1, checksum: 'old' }, () => 'json-0');

    expect(await getLastBackupRecord()).toEqual({
      id: 'json-1', kind: 'EXPORT_JSON_FULL', createdAt: NEW, schemaVersion: 3, recordCount: 7, checksum: 'abc',
    });

    await recordBackup({ kind: 'IMPORT_JSON', createdAt: NEW, schemaVersion: 3, recordCount: 4, checksum: 'x' }, () => 'import-1');
    expect(await getLastBackupRecord()).toMatchObject({ id: 'import-1' }); // cùng created_at → ghi sau lên trước
  });

  test('CHECK chặn kind lạ', async () => {
    await expect(
      recordBackup({ kind: 'EXPORT_XML' as 'EXPORT_CSV', createdAt: NEW, schemaVersion: 3, recordCount: 0, checksum: null }),
    ).rejects.toThrow('CHECK constraint failed');
  });
});

test('deleteAllData xoá cả backup_records (BR-129)', async () => {
  await recordBackup({ kind: 'EXPORT_CSV', createdAt: NEW, schemaVersion: 3, recordCount: 1, checksum: null });
  expect(await getLastBackupRecord()).not.toBeNull();
  await deleteAllData();
  expect(await getLastBackupRecord()).toBeNull();
});

describe('migration v1 → v2 → v3 giữ dữ liệu', () => {
  const v1Schema = `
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
  `;

  async function seedV1(target: TestDb): Promise<void> {
    await target.execAsync(v1Schema);
    await target.runAsync('INSERT INTO transactions VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)', ['a', 'EXPENSE', 35000, 'an_uong', 'phở', '2026-11-26', 'c1', 'u1']);
    await target.runAsync('INSERT INTO transactions VALUES (?, ?, ?, NULL, NULL, ?, ?, ?, ?)', ['b', 'INCOME', 500000, '2026-11-25', 'c2', 'u2', 'd2']);
    await target.runAsync('INSERT INTO monthly_budgets VALUES (?, ?, ?, ?, ?)', ['2026-11', 3000000, 'MANUAL', 'c3', 'u3']);
    await target.runAsync('INSERT INTO settings (id, reminder_enabled, reminder_time, onboarding_done_at) VALUES (1, 1, ?, ?)', ['20:30', OLD]);
    await target.runAsync('INSERT INTO app_meta VALUES (1, ?, ?)', ['install-1', '2026-11-20']);
  }

  const snapshot = async (target: TestDb) => ({
    // Chỉ các cột có từ schema v1: v4 thêm cột mới (source, recurring_occurrence_id, reserve_fixed_costs).
    transactions: await target.getAllAsync(
      `SELECT id, type, amount, category_id, note, date, created_at, updated_at, deleted_at
       FROM transactions ORDER BY id`,
    ),
    budgets: await target.getAllAsync('SELECT month, amount, source, created_at, updated_at FROM monthly_budgets'),
    appMeta: await target.getAllAsync('SELECT * FROM app_meta'),
  });

  test('v1 → v4: dữ liệu v1 còn nguyên, có backup_records rỗng, export/import chạy được', async () => {
    const legacy = await freshDb();
    await seedV1(legacy);
    await legacy.execAsync('PRAGMA user_version = 1');
    const before = await snapshot(legacy);

    await migrate(legacy);
    await initStorage(legacy);

    expect(await legacy.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
    expect(await snapshot(legacy)).toEqual(before);
    expect(await legacy.getFirstAsync('SELECT * FROM settings')).toEqual({
      id: 1, reminder_enabled: 1, reminder_time: '20:30', week_starts_on: 'MONDAY',
      onboarding_done_at: OLD, reminder_invite_shown_at: null,
      budget_mode: 'DAILY_ALLOWANCE', theme_mode: 'SYSTEM', default_wallet_id: 'wallet_default',
      backup_reminder_snoozed_until: null,
    });
    expect(await legacy.getAllAsync('SELECT * FROM backup_records')).toEqual([]);

    const exported = await exportSnapshot(NOW);
    expect(exported.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(exported.data.transactions.map((t) => t.id)).toEqual(['b', 'a']);
  });

  test('v2 → v4: dữ liệu v2 còn nguyên', async () => {
    const legacy = await freshDb();
    await seedV1(legacy);
    await legacy.execAsync('ALTER TABLE settings ADD COLUMN reminder_invite_shown_at TEXT; PRAGMA user_version = 2;');
    await legacy.runAsync('UPDATE settings SET reminder_invite_shown_at = ?', [MID]);
    const before = await snapshot(legacy);

    await migrate(legacy);

    expect(await legacy.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
    expect(await snapshot(legacy)).toEqual(before);
    expect(await legacy.getFirstAsync('SELECT reminder_invite_shown_at FROM settings')).toEqual({ reminder_invite_shown_at: MID });

    await migrate(legacy); // chạy lại không đổi
    expect(await snapshot(legacy)).toEqual(before);
  });
});

describe('US24: nhãn trong sao lưu (tương thích ngược)', () => {
  const tagA = { id: 'g1', name: 'Đồ Án', normalizedName: 'do an', color: 'primary' as const, createdAt: OLD };
  const tagB = { id: 'g2', name: 'cuoi-tuan', normalizedName: 'cuoi-tuan', color: 'khac' as const, createdAt: MID };

  function baseData(extra: Partial<BackupData> = {}): BackupData {
    return {
      transactions: [tx('t1', { note: 'phở' }), tx('t2')],
      monthlyBudgets: [],
      settings: {
        reminderEnabled: false, reminderTime: '21:00', weekStartsOn: 'MONDAY',
        onboardingDoneAt: null, reminderInviteShownAt: null,
      },
      appMeta: { firstOpenDate: '2026-11-01' },
      ...extra,
    };
  }

  test('file cũ (<= v3) không có tags/transactionTags: parse và import thành công, nhãn trên máy giữ nguyên', async () => {
    await createTag('giu-lai', { newId: () => 'local' });
    await saveTransaction(tx('t1', { updatedAt: OLD }));
    await setTransactionTags('t1', ['local']);

    const old = toPayload(baseData({ transactions: [tx('t1', { updatedAt: NEW }), tx('t2')] }), 3);
    expect(serializeBackupData(old.data)).not.toContain('tags');
    const parsed = parseBackupJson(JSON.stringify(old), CURRENT_SCHEMA_VERSION, verify);
    if (!parsed.ok) throw new Error(`parse lỗi: ${parsed.code}`);

    const summary = await importSnapshotAtomic(parsed.payload, CURRENT_SCHEMA_VERSION, NOW, () => 'rec-old');
    expect(summary).toEqual({ importedTransactions: 2, importedBudgets: 0, totalProcessed: 2 });
    expect((await getTransactionTags('t1')).map((t) => t.id)).toEqual(['local']);
    expect((await listTags()).map((t) => t.id)).toEqual(['local']);
  });

  test('khoá dữ liệu của file cũ không đổi (checksum cũ vẫn hợp lệ) khi không có hai mảng US24', () => {
    expect(Object.keys(JSON.parse(serializeBackupData(baseData())))).toEqual([
      'transactions', 'monthlyBudgets', 'settings', 'appMeta',
    ]);
  });

  test('exportSnapshot xuất tags và transactionTags (mảng rỗng khi chưa có), parse + checksum hợp lệ', async () => {
    const empty = await exportSnapshot(NOW);
    expect(empty.data.tags).toEqual([]);
    expect(empty.data.transactionTags).toEqual([]);

    await saveTransaction(tx('t1'));
    await createTag('Đồ Án', { now: new Date(OLD), newId: () => 'g1' });
    await createTag('#cuoi-tuan', { now: new Date(MID), newId: () => 'g2', color: 'khac' });
    await setTransactionTags('t1', ['g2', 'g1']);

    const snapshot = await exportSnapshot(NOW);
    expect(snapshot.data.tags).toEqual([tagA, tagB]);
    expect(snapshot.data.transactionTags).toEqual([
      { transactionId: 't1', tagId: 'g1' },
      { transactionId: 't1', tagId: 'g2' },
    ]);
    const raw = JSON.stringify(toPayload(snapshot.data, snapshot.schemaVersion));
    expect(parseBackupJson(raw, CURRENT_SCHEMA_VERSION, verify).ok).toBe(true);
  });

  test('xuất rồi khôi phục lên DB trống: nhãn và liên kết khớp 100%', async () => {
    await saveTransaction(tx('t1'));
    await createTag('Đồ Án', { now: new Date(OLD), newId: () => 'g1' });
    await createTag('cuoi-tuan', { now: new Date(MID), newId: () => 'g2', color: 'khac' });
    await setTransactionTags('t1', ['g1', 'g2']);
    const snapshot = await exportSnapshot(NOW);
    const raw = JSON.stringify(toPayload(snapshot.data, snapshot.schemaVersion));
    const parsed = parseBackupJson(raw, CURRENT_SCHEMA_VERSION, verify);
    if (!parsed.ok) throw new Error('parse lỗi');
    const sourceTags = await db.getAllAsync('SELECT * FROM tags ORDER BY id');
    const sourceLinks = await db.getAllAsync('SELECT * FROM transaction_tags ORDER BY tag_id');

    const target = await freshDb();
    await initStorage(target);
    await importSnapshotAtomic(parsed.payload, CURRENT_SCHEMA_VERSION, NOW, () => 'rec-1');

    expect(await target.getAllAsync('SELECT * FROM tags ORDER BY id')).toEqual(sourceTags);
    expect(await target.getAllAsync('SELECT * FROM transaction_tags ORDER BY tag_id')).toEqual(sourceLinks);
  });

  test('nhãn trùng normalized_name với nhãn trên máy dùng lại nhãn trên máy, liên kết trỏ về id máy', async () => {
    await createTag('do an', { now: new Date(OLD), newId: () => 'local-doan' });
    const data = baseData({ tags: [tagA], transactionTags: [{ transactionId: 't1', tagId: 'g1' }] });
    await importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW, () => 'rec-dup');

    expect((await listTags()).map((t) => t.id)).toEqual(['local-doan']);
    expect((await getTransactionTags('t1')).map((t) => t.id)).toEqual(['local-doan']);
  });

  test('khoản giữ bản trên máy (mới hơn) không bị đổi nhãn; khoản được ghi từ file thì thay nhãn theo file', async () => {
    await saveTransaction(tx('t1', { updatedAt: NEW }));
    await saveTransaction(tx('t2', { updatedAt: OLD }));
    await createTag('may', { now: new Date(OLD), newId: () => 'local' });
    await setTransactionTags('t1', ['local']);
    await setTransactionTags('t2', ['local']);

    const data = baseData({
      transactions: [tx('t1', { updatedAt: MID }), tx('t2', { updatedAt: NEW })],
      tags: [tagB],
      transactionTags: [{ transactionId: 't1', tagId: 'g2' }, { transactionId: 't2', tagId: 'g2' }],
    });
    await importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW, () => 'rec-merge');

    expect((await getTransactionTags('t1')).map((t) => t.id)).toEqual(['local']);
    expect((await getTransactionTags('t2')).map((t) => t.id)).toEqual(['g2']);
  });

  test('file có tags nhưng không có transactionTags: không đụng liên kết trên máy', async () => {
    await saveTransaction(tx('t1', { updatedAt: OLD }));
    await createTag('may', { now: new Date(OLD), newId: () => 'local' });
    await setTransactionTags('t1', ['local']);

    const data = baseData({ transactions: [tx('t1', { updatedAt: NEW })], tags: [tagA] });
    await importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW, () => 'rec-partial');

    expect((await getTransactionTags('t1')).map((t) => t.id)).toEqual(['local']);
    expect((await listTags()).map((t) => t.id).sort()).toEqual(['g1', 'local']);
  });

  test('liên kết trỏ tới nhãn không tồn tại bị bỏ qua; mỗi khoản tối đa 5 nhãn', async () => {
    const many = ['a', 'b', 'c', 'd', 'e', 'f'].map((n, i) => ({
      id: `m${i}`, name: n, normalizedName: n, color: 'primary' as const, createdAt: OLD,
    }));
    const data = baseData({
      tags: many,
      transactionTags: [
        { transactionId: 't1', tagId: 'ghost' },
        ...many.map((m) => ({ transactionId: 't2', tagId: m.id })),
      ],
    });
    await importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW, () => 'rec-cap');

    expect(await getTransactionTags('t1')).toEqual([]);
    expect(await getTransactionTags('t2')).toHaveLength(5);
  });

  test('lỗi giữa chừng khi khôi phục nhãn: rollback toàn bộ', async () => {
    await createTag('may', { now: new Date(OLD), newId: () => 'local' });
    const before = await tableDump(db);
    const beforeTags = await db.getAllAsync('SELECT * FROM tags');
    await db.execAsync(`
      CREATE TRIGGER fail_tag BEFORE INSERT ON tags WHEN NEW.id = 'g2'
      BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
    `);
    const data = baseData({ tags: [tagA, tagB], transactionTags: [{ transactionId: 't1', tagId: 'g1' }] });

    await expect(importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW)).rejects.toThrow('simulated failure');
    expect(await tableDump(db)).toEqual(before);
    expect(await db.getAllAsync('SELECT * FROM tags')).toEqual(beforeTags);
    expect(await db.getAllAsync('SELECT * FROM transaction_tags')).toEqual([]);
  });

  test.each([
    ['tags không phải mảng', { tags: 'x' }],
    ['nhãn tên rỗng', { tags: [{ ...tagA, name: '' }] }],
    ['nhãn tên dài hơn 20 ký tự', { tags: [{ ...tagA, name: 'a'.repeat(21) }] }],
    ['nhãn màu không hợp lệ', { tags: [{ ...tagA, color: '#ff0000' }] }],
    ['nhãn thiếu id', { tags: [{ ...tagA, id: '' }] }],
    ['transactionTags không phải mảng', { transactionTags: {} }],
    ['liên kết thiếu tagId', { transactionTags: [{ transactionId: 't1' }] }],
  ])('parseBackupJson từ chối file có %s', (_name, extra) => {
    const file = { ...toPayload(baseData()), data: { ...baseData(), ...extra } };
    expect(parseBackupJson(JSON.stringify(file), CURRENT_SCHEMA_VERSION)).toEqual({
      ok: false, code: 'ERR_IMPORT_INVALID_FILE',
    });
  });
});

describe('US15: chia tiền nhóm trong sao lưu (tương thích ngược)', () => {
  const settings = {
    reminderEnabled: false, reminderTime: '21:00', weekStartsOn: 'MONDAY' as const,
    onboardingDoneAt: null, reminderInviteShownAt: null,
  };
  const baseData = (extra: Partial<BackupData> = {}): BackupData => ({
    transactions: [tx('t1')], monthlyBudgets: [], settings, appMeta: { firstOpenDate: '2026-11-01' }, ...extra,
  });

  async function seedSplit(target: TestDb = db) {
    const stamp = (n: number) => `2026-11-2${n}T08:00:00.000Z`;
    await target.runAsync(
      "INSERT INTO split_groups (id, name, status, created_at, updated_at) VALUES ('g1', 'Phòng 302', 'ACTIVE', ?, ?)",
      [stamp(0), stamp(1)],
    );
    for (const [id, name, me] of [['m1', 'Tôi', 1], ['m2', 'An', 0], ['m3', 'Bình', 0]] as const) {
      await target.runAsync(
        'INSERT INTO split_members (id, group_id, display_name, is_me, created_at) VALUES (?, ?, ?, ?, ?)',
        [id, 'g1', name, me, stamp(0)],
      );
    }
    await target.runAsync(
      `INSERT INTO split_expenses (id, group_id, payer_member_id, amount, note, category_id, split_method, date, my_transaction_id, created_at, deleted_at)
       VALUES ('e1', 'g1', 'm1', 300000, 'Ăn lẩu', 'an_uong', 'PERCENT', '2026-11-25', 't-split', ?, NULL)`,
      [stamp(5)],
    );
    for (const [id, member, amount, percent] of [['s1', 'm1', 150000, 50], ['s2', 'm2', 90000, 30], ['s3', 'm3', 60000, null]] as const) {
      await target.runAsync(
        'INSERT INTO split_shares (id, expense_id, member_id, share_amount, percent) VALUES (?, ?, ?, ?, ?)',
        [id, 'e1', member, amount, percent],
      );
    }
    await target.runAsync(
      `INSERT INTO settlements (id, group_id, from_member_id, to_member_id, amount, date, note, created_at, deleted_at)
       VALUES ('st1', 'g1', 'm2', 'm1', 90000, '2026-11-26', 'Trả lẩu', ?, NULL)`,
      [stamp(6)],
    );
    await target.runAsync(
      `INSERT INTO settlements (id, group_id, from_member_id, to_member_id, amount, date, created_at, deleted_at)
       VALUES ('st2', 'g1', 'm3', 'm1', 5000, '2026-11-26', ?, ?)`,
      [stamp(6), stamp(7)],
    );
  }

  const splitDump = async (target: TestDb) => ({
    groups: await target.getAllAsync('SELECT * FROM split_groups ORDER BY id'),
    members: await target.getAllAsync('SELECT * FROM split_members ORDER BY id'),
    expenses: await target.getAllAsync('SELECT * FROM split_expenses ORDER BY id'),
    shares: await target.getAllAsync('SELECT * FROM split_shares ORDER BY id'),
    settlements: await target.getAllAsync('SELECT * FROM settlements ORDER BY id'),
  });

  test('chưa dùng chia tiền nhóm: exportSnapshot không có khoá split, serialize giữ nguyên khoá <= v5', async () => {
    const snapshot = await exportSnapshot(NOW);
    for (const key of ['splitGroups', 'splitMembers', 'splitExpenses', 'splitShares', 'settlements']) {
      expect(snapshot.data).not.toHaveProperty(key);
    }
    expect(Object.keys(JSON.parse(serializeBackupData(baseData({ splitGroups: [], settlements: [] }))))).toEqual([
      'transactions', 'monthlyBudgets', 'settings', 'appMeta',
    ]);
  });

  test('giao dịch source = SPLIT được xuất, parse (checksum) và khôi phục giữ nguyên source', async () => {
    await saveTransaction(tx('t-split', { source: 'SPLIT', amount: 100_000 }));
    const snapshot = await exportSnapshot(NOW);
    expect(snapshot.data.transactions.find((t) => t.id === 't-split')?.source).toBe('SPLIT');
    const raw = JSON.stringify(toPayload(snapshot.data, snapshot.schemaVersion));
    const parsed = parseBackupJson(raw, CURRENT_SCHEMA_VERSION, verify);
    if (!parsed.ok) throw new Error(`parse lỗi: ${parsed.code}`);

    const target = await freshDb();
    await initStorage(target);
    await importSnapshotAtomic(parsed.payload, CURRENT_SCHEMA_VERSION, NOW, () => 'rec-split-tx');
    expect(await target.getFirstAsync('SELECT source, amount FROM transactions WHERE id = ?', ['t-split'])).toEqual({
      source: 'SPLIT', amount: 100_000,
    });
  });

  test('xuất rồi khôi phục lên DB trống: nhóm, thành viên, khoản chung, phần chia, thanh toán khớp 100%', async () => {
    await saveTransaction(tx('t-split', { source: 'SPLIT', amount: 150_000 }));
    await seedSplit();
    const snapshot = await exportSnapshot(NOW);
    expect(snapshot.data.splitGroups).toHaveLength(1);
    expect(snapshot.data.splitMembers?.map((m) => m.displayName)).toEqual(['Tôi', 'An', 'Bình']);
    expect(snapshot.data.splitExpenses?.[0]).toMatchObject({ id: 'e1', myTransactionId: 't-split', splitMethod: 'PERCENT' });
    expect(snapshot.data.splitShares?.map((s) => s.percent)).toEqual([50, 30, undefined]);
    expect(snapshot.data.settlements?.map((s) => s.id).sort()).toEqual(['st1', 'st2']);

    const raw = JSON.stringify(toPayload(snapshot.data, snapshot.schemaVersion));
    const parsed = parseBackupJson(raw, CURRENT_SCHEMA_VERSION, verify);
    if (!parsed.ok) throw new Error(`parse lỗi: ${parsed.code}`);
    const source = await splitDump(db);

    const target = await freshDb();
    await initStorage(target);
    const summary = await importSnapshotAtomic(parsed.payload, CURRENT_SCHEMA_VERSION, NOW, () => 'rec-split');
    expect(await splitDump(target)).toEqual(source);
    expect(summary.totalProcessed).toBe(1 + 1 + 1 + 2); // giao dịch + nhóm + khoản chung + thanh toán

    // Nhập lại lần hai không nhân bản dữ liệu.
    await importSnapshotAtomic(parsed.payload, CURRENT_SCHEMA_VERSION, NOW, () => 'rec-split-2');
    expect(await splitDump(target)).toEqual(source);
  });

  test('checksum bao gồm dữ liệu chia tiền nhóm: file bị sửa phần split bị từ chối', async () => {
    await seedSplit();
    const snapshot = await exportSnapshot(NOW);
    const payload = toPayload(snapshot.data, snapshot.schemaVersion);
    expect(serializeBackupData(snapshot.data)).toContain('"splitGroups"');
    expect(parseBackupJson(JSON.stringify(payload), CURRENT_SCHEMA_VERSION, verify).ok).toBe(true);

    const tampered = JSON.parse(JSON.stringify(payload));
    tampered.data.splitExpenses[0].amount = 1_000;
    expect(parseBackupJson(JSON.stringify(tampered), CURRENT_SCHEMA_VERSION, verify)).toEqual({
      ok: false, code: 'ERR_IMPORT_INVALID_FILE',
    });
  });

  test('trùng id: nhóm chỉ ghi đè khi updatedAt mới hơn; khoản chung/thanh toán nhận dấu xoá mềm từ file', async () => {
    await seedSplit();
    const snapshot = await exportSnapshot(NOW);
    const data = JSON.parse(JSON.stringify(snapshot.data)) as BackupData;
    data.splitGroups![0] = { ...data.splitGroups![0], name: 'Đổi tên', status: 'ARCHIVED', updatedAt: NEW };
    data.splitExpenses![0] = { ...data.splitExpenses![0], deletedAt: NEW };
    data.settlements!.find((s) => s.id === 'st2')!.deletedAt = null; // máy đã xoá → giữ xoá

    await importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW, () => 'rec-merge-1');
    expect(await db.getFirstAsync('SELECT name, status, updated_at FROM split_groups')).toEqual({
      name: 'Đổi tên', status: 'ARCHIVED', updated_at: NEW,
    });
    expect(await db.getFirstAsync('SELECT deleted_at FROM split_expenses WHERE id = ?', ['e1'])).toEqual({ deleted_at: NEW });
    expect(
      (await db.getFirstAsync<{ deleted_at: string | null }>('SELECT deleted_at FROM settlements WHERE id = ?', ['st2']))
        ?.deleted_at,
    ).not.toBeNull();

    // File cũ hơn không ghi đè tên nhóm trên máy.
    const stale = JSON.parse(JSON.stringify(snapshot.data)) as BackupData;
    stale.splitGroups![0] = { ...stale.splitGroups![0], name: 'Bản cũ', updatedAt: OLD };
    await importSnapshotAtomic(toPayload(stale), CURRENT_SCHEMA_VERSION, NOW, () => 'rec-merge-2');
    expect(await db.getFirstAsync('SELECT name FROM split_groups')).toEqual({ name: 'Đổi tên' });
    // Khoản chung đã xoá mềm trên máy không bị "sống lại" bởi file chưa xoá.
    expect(await db.getFirstAsync('SELECT deleted_at FROM split_expenses WHERE id = ?', ['e1'])).toEqual({ deleted_at: NEW });
  });

  test('lỗi CHECK khi khôi phục dữ liệu chia tiền nhóm: rollback toàn bộ kể cả giao dịch', async () => {
    await seedSplit();
    const snapshot = await exportSnapshot(NOW);
    const data: BackupData = JSON.parse(JSON.stringify(snapshot.data));
    data.transactions = [tx('t-new', { source: 'SPLIT' })];
    // Hợp lệ với parse (tên không rỗng) nhưng vượt CHECK độ dài 40 của SQLite.
    data.splitGroups = [{ ...data.splitGroups![0], id: 'g2', name: 'a'.repeat(41) }];
    delete data.splitMembers;
    delete data.splitExpenses;
    delete data.splitShares;
    delete data.settlements;
    const before = await tableDump(db);
    const beforeSplit = await splitDump(db);

    await expect(importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW)).rejects.toThrow(
      'CHECK constraint failed',
    );
    expect(await tableDump(db)).toEqual(before);
    expect(await splitDump(db)).toEqual(beforeSplit);
  });

  test('deleteAllData rồi khôi phục lại từ file: dữ liệu chia tiền nhóm trở lại đầy đủ', async () => {
    await seedSplit();
    const snapshot = await exportSnapshot(NOW);
    const source = await splitDump(db);
    await deleteAllData();
    expect((await splitDump(db)).groups).toEqual([]);
    await importSnapshotAtomic(toPayload(snapshot.data, snapshot.schemaVersion), CURRENT_SCHEMA_VERSION, NOW, () => 'rec-again');
    expect(await splitDump(db)).toEqual(source);
  });

  test.each([
    ['nhóm tên rỗng', { splitGroups: [{ id: 'g', name: '', status: 'ACTIVE', createdAt: OLD, updatedAt: OLD }] }],
    ['nhóm trạng thái lạ', { splitGroups: [{ id: 'g', name: 'A', status: 'GONE', createdAt: OLD, updatedAt: OLD }] }],
    ['splitMembers không phải mảng', { splitMembers: 'x' }],
    ['thành viên tên dài hơn 30 ký tự', { splitMembers: [{ id: 'm', groupId: 'g', displayName: 'a'.repeat(31), isMe: false, createdAt: OLD }] }],
    ['thành viên thiếu isMe', { splitMembers: [{ id: 'm', groupId: 'g', displayName: 'A', createdAt: OLD }] }],
    ['khoản chung số tiền 0', { splitExpenses: [{ id: 'e', groupId: 'g', payerMemberId: 'm', amount: 0, categoryId: 'khac', splitMethod: 'EQUAL', date: '2026-11-30', createdAt: OLD }] }],
    ['khoản chung cách chia lạ', { splitExpenses: [{ id: 'e', groupId: 'g', payerMemberId: 'm', amount: 1000, categoryId: 'khac', splitMethod: 'RANDOM', date: '2026-11-30', createdAt: OLD }] }],
    ['phần chia âm', { splitShares: [{ id: 's', expenseId: 'e', memberId: 'm', shareAmount: -1 }] }],
    ['phần chia lẻ', { splitShares: [{ id: 's', expenseId: 'e', memberId: 'm', shareAmount: 1.5 }] }],
    ['thanh toán số tiền 0', { settlements: [{ id: 's', groupId: 'g', fromMemberId: 'a', toMemberId: 'b', amount: 0, date: '2026-11-30', createdAt: OLD }] }],
    ['thanh toán thiếu người nhận', { settlements: [{ id: 's', groupId: 'g', fromMemberId: 'a', amount: 1000, date: '2026-11-30', createdAt: OLD }] }],
    ['giao dịch source lạ', { transactions: [{ ...tx('t1'), source: 'OTHER' }] }],
  ])('parseBackupJson từ chối file có %s', (_name, extra) => {
    const file = { ...toPayload(baseData()), data: { ...baseData(), ...extra } };
    expect(parseBackupJson(JSON.stringify(file), CURRENT_SCHEMA_VERSION)).toEqual({
      ok: false, code: 'ERR_IMPORT_INVALID_FILE',
    });
  });

  test('parseBackupJson chấp nhận dữ liệu split hợp lệ tối thiểu (note, percent vắng mặt)', () => {
    const data = baseData({
      splitGroups: [{ id: 'g', name: 'A', status: 'ACTIVE', createdAt: OLD, updatedAt: OLD }],
      splitMembers: [{ id: 'm', groupId: 'g', displayName: 'Tôi', isMe: true, createdAt: OLD }],
      splitExpenses: [{ id: 'e', groupId: 'g', payerMemberId: 'm', amount: 1000, categoryId: 'khac', splitMethod: 'EQUAL', date: '2026-11-30', myTransactionId: null, createdAt: OLD, deletedAt: null }],
      splitShares: [{ id: 's', expenseId: 'e', memberId: 'm', shareAmount: 1000 }],
      settlements: [{ id: 'st', groupId: 'g', fromMemberId: 'a', toMemberId: 'b', amount: 1000, date: '2026-11-30', createdAt: OLD, deletedAt: null }],
    });
    expect(parseBackupJson(JSON.stringify(toPayload(data)), CURRENT_SCHEMA_VERSION, verify).ok).toBe(true);
  });
});

describe('US22: ghi quá khứ, chia danh mục trong sao lưu (tương thích ngược)', () => {
  const NEWER = '2026-12-01T01:00:00.000Z';

  async function seedSplitData(): Promise<void> {
    await saveTransactionWithSplits(
      tx('p1', { amount: 100_000, excludeFromReport: true }),
      [
        { categoryId: 'an_uong', amount: 60_000, note: 'cơm' },
        { categoryId: 'di_chuyen', amount: 40_000 },
      ],
      idGen('s'),
    );
    await saveTransaction(tx('i1', { type: 'INCOME', categoryId: null, amount: 2_000_000, budgetMonth: '2026-12' }));
    await saveTransaction(tx('plain'));
    await ensureAppMeta('2026-11-01', () => 'install-source');
  }

  function idGen(prefix: string): () => string {
    let n = 0;
    return () => `${prefix}${(n += 1)}`;
  }

  test('dữ liệu mặc định: không có khoá US22 và không có transactionSplits (checksum <= v5 không đổi)', async () => {
    await seedSource();
    const snapshot = await exportSnapshot(NOW);
    expect(snapshot.data).not.toHaveProperty('transactionSplits');
    expect(JSON.stringify(snapshot.data.transactions)).not.toMatch(/excludeFromReport|budgetMonth|hasSplits/);

    const json = serializeBackupData(snapshot.data);
    expect(json).not.toMatch(/transactionSplits|excludeFromReport|budgetMonth|hasSplits/);
    // Mảng rỗng hay vắng mặt đều cho cùng một chuỗi.
    expect(serializeBackupData({ ...snapshot.data, transactionSplits: [] })).toBe(json);
  });

  test('exportSnapshot xuất 3 trường mới (chỉ khi khác mặc định) và phần chia', async () => {
    await seedSplitData();
    const { data } = await exportSnapshot(NOW);

    expect(data.transactions.find((t) => t.id === 'p1')).toMatchObject({
      categoryId: null, hasSplits: true, excludeFromReport: true,
    });
    expect(data.transactions.find((t) => t.id === 'i1')).toMatchObject({ budgetMonth: '2026-12' });
    expect(data.transactions.find((t) => t.id === 'plain')).not.toHaveProperty('hasSplits');
    expect(data.transactionSplits).toEqual([
      { id: 's1', transactionId: 'p1', categoryId: 'an_uong', amount: 60_000, note: 'cơm' },
      { id: 's2', transactionId: 'p1', categoryId: 'di_chuyen', amount: 40_000 },
    ]);
  });

  test('xuất → parse (kiểm checksum) → khôi phục lên DB trống: giao dịch và phần chia khớp 100%', async () => {
    await seedSplitData();
    const snapshot = await exportSnapshot(NOW);
    const raw = JSON.stringify(toPayload(snapshot.data, snapshot.schemaVersion));
    const parsed = parseBackupJson(raw, CURRENT_SCHEMA_VERSION, verify);
    if (!parsed.ok) throw new Error(`parse lỗi: ${parsed.code}`);
    const sourceTx = await db.getAllAsync('SELECT * FROM transactions ORDER BY id');
    const sourceSplits = await db.getAllAsync('SELECT * FROM transaction_splits ORDER BY id');

    const target = await freshDb();
    await initStorage(target);
    await ensureAppMeta('2026-12-01', () => 'install-target');
    await importSnapshotAtomic(parsed.payload, CURRENT_SCHEMA_VERSION, NOW, () => 'record-1');

    expect(await target.getAllAsync('SELECT * FROM transactions ORDER BY id')).toEqual(sourceTx);
    expect(await target.getAllAsync('SELECT * FROM transaction_splits ORDER BY id')).toEqual(sourceSplits);
    expect(sourceSplits).toHaveLength(2);
  });

  test('file <= v5 (không có khoá mới) khôi phục vẫn hợp lệ, cột mới nhận mặc định', async () => {
    const data: BackupData = {
      transactions: [tx('old1')],
      monthlyBudgets: [],
      settings: {
        reminderEnabled: false, reminderTime: '21:00', weekStartsOn: 'MONDAY',
        onboardingDoneAt: null, reminderInviteShownAt: null,
      },
      appMeta: { firstOpenDate: '2026-11-01' },
    };
    const parsed = parseBackupJson(JSON.stringify(toPayload(data, 5)), CURRENT_SCHEMA_VERSION, verify);
    if (!parsed.ok) throw new Error(`parse lỗi: ${parsed.code}`);

    await importSnapshotAtomic(parsed.payload, CURRENT_SCHEMA_VERSION, NOW, () => 'record-1');

    expect(await db.getFirstAsync('SELECT exclude_from_report, budget_month, has_splits FROM transactions')).toEqual({
      exclude_from_report: 0, budget_month: null, has_splits: 0,
    });
    expect(await getTransaction('old1')).toStrictEqual(tx('old1'));
  });

  test('parse từ chối phần chia sai (số tiền 0) và cờ sai kiểu', () => {
    const base: BackupData = {
      transactions: [tx('p1', { categoryId: null, hasSplits: true })],
      monthlyBudgets: [],
      settings: {
        reminderEnabled: false, reminderTime: '21:00', weekStartsOn: 'MONDAY',
        onboardingDoneAt: null, reminderInviteShownAt: null,
      },
      appMeta: { firstOpenDate: '2026-11-01' },
    };
    const bad = { ...base, transactionSplits: [{ id: 's1', transactionId: 'p1', categoryId: 'khac', amount: 0 }] };
    expect(parseBackupJson(JSON.stringify(toPayload(bad as BackupData)), CURRENT_SCHEMA_VERSION)).toEqual({
      ok: false, code: 'ERR_IMPORT_INVALID_FILE',
    });

    const badFlag = JSON.parse(JSON.stringify(toPayload(base)));
    badFlag.data.transactions[0].excludeFromReport = 'yes';
    expect(parseBackupJson(JSON.stringify(badFlag), CURRENT_SCHEMA_VERSION)).toEqual({
      ok: false, code: 'ERR_IMPORT_INVALID_FILE',
    });
  });

  test('B4: bản trong file mới hơn thay phần chia của khoản đó; bản trên máy mới hơn thì giữ phần chia trên máy', async () => {
    await seedSplitData();
    const fromFile = (updatedAt: string): BackupPayload =>
      toPayload({
        transactions: [
          tx('p1', { amount: 100_000, categoryId: null, hasSplits: true, updatedAt }),
        ],
        monthlyBudgets: [],
        settings: {
          reminderEnabled: false, reminderTime: '21:00', weekStartsOn: 'MONDAY',
          onboardingDoneAt: null, reminderInviteShownAt: null,
        },
        appMeta: { firstOpenDate: '2026-11-01' },
        transactionSplits: [
          { id: 'f1', transactionId: 'p1', categoryId: 'hoc_tap', amount: 70_000 },
          { id: 'f2', transactionId: 'p1', categoryId: 'khac', amount: 30_000 },
        ],
      });

    await importSnapshotAtomic(fromFile(OLD), CURRENT_SCHEMA_VERSION, NOW, () => 'rec-old'); // cũ hơn: giữ máy
    expect((await getTransactionSplits('p1')).map((s) => s.id)).toEqual(['s1', 's2']);

    await importSnapshotAtomic(fromFile(NEWER), CURRENT_SCHEMA_VERSION, NOW, () => 'rec-new'); // mới hơn: thay
    expect((await getTransactionSplits('p1')).map((s) => [s.id, s.categoryId, s.amount])).toEqual([
      ['f1', 'hoc_tap', 70_000],
      ['f2', 'khac', 30_000],
    ]);
  });

  test('EC-13: lỗi khi khôi phục phần chia rollback cả giao dịch', async () => {
    await seedSplitData();
    const snapshot = await exportSnapshot(NOW);
    const target = await freshDb();
    await initStorage(target);
    await target.execAsync(`
      CREATE TRIGGER fail_split_insert BEFORE INSERT ON transaction_splits
      BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
    `);

    await expect(
      importSnapshotAtomic(toPayload(snapshot.data, snapshot.schemaVersion), CURRENT_SCHEMA_VERSION, NOW, () => 'rec'),
    ).rejects.toThrow('simulated failure');
    expect(await target.getAllAsync('SELECT * FROM transactions')).toEqual([]);
    expect(await target.getAllAsync('SELECT * FROM transaction_splits')).toEqual([]);
  });

  test('deleteAllData xoá cả phần chia đã sao lưu/khôi phục', async () => {
    await seedSplitData();
    await deleteAllData();
    expect(await db.getAllAsync('SELECT * FROM transaction_splits')).toEqual([]);
  });
});

describe('US11: mục tiêu tiết kiệm trong sao lưu/khôi phục', () => {
  const goalA: SavingsGoal = {
    id: 'goal-a',
    name: 'Mua laptop',
    targetAmount: 1_000_000,
    targetDate: '2027-03-31',
    reserveMonthly: true,
    status: 'ACTIVE',
    lastCelebratedAt: null,
    createdAt: OLD,
    updatedAt: MID,
    deletedAt: null,
  };
  const depositA: GoalContribution = {
    id: 'gc-1',
    goalId: 'goal-a',
    amount: 300_000,
    date: '2026-11-25',
    direction: 'DEPOSIT',
    note: 'lương',
    createdAt: MID,
    deletedAt: null,
  };

  async function seedGoalSource(): Promise<void> {
    await seedSource();
    await db.runAsync(
      `INSERT INTO savings_goals (id, name, target_amount, target_date, reserve_monthly, status, last_celebrated_at,
         created_at, updated_at, deleted_at) VALUES ('goal-a', 'Mua laptop', 1000000, '2027-03-31', 1, 'ACTIVE', NULL, ?, ?, NULL)`,
      [OLD, MID],
    );
    await db.runAsync(
      `INSERT INTO goal_contributions (id, goal_id, amount, date, direction, note, created_at, deleted_at)
       VALUES ('gc-1', 'goal-a', 300000, '2026-11-25', 'DEPOSIT', 'lương', ?, NULL)`,
      [MID],
    );
  }

  test('chưa có mục tiêu: export không có hai khoá mới và chuỗi checksum không nhắc tới chúng', async () => {
    await seedSource();
    const snapshot = await exportSnapshot(NOW);
    expect(snapshot.data).not.toHaveProperty('savingsGoals');
    expect(snapshot.data).not.toHaveProperty('goalContributions');
    expect(serializeBackupData(snapshot.data)).not.toContain('savingsGoals');
    expect(serializeBackupData(snapshot.data)).not.toContain('goalContributions');
  });

  test('mảng rỗng cũng không được serialize (checksum file <= v5 không đổi)', () => {
    const plain = serializeBackupData(baseGoalData());
    expect(serializeBackupData(baseGoalData({ savingsGoals: [], goalContributions: [] }))).toBe(plain);
  });

  test('có mục tiêu: export → parse → import sang máy trống khôi phục đủ, checksum khớp', async () => {
    await seedGoalSource();
    const snapshot = await exportSnapshot(NOW);
    expect(snapshot.data.savingsGoals).toEqual([goalA]);
    expect(snapshot.data.goalContributions).toEqual([depositA]);

    const raw = JSON.stringify(toPayload(snapshot.data));
    const parsed = parseBackupJson(raw, CURRENT_SCHEMA_VERSION, verify);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const target = await freshDb();
    await initStorage(target);
    const summary = await importSnapshotAtomic(parsed.payload, CURRENT_SCHEMA_VERSION, NOW, () => 'rec-g');
    expect(summary.totalProcessed).toBe(7); // 3 giao dịch + 2 ngân sách + 1 mục tiêu + 1 đóng góp
    expect(await target.getAllAsync('SELECT * FROM savings_goals')).toEqual(
      await db.getAllAsync('SELECT * FROM savings_goals'),
    );
    expect(await target.getAllAsync('SELECT * FROM goal_contributions')).toEqual(
      await db.getAllAsync('SELECT * FROM goal_contributions'),
    );
  });

  test('nhập lại cùng file là idempotent; mục tiêu chỉ ghi đè khi updatedAt mới hơn', async () => {
    await seedGoalSource();
    const payload = toPayload((await exportSnapshot(NOW)).data);
    await importSnapshotAtomic(payload, CURRENT_SCHEMA_VERSION, NOW);
    expect(await db.getAllAsync('SELECT * FROM goal_contributions')).toHaveLength(1);

    const older = toPayload(baseGoalData({ savingsGoals: [{ ...goalA, name: 'Cũ hơn', updatedAt: OLD }] }));
    await importSnapshotAtomic(older, CURRENT_SCHEMA_VERSION, NOW);
    expect(await db.getFirstAsync('SELECT name FROM savings_goals WHERE id = ?', ['goal-a'])).toEqual({ name: 'Mua laptop' });

    const newer = toPayload(
      baseGoalData({ savingsGoals: [{ ...goalA, name: 'Mới hơn', status: 'ACHIEVED', updatedAt: NEW }] }),
    );
    await importSnapshotAtomic(newer, CURRENT_SCHEMA_VERSION, NOW);
    expect(await db.getFirstAsync('SELECT name, status FROM savings_goals WHERE id = ?', ['goal-a'])).toEqual({
      name: 'Mới hơn',
      status: 'ACHIEVED',
    });
  });

  test('file <= v5 không có mục tiêu vẫn nhập được và giữ nguyên mục tiêu trên máy', async () => {
    await seedGoalSource();
    await importSnapshotAtomic(toPayload(baseGoalData(), 5), CURRENT_SCHEMA_VERSION, NOW);
    expect(await db.getAllAsync('SELECT * FROM savings_goals')).toHaveLength(1);
    expect(await db.getAllAsync('SELECT * FROM goal_contributions')).toHaveLength(1);
  });

  test('xoá mềm đóng góp trong file được áp dụng cho bản trên máy', async () => {
    await seedGoalSource();
    const payload = toPayload(
      baseGoalData({ savingsGoals: [goalA], goalContributions: [{ ...depositA, deletedAt: NEW }] }),
    );
    await importSnapshotAtomic(payload, CURRENT_SCHEMA_VERSION, NOW);
    expect(await db.getFirstAsync('SELECT deleted_at FROM goal_contributions WHERE id = ?', ['gc-1'])).toEqual({
      deleted_at: NEW,
    });
  });

  test('lỗi giữa chừng khi nhập mục tiêu: rollback toàn bộ', async () => {
    await seedSource();
    const before = await tableDump(db);
    await db.execAsync(`
      CREATE TRIGGER fail_goal BEFORE INSERT ON goal_contributions
      BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
    `);
    const payload = toPayload(baseGoalData({ savingsGoals: [goalA], goalContributions: [depositA] }));
    await expect(importSnapshotAtomic(payload, CURRENT_SCHEMA_VERSION, NOW)).rejects.toThrow('simulated failure');
    expect(await tableDump(db)).toEqual(before);
    expect(await db.getAllAsync('SELECT * FROM savings_goals')).toEqual([]);
  });

  test.each([
    ['savingsGoals không phải mảng', { savingsGoals: 'x' }],
    ['mục tiêu tên rỗng', { savingsGoals: [{ ...goalA, name: '' }] }],
    ['mục tiêu tên 41 ký tự', { savingsGoals: [{ ...goalA, name: 'x'.repeat(41) }] }],
    ['mục tiêu số tiền 9.999', { savingsGoals: [{ ...goalA, targetAmount: 9_999 }] }],
    ['mục tiêu số tiền 1 tỷ', { savingsGoals: [{ ...goalA, targetAmount: 1_000_000_000 }] }],
    ['mục tiêu trạng thái lạ', { savingsGoals: [{ ...goalA, status: 'DONE' }] }],
    ['mục tiêu reserveMonthly không phải boolean', { savingsGoals: [{ ...goalA, reserveMonthly: 1 }] }],
    ['goalContributions không phải mảng', { goalContributions: {} }],
    ['đóng góp số tiền 0', { goalContributions: [{ ...depositA, amount: 0 }] }],
    ['đóng góp hướng lạ', { goalContributions: [{ ...depositA, direction: 'REFUND' }] }],
    ['đóng góp ghi chú 101 ký tự', { goalContributions: [{ ...depositA, note: 'x'.repeat(101) }] }],
    ['đóng góp thiếu goalId', { goalContributions: [{ ...depositA, goalId: '' }] }],
  ])('parseBackupJson từ chối file có %s', (_name, extra) => {
    const file = { ...toPayload(baseGoalData()), data: { ...baseGoalData(), ...extra } };
    expect(parseBackupJson(JSON.stringify(file), CURRENT_SCHEMA_VERSION)).toEqual({
      ok: false,
      code: 'ERR_IMPORT_INVALID_FILE',
    });
  });

  test('buildBackupPayload bỏ khoá lạ trong mục tiêu và đóng góp', () => {
    const data = baseGoalData({
      savingsGoals: [{ ...goalA, installId: 'x' } as SavingsGoal],
      goalContributions: [{ ...depositA, secret: 'y' } as GoalContribution],
    });
    const json = JSON.stringify(toPayload(data));
    expect(json).not.toContain('installId');
    expect(json).not.toContain('secret');
  });

  test('deleteAllData xoá cả mục tiêu và đóng góp', async () => {
    await seedGoalSource();
    await deleteAllData();
    expect(await db.getAllAsync('SELECT * FROM savings_goals')).toEqual([]);
    expect(await db.getAllAsync('SELECT * FROM goal_contributions')).toEqual([]);
  });
});

function baseGoalData(extra: Partial<BackupData> = {}): BackupData {
  return {
    transactions: [],
    monthlyBudgets: [],
    settings: {
      reminderEnabled: false,
      reminderTime: '21:00',
      weekStartsOn: 'MONDAY',
      onboardingDoneAt: null,
      reminderInviteShownAt: null,
    },
    appMeta: { firstOpenDate: '2026-11-01' },
    ...extra,
  };
}

describe('US12: vay mượn bạn bè trong sao lưu (tương thích ngược)', () => {
  const settings = {
    reminderEnabled: false, reminderTime: '21:00', weekStartsOn: 'MONDAY' as const,
    onboardingDoneAt: null, reminderInviteShownAt: null,
  };
  const baseData = (extra: Partial<BackupData> = {}): BackupData => ({
    transactions: [tx('t1')], monthlyBudgets: [], settings, appMeta: { firstOpenDate: '2026-11-01' }, ...extra,
  });

  async function seedDebts(target: TestDb = db) {
    await target.runAsync(
      `INSERT INTO debts (id, direction, counterparty_name, principal, start_date, due_date, note, affects_wallet, status, forgive_transaction_id, created_at, updated_at, deleted_at)
       VALUES ('d1', 'I_OWE', 'Nam', 500000, '2026-11-20', '2026-12-15', 'mượn ăn cơm', 1, 'PARTIALLY_PAID', NULL, ?, ?, NULL)`,
      [OLD, MID],
    );
    await target.runAsync(
      `INSERT INTO debts (id, direction, counterparty_name, principal, start_date, status, forgive_transaction_id, created_at, updated_at)
       VALUES ('d2', 'OWED_TO_ME', 'Bình', 150000, '2026-11-21', 'FORGIVEN', 't-forgive', ?, ?)`,
      [OLD, MID],
    );
    await target.runAsync(
      "INSERT INTO debt_payments (id, debt_id, amount, date, note, created_at, deleted_at) VALUES ('p1', 'd1', 200000, '2026-11-25', 'đợt 1', ?, NULL)",
      [MID],
    );
    await target.runAsync(
      "INSERT INTO debt_payments (id, debt_id, amount, date, created_at, deleted_at) VALUES ('p2', 'd1', 50000, '2026-11-26', ?, ?)",
      [MID, NEW],
    );
  }

  const debtDump = async (target: TestDb) => ({
    debts: await target.getAllAsync('SELECT * FROM debts ORDER BY id'),
    payments: await target.getAllAsync('SELECT * FROM debt_payments ORDER BY id'),
  });

  test('chưa dùng vay mượn: exportSnapshot không có khoá debts, serialize giữ nguyên khoá <= v8', async () => {
    const snapshot = await exportSnapshot(NOW);
    expect(snapshot.data).not.toHaveProperty('debts');
    expect(snapshot.data).not.toHaveProperty('debtPayments');
    expect(Object.keys(JSON.parse(serializeBackupData(baseData({ debts: [], debtPayments: [] }))))).toEqual([
      'transactions', 'monthlyBudgets', 'settings', 'appMeta',
    ]);
  });

  test('checksum <= v8 không đổi khi thêm mảng debts rỗng', () => {
    expect(serializeBackupData(baseData({ debts: [], debtPayments: [] }))).toBe(serializeBackupData(baseData()));
  });

  test('giao dịch source = DEBT được xuất, parse (checksum) và khôi phục giữ nguyên source', async () => {
    await saveTransaction(tx('t-debt', { source: 'DEBT', categoryId: 'khac', amount: 150_000, note: 'Xoá nợ Bình' }));
    const snapshot = await exportSnapshot(NOW);
    expect(snapshot.data.transactions.find((t) => t.id === 't-debt')?.source).toBe('DEBT');
    const raw = JSON.stringify(toPayload(snapshot.data, snapshot.schemaVersion));
    const parsed = parseBackupJson(raw, CURRENT_SCHEMA_VERSION, verify);
    if (!parsed.ok) throw new Error(`parse lỗi: ${parsed.code}`);

    const target = await freshDb();
    await initStorage(target);
    await importSnapshotAtomic(parsed.payload, CURRENT_SCHEMA_VERSION, NOW, () => 'rec-debt-tx');
    expect(await target.getFirstAsync('SELECT source, amount, category_id FROM transactions WHERE id = ?', ['t-debt'])).toEqual({
      source: 'DEBT', amount: 150_000, category_id: 'khac',
    });
  });

  test('xuất rồi khôi phục lên DB trống: khoản vay và lần trả khớp 100% (kể cả xoá mềm)', async () => {
    await seedDebts();
    const snapshot = await exportSnapshot(NOW);
    expect(snapshot.data.debts?.map((d) => d.id)).toEqual(['d1', 'd2']);
    expect(snapshot.data.debts?.[0]).toMatchObject({
      counterpartyName: 'Nam', dueDate: '2026-12-15', note: 'mượn ăn cơm', affectsWallet: true, status: 'PARTIALLY_PAID',
    });
    expect(snapshot.data.debts?.[1]).toMatchObject({ status: 'FORGIVEN', forgiveTransactionId: 't-forgive' });
    expect(snapshot.data.debtPayments?.map((p) => p.id)).toEqual(['p1', 'p2']);

    const raw = JSON.stringify(toPayload(snapshot.data, snapshot.schemaVersion));
    const parsed = parseBackupJson(raw, CURRENT_SCHEMA_VERSION, verify);
    if (!parsed.ok) throw new Error(`parse lỗi: ${parsed.code}`);
    const source = await debtDump(db);

    const target = await freshDb();
    await initStorage(target);
    const summary = await importSnapshotAtomic(parsed.payload, CURRENT_SCHEMA_VERSION, NOW, () => 'rec-debt');
    expect(await debtDump(target)).toEqual(source);
    expect(summary.totalProcessed).toBe(2 + 2); // khoản vay + lần trả

    await importSnapshotAtomic(parsed.payload, CURRENT_SCHEMA_VERSION, NOW, () => 'rec-debt-2');
    expect(await debtDump(target)).toEqual(source);
  });

  test('checksum bao gồm dữ liệu vay mượn: file bị sửa phần debts bị từ chối', async () => {
    await seedDebts();
    const snapshot = await exportSnapshot(NOW);
    const payload = toPayload(snapshot.data, snapshot.schemaVersion);
    expect(serializeBackupData(snapshot.data)).toContain('"debts"');
    expect(parseBackupJson(JSON.stringify(payload), CURRENT_SCHEMA_VERSION, verify).ok).toBe(true);

    const tampered = JSON.parse(JSON.stringify(payload));
    tampered.data.debtPayments[0].amount = 1_000;
    expect(parseBackupJson(JSON.stringify(tampered), CURRENT_SCHEMA_VERSION, verify)).toEqual({
      ok: false, code: 'ERR_IMPORT_INVALID_FILE',
    });
  });

  test('trùng id: khoản vay chỉ ghi đè khi updatedAt mới hơn; lần trả nhận dấu xoá mềm từ file (xoá thắng)', async () => {
    await seedDebts();
    const snapshot = await exportSnapshot(NOW);
    const data = JSON.parse(JSON.stringify(snapshot.data)) as BackupData;
    data.debts![0] = { ...data.debts![0], counterpartyName: 'Đổi tên', status: 'SETTLED', updatedAt: NEW };
    data.debts![1] = { ...data.debts![1], counterpartyName: 'Bản cũ hơn', updatedAt: OLD }; // máy mới hơn → giữ
    data.debtPayments![0] = { ...data.debtPayments![0], deletedAt: NEW };
    data.debtPayments![1] = { ...data.debtPayments![1], deletedAt: null }; // máy đã xoá → giữ xoá

    await importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW, () => 'rec-debt-merge');

    expect(await db.getFirstAsync('SELECT counterparty_name, status, updated_at FROM debts WHERE id = ?', ['d1'])).toEqual({
      counterparty_name: 'Đổi tên', status: 'OPEN', updated_at: NEW, // EC-20: cả hai lần trả bị xoá mềm → tổng thực trả 0
    });
    expect(await db.getFirstAsync('SELECT counterparty_name FROM debts WHERE id = ?', ['d2'])).toEqual({
      counterparty_name: 'Bình',
    });
    expect(await db.getFirstAsync('SELECT deleted_at FROM debt_payments WHERE id = ?', ['p1'])).toEqual({ deleted_at: NEW });
    expect(await db.getFirstAsync('SELECT deleted_at FROM debt_payments WHERE id = ?', ['p2'])).toEqual({ deleted_at: NEW });
  });

  async function seedMergeDebt(paid: number, status: string) {
    await db.runAsync(
      `INSERT INTO debts (id, direction, counterparty_name, principal, start_date, status, created_at, updated_at)
       VALUES ('dm', 'I_OWE', 'Nam', 500000, '2026-11-20', ?, ?, ?)`,
      [status, OLD, MID],
    );
    await db.runAsync(
      "INSERT INTO debt_payments (id, debt_id, amount, date, created_at) VALUES ('pa', 'dm', ?, '2026-11-25', ?)",
      [paid, MID],
    );
  }
  const payment = (id: string, amount: number) => ({
    id, debtId: 'dm', amount, date: '2026-11-27', createdAt: NEW, deletedAt: null,
  });

  test('BR-70/71: gộp hai lần trả 300k + 300k cho gốc 500k bị từ chối ERR_DEBT_OVERPAY và rollback toàn bộ', async () => {
    await seedMergeDebt(300_000, 'PARTIALLY_PAID');
    const before = await debtDump(db);
    const data = baseData({ transactions: [tx('t-merge')], debtPayments: [payment('pb', 300_000)] });

    await expect(importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW)).rejects.toThrow('ERR_DEBT_OVERPAY');

    expect(await debtDump(db)).toEqual(before);
    expect(await getTransaction('t-merge')).toBeNull();
    expect(await db.getFirstAsync('SELECT COUNT(*) AS n FROM backup_records')).toEqual({ n: 0 });
  });

  test('BR-70/71: gộp hai lần trả hợp lệ 200k + 300k tự nâng debts.status lên SETTLED', async () => {
    await seedMergeDebt(200_000, 'PARTIALLY_PAID');

    await importSnapshotAtomic(
      toPayload(baseData({ debtPayments: [payment('pb', 300_000)] })), CURRENT_SCHEMA_VERSION, NOW, () => 'rec-merge',
    );

    expect(await db.getFirstAsync('SELECT status, updated_at FROM debts WHERE id = ?', ['dm'])).toEqual({
      status: 'SETTLED', updated_at: MID,
    });
    expect(await db.getFirstAsync('SELECT SUM(amount) AS paid FROM debt_payments WHERE debt_id = ?', ['dm'])).toEqual({
      paid: 500_000,
    });
  });

  test('BR-70/71: gộp lần trả vào khoản đang OPEN → PARTIALLY_PAID; lần trả đã xoá mềm không tính vào gốc', async () => {
    await db.runAsync(
      `INSERT INTO debts (id, direction, counterparty_name, principal, start_date, status, created_at, updated_at)
       VALUES ('dm', 'I_OWE', 'Nam', 500000, '2026-11-20', 'OPEN', ?, ?)`,
      [OLD, MID],
    );
    const data = baseData({
      debtPayments: [payment('pb', 100_000), { ...payment('pc', 900_000), deletedAt: NEW }],
    });

    await importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW, () => 'rec-merge-2');

    expect(await db.getFirstAsync('SELECT status FROM debts WHERE id = ?', ['dm'])).toEqual({ status: 'PARTIALLY_PAID' });
  });

  test('QA2 ca 1: bản sao mới hơn hạ gốc 500k → 200k khi máy đã trả 300k bị từ chối ERR_DEBT_OVERPAY và rollback', async () => {
    await seedMergeDebt(300_000, 'PARTIALLY_PAID');
    const before = await debtDump(db);
    const data = baseData({
      transactions: [tx('t-lower')],
      debts: [{
        id: 'dm', direction: 'I_OWE', counterpartyName: 'Nam', principal: 200_000, startDate: '2026-11-20',
        affectsWallet: false, status: 'PARTIALLY_PAID', dueDate: null, forgiveTransactionId: null, deletedAt: null,
        createdAt: OLD, updatedAt: NEW,
      }],
    });

    await expect(importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW)).rejects.toThrow('ERR_DEBT_OVERPAY');

    expect(await debtDump(db)).toEqual(before);
    expect(await getTransaction('t-lower')).toBeNull();
    expect(await db.getFirstAsync('SELECT COUNT(*) AS n FROM backup_records')).toEqual({ n: 0 });
  });

  test('QA2 ca 2: khoản đã SETTLED (200k + 300k), file xoá mềm lần 200k (debt.updatedAt cũ hơn) → tự về PARTIALLY_PAID', async () => {
    await seedMergeDebt(200_000, 'SETTLED');
    await db.runAsync(
      "INSERT INTO debt_payments (id, debt_id, amount, date, created_at) VALUES ('pb', 'dm', 300000, '2026-11-26', ?)",
      [MID],
    );
    const data = baseData({
      debts: [{
        id: 'dm', direction: 'I_OWE', counterpartyName: 'Nam', principal: 500_000, startDate: '2026-11-20',
        affectsWallet: false, status: 'SETTLED', dueDate: null, forgiveTransactionId: null, deletedAt: null,
        createdAt: OLD, updatedAt: OLD, // cũ hơn máy → giữ bản máy
      }],
      debtPayments: [{ id: 'pa', debtId: 'dm', amount: 200_000, date: '2026-11-25', createdAt: MID, deletedAt: NEW }],
    });

    await importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW, () => 'rec-qa2-2');

    expect(await db.getFirstAsync('SELECT status, updated_at FROM debts WHERE id = ?', ['dm'])).toEqual({
      status: 'PARTIALLY_PAID', updated_at: MID,
    });
    expect(
      await db.getFirstAsync('SELECT SUM(amount) AS paid FROM debt_payments WHERE debt_id = ? AND deleted_at IS NULL', ['dm']),
    ).toEqual({ paid: 300_000 });
  });

  test('QA2 ca 3: lần trả thay thế 300k (ngày sớm hơn) + lần cũ 300k bị xoá mềm trong cùng file → nhập thành công', async () => {
    await db.runAsync(
      `INSERT INTO debts (id, direction, counterparty_name, principal, start_date, status, created_at, updated_at)
       VALUES ('dm', 'I_OWE', 'Nam', 500000, '2026-11-20', 'PARTIALLY_PAID', ?, ?)`,
      [OLD, MID],
    );
    await db.runAsync(
      "INSERT INTO debt_payments (id, debt_id, amount, date, created_at) VALUES ('p1', 'dm', 300000, '2026-11-26', ?)",
      [MID],
    );
    const data = baseData({
      debtPayments: [
        { id: 'p2', debtId: 'dm', amount: 300_000, date: '2026-11-25', createdAt: NEW, deletedAt: null },
        { id: 'p1', debtId: 'dm', amount: 300_000, date: '2026-11-26', createdAt: MID, deletedAt: NEW },
      ],
    });

    await importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW, () => 'rec-qa2-3');

    expect(
      await db.getFirstAsync('SELECT SUM(amount) AS paid FROM debt_payments WHERE debt_id = ? AND deleted_at IS NULL', ['dm']),
    ).toEqual({ paid: 300_000 });
    expect(await db.getFirstAsync('SELECT status FROM debts WHERE id = ?', ['dm'])).toEqual({ status: 'PARTIALLY_PAID' });
  });

  test('file sao lưu <= v8 (không có debts) khôi phục không đụng khoản vay trên máy', async () => {
    await seedDebts();
    const before = await debtDump(db);
    await importSnapshotAtomic(toPayload(baseData(), 8), CURRENT_SCHEMA_VERSION, NOW, () => 'rec-v8');
    expect(await debtDump(db)).toEqual(before);
  });

  test('lỗi giữa chừng rollback toàn bộ, không để lại khoản vay một nửa', async () => {
    await seedDebts();
    const snapshot = await exportSnapshot(NOW);
    const data = JSON.parse(JSON.stringify(snapshot.data)) as BackupData;
    data.transactions = [tx('t-new', { source: 'DEBT' })];
    // Khoản mới + lần trả mới; trigger bên dưới làm lần chèn lần trả thất bại sau khi đã ghi giao dịch và khoản.
    data.debts = [{ ...data.debts![0], id: 'd3', updatedAt: NEW }];
    data.debtPayments = [{ ...data.debtPayments![0], id: 'p3', note: 'x'.repeat(100) }];
    const before = await debtDump(db);

    await db.execAsync(`
      CREATE TRIGGER fail_debt_payment_insert BEFORE INSERT ON debt_payments
      BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
    `);
    await expect(importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW)).rejects.toThrow(
      'simulated failure',
    );
    expect(await debtDump(db)).toEqual(before);
    expect(await getTransaction('t-new')).toBeNull();
  });

  test('deleteAllData rồi khôi phục lại từ file: dữ liệu vay mượn trở lại đầy đủ', async () => {
    await seedDebts();
    const snapshot = await exportSnapshot(NOW);
    const source = await debtDump(db);
    await deleteAllData();
    expect((await debtDump(db)).debts).toEqual([]);
    await importSnapshotAtomic(toPayload(snapshot.data, snapshot.schemaVersion), CURRENT_SCHEMA_VERSION, NOW, () => 'rec-again');
    expect(await debtDump(db)).toEqual(source);
  });

  test.each([
    ['khoản tên rỗng', { debts: [{ id: 'd', direction: 'I_OWE', counterpartyName: '', principal: 1000, startDate: '2026-11-30', affectsWallet: false, status: 'OPEN', createdAt: OLD, updatedAt: OLD }] }],
    ['khoản tên dài hơn 40 ký tự', { debts: [{ id: 'd', direction: 'I_OWE', counterpartyName: 'a'.repeat(41), principal: 1000, startDate: '2026-11-30', affectsWallet: false, status: 'OPEN', createdAt: OLD, updatedAt: OLD }] }],
    ['khoản chiều lạ', { debts: [{ id: 'd', direction: 'BOTH', counterpartyName: 'A', principal: 1000, startDate: '2026-11-30', affectsWallet: false, status: 'OPEN', createdAt: OLD, updatedAt: OLD }] }],
    ['khoản trạng thái OVERDUE (không được lưu)', { debts: [{ id: 'd', direction: 'I_OWE', counterpartyName: 'A', principal: 1000, startDate: '2026-11-30', affectsWallet: false, status: 'OVERDUE', createdAt: OLD, updatedAt: OLD }] }],
    ['khoản gốc 0', { debts: [{ id: 'd', direction: 'I_OWE', counterpartyName: 'A', principal: 0, startDate: '2026-11-30', affectsWallet: false, status: 'OPEN', createdAt: OLD, updatedAt: OLD }] }],
    ['khoản thiếu affectsWallet', { debts: [{ id: 'd', direction: 'I_OWE', counterpartyName: 'A', principal: 1000, startDate: '2026-11-30', status: 'OPEN', createdAt: OLD, updatedAt: OLD }] }],
    ['debts không phải mảng', { debts: 'x' }],
    ['lần trả số tiền 0', { debtPayments: [{ id: 'p', debtId: 'd', amount: 0, date: '2026-11-30', createdAt: OLD }] }],
    ['lần trả số tiền lẻ', { debtPayments: [{ id: 'p', debtId: 'd', amount: 1.5, date: '2026-11-30', createdAt: OLD }] }],
    ['lần trả thiếu debtId', { debtPayments: [{ id: 'p', amount: 1000, date: '2026-11-30', createdAt: OLD }] }],
    ['lần trả ghi chú 101 ký tự', { debtPayments: [{ id: 'p', debtId: 'd', amount: 1000, date: '2026-11-30', note: 'x'.repeat(101), createdAt: OLD }] }],
  ])('parseBackupJson từ chối file có %s', (_name, extra) => {
    const file = { ...toPayload(baseData()), data: { ...baseData(), ...extra } };
    expect(parseBackupJson(JSON.stringify(file), CURRENT_SCHEMA_VERSION)).toEqual({
      ok: false, code: 'ERR_IMPORT_INVALID_FILE',
    });
  });

  test('parseBackupJson chấp nhận dữ liệu vay mượn hợp lệ tối thiểu (dueDate, note, forgiveTransactionId vắng mặt)', () => {
    const data = baseData({
      debts: [{ id: 'd', direction: 'OWED_TO_ME', counterpartyName: 'A', principal: 1000, startDate: '2026-11-30', dueDate: null, affectsWallet: false, status: 'OPEN', forgiveTransactionId: null, createdAt: OLD, updatedAt: OLD, deletedAt: null }],
      debtPayments: [{ id: 'p', debtId: 'd', amount: 1000, date: '2026-11-30', createdAt: OLD, deletedAt: null }],
    });
    expect(parseBackupJson(JSON.stringify(toPayload(data)), CURRENT_SCHEMA_VERSION, verify).ok).toBe(true);
  });
});

describe('US23 + US14: danh mục tự tạo và hạn mức danh mục trong sao lưu (tương thích ngược)', () => {
  const T0 = new Date('2026-11-26T03:00:00.000Z');
  const T1 = new Date('2026-11-28T03:00:00.000Z');
  const T2 = new Date('2026-12-02T03:00:00.000Z');
  let n = 0;
  const newId = () => `uid-${++n}`;

  beforeEach(() => {
    n = 0;
  });

  async function seedCategories(): Promise<void> {
    const parent = await createCategory({ kind: 'EXPENSE', name: 'Ăn vặt', iconKey: 'bolt', colorKey: 'primary' }, { now: T0, newId });
    await createCategory({ kind: 'EXPENSE', name: 'Trà sữa', iconKey: 'target', colorKey: 'success', parentId: parent.id }, { now: T0, newId });
    await createCategory({ kind: 'INCOME', name: 'Học bổng', iconKey: 'wallet', colorKey: 'success' }, { now: T0, newId });
    await saveTransaction(tx('in1', { type: 'INCOME', categoryId: 'uid-3', amount: 3_000_000 }));
    await saveTransaction(tx('ex1', { categoryId: 'uid-2', amount: 45_000 }));
    await upsertCategoryBudget({ month: '2026-11', categoryId: 'uid-1', amount: 400_000, rolloverPolicy: 'CARRY_LEFTOVER', alertAtPercent: 90 }, { now: T0, newId });
    await upsertCategoryBudget({ month: '2026-11', categoryId: 'an_uong', amount: 1_000_000 }, { now: T0, newId });
  }

  async function restoreInto(target: TestDb, snapshot: Awaited<ReturnType<typeof exportSnapshot>>) {
    const payload = toPayload(snapshot.data);
    const parsed = parseBackupJson(JSON.stringify(payload), CURRENT_SCHEMA_VERSION, verify);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) throw new Error('parse');
    const original = db;
    // `getDb()` trỏ tới DB đang hoạt động: đổi sang `target` để nhập.
    await initStorage(target);
    try {
      await importSnapshotAtomic(parsed.payload, CURRENT_SCHEMA_VERSION, NOW, () => `imp-${++n}`);
    } finally {
      await initStorage(original);
    }
  }

  test('chưa dùng US23/US14: exportSnapshot không có khoá categories/categoryBudgets, checksum <= v8 không đổi', async () => {
    await seedSource();
    const { data } = await exportSnapshot(NOW);
    expect(data).not.toHaveProperty('categories');
    expect(data).not.toHaveProperty('categoryBudgets');
    const json = serializeBackupData(data);
    expect(json).not.toContain('"categories"');
    expect(json).not.toContain('"categoryBudgets"');
    // INCOME không danh mục vẫn xuất categoryId = null như trước.
    expect(JSON.parse(json).transactions.find((t: { id: string }) => t.id === 't2').categoryId).toBeNull();
  });

  test('có danh mục tự tạo: xuất đủ danh mục (kể cả 7 hệ thống), hạn mức, và giữ categoryId của khoản INCOME', async () => {
    await seedCategories();
    const { data } = await exportSnapshot(NOW);
    // Thứ tự xuất: kind, sort_order (theo nhóm anh em), created_at, id.
    expect(data.categories?.map((c) => c.id)).toEqual([
      'an_uong', 'uid-2', 'di_chuyen', 'nha_tro', 'hoc_tap', 'mua_sam', 'khac', 'uid-1', 'thu_nhap', 'uid-3',
    ]);
    expect(data.categories?.find((c) => c.id === 'uid-2')).toMatchObject({ parentId: 'uid-1', name: 'Trà sữa', isSystem: false });
    expect(data.categoryBudgets?.map((b) => [b.categoryId, b.amount])).toEqual([['uid-1', 400_000], ['an_uong', 1_000_000]]);
    expect(data.transactions.find((t) => t.id === 'in1')?.categoryId).toBe('uid-3');
  });

  test('xuất → parse (checksum) → khôi phục lên DB trống: danh mục, hạn mức và categoryId khoản thu khớp 100%', async () => {
    await seedCategories();
    const snapshot = await exportSnapshot(NOW);
    const target = await freshDb();
    await initStorage(target);
    await restoreInto(target, snapshot);

    await initStorage(target);
    const restored = await exportSnapshot(NOW);
    expect(restored.data.categories).toEqual(snapshot.data.categories);
    expect(restored.data.categoryBudgets?.map(({ id: _id, ...rest }) => rest)).toEqual(
      snapshot.data.categoryBudgets?.map(({ id: _id, ...rest }) => rest),
    );
    expect((await getTransaction('in1'))?.categoryId).toBe('uid-3');
    expect((await getTransaction('ex1'))?.categoryId).toBe('uid-2');
    await initStorage(db);
  });

  test('checksum bao gồm danh mục: file bị sửa tên danh mục bị từ chối', async () => {
    await seedCategories();
    const payload = toPayload((await exportSnapshot(NOW)).data);
    const tampered = JSON.parse(JSON.stringify(payload));
    tampered.data.categories.find((c: { id: string }) => c.id === 'uid-1').name = 'Bị sửa';
    expect(parseBackupJson(JSON.stringify(tampered), CURRENT_SCHEMA_VERSION, verify)).toEqual({
      ok: false, code: 'ERR_IMPORT_INVALID_FILE',
    });
  });

  test('chỉ đổi tên/ẩn một danh mục hệ thống: vẫn xuất categories để không mất tuỳ chỉnh', async () => {
    await updateCategory('khac', { name: 'Linh tinh' }, { now: T1 });
    expect((await exportSnapshot(NOW)).data.categories?.find((c) => c.id === 'khac')?.name).toBe('Linh tinh');
    await setCategoryHidden('di_chuyen', true, { now: T1 });
    const { data } = await exportSnapshot(NOW);
    expect(data.categories?.find((c) => c.id === 'di_chuyen')?.hidden).toBe(true);
  });

  test('chỉ có hạn mức (7 danh mục còn nguyên bản): xuất categoryBudgets, không xuất categories', async () => {
    await upsertCategoryBudget({ month: '2026-12', categoryId: 'an_uong', amount: 500_000 }, { now: T0, newId });
    const { data } = await exportSnapshot(NOW);
    expect(data).not.toHaveProperty('categories');
    expect(data.categoryBudgets).toHaveLength(1);
  });

  test('khôi phục: danh mục hệ thống chỉ ghi đè khi file mới hơn và giữ is_system; mã tự tạo luôn is_system = 0', async () => {
    const source = await freshDb();
    await initStorage(source);
    await updateCategory('khac', { name: 'Linh tinh' }, { now: T2 });
    await createCategory({ kind: 'EXPENSE', name: 'Game', iconKey: 'bolt', colorKey: 'primary' }, { now: T0, newId });
    const snapshot = await exportSnapshot(NOW);
    // Giả mạo cờ hệ thống trong file: bản khôi phục phải bỏ qua.
    snapshot.data.categories = snapshot.data.categories?.map((c) => (c.id === 'uid-1' ? { ...c, isSystem: true } : c));

    await initStorage(db);
    await updateCategory('an_uong', { name: 'Cơm nước' }, { now: T2 });
    await updateCategory('khac', { name: 'Bản máy cũ' }, { now: T0 });
    await restoreInto(db, snapshot);

    expect((await getCategory('khac'))?.name).toBe('Linh tinh'); // file mới hơn
    expect((await getCategory('an_uong'))?.name).toBe('Cơm nước'); // máy mới hơn, file là bản seed cũ → giữ máy
    expect(await getCategory('uid-1')).toMatchObject({ name: 'Game', isSystem: false });
    expect(await getCategory('khac')).toMatchObject({ isSystem: true, parentId: null, kind: 'EXPENSE' });
  });

  test('khôi phục hạn mức theo (month, category_id): chỉ ghi đè khi updatedAt mới hơn, giữ id trên máy', async () => {
    await upsertCategoryBudget({ month: '2026-12', categoryId: 'an_uong', amount: 500_000 }, { now: T1, newId });
    const local = await getCategoryBudget('2026-12', 'an_uong');
    const base = {
      id: 'file-1', month: '2026-12', categoryId: 'an_uong', amount: 700_000, rolloverPolicy: 'CARRY_LEFTOVER' as const,
      alertAtPercent: 90, createdAt: OLD,
    };
    const send = async (updatedAt: string, extra: Partial<typeof base> = {}) => {
      const snapshot = await exportSnapshot(NOW);
      snapshot.data.categoryBudgets = [{ ...base, ...extra, updatedAt }];
      await restoreInto(db, snapshot);
    };

    await send(OLD); // cũ hơn → giữ máy
    expect(await getCategoryBudget('2026-12', 'an_uong')).toEqual(local);
    await send(T2.toISOString()); // mới hơn → ghi đè, giữ id máy
    expect(await getCategoryBudget('2026-12', 'an_uong')).toMatchObject({
      id: local?.id, amount: 700_000, rolloverPolicy: 'CARRY_LEFTOVER', alertAtPercent: 90,
    });
    await send(T2.toISOString(), { month: '2027-01', id: local?.id as string }); // tháng mới, id trùng → cấp id mới
    expect(await listCategoryBudgets('2027-01')).toHaveLength(1);
    expect((await listCategoryBudgets('2027-01'))[0].id).not.toBe(local?.id);
  });

  test('file <= v8 (không có hai khoá mới) khôi phục vẫn hợp lệ và giữ nguyên danh mục/hạn mức trên máy', async () => {
    await seedCategories();
    const before = await exportSnapshot(NOW);
    const legacy = toPayload(
      { transactions: [], monthlyBudgets: [], settings: before.data.settings, appMeta: { firstOpenDate: '2026-11-01' } },
      8,
    );
    const parsed = parseBackupJson(JSON.stringify(legacy), CURRENT_SCHEMA_VERSION, verify);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) await importSnapshotAtomic(parsed.payload, CURRENT_SCHEMA_VERSION, NOW, newId);
    expect((await exportSnapshot(NOW)).data.categories).toEqual(before.data.categories);
    expect((await exportSnapshot(NOW)).data.categoryBudgets).toEqual(before.data.categoryBudgets);
  });

  test('parse từ chối danh mục/hạn mức sai cấu trúc', () => {
    const base = (extra: object) => ({
      transactions: [], monthlyBudgets: [], appMeta: { firstOpenDate: '2026-11-01' },
      settings: { reminderEnabled: false, reminderTime: '21:00' }, ...extra,
    });
    const category = {
      id: 'c1', kind: 'EXPENSE', name: 'Game', normalizedName: 'game', iconKey: 'bolt', colorKey: 'primary', parentId: null,
      sortOrder: 7, isSystem: false, hidden: false, createdAt: OLD, updatedAt: OLD,
    };
    const budgetRow = {
      id: 'b1', month: '2026-12', categoryId: 'c1', amount: 5_000, rolloverPolicy: 'NONE', alertAtPercent: 70,
      createdAt: OLD, updatedAt: OLD,
    };
    const parse = (data: object) =>
      parseBackupJson(JSON.stringify({ app: 'vi-kheo', schemaVersion: 9, exportedAt: OLD, checksum: 'x', data }), 9);
    expect(parse(base({ categories: [category], categoryBudgets: [budgetRow] })).ok).toBe(true);
    for (const bad of [
      { ...category, name: '' },
      { ...category, name: 'a'.repeat(31) },
      { ...category, kind: 'OTHER' },
      { ...category, hidden: 1 },
      { ...category, sortOrder: 1.5 },
      { ...category, parentId: 5 },
    ]) {
      expect(parse(base({ categories: [bad] }))).toEqual({ ok: false, code: 'ERR_IMPORT_INVALID_FILE' });
    }
    for (const bad of [
      { ...budgetRow, amount: 999 },
      { ...budgetRow, amount: 100_000_000 },
      { ...budgetRow, rolloverPolicy: 'ALL' },
      { ...budgetRow, alertAtPercent: 49 },
      { ...budgetRow, alertAtPercent: 101 },
      { ...budgetRow, categoryId: '' },
    ]) {
      expect(parse(base({ categoryBudgets: [bad] }))).toEqual({ ok: false, code: 'ERR_IMPORT_INVALID_FILE' });
    }
  });

  test('lỗi CHECK khi khôi phục hạn mức: rollback toàn bộ kể cả danh mục và giao dịch', async () => {
    const snapshot = await exportSnapshot(NOW);
    snapshot.data.transactions = [tx('boom', { amount: 12_345 })];
    snapshot.data.categories = [
      {
        id: 'c-new', kind: 'EXPENSE', name: 'Mới', normalizedName: 'mới', iconKey: 'bolt', colorKey: 'primary', parentId: null,
        sortOrder: 9, isSystem: false, hidden: false, createdAt: OLD, updatedAt: OLD,
      },
    ];
    snapshot.data.categoryBudgets = [
      { id: 'bad', month: '2026-12', categoryId: 'c-new', amount: 999, rolloverPolicy: 'NONE', alertAtPercent: 70, createdAt: OLD, updatedAt: OLD },
    ];
    const payload = toPayload(snapshot.data);
    await expect(importSnapshotAtomic(payload, CURRENT_SCHEMA_VERSION, NOW, newId)).rejects.toThrow('CHECK constraint failed');
    expect(await getTransaction('boom')).toBeNull();
    expect(await getCategory('c-new')).toBeNull();
  });

  test('deleteAllData xoá danh mục tự tạo/hạn mức rồi seed lại 7 danh mục hệ thống; export lại không có khoá mới', async () => {
    await seedCategories();
    await mergeCategories('uid-2', 'an_uong', { now: T0, newId });
    await deleteAllData();
    expect((await listCategories({ includeHidden: true })).map((c) => c.id)).toEqual([
      'an_uong', 'di_chuyen', 'nha_tro', 'hoc_tap', 'mua_sam', 'khac', 'thu_nhap',
    ]);
    const { data } = await exportSnapshot(NOW);
    expect(data).not.toHaveProperty('categories');
    expect(data).not.toHaveProperty('categoryBudgets');
  });
});

describe('US26: chế độ ngân sách, giao diện và giờ nhắc trong sao lưu', () => {
  test('xuất từ máy đã đổi chế độ rồi khôi phục lên máy khác → đúng budgetMode / themeMode / reminderTime', async () => {
    await updateSettings({ reminderEnabled: true, reminderTime: '22:45', budgetMode: 'MONTHLY_ONLY', themeMode: 'DARK' });
    const snapshot = await exportSnapshot(NOW);
    expect(snapshot.data.settings).toMatchObject({ reminderTime: '22:45', budgetMode: 'MONTHLY_ONLY', themeMode: 'DARK' });
    const payload = toPayload(snapshot.data);
    expect(JSON.parse(serializeBackupData(snapshot.data)).settings).toMatchObject({ budgetMode: 'MONTHLY_ONLY', themeMode: 'DARK' });

    const target = await freshDb();
    await initStorage(target);
    await importSnapshotAtomic(payload, CURRENT_SCHEMA_VERSION, NOW);

    expect(await getSettings()).toMatchObject({
      reminderEnabled: true, reminderTime: '22:45', budgetMode: 'MONTHLY_ONLY', themeMode: 'DARK',
    });
  });

  test('file cũ (v1–v10) không có budgetMode / themeMode → khôi phục về mặc định', async () => {
    await updateSettings({ budgetMode: 'MONTHLY_ONLY', themeMode: 'LIGHT' });
    const data: BackupData = {
      transactions: [],
      monthlyBudgets: [],
      settings: { reminderEnabled: false, reminderTime: '21:00', weekStartsOn: 'MONDAY', onboardingDoneAt: OLD, reminderInviteShownAt: null },
      appMeta: { firstOpenDate: '2026-11-01' },
    };
    await importSnapshotAtomic(toPayload(data, 10), CURRENT_SCHEMA_VERSION, NOW);
    expect(await getSettings()).toMatchObject({ budgetMode: 'DAILY_ALLOWANCE', themeMode: 'SYSTEM' });
  });

  test('máy mặc định xuất ra file không chứa budgetMode / themeMode (checksum như bản cũ)', async () => {
    const snapshot = await exportSnapshot(NOW);
    const json = serializeBackupData(snapshot.data);
    expect(json).not.toContain('budgetMode');
    expect(json).not.toContain('themeMode');
  });
});

describe('US13: ví, chuyển tiền và đối chiếu số dư trong sao lưu (tương thích ngược)', () => {
  const walletDeps = () => {
    let n = 0;
    return { now: NOW, newId: () => `w-${++n}` };
  };

  async function balances(): Promise<Record<string, number>> {
    return computeAllWalletBalances(await listWallets({ includeArchived: true }), await listAllActiveTransactions());
  }

  test('máy chưa dùng đa ví: file không có wallets / walletId / defaultWalletId (checksum như v1–v11)', async () => {
    await seedSource();
    const snapshot = await exportSnapshot(NOW);
    expect(snapshot.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(snapshot.data.wallets).toBeUndefined();
    const json = serializeBackupData(snapshot.data);
    for (const key of ['wallets', 'walletId', 'transferPeerId', 'signedDelta', 'defaultWalletId']) expect(json).not.toContain(key);
    // Chuỗi JSON y hệt khi bỏ hẳn các trường US13 khỏi dữ liệu (= cách bản v11 tuần tự hoá).
    const legacy: BackupData = {
      ...snapshot.data,
      settings: { ...snapshot.data.settings, defaultWalletId: undefined },
    };
    expect(sha256(json)).toBe(sha256(serializeBackupData(legacy)));
  });

  test('xuất → khôi phục lên máy trống: đủ ví, cặp chuyển tiền, đối chiếu, ví mặc định; số dư từng ví giữ nguyên', async () => {
    const d = walletDeps();
    const bank = await createWallet({ name: 'Vietcombank', type: 'BANK', openingBalance: 500_000, setAsDefault: true, date: '2026-11-28' }, d);
    const save = await createWallet({ name: 'Heo đất', type: 'SAVINGS', openingBalance: 200_000, date: '2026-11-28' }, d);
    const momo = await createWallet({ name: 'MoMo', type: 'EWALLET' }, d);
    const { outTx } = await createTransferAtomic({ fromWalletId: bank.id, toWalletId: 'wallet_default', amount: 150_000, date: '2026-11-29' }, d);
    await reconcileWalletBalance({ walletId: 'wallet_default', actualBalance: 120_000, date: '2026-11-30' }, d);
    await archiveWallet(save.id, { transferToWalletId: momo.id, date: '2026-11-30' }, d);
    const transfersBefore = await countRows(db, "SELECT COUNT(*) AS c FROM transactions WHERE transfer_peer_id IS NOT NULL");
    const before = await balances();
    expect(before).toEqual({ wallet_default: 120_000, [bank.id]: 350_000, [save.id]: 0, [momo.id]: 200_000 });

    const snapshot = await exportSnapshot(NOW);
    expect(snapshot.data.wallets?.map((w) => [w.id, w.status])).toEqual([
      ['wallet_default', 'ACTIVE'], [bank.id, 'ACTIVE'], [save.id, 'ARCHIVED'], [momo.id, 'ACTIVE'],
    ]);
    expect(snapshot.data.settings.defaultWalletId).toBe(bank.id);
    const payload = toPayload(snapshot.data);
    const raw = JSON.stringify(payload);
    const parsed = parseBackupJson(raw, CURRENT_SCHEMA_VERSION, verify);
    expect(parsed.ok).toBe(true);
    const sourceRows = await db.getAllAsync('SELECT * FROM transactions ORDER BY id');
    const sourceWallets = await db.getAllAsync('SELECT * FROM wallets ORDER BY id');

    const target = await freshDb();
    await initStorage(target);
    if (!parsed.ok) throw new Error('file không hợp lệ');
    await importSnapshotAtomic(parsed.payload, CURRENT_SCHEMA_VERSION, NOW);

    expect(await target.getAllAsync('SELECT * FROM transactions ORDER BY id')).toEqual(sourceRows);
    expect(await target.getAllAsync('SELECT * FROM wallets ORDER BY id')).toEqual(sourceWallets);
    expect(await balances()).toEqual(before);
    expect((await getSettings()).defaultWalletId).toBe(bank.id);
    expect(await countRows(target, "SELECT COUNT(*) AS c FROM transactions WHERE transfer_peer_id IS NOT NULL")).toBe(transfersBefore);
    expect((await getTransaction(outTx.id))?.transferPeerId).toBeDefined();
  });

  test('khôi phục file cũ (v11, không có ví) → giao dịch vào wallet_default, ví mặc định = wallet_default', async () => {
    const momo = await createWallet({ name: 'MoMo', type: 'EWALLET', setAsDefault: true }, walletDeps());
    const data: BackupData = {
      transactions: [tx('old1', { updatedAt: MID }), tx('old2', { type: 'INCOME', categoryId: null, amount: 1_000_000 })],
      monthlyBudgets: [],
      settings: { reminderEnabled: false, reminderTime: '21:00', weekStartsOn: 'MONDAY', onboardingDoneAt: OLD, reminderInviteShownAt: null },
      appMeta: { firstOpenDate: '2026-11-01' },
    };
    await importSnapshotAtomic(toPayload(data, 11), CURRENT_SCHEMA_VERSION, NOW);
    expect(await db.getAllAsync('SELECT id, wallet_id, transfer_peer_id, signed_delta FROM transactions ORDER BY id')).toEqual([
      { id: 'old1', wallet_id: 'wallet_default', transfer_peer_id: null, signed_delta: null },
      { id: 'old2', wallet_id: 'wallet_default', transfer_peer_id: null, signed_delta: null },
    ]);
    expect((await getSettings()).defaultWalletId).toBe('wallet_default');
    expect(await getWallet(momo.id)).not.toBeNull();
  });

  test('ví trong file trùng tên (chuẩn hoá) với ví khác id trên máy → dùng lại ví trên máy, đổi wallet_id giao dịch', async () => {
    const local = await createWallet({ name: 'Vietcombank', type: 'BANK' }, walletDeps());
    const fileWallet = {
      id: 'file-bank', name: ' VIETCOMBANK ', normalizedName: 'vietcombank', type: 'BANK' as const, openingBalance: 0,
      includeInBudget: true, status: 'ACTIVE' as const, sortOrder: 2, createdAt: OLD, updatedAt: NEW,
    };
    const data: BackupData = {
      transactions: [tx('f1', { walletId: 'file-bank', amount: 70_000 })],
      monthlyBudgets: [],
      settings: { reminderEnabled: false, reminderTime: '21:00', weekStartsOn: 'MONDAY', onboardingDoneAt: null, reminderInviteShownAt: null, defaultWalletId: 'file-bank' },
      appMeta: { firstOpenDate: '2026-11-01' },
      wallets: [{ ...SEED_DEFAULT_WALLET }, fileWallet],
    };
    const summary = await importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW);
    expect(summary.totalProcessed).toBe(3);
    expect(await getWallet('file-bank')).toBeNull();
    expect((await listWallets()).map((w) => w.id)).toEqual(['wallet_default', local.id]);
    expect((await getTransaction('f1'))?.walletId).toBe(local.id);
    expect((await getSettings()).defaultWalletId).toBe(local.id);
  });

  const LATER_ISO = '2026-12-02T00:00:00.000Z';

  test('ví cùng id: bản trong file mới hơn mới ghi đè (BR-93); tên đụng ví khác thì giữ tên trên máy', async () => {
    const d = walletDeps();
    const a = await createWallet({ name: 'A', type: 'BANK' }, d);
    await createWallet({ name: 'B', type: 'BANK' }, d);
    const stale = { ...(await getWallet(a.id))!, name: 'A cũ', normalizedName: 'a cũ', updatedAt: OLD };
    const fresh = { ...(await getWallet(a.id))!, name: 'b', normalizedName: 'b', type: 'SAVINGS' as const, includeInBudget: false, updatedAt: LATER_ISO };
    const base: BackupData = {
      transactions: [], monthlyBudgets: [],
      settings: { reminderEnabled: false, reminderTime: '21:00', weekStartsOn: 'MONDAY', onboardingDoneAt: null, reminderInviteShownAt: null },
      appMeta: { firstOpenDate: '2026-11-01' },
    };
    await importSnapshotAtomic(toPayload({ ...base, wallets: [stale] }), CURRENT_SCHEMA_VERSION, NOW);
    expect((await getWallet(a.id))?.name).toBe('A');
    await importSnapshotAtomic(toPayload({ ...base, wallets: [fresh] }), CURRENT_SCHEMA_VERSION, NOW);
    expect(await getWallet(a.id)).toMatchObject({ name: 'A', type: 'SAVINGS', includeInBudget: false, updatedAt: LATER_ISO });
  });

  test('EC-13: lỗi giữa chừng khi khôi phục → rollback cả ví vừa nhập', async () => {
    const data: BackupData = {
      transactions: [tx('bad', { amount: 0 })],
      monthlyBudgets: [],
      settings: { reminderEnabled: false, reminderTime: '21:00', weekStartsOn: 'MONDAY', onboardingDoneAt: null, reminderInviteShownAt: null },
      appMeta: { firstOpenDate: '2026-11-01' },
      wallets: [{ ...SEED_DEFAULT_WALLET, id: 'new-w', name: 'Mới', normalizedName: 'mới' }],
    };
    await expect(importSnapshotAtomic(toPayload(data), CURRENT_SCHEMA_VERSION, NOW)).rejects.toThrow();
    expect(await getWallet('new-w')).toBeNull();
    expect(await countRows(db, 'SELECT COUNT(*) AS c FROM transactions')).toBe(0);
  });

  test('deleteAllData sau khi dùng đa ví → xuất lại không còn khoá wallets', async () => {
    await createWallet({ name: 'MoMo', type: 'EWALLET', openingBalance: 10_000, setAsDefault: true }, walletDeps());
    expect((await exportSnapshot(NOW)).data.wallets).toHaveLength(2);
    await deleteAllData();
    const snapshot = await exportSnapshot(NOW);
    expect(snapshot.data.wallets).toBeUndefined();
    expect(snapshot.data.settings.defaultWalletId).toBe('wallet_default');
  });
});

async function countRows(target: TestDb, sql: string): Promise<number> {
  return (await target.getFirstAsync<{ c: number }>(sql))?.c ?? -1;
}

test('US13 BR-31: khôi phục khi trùng tên ví vẫn giữ hai đầu chuyển tiền ở hai ví khác nhau', async () => {
  const seed = 'wallet_default';
  await updateWallet(seed, { name: 'Tiền mặt' }, { now: NOW });
  let nextId = 0;
  const sourceDeps = { now: NOW, newId: () => `source-${++nextId}` };
  const savings = await createWallet({ name: 'Ví chính', type: 'SAVINGS' }, sourceDeps);
  const { outTx, inTx } = await createTransferAtomic({
    fromWalletId: seed, toWalletId: savings.id, amount: 500_000, date: '2026-11-30',
  }, sourceDeps);
  const snapshot = await exportSnapshot(NOW);

  const target = await freshDb();
  await initStorage(target);
  await createWallet({ name: 'Tiền mặt', type: 'BANK' }, { now: NOW, newId: () => 'local-bank' });

  await importSnapshotAtomic(toPayload(snapshot.data), CURRENT_SCHEMA_VERSION, NOW);
  const restoredOut = await getTransaction(outTx.id);
  const restoredIn = await getTransaction(inTx.id);

  expect(restoredOut).toMatchObject({ type: 'TRANSFER_OUT', transferPeerId: inTx.id, amount: 500_000 });
  expect(restoredIn).toMatchObject({ type: 'TRANSFER_IN', transferPeerId: outTx.id, amount: 500_000 });
  const rawWallets = await target.getAllAsync(
    'SELECT wallet_id FROM transactions WHERE id IN (?, ?) ORDER BY type DESC',
    [outTx.id, inTx.id],
  );
  expect(rawWallets).toEqual([
    { wallet_id: seed }, { wallet_id: expect.not.stringMatching(/^wallet_default$/) },
  ]);
});
