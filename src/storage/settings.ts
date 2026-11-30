import type { Settings, WeekStartsOn } from '@/types';
import { getDb, type SqlDb } from './db';

interface SettingsRow {
  reminder_enabled: number;
  reminder_time: string;
  week_starts_on: WeekStartsOn;
  onboarding_done_at: string | null;
  reminder_invite_shown_at: string | null;
}

const selectSettings = `
  SELECT reminder_enabled, reminder_time, week_starts_on, onboarding_done_at, reminder_invite_shown_at
  FROM settings WHERE id = 1
`;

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
  };
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  const db = getDb();
  await createSettings(db);
  await db.runAsync(
    `UPDATE settings SET
       reminder_enabled = COALESCE(?, reminder_enabled),
       reminder_time = COALESCE(?, reminder_time),
       week_starts_on = COALESCE(?, week_starts_on),
       onboarding_done_at = CASE WHEN ? = 1 THEN ? ELSE onboarding_done_at END,
       reminder_invite_shown_at = CASE WHEN ? = 1 THEN ? ELSE reminder_invite_shown_at END
     WHERE id = 1`,
    [
      patch.reminderEnabled === undefined ? null : Number(patch.reminderEnabled),
      patch.reminderTime ?? null,
      patch.weekStartsOn ?? null,
      Number(patch.onboardingDoneAt !== undefined),
      patch.onboardingDoneAt ?? null,
      Number(patch.reminderInviteShownAt !== undefined),
      patch.reminderInviteShownAt ?? null,
    ],
  );
}
