import { JSDOM } from 'jsdom';
import { act, createElement } from 'react';
import { useAppBootstrap } from '@/hooks/useAppBootstrap';
import { openAppDb } from '@/storage/openAppDb';
import { toLocalDate } from '@/utils/date';
import { buildBackupPayload, parseBackupJson, serializeBackupData, type BackupData } from '@/logic/backup';
import { computeReservedFixedCosts } from '@/logic/reservedFixedCosts';
import { getBudget, setBudget } from '@/storage/budgets';
import { exportSnapshot, importSnapshotAtomic } from '@/storage/backup';
import { getDb, initStorage } from '@/storage/db';
import { CURRENT_SCHEMA_VERSION } from '@/storage/migrations';
import {
  confirmOccurrence,
  createRecurringRule,
  getRecurringRule,
  listOccurrencesInMonth,
  listPendingOccurrences,
  listRecurringRules,
  materializeDueOccurrences,
  setRecurringRuleStatus,
  skipOccurrence,
  updateRecurringRule,
  type RecurringRuleInput,
} from '@/storage/recurring';
import {
  deleteTransaction,
  getTransaction,
  listTransactions,
  restoreTransaction,
  saveTransaction,
} from '@/storage/transactions';
import type { Transaction } from '@/types';
import { makeTestDb } from './helpers/sqljsDb';

jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('@/storage/openAppDb', () => ({ openAppDb: jest.fn() }));

type TestDb = Awaited<ReturnType<typeof makeTestDb>>;

const NOW = new Date('2026-11-01T02:00:00.000Z');
const LATER = new Date('2026-11-05T03:00:00.000Z');

let db: TestDb;
let seq = 0;
const ids = () => `id-${(seq += 1)}`;

