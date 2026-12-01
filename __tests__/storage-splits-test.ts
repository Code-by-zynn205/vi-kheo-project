import { initStorage } from '@/storage/db';
import {
  getTransactionSplits,
  listSplitsByTransactions,
  saveTransactionWithSplits,
  updateTransactionWithSplits,
} from '@/storage/splits';
import {
  deleteTransaction,
  getTransaction,
  listTransactions,
  listTransactionsForBudgetMonth,
  purgeDeletedTransactions,
  restoreTransaction,
  saveTransaction,
  updateTransaction,
} from '@/storage/transactions';
import type { Transaction, TransactionSplitInput } from '@/types';
import { makeTestDb } from './helpers/sqljsDb';

jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));

type TestDb = Awaited<ReturnType<typeof makeTestDb>>;

const STAMP = '2026-11-30T08:00:00.000Z';
const LATER = new Date('2026-12-01T03:00:00.000Z');

let db: TestDb;

function tx(id: string, patch: Partial<Transaction> = {}): Transaction {
  return {
    id,
    type: 'EXPENSE',
    amount: 100_000,
    categoryId: 'an_uong',
    date: '2026-11-30',
    createdAt: STAMP,
    updatedAt: STAMP,
    deletedAt: null,
    ...patch,
  };
}

const income = (id: string, patch: Partial<Transaction> = {}) =>
  tx(id, { type: 'INCOME', categoryId: null, ...patch });

const two: TransactionSplitInput[] = [
  { categoryId: 'an_uong', amount: 60_000, note: '  cơm  ' },
  { categoryId: 'di_chuyen', amount: 40_000 },
];

function idGen(prefix = 's'): () => string {
  let n = 0;
  return () => `${prefix}${(n += 1)}`;
}

async function count(table: string): Promise<number> {
  const row = await db.getFirstAsync<{ count: number }>(`SELECT COUNT(*) AS count FROM ${table}`);
  return row?.count ?? -1;
}

