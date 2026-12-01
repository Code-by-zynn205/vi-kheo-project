import {
  DEFAULT_ALERT_AT_PERCENT,
  validateAlertAtPercent,
  validateCategoryBudgetAmount,
} from '@/logic/categoryBudget';
import type { CategoryBudget, CategoryId, CategoryRolloverPolicy } from '@/types';
import { getDb } from './db';

/**
 * US14: lớp lưu trữ hạn mức từng danh mục chi cấp 1 theo tháng (E04 R2.2).
 * Lỗi ném ra là `Error` với `message` là mã lỗi (`ERR_...`).
 */

// Nạp `expo-crypto` khi cần để nạp module này không kéo theo native module (bootstrap, test màn hình).
function randomUUID(): string {
  return (require('expo-crypto') as typeof import('expo-crypto')).randomUUID();
}

export type CategoryBudgetErrorCode =
  | 'ERR_CATEGORY_BUDGET_INVALID_MONTH'
  | 'ERR_CATEGORY_BUDGET_INVALID_AMOUNT'
  | 'ERR_CATEGORY_BUDGET_INVALID_ALERT'
  | 'ERR_CATEGORY_BUDGET_INVALID_POLICY'
  | 'ERR_CATEGORY_BUDGET_INVALID_CATEGORY';

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

interface CategoryBudgetRow {
  id: string;
  month: string;
  category_id: string;
  amount: number;
  rollover_policy: CategoryRolloverPolicy;
  alert_at_percent: number;
  created_at: string;
  updated_at: string;
}

export const CATEGORY_BUDGET_COLUMNS =
  'id, month, category_id, amount, rollover_policy, alert_at_percent, created_at, updated_at';

export function toCategoryBudget(row: CategoryBudgetRow): CategoryBudget {
  return {
    id: row.id,
    month: row.month,
    categoryId: row.category_id,
    amount: row.amount,
    rolloverPolicy: row.rollover_policy,
    alertAtPercent: row.alert_at_percent,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function fail(code: CategoryBudgetErrorCode): never {
  throw new Error(code);
}

/** Hạn mức của các danh mục chi cấp 1 trong tháng `month` ('YYYY-MM'). */
export async function listCategoryBudgets(month: string): Promise<CategoryBudget[]> {
  const rows = await getDb().getAllAsync<CategoryBudgetRow>(
    `SELECT ${CATEGORY_BUDGET_COLUMNS} FROM category_budgets WHERE month = ? ORDER BY created_at ASC, rowid ASC`,
    [month],
  );
  return rows.map(toCategoryBudget);
}

export async function getCategoryBudget(month: string, categoryId: CategoryId): Promise<CategoryBudget | null> {
  const row = await getDb().getFirstAsync<CategoryBudgetRow>(
    `SELECT ${CATEGORY_BUDGET_COLUMNS} FROM category_budgets WHERE month = ? AND category_id = ?`,
    [month, categoryId],
  );
  return row ? toCategoryBudget(row) : null;
}

export interface UpsertCategoryBudgetInput {
  month: string;
  categoryId: CategoryId;
  amount: number; // 1_000..99_999_999
  rolloverPolicy?: CategoryRolloverPolicy; // Vắng mặt = giữ giá trị đã lưu, tháng mới mặc định 'NONE'.
  alertAtPercent?: number; // 50..100; vắng mặt = giữ giá trị đã lưu, tháng mới mặc định 70.
}

/**
 * AC1–AC3: đặt/sửa hạn mức của một danh mục chi cấp 1 trong một tháng (`UNIQUE(month, category_id)`).
 * BR-26: tổng hạn mức vượt ngân sách tháng chỉ cảnh báo ở giao diện, không bị chặn ở đây.
 */
export async function upsertCategoryBudget(
  input: UpsertCategoryBudgetInput,
  deps: { now?: Date; newId?: () => string } = {},
): Promise<CategoryBudget> {
  const db = getDb();
  const now = (deps.now ?? new Date()).toISOString();
  const newId = deps.newId ?? randomUUID;
  if (!MONTH_PATTERN.test(input.month)) fail('ERR_CATEGORY_BUDGET_INVALID_MONTH');
  if (!validateCategoryBudgetAmount(input.amount)) fail('ERR_CATEGORY_BUDGET_INVALID_AMOUNT');
  if (input.alertAtPercent !== undefined && !validateAlertAtPercent(input.alertAtPercent)) {
    fail('ERR_CATEGORY_BUDGET_INVALID_ALERT');
  }
  if (input.rolloverPolicy !== undefined && input.rolloverPolicy !== 'NONE' && input.rolloverPolicy !== 'CARRY_LEFTOVER') {
    fail('ERR_CATEGORY_BUDGET_INVALID_POLICY');
  }

  // Chỉ danh mục chi cấp 1 có hạn mức (con cộng dồn vào cha — BR-43).
  const category = await db.getFirstAsync<{ kind: string; parent_id: string | null }>(
    'SELECT kind, parent_id FROM categories WHERE id = ?',
    [input.categoryId],
  );
  if (!category || category.kind !== 'EXPENSE' || category.parent_id !== null) {
    fail('ERR_CATEGORY_BUDGET_INVALID_CATEGORY');
  }

  const existing = await getCategoryBudget(input.month, input.categoryId);
  const rolloverPolicy = input.rolloverPolicy ?? existing?.rolloverPolicy ?? 'NONE';
  const alertAtPercent = input.alertAtPercent ?? existing?.alertAtPercent ?? DEFAULT_ALERT_AT_PERCENT;
  await db.runAsync(
    `INSERT INTO category_budgets (${CATEGORY_BUDGET_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(month, category_id) DO UPDATE SET
       amount = excluded.amount,
       rollover_policy = excluded.rollover_policy,
       alert_at_percent = excluded.alert_at_percent,
       updated_at = excluded.updated_at`,
    [newId(), input.month, input.categoryId, input.amount, rolloverPolicy, alertAtPercent, now, now],
  );
  return (await getCategoryBudget(input.month, input.categoryId)) as CategoryBudget;
}

/** AC6: bỏ hạn mức của một danh mục trong một tháng (không có thì không làm gì). */
export async function deleteCategoryBudget(month: string, categoryId: CategoryId): Promise<void> {
  await getDb().runAsync('DELETE FROM category_budgets WHERE month = ? AND category_id = ?', [month, categoryId]);
}
