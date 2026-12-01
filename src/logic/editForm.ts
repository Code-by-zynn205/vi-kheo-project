import type { Transaction } from '@/types';
import { clampNote } from './amountInput';

export type EditableTransactionFields = Pick<Transaction, 'amount' | 'categoryId' | 'note'>;

function normalizeNote(note: string | undefined): string {
  return clampNote((note ?? '').trim()).trimEnd();
}

/** US06 (Review Focus #5): true khi bản nháp khác bản gốc sau khi chuẩn hoá ghi chú; đổi rồi hoàn về gốc → false. */
export function isEdited(original: EditableTransactionFields, draft: EditableTransactionFields): boolean {
  return (
    original.amount !== draft.amount ||
    original.categoryId !== draft.categoryId ||
    normalizeNote(original.note) !== normalizeNote(draft.note)
  );
}
