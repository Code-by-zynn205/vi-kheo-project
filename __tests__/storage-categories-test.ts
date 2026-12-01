import { initStorage } from '@/storage/db';
import {
  countCategoryUsage,
  createCategory,
  deleteCategory,
  getCategory,
  listCategories,
  listUndoableCategoryMerges,
  mergeCategories,
  reorderCategories,
  setCategoryHidden,
  undoCategoryMerge,
  updateCategory,
} from '@/storage/categories';
import { getCategoryBudget, listCategoryBudgets, upsertCategoryBudget } from '@/storage/categoryBudgets';
import { listTransactions, saveTransaction, updateTransaction } from '@/storage/transactions';
import type { Transaction } from '@/types';
import { makeTestDb } from './helpers/sqljsDb';

let db: Awaited<ReturnType<typeof makeTestDb>>;
let seq = 0;
const newId = () => `id-${++seq}`;
const NOW = new Date('2026-12-01T03:00:00.000Z');
const at = (ms: number) => new Date(NOW.getTime() + ms);
const HOUR = 60 * 60 * 1000;

beforeEach(async () => {
  seq = 0;
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => db.close());

function tx(id: string, categoryId: string | null, patch: Partial<Transaction> = {}): Transaction {
  return {
    id, type: 'EXPENSE', amount: 10_000, categoryId, date: '2026-12-01', createdAt: `c-${id}`, updatedAt: `u-${id}`,
    deletedAt: null, ...patch,
  };
}

async function errorOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return (error as Error).message;
  }
  return 'NO_ERROR';
}

const mk = (name: string, patch: Partial<Parameters<typeof createCategory>[0]> = {}) =>
  createCategory({ kind: 'EXPENSE', name, iconKey: 'khac', colorKey: 'primary', ...patch }, { now: NOW, newId });

