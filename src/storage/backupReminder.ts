import type { BackupReminderInput } from '@/logic/backupReminder';
import type { BackupKind, BackupRecord } from '@/types';
import { toLocalDate } from '@/utils/date';
import { getDb } from './db';

interface BackupRecordRow {
  id: string;
  kind: BackupKind;
  created_at: string;
  schema_version: number;
  record_count: number;
  checksum: string | null;
}

function toBackupRecord(row: BackupRecordRow): BackupRecord {
  return {
    id: row.id,
    kind: row.kind,
    createdAt: row.created_at,
    schemaVersion: row.schema_version,
    recordCount: row.record_count,
    checksum: row.checksum,
  };
}

/** US27: chỉ tính lần sao lưu/khôi phục JSON đầy đủ; xuất CSV không tính là bản sao lưu khôi phục được. */
export async function getLastRestorableBackupRecord(): Promise<BackupRecord | null> {
  const row = await getDb().getFirstAsync<BackupRecordRow>(
    `SELECT id, kind, created_at, schema_version, record_count, checksum
     FROM backup_records
     WHERE kind IN ('EXPORT_JSON_FULL', 'IMPORT_JSON')
     ORDER BY created_at DESC, rowid DESC LIMIT 1`,
  );
  return row ? toBackupRecord(row) : null;
}

/** US27: đọc các chỉ số cần thiết cho `evaluateBackupReminder(metrics)` trên HomeScreen. */
export async function getBackupReminderMetrics(today: string): Promise<BackupReminderInput> {
  const db = getDb();
  const lastBackup = await getLastRestorableBackupRecord();
  const totalRow = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM transactions WHERE deleted_at IS NULL',
  );
  const totalActiveTransactions = totalRow?.count ?? 0;

  let newTransactionsSinceBackup = totalActiveTransactions;
  let lastBackupDate: string | null = null;
  if (lastBackup) {
    lastBackupDate = toLocalDate(new Date(lastBackup.createdAt));
    const newRow = await db.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) AS count FROM transactions WHERE deleted_at IS NULL AND updated_at > ?',
      [lastBackup.createdAt],
    );
    newTransactionsSinceBackup = newRow?.count ?? 0;
  }

  const meta = await db.getFirstAsync<{ first_open_date: string }>(
    'SELECT first_open_date FROM app_meta WHERE id = 1',
  );
  const settingsRow = await db.getFirstAsync<{ backup_reminder_snoozed_until: string | null }>(
    'SELECT backup_reminder_snoozed_until FROM settings WHERE id = 1',
  );

  return {
    today,
    firstOpenDate: meta?.first_open_date ?? today,
    lastBackupDate,
    newTransactionsSinceBackup,
    totalActiveTransactions,
    snoozedUntil: settingsRow?.backup_reminder_snoozed_until ?? null,
  };
}