beforeEach(async () => {
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => db.close());

describe('lưu & đọc các cột US22 của giao dịch', () => {
  test('giao dịch mặc định giữ nguyên hình dạng cũ (không khoá mới)', async () => {
    await saveTransaction(tx('t1'));
    expect(await getTransaction('t1')).toStrictEqual(tx('t1'));
  });

  test('excludeFromReport / budgetMonth được ghi và đọc lại, chỉ khi khác mặc định', async () => {
    await saveTransaction(tx('e1', { excludeFromReport: true }));
    await saveTransaction(income('i1', { budgetMonth: '2026-12' }));
    expect(await getTransaction('e1')).toStrictEqual(tx('e1', { excludeFromReport: true }));
    expect(await getTransaction('i1')).toStrictEqual(income('i1', { budgetMonth: '2026-12' }));
    expect((await listTransactions('2026-11-01', '2026-11-30')).map((t) => t.id).sort()).toEqual(['e1', 'i1']);
  });

  test('updateTransaction: vắng mặt thì giữ nguyên cột; truyền false/null thì xoá', async () => {
    await saveTransaction(tx('e1', { excludeFromReport: true }));
    await updateTransaction(tx('e1', { amount: 50_000 }), LATER);
    expect(await getTransaction('e1')).toMatchObject({ amount: 50_000, excludeFromReport: true });

    await updateTransaction(tx('e1', { excludeFromReport: false }), LATER);
    expect(await getTransaction('e1')).not.toHaveProperty('excludeFromReport');

    await saveTransaction(income('i1', { budgetMonth: '2026-12' }));
    await updateTransaction(income('i1', { amount: 70_000 }), LATER);
    expect(await getTransaction('i1')).toMatchObject({ amount: 70_000, budgetMonth: '2026-12' });
    await updateTransaction(income('i1', { budgetMonth: null }), LATER);
    expect(await getTransaction('i1')).not.toHaveProperty('budgetMonth');
  });

  test('updateTransaction không đụng danh mục của khoản đã chia (category_id luôn NULL)', async () => {
    await saveTransactionWithSplits(tx('p1'), two, idGen());
    await updateTransaction(tx('p1', { categoryId: 'khac' }), LATER);
    expect(await getTransaction('p1')).toMatchObject({ categoryId: null, hasSplits: true });
  });
});

describe('listTransactionsForBudgetMonth (AC4)', () => {
  test('lấy khoản trong tháng theo date + khoản thu có budget_month = tháng, bỏ khoản xoá mềm', async () => {
    await saveTransaction(tx('nov-exp', { date: '2026-11-10' }));
    await saveTransaction(income('nov-inc', { date: '2026-11-05' }));
    await saveTransaction(income('nov-inc-for-dec', { date: '2026-11-28', budgetMonth: '2026-12' }));
    await saveTransaction(tx('dec-exp', { date: '2026-12-02' }));
    await saveTransaction(tx('dec-deleted', { date: '2026-12-03', deletedAt: STAMP }));
    await saveTransaction(income('dec-inc-deleted', { date: '2026-11-29', budgetMonth: '2026-12', deletedAt: STAMP }));
    await saveTransaction(income('oct-inc-for-nov', { date: '2026-10-30', budgetMonth: '2026-11' }));
    await saveTransaction(tx('oct-exp', { date: '2026-10-30' }));

    expect((await listTransactionsForBudgetMonth('2026-12')).map((t) => t.id).sort()).toEqual([
      'dec-exp',
      'nov-inc-for-dec',
    ]);
    expect((await listTransactionsForBudgetMonth('2026-11')).map((t) => t.id).sort()).toEqual([
      'nov-exp',
      'nov-inc',
      'nov-inc-for-dec',
      'oct-inc-for-nov',
    ]);
  });

  test('lấy đúng ngày cuối của tháng 2', async () => {
    await saveTransaction(tx('feb28', { date: '2027-02-28' }));
    await saveTransaction(tx('mar01', { date: '2027-03-01' }));
    expect((await listTransactionsForBudgetMonth('2027-02')).map((t) => t.id)).toEqual(['feb28']);
  });
});

describe('saveTransactionWithSplits (AC2, SP4)', () => {
  test('ghi 1 khoản cha (has_splits = 1, category_id NULL) và N phần chia', async () => {
    await saveTransactionWithSplits(tx('p1', { categoryId: 'an_uong' }), two, idGen());

    expect(await getTransaction('p1')).toStrictEqual(tx('p1', { categoryId: null, hasSplits: true }));
    expect(await getTransactionSplits('p1')).toEqual([
      { id: 's1', transactionId: 'p1', categoryId: 'an_uong', amount: 60_000, note: 'cơm' },
      { id: 's2', transactionId: 'p1', categoryId: 'di_chuyen', amount: 40_000 },
    ]);
  });

  test.each([
    ['< 2 dòng', [{ categoryId: 'an_uong', amount: 100_000 }], 'ERR_SPLIT_MIN_ROWS'],
    [
      'tổng lệch',
      [{ categoryId: 'an_uong', amount: 60_000 }, { categoryId: 'khac', amount: 30_000 }],
      'ERR_SPLIT_SUM_MISMATCH',
    ],
    [
      'phần = 0',
      [{ categoryId: 'an_uong', amount: 100_000 }, { categoryId: 'khac', amount: 0 }],
      'ERR_SPLIT_INVALID_AMOUNT',
    ],
    [
      '> 6 dòng',
      Array.from({ length: 7 }, () => ({ categoryId: 'khac', amount: 10_000 })),
      'ERR_SPLIT_MAX_ROWS',
    ],
  ] as [string, TransactionSplitInput[], string][])('từ chối %s, không ghi gì', async (_name, splits, code) => {
    await expect(saveTransactionWithSplits(tx('p1'), splits, idGen())).rejects.toThrow(code);
    expect(await count('transactions')).toBe(0);
    expect(await count('transaction_splits')).toBe(0);
  });

  test('từ chối khoản thu', async () => {
    await expect(saveTransactionWithSplits(income('p1'), two, idGen())).rejects.toThrow('Chỉ khoản chi');
    expect(await count('transactions')).toBe(0);
  });

  test('SP4: lỗi ở dòng split thứ 2 → rollback cả bảng transactions lẫn transaction_splits', async () => {
    await db.execAsync(`
      CREATE TRIGGER fail_second_split BEFORE INSERT ON transaction_splits
      WHEN (SELECT COUNT(*) FROM transaction_splits) >= 1
      BEGIN SELECT RAISE(ABORT, 'boom'); END;
    `);

    await expect(saveTransactionWithSplits(tx('p1'), two, idGen())).rejects.toThrow('boom');

    expect(await count('transactions')).toBe(0);
    expect(await count('transaction_splits')).toBe(0);

    await db.execAsync('DROP TRIGGER fail_second_split');
    await saveTransactionWithSplits(tx('p1'), two, idGen('r')); // không kẹt transaction sau lỗi
    expect(await count('transaction_splits')).toBe(2);
  });
});

describe('updateTransactionWithSplits', () => {
  test('thay toàn bộ phần chia và cập nhật cột cha; không đổi type/date/created_at', async () => {
    await saveTransactionWithSplits(tx('p1'), two, idGen());
    const next: TransactionSplitInput[] = [
      { categoryId: 'hoc_tap', amount: 70_000 },
      { categoryId: 'khac', amount: 50_000 },
    ];

    await updateTransactionWithSplits(
      tx('p1', { amount: 120_000, note: 'sửa', excludeFromReport: true, date: '1999-01-01', createdAt: 'x' }),
      next,
      LATER,
      idGen('n'),
    );

    expect(await getTransaction('p1')).toStrictEqual(
      tx('p1', {
        amount: 120_000,
        note: 'sửa',
        categoryId: null,
        hasSplits: true,
        excludeFromReport: true,
        updatedAt: LATER.toISOString(),
      }),
    );
    expect((await getTransactionSplits('p1')).map((s) => [s.id, s.categoryId, s.amount])).toEqual([
      ['n1', 'hoc_tap', 70_000],
      ['n2', 'khac', 50_000],
    ]);
  });

  test('bật chia cho khoản thường: category_id → NULL, thêm phần chia', async () => {
    await saveTransaction(tx('p1'));
    await updateTransactionWithSplits(tx('p1'), two, LATER, idGen());
    expect(await getTransaction('p1')).toMatchObject({ categoryId: null, hasSplits: true });
    expect(await count('transaction_splits')).toBe(2);
  });

  test('splits = null: bỏ chia, xoá phần cũ, trả danh mục', async () => {
    await saveTransactionWithSplits(tx('p1'), two, idGen());
    await updateTransactionWithSplits(tx('p1', { categoryId: 'mua_sam' }), null, LATER);
    expect(await getTransaction('p1')).toStrictEqual(
      tx('p1', { categoryId: 'mua_sam', updatedAt: LATER.toISOString() }),
    );
    expect(await getTransactionSplits('p1')).toEqual([]);
  });

  test('splits = null với khoản chi không có danh mục → RangeError, không đổi gì', async () => {
    await saveTransactionWithSplits(tx('p1'), two, idGen());
    await expect(updateTransactionWithSplits(tx('p1', { categoryId: null }), null, LATER)).rejects.toThrow(RangeError);
    expect(await count('transaction_splits')).toBe(2);
  });

  test('tổng lệch → từ chối và giữ nguyên phần chia cũ', async () => {
    await saveTransactionWithSplits(tx('p1'), two, idGen());
    await expect(updateTransactionWithSplits(tx('p1', { amount: 200_000 }), two, LATER, idGen('x'))).rejects.toThrow(
      'ERR_SPLIT_SUM_MISMATCH',
    );
    expect((await getTransactionSplits('p1')).map((s) => s.id)).toEqual(['s1', 's2']);
    expect((await getTransaction('p1'))?.amount).toBe(100_000);
  });

  test('SP4: lỗi giữa chừng khi thay phần chia → rollback, giữ nguyên cả cha lẫn phần cũ', async () => {
    await saveTransactionWithSplits(tx('p1'), two, idGen());
    await db.execAsync("CREATE TRIGGER fail_split AFTER DELETE ON transaction_splits BEGIN SELECT RAISE(ABORT, 'boom'); END;");
    await expect(
      updateTransactionWithSplits(
        tx('p1', { amount: 90_000, note: 'mới' }),
        [
          { categoryId: 'khac', amount: 45_000 },
          { categoryId: 'khac', amount: 45_000 },
        ],
        LATER,
        idGen('x'),
      ),
    ).rejects.toThrow('boom');
    expect(await getTransaction('p1')).toStrictEqual(tx('p1', { categoryId: null, hasSplits: true }));
    expect((await getTransactionSplits('p1')).map((s) => s.id)).toEqual(['s1', 's2']);
  });

  test('khoản đã xoá mềm hoặc không tồn tại: no-op, không tạo phần chia', async () => {
    await saveTransaction(tx('gone', { deletedAt: STAMP }));
    await updateTransactionWithSplits(tx('gone'), two, LATER, idGen());
    await updateTransactionWithSplits(tx('missing'), two, LATER, idGen());
    expect(await count('transaction_splits')).toBe(0);
  });
});

describe('getTransactionSplits / listSplitsByTransactions', () => {
  test('mảng rỗng → {}', async () => {
    expect(await listSplitsByTransactions([])).toEqual({});
  });

  test('gom theo khoản cha, giữ thứ tự ghi, bỏ id trùng, id không có phần chia vắng mặt', async () => {
    await saveTransactionWithSplits(tx('a'), two, idGen('a'));
    await saveTransactionWithSplits(
      tx('b'),
      [
        { categoryId: 'khac', amount: 50_000 },
        { categoryId: 'mua_sam', amount: 50_000 },
      ],
      idGen('b'),
    );
    await saveTransaction(tx('plain'));

    const result = await listSplitsByTransactions(['a', 'b', 'a', 'plain', 'nope']);
    expect(Object.keys(result).sort()).toEqual(['a', 'b']);
    expect(result.a.map((s) => s.id)).toEqual(['a1', 'a2']);
    expect(result.b.map((s) => s.categoryId)).toEqual(['khac', 'mua_sam']);
  });

  test('chia lô IN: 1.200 id vẫn trả đủ', async () => {
    await saveTransactionWithSplits(tx('first'), two, idGen('f'));
    await saveTransactionWithSplits(tx('last'), two, idGen('l'));
    const ids = ['first', ...Array.from({ length: 1_198 }, (_, i) => `ghost-${i}`), 'last'];
    const result = await listSplitsByTransactions(ids);
    expect(Object.keys(result).sort()).toEqual(['first', 'last']);
  });
});

describe('vòng đời khoản chia', () => {
  test('xoá mềm giữ phần chia, hoàn tác dùng lại được', async () => {
    await saveTransactionWithSplits(tx('p1'), two, idGen());
    await deleteTransaction('p1', LATER);
    expect((await getTransaction('p1'))?.deletedAt).not.toBeNull();
    expect(await count('transaction_splits')).toBe(2);
    await restoreTransaction('p1', LATER);
    expect((await getTransaction('p1'))?.deletedAt).toBeNull();
    expect((await getTransactionSplits('p1')).length).toBe(2);
  });

  test('xoá vĩnh viễn khoản cha xoá phần chia của nó, giữ phần chia của khoản khác', async () => {
    await saveTransactionWithSplits(tx('old', { deletedAt: '2026-09-01T00:00:00.000Z' }), two, idGen('o'));
    await saveTransactionWithSplits(tx('live'), two, idGen('l'));

    expect(await purgeDeletedTransactions('2026-10-01T00:00:00.000Z')).toBe(1);

    expect(await getTransaction('old')).toBeNull();
    expect(await getTransactionSplits('old')).toEqual([]);
    expect((await getTransactionSplits('live')).length).toBe(2);
  });
});
