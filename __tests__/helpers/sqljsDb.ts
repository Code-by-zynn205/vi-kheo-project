import initSqlJs from 'sql.js';
import type { SqlBindParams, SqlDb } from '@/storage/db';

export async function makeTestDb(): Promise<SqlDb & { close(): void }> {
  const SQL = await initSqlJs();
  const database = new SQL.Database();

  function read<T>(source: string, params: SqlBindParams, firstOnly: boolean): T[] {
    const statement = database.prepare(source);
    try {
      statement.bind([...params]);
      const rows: T[] = [];
      while (statement.step()) {
        rows.push(statement.getAsObject() as T);
        if (firstOnly) break;
      }
      return rows;
    } finally {
      statement.free();
    }
  }

  return {
    async execAsync(source) {
      database.run(source);
    },
    async runAsync(source, params = []) {
      database.run(source, [...params]);
      return { changes: database.getRowsModified() };
    },
    async getAllAsync<T>(source: string, params: SqlBindParams = []) {
      return read<T>(source, params, false);
    },
    async getFirstAsync<T>(source: string, params: SqlBindParams = []) {
      return read<T>(source, params, true)[0] ?? null;
    },
    async withTransactionAsync(task) {
      database.run('BEGIN');
      try {
        await task();
        database.run('COMMIT');
      } catch (error) {
        database.run('ROLLBACK');
        throw error;
      }
    },
    close() {
      database.close();
    },
  };
}
