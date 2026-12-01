import {
  CATEGORY_COLOR_KEYS,
  CATEGORY_ICON_KEYS,
  validateCategoryName,
} from '@/logic/categories';
import { MAX_CATEGORY_BUDGET } from '@/logic/categoryBudget';
import type {
  Category,
  CategoryBudget,
  CategoryColorKey,
  CategoryIconKey,
  CategoryId,
  CategoryKind,
  CategoryMergeRecord,
} from '@/types';
import { getDb, type SqlDb } from './db';
import { runExclusiveTransaction } from './transactions';

/**
 * US23: lớp lưu trữ danh mục tự tạo 2 cấp (E04 R2.2), gộp danh mục có hoàn tác 24 giờ (BR-42) và xoá/ẩn (BR-41).
 * Mọi thao tác ghi nhiều bảng chạy nguyên tử trong `withTransactionAsync` (qua `runExclusiveTransaction`).
 * Lỗi ném ra là `Error` với `message` là mã lỗi (`ERR_...`).
 */

// Nạp `expo-crypto` khi cần để nạp module này không kéo theo native module (bootstrap, test màn hình).
function randomUUID(): string {
  return (require('expo-crypto') as typeof import('expo-crypto')).randomUUID();
}

const DAY_MS = 24 * 60 * 60 * 1000;

export type CategoryErrorCode =
  | 'ERR_NAME_EMPTY'
  | 'ERR_NAME_TOO_LONG'
  | 'ERR_NAME_DUPLICATE'
  | 'ERR_CATEGORY_INVALID'
  | 'ERR_CATEGORY_NOT_FOUND'
  | 'ERR_CATEGORY_KIND_MISMATCH'
  | 'ERR_CATEGORY_MAX_DEPTH'
  | 'ERR_CATEGORY_SYSTEM'
  | 'ERR_CATEGORY_HAS_CHILDREN'
  | 'ERR_CATEGORY_HAS_TRANSACTIONS'
  | 'ERR_CATEGORY_MERGE_PENDING'
  | 'ERR_MERGE_INVALID'
  | 'ERR_MERGE_TARGET_HIDDEN'
  | 'ERR_MERGE_UNDO_EXPIRED';

function fail(code: CategoryErrorCode): never {
  throw new Error(code);
}

export interface CategoryRow {
  id: string;
  kind: CategoryKind;
  name: string;
  normalized_name: string;
  icon_key: CategoryIconKey;
  color_key: CategoryColorKey;
  parent_id: string | null;
  sort_order: number;
  is_system: number;
  hidden: number;
  created_at: string;
  updated_at: string;
}

export const CATEGORY_COLUMNS =
  'id, kind, name, normalized_name, icon_key, color_key, parent_id, sort_order, is_system, hidden, created_at, updated_at';

export function toCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    normalizedName: row.normalized_name,
    iconKey: row.icon_key,
    colorKey: row.color_key,
    parentId: row.parent_id,
    sortOrder: row.sort_order,
    isSystem: row.is_system === 1,
    hidden: row.hidden === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

interface MergeRow {
  id: string;
  source_category_id: string;
  target_category_id: string;
  kind: CategoryKind;
  snapshot_json: string;
  merged_at: string;
  expires_at: string;
  undone_at: string | null;
}

function toMergeRecord(row: MergeRow): CategoryMergeRecord {
  return {
    id: row.id,
    sourceCategoryId: row.source_category_id,
    targetCategoryId: row.target_category_id,
    kind: row.kind,
    mergedAt: row.merged_at,
    expiresAt: row.expires_at,
    undoneAt: row.undone_at,
  };
}

interface BudgetRow {
  id: string;
  month: string;
  category_id: string;
  amount: number;
  rollover_policy: CategoryBudget['rolloverPolicy'];
  alert_at_percent: number;
  created_at: string;
  updated_at: string;
}

const BUDGET_COLUMNS = 'id, month, category_id, amount, rollover_policy, alert_at_percent, created_at, updated_at';

