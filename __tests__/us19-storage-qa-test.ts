import { computeTrialStats } from '@/logic/trialStats';
import { ensureAppMeta } from '@/storage/appMeta';
import { initStorage } from '@/storage/db';
import { listEntryDates, saveTransaction } from '@/storage/transactions';
import type { Transaction } from '@/types';
import { makeTestDb } from './helpers/sqljsDb';

const firstDay = '2026-12-04';
const seventhDay = '2026-12-10';
let db: Awaited<ReturnType<typeof makeTestDb>>;

beforeEach(async () => {
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => {
  jest.restoreAllMocks();
  db.close();
});

function save(id: string, date: string, type: Transaction['type'] = 'EXPENSE') {
  return saveTransaction({
    id,
    type,
    date,
    amount: 45_678,
    categoryId: type === 'EXPENSE' ? 'an_uong' : null,
    note: 'Ghi chú riêng dùng trong test',
    createdAt: `${date}T08:00:00.000Z`,
    updatedAt: `${date}T08:00:00.000Z`,
    deletedAt: null,
  });
}

async function readTrial(today: string) {
  const { firstOpenDate } = await ensureAppMeta(today);
  const entryDates = await listEntryDates(firstOpenDate, today);
  return { firstOpenDate, entryDates, ...computeTrialStats({ firstOpenDate, today, entryDates }) };
}

test('T1 / AC2–AC4 / BR-126: đếm thu và chi theo ngày, bỏ ngày ngoài khoảng, chỉ truy vấn cột date', async () => {
  await ensureAppMeta(firstDay, () => 'test-install-id');
  await save('today', seventhDay);
  await save('before', '2026-12-03');
  await save('start', firstDay);
  await save('start-duplicate', firstDay, 'INCOME');
  await save('income-only', '2026-12-05', 'INCOME');
  await save('sunday', '2026-12-06');
  await save('tuesday', '2026-12-08');
  await save('after', '2026-12-11');
  const query = jest.spyOn(db, 'getAllAsync');

  const trial = await readTrial(seventhDay);

  expect(trial).toMatchObject({
    firstOpenDate: firstDay,
    entryDates: [firstDay, '2026-12-05', '2026-12-06', '2026-12-08', seventhDay],
    daysUsed: 7,
    daysWithEntry: 5,
    day7Date: seventhDay,
    day7Status: 'YES',
  });
  expect(query).toHaveBeenCalledTimes(1);
  expect(query).toHaveBeenCalledWith(
    expect.stringMatching(/^\s*SELECT\s+DISTINCT\s+date\s+FROM\s+transactions\s+WHERE\s+deleted_at\s+IS\s+NULL\s+AND\s+date\s+BETWEEN\s+\?\s+AND\s+\?\s+ORDER\s+BY\s+date\s+ASC\s*;?\s*$/i),
    [firstDay, seventhDay],
  );
});

test('T2 / AC2: mở lần đầu chưa ghi khoản nào thì 0/1 ngày', async () => {
  await ensureAppMeta(firstDay, () => 'test-install-id');

  await expect(readTrial(firstDay)).resolves.toMatchObject({
    firstOpenDate: firstDay,
    entryDates: [],
    daysUsed: 1,
    daysWithEntry: 0,
    day7Status: 'NOT_YET',
  });
});

test('T3 / AC5: ngày thứ ba vẫn giữ ngày mở đầu và đếm một ngày có ghi', async () => {
  await ensureAppMeta(firstDay, () => 'test-install-id');
  await save('first', firstDay, 'INCOME');

  await expect(readTrial('2026-12-06')).resolves.toMatchObject({
    firstOpenDate: firstDay,
    entryDates: [firstDay],
    daysUsed: 3,
    daysWithEntry: 1,
    day7Date: seventhDay,
    day7Status: 'NOT_YET',
  });
});

test('T4 / Review Focus 3: đủ bảy ngày và đúng nhãn thứ khi qua tháng', async () => {
  await ensureAppMeta('2026-11-28', () => 'test-install-id');
  await save('wednesday', '2026-12-02');
  await save('saturday', '2026-11-28');
  await save('monday', '2026-11-30', 'INCOME');

  const trial = await readTrial(firstDay);

  expect(trial).toMatchObject({ daysUsed: 7, daysWithEntry: 3, day7Date: firstDay, day7Status: 'NO' });
  expect(trial.last7).toEqual([
    { date: '2026-11-28', hasEntry: true, weekdayShort: 'T7' },
    { date: '2026-11-29', hasEntry: false, weekdayShort: 'CN' },
    { date: '2026-11-30', hasEntry: true, weekdayShort: 'T2' },
    { date: '2026-12-01', hasEntry: false, weekdayShort: 'T3' },
    { date: '2026-12-02', hasEntry: true, weekdayShort: 'T4' },
    { date: '2026-12-03', hasEntry: false, weekdayShort: 'T5' },
    { date: firstDay, hasEntry: false, weekdayShort: 'T6' },
  ]);
});

test('T5 / AC6: sau khi xoá mềm khoản duy nhất, ngày 08/12 không còn được đếm', async () => {
  await ensureAppMeta(firstDay, () => 'test-install-id');
  await save('keep', firstDay);
  await save('remove', '2026-12-08', 'INCOME');
  await expect(readTrial(seventhDay)).resolves.toMatchObject({ daysWithEntry: 2 });

  // US19 mới chỉ có API đọc ngày; ghi dấu xoá như US06 vào SQLite thật.
  await db.runAsync('UPDATE transactions SET deleted_at = ? WHERE id = ?', ['2026-12-08T10:00:00.000Z', 'remove']);

  const trial = await readTrial(seventhDay);
  expect(trial).toMatchObject({ entryDates: [firstDay], daysUsed: 7, daysWithEntry: 1, day7Status: 'NO' });
  expect(trial.last7.find(({ date }) => date === '2026-12-08')?.hasEntry).toBe(false);
});
