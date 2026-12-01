import {
  DEFAULT_ALERT_AT_PERCENT,
  MAX_CATEGORY_BUDGET,
  MIN_CATEGORY_BUDGET,
  checkCategoryBudgetsExceedMonthly,
  computeCategoryBudgetProgress,
  computeCategoryBudgetRows,
  computeEffectiveCategoryLimit,
  validateAlertAtPercent,
  validateCategoryBudgetAmount,
} from '@/logic/categoryBudget';
import type { Category, CategoryBudget, Transaction } from '@/types';

function budget(categoryId: string, amount: number, patch: Partial<CategoryBudget> = {}): CategoryBudget {
  return {
    id: `b-${categoryId}-${patch.month ?? '2026-12'}`,
    month: '2026-12',
    categoryId,
    amount,
    rolloverPolicy: 'NONE',
    alertAtPercent: 70,
    createdAt: 'x',
    updatedAt: 'x',
    ...patch,
  };
}

function cat(id: string, patch: Partial<Category> = {}): Category {
  return {
    id, kind: 'EXPENSE', name: id, normalizedName: id, iconKey: 'khac', colorKey: 'khac', parentId: null,
    sortOrder: 1, isSystem: false, hidden: false, createdAt: 'x', updatedAt: 'x', ...patch,
  };
}

function tx(id: string, categoryId: string | null, amount: number, date: string, patch: Partial<Transaction> = {}): Transaction {
  return {
    id, type: 'EXPENSE', amount, categoryId, date, createdAt: 'x', updatedAt: 'x', deletedAt: null, ...patch,
  };
}

describe('validate (AC1)', () => {
  test('hằng số và biên số tiền 1.000..99.999.999', () => {
    expect(MIN_CATEGORY_BUDGET).toBe(1_000);
    expect(MAX_CATEGORY_BUDGET).toBe(99_999_999);
    expect(DEFAULT_ALERT_AT_PERCENT).toBe(70);
    expect(validateCategoryBudgetAmount(1_000)).toBe(true);
    expect(validateCategoryBudgetAmount(99_999_999)).toBe(true);
    expect(validateCategoryBudgetAmount(999)).toBe(false);
    expect(validateCategoryBudgetAmount(100_000_000)).toBe(false);
    expect(validateCategoryBudgetAmount(1_000.5)).toBe(false);
    expect(validateCategoryBudgetAmount(Number.NaN)).toBe(false);
  });

  test('ngưỡng cảnh báo 50..100 nguyên', () => {
    expect([50, 70, 100].every(validateAlertAtPercent)).toBe(true);
    expect([49, 101, 70.5].some(validateAlertAtPercent)).toBe(false);
  });
});

describe('computeEffectiveCategoryLimit (BR-27)', () => {
  const current = budget('an_uong', 1_000_000, { month: '2026-12' });

  test('không có tháng trước hoặc NONE → không cộng dư', () => {
    expect(computeEffectiveCategoryLimit(current, null, 0)).toEqual({ effectiveLimit: 1_000_000, carryOver: 0 });
    const none = budget('an_uong', 800_000, { month: '2026-11', rolloverPolicy: 'NONE' });
    expect(computeEffectiveCategoryLimit(current, none, 100_000)).toEqual({ effectiveLimit: 1_000_000, carryOver: 0 });
  });

  test('CARRY_LEFTOVER và còn dư dương → cộng phần dư', () => {
    const prev = budget('an_uong', 800_000, { month: '2026-11', rolloverPolicy: 'CARRY_LEFTOVER' });
    expect(computeEffectiveCategoryLimit(current, prev, 500_000)).toEqual({ effectiveLimit: 1_300_000, carryOver: 300_000 });
  });

  test('CHỈ chuyển dư dương: chi lố hoặc vừa đủ tháng trước không trừ sang tháng sau', () => {
    const prev = budget('an_uong', 800_000, { month: '2026-11', rolloverPolicy: 'CARRY_LEFTOVER' });
    expect(computeEffectiveCategoryLimit(current, prev, 900_000)).toEqual({ effectiveLimit: 1_000_000, carryOver: 0 });
    expect(computeEffectiveCategoryLimit(current, prev, 800_000)).toEqual({ effectiveLimit: 1_000_000, carryOver: 0 });
  });

  test('tháng trước chưa chi gì thì chuyển nguyên hạn mức tháng trước', () => {
    const prev = budget('an_uong', 800_000, { month: '2026-11', rolloverPolicy: 'CARRY_LEFTOVER' });
    expect(computeEffectiveCategoryLimit(current, prev, 0).carryOver).toBe(800_000);
  });
});

