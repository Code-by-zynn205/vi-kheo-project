import type { MonthlyBudget } from '@/types';
import { getDb, initStorage } from '@/storage/db';
import { getBudget, getPreviousBudget, saveOnboardingBudget, setBudget } from '@/storage/budgets';
import { getSettings } from '@/storage/settings';
import { makeTestDb } from './helpers/sqljsDb';

function budget(month: string, amount: number, patch: Partial<MonthlyBudget> = {}): MonthlyBudget {
  return {
    month,
    amount,
    source: 'MANUAL',
    createdAt: `${month}-01T08:00:00.000Z`,
    updatedAt: `${month}-01T08:00:00.000Z`,
    ...patch,
  };
}

let db: Awaited<ReturnType<typeof makeTestDb>>;

beforeEach(async () => {
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => db.close());

async function countRows(month: string): Promise<number> {
  const row = await getDb().getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM monthly_budgets WHERE month = ?',
    [month],
  );
  return row?.n ?? 0;
}

describe('getBudget / setBudget', () => {
  test('tháng chưa đặt ngân sách trả về null', async () => {
    expect(await getBudget('2026-11')).toBeNull();
  });

  test('lưu rồi đọc lại đủ trường', async () => {
    const saved = budget('2026-11', 3_000_000, { source: 'COPIED_FROM_PREVIOUS' });
    await setBudget(saved);
    expect(await getBudget('2026-11')).toStrictEqual(saved);
  });

  test('AC3/BR-20: đặt lại cùng tháng ghi đè, chỉ còn 1 dòng, giữ createdAt gốc', async () => {
    await setBudget(budget('2026-11', 3_000_000));
    await setBudget(
      budget('2026-11', 2_500_000, {
        source: 'COPIED_FROM_PREVIOUS',
        createdAt: '2026-11-15T10:00:00.000Z',
        updatedAt: '2026-11-15T10:00:00.000Z',
      }),
    );

    expect(await countRows('2026-11')).toBe(1);
    expect(await getBudget('2026-11')).toStrictEqual({
      month: '2026-11',
      amount: 2_500_000,
      source: 'COPIED_FROM_PREVIOUS',
      createdAt: '2026-11-01T08:00:00.000Z',
      updatedAt: '2026-11-15T10:00:00.000Z',
    });
  });

  test('ngân sách các tháng khác nhau độc lập', async () => {
    await setBudget(budget('2026-10', 2_000_000));
    await setBudget(budget('2026-11', 3_000_000));
    expect((await getBudget('2026-10'))?.amount).toBe(2_000_000);
    expect((await getBudget('2026-11'))?.amount).toBe(3_000_000);
  });

  test('từ chối số tiền không nguyên bằng RangeError và không ghi gì', async () => {
    await expect(setBudget(budget('2026-11', 1_000.5))).rejects.toThrow(RangeError);
    expect(await getBudget('2026-11')).toBeNull();
  });

  test('CHECK của migration v1 từ chối amount = 0 và amount > 99.999.999', async () => {
    await expect(setBudget(budget('2026-11', 0))).rejects.toThrow();
    await expect(setBudget(budget('2026-11', 100_000_000))).rejects.toThrow();
    expect(await getBudget('2026-11')).toBeNull();
  });

  test('biên hợp lệ 1 và 99.999.999 lưu được', async () => {
    await setBudget(budget('2026-10', 1));
    await setBudget(budget('2026-11', 99_999_999));
    expect((await getBudget('2026-10'))?.amount).toBe(1);
    expect((await getBudget('2026-11'))?.amount).toBe(99_999_999);
  });
});

describe('getPreviousBudget (BR-22, Review Focus #3)', () => {
  test('chỉ có tháng trước nữa (2026-10) → getPreviousBudget(2026-12) là null', async () => {
    await setBudget(budget('2026-10', 2_000_000));
    expect(await getPreviousBudget('2026-12')).toBeNull();
  });

  test('có tháng liền trước (2026-11) → trả về bản của 2026-11', async () => {
    await setBudget(budget('2026-10', 2_000_000));
    await setBudget(budget('2026-11', 3_000_000));
    expect(await getPreviousBudget('2026-12')).toStrictEqual(budget('2026-11', 3_000_000));
  });

  test('qua năm: 2027-01 → 2026-12', async () => {
    await setBudget(budget('2026-12', 2_800_000));
    await setBudget(budget('2026-11', 1_000_000));
    expect((await getPreviousBudget('2027-01'))?.month).toBe('2026-12');
  });

  test('qua năm: chỉ có 2026-11 thì 2027-01 không có tháng liền trước', async () => {
    await setBudget(budget('2026-11', 1_000_000));
    expect(await getPreviousBudget('2027-01')).toBeNull();
  });

  test('không tính chính tháng đang xét hay tháng sau', async () => {
    await setBudget(budget('2026-12', 2_800_000));
    expect(await getPreviousBudget('2026-12')).toBeNull();
    expect(await getPreviousBudget('2026-11')).toBeNull();
  });
});

