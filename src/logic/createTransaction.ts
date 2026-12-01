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
  /** US22a: ngày ghi (YYYY-MM-DD). Mặc định lấy ngày địa phương của `now`; caller tự kiểm bằng `validateEntryDate`. */
  date?: string;
  /** US22a: loại khỏi báo cáo danh mục (chỉ có ý nghĩa với EXPENSE). */
  excludeFromReport?: boolean;
  /** US22a: khoản thu tính vào quỹ tháng sau (YYYY-MM). */
  budgetMonth?: string | null;
  /** US22b: khoản chi chia nhiều danh mục; ép `categoryId = null`. */
  hasSplits?: boolean;
}

export function createTransaction(input: CreateTransactionInput, now: Date, newId = randomUUID): Transaction {
  const timestamp = now.toISOString();
  const note = clampNote(input.note?.trim() ?? '').trimEnd();
  const hasSplits = input.hasSplits === true;

  return {
    id: newId(),
    type: input.type,
    amount: input.amount,
    categoryId: input.type === 'EXPENSE' && !hasSplits ? input.categoryId ?? DEFAULT_EXPENSE_CATEGORY : null,
    ...(note ? { note } : {}),
    date: input.date ?? toLocalDate(now),
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: null,
    // US22: chỉ gắn khi khác mặc định để kết quả mặc định giữ nguyên hình dạng cũ.
    ...(input.excludeFromReport === true ? { excludeFromReport: true } : {}),
    ...(input.budgetMonth ? { budgetMonth: input.budgetMonth } : {}),
    ...(hasSplits ? { hasSplits: true } : {}),
  };
}
