export function formatMoney(amount: number, sign?: 'minus' | 'plus'): string {
  const digits = String(Math.abs(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const prefix = sign === 'plus' ? '+' : sign === 'minus' || amount < 0 ? '−' : '';
  return `${prefix}${digits}đ`;
}
