import * as SQLite from 'expo-sqlite';
import type { SqlBindParams, SqlDb } from './db';

export async function openAppDb(): Promise<SqlDb> {
  const db = await SQLite.openDatabaseAsync('vi-kheo.db');

  return {
    execAsync: (source) => db.execAsync(source),
    async runAsync(source, params = []) {
      const { changes } = await db.runAsync(source, [...params]);
      return { changes };
    },
    getAllAsync<T>(source: string, params: SqlBindParams = []) {
      return db.getAllAsync<T>(source, [...params]);
    },
    getFirstAsync<T>(source: string, params: SqlBindParams = []) {
      return db.getFirstAsync<T>(source, [...params]);
    },
    withTransactionAsync: (task) => db.withTransactionAsync(task),
  };
}
