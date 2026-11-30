import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { openAppDb } from '@/storage/openAppDb';
import { makeTestDb } from './helpers/sqljsDb';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

test('Expo adapter truyền mảng vị trí cho SQLite, kể cả khi không có tham số', async () => {
  const sqlite = await makeTestDb();
  const native = {
    execAsync: sqlite.execAsync,
    withTransactionAsync: sqlite.withTransactionAsync,
    runAsync: jest.fn(sqlite.runAsync),
    getAllAsync: jest.fn(sqlite.getAllAsync),
    getFirstAsync: jest.fn(sqlite.getFirstAsync),
  };
  jest.mocked(openDatabaseAsync).mockResolvedValue(native as unknown as SQLiteDatabase);

  try {
    const db = await openAppDb();
    expect(openDatabaseAsync).toHaveBeenCalledWith('vi-kheo.db');
    await db.execAsync('CREATE TABLE adapter (id INTEGER PRIMARY KEY, note TEXT)');
    await db.withTransactionAsync(async () => {
      expect(await db.runAsync(
        'INSERT INTO adapter VALUES (?, ?)', [1, "O'Neil?"],
      )).toEqual({ changes: 1 });
      await db.runAsync('INSERT INTO adapter VALUES (?, ?)', [2, null]);
    });
    const all = 'SELECT * FROM adapter ORDER BY id';
    expect(await db.getAllAsync(all)).toEqual([{ id: 1, note: "O'Neil?" }, { id: 2, note: null }]);
    const first = 'SELECT * FROM adapter WHERE id = ?';
    expect(await db.getFirstAsync(first, [3])).toBeNull();
    expect(native.runAsync).toHaveBeenLastCalledWith('INSERT INTO adapter VALUES (?, ?)', [2, null]);
    expect(native.getAllAsync).toHaveBeenCalledWith(all, []);
    expect(native.getFirstAsync).toHaveBeenCalledWith(first, [3]);
  } finally {
    sqlite.close();
  }
});