describe('saveOnboardingBudget (EC-13 / B3: ghi nguyên tử 2 bảng)', () => {
  const doneAt = '2026-11-30T09:00:00.000Z';

  test('happy path: lưu đồng thời ngân sách và onboardingDoneAt', async () => {
    const saved = budget('2026-11', 3_000_000);
    await saveOnboardingBudget(saved, doneAt);

    expect(await getBudget('2026-11')).toStrictEqual(saved);
    expect((await getSettings()).onboardingDoneAt).toBe(doneAt);
  });

  test('ghi đè ngân sách đã có cùng tháng, vẫn chỉ 1 dòng', async () => {
    await setBudget(budget('2026-11', 3_000_000));
    await saveOnboardingBudget(budget('2026-11', 2_000_000, { updatedAt: '2026-11-30T09:00:00.000Z' }), doneAt);

    expect(await countRows('2026-11')).toBe(1);
    expect((await getBudget('2026-11'))?.amount).toBe(2_000_000);
  });

  test('ghi settings lỗi → rollback, không sót ngân sách và onboardingDoneAt vẫn null', async () => {
    await getSettings(); // đảm bảo dòng settings id = 1 đã tồn tại trước khi gài trigger
    await db.execAsync(
      `CREATE TRIGGER fail_settings BEFORE UPDATE ON settings
       BEGIN SELECT RAISE(ABORT, 'fail settings'); END;`,
    );

    await expect(saveOnboardingBudget(budget('2026-11', 3_000_000), doneAt)).rejects.toThrow(/fail settings/);

    expect(await getBudget('2026-11')).toBeNull();
    expect(await countRows('2026-11')).toBe(0);
    expect((await getSettings()).onboardingDoneAt).toBeNull();
  });

  test('ngân sách vi phạm CHECK → rollback, onboardingDoneAt vẫn null', async () => {
    await expect(saveOnboardingBudget(budget('2026-11', 0), doneAt)).rejects.toThrow();
    expect(await getBudget('2026-11')).toBeNull();
    expect((await getSettings()).onboardingDoneAt).toBeNull();
  });

  test('số tiền không nguyên → RangeError, không ghi gì', async () => {
    await expect(saveOnboardingBudget(budget('2026-11', 1_000.5), doneAt)).rejects.toThrow(RangeError);
    expect(await getBudget('2026-11')).toBeNull();
    expect((await getSettings()).onboardingDoneAt).toBeNull();
  });
});

describe('reserveFixedCosts (US09b)', () => {
  const reserveOf = async (month: string) => {
    const row = await getDb().getFirstAsync<{ reserve_fixed_costs: number }>(
      'SELECT reserve_fixed_costs FROM monthly_budgets WHERE month = ?',
      [month],
    );
    return row?.reserve_fixed_costs;
  };

  test('caller cũ (không có reserveFixedCosts): cột = 0 và getBudget giữ nguyên hình dạng cũ', async () => {
    await setBudget(budget('2026-11', 3_000_000));
    expect(await reserveOf('2026-11')).toBe(0);
    expect(await getBudget('2026-11')).not.toHaveProperty('reserveFixedCosts');
  });

  test('lưu reserveFixedCosts = true rồi đọc lại đúng, tắt lại về false', async () => {
    await setBudget(budget('2026-11', 3_000_000, { reserveFixedCosts: true }));
    expect(await reserveOf('2026-11')).toBe(1);
    expect((await getBudget('2026-11'))?.reserveFixedCosts).toBe(true);

    await setBudget(budget('2026-11', 3_000_000, { reserveFixedCosts: false, updatedAt: '2026-11-02T08:00:00.000Z' }));
    expect(await reserveOf('2026-11')).toBe(0);
    expect((await getBudget('2026-11'))?.reserveFixedCosts ?? false).toBe(false);
  });

  test('ghi đè ngân sách bằng caller cũ (không truyền cờ) giữ nguyên cờ dành sẵn đã lưu', async () => {
    await setBudget(budget('2026-11', 3_000_000, { reserveFixedCosts: true }));
    await setBudget(budget('2026-11', 2_800_000, { updatedAt: '2026-11-05T08:00:00.000Z' }));
    expect(await getBudget('2026-11')).toMatchObject({ amount: 2_800_000, reserveFixedCosts: true });
  });

  test('cờ của tháng này không lan sang tháng khác', async () => {
    await setBudget(budget('2026-10', 2_000_000, { reserveFixedCosts: true }));
    await setBudget(budget('2026-11', 3_000_000));
    expect((await getBudget('2026-10'))?.reserveFixedCosts).toBe(true);
    expect((await getBudget('2026-11'))?.reserveFixedCosts ?? false).toBe(false);
  });

  test('saveOnboardingBudget ghi cả cờ dành sẵn', async () => {
    await saveOnboardingBudget(budget('2026-11', 3_000_000, { reserveFixedCosts: true }), '2026-11-01T09:00:00.000Z');
    expect((await getBudget('2026-11'))?.reserveFixedCosts).toBe(true);
    expect((await getSettings()).onboardingDoneAt).toBe('2026-11-01T09:00:00.000Z');
  });
});