/** Ảnh chụp trước khi gộp, đủ để hoàn tác chính xác trong 24 giờ. */
interface MergeSnapshot {
  transactionIds: string[];
  splitIds: string[];
  recurringRuleIds: string[];
  /** Danh mục nhận hạn mức (target, hoặc cha cấp 1 của target khi target là danh mục con). */
  budgetOwnerId: string;
  sourceBudgets: BudgetRow[];
  /** Hạn mức của `budgetOwnerId` ở các tháng mà `source` có hạn mức, trước khi gộp. */
  ownerBudgetsBefore: BudgetRow[];
  sourcePreviousHidden: boolean;
}

export interface CategoryDeps {
  now?: Date;
  newId?: () => string;
}

function assertIconAndColor(iconKey: string, colorKey: string): void {
  if (!(CATEGORY_ICON_KEYS as readonly string[]).includes(iconKey)) fail('ERR_CATEGORY_INVALID');
  if (!(CATEGORY_COLOR_KEYS as readonly string[]).includes(colorKey)) fail('ERR_CATEGORY_INVALID');
}

function checkName(name: string): { trimmed: string; normalized: string } {
  const result = validateCategoryName(name);
  if (!result.ok) fail(result.error === 'EMPTY' ? 'ERR_NAME_EMPTY' : 'ERR_NAME_TOO_LONG');
  return { trimmed: result.trimmed, normalized: result.normalized };
}

async function fetchCategory(db: SqlDb, id: CategoryId): Promise<Category | null> {
  const row = await db.getFirstAsync<CategoryRow>(`SELECT ${CATEGORY_COLUMNS} FROM categories WHERE id = ?`, [id]);
  return row ? toCategory(row) : null;
}

async function requireCategory(db: SqlDb, id: CategoryId): Promise<Category> {
  return (await fetchCategory(db, id)) ?? fail('ERR_CATEGORY_NOT_FOUND');
}

async function hasChildren(db: SqlDb, id: CategoryId): Promise<boolean> {
  const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM categories WHERE parent_id = ?', [id]);
  return (row?.n ?? 0) > 0;
}

async function assertNameFree(
  db: SqlDb,
  kind: CategoryKind,
  parentId: CategoryId | null,
  normalized: string,
  exceptId: CategoryId | null,
): Promise<void> {
  const row = await db.getFirstAsync<{ id: string }>(
    `SELECT id FROM categories
     WHERE kind = ? AND parent_id IS ? AND normalized_name = ? AND id IS NOT ? LIMIT 1`,
    [kind, parentId, normalized, exceptId],
  );
  if (row) fail('ERR_NAME_DUPLICATE');
}

/** Cha hợp lệ: tồn tại, cùng `kind`, là cấp 1 (chặn cấp 3). */
async function assertValidParent(
  db: SqlDb,
  kind: CategoryKind,
  parentId: CategoryId,
  selfId: CategoryId | null,
): Promise<Category> {
  const parent = await requireCategory(db, parentId);
  if (parent.id === selfId) fail('ERR_CATEGORY_MAX_DEPTH');
  if (parent.kind !== kind) fail('ERR_CATEGORY_KIND_MISMATCH');
  if (parent.parentId !== null) fail('ERR_CATEGORY_MAX_DEPTH');
  return parent;
}

export async function listCategories(
  options: { kind?: CategoryKind; includeHidden?: boolean } = {},
): Promise<Category[]> {
  const where: string[] = [];
  const params: string[] = [];
  if (options.kind !== undefined) {
    where.push('kind = ?');
    params.push(options.kind);
  }
  if (options.includeHidden !== true) where.push('hidden = 0');
  const rows = await getDb().getAllAsync<CategoryRow>(
    `SELECT ${CATEGORY_COLUMNS} FROM categories
     ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY kind ASC, sort_order ASC, created_at ASC, rowid ASC`,
    params,
  );
  return rows.map(toCategory);
}

export async function getCategory(id: CategoryId): Promise<Category | null> {
  return fetchCategory(getDb(), id);
}

export interface CreateCategoryInput {
  kind: CategoryKind;
  name: string;
  iconKey: CategoryIconKey;
  colorKey: CategoryColorKey;
  parentId?: CategoryId | null;
}

