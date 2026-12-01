import { initStorage } from '@/storage/db';
import { createCategory } from '@/storage/categories';
import {
  deleteCategoryBudget,
  getCategoryBudget,
  listCategoryBudgets,
  upsertCategoryBudget,
} from '@/storage/categoryBudgets';
import { makeTestDb } from './helpers/sqljsDb';

let db: Awaited<ReturnType<typeof makeTestDb>>;
let seq = 0;
const newId = () => `id-${++seq}`;
const NOW = new Date('2026-12-01T03:00:00.000Z');
const LATER = new Date('2026-12-05T03:00:00.000Z');

beforeEach(async () => {
  seq = 0;
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => db.close());

async function errorOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return (error as Error).message;
  }
  return 'NO_ERROR';
}

const put = (patch: Partial<Parameters<typeof upsertCategoryBudget>[0]> = {}, now = NOW) =>
  upsertCategoryBudget({ month: '2026-12', categoryId: 'an_uong', amount: 500_000, ...patch }, { now, newId });

describe('upsertCategoryBudget (AC1)', () => {
  test('tạo mới: mặc định NONE / 70%, mốc thời gian là now', async () => {
    expect(await put()).toEqual({
      id: 'id-1', month: '2026-12', categoryId: 'an_uong', amount: 500_000, rolloverPolicy: 'NONE', alertAtPercent: 70,
      createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(),
    });
  });

  test('đặt lại cùng (tháng, danh mục): cập nhật tại chỗ, giữ id và createdAt; chỉ có một dòng', async () => {
    await put({ rolloverPolicy: 'CARRY_LEFTOVER', alertAtPercent: 90 });
    const updated = await put({ amount: 800_000, rolloverPolicy: 'NONE', alertAtPercent: 50 }, LATER);
    expect(updated).toMatchObject({
      id: 'id-1', amount: 800_000, rolloverPolicy: 'NONE', alertAtPercent: 50,
      createdAt: NOW.toISOString(), updatedAt: LATER.toISOString(),
    });
    expect(await listCategoryBudgets('2026-12')).toHaveLength(1);
  });

  test('bỏ trống tuỳ chọn khi sửa thì giữ giá trị đã lưu', async () => {
    await put({ rolloverPolicy: 'CARRY_LEFTOVER', alertAtPercent: 90 });
    expect(await put({ amount: 600_000 }, LATER)).toMatchObject({ rolloverPolicy: 'CARRY_LEFTOVER', alertAtPercent: 90 });
  });

  test('biên số tiền 1.000..99.999.999 và số nguyên', async () => {
    await expect(put({ amount: 1_000 })).resolves.toMatchObject({ amount: 1_000 });
    await expect(put({ amount: 99_999_999, categoryId: 'khac' })).resolves.toMatchObject({ amount: 99_999_999 });
    for (const amount of [999, 0, -5, 100_000_000, 1_500.5, Number.NaN]) {
      expect(await errorOf(put({ amount }))).toBe('ERR_CATEGORY_BUDGET_INVALID_AMOUNT');
    }
  });

  test('ngưỡng cảnh báo 50..100 nguyên; chính sách chỉ NONE / CARRY_LEFTOVER; tháng đúng dạng YYYY-MM', async () => {
    await expect(put({ alertAtPercent: 50, categoryId: 'di_chuyen' })).resolves.toMatchObject({ alertAtPercent: 50 });
    await expect(put({ alertAtPercent: 100, categoryId: 'hoc_tap' })).resolves.toMatchObject({ alertAtPercent: 100 });
    for (const alertAtPercent of [49, 101, 70.5]) {
      expect(await errorOf(put({ alertAtPercent }))).toBe('ERR_CATEGORY_BUDGET_INVALID_ALERT');
    }
    expect(await errorOf(put({ rolloverPolicy: 'ALL' as never }))).toBe('ERR_CATEGORY_BUDGET_INVALID_POLICY');
    for (const month of ['2026-13', '2026-1', '2026/12', '12-2026', '']) {
      expect(await errorOf(put({ month }))).toBe('ERR_CATEGORY_BUDGET_INVALID_MONTH');
    }
  });

  test('chỉ danh mục chi cấp 1 có hạn mức: danh mục thu, danh mục con và mã lạ bị từ chối', async () => {
    const child = await createCategory({ kind: 'EXPENSE', name: 'Cà phê', iconKey: 'khac', colorKey: 'primary', parentId: 'an_uong' }, { now: NOW, newId });
    expect(await errorOf(put({ categoryId: 'thu_nhap' }))).toBe('ERR_CATEGORY_BUDGET_INVALID_CATEGORY');
    expect(await errorOf(put({ categoryId: child.id }))).toBe('ERR_CATEGORY_BUDGET_INVALID_CATEGORY');
    expect(await errorOf(put({ categoryId: 'khong-co' }))).toBe('ERR_CATEGORY_BUDGET_INVALID_CATEGORY');
    expect(await listCategoryBudgets('2026-12')).toEqual([]);
  });

  test('danh mục tự tạo cấp 1 và danh mục hệ thống đã ẩn vẫn đặt được hạn mức', async () => {
    const custom = await createCategory({ kind: 'EXPENSE', name: 'Game', iconKey: 'bolt', colorKey: 'primary' }, { now: NOW, newId });
    await db.runAsync("UPDATE categories SET hidden = 1 WHERE id = 'khac'");
    await expect(put({ categoryId: custom.id })).resolves.toMatchObject({ categoryId: custom.id });
    await expect(put({ categoryId: 'khac' })).resolves.toMatchObject({ categoryId: 'khac' });
  });
});

describe('listCategoryBudgets / getCategoryBudget / deleteCategoryBudget (AC6)', () => {
  test('list theo tháng, get theo (tháng, danh mục), xoá chỉ đúng một dòng', async () => {
    await put({ categoryId: 'an_uong' });
    await put({ categoryId: 'di_chuyen', amount: 200_000 });
    await put({ month: '2026-11', categoryId: 'an_uong', amount: 400_000 });

    expect((await listCategoryBudgets('2026-12')).map((b) => b.categoryId)).toEqual(['an_uong', 'di_chuyen']);
    expect(await listCategoryBudgets('2027-01')).toEqual([]);
    expect(await getCategoryBudget('2026-11', 'an_uong')).toMatchObject({ amount: 400_000 });
    expect(await getCategoryBudget('2026-11', 'di_chuyen')).toBeNull();

    await deleteCategoryBudget('2026-12', 'an_uong');
    expect(await getCategoryBudget('2026-12', 'an_uong')).toBeNull();
    expect(await getCategoryBudget('2026-12', 'di_chuyen')).not.toBeNull();
    expect(await getCategoryBudget('2026-11', 'an_uong')).not.toBeNull();
    await expect(deleteCategoryBudget('2026-12', 'an_uong')).resolves.toBeUndefined();
  });
});
