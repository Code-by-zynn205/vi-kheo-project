import { migrate } from './migrations';

export type SqlBindParams = ReadonlyArray<string | number | null>;

export interface SqlDb {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params?: SqlBindParams): Promise<{ changes: number }>;
  getAllAsync<T>(source: string, params?: SqlBindParams): Promise<T[]>;
  getFirstAsync<T>(source: string, params?: SqlBindParams): Promise<T | null>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

let activeDb: SqlDb | undefined;

export async function initStorage(db: SqlDb): Promise<void> {
  await migrate(db);
  activeDb = db;
}

export function getDb(): SqlDb {
  if (!activeDb) throw new Error('Cơ sở dữ liệu chưa được khởi tạo.');
  return activeDb;
}
