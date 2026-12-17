import { createHash } from 'node:crypto';
import { buildBackupPayload, serializeBackupData, type BackupData } from '@/logic/backup';
import { evaluateBackupReminder } from '@/logic/backupReminder';
import { ensureAppMeta } from '@/storage/appMeta';
import {
  getBackupReminderMetrics,
  getLastRestorableBackupRecord,
  importSnapshotAtomic,
  recordBackup,
} from '@/storage/backup';
import { initStorage } from '@/storage/db';
import { CURRENT_SCHEMA_VERSION } from '@/storage/migrations';
import { getSettings, updateSettings } from '@/storage/settings';
import { saveTransaction } from '@/storage/transactions';
import type { Transaction } from '@/types';
import { makeTestDb } from './helpers/sqljsDb';

jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

function tx(id: string, date: string, updatedAt: string, deletedAt: string | null = null): Transaction {
  return {
    id,
    type: 'EXPENSE',
    amount: 35_000,
    categoryId: 'an_uong',
    date,
    createdAt: updatedAt,
    updatedAt,
    deletedAt,
  };
}

describe('storage backup reminder (US27)', () => {
  let db: Awaited<ReturnType<typeof makeTestDb>>;

  beforeEach(async () => {
    db = await makeTestDb();
    await initStorage(db);
  });

  afterEach(() => db.close());

  test('EXPORT_CSV không đặt lại bộ đếm nhắc sao lưu; chỉ EXPORT_JSON_FULL hoặc IMPORT_JSON mới tính', async () => {
    await ensureAppMeta('2026-12-01', () => 'install-1');
    await saveTransaction(tx('t1', '2026-12-02', '2026-12-02T08:00:00.000Z'));
    await recordBackup({
      kind: 'EXPORT_CSV',
      createdAt: '2026-12-07T08:00:00.000Z',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      recordCount: 1,
      checksum: null,
    });

    expect(await getLastRestorableBackupRecord()).toBeNull();
    const metrics = await getBackupReminderMetrics('2026-12-08');
    expect(metrics).toEqual({
      today: '2026-12-08',
      firstOpenDate: '2026-12-01',
      lastBackupDate: null,
      newTransactionsSinceBackup: 1,
      totalActiveTransactions: 1,
      snoozedUntil: null,
    });
    expect(evaluateBackupReminder(metrics)).toMatchObject({ visible: true, reason: 'TIME_ELAPSED', hasBackedUp: false });
  });

  test('EXPORT_JSON_FULL xoá snooze và đặt lại mốc đếm giao dịch mới; sửa/thêm giao dịch sau mốc làm tăng lại', async () => {
    await ensureAppMeta('2026-12-01', () => 'install-1');
    await updateSettings({ backupReminderSnoozedUntil: '2026-12-15' });
    await saveTransaction(tx('t1', '2026-12-01', '2026-12-01T08:00:00.000Z'));

    await recordBackup({
      kind: 'EXPORT_JSON_FULL',
      createdAt: '2026-12-01T10:00:00.000Z',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      recordCount: 1,
      checksum: 'abc',
    });

    expect((await getSettings()).backupReminderSnoozedUntil).toBeNull();
    const afterExport = await getBackupReminderMetrics('2026-12-10');
    expect(afterExport.newTransactionsSinceBackup).toBe(0);
    expect(evaluateBackupReminder(afterExport).visible).toBe(false);

    // Giao dịch mới cập nhật sau mốc backup.
    await saveTransaction(tx('t2', '2026-12-09', '2026-12-09T09:00:00.000Z'));
    const afterNewTx = await getBackupReminderMetrics('2026-12-10');
    expect(afterNewTx.newTransactionsSinceBackup).toBe(1);
    expect(evaluateBackupReminder(afterNewTx)).toEqual({
      visible: true,
      reason: 'TIME_ELAPSED',
      hasBackedUp: true,
      daysSinceBackup: 9,
      newTransactionsSinceBackup: 1,
    });
  });

  test('AC3: importSnapshotAtomic với markOnboardingDone=true ghi onboarding_done_at dù file có onboardingDoneAt=null và xoá snooze', async () => {
    await updateSettings({ backupReminderSnoozedUntil: '2026-12-20' });
    const data: BackupData = {
      transactions: [tx('t1', '2026-12-01', '2026-12-01T08:00:00.000Z')],
      monthlyBudgets: [],
      settings: {
        reminderEnabled: false,
        reminderTime: '21:00',
        weekStartsOn: 'MONDAY',
        onboardingDoneAt: null,
        reminderInviteShownAt: null,
      },
      appMeta: { firstOpenDate: '2026-12-01' },
    };
    const now = new Date('2026-12-17T08:00:00.000Z');
    const payload = buildBackupPayload(
      data,
      CURRENT_SCHEMA_VERSION,
      '2026-12-01T09:00:00.000Z',
      sha256(serializeBackupData(data)),
    );

    await importSnapshotAtomic(payload, CURRENT_SCHEMA_VERSION, now, undefined, { markOnboardingDone: true });

    const settings = await getSettings();
    expect(settings.onboardingDoneAt).toBe(now.toISOString());
    expect(settings.backupReminderSnoozedUntil).toBeNull();
  });
});
