import { createMonthlyBudget } from '@/logic/budgetForm';
import { computeDailyAllowance } from '@/logic/dailyAllowance';
import { sumByType } from '@/logic/sums';
import { getBudget, setBudget } from '@/storage/budgets';
import { initStorage } from '@/storage/db';
import {
  deleteTransaction,
  getTransaction,
  listEntryDates,
  listTransactions,
  restoreTransaction,
  saveTransaction,
  updateTransaction,
} from '@/storage/transactions';
import type { Transaction } from '@/types';
import { makeTestDb } from './helpers/sqljsDb';

const today = '2026-11-20';
const createdAt = `${today}T05:05:00.000Z`;
const editedAt = new Date('2026-11-20T06:00:00.000Z');
const deletedAt = new Date('2026-11-20T07:00:00.000Z');
const restoredAt = new Date('2026-11-20T07:00:05.000Z');

function expense(id: string, patch: Partial<Transaction> = {}): Transaction {
  return {
    id,
    type: 'EXPENSE',
    amount: 30_000,
    categoryId: 'an_uong',
    note: 'cơm',
    date: today,
    createdAt,
    updatedAt: createdAt,
    deletedAt: null,
    ...patch,
  };
}

let db: Awaited<ReturnType<typeof makeTestDb>>;

beforeEach(async () => {
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => db.close());

const listToday = () => listTransactions(today, today);
const idsToday = async () => (await listToday()).map(({ id }) => id);

describe('getTransaction', () => {
  test('đọc đủ trường theo id; id không tồn tại → null', async () => {
    const t = expense('a');
    await saveTransaction(t);
    expect(await getTransaction('a')).toStrictEqual(t);
    expect(await getTransaction('missing')).toBeNull();
  });

  test('bỏ trường note khi cột note là NULL (đồng nhất với listTransactions)', async () => {
    const { note: _note, ...withoutNote } = expense('a');
    await saveTransaction(withoutNote);
    const read = await getTransaction('a');
    expect(read).toStrictEqual(withoutNote);
    expect(read).not.toHaveProperty('note');
  });
});

describe('updateTransaction (AC2, AC3, BR-11)', () => {
  test('sửa 30.000 → 35.000: amount và updatedAt mới, phần còn lại giữ nguyên', async () => {
    await saveTransaction(expense('a'));
    await updateTransaction(expense('a', { amount: 35_000 }), editedAt);

    expect(await getTransaction('a')).toStrictEqual(
      expense('a', { amount: 35_000, updatedAt: editedAt.toISOString() }),
    );
    expect(await listToday()).toHaveLength(1);
  });

  test('BR-11: type, date, createdAt không đổi dù đối tượng truyền vào khác', async () => {
    await saveTransaction(expense('a'));
    await updateTransaction(
      expense('a', {
        amount: 35_000,
        type: 'INCOME',
        date: '2026-11-01',
        createdAt: '2020-01-01T00:00:00.000Z',
      }),
      editedAt,
    );

    expect(await getTransaction('a')).toMatchObject({
      type: 'EXPENSE',
      date: today,
      createdAt,
      amount: 35_000,
      categoryId: 'an_uong',
      updatedAt: editedAt.toISOString(),
    });
  });

  test('sửa danh mục và ghi chú; ghi chú được trim, rỗng thì bỏ trường note', async () => {
    await saveTransaction(expense('a'));
    await updateTransaction(expense('a', { categoryId: 'di_chuyen', note: '  xe buýt  ' }), editedAt);
    expect(await getTransaction('a')).toMatchObject({ categoryId: 'di_chuyen', note: 'xe buýt' });

    await updateTransaction(expense('a', { categoryId: 'di_chuyen', note: '   ' }), editedAt);
    expect(await getTransaction('a')).not.toHaveProperty('note');
  });

  test('ghi chú dài hơn 100 ký tự bị cắt còn 100', async () => {
    await saveTransaction(expense('a'));
    await updateTransaction(expense('a', { note: 'x'.repeat(120) }), editedAt);
    expect((await getTransaction('a'))?.note).toBe('x'.repeat(100));
  });

  test('khoản INCOME luôn giữ categoryId = null dù đối tượng truyền vào có danh mục', async () => {
    const income = expense('in', { type: 'INCOME', categoryId: null, amount: 1_200_000 });
    await saveTransaction(income);
    await updateTransaction({ ...income, amount: 1_300_000, categoryId: 'an_uong' }, editedAt);

    expect(await getTransaction('in')).toMatchObject({ type: 'INCOME', categoryId: null, amount: 1_300_000 });
  });

  test.each([
    ['không nguyên', 30_000.5, 'Số tiền phải là số nguyên VND.'],
    ['bằng 0', 0, 'CHECK constraint failed'],
    ['âm', -1, 'CHECK constraint failed'],
    ['lớn hơn 99.999.999', 100_000_000, 'CHECK constraint failed'],
  ])('từ chối số tiền %s và giữ nguyên bản ghi', async (_name, amount, message) => {
    const original = expense('a');
    await saveTransaction(original);

    await expect(updateTransaction(expense('a', { amount }), editedAt)).rejects.toThrow(message);
    expect(await getTransaction('a')).toStrictEqual(original);
  });

  test('chấp nhận biên 1 và 99.999.999', async () => {
    await saveTransaction(expense('a'));
    await updateTransaction(expense('a', { amount: 99_999_999 }), editedAt);
    expect((await getTransaction('a'))?.amount).toBe(99_999_999);
    await updateTransaction(expense('a', { amount: 1 }), editedAt);
    expect((await getTransaction('a'))?.amount).toBe(1);
  });

  test('không sửa khoản đã xoá mềm', async () => {
    await saveTransaction(expense('a'));
    await deleteTransaction('a', deletedAt);
    await updateTransaction(expense('a', { amount: 35_000 }), editedAt);
    expect((await getTransaction('a'))?.amount).toBe(30_000);
  });

  test('id không tồn tại: không lỗi, không tạo bản ghi', async () => {
    await expect(updateTransaction(expense('ghost'), editedAt)).resolves.toBeUndefined();
    expect(await getTransaction('ghost')).toBeNull();
  });
});

describe('deleteTransaction (AC6, BR-90)', () => {
  test('xoá mềm: ẩn khỏi listTransactions và listEntryDates, getTransaction vẫn đọc được', async () => {
    await saveTransaction(expense('a'));
    await deleteTransaction('a', deletedAt);

    expect(await listToday()).toStrictEqual([]);
    expect(await listEntryDates(today, today)).toStrictEqual([]);
    expect(await getTransaction('a')).toStrictEqual(
      expense('a', { deletedAt: deletedAt.toISOString(), updatedAt: deletedAt.toISOString() }),
    );
  });

  test('gọi xoá lần 2 không ghi đè deletedAt', async () => {
    await saveTransaction(expense('a'));
    await deleteTransaction('a', deletedAt);
    await deleteTransaction('a', new Date('2026-11-20T09:00:00.000Z'));

    const read = await getTransaction('a');
    expect(read?.deletedAt).toBe(deletedAt.toISOString());
    expect(read?.updatedAt).toBe(deletedAt.toISOString());
  });

  test('chỉ xoá khoản được chỉ định, khoản khác cùng ngày còn nguyên', async () => {
    await saveTransaction(expense('a'));
    await saveTransaction(expense('b', { createdAt: `${today}T06:00:00.000Z` }));
    await deleteTransaction('a', deletedAt);

    expect(await idsToday()).toStrictEqual(['b']);
    expect(await listEntryDates(today, today)).toStrictEqual([today]);
  });

  test('id không tồn tại: không lỗi', async () => {
    await expect(deleteTransaction('ghost', deletedAt)).resolves.toBeUndefined();
  });

  test('Review Focus #2: sửa 30.000 → 35.000 rồi xoá → bản ghi giữ amount = 35000', async () => {
    await saveTransaction(expense('a'));
    await updateTransaction(expense('a', { amount: 35_000 }), editedAt);
    await deleteTransaction('a', deletedAt);

    const read = await getTransaction('a');
    expect(read?.amount).toBe(35_000);
    expect(read?.deletedAt).not.toBeNull();
  });
});

describe('restoreTransaction (AC7)', () => {
  test('hoàn tác: deletedAt về null, khoản hiện lại trong danh sách và ngày ghi nhận', async () => {
    await saveTransaction(expense('a'));
    await deleteTransaction('a', deletedAt);
    await restoreTransaction('a', restoredAt);

    const read = await getTransaction('a');
    expect(read?.deletedAt).toBeNull();
    expect(read?.updatedAt).toBe(restoredAt.toISOString());
    expect(read?.createdAt).toBe(createdAt);
    expect(await idsToday()).toStrictEqual(['a']);
    expect(await listEntryDates(today, today)).toStrictEqual([today]);
  });

  test('Review Focus #1: xoá A, thêm B mới hơn, hoàn tác A → A nằm sau B, không nhảy lên đầu', async () => {
    await saveTransaction(expense('A', { createdAt: `${today}T05:00:00.000Z` }));
    await deleteTransaction('A', deletedAt);
    await saveTransaction(expense('B', { createdAt: `${today}T06:30:00.000Z` }));
    await restoreTransaction('A', restoredAt);

    expect(await idsToday()).toStrictEqual(['B', 'A']);
  });

  test('hai khoản cùng createdAt: khoản xoá rồi hoàn tác giữ nguyên thứ tự theo rowid', async () => {
    await saveTransaction(expense('first'));
    await saveTransaction(expense('second'));
    await deleteTransaction('first', deletedAt);
    await restoreTransaction('first', restoredAt);

    expect(await idsToday()).toStrictEqual(['second', 'first']);
  });

  test('khoản chưa xoá: no-op, không đổi updatedAt', async () => {
    await saveTransaction(expense('a'));
    await restoreTransaction('a', deletedAt);
    expect(await getTransaction('a')).toStrictEqual(expense('a'));
  });
});

describe('AC9: sửa khoản tháng cũ không ảnh hưởng hạn mức tháng hiện tại', () => {
  test('sửa khoản chi 2026-10-15 chỉ đổi tổng tháng 10, computeDailyAllowance 2026-11-16 giữ nguyên', async () => {
    await setBudget(
      createMonthlyBudget({ amount: 3_000_000, source: 'MANUAL' }, new Date('2026-11-01T09:00:00+07:00')),
    );
    await saveTransaction(
      expense('oct', { date: '2026-10-15', amount: 200_000, createdAt: '2026-10-15T05:00:00.000Z' }),
    );
    await saveTransaction(
      expense('nov', { date: '2026-11-10', amount: 1_800_000, createdAt: '2026-11-10T05:00:00.000Z' }),
    );

    const readNov = async () =>
      computeDailyAllowance({
        budget: await getBudget('2026-11'),
        transactions: await listTransactions('2026-11-01', '2026-11-30'),
        today: '2026-11-16',
      });
    const sumOct = async () =>
      sumByType(await listTransactions('2026-10-01', '2026-10-31'), 'EXPENSE', '2026-10-01', '2026-10-31');

    const novBefore = await readNov();
    expect(novBefore.dayLimit).toBe(80_000);
    expect(await sumOct()).toBe(200_000);

    await updateTransaction(expense('oct', { date: '2026-10-15', amount: 250_000 }), editedAt);

    expect(await sumOct()).toBe(250_000);
    expect(await readNov()).toStrictEqual(novBefore);
  });
});
