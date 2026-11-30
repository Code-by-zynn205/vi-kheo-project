import { randomUUID } from 'expo-crypto';
import type { CategoryId, Transaction, TransactionType } from '@/types';
import { toLocalDate } from '@/utils/date';
import { clampNote } from './amountInput';
import { DEFAULT_EXPENSE_CATEGORY } from './categories';

export interface CreateTransactionInput {
  type: TransactionType;
  amount: number;
  categoryId?: CategoryId | null;
  note?: string;
}

export function createTransaction(input: CreateTransactionInput, now: Date, newId = randomUUID): Transaction {
  const timestamp = now.toISOString();
  const note = clampNote(input.note?.trim() ?? '').trimEnd();

  return {
    id: newId(),
    type: input.type,
    amount: input.amount,
    categoryId: input.type === 'EXPENSE' ? input.categoryId ?? DEFAULT_EXPENSE_CATEGORY : null,
    ...(note ? { note } : {}),
    date: toLocalDate(now),
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: null,
  };
}