describe('computeCategoryBudgetProgress (AC2, AC3)', () => {
  const b = budget('an_uong', 1_000_000, { alertAtPercent: 80 });
  const run = (spent: number, prevMonthBudget: CategoryBudget | null = null, prevMonthSpent = 0) =>
    computeCategoryBudgetProgress({ budget: b, spent, prevMonthBudget, prevMonthSpent });

  test('SAFE dưới ngưỡng', () => {
    expect(run(799_999)).toMatchObject({ status: 'SAFE', percent: 80, remaining: 200_001, overAmount: 0 });
    expect(run(0)).toMatchObject({ status: 'SAFE', percent: 0, remaining: 1_000_000 });
  });

  test('WARNING đúng ngưỡng và đến hết hạn mức', () => {
    expect(run(800_000).status).toBe('WARNING');
    expect(run(1_000_000)).toMatchObject({ status: 'WARNING', remaining: 0, overAmount: 0, percent: 100 });
  });

  test('OVER khi chi hơn hạn mức; remaining âm, overAmount dương', () => {
    expect(run(1_000_001)).toMatchObject({ status: 'OVER', remaining: -1, overAmount: 1 });
    expect(run(1_250_000)).toMatchObject({ status: 'OVER', percent: 125, overAmount: 250_000 });
  });

  test('hạn mức hiệu lực gồm dư tháng trước (carryOver) và ảnh hưởng trạng thái', () => {
    const prev = budget('an_uong', 500_000, { month: '2026-11', rolloverPolicy: 'CARRY_LEFTOVER' });
    expect(run(1_200_000, prev, 300_000)).toMatchObject({
      effectiveLimit: 1_200_000, carryOver: 200_000, status: 'WARNING', remaining: 0,
    });
    expect(run(1_200_001, prev, 300_000).status).toBe('OVER');
  });

  test('ngưỡng 100% chỉ WARNING khi chạm đúng hạn mức', () => {
    const full = budget('an_uong', 1_000_000, { alertAtPercent: 100 });
    const at = (spent: number) =>
      computeCategoryBudgetProgress({ budget: full, spent, prevMonthBudget: null, prevMonthSpent: 0 }).status;
    expect(at(999_999)).toBe('SAFE');
    expect(at(1_000_000)).toBe('WARNING');
    expect(at(1_000_001)).toBe('OVER');
  });
});

describe('checkCategoryBudgetsExceedMonthly (BR-26)', () => {
  const budgets = [budget('an_uong', 2_000_000), budget('di_chuyen', 1_500_000)];

  test('tổng lớn hơn ngân sách tháng → exceeds (chỉ cảnh báo)', () => {
    expect(checkCategoryBudgetsExceedMonthly(budgets, 3_000_000)).toEqual({ totalCategoryBudgets: 3_500_000, exceeds: true });
  });

  test('bằng hoặc nhỏ hơn ngân sách → không vượt; chưa đặt ngân sách tháng → không vượt', () => {
    expect(checkCategoryBudgetsExceedMonthly(budgets, 3_500_000).exceeds).toBe(false);
    expect(checkCategoryBudgetsExceedMonthly(budgets, 5_000_000).exceeds).toBe(false);
    expect(checkCategoryBudgetsExceedMonthly(budgets, null)).toEqual({ totalCategoryBudgets: 3_500_000, exceeds: false });
    expect(checkCategoryBudgetsExceedMonthly([], 1)).toEqual({ totalCategoryBudgets: 0, exceeds: false });
  });
});

describe('computeCategoryBudgetRows (BR-43, AC4)', () => {
  const categories = [
    cat('an_uong', { sortOrder: 1 }),
    cat('di_chuyen', { sortOrder: 2 }),
    cat('mua_sam', { sortOrder: 3, hidden: true }),
    cat('hoc_tap', { sortOrder: 4, hidden: true }),
    cat('cafe', { parentId: 'an_uong', sortOrder: 1 }),
    cat('thu_nhap', { kind: 'INCOME' }),
  ];
  const transactions = [
    tx('1', 'an_uong', 100_000, '2026-12-02'),
    tx('2', 'cafe', 50_000, '2026-12-03'), // con cộng dồn vào cha
    tx('3', 'mua_sam', 70_000, '2026-12-04'),
    tx('4', 'di_chuyen', 10_000, '2026-11-30'), // ngoài tháng
    tx('5', 'an_uong', 999, '2026-12-05', { excludeFromReport: true }),
  ];
  const prevTransactions = [tx('p1', 'an_uong', 300_000, '2026-11-10'), tx('p2', 'cafe', 100_000, '2026-11-11')];

  const result = computeCategoryBudgetRows({
    month: '2026-12',
    categories,
    currentBudgets: [budget('an_uong', 500_000), budget('mua_sam', 100_000)],
    prevBudgets: [budget('an_uong', 600_000, { month: '2026-11', rolloverPolicy: 'CARRY_LEFTOVER' })],
    currentMonthTransactions: transactions,
    prevMonthTransactions: prevTransactions,
  });

  test('spent cộng dồn danh mục con, bỏ khoản loại khỏi báo cáo và ngoài tháng', () => {
    const food = result.budgetedRows.find((r) => r.category.id === 'an_uong');
    expect(food).toMatchObject({ spent: 150_000, carryOver: 200_000, effectiveLimit: 700_000, status: 'SAFE', remaining: 550_000 });
  });

  test('danh mục ẩn vẫn hiện nếu tháng đó có hạn mức; danh mục ẩn không có hạn mức bị bỏ', () => {
    expect(result.budgetedRows.map((r) => r.category.id)).toEqual(['an_uong', 'mua_sam']);
    expect(result.budgetedRows[1]).toMatchObject({ spent: 70_000, status: 'WARNING' });
    expect(result.unbudgetedCategories.map((c) => c.id)).toEqual(['di_chuyen']);
  });

  test('tổng hạn mức và danh mục con/thu nhập không có dòng riêng', () => {
    expect(result.totalCategoryBudgets).toBe(600_000);
    expect(result.budgetedRows.some((r) => r.category.id === 'cafe')).toBe(false);
    expect(result.unbudgetedCategories.some((c) => c.id === 'thu_nhap')).toBe(false);
  });

  test('phần chia nhiều danh mục được tính theo từng phần (US22b)', () => {
    const split = tx('s', null, 90_000, '2026-12-06', { hasSplits: true });
    const rows = computeCategoryBudgetRows({
      month: '2026-12',
      categories,
      currentBudgets: [budget('an_uong', 500_000)],
      prevBudgets: [],
      currentMonthTransactions: [split],
      currentMonthSplits: { s: [{ categoryId: 'cafe', amount: 60_000 }, { categoryId: 'an_uong', amount: 30_000 }] },
      prevMonthTransactions: [],
    });
    expect(rows.budgetedRows[0]).toMatchObject({ spent: 90_000, carryOver: 0 });
  });
});