/** AC1–AC3: tên 1..30 ký tự, tối đa 2 cấp, không trùng tên (không phân biệt hoa/thường) trong cùng `(kind, parentId)`. */
export async function createCategory(input: CreateCategoryInput, deps: CategoryDeps = {}): Promise<Category> {
  const db = getDb();
  const now = (deps.now ?? new Date()).toISOString();
  const newId = deps.newId ?? randomUUID;
  const { trimmed, normalized } = checkName(input.name);
  assertIconAndColor(input.iconKey, input.colorKey);
  const parentId = input.parentId ?? null;
  if (input.kind !== 'EXPENSE' && input.kind !== 'INCOME') fail('ERR_CATEGORY_INVALID');

  let created: Category | undefined;
  await runExclusiveTransaction(async () => {
    if (parentId !== null) await assertValidParent(db, input.kind, parentId, null);
    await assertNameFree(db, input.kind, parentId, normalized, null);
    const last = await db.getFirstAsync<{ n: number | null }>(
      'SELECT MAX(sort_order) AS n FROM categories WHERE kind = ? AND parent_id IS ?',
      [input.kind, parentId],
    );
    const category: Category = {
      id: newId(),
      kind: input.kind,
      name: trimmed,
      normalizedName: normalized,
      iconKey: input.iconKey,
      colorKey: input.colorKey,
      parentId,
      sortOrder: (last?.n ?? 0) + 1,
      isSystem: false,
      hidden: false,
      createdAt: now,
      updatedAt: now,
    };
    await db.runAsync(
      `INSERT INTO categories (${CATEGORY_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`,
      [
        category.id, category.kind, category.name, category.normalizedName, category.iconKey, category.colorKey,
        category.parentId, category.sortOrder, now, now,
      ],
    );
    created = category;
  });
  return created as Category;
}

export interface UpdateCategoryPatch {
  name?: string;
  iconKey?: CategoryIconKey;
  colorKey?: CategoryColorKey;
  parentId?: CategoryId | null;
  sortOrder?: number;
}

/**
 * Sửa tên/icon/màu/cha/thứ tự; không đổi `kind`. Đặt cha cho danh mục đang có con (cấp 3) bị chặn.
 * Danh mục hệ thống đổi được tên/icon/màu/thứ tự nhưng luôn ở cấp 1. Danh mục thành con thì hạn mức riêng của nó bị bỏ
 * (hạn mức chỉ cho danh mục cấp 1; chi tiêu của con đã cộng dồn vào cha — BR-43).
 */
export async function updateCategory(
  id: CategoryId,
  patch: UpdateCategoryPatch,
  deps: CategoryDeps = {},
): Promise<Category> {
  const db = getDb();
  const now = (deps.now ?? new Date()).toISOString();

  let updated: Category | undefined;
  await runExclusiveTransaction(async () => {
    const current = await requireCategory(db, id);
    const name = patch.name === undefined ? null : checkName(patch.name);
    const iconKey = patch.iconKey ?? current.iconKey;
    const colorKey = patch.colorKey ?? current.colorKey;
    assertIconAndColor(iconKey, colorKey);
    if (patch.sortOrder !== undefined && !Number.isInteger(patch.sortOrder)) fail('ERR_CATEGORY_INVALID');

    const parentChanged = patch.parentId !== undefined && patch.parentId !== current.parentId;
    const parentId = patch.parentId === undefined ? current.parentId : patch.parentId;
    if (parentChanged && parentId !== null) {
      if (current.isSystem) fail('ERR_CATEGORY_SYSTEM');
      if (await hasChildren(db, id)) fail('ERR_CATEGORY_MAX_DEPTH');
      await assertValidParent(db, current.kind, parentId, id);
    }

    const nextName = name?.trimmed ?? current.name;
    const nextNormalized = name?.normalized ?? current.normalizedName;
    if (name !== null || parentChanged) await assertNameFree(db, current.kind, parentId, nextNormalized, id);

    const sortOrder = patch.sortOrder ?? current.sortOrder;
    await db.runAsync(
      `UPDATE categories
       SET name = ?, normalized_name = ?, icon_key = ?, color_key = ?, parent_id = ?, sort_order = ?, updated_at = ?
       WHERE id = ?`,
      [nextName, nextNormalized, iconKey, colorKey, parentId, sortOrder, now, id],
    );
    if (parentChanged && parentId !== null) await db.runAsync('DELETE FROM category_budgets WHERE category_id = ?', [id]);
    updated = { ...current, name: nextName, normalizedName: nextNormalized, iconKey, colorKey, parentId, sortOrder, updatedAt: now };
  });
  return updated as Category;
}

