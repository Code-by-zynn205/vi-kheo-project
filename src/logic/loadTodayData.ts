import type { Transaction } from '@/types';
import { sumByType } from './sums';

export type TodayDataResult =
  | { status: 'ok'; items: Transaction[]; totalExpense: number }
  | { status: 'error' };

export async function loadTodayData(
  list: (from: string, to: string) => Promise<Transaction[]>,
  today: string,
): Promise<TodayDataResult> {
  try {
    // Khi trùng thời điểm, sort ổn định giữ thứ tự bản ghi SQLite trả về.
    const items = [...await list(today, today)].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { status: 'ok', items, totalExpense: sumByType(items, 'EXPENSE', today, today) };
  } catch {
    return { status: 'error' };
  }
}
