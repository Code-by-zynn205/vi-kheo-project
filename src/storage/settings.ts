import { isValidReminderTime } from '@/logic/reminderSchedule';
import { DEFAULT_WALLET_ID } from '@/logic/wallets';
import type { BudgetMode, Settings, ThemeMode, WeekStartsOn } from '@/types';
import { getDb, type SqlDb } from './db';

export const BUDGET_MODES: readonly BudgetMode[] = ['DAILY_ALLOWANCE', 'MONTHLY_ONLY'];
export const THEME_MODES: readonly ThemeMode[] = ['SYSTEM', 'LIGHT', 'DARK'];

interface SettingsRow {
  reminder_enabled: number;
  reminder_time: string;
  week_starts_on: WeekStartsOn;
  onboarding_done_at: string | null;
  reminder_invite_shown_at: string | null;
  budget_mode: BudgetMode | null;
  theme_mode: ThemeMode | null;
  default_wallet_id: string | null;
  backup_reminder_snoozed_until: string | null;
}

const selectSettings = `
  SELECT reminder_enabled, reminder_time, week_starts_on, onboarding_done_at, reminder_invite_shown_at,
    budget_mode, theme_mode, default_wallet_id, backup_reminder_snoozed_until
  FROM settings WHERE id = 1
`;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

async function createSettings(db: SqlDb): Promise<void> {
  await db.runAsync('INSERT INTO settings (id) VALUES (1) ON CONFLICT(id) DO NOTHING');
}

export async function getSettings(): Promise<Settings> {
  const db = getDb();
  let row = await db.getFirstAsync<SettingsRow>(selectSettings);
  if (!row) {
    await createSettings(db);
    row = await db.getFirstAsync<SettingsRow>(selectSettings);
  }
  if (!row) throw new Error('Không đọc được cài đặt.');

  return {
    reminderEnabled: row.reminder_enabled === 1,
    reminderTime: row.reminder_time,
    weekStartsOn: row.week_starts_on,
    onboardingDoneAt: row.onboarding_done_at,
    reminderInviteShownAt: row.reminder_invite_shown_at,
    budgetMode: row.budget_mode ?? 'DAILY_ALLOWANCE',
    themeMode: row.theme_mode ?? 'SYSTEM',
    defaultWalletId: row.default_wallet_id ?? DEFAULT_WALLET_ID,
    backupReminderSnoozedUntil: row.backup_reminder_snoozed_until ?? null,
  };
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  // US26: kiểm trước khi ghi; sai thì ném RangeError và không đổi gì trong DB.
  if (patch.reminderTime !== undefined && !isValidReminderTime(patch.reminderTime)) {
    throw new RangeError('Giờ nhắc phải có dạng HH:mm từ 00:00 đến 23:59.');
  }
  if (patch.budgetMode !== undefined && !BUDGET_MODES.includes(patch.budgetMode)) {
    throw new RangeError('Chế độ ngân sách không hợp lệ.');
  }
  if (patch.themeMode !== undefined && !THEME_MODES.includes(patch.themeMode)) {
    throw new RangeError('Chế độ giao diện không hợp lệ.');
  }
  if (
    patch.backupReminderSnoozedUntil !== undefined &&
    patch.backupReminderSnoozedUntil !== null &&
    !isValidIsoDate(patch.backupReminderSnoozedUntil)
  ) {
    throw new RangeError('Ngày hoãn nhắc sao lưu phải có dạng YYYY-MM-DD hợp lệ.');
  }
  const db = getDb();
  // US13a: ví mặc định phải là ví đang hoạt động.
  if (patch.defaultWalletId !== undefined) {
    const wallet = await db.getFirstAsync<{ id: string }>(
      "SELECT id FROM wallets WHERE id = ? AND status = 'ACTIVE'",
      [patch.defaultWalletId],
    );
    if (!wallet) throw new RangeError('Ví mặc định phải là ví đang hoạt động.');
  }
  await createSettings(db);
  const hasSnoozePatch = patch.backupReminderSnoozedUntil !== undefined;
  const params: (string | number | null)[] = [
    patch.reminderEnabled === undefined ? null : Number(patch.reminderEnabled),
    patch.reminderTime ?? null,
    patch.weekStartsOn ?? null,
    Number(patch.onboardingDoneAt !== undefined),
    patch.onboardingDoneAt ?? null,
    Number(patch.reminderInviteShownAt !== undefined),
    patch.reminderInviteShownAt ?? null,
    patch.budgetMode ?? null,
    patch.themeMode ?? null,
    patch.defaultWalletId ?? null,
  ];
  if (hasSnoozePatch) params.push(patch.backupReminderSnoozedUntil ?? null);

  await db.runAsync(
    `UPDATE settings SET
       reminder_enabled = COALESCE(?, reminder_enabled),
       reminder_time = COALESCE(?, reminder_time),
       week_starts_on = COALESCE(?, week_starts_on),
       onboarding_done_at = CASE WHEN ? = 1 THEN ? ELSE onboarding_done_at END,
       reminder_invite_shown_at = CASE WHEN ? = 1 THEN ? ELSE reminder_invite_shown_at END,
       budget_mode = COALESCE(?, budget_mode),
       theme_mode = COALESCE(?, theme_mode),
       default_wallet_id = COALESCE(?, default_wallet_id)${
         hasSnoozePatch ? ',\n       backup_reminder_snoozed_until = ?' : ''
       }
     WHERE id = 1`,
    params,
  );
}