/** `sort_order` = vị trí 1-based trong `orderedIds`, trong một transaction (id lạ → rollback). */
export async function reorderCategories(orderedIds: readonly CategoryId[], deps: CategoryDeps = {}): Promise<void> {
  const db = getDb();
  const now = (deps.now ?? new Date()).toISOString();
  await runExclusiveTransaction(async () => {
    for (let i = 0; i < orderedIds.length; i += 1) {
      const res = await db.runAsync('UPDATE categories SET sort_order = ?, updated_at = ? WHERE id = ?', [
        i + 1,
        now,
        orderedIds[i],
      ]);
      if (res.changes === 0) fail('ERR_CATEGORY_NOT_FOUND');
    }
  });
}

/** AC4: ẩn khỏi màn nhập; áp dụng được cả danh mục hệ thống. Giao dịch cũ và báo cáo giữ nguyên. */
export async function setCategoryHidden(
  id: CategoryId,
  hidden: boolean,
  deps: CategoryDeps = {},
): Promise<Category> {
  const db = getDb();
  const now = (deps.now ?? new Date()).toISOString();
  const current = await requireCategory(db, id);
  await db.runAsync('UPDATE categories SET hidden = ?, updated_at = ? WHERE id = ?', [Number(hidden), now, id]);
  return { ...current, hidden, updatedAt: now };
}

