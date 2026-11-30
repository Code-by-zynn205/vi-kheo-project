import initSqlJs from 'sql.js';

test('sql.js chạy SQLite thật trong jest-expo', async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  try {
    db.run('CREATE TABLE spike (id TEXT PRIMARY KEY)');
    db.run('INSERT INTO spike VALUES (?)', ['a']);
    expect(db.exec('SELECT count(*) FROM spike')[0].values).toEqual([[1]]);
  } finally {
    db.close();
  }
});
