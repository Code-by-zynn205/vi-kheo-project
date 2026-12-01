import { initStorage } from '@/storage/db';
import {
  TagStorageError,
  createTag,
  deleteTag,
  getTransactionTags,
  listAllActiveTransactions,
  listTags,
  listTagsByTransactions,
  setTransactionTags,
} from '@/storage/tags';
import { saveTransaction } from '@/storage/transactions';
import type { Transaction } from '@/types';
import { makeTestDb } from './helpers/sqljsDb';

jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));

let db: Awaited<ReturnType<typeof makeTestDb>>;

const T0 = new Date('2026-12-01T01:00:00.000Z');
const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);

function tx(id: string, patch: Partial<Transaction> = {}): Transaction {
  return {
    id, type: 'EXPENSE', amount: 10_000, categoryId: 'an_uong', date: '2026-12-01',
    createdAt: T0.toISOString(), updatedAt: T0.toISOString(), deletedAt: null, ...patch,
  };
}

/** Tạo các nhãn có id g1, g2, ... theo thứ tự tên truyền vào. */
async function newTags(...names: string[]) {
  for (const [i, name] of names.entries()) await createTag(name, { now: at(i), newId: () => `g${i + 1}` });
}

beforeEach(async () => {
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => db.close());

describe('createTag', () => {
  test('AC1: bỏ # đầu, trim, lưu tên và normalizedName; màu mặc định hợp lệ', async () => {
    const tag = await createTag('#cuoi-tuan  ', { now: T0, newId: () => 'g1' });
    expect(tag).toEqual({
      id: 'g1', name: 'cuoi-tuan', normalizedName: 'cuoi-tuan', color: 'primary', createdAt: T0.toISOString(),
    });
    expect(await db.getFirstAsync('SELECT * FROM tags')).toEqual({
      id: 'g1', name: 'cuoi-tuan', normalized_name: 'cuoi-tuan', color: 'primary', created_at: T0.toISOString(),
    });
  });

  test('TG2: "do-an" rồi "DO-AN" → ERR_NAME_DUPLICATE "Tên này đã có", không thêm dòng', async () => {
    await createTag('do-an');
    const error = await createTag('DO-AN').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TagStorageError);
    expect(error).toMatchObject({ code: 'ERR_NAME_DUPLICATE', message: 'Tên này đã có' });
    expect(await listTags()).toHaveLength(1);
  });

  test('trùng không phân biệt dấu và dấu #: "Đồ Án" vs "#do   an"', async () => {
    await createTag('Đồ Án');
    await expect(createTag('#do   an')).rejects.toMatchObject({ code: 'ERR_NAME_DUPLICATE' });
  });

  test('bắt lỗi UNIQUE của SQLite khi bước kiểm trước bị vượt qua (tạo đồng thời)', async () => {
    await createTag('do-an');
    const realGetFirst = db.getFirstAsync.bind(db);
    db.getFirstAsync = (async (source: string, params?: never) =>
      source.includes('FROM tags WHERE normalized_name') ? null : realGetFirst(source, params)) as typeof db.getFirstAsync;
    try {
      await expect(createTag('DO-AN')).rejects.toMatchObject({ code: 'ERR_NAME_DUPLICATE', message: 'Tên này đã có' });
    } finally {
      db.getFirstAsync = realGetFirst;
    }
  });

  test('rỗng / quá dài ném TagStorageError tương ứng', async () => {
    await expect(createTag('  # ')).rejects.toMatchObject({ code: 'ERR_TAG_EMPTY' });
    await expect(createTag('#' + 'a'.repeat(21))).rejects.toMatchObject({ code: 'ERR_TAG_TOO_LONG' });
    expect(await listTags()).toEqual([]);
  });

  test('màu mặc định xoay vòng khi không truyền; truyền màu thì giữ nguyên', async () => {
    const colors: string[] = [];
    for (const name of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) colors.push((await createTag(name)).color);
    expect(colors).toEqual(['primary', 'an_uong', 'di_chuyen', 'nha_tro', 'hoc_tap', 'mua_sam', 'khac', 'primary']);
    expect((await createTag('z', { color: 'hoc_tap' })).color).toBe('hoc_tap');
  });
});

describe('listTags', () => {
  test('created_at giảm dần rồi name tăng dần', async () => {
    await createTag('b', { now: at(1) });
    await createTag('c', { now: at(2) });
    await createTag('a', { now: at(1) });
    expect((await listTags()).map((t) => t.name)).toEqual(['c', 'a', 'b']);
  });
});

