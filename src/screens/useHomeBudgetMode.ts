import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import type { TodayTransactionsState } from '@/hooks/useTodayTransactions';
import { computeMonthlyRemaining, type MonthlyRemaining } from '@/logic/dailyAllowance';
import { computeGoalsFundImpact } from '@/logic/savingsGoal';
import { listGoalContributions, listGoals } from '@/storage/goals';
import { getSettings } from '@/storage/settings';
import { listTransactionsForBudgetMonth } from '@/storage/transactions';
import type { BudgetMode, MonthlyBudget } from '@/types';
import { monthOf } from '@/utils/date';

async function readBudgetMode(): Promise<BudgetMode> {
  try {
    return (await getSettings())?.budgetMode ?? 'DAILY_ALLOWANCE';
  } catch {
    return 'DAILY_ALLOWANCE';
  }
}

// Cùng quy ước với useTodayTransactions: lỗi đọc mục tiêu thì coi như mục tiêu không tác động quỹ tháng.
async function readGoalImpact(month: string, today: string): Promise<number> {
  try {
    const [goals, contributions] = await Promise.all([listGoals(), listGoalContributions()]);
    return computeGoalsFundImpact(goals ?? [], contributions ?? [], month, today).totalFundImpact;
  } catch {
    return 0;
  }
}

async function readMonthlyRemaining(
  budget: MonthlyBudget,
  today: string,
  fixedReserved: number,
  budgetWalletIds: ReadonlySet<string> | undefined,
): Promise<MonthlyRemaining> {
  const month = monthOf(today);
  const [transactions, goalImpact] = await Promise.all([
    listTransactionsForBudgetMonth(month),
    readGoalImpact(month, today),
  ]);
  return computeMonthlyRemaining({
    budget,
    transactions,
    today,
    reservedAmount: fixedReserved + goalImpact,
    ...(budgetWalletIds ? { budgetWalletIds } : {}),
  });
}

/**
 * US26 (AC2): đọc `budgetMode` mỗi lần Home lấy focus; ở `MONTHLY_ONLY` tính thêm ngân sách tháng còn lại
 * với cùng số tiền dành sẵn mà hạn mức ngày đang dùng. Tính lỗi thì `monthlyRemaining` là `null`
 * và thẻ quay về hạn mức ngày (nhãn vẫn đúng với số).
 */
export function useHomeBudgetMode(today: string, data: TodayTransactionsState) {
  const [budgetMode, setBudgetMode] = useState<BudgetMode>('DAILY_ALLOWANCE');
  const [computed, setComputed] = useState<{ source: object; value: MonthlyRemaining | null } | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void readBudgetMode().then((mode) => {
        if (active) setBudgetMode(mode);
      });
      return () => {
        active = false;
      };
    }, []),
  );

  // `allowance` đổi tham chiếu sau mỗi lần Home đọc lại dữ liệu, nên số tháng cũng được tính lại.
  const source = data.status === 'ok' ? data.allowance : null;
  const budget = data.status === 'ok' ? data.budget : null;
  const fixedReserved = data.status === 'ok' ? (data.reservedSummary?.total ?? 0) : 0;
  // US13a: cùng tập ví tính ngân sách mà hạn mức ngày đang dùng (đổi cùng lúc với `allowance`).
  const budgetWalletIds = data.status === 'ok' ? data.budgetWalletIds : undefined;
  const needed = budgetMode === 'MONTHLY_ONLY' && source !== null && budget !== null;

  useEffect(() => {
    if (!needed || source === null || budget === null) return;
    let active = true;
    void readMonthlyRemaining(budget, today, fixedReserved, budgetWalletIds).then(
      (value) => {
        if (active) setComputed({ source, value });
      },
      () => {
        if (active) setComputed({ source, value: null });
      },
    );
    return () => {
      active = false;
    };
  }, [needed, source, budget, today, fixedReserved, budgetWalletIds]);

  const current = needed && computed?.source === source ? computed : null;
  return { budgetMode, monthlyRemaining: current?.value ?? null, pending: needed && current === null };
}
