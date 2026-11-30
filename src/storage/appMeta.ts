import { randomUUID } from 'expo-crypto';
import type { AppMeta } from '@/types';
import { getDb } from './db';

type InstallMeta = Pick<AppMeta, 'installId' | 'firstOpenDate'>;

const selectInstall = `
  SELECT install_id AS installId, first_open_date AS firstOpenDate FROM app_meta WHERE id = 1
`;

export async function ensureAppMeta(today: string, newId = randomUUID): Promise<AppMeta> {
  const db = getDb();
  let install = await db.getFirstAsync<InstallMeta>(selectInstall);
  if (!install) {
    await db.runAsync(
      `INSERT INTO app_meta (id, install_id, first_open_date)
       VALUES (1, ?, ?) ON CONFLICT(id) DO NOTHING`,
      [newId(), today],
    );
    install = await db.getFirstAsync<InstallMeta>(selectInstall);
  }

  const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if (!install || !version) throw new Error('Không đọc được thông tin cài đặt.');
  return { ...install, schemaVersion: version.user_version };
}