beforeEach(async () => {
  seq = 0;
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => db.close());

function rentInput(patch: Partial<RecurringRuleInput> = {}): RecurringRuleInput {
  return {
    type: 'EXPENSE',
    amount: 1_200_000,
    categoryId: 'nha_tro',
    note: 'Tiền trọ',
    frequency: 'MONTHLY',
    startDate: '2026-11-05',
    dayOfMonth: 5,
    isFixedCost: true,
    ...patch,
  };
}

const makeRule = (patch: Partial<RecurringRuleInput> = {}) => createRecurringRule(rentInput(patch), NOW, ids);

async function occurrences() {
  return db.getAllAsync<Record<string, unknown>>('SELECT * FROM recurring_occurrences ORDER BY due_date, id');
}

describe('createRecurringRule', () => {
  test('tạo quy tắc ACTIVE với mặc định và nextDueDate = kỳ đầu theo dayOfMonth', async () => {
    const rule = await makeRule();
    expect(rule).toEqual({
      id: 'id-1',
      type: 'EXPENSE',
      amount: 1_200_000,
      amountIsEstimate: false,
      categoryId: 'nha_tro',
      note: 'Tiền trọ',
      frequency: 'MONTHLY',
      interval: 1,
      startDate: '2026-11-05',
      endDate: null,
      maxOccurrences: null,
      dayOfMonth: 5,
      postingMode: 'CONFIRM',
      remindDaysBefore: 0,
      isFixedCost: true,
      nextDueDate: '2026-11-05',
      generatedCount: 0,
      status: 'ACTIVE',
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    });
    expect(await getRecurringRule('id-1')).toEqual(rule);
    expect(await listRecurringRules()).toEqual([rule]);
  });

  test('dayOfMonth sau startDate trong tháng: kỳ đầu là ngày đó; trước startDate thì sang tháng sau', async () => {
    expect((await makeRule({ startDate: '2026-11-01', dayOfMonth: 20 })).nextDueDate).toBe('2026-11-20');
    expect((await makeRule({ startDate: '2026-11-10', dayOfMonth: 5 })).nextDueDate).toBe('2026-12-05');
  });

  test('AC1: dayOfMonth 31 từ 31/01/2026 → các kỳ 31/01, 28/02, 31/03, 30/04', async () => {
    const rule = await makeRule({ startDate: '2026-01-31', dayOfMonth: 31 });
    expect(rule.nextDueDate).toBe('2026-01-31');
    await materializeDueOccurrences('2026-04-30', NOW, ids);
    const dates = (await occurrences()).map((o) => o.due_date);
    expect(dates).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
  });

  test('khoản thu: categoryId luôn null (kể cả khi truyền vào), ghi chú được trim và cắt 100 ký tự', async () => {
    const rule = await makeRule({ type: 'INCOME', categoryId: 'an_uong', note: `  ${'a'.repeat(120)}  `, isFixedCost: false });
    expect(rule.categoryId).toBeNull();
    expect(rule.note).toBe('a'.repeat(100));
  });

  test('ghi chú rỗng → không có trường note', async () => {
    const rule = await makeRule({ note: '   ' });
    expect(rule).not.toHaveProperty('note');
    expect(await getRecurringRule(rule.id)).not.toHaveProperty('note');
  });

  test('endDate sớm hơn kỳ đầu → ENDED ngay, nextDueDate null', async () => {
    const rule = await makeRule({ startDate: '2026-11-10', dayOfMonth: 5, endDate: '2026-11-30' });
    expect(rule).toMatchObject({ status: 'ENDED', nextDueDate: null });
  });

  test.each([
    ['số tiền 0', { amount: 0 }],
    ['số tiền vượt 99.999.999', { amount: 100_000_000 }],
    ['số tiền lẻ', { amount: 1000.5 }],
    ['chi không có danh mục', { categoryId: null }],
    ['nhắc trước 8 ngày', { remindDaysBefore: 8 }],
    ['nhắc trước -1 ngày', { remindDaysBefore: -1 }],
    ['nhắc trước 1,5 ngày', { remindDaysBefore: 1.5 }],
    ['interval 0', { interval: 0 }],
    ['dayOfMonth 0', { dayOfMonth: 0 }],
    ['dayOfMonth 32', { dayOfMonth: 32 }],
    ['maxOccurrences 0', { maxOccurrences: 0 }],
    ['chu kỳ lạ', { frequency: 'HOURLY' as 'DAILY' }],
    ['chế độ ghi lạ', { postingMode: 'MAYBE' as 'AUTO' }],
    ['startDate sai định dạng', { startDate: '05/11/2026' }],
    ['startDate không tồn tại', { startDate: '2026-02-30' }],
    ['endDate trước startDate', { endDate: '2026-11-04' }],
  ])('từ chối %s và không ghi gì', async (_name, patch) => {
    await expect(makeRule(patch)).rejects.toThrow(RangeError);
    expect(await listRecurringRules()).toEqual([]);
  });

  test('biên hợp lệ: 1, 99.999.999, nhắc 0 và 7 ngày', async () => {
    expect((await makeRule({ amount: 1 })).amount).toBe(1);
    expect((await makeRule({ amount: 99_999_999 })).amount).toBe(99_999_999);
    expect((await makeRule({ remindDaysBefore: 0 })).remindDaysBefore).toBe(0);
    expect((await makeRule({ remindDaysBefore: 7 })).remindDaysBefore).toBe(7);
  });

  test('id mặc định dùng expo-crypto khi không truyền newId', async () => {
    const rule = await createRecurringRule(rentInput(), NOW);
    expect(rule.id).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('materializeDueOccurrences (BR-51, BR-52, BR-53, BR-55)', () => {
  test('chưa tới hạn → không sinh gì', async () => {
    await makeRule();
    expect(await materializeDueOccurrences('2026-11-04', NOW, ids)).toEqual({ createdPending: 0, createdAuto: 0 });
    expect(await occurrences()).toEqual([]);
  });

  test('CONFIRM: tới hạn → occurrence PENDING, nextDueDate/generatedCount cập nhật, chưa có giao dịch', async () => {
    const rule = await makeRule();
    expect(await materializeDueOccurrences('2026-11-05', LATER, ids)).toEqual({ createdPending: 1, createdAuto: 0 });

    expect(await occurrences()).toEqual([
      expect.objectContaining({
        rule_id: rule.id, due_date: '2026-11-05', expected_amount: 1_200_000, status: 'PENDING', transaction_id: null,
        created_at: LATER.toISOString(),
      }),
    ]);
    expect(await getRecurringRule(rule.id)).toMatchObject({
      nextDueDate: '2026-12-05', generatedCount: 1, status: 'ACTIVE', updatedAt: LATER.toISOString(),
    });
    expect(await listTransactions('2026-01-01', '2026-12-31')).toEqual([]);
  });

  test('AC3 / BR-52: chạy lặp nhiều lần trong cùng ngày không sinh trùng', async () => {
    await makeRule();
    await materializeDueOccurrences('2026-11-05', NOW, ids);
    expect(await materializeDueOccurrences('2026-11-05', NOW, ids)).toEqual({ createdPending: 0, createdAuto: 0 });
    await Promise.all([
      materializeDueOccurrences('2026-11-05', NOW, ids),
      materializeDueOccurrences('2026-11-05', NOW, ids),
    ]);
    expect(await occurrences()).toHaveLength(1);
  });

  test('BR-52: occurrence đã tồn tại (vd. khôi phục từ file) không bị sinh lại và không thành giao dịch AUTO', async () => {
    const rule = await makeRule({ postingMode: 'AUTO' });
    await db.runAsync(
      `INSERT INTO recurring_occurrences (id, rule_id, due_date, expected_amount, status, created_at, updated_at)
       VALUES ('old', ?, '2026-11-05', 1200000, 'SKIPPED', 'x', 'x')`,
      [rule.id],
    );

    expect(await materializeDueOccurrences('2026-11-05', NOW, ids)).toEqual({ createdPending: 0, createdAuto: 0 });
    expect(await occurrences()).toEqual([expect.objectContaining({ id: 'old', status: 'SKIPPED' })]);
    expect(await listTransactions('2026-01-01', '2026-12-31')).toEqual([]);
    expect(await getRecurringRule(rule.id)).toMatchObject({ nextDueDate: '2026-12-05', generatedCount: 1 });
  });

  test('REC2 / AC2: DAILY không mở app 60 ngày → đúng 31 kỳ gần nhất; chạy lần 2 không trùng', async () => {
    const rule = await makeRule({
      frequency: 'DAILY', dayOfMonth: null, startDate: '2026-10-02', categoryId: 'an_uong', note: 'Gửi xe', amount: 5_000, isFixedCost: false,
    });
    expect(await materializeDueOccurrences('2026-11-30', NOW, ids)).toEqual({ createdPending: 31, createdAuto: 0 });

    const rows = await occurrences();
    expect(rows).toHaveLength(31);
    expect(rows[0].due_date).toBe('2026-10-31');
    expect(rows[30].due_date).toBe('2026-11-30');
    expect(await getRecurringRule(rule.id)).toMatchObject({ nextDueDate: '2026-12-01', generatedCount: 60 });

    expect(await materializeDueOccurrences('2026-11-30', NOW, ids)).toEqual({ createdPending: 0, createdAuto: 0 });
    expect(await occurrences()).toHaveLength(31);
  });

  test('AC5 / AUTO: tạo giao dịch RECURRING và POSTED nguyên tử, date = hạn, không hiện chờ xác nhận', async () => {
    const rule = await makeRule({ postingMode: 'AUTO' });
    expect(await materializeDueOccurrences('2026-11-05', LATER, ids)).toEqual({ createdPending: 0, createdAuto: 1 });

    const [occ] = await occurrences();
    expect(occ).toMatchObject({ status: 'POSTED', expected_amount: 1_200_000 });
    const [tx] = await listTransactions('2026-11-01', '2026-11-30');
    expect(tx).toEqual({
      id: occ.transaction_id,
      type: 'EXPENSE',
      amount: 1_200_000,
      categoryId: 'nha_tro',
      note: 'Tiền trọ',
      date: '2026-11-05',
      createdAt: LATER.toISOString(),
      updatedAt: LATER.toISOString(),
      deletedAt: null,
      source: 'RECURRING',
      recurringOccurrenceId: occ.id,
    });
    expect(await listPendingOccurrences()).toEqual([]);
    expect((await getRecurringRule(rule.id))?.generatedCount).toBe(1);
  });

  test('AUTO với khoản thu: categoryId null', async () => {
    await makeRule({ type: 'INCOME', categoryId: null, postingMode: 'AUTO', note: 'Lương làm thêm', amount: 2_000_000, isFixedCost: false });
    await materializeDueOccurrences('2026-11-05', NOW, ids);
    expect(await listTransactions('2026-11-01', '2026-11-30')).toEqual([
      expect.objectContaining({ type: 'INCOME', categoryId: null, amount: 2_000_000, source: 'RECURRING' }),
    ]);
  });

  test('AUTO bị lỗi giữa chừng (CHECK ghi chú) → rollback toàn bộ: không occurrence, không giao dịch, quy tắc không tiến', async () => {
    const rule = await makeRule({ postingMode: 'AUTO' });
    await db.execAsync(`
      CREATE TRIGGER fail_tx_insert BEFORE INSERT ON transactions
      BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
    `);

    await expect(materializeDueOccurrences('2026-11-05', NOW, ids)).rejects.toThrow('simulated failure');

    expect(await occurrences()).toEqual([]);
    expect(await getRecurringRule(rule.id)).toMatchObject({ nextDueDate: '2026-11-05', generatedCount: 0 });
  });

  test('quy tắc PAUSED không sinh; ENDED không sinh', async () => {
    const paused = await makeRule();
    const ended = await makeRule({ startDate: '2026-11-06', dayOfMonth: 6 });
    await setRecurringRuleStatus(paused.id, 'PAUSED', NOW);
    await setRecurringRuleStatus(ended.id, 'ENDED', NOW);

    expect(await materializeDueOccurrences('2026-12-31', NOW, ids)).toEqual({ createdPending: 0, createdAuto: 0 });
    expect(await occurrences()).toEqual([]);
  });

  test('endDate: sinh tới kỳ cuối rồi ENDED (nextDueDate null)', async () => {
    const rule = await makeRule({ frequency: 'DAILY', dayOfMonth: null, startDate: '2026-11-01', endDate: '2026-11-03', categoryId: 'an_uong', isFixedCost: false });
    await materializeDueOccurrences('2026-11-10', NOW, ids);
    expect(await occurrences()).toHaveLength(3);
    expect(await getRecurringRule(rule.id)).toMatchObject({ status: 'ENDED', nextDueDate: null, generatedCount: 3 });
  });

  test('maxOccurrences: dừng đúng số lần rồi ENDED', async () => {
    const rule = await makeRule({ frequency: 'WEEKLY', dayOfMonth: null, startDate: '2026-11-02', maxOccurrences: 2, categoryId: 'an_uong', isFixedCost: false });
    await materializeDueOccurrences('2026-12-31', NOW, ids);
    expect(await occurrences()).toHaveLength(2);
    expect(await getRecurringRule(rule.id)).toMatchObject({ status: 'ENDED', nextDueDate: null, generatedCount: 2 });
  });

  test('nhiều quy tắc cùng lúc, đếm riêng PENDING và AUTO', async () => {
    await makeRule();
    await makeRule({ postingMode: 'AUTO', startDate: '2026-11-03', dayOfMonth: 3, note: 'Gói 4G', amount: 70_000, isFixedCost: false });
    expect(await materializeDueOccurrences('2026-11-05', NOW, ids)).toEqual({ createdPending: 1, createdAuto: 1 });
  });

  test('BR-55: kỳ PENDING quá hạn 7+ ngày vẫn PENDING, sắp xếp theo hạn, kèm quy tắc', async () => {
    const rent = await makeRule();
    const data = await makeRule({ startDate: '2026-11-20', dayOfMonth: 20, note: 'Gói 4G', amount: 70_000, isFixedCost: false });
    await materializeDueOccurrences('2026-11-25', NOW, ids);
    await materializeDueOccurrences('2026-12-31', NOW, ids); // tháng sau cũng tới hạn: 05/12 và 20/12

    const pending = await listPendingOccurrences();
    expect(pending.map((p) => [p.occurrence.dueDate, p.rule.id])).toEqual([
      ['2026-11-05', rent.id],
      ['2026-11-20', data.id],
      ['2026-12-05', rent.id],
      ['2026-12-20', data.id],
    ]);
    expect(pending.every((p) => p.occurrence.status === 'PENDING')).toBe(true);
    expect(pending[0].rule).toEqual(await getRecurringRule(rent.id));
  });

  test('listOccurrencesInMonth chỉ trả kỳ trong tháng', async () => {
    await makeRule();
    await materializeDueOccurrences('2027-01-31', NOW, ids);
    expect((await listOccurrencesInMonth('2026-12')).map((o) => o.dueDate)).toEqual(['2026-12-05']);
    expect((await listOccurrencesInMonth('2026-11')).map((o) => o.dueDate)).toEqual(['2026-11-05']);
    expect(await listOccurrencesInMonth('2026-10')).toEqual([]);
  });
});

describe('confirmOccurrence / skipOccurrence (AC4, REC3)', () => {
  async function pendingRent(patch: Partial<RecurringRuleInput> = {}) {
    const rule = await makeRule(patch);
    await materializeDueOccurrences('2026-11-05', NOW, ids);
    const [{ occurrence }] = await listPendingOccurrences();
    return { rule, occurrence };
  }

  test('xác nhận giữ số dự kiến: tạo giao dịch RECURRING date = hạn, occurrence POSTED có transactionId', async () => {
    const { occurrence } = await pendingRent();
    const tx = await confirmOccurrence(occurrence.id, undefined, LATER, ids);

    expect(tx).toMatchObject({
      type: 'EXPENSE', amount: 1_200_000, categoryId: 'nha_tro', note: 'Tiền trọ', date: '2026-11-05',
      source: 'RECURRING', recurringOccurrenceId: occurrence.id, deletedAt: null,
      createdAt: LATER.toISOString(), updatedAt: LATER.toISOString(),
    });
    expect(await getTransaction(tx.id)).toEqual(tx);
    expect(await occurrences()).toEqual([
      expect.objectContaining({ id: occurrence.id, status: 'POSTED', transaction_id: tx.id, expected_amount: 1_200_000, updated_at: LATER.toISOString() }),
    ]);
    expect(await listPendingOccurrences()).toEqual([]);
  });

  test('AC4: sửa số tiền điện 250.000 → 280.000 khi xác nhận: giao dịch 280.000đ, occurrence lưu số thực', async () => {
    const { occurrence } = await pendingRent({ amount: 250_000, amountIsEstimate: true, note: 'Tiền điện', isFixedCost: false });
    const tx = await confirmOccurrence(occurrence.id, 280_000, LATER, ids);
    expect(tx.amount).toBe(280_000);
    expect(await occurrences()).toEqual([expect.objectContaining({ status: 'POSTED', expected_amount: 280_000 })]);
  });

  test.each([[0], [100_000_000], [1000.5], [-5]])('số tiền xác nhận %p không hợp lệ → RangeError, kỳ vẫn PENDING', async (amount) => {
    const { occurrence } = await pendingRent();
    await expect(confirmOccurrence(occurrence.id, amount, LATER, ids)).rejects.toThrow(RangeError);
    expect(await occurrences()).toEqual([expect.objectContaining({ status: 'PENDING', transaction_id: null })]);
    expect(await listTransactions('2026-01-01', '2026-12-31')).toEqual([]);
  });

  test('xác nhận khoản thu: categoryId null', async () => {
    const { occurrence } = await pendingRent({ type: 'INCOME', categoryId: null, isFixedCost: false, amount: 2_000_000, note: 'Lương' });
    expect(await confirmOccurrence(occurrence.id, undefined, LATER, ids)).toMatchObject({ type: 'INCOME', categoryId: null });
  });

  test('xác nhận 2 lần → lần 2 bị từ chối, chỉ có 1 giao dịch (không ghi đúp)', async () => {
    const { occurrence } = await pendingRent();
    await confirmOccurrence(occurrence.id, undefined, LATER, ids);
    await expect(confirmOccurrence(occurrence.id, undefined, LATER, ids)).rejects.toThrow('ERR_OCCURRENCE_NOT_PENDING');
    expect(await listTransactions('2026-01-01', '2026-12-31')).toHaveLength(1);
  });

  test('id không tồn tại → ERR_OCCURRENCE_NOT_FOUND', async () => {
    await expect(confirmOccurrence('nope', undefined, LATER, ids)).rejects.toThrow('ERR_OCCURRENCE_NOT_FOUND');
    await expect(skipOccurrence('nope', LATER)).rejects.toThrow('ERR_OCCURRENCE_NOT_FOUND');
  });

  test('lỗi khi ghi giao dịch → rollback: kỳ vẫn PENDING', async () => {
    const { occurrence } = await pendingRent();
    await db.execAsync(`
      CREATE TRIGGER fail_tx_insert BEFORE INSERT ON transactions
      BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
    `);
    await expect(confirmOccurrence(occurrence.id, undefined, LATER, ids)).rejects.toThrow('simulated failure');
    expect(await occurrences()).toEqual([expect.objectContaining({ status: 'PENDING', transaction_id: null })]);
  });

  test('REC3: "Bỏ qua kỳ này" → SKIPPED, không giao dịch; bỏ qua lại bị từ chối; không xác nhận được nữa', async () => {
    const { occurrence } = await pendingRent();
    await skipOccurrence(occurrence.id, LATER);

    expect(await occurrences()).toEqual([expect.objectContaining({ status: 'SKIPPED', transaction_id: null, updated_at: LATER.toISOString() })]);
    expect(await listTransactions('2026-01-01', '2026-12-31')).toEqual([]);
    await expect(skipOccurrence(occurrence.id, LATER)).rejects.toThrow('ERR_OCCURRENCE_NOT_PENDING');
    await expect(confirmOccurrence(occurrence.id, undefined, LATER, ids)).rejects.toThrow('ERR_OCCURRENCE_NOT_PENDING');
  });

  test('bấm đúp xác nhận cùng tick → chỉ một giao dịch', async () => {
    const { occurrence } = await pendingRent();
    const results = await Promise.allSettled([
      confirmOccurrence(occurrence.id, undefined, LATER, ids),
      confirmOccurrence(occurrence.id, undefined, LATER, ids),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await listTransactions('2026-01-01', '2026-12-31')).toHaveLength(1);
  });
});

describe('updateRecurringRule — đổi chu kỳ không sinh bù quá khứ', () => {
  test('MONTHLY → DAILY sau kỳ 05/11, sửa ngày 20/11: kỳ kế tiếp là hôm nay, không sinh lại 06–19/11', async () => {
    const rule = await makeRule({ frequency: 'MONTHLY', categoryId: 'an_uong', isFixedCost: false, amount: 5_000 });
    await materializeDueOccurrences('2026-11-05', NOW, ids);
    const updated = await updateRecurringRule(rule.id, { frequency: 'DAILY', dayOfMonth: null }, new Date(2026, 10, 20, 9));
    expect(updated.nextDueDate).toBe('2026-11-20');
  });
});

describe('updateRecurringRule (BR-54, AC6)', () => {
  test('AC6: đổi số tiền 1.200.000 → 1.300.000 sau khi đã sinh/ghi kỳ 05/11: giao dịch và kỳ cũ giữ nguyên, kỳ 05/12 sinh với số mới', async () => {
    const rule = await makeRule({ postingMode: 'AUTO' });
    await materializeDueOccurrences('2026-11-05', NOW, ids);
    const before = await listTransactions('2026-11-01', '2026-11-30');
    const occBefore = await occurrences();

    const updated = await updateRecurringRule(rule.id, { amount: 1_300_000 }, LATER);
    expect(updated.amount).toBe(1_300_000);
    expect(updated.nextDueDate).toBe('2026-12-05'); // lịch không đổi
    expect(await listTransactions('2026-11-01', '2026-11-30')).toEqual(before);
    expect(await occurrences()).toEqual(occBefore);

    await materializeDueOccurrences('2026-12-05', LATER, ids);
    expect(await listTransactions('2026-12-01', '2026-12-31')).toEqual([expect.objectContaining({ amount: 1_300_000, date: '2026-12-05' })]);
    expect((await listTransactions('2026-11-01', '2026-11-30'))[0].amount).toBe(1_200_000);
  });

  test('kỳ PENDING đã sinh giữ expectedAmount cũ khi sửa quy tắc', async () => {
    const rule = await makeRule();
    await materializeDueOccurrences('2026-11-05', NOW, ids);
    await updateRecurringRule(rule.id, { amount: 1_300_000 }, LATER);
    const [{ occurrence }] = await listPendingOccurrences();
    expect(occurrence.expectedAmount).toBe(1_200_000);
  });

  test('đổi lịch (dayOfMonth 5 → 20) tính lại nextDueDate sau kỳ cuối đã sinh', async () => {
    const rule = await makeRule();
    await materializeDueOccurrences('2026-11-05', NOW, ids);
    expect((await getRecurringRule(rule.id))?.nextDueDate).toBe('2026-12-05');

    const updated = await updateRecurringRule(rule.id, { dayOfMonth: 20 }, LATER);
    expect(updated.nextDueDate).toBe('2026-12-20');
    expect((await getRecurringRule(rule.id))?.nextDueDate).toBe('2026-12-20');
  });

  test('đổi lịch khi chưa sinh kỳ nào: tính từ startDate', async () => {
    const rule = await makeRule({ startDate: '2026-11-01', dayOfMonth: 5 });
    expect(rule.nextDueDate).toBe('2026-11-05');
    expect((await updateRecurringRule(rule.id, { dayOfMonth: 25 }, LATER)).nextDueDate).toBe('2026-11-25');
  });

  test('đổi chu kỳ sang hằng tuần neo theo startDate, không sớm hơn kỳ cuối đã sinh', async () => {
    const rule = await makeRule({ startDate: '2026-11-02', dayOfMonth: null });
    await materializeDueOccurrences('2026-11-02', NOW, ids);
    const updated = await updateRecurringRule(rule.id, { frequency: 'WEEKLY' }, LATER);
    expect(updated.nextDueDate).toBe('2026-11-09');
  });

  test('đặt endDate trước kỳ kế tiếp → ENDED', async () => {
    const rule = await makeRule();
    await materializeDueOccurrences('2026-11-05', NOW, ids);
    const updated = await updateRecurringRule(rule.id, { endDate: '2026-11-30' }, LATER);
    expect(updated).toMatchObject({ status: 'ENDED', nextDueDate: null });
  });

  test('chỉ đổi ghi chú / nhắc / chế độ ghi: không đụng nextDueDate; xoá ghi chú bằng chuỗi rỗng', async () => {
    const rule = await makeRule();
    const updated = await updateRecurringRule(rule.id, { note: '  ', remindDaysBefore: 3, postingMode: 'AUTO', isFixedCost: false }, LATER);
    expect(updated).toMatchObject({ remindDaysBefore: 3, postingMode: 'AUTO', isFixedCost: false, nextDueDate: '2026-11-05' });
    expect(updated).not.toHaveProperty('note');
    expect(await getRecurringRule(rule.id)).toEqual(updated);
  });

  test('giá trị không hợp lệ bị từ chối và không ghi', async () => {
    const rule = await makeRule();
    await expect(updateRecurringRule(rule.id, { amount: 0 }, LATER)).rejects.toThrow(RangeError);
    await expect(updateRecurringRule(rule.id, { remindDaysBefore: 9 }, LATER)).rejects.toThrow(RangeError);
    expect(await getRecurringRule(rule.id)).toEqual(rule);
  });

  test('quy tắc không tồn tại → ERR_RULE_NOT_FOUND', async () => {
    await expect(updateRecurringRule('nope', { amount: 5 }, LATER)).rejects.toThrow('ERR_RULE_NOT_FOUND');
  });
});

describe('setRecurringRuleStatus', () => {
  test('ACTIVE → PAUSED → ACTIVE: giữ lịch; tiếp tục không sinh bù các kỳ trong thời gian tạm dừng', async () => {
    const rule = await makeRule();
    expect(await setRecurringRuleStatus(rule.id, 'PAUSED', NOW)).toMatchObject({ status: 'PAUSED', nextDueDate: '2026-11-05' });

    const resumed = await setRecurringRuleStatus(rule.id, 'ACTIVE', new Date(2027, 0, 20, 9));
    expect(resumed).toMatchObject({ status: 'ACTIVE', nextDueDate: '2027-02-05' });
    expect(await materializeDueOccurrences('2027-01-20', NOW, ids)).toEqual({ createdPending: 0, createdAuto: 0 });
  });

  test('tiếp tục khi chưa tới hạn thì giữ nguyên nextDueDate', async () => {
    const rule = await makeRule();
    await setRecurringRuleStatus(rule.id, 'PAUSED', NOW);
    expect((await setRecurringRuleStatus(rule.id, 'ACTIVE', new Date(2026, 10, 2))).nextDueDate).toBe('2026-11-05');
  });

  test('→ ENDED: nextDueDate null, không quay lại được', async () => {
    const rule = await makeRule();
    expect(await setRecurringRuleStatus(rule.id, 'ENDED', LATER)).toMatchObject({ status: 'ENDED', nextDueDate: null });
    expect(await getRecurringRule(rule.id)).toMatchObject({ status: 'ENDED', nextDueDate: null, updatedAt: LATER.toISOString() });
    await expect(setRecurringRuleStatus(rule.id, 'ACTIVE', LATER)).rejects.toThrow('ERR_RULE_ENDED');
    await expect(setRecurringRuleStatus('nope', 'PAUSED', LATER)).rejects.toThrow('ERR_RULE_NOT_FOUND');
  });

  test('đổi trạng thái không đụng các kỳ đã sinh', async () => {
    const rule = await makeRule();
    await materializeDueOccurrences('2026-11-05', NOW, ids);
    await setRecurringRuleStatus(rule.id, 'ENDED', LATER);
    expect(await listPendingOccurrences()).toHaveLength(1);
  });
});

describe('EC-16 / AC8 / REC4: xoá giao dịch sinh từ định kỳ', () => {
  async function postedRent() {
    const rule = await makeRule();
    await materializeDueOccurrences('2026-11-05', NOW, ids);
    const [{ occurrence }] = await listPendingOccurrences();
    const tx = await confirmOccurrence(occurrence.id, undefined, NOW, ids);
    return { rule, occurrence, tx };
  }
  const occStatus = async (id: string) =>
    db.getFirstAsync<{ status: string; transaction_id: string | null }>('SELECT status, transaction_id FROM recurring_occurrences WHERE id = ?', [id]);

  test('REC4: POSTED → xoá → PENDING (transactionId null) → Hoàn tác → POSTED', async () => {
    const { occurrence, tx } = await postedRent();
    expect(await occStatus(occurrence.id)).toEqual({ status: 'POSTED', transaction_id: tx.id });

    await deleteTransaction(tx.id, LATER);
    expect((await getTransaction(tx.id))?.deletedAt).toBe(LATER.toISOString());
    expect(await occStatus(occurrence.id)).toEqual({ status: 'PENDING', transaction_id: null });
    expect((await listPendingOccurrences()).map((p) => p.occurrence.id)).toEqual([occurrence.id]);

    await restoreTransaction(tx.id, LATER);
    expect((await getTransaction(tx.id))?.deletedAt).toBeNull();
    expect(await occStatus(occurrence.id)).toEqual({ status: 'POSTED', transaction_id: tx.id });
    expect(await listPendingOccurrences()).toEqual([]);
  });

  test('xoá rồi xác nhận lại kỳ → giao dịch mới; hoàn tác giao dịch cũ không đè kỳ đã POSTED', async () => {
    const { occurrence, tx } = await postedRent();
    await deleteTransaction(tx.id, LATER);
    const second = await confirmOccurrence(occurrence.id, 1_250_000, LATER, ids);

    await restoreTransaction(tx.id, LATER); // kỳ không còn PENDING → không đổi
    expect(await occStatus(occurrence.id)).toEqual({ status: 'POSTED', transaction_id: second.id });
  });

  test('xoá lần 2 là no-op: giữ deleted_at cũ và không đổi kỳ', async () => {
    const { occurrence, tx } = await postedRent();
    await deleteTransaction(tx.id, NOW);
    const first = (await getTransaction(tx.id))?.deletedAt;
    await skipOccurrence(occurrence.id, LATER);
    await deleteTransaction(tx.id, LATER);
    expect((await getTransaction(tx.id))?.deletedAt).toBe(first);
    expect((await occStatus(occurrence.id))?.status).toBe('SKIPPED');
  });

  test('giao dịch thường: xoá / hoàn tác đúng như US06, không đụng bảng định kỳ', async () => {
    const plain: Transaction = {
      id: 'plain', type: 'EXPENSE', amount: 35_000, categoryId: 'an_uong', date: '2026-11-05',
      createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), deletedAt: null,
    };
    await saveTransaction(plain);
    const { occurrence, tx } = await postedRent();

    await deleteTransaction('plain', LATER);
    await deleteTransaction('plain', new Date('2026-11-09T00:00:00.000Z'));
    expect((await getTransaction('plain'))?.deletedAt).toBe(LATER.toISOString());
    await restoreTransaction('plain', LATER);
    await restoreTransaction('plain', new Date('2026-11-09T00:00:00.000Z'));
    expect(await getTransaction('plain')).toEqual({ ...plain, updatedAt: LATER.toISOString() });
    expect(await occStatus(occurrence.id)).toEqual({ status: 'POSTED', transaction_id: tx.id });
  });

  test('xoá / hoàn tác giao dịch không tồn tại: no-op, không ném', async () => {
    await deleteTransaction('ghost', LATER);
    await restoreTransaction('ghost', LATER);
  });

  test('lỗi khi cập nhật kỳ → rollback cả việc xoá giao dịch', async () => {
    const { tx } = await postedRent();
    await db.execAsync(`
      CREATE TRIGGER fail_occ_update BEFORE UPDATE ON recurring_occurrences
      BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
    `);
    await expect(deleteTransaction(tx.id, LATER)).rejects.toThrow('simulated failure');
    expect((await getTransaction(tx.id))?.deletedAt).toBeNull();
  });

  test('xoá và hoàn tác chồng nhau trên hai khoản định kỳ chạy tuần tự, không lỗi BEGIN lồng', async () => {
    const a = await postedRent();
    const rule2 = await makeRule({ startDate: '2026-11-06', dayOfMonth: 6, note: 'Điện', amount: 300_000, isFixedCost: false });
    await materializeDueOccurrences('2026-11-06', NOW, ids);
    const pending = (await listPendingOccurrences()).find((p) => p.rule.id === rule2.id)!;
    const b = await confirmOccurrence(pending.occurrence.id, undefined, NOW, ids);

    await deleteTransaction(a.tx.id, LATER);
    await Promise.all([restoreTransaction(a.tx.id, LATER), deleteTransaction(b.id, LATER)]);

    expect(await occStatus(a.occurrence.id)).toEqual({ status: 'POSTED', transaction_id: a.tx.id });
    expect(await occStatus(pending.occurrence.id)).toEqual({ status: 'PENDING', transaction_id: null });
  });

  test('purge vĩnh viễn giao dịch đã xoá không làm hỏng kỳ PENDING', async () => {
    const { occurrence, tx } = await postedRent();
    await deleteTransaction(tx.id, new Date('2026-01-01T00:00:00.000Z'));
    await getDb().runAsync('DELETE FROM transactions WHERE deleted_at IS NOT NULL');
    expect(await occStatus(occurrence.id)).toEqual({ status: 'PENDING', transaction_id: null });
  });
});

describe('giao dịch: source & recurringOccurrenceId', () => {
  test('giao dịch thường giữ hình dạng cũ (không có source / recurringOccurrenceId) nhưng cột DB là MANUAL / NULL', async () => {
    const plain: Transaction = {
      id: 'plain', type: 'EXPENSE', amount: 35_000, categoryId: 'an_uong', date: '2026-11-05',
      createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), deletedAt: null,
    };
    await saveTransaction(plain);
    expect(await getTransaction('plain')).toStrictEqual(plain);
    expect(await db.getFirstAsync('SELECT source, recurring_occurrence_id FROM transactions')).toEqual({
      source: 'MANUAL', recurring_occurrence_id: null,
    });
  });

  test('ghi và đọc lại source = RECURRING + recurringOccurrenceId', async () => {
    const tx: Transaction = {
      id: 'rec', type: 'EXPENSE', amount: 35_000, categoryId: 'an_uong', date: '2026-11-05',
      createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), deletedAt: null, source: 'RECURRING', recurringOccurrenceId: 'occ-x',
    };
    await saveTransaction(tx);
    expect(await getTransaction('rec')).toStrictEqual(tx);
    expect(await listTransactions('2026-11-01', '2026-11-30')).toEqual([tx]);
  });
});

describe('US09b: dành sẵn khoản cố định từ dữ liệu thật (SQLite)', () => {
  test('TC21 → TC22: PENDING/tương lai được dành sẵn, xác nhận chuyển sang đã chi, kỳ tháng sau tự dành sẵn lại', async () => {
    await setBudget({
      month: '2026-11', amount: 3_000_000, source: 'MANUAL', createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(),
      reserveFixedCosts: true,
    });
    const rule = await makeRule();
    const reserved = async (month: string) =>
      computeReservedFixedCosts({
        month, rules: await listRecurringRules(), occurrences: await listOccurrencesInMonth(month),
      });

    expect((await getBudget('2026-11'))?.reserveFixedCosts).toBe(true);
    expect(await reserved('2026-11')).toMatchObject({ total: 1_200_000, count: 1 });

    await materializeDueOccurrences('2026-11-05', NOW, ids);
    expect(await reserved('2026-11')).toMatchObject({ total: 1_200_000, count: 1 }); // PENDING vẫn dành sẵn

    const [{ occurrence }] = await listPendingOccurrences();
    const tx = await confirmOccurrence(occurrence.id, undefined, LATER, ids);
    const after = await reserved('2026-11');
    expect(after).toMatchObject({ total: 0, count: 0 });
    expect([...after.postedTodayFixedTxIds]).toEqual([tx.id]);
    expect(await reserved('2026-12')).toMatchObject({ total: 1_200_000, count: 1 });

    // Xoá khoản trọ → kỳ PENDING → lại dành sẵn.
    await deleteTransaction(tx.id, LATER);
    expect(await reserved('2026-11')).toMatchObject({ total: 1_200_000, count: 1 });
    expect((await getRecurringRule(rule.id))?.generatedCount).toBe(1);
  });

  test('AC4: bỏ qua kỳ → hết dành sẵn', async () => {
    await makeRule();
    await materializeDueOccurrences('2026-11-05', NOW, ids);
    const [{ occurrence }] = await listPendingOccurrences();
    await skipOccurrence(occurrence.id, LATER);
    expect(
      computeReservedFixedCosts({ month: '2026-11', rules: await listRecurringRules(), occurrences: await listOccurrencesInMonth('2026-11') }),
    ).toMatchObject({ total: 0, count: 0 });
  });
});

describe('sao lưu / khôi phục với dữ liệu định kỳ (US10 × US09a)', () => {
  const EXPORTED = '2026-12-01T03:00:00.000Z';

  async function seedRecurringData() {
    await setBudget({
      month: '2026-11', amount: 3_000_000, source: 'MANUAL', createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(),
      reserveFixedCosts: true,
    });
    const rule = await makeRule({ remindDaysBefore: 2 });
    await materializeDueOccurrences('2026-11-05', NOW, ids);
    const [{ occurrence }] = await listPendingOccurrences();
    const tx = await confirmOccurrence(occurrence.id, 1_250_000, LATER, ids);
    return { rule, occurrence, tx };
  }

  test('exportSnapshot kèm quy tắc, kỳ, source/recurringOccurrenceId, reserveFixedCosts; serialize → parse → checksum ổn định', async () => {
    const { rule, occurrence, tx } = await seedRecurringData();
    const snapshot = await exportSnapshot(new Date(EXPORTED));

    expect(snapshot.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(snapshot.data.recurringRules).toEqual([await getRecurringRule(rule.id)]);
    expect(snapshot.data.recurringOccurrences).toEqual([
      expect.objectContaining({ id: occurrence.id, status: 'POSTED', transactionId: tx.id, expectedAmount: 1_250_000 }),
    ]);
    expect(snapshot.data.transactions).toEqual([expect.objectContaining({ id: tx.id, source: 'RECURRING', recurringOccurrenceId: occurrence.id })]);
    expect(snapshot.data.monthlyBudgets).toEqual([expect.objectContaining({ reserveFixedCosts: true })]);

    const payload = buildBackupPayload(snapshot.data, snapshot.schemaVersion, EXPORTED, 'sum');
    const parsed = parseBackupJson(JSON.stringify(payload), CURRENT_SCHEMA_VERSION, (json, expected) => json === serializeBackupData(payload.data) && expected === 'sum');
    expect(parsed.ok).toBe(true);
  });

  test('xuất → xoá sạch → nhập lại khôi phục đủ quy tắc, kỳ, giao dịch và cờ dành sẵn', async () => {
    const { rule, occurrence, tx } = await seedRecurringData();
    const original = await getRecurringRule(rule.id);
    const snapshot = await exportSnapshot(new Date(EXPORTED));
    const payload = buildBackupPayload(snapshot.data, snapshot.schemaVersion, EXPORTED, 'sum');
    const parsed = parseBackupJson(JSON.stringify(payload), CURRENT_SCHEMA_VERSION);
    if (!parsed.ok) throw new Error('parse');

    const fresh = await makeTestDb();
    try {
      await initStorage(fresh);
      const summary = await importSnapshotAtomic(parsed.payload, CURRENT_SCHEMA_VERSION, new Date(EXPORTED), ids);
      expect(summary).toEqual({ importedTransactions: 1, importedBudgets: 1, totalProcessed: 4 });

      expect(await getRecurringRule(rule.id)).toEqual(original);
      expect((await listOccurrencesInMonth('2026-11'))[0]).toMatchObject({ id: occurrence.id, status: 'POSTED', transactionId: tx.id, expectedAmount: 1_250_000 });
      expect(await getTransaction(tx.id)).toMatchObject({ source: 'RECURRING', recurringOccurrenceId: occurrence.id, amount: 1_250_000 });
      expect((await getBudget('2026-11'))?.reserveFixedCosts).toBe(true);
    } finally {
      fresh.close();
    }
  });

  test('nhập lại cùng file: không nhân đôi (theo id) và bản mới hơn trên máy được giữ', async () => {
    const { rule } = await seedRecurringData();
    const snapshot = await exportSnapshot(new Date(EXPORTED));
    const payload = buildBackupPayload(snapshot.data, snapshot.schemaVersion, EXPORTED, 'sum');

    await updateRecurringRule(rule.id, { amount: 1_400_000 }, new Date('2026-12-02T00:00:00.000Z'));
    await importSnapshotAtomic(payload, CURRENT_SCHEMA_VERSION, new Date(EXPORTED), ids);

    expect(await listRecurringRules()).toHaveLength(1);
    expect((await getRecurringRule(rule.id))?.amount).toBe(1_400_000); // bản trên máy mới hơn
    expect(await occurrences()).toHaveLength(1);
  });

  test('file cũ (schemaVersion 3, không có trường mới) vẫn parse và nhập thành công, giữ dữ liệu định kỳ trên máy', async () => {
    await seedRecurringData();
    const legacyData: BackupData = {
      transactions: [
        { id: 'old-1', type: 'EXPENSE', amount: 35_000, categoryId: 'an_uong', date: '2026-10-05', createdAt: '2026-10-05T01:00:00.000Z', updatedAt: '2026-10-05T01:00:00.000Z', deletedAt: null },
      ],
      monthlyBudgets: [{ month: '2026-10', amount: 2_000_000, source: 'MANUAL', createdAt: '2026-10-01T00:00:00.000Z', updatedAt: '2026-10-01T00:00:00.000Z' }],
      settings: { reminderEnabled: false, reminderTime: '21:00', weekStartsOn: 'MONDAY', onboardingDoneAt: null, reminderInviteShownAt: null },
      appMeta: { firstOpenDate: '2026-10-01' },
    };
    const raw = JSON.stringify({ app: 'vi-kheo', schemaVersion: 3, exportedAt: EXPORTED, checksum: 'abc', data: JSON.parse(serializeBackupData(legacyData)) });
    expect(serializeBackupData(legacyData)).not.toContain('recurring');
    expect(serializeBackupData(legacyData)).not.toContain('recurringOccurrenceId');

    const parsed = parseBackupJson(raw, CURRENT_SCHEMA_VERSION, (json) => json === serializeBackupData(legacyData));
    if (!parsed.ok) throw new Error('file cũ phải hợp lệ');
    const summary = await importSnapshotAtomic(parsed.payload, CURRENT_SCHEMA_VERSION, new Date(EXPORTED), ids);

    expect(summary).toEqual({ importedTransactions: 1, importedBudgets: 1, totalProcessed: 2 });
    expect(await getTransaction('old-1')).toMatchObject({ amount: 35_000 });
    expect((await getBudget('2026-10'))?.reserveFixedCosts ?? false).toBe(false);
    expect(await listRecurringRules()).toHaveLength(1); // dữ liệu định kỳ trên máy còn nguyên
    expect(await occurrences()).toHaveLength(1);
  });

  test('parse từ chối trường định kỳ sai kiểu', () => {
    const base = {
      app: 'vi-kheo', schemaVersion: 4, exportedAt: EXPORTED, checksum: 'x',
      data: {
        transactions: [], monthlyBudgets: [],
        settings: { reminderEnabled: false, reminderTime: '21:00' }, appMeta: { firstOpenDate: '2026-10-01' },
      },
    };
    const parse = (patch: Record<string, unknown>) =>
      parseBackupJson(JSON.stringify({ ...base, data: { ...base.data, ...patch } }), CURRENT_SCHEMA_VERSION);
    expect(parse({}).ok).toBe(true);
    expect(parse({ recurringRules: [], recurringOccurrences: [] }).ok).toBe(true);
    expect(parse({ recurringRules: 'x' }).ok).toBe(false);
    expect(parse({ recurringRules: [{ id: 'r' }] }).ok).toBe(false);
    expect(parse({ recurringOccurrences: [{ id: 'o', ruleId: 'r', dueDate: '2026-11-05', expectedAmount: 0, status: 'PENDING', createdAt: 'x', updatedAt: 'x' }] }).ok).toBe(false);
    expect(parse({ recurringOccurrences: [{ id: 'o', ruleId: 'r', dueDate: '2026-11-05', expectedAmount: 5, status: 'WAIT', createdAt: 'x', updatedAt: 'x' }] }).ok).toBe(false);
  });
});

describe('useAppBootstrap chạy bù khoản định kỳ (BR-51, BR-52)', () => {
  let dom: JSDOM;
  let root: { render(node: unknown): void; unmount(): void };
  let latest: ReturnType<typeof useAppBootstrap> | undefined;

  function Probe() {
    latest = useAppBootstrap();
    return null;
  }

  const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });

  beforeEach(() => {
    latest = undefined;
    dom = new JSDOM();
    (globalThis as { document?: unknown }).document = dom.window.document;
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const { createRoot } = jest.requireActual('react-dom/client');
    root = createRoot(dom.window.document.createElement('div'));
    jest.mocked(openAppDb).mockResolvedValue(db);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    dom.window.close();
    delete (globalThis as { document?: unknown }).document;
  });

  test('mở app: sinh kỳ tới hạn hôm nay, ready; mở lại không sinh trùng', async () => {
    const today = toLocalDate(new Date());
    await createRecurringRule(rentInput({ startDate: today, dayOfMonth: null }), NOW, ids);

    await act(async () => root.render(createElement(Probe)));
    await settle();
    expect(latest?.status).toBe('ready');
    expect((await listPendingOccurrences()).map((p) => p.occurrence.dueDate)).toEqual([today]);

    await act(async () => root.render(createElement(Probe, { key: 'again' })));
    await settle();
    expect(await occurrences()).toHaveLength(1);
  });

  test('lỗi khi chạy bù (best-effort) không chặn khởi động', async () => {
    await createRecurringRule(rentInput({ startDate: toLocalDate(new Date()), dayOfMonth: null }), NOW, ids);
    await db.execAsync(`
      CREATE TRIGGER fail_occ_insert BEFORE INSERT ON recurring_occurrences
      BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
    `);

    await act(async () => root.render(createElement(Probe)));
    await settle();

    expect(latest?.status).toBe('ready');
    expect(await occurrences()).toEqual([]);
  });
});
