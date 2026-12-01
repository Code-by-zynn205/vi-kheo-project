import { randomUUID } from 'expo-crypto';
import { stripVietnameseDiacritics, MAX_TAGS_PER_TRANSACTION } from '@/logic/tagSearch';
import { upgradeBackupPayload, type BackupData, type BackupPayload } from '@/logic/backup';
import type {
  BackupKind,
  BackupRecord,
  BudgetSource,
  CategoryId,
  Settings,
  Tag,
  TagColorKey,
  Transaction,
  TransactionTagLink,
  TransactionType,
  WeekStartsOn,
} from '@/types';
import { toLocalDate } from '@/utils/date';
import { getDb, type SqlDb } from './db';
import { CURRENT_SCHEMA_VERSION } from './migrations';

interface TransactionRow {
  id: string;
  type: TransactionType;
  amount: number;
  category_id: CategoryId | null;
  note: string | null;
  date: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface BudgetRow {
  month: string;
  amount: number;
  source: BudgetSource;
  created_at: string;
  updated_at: string;
}

interface SettingsRow {
  reminder_enabled: number;
  reminder_time: string;
  week_starts_on: WeekStartsOn;
  onboarding_done_at: string | null;
  reminder_invite_shown_at: string | null;
}

interface TagRow {
  id: string;
  name: string;
  normalized_name: string;
  color: TagColorKey;
  created_at: string;
}

interface BackupRecordRow {
  id: string;
  kind: BackupKind;
  created_at: string;
  schema_version: number;
  record_count: number;
  checksum: string | null;
}

export interface ExportSnapshot {
  data: BackupData;
  schemaVersion: number;
  exportedAt: string;
}

export interface ImportSummary {
  importedTransactions: number;
  importedBudgets: number;
  /** Số bản ghi trong file đã được xét (gồm cả khoản giữ bản trên máy vì mới hơn). */
  totalProcessed: number;
}

function toTransaction(row: TransactionRow): Transaction {
  const t: Transaction = {
    id: row.id,
    type: row.type,
    amount: row.amount,
    categoryId: row.category_id,
    date: row.date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
  if (row.note !== null) t.note = row.note;
  return t;
}

/** Đọc toàn bộ dữ liệu để xuất JSON đầy đủ (gồm xoá mềm). KHÔNG đọc `install_id` (BR-128). */
export async function exportSnapshot(now: Date = new Date()): Promise<ExportSnapshot> {
  const db = getDb();
  const transactionRows = await db.getAllAsync<TransactionRow>(
    `SELECT id, type, amount, category_id, note, date, created_at, updated_at, deleted_at
     FROM transactions ORDER BY date ASC, created_at ASC, id ASC`,
  );
  const budgetRows = await db.getAllAsync<BudgetRow>(
    'SELECT month, amount, source, created_at, updated_at FROM monthly_budgets ORDER BY month ASC',
  );
  const tagRows = await db.getAllAsync<TagRow>(
    'SELECT id, name, normalized_name, color, created_at FROM tags ORDER BY created_at ASC, id ASC',
  );
  const linkRows = await db.getAllAsync<{ transaction_id: string; tag_id: string }>(
    'SELECT transaction_id, tag_id FROM transaction_tags ORDER BY transaction_id ASC, tag_id ASC',
  );
  const settingsRow = await db.getFirstAsync<SettingsRow>(
    `SELECT reminder_enabled, reminder_time, week_starts_on, onboarding_done_at, reminder_invite_shown_at
     FROM settings WHERE id = 1`,
  );
  const meta = await db.getFirstAsync<{ first_open_date: string }>(
    'SELECT first_open_date FROM app_meta WHERE id = 1',
  );
  const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');

  const settings: Settings = settingsRow
    ? {
        reminderEnabled: settingsRow.reminder_enabled === 1,
        reminderTime: settingsRow.reminder_time,
        weekStartsOn: settingsRow.week_starts_on,
        onboardingDoneAt: settingsRow.onboarding_done_at,
        reminderInviteShownAt: settingsRow.reminder_invite_shown_at,
      }
    : {
        reminderEnabled: false,
        reminderTime: '21:00',
        weekStartsOn: 'MONDAY',
        onboardingDoneAt: null,
        reminderInviteShownAt: null,
      };

  const data: BackupData = {
    transactions: transactionRows.map(toTransaction),
    monthlyBudgets: budgetRows.map((row) => ({
      month: row.month,
      amount: row.amount,
      source: row.source,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
    settings,
    appMeta: { firstOpenDate: meta?.first_open_date ?? toLocalDate(now) },
    tags: tagRows.map(
      (row): Tag => ({
        id: row.id,
        name: row.name,
        normalizedName: row.normalized_name,
        color: row.color,
        createdAt: row.created_at,
      }),
    ),
    transactionTags: linkRows.map(
      (row): TransactionTagLink => ({ transactionId: row.transaction_id, tagId: row.tag_id }),
    ),
  };
  return { data, schemaVersion: version?.user_version ?? CURRENT_SCHEMA_VERSION, exportedAt: now.toISOString() };
}

/** `true` khi `incoming` mới hơn `existing` (so theo thời điểm nên ISO khác múi giờ vẫn đúng). */
function isNewer(incoming: string, existing: string): boolean {
  const a = Date.parse(incoming);
  const b = Date.parse(existing);
  if (Number.isNaN(a) || Number.isNaN(b)) return incoming > existing;
  return a > b;
}

async function insertRecord(db: SqlDb, record: BackupRecord): Promise<void> {
  await db.runAsync(
    `INSERT INTO backup_records (id, kind, created_at, schema_version, record_count, checksum)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [record.id, record.kind, record.createdAt, record.schemaVersion, record.recordCount, record.checksum],
  );
}

/**
 * US24: khôi phục nhãn và liên kết. Nhãn trùng `normalized_name` với nhãn trên máy dùng lại nhãn trên máy (đổi id liên kết).
 * Liên kết của khoản vừa được ghi từ file thì thay hoàn toàn theo file; khoản giữ bản trên máy (mới hơn) giữ nhãn cũ.
 */
async function restoreTags(
  db: SqlDb,
  tags: readonly Tag[],
  links: readonly TransactionTagLink[] | undefined,
  writtenTransactionIds: ReadonlySet<string>,
): Promise<void> {
  const tagIdMap = new Map<string, string>();
  for (const tag of tags) {
    const normalizedName = stripVietnameseDiacritics(tag.name);
    const byId = await db.getFirstAsync<{ id: string }>('SELECT id FROM tags WHERE id = ?', [tag.id]);
    if (byId) {
      tagIdMap.set(tag.id, byId.id);
      continue;
    }
    const byName = await db.getFirstAsync<{ id: string }>('SELECT id FROM tags WHERE normalized_name = ?', [
      normalizedName,
    ]);
    if (byName) {
      tagIdMap.set(tag.id, byName.id);
      continue;
    }
    await db.runAsync('INSERT INTO tags (id, name, normalized_name, color, created_at) VALUES (?, ?, ?, ?, ?)', [
      tag.id,
      tag.name,
      normalizedName,
      tag.color,
      tag.createdAt,
    ]);
    tagIdMap.set(tag.id, tag.id);
  }

  if (links === undefined) return;
  const wanted = new Map<string, string[]>();
  for (const link of links) {
    if (!writtenTransactionIds.has(link.transactionId)) continue;
    const tagId = tagIdMap.get(link.tagId) ?? (await tagExists(db, link.tagId) ? link.tagId : null);
    if (!tagId) continue;
    const list = wanted.get(link.transactionId) ?? [];
    if (!list.includes(tagId) && list.length < MAX_TAGS_PER_TRANSACTION) list.push(tagId);
    wanted.set(link.transactionId, list);
  }
  for (const transactionId of writtenTransactionIds) {
    await db.runAsync('DELETE FROM transaction_tags WHERE transaction_id = ?', [transactionId]);
    for (const tagId of wanted.get(transactionId) ?? []) {
      await db.runAsync('INSERT INTO transaction_tags (transaction_id, tag_id) VALUES (?, ?)', [transactionId, tagId]);
    }
  }
}

async function tagExists(db: SqlDb, id: string): Promise<boolean> {
  return (await db.getFirstAsync<{ id: string }>('SELECT id FROM tags WHERE id = ?', [id])) !== null;
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

async function restoreSettings(db: SqlDb, settings: Settings): Promise<void> {
  await db.runAsync('INSERT INTO settings (id) VALUES (1) ON CONFLICT(id) DO NOTHING');
  // Mốc onboarding / lời mời nhắc: file không có thì giữ giá trị trên máy, không đưa người dùng về onboarding.
  await db.runAsync(
    `UPDATE settings SET
       reminder_enabled = ?,
       reminder_time = CASE WHEN ? = 1 THEN ? ELSE reminder_time END,
       week_starts_on = 'MONDAY',
       onboarding_done_at = COALESCE(?, onboarding_done_at),
       reminder_invite_shown_at = COALESCE(?, reminder_invite_shown_at)
     WHERE id = 1`,
    [
      Number(settings.reminderEnabled),
      Number(TIME_PATTERN.test(settings.reminderTime)),
      settings.reminderTime,
      settings.onboardingDoneAt ?? null,
      settings.reminderInviteShownAt ?? null,
    ],
  );
}

/**
 * EC-13, BR-93: khôi phục nguyên tử trong một `withTransactionAsync`. Lỗi ở bất kỳ bước nào
 * thì rollback toàn bộ. Khoản trùng `id`/`month` chỉ bị ghi đè khi bản trong file có `updatedAt` mới hơn.
 */
export async function importSnapshotAtomic(
  payload: BackupPayload,
  currentSchemaVersion: number = CURRENT_SCHEMA_VERSION,
  now: Date = new Date(),
  newId: () => string = randomUUID,
): Promise<ImportSummary> {
  if (payload.schemaVersion > currentSchemaVersion) throw new Error('ERR_IMPORT_NEWER_SCHEMA');
  const upgraded =
    payload.schemaVersion < currentSchemaVersion ? upgradeBackupPayload(payload, currentSchemaVersion) : payload;
  const { transactions, monthlyBudgets, settings, appMeta, tags, transactionTags } = upgraded.data;

  const db = getDb();
  let importedTransactions = 0;
  let importedBudgets = 0;
  const writtenTransactionIds = new Set<string>();
  const totalProcessed = transactions.length + monthlyBudgets.length;

  await db.withTransactionAsync(async () => {
    for (const t of transactions) {
      const existing = await db.getFirstAsync<{ updated_at: string }>(
        'SELECT updated_at FROM transactions WHERE id = ?',
        [t.id],
      );
      const values = [
        t.type,
        t.amount,
        t.type === 'INCOME' ? null : (t.categoryId ?? null),
        t.note ?? null,
        t.date,
        t.createdAt,
        t.updatedAt,
        t.deletedAt ?? null,
      ];
      if (!existing) {
        await db.runAsync(
          `INSERT INTO transactions (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [t.id, ...values],
        );
        importedTransactions += 1;
        writtenTransactionIds.add(t.id);
      } else if (isNewer(t.updatedAt, existing.updated_at)) {
        await db.runAsync(
          `UPDATE transactions SET type = ?, amount = ?, category_id = ?, note = ?, date = ?,
             created_at = ?, updated_at = ?, deleted_at = ? WHERE id = ?`,
          [...values, t.id],
        );
        importedTransactions += 1;
        writtenTransactionIds.add(t.id);
      }
    }

    for (const b of monthlyBudgets) {
      const existing = await db.getFirstAsync<{ updated_at: string }>(
        'SELECT updated_at FROM monthly_budgets WHERE month = ?',
        [b.month],
      );
      if (!existing) {
        await db.runAsync(
          'INSERT INTO monthly_budgets (month, amount, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
          [b.month, b.amount, b.source, b.createdAt, b.updatedAt],
        );
        importedBudgets += 1;
      } else if (isNewer(b.updatedAt, existing.updated_at)) {
        await db.runAsync(
          'UPDATE monthly_budgets SET amount = ?, source = ?, created_at = ?, updated_at = ? WHERE month = ?',
          [b.amount, b.source, b.createdAt, b.updatedAt, b.month],
        );
        importedBudgets += 1;
      }
    }

    // File cũ (<= v3) không có hai mảng này: giữ nguyên nhãn trên máy.
    if (tags !== undefined || transactionTags !== undefined) {
      await restoreTags(db, tags ?? [], transactionTags, writtenTransactionIds);
    }

    await restoreSettings(db, settings);

    const meta = await db.getFirstAsync<{ first_open_date: string }>(
      'SELECT first_open_date FROM app_meta WHERE id = 1',
    );
    // Chỉ lùi ngày dùng đầu tiên về sớm hơn; `install_id` của máy luôn giữ nguyên (file không có `installId`).
    if (!meta) {
      await db.runAsync('INSERT INTO app_meta (id, install_id, first_open_date) VALUES (1, ?, ?)', [
        newId(),
        appMeta.firstOpenDate,
      ]);
    } else if (appMeta.firstOpenDate < meta.first_open_date) {
      await db.runAsync('UPDATE app_meta SET first_open_date = ? WHERE id = 1', [appMeta.firstOpenDate]);
    }

    await insertRecord(db, {
      id: newId(),
      kind: 'IMPORT_JSON',
      createdAt: now.toISOString(),
      schemaVersion: upgraded.schemaVersion,
      recordCount: totalProcessed,
      checksum: upgraded.checksum,
    });
  });

  return { importedTransactions, importedBudgets, totalProcessed };
}

export async function recordBackup(
  input: Omit<BackupRecord, 'id'>,
  newId: () => string = randomUUID,
): Promise<BackupRecord> {
  const record: BackupRecord = { id: newId(), ...input };
  await insertRecord(getDb(), record);
  return record;
}

export async function getLastBackupRecord(): Promise<BackupRecord | null> {
  const row = await getDb().getFirstAsync<BackupRecordRow>(
    `SELECT id, kind, created_at, schema_version, record_count, checksum
     FROM backup_records ORDER BY created_at DESC, rowid DESC LIMIT 1`,
  );
  if (!row) return null;
  return {
    id: row.id,
    kind: row.kind,
    createdAt: row.created_at,
    schemaVersion: row.schema_version,
    recordCount: row.record_count,
    checksum: row.checksum,
  };
}
