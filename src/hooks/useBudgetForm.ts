import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { applyAmountKey, MAX_AMOUNT, type AmountKey } from '@/logic/amountInput';
import { getBudget, getPreviousBudget } from '@/storage/budgets';
import { listTransactions } from '@/storage/transactions';
import type { MonthlyBudget, Transaction } from '@/types';
import { daysInMonth, monthOf } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

const AMOUNT_ERROR_MS = 3000;
export const BUDGET_MAX_ERROR_TEXT = `Ngân sách tối đa ${formatMoney(MAX_AMOUNT)}`;

/**
 * Số tiền ngân sách nhập bằng `NumericKeypad` (dùng chung `BudgetScreen` và `OnboardingBudgetScreen`).
 * Vượt trần thì không nhận phím và hiện dòng lỗi 3 giây (AC5).
 */
export function useBudgetAmount(initial = 0) {
  const [amount, setAmount] = useState(initial);
  const [error, setError] = useState<string | undefined>();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const onKey = useCallback(
    (key: AmountKey) => {
      const result = applyAmountKey(amount, key);
      setAmount(result.value);
      if (result.error === 'ERR_AMOUNT_MAX') {
        setError(BUDGET_MAX_ERROR_TEXT);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setError(undefined), AMOUNT_ERROR_MS);
      }
    },
    [amount],
  );

  const onClear = useCallback(() => setAmount(0), []);

  return { amount, setAmount, error, onKey, onClear };
}

interface BudgetData {
  month: string;
  current: MonthlyBudget | null;
  previous: MonthlyBudget | null;
  transactions: Transaction[];
}

type LoadedBudget = (BudgetData & { failed: false }) | { month: string; failed: true };

export type BudgetDataState =
  | { status: 'loading' }
  | ({ status: 'ok' } & BudgetData)
  | { status: 'error' };

/**
 * Ngân sách tháng của `today`, ngân sách tháng liền trước và giao dịch tháng này.
 * Đọc lại khi màn hình lấy focus hoặc khi tháng đổi; chỉ nhận kết quả của lần đọc mới nhất
 * và không bao giờ ghép dữ liệu của tháng khác (giống `useTodayTransactions`).
 */
export function useBudgetData(today: string): BudgetDataState & {
  reload: () => void;
  setCurrent: (budget: MonthlyBudget) => void;
} {
  const month = monthOf(today);
  const [loaded, setLoaded] = useState<LoadedBudget | null>(null);
  const requestId = useRef(0);

  const load = useCallback(() => {
    const id = ++requestId.current;
    const monthStart = `${month}-01`;
    const monthEnd = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
    void Promise.all([getBudget(month), getPreviousBudget(month), listTransactions(monthStart, monthEnd)]).then(
      ([current, previous, transactions]): LoadedBudget => ({ failed: false, month, current, previous, transactions }),
    ).then(
      (data) => {
        if (id === requestId.current) setLoaded(data);
      },
      () => {
        if (id === requestId.current) setLoaded({ month, failed: true });
      },
    );
  }, [month]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        // Mất focus hoặc tháng đổi: bỏ kết quả của lần đọc đang chờ.
        requestId.current += 1;
      };
    }, [load]),
  );

  const setCurrent = useCallback((budget: MonthlyBudget) => {
    setLoaded((prev) => (prev && !prev.failed && prev.month === budget.month ? { ...prev, current: budget } : prev));
  }, []);

  const state: BudgetDataState =
    loaded === null || loaded.month !== month
      ? { status: 'loading' }
      : loaded.failed
        ? { status: 'error' }
        : { status: 'ok', month: loaded.month, current: loaded.current, previous: loaded.previous, transactions: loaded.transactions };

  return { ...state, reload: load, setCurrent };
}
