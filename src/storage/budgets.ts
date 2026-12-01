import type { BudgetSource, MonthlyBudget } from '@/types';
import { previousMonth } from '@/utils/date';
import { getDb, type SqlDb } from './db';
import { updateSettings } from './settings';

interface BudgetRow {
  month: string;
  amount: number;
  source: BudgetSource;
  created_at: string;
  updated_at: string;
  reserve_fixed_costs: number;
}

export async function getBudget(month: string): Promise<MonthlyBudget | null> {
  const row = await getDb().getFirstAsync<BudgetRow>(
    `SELECT month, amount, source, created_at, updated_at, reserve_fixed_costs
     FROM monthly_budgets
     WHERE month = ?`,
    [month],
  );

  if (row === null) return null;
  return {
    month: row.month,
    amount: row.amount,
    source: row.source,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(row.reserve_fixed_costs ? { reserveFixedCosts: true } : {}),
  };
}

function assertIntegerAmount(budget: MonthlyBudget): void {
  // SQLite INTEGER vẫn nhận số lẻ nếu giá trị thỏa CHECK khoảng tiền.
  if (!Number.isInteger(budget.amount)) throw new RangeError('Số tiền phải là số nguyên VND.');
}

async function upsertBudget(db: SqlDb, budget: MonthlyBudget): Promise<void> {
  // US09b: vắng mặt (caller cũ) = không đụng tới cờ dành sẵn đã lưu; tháng mới mặc định tắt.
  const reserve = budget.reserveFixedCosts === undefined ? null : Number(budget.reserveFixedCosts);
  await db.runAsync(
    `INSERT INTO monthly_budgets (month, amount, source, created_at, updated_at, reserve_fixed_costs)
     VALUES (?, ?, ?, ?, ?, COALESCE(?, 0))
     ON CONFLICT(month) DO UPDATE SET
       amount = excluded.amount,
       source = excluded.source,
       updated_at = excluded.updated_at,
       reserve_fixed_costs = COALESCE(?, reserve_fixed_costs)`,
    [budget.month, budget.amount, budget.source, budget.createdAt, budget.updatedAt, reserve, reserve],
  );
}

/** Ghi đè ngân sách cùng tháng (BR-20): mỗi tháng tối đa 1 dòng, giữ created_at gốc. */
export async function setBudget(budget: MonthlyBudget): Promise<void> {
  assertIntegerAmount(budget);
  await upsertBudget(getDb(), budget);
}

/**
 * "Bắt đầu dùng" ở onboarding: lưu ngân sách và `onboardingDoneAt` trong một transaction
 * (EC-13, ADR-02) — lỗi ở bất kỳ bước nào thì rollback cả hai, không sót ngân sách.
 */
export async function saveOnboardingBudget(
  budget: MonthlyBudget,
  onboardingDoneAt: string,
): Promise<void> {
  assertIntegerAmount(budget);
  const db = getDb();
  await db.withTransactionAsync(async () => {
    await upsertBudget(db, budget);
    await updateSettings({ onboardingDoneAt });
  });
}

/** Chỉ tháng liền trước (BR-22); không lùi tiếp về các tháng trước nữa. */
export function getPreviousBudget(month: string): Promise<MonthlyBudget | null> {
  return getBudget(previousMonth(month));
}
