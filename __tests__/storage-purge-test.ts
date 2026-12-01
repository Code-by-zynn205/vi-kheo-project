import type { Transaction } from '@/types';
import { initStorage } from '@/storage/db';
import { getTransaction, purgeDeletedTransactions, saveTransaction } from '@/storage/transactions';
import { makeTestDb } from './helpers/sqljsDb';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date('2026-11-30T12:00:00.000Z');
const cutoffIso = new Date(now.getTime() - 30 * DAY).toISOString();

function tx(id: string, deletedAt: string | null): Transaction {
  return {
    id,
    type: 'EXPENSE',
    amount: 20_000,
    categoryId: 'an_uong',
    date: '2026-10-01',
    createdAt: '2026-10-01T08:00:00.000Z',
    updatedAt: '2026-10-01T08:00:00.000Z',
    deletedAt,
  };
}

let db: Awaited<ReturnType<typeof makeTestDb>>;

beforeEach(async () => {
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => db.close());

test('P1: xoá vĩnh viễn bản xoá mềm quá 30 ngày, giữ bản < 30 ngày và khoản đang hoạt động (BR-91)', async () => {
  await saveTransaction(tx('old', new Date(now.getTime() - 30 * DAY - 1000).toISOString()));
  await saveTransaction(tx('recent', new Date(now.getTime() - 29 * DAY).toISOString()));
  await saveTransaction(tx('active', null));

  expect(await purgeDeletedTransactions(cutoffIso)).toBe(1);

  expect(await getTransaction('old')).toBeNull();
  expect((await getTransaction('recent'))?.id).toBe('recent');
  expect((await getTransaction('active'))?.deletedAt).toBeNull();
});

test('P1: đúng biên cutoff thì giữ lại (so sánh nghiêm ngặt <)', async () => {
  await saveTransaction(tx('edge', cutoffIso));
  expect(await purgeDeletedTransactions(cutoffIso)).toBe(0);
  expect(await getTransaction('edge')).not.toBeNull();
});

test('P1: chạy lại idempotent, không còn gì để xoá trả 0', async () => {
  await saveTransaction(tx('old', new Date(now.getTime() - 31 * DAY).toISOString()));
  expect(await purgeDeletedTransactions(cutoffIso)).toBe(1);
  expect(await purgeDeletedTransactions(cutoffIso)).toBe(0);
});
