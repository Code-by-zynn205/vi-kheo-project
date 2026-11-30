import type { Transaction, TransactionType } from '@/types';

export function sumByType(
  transactions: readonly Transaction[],
  type: TransactionType,
  from: string,
  to: string,
): number {
  let total = 0;
  for (const item of transactions) {
    if (item.type === type && item.deletedAt === null && from <= item.date && item.date <= to) {
      total += item.amount;
    }
  }
  return total;
}
