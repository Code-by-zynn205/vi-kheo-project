import { applyAmountKey, canSaveAmount, clampNote, type AmountKey } from '@/logic/amountInput';
import { createTransaction } from '@/logic/createTransaction';
import { loadTodayData } from '@/logic/loadTodayData';
import { ensureAppMeta } from '@/storage/appMeta';
import { initStorage } from '@/storage/db';
import { CURRENT_SCHEMA_VERSION } from '@/storage/migrations';
import { getSettings } from '@/storage/settings';
import { listTransactions, saveTransaction } from '@/storage/transactions';
import { formatDayHeader, toLocalDate } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';
import { makeTestDb } from './helpers/sqljsDb';

const today = '2026-11-20';
const localTime = (hour: number) => new Date(2026, 10, 20, hour);
const defaults = {
  reminderEnabled: false,
  reminderTime: '21:00',
  weekStartsOn: 'MONDAY',
  onboardingDoneAt: null,
  reminderInviteShownAt: null,
  budgetMode: 'DAILY_ALLOWANCE',
  themeMode: 'SYSTEM',
  defaultWalletId: 'wallet_default',
  backupReminderSnoozedUntil: null,
};

function enterAmount(...keys: AmountKey[]): number {
  return keys.reduce((current, key) => {
    const result = applyAmountKey(current, key);
    expect(result.error).toBeUndefined();
    return result.value;
  }, 0);
}

function expense(id: string, amount: number, now: Date, note?: string) {
  return createTransaction({ type: 'EXPENSE', amount, note }, now, () => id);
}

describe('US01 qua SQLite thật (sql.js)', () => {
  let db: Awaited<ReturnType<typeof makeTestDb>>;

  beforeEach(async () => {
    db = await makeTestDb();
    await initStorage(db);
  });

  afterEach(() => db.close());

  test('AC2/AC6/AC10/AC14/AC18: khởi tạo, nhập ba khoản, đọc theo thứ tự mới nhất và tính tổng', async () => {
    const installId = jest.fn(() => 'first-install');
    const meta = { installId: 'first-install', firstOpenDate: today, schemaVersion: CURRENT_SCHEMA_VERSION };
    expect(await ensureAppMeta(toLocalDate(localTime(8)), installId)).toStrictEqual(meta);
    expect(await getSettings()).toStrictEqual(defaults);
    expect(await loadTodayData(listTransactions, today)).toStrictEqual({ status: 'ok', items: [], totalExpense: 0 });

    const lunch = expense('lunch', enterAmount('3', '0', '000'), localTime(12));
    const parking = expense('parking', enterAmount('5', '000'), localTime(13));
    const books = expense('books', enterAmount('1', '2', '000'), localTime(14));
    expect([lunch.amount, parking.amount, books.amount]).toEqual([30_000, 5_000, 12_000]);
    for (const transaction of [lunch, parking, books]) {
      await saveTransaction(transaction);
    }

    const result = await loadTodayData(listTransactions, today);
    expect(result).toStrictEqual({ status: 'ok', items: [books, parking, lunch], totalExpense: 47_000 });
    if (result.status !== 'ok') throw new Error('Không đọc được giao dịch hôm nay');
    expect(formatMoney(result.totalExpense, 'minus')).toBe('−47.000đ');
    expect(formatDayHeader(today)).toBe('Thứ Sáu, 20/11');

    const amount = enterAmount('3', '5', '000');
    expect(amount).toBe(enterAmount('3', '5', '0', '0', '0'));
    expect(formatMoney(amount)).toBe('35.000đ');
    const latest = expense('latest', amount, localTime(15));
    await saveTransaction(latest);
    const [saved] = await listTransactions(today, today);
    expect(saved).toStrictEqual(latest);
    expect(saved).toMatchObject({ amount: 35_000, type: 'EXPENSE', categoryId: 'an_uong', date: today });
    expect(formatMoney(saved.amount, 'minus')).toBe('−35.000đ');

    await initStorage(db);
    expect(await ensureAppMeta('2026-11-21', installId)).toStrictEqual(meta);
    expect(installId).toHaveBeenCalledTimes(1);
    expect(await db.getFirstAsync('SELECT COUNT(*) AS count FROM app_meta')).toEqual({ count: 1 });
    expect(await db.getFirstAsync('SELECT COUNT(*) AS count FROM settings')).toEqual({ count: 1 });
    expect(await getSettings()).toStrictEqual(defaults);
    expect(await listTransactions(today, today)).toStrictEqual([latest, books, parking, lunch]);
  });

  test('AC15/EC-02: giao dịch theo giờ lưu lúc 23:59:59 và 00:00:01 tại ranh giới tháng', async () => {
    const beforeMidnight = new Date(2026, 10, 30, 23, 59, 59);
    const afterMidnight = new Date(2026, 11, 1, 0, 0, 1);
    const previous = expense('previous', 12_000, beforeMidnight);
    const current = expense('current', 5_000, afterMidnight);
    expect(previous).toMatchObject({ date: '2026-11-30', createdAt: beforeMidnight.toISOString() });
    expect(current).toMatchObject({ date: '2026-12-01', createdAt: afterMidnight.toISOString() });
    await saveTransaction(previous);
    expect(await loadTodayData(listTransactions, '2026-11-30'))
      .toStrictEqual({ status: 'ok', items: [previous], totalExpense: 12_000 });
    expect(await loadTodayData(listTransactions, '2026-12-01'))
      .toStrictEqual({ status: 'ok', items: [], totalExpense: 0 });
    await saveTransaction(current);
    expect(await loadTodayData(listTransactions, '2026-12-01'))
      .toStrictEqual({ status: 'ok', items: [current], totalExpense: 5_000 });
    expect(formatDayHeader(toLocalDate(afterMidnight))).toBe('Thứ Ba, 01/12');
  });

  test('AC13/EC-13: lỗi sau khi SQLite chèn hàng và trước khi commit làm rollback câu lệnh', async () => {
    const original = expense('original', 5_000, localTime(8));
    await saveTransaction(original);
    // Trigger chỉ ném lỗi nếu chính hàng cần lưu đã tồn tại bên trong câu lệnh INSERT.
    await db.execAsync(`
      CREATE TRIGGER fail_after_insert AFTER INSERT ON transactions
      WHEN NEW.id = 'retry' AND EXISTS (SELECT 1 FROM transactions WHERE id = NEW.id)
      BEGIN
        SELECT RAISE(ABORT, 'QA: inserted row seen before commit');
      END;
    `);
    const pending = expense('retry', 12_000, localTime(9));
    await expect(saveTransaction(pending)).rejects.toThrow('QA: inserted row seen before commit');
    expect(await db.getFirstAsync('SELECT COUNT(*) AS count FROM transactions')).toEqual({ count: 1 });
    expect(await listTransactions(today, today)).toStrictEqual([original]);

    await db.execAsync('DROP TRIGGER fail_after_insert');
    await saveTransaction(pending);
    expect(await listTransactions(today, today)).toStrictEqual([pending, original]);
  });

  test('AC7/EC-11: ID trùng bị từ chối, không cập nhật hay thêm hàng', async () => {
    const original = expense('duplicate', 20_000, localTime(8), 'Bản gốc');
    await saveTransaction(original);
    await expect(saveTransaction(expense('duplicate', 99_000, localTime(9), 'Bản trùng')))
      .rejects.toThrow('UNIQUE constraint failed');
    expect(await listTransactions(today, today)).toStrictEqual([original]);
    expect(await db.getFirstAsync('SELECT COUNT(*) AS count FROM transactions')).toEqual({ count: 1 });
  });

  test('AC17: truy vấn SQLite lỗi trả trạng thái lỗi để Home có thể hiện Thử lại', async () => {
    await db.execAsync('DROP TABLE transactions');
    await expect(loadTodayData(listTransactions, today)).resolves.toStrictEqual({ status: 'error' });
  });

  test('TC14/TC15/Review Focus 4: danh mục mặc định, ghi chú tiếng Việt đã trim và rỗng lưu NULL', async () => {
    const prefix = 'đ'.repeat(99);
    const withNote = expense('with-note', 20_000, localTime(8), ` \t${prefix}ộề\n `);
    const blank = expense('blank', 20_000, localTime(9), ' \t\n\u00a0 ');
    for (const transaction of [withNote, blank]) {
      await saveTransaction(transaction);
    }
    const [blankRow, noteRow] = await listTransactions(today, today);
    expect(noteRow).toMatchObject({ categoryId: 'an_uong', amount: 20_000, note: `${prefix}ộ` });
    expect(blankRow).not.toHaveProperty('note');
    expect(await db.getFirstAsync('SELECT note FROM transactions WHERE id = ?', ['blank'])).toEqual({ note: null });
  });
});

