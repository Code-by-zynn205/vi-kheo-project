import { formatMoney } from '@/utils/formatMoney';

test.each([
  [35_000, undefined, '35.000đ'],
  [35_000, 'minus', '−35.000đ'],
  [1_200_000, 'plus', '+1.200.000đ'],
  [0, undefined, '0đ'],
  [99_999_999, undefined, '99.999.999đ'],
  [-15_000, undefined, '−15.000đ'],
] as const)('định dạng %i với dấu %s', (amount, sign, expected) => {
  expect(formatMoney(amount, sign)).toBe(expected);
});
