export type AmountKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '000' | 'back';

export const MAX_AMOUNT = 99_999_999;

export function applyAmountKey(current: number, key: AmountKey): { value: number; error?: 'ERR_AMOUNT_MAX' } {
  if (key === 'back') return { value: Math.floor(current / 10) };

  const value = current * (key === '000' ? 1_000 : 10) + Number(key);
  return value > MAX_AMOUNT ? { value: current, error: 'ERR_AMOUNT_MAX' } : { value };
}

export function canSaveAmount(amount: number): boolean {
  return Number.isInteger(amount) && amount >= 1 && amount <= MAX_AMOUNT;
}

export function clampNote(text: string): string {
  return [...text].slice(0, 100).join('');
}