test('TC12/AC3: số 0 vẫn là 0đ, không hợp lệ để lưu', () => {
  expect(enterAmount('0', '000', 'back')).toBe(0);
  expect(formatMoney(0)).toBe('0đ');
  expect(canSaveAmount(0)).toBe(false);
  expect(canSaveAmount(1)).toBe(true);
});

test('TC13/AC4: từ chối cả 100.000.000đ và phím vượt trần, vẫn lưu được mức tối đa', () => {
  expect(canSaveAmount(100_000_000)).toBe(false);
  expect(applyAmountKey(10_000_000, '0')).toStrictEqual({ value: 10_000_000, error: 'ERR_AMOUNT_MAX' });
  expect(applyAmountKey(99_999_999, '1')).toStrictEqual({ value: 99_999_999, error: 'ERR_AMOUNT_MAX' });
  expect(applyAmountKey(9_999_999, '000')).toStrictEqual({ value: 9_999_999, error: 'ERR_AMOUNT_MAX' });
  expect(canSaveAmount(99_999_999)).toBe(true);
});

test('TC15/AC5: giữ nguyên 99 và 100 ký tự, dán 101 hoặc 150 cắt đúng biên chữ tiếng Việt', () => {
  const at99 = 'ế'.repeat(99);
  const at100 = `${at99}ự`;
  expect(clampNote(at99)).toBe(at99);
  expect(clampNote(at100)).toBe(at100);
  expect(clampNote(`${at100}ổ`)).toBe(at100);
  expect(clampNote(`${at100}${'ữ'.repeat(50)}`)).toBe(at100);
});