async function count(table: string, where = '1=1'): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`);
  return row?.n ?? -1;
}

describe('seed & liệt kê (BR-40)', () => {
  test('sau migration có 6 danh mục chi + thu_nhap hệ thống theo đúng thứ tự', async () => {
    const all = await listCategories();
    expect(all.map((c) => c.id)).toEqual(['an_uong', 'di_chuyen', 'nha_tro', 'hoc_tap', 'mua_sam', 'khac', 'thu_nhap']);
    expect(all.every((c) => c.isSystem && !c.hidden && c.parentId === null)).toBe(true);
    expect((await listCategories({ kind: 'INCOME' })).map((c) => c.id)).toEqual(['thu_nhap']);
    expect(await getCategory('an_uong')).toMatchObject({ name: 'Ăn uống', normalizedName: 'ăn uống', sortOrder: 1 });
    expect(await getCategory('khong-co')).toBeNull();
  });

  test('listCategories mặc định bỏ danh mục ẩn; includeHidden giữ lại', async () => {
    await setCategoryHidden('khac', true, { now: NOW });
    expect((await listCategories({ kind: 'EXPENSE' })).map((c) => c.id)).not.toContain('khac');
    expect((await listCategories({ kind: 'EXPENSE', includeHidden: true })).map((c) => c.id)).toContain('khac');
  });
});

describe('createCategory (AC1, AC2, BR-40)', () => {
  test('tạo danh mục cấp 1: trim tên, chuẩn hoá, xếp cuối, không phải hệ thống', async () => {
    const c = await mk('  Cà  phê  ');
    expect(c).toMatchObject({
      id: 'id-1', kind: 'EXPENSE', name: 'Cà  phê', normalizedName: 'cà phê', parentId: null, sortOrder: 7,
      isSystem: false, hidden: false, createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(),
    });
    expect(await getCategory('id-1')).toEqual(c);
  });

  test('danh mục thu có sortOrder riêng theo kind', async () => {
    const c = await mk('Học bổng', { kind: 'INCOME', iconKey: 'wallet', colorKey: 'success' });
    expect(c.sortOrder).toBe(2);
  });

  test('tạo danh mục con dưới cha cấp 1; sortOrder theo anh em', async () => {
    const parent = await mk('Ăn vặt');
    const a = await mk('Trà sữa', { parentId: parent.id });
    const b = await mk('Bánh', { parentId: parent.id });
    expect([a.sortOrder, b.sortOrder]).toEqual([1, 2]);
    expect(a.parentId).toBe(parent.id);
  });

  test('có thể tạo con dưới danh mục hệ thống', async () => {
    expect(await mk('Cà phê', { parentId: 'an_uong' })).toMatchObject({ parentId: 'an_uong' });
  });

  test('chặn cấp 3 và cha khác kind / không tồn tại', async () => {
    const parent = await mk('Ăn vặt');
    const child = await mk('Trà sữa', { parentId: parent.id });
    expect(await errorOf(mk('Trân châu', { parentId: child.id }))).toBe('ERR_CATEGORY_MAX_DEPTH');
    expect(await errorOf(mk('Lương', { kind: 'INCOME', parentId: parent.id }))).toBe('ERR_CATEGORY_KIND_MISMATCH');
    expect(await errorOf(mk('Mồ côi', { parentId: 'khong-co' }))).toBe('ERR_CATEGORY_NOT_FOUND');
  });

  test('tên rỗng, quá 30 ký tự, icon/màu lạ', async () => {
    expect(await errorOf(mk('   '))).toBe('ERR_NAME_EMPTY');
    expect(await errorOf(mk('a'.repeat(31)))).toBe('ERR_NAME_TOO_LONG');
    expect((await mk('a'.repeat(30))).name).toHaveLength(30);
    expect(await errorOf(mk('X', { iconKey: 'rocket' as never }))).toBe('ERR_CATEGORY_INVALID');
    expect(await errorOf(mk('Y', { colorKey: 'tím' as never }))).toBe('ERR_CATEGORY_INVALID');
  });

  test('ERR_NAME_DUPLICATE: trùng không phân biệt hoa/thường/khoảng trắng trong cùng (kind, parent), kể cả danh mục hệ thống và đã ẩn', async () => {
    expect(await errorOf(mk('ĂN   UỐNG'))).toBe('ERR_NAME_DUPLICATE');
    const hidden = await mk('Game');
    await setCategoryHidden(hidden.id, true);
    expect(await errorOf(mk('game'))).toBe('ERR_NAME_DUPLICATE');
  });

  test('cùng tên được phép khác kind hoặc khác cha', async () => {
    await mk('Khác', { kind: 'INCOME' });
    const p1 = await mk('Cha 1');
    const p2 = await mk('Cha 2');
    await mk('Chung', { parentId: p1.id });
    await expect(mk('Chung', { parentId: p2.id })).resolves.toMatchObject({ parentId: p2.id });
    await expect(mk('Chung', { parentId: p1.id })).rejects.toThrow('ERR_NAME_DUPLICATE');
  });
});

describe('updateCategory', () => {
  test('đổi tên/icon/màu, giữ kind; không phải đổi sang tên của chính mình thì báo trùng', async () => {
    const a = await mk('Game');
    await mk('Phim');
    const updated = await updateCategory(a.id, { name: ' Trò chơi ', iconKey: 'bolt', colorKey: 'success' }, { now: at(HOUR) });
    expect(updated).toMatchObject({ name: 'Trò chơi', normalizedName: 'trò chơi', iconKey: 'bolt', colorKey: 'success', kind: 'EXPENSE' });
    expect(updated.updatedAt).toBe(at(HOUR).toISOString());
    expect(await errorOf(updateCategory(a.id, { name: 'PHIM' }))).toBe('ERR_NAME_DUPLICATE');
    await expect(updateCategory(a.id, { name: 'trò chơi' })).resolves.toMatchObject({ name: 'trò chơi' });
  });

  test('danh mục hệ thống đổi được tên/màu nhưng không thành danh mục con', async () => {
    await expect(updateCategory('khac', { name: 'Linh tinh', colorKey: 'success' })).resolves.toMatchObject({ isSystem: true, name: 'Linh tinh' });
    expect(await errorOf(updateCategory('khac', { parentId: 'an_uong' }))).toBe('ERR_CATEGORY_SYSTEM');
  });

  test('đặt cha: hợp lệ → cấp 2; cha có con thì không thành con (cấp 3); chính mình → chặn', async () => {
    const p = await mk('Cha');
    const q = await mk('Con tương lai');
    const kid = await mk('Cháu', { parentId: q.id });
    expect(kid.parentId).toBe(q.id);
    expect(await errorOf(updateCategory(q.id, { parentId: p.id }))).toBe('ERR_CATEGORY_MAX_DEPTH');
    expect(await errorOf(updateCategory(p.id, { parentId: p.id }))).toBe('ERR_CATEGORY_MAX_DEPTH');
    expect(await errorOf(updateCategory(p.id, { parentId: kid.id }))).toBe('ERR_CATEGORY_MAX_DEPTH');
    const lone = await mk('Lẻ loi');
    await expect(updateCategory(lone.id, { parentId: p.id })).resolves.toMatchObject({ parentId: p.id });
    await expect(updateCategory(lone.id, { parentId: null })).resolves.toMatchObject({ parentId: null });
  });

  test('chuyển thành con thì kiểm tra trùng tên với anh em mới và bỏ hạn mức riêng', async () => {
    const p = await mk('Cha');
    await mk('Trùng', { parentId: p.id });
    const solo = await mk('Trùng');
    expect(await errorOf(updateCategory(solo.id, { parentId: p.id }))).toBe('ERR_NAME_DUPLICATE');
    const other = await mk('Khác biệt');
    await upsertCategoryBudget({ month: '2026-12', categoryId: other.id, amount: 50_000 }, { now: NOW, newId });
    await updateCategory(other.id, { parentId: p.id });
    expect(await getCategoryBudget('2026-12', other.id)).toBeNull();
  });

  test('không tồn tại → ERR_CATEGORY_NOT_FOUND', async () => {
    expect(await errorOf(updateCategory('khong-co', { name: 'X' }))).toBe('ERR_CATEGORY_NOT_FOUND');
  });
});

describe('reorderCategories / setCategoryHidden (AC3, AC4)', () => {
  test('reorder ghi sortOrder 1..n; id lạ → rollback toàn bộ', async () => {
    await reorderCategories(['khac', 'an_uong', 'di_chuyen'], { now: NOW });
    const order = (await listCategories({ kind: 'EXPENSE' })).map((c) => c.id);
    expect(order.slice(0, 3)).toEqual(['khac', 'an_uong', 'di_chuyen']);
    expect(await errorOf(reorderCategories(['hoc_tap', 'khong-co']))).toBe('ERR_CATEGORY_NOT_FOUND');
    expect((await getCategory('hoc_tap'))?.sortOrder).toBe(4);
  });

  test('ẩn/hiện lại danh mục (kể cả hệ thống) không đụng giao dịch', async () => {
    await saveTransaction(tx('t1', 'an_uong'));
    const hidden = await setCategoryHidden('an_uong', true, { now: at(HOUR) });
    expect(hidden).toMatchObject({ hidden: true, updatedAt: at(HOUR).toISOString() });
    expect((await listTransactions('2026-12-01', '2026-12-31'))[0].categoryId).toBe('an_uong');
    expect(await setCategoryHidden('an_uong', false)).toMatchObject({ hidden: false });
    expect(await errorOf(setCategoryHidden('khong-co', true))).toBe('ERR_CATEGORY_NOT_FOUND');
  });
});

describe('countCategoryUsage / deleteCategory (BR-40, BR-41)', () => {
  test('đếm giao dịch chưa xoá mềm + phần chia (của khoản chưa xoá) + quy tắc định kỳ', async () => {
    const c = await mk('Game');
    await saveTransaction(tx('t1', c.id));
    await saveTransaction(tx('t2', c.id, { deletedAt: '2026-12-01T00:00:00.000Z' }));
    await saveTransaction(tx('t3', null, { hasSplits: true }));
    await saveTransaction(tx('t4', null, { hasSplits: true, deletedAt: '2026-12-01T00:00:00.000Z' }));
    await db.runAsync("INSERT INTO transaction_splits (id, transaction_id, category_id, amount) VALUES ('s1', 't3', ?, 5000)", [c.id]);
    await db.runAsync("INSERT INTO transaction_splits (id, transaction_id, category_id, amount) VALUES ('s2', 't4', ?, 5000)", [c.id]);
    await db.runAsync(
      `INSERT INTO recurring_rules (id, type, amount, category_id, frequency, interval, start_date, posting_mode, remind_days_before, status, created_at, updated_at)
       VALUES ('r1', 'EXPENSE', 5000, ?, 'MONTHLY', 1, '2026-12-01', 'CONFIRM', 0, 'ACTIVE', 'x', 'x')`,
      [c.id],
    );
    expect(await countCategoryUsage(c.id)).toBe(3);
    expect(await countCategoryUsage('khong-co')).toBe(0);
  });

  test('xoá danh mục tự tạo chưa có giao dịch: xoá luôn hạn mức liên quan', async () => {
    const c = await mk('Game');
    await upsertCategoryBudget({ month: '2026-12', categoryId: c.id, amount: 50_000 }, { now: NOW, newId });
    await deleteCategory(c.id);
    expect(await getCategory(c.id)).toBeNull();
    expect(await count('category_budgets')).toBe(0);
  });

  test('chặn xoá: hệ thống, có con, có giao dịch (BR-41), không tồn tại', async () => {
    expect(await errorOf(deleteCategory('an_uong'))).toBe('ERR_CATEGORY_SYSTEM');
    expect(await errorOf(deleteCategory('thu_nhap'))).toBe('ERR_CATEGORY_SYSTEM');
    const p = await mk('Cha');
    await mk('Con', { parentId: p.id });
    expect(await errorOf(deleteCategory(p.id))).toBe('ERR_CATEGORY_HAS_CHILDREN');
    const used = await mk('Đã dùng');
    await saveTransaction(tx('t1', used.id));
    expect(await errorOf(deleteCategory(used.id))).toBe('ERR_CATEGORY_HAS_TRANSACTIONS');
    expect(await getCategory(used.id)).not.toBeNull();
    expect(await errorOf(deleteCategory('khong-co'))).toBe('ERR_CATEGORY_NOT_FOUND');
  });

  test('chặn xoá danh mục đang là đầu của một lần gộp còn hoàn tác được; sau 24h thì xoá được', async () => {
    const a = await mk('Nguồn');
    const b = await mk('Đích');
    await mergeCategories(a.id, b.id, { now: NOW, newId });
    expect(await errorOf(deleteCategory(a.id, { now: at(HOUR) }))).toBe('ERR_CATEGORY_MERGE_PENDING');
    await expect(deleteCategory(a.id, { now: at(25 * HOUR) })).resolves.toBeUndefined();
  });
});

describe('mergeCategories (AC6, BR-42, EC-22)', () => {
  async function setup() {
    const source = await mk('Nguồn');
    const target = await mk('Đích');
    await saveTransaction(tx('t1', source.id));
    await saveTransaction(tx('t2', source.id, { deletedAt: '2026-12-01T00:00:00.000Z' }));
    await saveTransaction(tx('t3', target.id));
    await saveTransaction(tx('t4', 'an_uong'));
    await saveTransaction(tx('t5', null, { hasSplits: true }));
    await db.runAsync("INSERT INTO transaction_splits (id, transaction_id, category_id, amount) VALUES ('s1', 't5', ?, 5000)", [source.id]);
    await db.runAsync(
      `INSERT INTO recurring_rules (id, type, amount, category_id, frequency, interval, start_date, posting_mode, remind_days_before, status, created_at, updated_at)
       VALUES ('r1', 'EXPENSE', 5000, ?, 'MONTHLY', 1, '2026-12-01', 'CONFIRM', 0, 'ACTIVE', 'x', 'x')`,
      [source.id],
    );
    return { source, target };
  }

  const categoryOf = async (table: string, id: string) =>
    (await db.getFirstAsync<{ category_id: string | null }>(`SELECT category_id FROM ${table} WHERE id = ?`, [id]))?.category_id;

  test('chuyển giao dịch (kể cả xoá mềm), phần chia, định kỳ sang đích; ẩn nguồn; ghi hạn 24h', async () => {
    const { source, target } = await setup();
    const record = await mergeCategories(source.id, target.id, { now: NOW, newId });
    expect(record).toMatchObject({
      sourceCategoryId: source.id, targetCategoryId: target.id, kind: 'EXPENSE', mergedAt: NOW.toISOString(),
      expiresAt: '2026-12-02T03:00:00.000Z', undoneAt: null,
    });
    expect(await categoryOf('transactions', 't1')).toBe(target.id);
    expect(await categoryOf('transactions', 't2')).toBe(target.id);
    expect(await categoryOf('transactions', 't3')).toBe(target.id);
    expect(await categoryOf('transactions', 't4')).toBe('an_uong');
    expect(await categoryOf('transaction_splits', 's1')).toBe(target.id);
    expect(await categoryOf('recurring_rules', 'r1')).toBe(target.id);
    expect(await getCategory(source.id)).toMatchObject({ hidden: true });
    expect(await getCategory(target.id)).toMatchObject({ hidden: false });
    expect(await count('category_merges')).toBe(1);
  });

  test('chặn: cùng danh mục, khác kind, đích đang ẩn, nguồn có con, không tồn tại', async () => {
    const { source, target } = await setup();
    expect(await errorOf(mergeCategories(source.id, source.id))).toBe('ERR_MERGE_INVALID');
    expect(await errorOf(mergeCategories(source.id, 'thu_nhap'))).toBe('ERR_CATEGORY_KIND_MISMATCH');
    expect(await errorOf(mergeCategories(source.id, 'khong-co'))).toBe('ERR_CATEGORY_NOT_FOUND');
    await setCategoryHidden(target.id, true);
    expect(await errorOf(mergeCategories(source.id, target.id))).toBe('ERR_MERGE_TARGET_HIDDEN');
    await setCategoryHidden(target.id, false);
    await mk('Con của nguồn', { parentId: source.id });
    expect(await errorOf(mergeCategories(source.id, target.id))).toBe('ERR_CATEGORY_HAS_CHILDREN');
    expect(await count('category_merges')).toBe(0);
    expect(await categoryOf('transactions', 't1')).toBe(source.id);
  });

  test('EC-22: hạn mức cùng tháng được cộng dồn (trần 99.999.999); tháng chỉ nguồn có thì chuyển sang đích', async () => {
    const { source, target } = await setup();
    const put = (month: string, categoryId: string, amount: number) =>
      upsertCategoryBudget({ month, categoryId, amount }, { now: NOW, newId });
    await put('2026-12', source.id, 300_000);
    await put('2026-12', target.id, 200_000);
    await put('2026-11', source.id, 90_000_000);
    await put('2026-11', target.id, 90_000_000);
    await put('2026-10', source.id, 70_000);
    await put('2026-09', target.id, 10_000);

    await mergeCategories(source.id, target.id, { now: at(HOUR), newId });

    expect((await getCategoryBudget('2026-12', target.id))?.amount).toBe(500_000);
    expect((await getCategoryBudget('2026-11', target.id))?.amount).toBe(99_999_999);
    expect((await getCategoryBudget('2026-10', target.id))?.amount).toBe(70_000);
    expect((await getCategoryBudget('2026-09', target.id))?.amount).toBe(10_000);
    expect(await count('category_budgets', `category_id = '${source.id}'`)).toBe(0);
    expect(await listCategoryBudgets('2026-12')).toHaveLength(1);
  });

  test('gộp vào danh mục con: hạn mức đi theo cha cấp 1 của đích (BR-43)', async () => {
    const source = await mk('Nguồn');
    const parent = await mk('Cha');
    const child = await mk('Con', { parentId: parent.id });
    await upsertCategoryBudget({ month: '2026-12', categoryId: source.id, amount: 40_000 }, { now: NOW, newId });
    await mergeCategories(source.id, child.id, { now: NOW, newId });
    expect((await getCategoryBudget('2026-12', parent.id))?.amount).toBe(40_000);
    expect(await getCategoryBudget('2026-12', child.id)).toBeNull();
  });

  test('gộp lỗi giữa chừng thì rollback toàn bộ', async () => {
    const { source, target } = await setup();
    await db.execAsync('DROP TABLE category_merges');
    await expect(mergeCategories(source.id, target.id, { now: NOW, newId })).rejects.toThrow();
    expect(await categoryOf('transactions', 't1')).toBe(source.id);
    expect(await getCategory(source.id)).toMatchObject({ hidden: false });
  });
});

describe('listUndoableCategoryMerges / undoCategoryMerge (BR-42)', () => {
  test('liệt kê lần gộp còn hạn, mới nhất trước; hết 24h thì không còn', async () => {
    const a = await mk('A');
    const b = await mk('B');
    const c = await mk('C');
    const m1 = await mergeCategories(a.id, c.id, { now: NOW, newId });
    const m2 = await mergeCategories(b.id, c.id, { now: at(HOUR), newId });
    expect((await listUndoableCategoryMerges(at(2 * HOUR))).map((m) => m.id)).toEqual([m2.id, m1.id]);
    // Đúng mốc 24 giờ vẫn còn hoàn tác được; quá 1ms thì lần gộp đó hết hạn.
    expect((await listUndoableCategoryMerges(at(24 * HOUR))).map((m) => m.id)).toEqual([m2.id, m1.id]);
    expect((await listUndoableCategoryMerges(at(24 * HOUR + 1))).map((m) => m.id)).toEqual([m2.id]);
    expect(await listUndoableCategoryMerges(at(25 * HOUR + 1))).toEqual([]);
  });

  test('hoàn tác khôi phục đúng giao dịch, phần chia, định kỳ, hạn mức (cả đích) và trạng thái ẩn của nguồn', async () => {
    const source = await mk('Nguồn');
    const target = await mk('Đích');
    await setCategoryHidden(source.id, false);
    await saveTransaction(tx('t1', source.id));
    await saveTransaction(tx('t3', target.id));
    await db.runAsync(
      `INSERT INTO recurring_rules (id, type, amount, category_id, frequency, interval, start_date, posting_mode, remind_days_before, status, created_at, updated_at)
       VALUES ('r1', 'EXPENSE', 5000, ?, 'MONTHLY', 1, '2026-12-01', 'CONFIRM', 0, 'ACTIVE', 'x', 'x')`,
      [source.id],
    );
    const put = (month: string, categoryId: string, amount: number, extra: object = {}) =>
      upsertCategoryBudget({ month, categoryId, amount, ...extra }, { now: NOW, newId });
    await put('2026-12', source.id, 300_000, { rolloverPolicy: 'CARRY_LEFTOVER', alertAtPercent: 90 });
    await put('2026-12', target.id, 200_000);
    await put('2026-10', source.id, 70_000);
    const before = {
      december: await listCategoryBudgets('2026-12'),
      october: await listCategoryBudgets('2026-10'),
    };

    const record = await mergeCategories(source.id, target.id, { now: NOW, newId });
    await undoCategoryMerge(record.id, at(HOUR));

    const categoryOf = async (table: string, id: string) =>
      (await db.getFirstAsync<{ category_id: string }>(`SELECT category_id FROM ${table} WHERE id = ?`, [id]))?.category_id;
    expect(await categoryOf('transactions', 't1')).toBe(source.id);
    expect(await categoryOf('transactions', 't3')).toBe(target.id);
    expect(await categoryOf('recurring_rules', 'r1')).toBe(source.id);
    expect(await getCategory(source.id)).toMatchObject({ hidden: false });
    const sortById = <T extends { id: string }>(rows: T[]) => [...rows].sort((x, y) => x.id.localeCompare(y.id));
    expect(sortById(await listCategoryBudgets('2026-12'))).toEqual(sortById(before.december));
    expect(await listCategoryBudgets('2026-10')).toEqual(before.october);
    expect(await listUndoableCategoryMerges(at(2 * HOUR))).toEqual([]);
    expect(await db.getFirstAsync('SELECT undone_at FROM category_merges')).toEqual({ undone_at: at(HOUR).toISOString() });
  });

  test('hoàn tác giữ nguyên khoản người dùng đã sửa sang danh mục khác sau khi gộp', async () => {
    const source = await mk('Nguồn');
    const target = await mk('Đích');
    await saveTransaction(tx('t1', source.id));
    await saveTransaction(tx('t2', source.id));
    const record = await mergeCategories(source.id, target.id, { now: NOW, newId });
    await updateTransaction(tx('t2', 'an_uong'), at(HOUR));
    await undoCategoryMerge(record.id, at(2 * HOUR));
    const rows = await listTransactions('2026-12-01', '2026-12-31');
    expect(Object.fromEntries(rows.map((t) => [t.id, t.categoryId]))).toEqual({ t1: source.id, t2: 'an_uong' });
  });

  test('nguồn đã ẩn từ trước thì hoàn tác vẫn ẩn', async () => {
    const source = await mk('Nguồn');
    const target = await mk('Đích');
    await setCategoryHidden(source.id, true);
    const record = await mergeCategories(source.id, target.id, { now: NOW, newId });
    await undoCategoryMerge(record.id, at(HOUR));
    expect(await getCategory(source.id)).toMatchObject({ hidden: true });
  });

  test('ERR_MERGE_UNDO_EXPIRED: quá 24h, đã hoàn tác, không tồn tại; đúng 24h vẫn được', async () => {
    const a = await mk('A');
    const b = await mk('B');
    const record = await mergeCategories(a.id, b.id, { now: NOW, newId });
    expect(await errorOf(undoCategoryMerge(record.id, at(24 * HOUR + 1)))).toBe('ERR_MERGE_UNDO_EXPIRED');
    expect(await errorOf(undoCategoryMerge('khong-co', NOW))).toBe('ERR_MERGE_UNDO_EXPIRED');
    await undoCategoryMerge(record.id, at(24 * HOUR));
    expect(await errorOf(undoCategoryMerge(record.id, at(25 * HOUR)))).toBe('ERR_MERGE_UNDO_EXPIRED');
  });
});

describe('khoản thu giữ danh mục thu (AC7)', () => {
  test('updateTransaction giữ category_id của khoản INCOME chỉ khi là danh mục thu; còn lại vẫn NULL như cũ', async () => {
    await saveTransaction(tx('in', null, { type: 'INCOME', amount: 1_000_000 }));
    await updateTransaction(tx('in', 'thu_nhap', { type: 'INCOME', amount: 1_100_000 }), NOW);
    expect((await listTransactions('2026-12-01', '2026-12-01'))[0]).toMatchObject({ categoryId: 'thu_nhap', amount: 1_100_000 });
    await updateTransaction(tx('in', 'an_uong', { type: 'INCOME', amount: 1_100_000 }), NOW);
    expect((await listTransactions('2026-12-01', '2026-12-01'))[0].categoryId).toBeNull();
    const custom = await mk('Học bổng', { kind: 'INCOME' });
    await updateTransaction(tx('in', custom.id, { type: 'INCOME', amount: 1_100_000 }), NOW);
    expect((await listTransactions('2026-12-01', '2026-12-01'))[0].categoryId).toBe(custom.id);
    await updateTransaction(tx('in', null, { type: 'INCOME', amount: 1_100_000 }), NOW);
    expect((await listTransactions('2026-12-01', '2026-12-01'))[0].categoryId).toBeNull();
  });
});