async function countUsage(db: SqlDb, id: CategoryId): Promise<number> {
  const tx = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM transactions WHERE category_id = ? AND deleted_at IS NULL',
    [id],
  );
  const splits = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM transaction_splits s
     JOIN transactions t ON t.id = s.transaction_id
     WHERE s.category_id = ? AND t.deleted_at IS NULL`,
    [id],
  );
  const rules = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM recurring_rules WHERE category_id = ?', [
    id,
  ]);
  return (tx?.n ?? 0) + (splits?.n ?? 0) + (rules?.n ?? 0);
}

/** Số khoản đang tham chiếu danh mục: giao dịch chưa xoá mềm + phần chia + quy tắc định kỳ. */
export async function countCategoryUsage(id: CategoryId): Promise<number> {
  return countUsage(getDb(), id);
}

/**
 * BR-40/BR-41: không xoá danh mục hệ thống, danh mục có con, hoặc danh mục đang có giao dịch (chỉ được ẩn).
 * Danh mục đang là một đầu của lần gộp còn hoàn tác được cũng không xoá được (để hoàn tác không mất đích).
 */
export async function deleteCategory(id: CategoryId, deps: CategoryDeps = {}): Promise<void> {
  const db = getDb();
  const nowIso = (deps.now ?? new Date()).toISOString();
  await runExclusiveTransaction(async () => {
    const category = await requireCategory(db, id);
    if (category.isSystem) fail('ERR_CATEGORY_SYSTEM');
    if (await hasChildren(db, id)) fail('ERR_CATEGORY_HAS_CHILDREN');
    if ((await countUsage(db, id)) > 0) fail('ERR_CATEGORY_HAS_TRANSACTIONS');
    const pending = await db.getFirstAsync<{ id: string }>(
      `SELECT id FROM category_merges
       WHERE undone_at IS NULL AND expires_at >= ? AND (source_category_id = ? OR target_category_id = ?) LIMIT 1`,
      [nowIso, id, id],
    );
    if (pending) fail('ERR_CATEGORY_MERGE_PENDING');
    await db.runAsync('DELETE FROM category_budgets WHERE category_id = ?', [id]);
    await db.runAsync('DELETE FROM categories WHERE id = ?', [id]);
  });
}

/** Cộng dồn hạn mức khi gộp, không vượt trần 99.999.999 (EC-22). */
function mergedBudgetAmount(target: number, source: number): number {
  return Math.min(MAX_CATEGORY_BUDGET, target + source);
}

/**
 * AC6/BR-42: chuyển mọi giao dịch, phần chia, quy tắc định kỳ và hạn mức của `source` sang `target`, ẩn `source`,
 * lưu ảnh chụp để hoàn tác trong 24 giờ. EC-22: cả hai có hạn mức cùng tháng thì cộng dồn (tối đa 99.999.999).
 */
export async function mergeCategories(
  sourceId: CategoryId,
  targetId: CategoryId,
  deps: CategoryDeps = {},
): Promise<CategoryMergeRecord> {
  const db = getDb();
  const now = deps.now ?? new Date();
  const nowIso = now.toISOString();
  const newId = deps.newId ?? randomUUID;
  if (sourceId === targetId) fail('ERR_MERGE_INVALID');

  let record: CategoryMergeRecord | undefined;
  await runExclusiveTransaction(async () => {
    const source = await requireCategory(db, sourceId);
    const target = await requireCategory(db, targetId);
    if (source.kind !== target.kind) fail('ERR_CATEGORY_KIND_MISMATCH');
    if (target.hidden) fail('ERR_MERGE_TARGET_HIDDEN');
    if (await hasChildren(db, sourceId)) fail('ERR_CATEGORY_HAS_CHILDREN');

    // Hạn mức chỉ có ở danh mục cấp 1; chi tiêu của danh mục con cộng dồn vào cha (BR-43).
    const ownerId = target.parentId ?? target.id;
    const ids = async (table: string): Promise<string[]> =>
      (await db.getAllAsync<{ id: string }>(`SELECT id FROM ${table} WHERE category_id = ? ORDER BY rowid ASC`, [sourceId])).map(
        (r) => r.id,
      );
    const sourceBudgets = await db.getAllAsync<BudgetRow>(
      `SELECT ${BUDGET_COLUMNS} FROM category_budgets WHERE category_id = ? ORDER BY month ASC`,
      [sourceId],
    );
    const ownerBudgetsBefore: BudgetRow[] = [];
    for (const sb of sourceBudgets) {
      const row = await db.getFirstAsync<BudgetRow>(
        `SELECT ${BUDGET_COLUMNS} FROM category_budgets WHERE month = ? AND category_id = ?`,
        [sb.month, ownerId],
      );
      if (row) ownerBudgetsBefore.push(row);
    }
    const snapshot: MergeSnapshot = {
      transactionIds: await ids('transactions'),
      splitIds: await ids('transaction_splits'),
      recurringRuleIds: await ids('recurring_rules'),
      budgetOwnerId: ownerId,
      sourceBudgets,
      ownerBudgetsBefore,
      sourcePreviousHidden: source.hidden,
    };

    await db.runAsync('UPDATE transactions SET category_id = ? WHERE category_id = ?', [targetId, sourceId]);
    await db.runAsync('UPDATE transaction_splits SET category_id = ? WHERE category_id = ?', [targetId, sourceId]);
    await db.runAsync('UPDATE recurring_rules SET category_id = ? WHERE category_id = ?', [targetId, sourceId]);

    for (const sb of sourceBudgets) {
      const existing = ownerBudgetsBefore.find((b) => b.month === sb.month);
      if (existing) {
        await db.runAsync('UPDATE category_budgets SET amount = ?, updated_at = ? WHERE id = ?', [
          mergedBudgetAmount(existing.amount, sb.amount),
          nowIso,
          existing.id,
        ]);
        await db.runAsync('DELETE FROM category_budgets WHERE id = ?', [sb.id]);
      } else {
        await db.runAsync('UPDATE category_budgets SET category_id = ?, updated_at = ? WHERE id = ?', [
          ownerId,
          nowIso,
          sb.id,
        ]);
      }
    }

    await db.runAsync('UPDATE categories SET hidden = 1, updated_at = ? WHERE id = ?', [nowIso, sourceId]);

    record = {
      id: newId(),
      sourceCategoryId: sourceId,
      targetCategoryId: targetId,
      kind: source.kind,
      mergedAt: nowIso,
      expiresAt: new Date(now.getTime() + DAY_MS).toISOString(),
      undoneAt: null,
    };
    await db.runAsync(
      `INSERT INTO category_merges
         (id, source_category_id, target_category_id, kind, snapshot_json, merged_at, expires_at, undone_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`,
      [record.id, sourceId, targetId, record.kind, JSON.stringify(snapshot), record.mergedAt, record.expiresAt],
    );
  });
  return record as CategoryMergeRecord;
}

/** Các lần gộp còn hoàn tác được (chưa hoàn tác, chưa quá 24 giờ), mới nhất lên đầu. */
export async function listUndoableCategoryMerges(now: Date = new Date()): Promise<CategoryMergeRecord[]> {
  const rows = await getDb().getAllAsync<MergeRow>(
    `SELECT id, source_category_id, target_category_id, kind, snapshot_json, merged_at, expires_at, undone_at
     FROM category_merges
     WHERE undone_at IS NULL AND expires_at >= ?
     ORDER BY merged_at DESC, rowid DESC`,
    [now.toISOString()],
  );
  return rows.map(toMergeRecord);
}

/**
 * BR-42: hoàn tác trong 24 giờ. Giao dịch/phần chia/quy tắc chỉ trả về nếu còn ở `target` (khoản người dùng đã sửa sang
 * danh mục khác sau khi gộp thì giữ nguyên). Hạn mức của `source` và `target` được khôi phục đúng như trước khi gộp.
 */
export async function undoCategoryMerge(mergeId: string, now: Date = new Date()): Promise<void> {
  const db = getDb();
  const nowIso = now.toISOString();
  await runExclusiveTransaction(async () => {
    const row = await db.getFirstAsync<MergeRow>(
      `SELECT id, source_category_id, target_category_id, kind, snapshot_json, merged_at, expires_at, undone_at
       FROM category_merges WHERE id = ?`,
      [mergeId],
    );
    if (!row || row.undone_at !== null || nowIso > row.expires_at) fail('ERR_MERGE_UNDO_EXPIRED');
    const snapshot = JSON.parse(row.snapshot_json) as MergeSnapshot;
    const { source_category_id: sourceId, target_category_id: targetId } = row;

    const restore = async (table: string, ids: readonly string[]): Promise<void> => {
      for (const id of ids) {
        await db.runAsync(`UPDATE ${table} SET category_id = ? WHERE id = ? AND category_id = ?`, [sourceId, id, targetId]);
      }
    };
    await restore('transactions', snapshot.transactionIds);
    await restore('transaction_splits', snapshot.splitIds);
    await restore('recurring_rules', snapshot.recurringRuleIds);

    const insertBudget = async (b: BudgetRow): Promise<void> => {
      await db.runAsync(`INSERT INTO category_budgets (${BUDGET_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
        b.id, b.month, b.category_id, b.amount, b.rollover_policy, b.alert_at_percent, b.created_at, b.updated_at,
      ]);
    };
    for (const sb of snapshot.sourceBudgets) {
      await db.runAsync('DELETE FROM category_budgets WHERE id = ?', [sb.id]);
      for (const categoryId of [snapshot.budgetOwnerId, sourceId]) {
        await db.runAsync('DELETE FROM category_budgets WHERE month = ? AND category_id = ?', [sb.month, categoryId]);
      }
    }
    for (const sb of snapshot.sourceBudgets) await insertBudget(sb);
    for (const before of snapshot.ownerBudgetsBefore) await insertBudget(before);

    await db.runAsync('UPDATE categories SET hidden = ?, updated_at = ? WHERE id = ?', [
      Number(snapshot.sourcePreviousHidden),
      nowIso,
      sourceId,
    ]);
    await db.runAsync('UPDATE category_merges SET undone_at = ? WHERE id = ?', [nowIso, mergeId]);
  });
}
