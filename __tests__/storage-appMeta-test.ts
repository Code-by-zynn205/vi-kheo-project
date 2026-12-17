import { ensureAppMeta } from '@/storage/appMeta';
import { initStorage } from '@/storage/db';
import { CURRENT_SCHEMA_VERSION } from '@/storage/migrations';
import { getSettings, updateSettings } from '@/storage/settings';
import { makeTestDb } from './helpers/sqljsDb';

let db: Awaited<ReturnType<typeof makeTestDb>>;

beforeEach(async () => {
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => db.close());

test('AC18: lưu installId và ngày mở đầu tiên, đọc schemaVersion từ SQLite', async () => {
  const first = await ensureAppMeta('2026-11-26', () => 'install-1');
  expect(first).toEqual({ installId: 'install-1', firstOpenDate: '2026-11-26', schemaVersion: CURRENT_SCHEMA_VERSION });

  await initStorage(db);
  const newId = jest.fn(() => 'install-2');
  expect(await ensureAppMeta('2026-11-27', newId)).toEqual(first);
  expect(newId).not.toHaveBeenCalled();

  const nextVersion = CURRENT_SCHEMA_VERSION + 1;
  await db.execAsync(`PRAGMA user_version = ${nextVersion}`);
  expect(await ensureAppMeta('2026-11-28', newId)).toEqual({ ...first, schemaVersion: nextVersion });
});

test('hai lời gọi đồng thời cùng nhận bản ghi cài đặt đã lưu', async () => {
  const [first, second] = await Promise.all([
    ensureAppMeta('2026-11-26', () => 'install-1'),
    ensureAppMeta('2026-11-27', () => 'install-2'),
  ]);
  expect(second).toEqual(first);
  expect(await db.getFirstAsync('SELECT count(*) AS count FROM app_meta')).toEqual({ count: 1 });
});

test('cài đặt mặc định được khởi tạo một lần và có thể đọc đồng thời', async () => {
  const defaults = {
    reminderEnabled: false, reminderTime: '21:00', weekStartsOn: 'MONDAY', onboardingDoneAt: null,
    reminderInviteShownAt: null, budgetMode: 'DAILY_ALLOWANCE', themeMode: 'SYSTEM',
    defaultWalletId: 'wallet_default', backupReminderSnoozedUntil: null,
  };
  expect(await Promise.all([getSettings(), getSettings()])).toEqual([defaults, defaults]);
  expect(await db.getFirstAsync('SELECT count(*) AS count FROM settings')).toEqual({ count: 1 });
});

test('cập nhật cài đặt trước khi đọc vẫn giữ mặc định của các trường còn lại', async () => {
  await updateSettings({ reminderEnabled: true });
  expect(await getSettings()).toEqual({
    reminderEnabled: true, reminderTime: '21:00', weekStartsOn: 'MONDAY', onboardingDoneAt: null,
    reminderInviteShownAt: null, budgetMode: 'DAILY_ALLOWANCE', themeMode: 'SYSTEM',
    defaultWalletId: 'wallet_default', backupReminderSnoozedUntil: null,
  });
});

test('bản vá độc lập giữ các trường khác và phân biệt null với bỏ qua', async () => {
  const onboardingDoneAt = '2026-11-26T08:00:00.000Z';
  await updateSettings({ reminderEnabled: true, onboardingDoneAt });
  await Promise.all([
    updateSettings({ reminderTime: '20:30' }),
    updateSettings({ reminderEnabled: false }),
  ]);
  await updateSettings({ onboardingDoneAt: undefined });
  expect(await getSettings()).toEqual({
    reminderEnabled: false, reminderTime: '20:30', weekStartsOn: 'MONDAY', onboardingDoneAt,
    reminderInviteShownAt: null, budgetMode: 'DAILY_ALLOWANCE', themeMode: 'SYSTEM',
    defaultWalletId: 'wallet_default', backupReminderSnoozedUntil: null,
  });
  await updateSettings({ onboardingDoneAt: null });
  expect((await getSettings()).onboardingDoneAt).toBeNull();
});

test('US05: reminderInviteShownAt mặc định null, ghi được, giữ khi bỏ qua và xoá được bằng null', async () => {
  const shownAt = '2026-12-01T13:00:00.000Z';
  expect((await getSettings()).reminderInviteShownAt).toBeNull();
  await updateSettings({ reminderInviteShownAt: shownAt });
  expect((await getSettings()).reminderInviteShownAt).toBe(shownAt);
  await updateSettings({ reminderEnabled: true, reminderInviteShownAt: undefined });
  expect(await getSettings()).toMatchObject({ reminderEnabled: true, reminderInviteShownAt: shownAt });
  await updateSettings({ reminderInviteShownAt: null });
  expect((await getSettings()).reminderInviteShownAt).toBeNull();
});

test('US27: backupReminderSnoozedUntil mặc định null, ghi/xoá được và kiểm tra ngày hợp lệ', async () => {
  expect((await getSettings()).backupReminderSnoozedUntil).toBeNull();
  await updateSettings({ backupReminderSnoozedUntil: '2026-12-24' });
  expect((await getSettings()).backupReminderSnoozedUntil).toBe('2026-12-24');
  await expect(updateSettings({ backupReminderSnoozedUntil: '2026-02-30' })).rejects.toThrow(RangeError);
  await expect(updateSettings({ backupReminderSnoozedUntil: 'invalid-date' })).rejects.toThrow(RangeError);
  expect((await getSettings()).backupReminderSnoozedUntil).toBe('2026-12-24');
  await updateSettings({ backupReminderSnoozedUntil: null });
  expect((await getSettings()).backupReminderSnoozedUntil).toBeNull();
});
