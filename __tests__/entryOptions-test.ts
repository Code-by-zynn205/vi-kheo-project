import { createTransaction } from '@/logic/createTransaction';
import {
  MAX_PAST_DAYS,
  MAX_SPLIT_ROWS,
  MIN_SPLIT_ROWS,
  nextMonthOf,
  validateEntryDate,
  validateSplits,
} from '@/logic/entryOptions';
import type { TransactionSplitInput } from '@/types';
import { addDays } from '@/utils/date';

const TODAY = '2026-11-30';

describe('hằng số US22', () => {
  test('60 ngày, 2–6 dòng chia', () => {
    expect(MAX_PAST_DAYS).toBe(60);
    expect(MIN_SPLIT_ROWS).toBe(2);
    expect(MAX_SPLIT_ROWS).toBe(6);
  });
});

describe('validateEntryDate (PD1, PD2, AC2)', () => {
  test('hôm nay hợp lệ', () => {
    expect(validateEntryDate(TODAY, TODAY)).toEqual({ ok: true });
  });

  test('PD1: today + 1 → ERR_DATE_FUTURE', () => {
    expect(validateEntryDate(addDays(TODAY, 1), TODAY)).toEqual({
      ok: false,
      code: 'ERR_DATE_FUTURE',
      message: 'Không ghi khoản cho ngày tương lai',
    });
  });

  test('PD2: today - 60 hợp lệ (biên), today - 61 → ERR_DATE_TOO_OLD', () => {
    expect(validateEntryDate(addDays(TODAY, -60), TODAY)).toEqual({ ok: true });
    expect(validateEntryDate(addDays(TODAY, -61), TODAY)).toEqual({
      ok: false,
      code: 'ERR_DATE_TOO_OLD',
      message: 'Chỉ ghi được trong 60 ngày gần nhất',
    });
  });

  test('biên đúng khi 60 ngày lùi qua giao năm', () => {
    expect(addDays('2026-01-01', -60)).toBe('2025-11-02');
    expect(validateEntryDate('2025-11-02', '2026-01-01')).toEqual({ ok: true });
    expect(validateEntryDate('2025-11-01', '2026-01-01')).toMatchObject({ ok: false, code: 'ERR_DATE_TOO_OLD' });
  });

  test('ngày quá khứ giữa khoảng hợp lệ', () => {
    expect(validateEntryDate('2026-10-15', TODAY)).toEqual({ ok: true });
  });
});

describe('nextMonthOf', () => {
  test.each([
    ['2026-11-28', '2026-12'],
    ['2026-12-28', '2027-01'],
    ['2026-12', '2027-01'],
    ['2026-01-31', '2026-02'],
    ['2026-09', '2026-10'],
  ])('%s → %s', (input, expected) => {
    expect(nextMonthOf(input)).toBe(expected);
  });
});

describe('validateSplits (SP1, SP2, AC1)', () => {
  const part = (amount: number): TransactionSplitInput => ({ categoryId: 'an_uong', amount });

  test('2 dòng khớp tổng → ok', () => {
    expect(validateSplits(100_000, [part(60_000), part(40_000)])).toEqual({ ok: true });
  });

  test('6 dòng khớp tổng → ok', () => {
    expect(validateSplits(60_000, Array.from({ length: 6 }, () => part(10_000)))).toEqual({ ok: true });
  });

  test('SP2: < 2 dòng → ERR_SPLIT_MIN_ROWS', () => {
    expect(validateSplits(100_000, [part(100_000)])).toMatchObject({ ok: false, code: 'ERR_SPLIT_MIN_ROWS' });
    expect(validateSplits(100_000, [])).toMatchObject({ ok: false, code: 'ERR_SPLIT_MIN_ROWS' });
  });

  test('> 6 dòng → ERR_SPLIT_MAX_ROWS', () => {
    expect(validateSplits(70_000, Array.from({ length: 7 }, () => part(10_000)))).toMatchObject({
      ok: false,
      code: 'ERR_SPLIT_MAX_ROWS',
    });
  });

  test.each([0, -5_000, 1.5, Number.NaN])('phần có số tiền %s → ERR_SPLIT_INVALID_AMOUNT', (bad) => {
    expect(validateSplits(100_000, [part(100_000), part(bad)])).toMatchObject({
      ok: false,
      code: 'ERR_SPLIT_INVALID_AMOUNT',
    });
  });

  test('SP1: tổng lệch → ERR_SPLIT_SUM_MISMATCH kèm số tiền cha đã định dạng', () => {
    expect(validateSplits(100_000, [part(60_000), part(30_000)])).toEqual({
      ok: false,
      code: 'ERR_SPLIT_SUM_MISMATCH',
      message: 'Tổng các phần phải bằng 100.000đ',
    });
    expect(validateSplits(100_000, [part(60_000), part(50_000)])).toMatchObject({
      ok: false,
      code: 'ERR_SPLIT_SUM_MISMATCH',
    });
  });
});

describe('createTransaction với tuỳ chọn US22', () => {
  const now = new Date('2026-11-30T05:00:00.000Z');
  const newId = () => 'id-1';

  test('không truyền tuỳ chọn → không có khoá mới, ngày = hôm nay (giữ 100% hình dạng cũ)', () => {
    const t = createTransaction({ type: 'EXPENSE', amount: 35_000, categoryId: 'an_uong' }, now, newId);
    expect(t).toStrictEqual({
      id: 'id-1',
      type: 'EXPENSE',
      amount: 35_000,
      categoryId: 'an_uong',
      date: '2026-11-30',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      deletedAt: null,
    });
  });

  test('giá trị mặc định tường minh (false/null) cũng không sinh khoá', () => {
    const t = createTransaction(
      { type: 'EXPENSE', amount: 1_000, excludeFromReport: false, budgetMonth: null, hasSplits: false },
      now,
      newId,
    );
    expect(t).not.toHaveProperty('excludeFromReport');
    expect(t).not.toHaveProperty('budgetMonth');
    expect(t).not.toHaveProperty('hasSplits');
  });

  test('ghi quá khứ + loại khỏi báo cáo', () => {
    const t = createTransaction(
      { type: 'EXPENSE', amount: 200_000, categoryId: 'mua_sam', date: '2026-11-20', excludeFromReport: true },
      now,
      newId,
    );
    expect(t).toMatchObject({ date: '2026-11-20', excludeFromReport: true, categoryId: 'mua_sam' });
    expect(t.createdAt).toBe(now.toISOString());
  });

  test('thu tính vào tháng sau', () => {
    const t = createTransaction({ type: 'INCOME', amount: 3_000_000, date: '2026-11-28', budgetMonth: '2026-12' }, now, newId);
    expect(t).toMatchObject({ date: '2026-11-28', budgetMonth: '2026-12', categoryId: null });
  });

  test('hasSplits ép categoryId = null kể cả khi truyền danh mục', () => {
    const t = createTransaction({ type: 'EXPENSE', amount: 90_000, categoryId: 'an_uong', hasSplits: true }, now, newId);
    expect(t.categoryId).toBeNull();
    expect(t.hasSplits).toBe(true);
  });
});