describe('setTransactionTags / getTransactionTags', () => {
  test('thay toàn bộ nhãn của khoản, khử trùng id', async () => {
    await newTags('a', 'b', 'c');
    await setTransactionTags('t1', ['g1', 'g2', 'g1']);
    expect((await getTransactionTags('t1')).map((t) => t.id)).toEqual(['g1', 'g2']);
    await setTransactionTags('t1', ['g3']);
    expect((await getTransactionTags('t1')).map((t) => t.id)).toEqual(['g3']);
    await setTransactionTags('t1', []);
    expect(await getTransactionTags('t1')).toEqual([]);
  });

  test('AC2: đúng 5 nhãn hợp lệ; 6 nhãn → ERR_TAG_LIMIT "Tối đa 5 nhãn mỗi khoản", dữ liệu không đổi', async () => {
    await newTags('a', 'b', 'c', 'd', 'e', 'f');
    await setTransactionTags('t1', ['g1', 'g2', 'g3', 'g4', 'g5']);
    expect(await getTransactionTags('t1')).toHaveLength(5);

    const error = await setTransactionTags('t1', ['g1', 'g2', 'g3', 'g4', 'g5', 'g6']).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TagStorageError);
    expect(error).toMatchObject({ code: 'ERR_TAG_LIMIT', message: 'Tối đa 5 nhãn mỗi khoản' });
    expect((await getTransactionTags('t1')).map((t) => t.id).sort()).toEqual(['g1', 'g2', 'g3', 'g4', 'g5']);
  });

  test('6 id nhưng chỉ 5 id khác nhau vẫn hợp lệ', async () => {
    await newTags('a', 'b', 'c', 'd', 'e');
    await setTransactionTags('t1', ['g1', 'g2', 'g3', 'g4', 'g5', 'g5']);
    expect(await getTransactionTags('t1')).toHaveLength(5);
  });

  test('nguyên tử: lỗi giữa chừng hoàn tác, nhãn cũ còn nguyên', async () => {
    await newTags('a', 'b');
    await setTransactionTags('t1', ['g1']);
    await db.execAsync(`
      CREATE TRIGGER fail_link BEFORE INSERT ON transaction_tags WHEN NEW.tag_id = 'g2'
      BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
    `);
    await expect(setTransactionTags('t1', ['g1', 'g2'])).rejects.toThrow('simulated failure');
    expect((await getTransactionTags('t1')).map((t) => t.id)).toEqual(['g1']);
  });
});

describe('listTagsByTransactions', () => {
  test('mảng rỗng → {} ngay, không chạy SQL', async () => {
    const spy = jest.spyOn(db, 'getAllAsync');
    expect(await listTagsByTransactions([])).toEqual({});
    expect(spy).not.toHaveBeenCalled();
  });

  test('map txId → Tag[]; khoản không có nhãn không xuất hiện', async () => {
    await newTags('a', 'b');
    await setTransactionTags('t1', ['g1', 'g2']);
    await setTransactionTags('t2', ['g2']);
    const map = await listTagsByTransactions(['t1', 't2', 't3', 't1']);
    expect(Object.keys(map).sort()).toEqual(['t1', 't2']);
    expect(map.t1.map((t) => t.name)).toEqual(['a', 'b']);
    expect(map.t2.map((t) => t.name)).toEqual(['b']);
  });

  test('hơn 999 id vẫn chạy (chia lô, không vượt giới hạn biến SQLite)', async () => {
    await newTags('a');
    await setTransactionTags('t1', ['g1']);
    const ids = Array.from({ length: 1200 }, (_, i) => `x${i}`);
    ids.push('t1');
    expect(Object.keys(await listTagsByTransactions(ids))).toEqual(['t1']);
  });
});

describe('deleteTag', () => {
  test('xoá nhãn và mọi liên kết của nhãn, giữ liên kết nhãn khác', async () => {
    await newTags('a', 'b');
    await setTransactionTags('t1', ['g1', 'g2']);
    await setTransactionTags('t2', ['g1']);
    await deleteTag('g1');
    expect((await listTags()).map((t) => t.id)).toEqual(['g2']);
    expect(await db.getAllAsync('SELECT * FROM transaction_tags ORDER BY transaction_id')).toEqual([
      { transaction_id: 't1', tag_id: 'g2' },
    ]);
  });

  test('xoá id không tồn tại không lỗi', async () => {
    await expect(deleteTag('nope')).resolves.toBeUndefined();
  });
});

describe('listAllActiveTransactions', () => {
  test('bỏ khoản xoá mềm (BR-91), gồm mọi ngày', async () => {
    await saveTransaction(tx('a', { date: '1999-01-01' }));
    await saveTransaction(tx('b', { date: '2026-12-01' }));
    await saveTransaction(tx('c', { deletedAt: T0.toISOString() }));
    expect((await listAllActiveTransactions()).map((t) => t.id).sort()).toEqual(['a', 'b']);
  });
});
