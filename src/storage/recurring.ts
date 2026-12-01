import { clampNote } from '@/logic/amountInput';
import { computeFirstDueDate, generateDueDates, stepRecurringDate } from '@/logic/recurring';
import type {
  CategoryId,
  RecurringFrequency,
  RecurringOccurrence,
  RecurringOccurrenceStatus,
  RecurringPostingMode,
  RecurringRule,
  RecurringRuleStatus,
  Transaction,
  TransactionType,
} from '@/types';
import { toLocalDate } from '@/utils/date';
import { getDb } from './db';
import { runExclusiveTransaction, saveTransaction } from './transactions';

/**
 * US09a: lớp lưu trữ quy tắc định kỳ (E10) và lần phát sinh (E11).
 * Mã lỗi trạng thái: `ERR_RULE_NOT_FOUND`, `ERR_RULE_ENDED`, `ERR_OCCURRENCE_NOT_FOUND`, `ERR_OCCURRENCE_NOT_PENDING`.
 */

// Nạp `expo-crypto` khi cần để nạp module này không kéo theo native module (bootstrap, test màn hình).
function randomUUID(): string {
  return (require('expo-crypto') as typeof import('expo-crypto')).randomUUID();
}

const MAX_AMOUNT = 99_999_999;
const MAX_STEPS = 100_000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const FREQUENCIES: readonly RecurringFrequency[] = ['DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY', 'YEARLY'];
const POSTING_MODES: readonly RecurringPostingMode[] = ['CONFIRM', 'AUTO'];

export interface RuleRow {
  id: string;
  type: TransactionType;
  amount: number;
  amount_is_estimate: number;
  category_id: CategoryId | null;
  note: string | null;
  frequency: RecurringFrequency;
  interval: number;
  start_date: string;
  end_date: string | null;
  max_occurrences: number | null;
  day_of_month: number | null;
  posting_mode: RecurringPostingMode;
  remind_days_before: number;
  is_fixed_cost: number;
  next_due_date: string | null;
  generated_count: number;
  status: RecurringRuleStatus;
  created_at: string;
  updated_at: string;
}

export interface OccurrenceRow {
  id: string;
  rule_id: string;
  due_date: string;
  expected_amount: number;
  status: RecurringOccurrenceStatus;
  transaction_id: string | null;
  created_at: string;
  updated_at: string;
}

export const RECURRING_RULE_COLUMNS = `id, type, amount, amount_is_estimate, category_id, note, frequency, interval, start_date,
  end_date, max_occurrences, day_of_month, posting_mode, remind_days_before, is_fixed_cost, next_due_date,
  generated_count, status, created_at, updated_at`;

export const RECURRING_OCCURRENCE_COLUMNS = 'id, rule_id, due_date, expected_amount, status, transaction_id, created_at, updated_at';

export function toRule(row: RuleRow): RecurringRule {
  return {
    id: row.id,
    type: row.type,
    amount: row.amount,
    amountIsEstimate: row.amount_is_estimate === 1,
    categoryId: row.category_id,
    ...(row.note === null ? {} : { note: row.note }),
    frequency: row.frequency,
    interval: row.interval,
    startDate: row.start_date,
    endDate: row.end_date,
    maxOccurrences: row.max_occurrences,
    dayOfMonth: row.day_of_month,
    postingMode: row.posting_mode,
    remindDaysBefore: row.remind_days_before,
    isFixedCost: row.is_fixed_cost === 1,
    nextDueDate: row.next_due_date,
    generatedCount: row.generated_count,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toOccurrence(row: OccurrenceRow): RecurringOccurrence {
  return {
    id: row.id,
    ruleId: row.rule_id,
    dueDate: row.due_date,
    expectedAmount: row.expected_amount,
    status: row.status,
    transactionId: row.transaction_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface RecurringRuleInput {
  type: TransactionType;
  amount: number;
  amountIsEstimate?: boolean;
  categoryId: CategoryId | null;
  note?: string;
  frequency: RecurringFrequency;
  interval?: number;
  startDate: string;
  endDate?: string | null;
  maxOccurrences?: number | null;
  dayOfMonth?: number | null;
  postingMode?: RecurringPostingMode;
  remindDaysBefore?: number;
  isFixedCost?: boolean;
}

export type RecurringRulePatch = Partial<RecurringRuleInput>;

function assertAmount(amount: number): void {
  if (!Number.isInteger(amount) || amount < 1 || amount > MAX_AMOUNT) {
    throw new RangeError('Số tiền phải là số nguyên VND từ 1 đến 99.999.999.');
  }
}

function assertDate(value: string, label: string): void {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  // So khớp vòng tròn để loại ngày không tồn tại (vd. 2026-02-30 bị V8 tự đẩy sang tháng sau).
  if (!DATE_PATTERN.test(value) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new RangeError(`${label} phải có dạng YYYY-MM-DD hợp lệ.`);
  }
}

/** Gộp đầu vào với mặc định, kiểm hợp lệ và chuẩn hoá (note, danh mục thu = null). */
function normalizeRuleInput(input: RecurringRuleInput): Required<RecurringRuleInput> {
  assertAmount(input.amount);
  if (input.type !== 'EXPENSE' && input.type !== 'INCOME') throw new RangeError('Loại khoản không hợp lệ.');
  if (!FREQUENCIES.includes(input.frequency)) throw new RangeError('Chu kỳ không hợp lệ.');

  const interval = input.interval ?? 1;
  if (!Number.isInteger(interval) || interval < 1) throw new RangeError('Khoảng lặp phải là số nguyên từ 1.');

  const remindDaysBefore = input.remindDaysBefore ?? 0;
  if (!Number.isInteger(remindDaysBefore) || remindDaysBefore < 0 || remindDaysBefore > 7) {
    throw new RangeError('Nhắc trước hạn phải là số nguyên từ 0 đến 7 ngày.');
  }

  const dayOfMonth = input.dayOfMonth ?? null;
  if (dayOfMonth !== null && (!Number.isInteger(dayOfMonth) || dayOfMonth < 1 || dayOfMonth > 31)) {
    throw new RangeError('Ngày trong tháng phải là số nguyên từ 1 đến 31.');
  }

  const maxOccurrences = input.maxOccurrences ?? null;
  if (maxOccurrences !== null && (!Number.isInteger(maxOccurrences) || maxOccurrences < 1)) {
    throw new RangeError('Số lần tối đa phải là số nguyên từ 1.');
  }

  assertDate(input.startDate, 'Ngày bắt đầu');
  const endDate = input.endDate ?? null;
  if (endDate !== null) {
    assertDate(endDate, 'Ngày kết thúc');
    if (endDate < input.startDate) throw new RangeError('Ngày kết thúc không được trước ngày bắt đầu.');
  }

  const postingMode = input.postingMode ?? 'CONFIRM';
  if (!POSTING_MODES.includes(postingMode)) throw new RangeError('Chế độ ghi không hợp lệ.');

  if (input.type === 'EXPENSE' && !input.categoryId) throw new RangeError('Khoản chi định kỳ cần có danh mục.');

  return {
    type: input.type,
    amount: input.amount,
    amountIsEstimate: input.amountIsEstimate ?? false,
    categoryId: input.type === 'INCOME' ? null : input.categoryId,
    note: clampNote(input.note?.trim() ?? '').trimEnd(),
    frequency: input.frequency,
    interval,
    startDate: input.startDate,
    endDate,
    maxOccurrences,
    dayOfMonth,
    postingMode,
    remindDaysBefore,
    isFixedCost: input.isFixedCost ?? false,
  };
}

async function insertRule(rule: RecurringRule): Promise<void> {
  await getDb().runAsync(
    `INSERT INTO recurring_rules (${RECURRING_RULE_COLUMNS})
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      rule.id, rule.type, rule.amount, Number(rule.amountIsEstimate), rule.categoryId, rule.note ?? null,
      rule.frequency, rule.interval, rule.startDate, rule.endDate, rule.maxOccurrences, rule.dayOfMonth,
      rule.postingMode, rule.remindDaysBefore, Number(rule.isFixedCost), rule.nextDueDate, rule.generatedCount,
      rule.status, rule.createdAt, rule.updatedAt,
    ],
  );
}

/** Tạo quy tắc `ACTIVE`; `nextDueDate` là kỳ đầu tiên theo `startDate` và `dayOfMonth` (kẹp cuối tháng). */
export async function createRecurringRule(
  input: RecurringRuleInput,
  now: Date = new Date(),
  newId: () => string = randomUUID,
): Promise<RecurringRule> {
  const v = normalizeRuleInput(input);
  const iso = now.toISOString();
  const first = computeFirstDueDate(v);
  const exhausted = v.endDate !== null && first > v.endDate;
  const rule: RecurringRule = {
    id: newId(),
    type: v.type,
    amount: v.amount,
    amountIsEstimate: v.amountIsEstimate,
    categoryId: v.categoryId,
    ...(v.note === '' ? {} : { note: v.note }),
    frequency: v.frequency,
    interval: v.interval,
    startDate: v.startDate,
    endDate: v.endDate,
    maxOccurrences: v.maxOccurrences,
    dayOfMonth: v.dayOfMonth,
    postingMode: v.postingMode,
    remindDaysBefore: v.remindDaysBefore,
    isFixedCost: v.isFixedCost,
    nextDueDate: exhausted ? null : first,
    generatedCount: 0,
    status: exhausted ? 'ENDED' : 'ACTIVE',
    createdAt: iso,
    updatedAt: iso,
  };
  await insertRule(rule);
  return rule;
}

export async function getRecurringRule(id: string): Promise<RecurringRule | null> {
  const row = await getDb().getFirstAsync<RuleRow>(`SELECT ${RECURRING_RULE_COLUMNS} FROM recurring_rules WHERE id = ?`, [id]);
  return row ? toRule(row) : null;
}

export async function listRecurringRules(): Promise<RecurringRule[]> {
  const rows = await getDb().getAllAsync<RuleRow>(
    `SELECT ${RECURRING_RULE_COLUMNS} FROM recurring_rules ORDER BY created_at ASC, rowid ASC`,
  );
  return rows.map(toRule);
}

const SCHEDULE_KEYS = ['frequency', 'interval', 'startDate', 'endDate', 'maxOccurrences', 'dayOfMonth'] as const;

/**
 * Kỳ kế tiếp theo lịch mới (BR-54: chỉ cho các kỳ chưa sinh). Đã có kỳ sinh rồi thì đi tiếp từ kỳ cuối đó
 * (không sinh thêm một kỳ trong cùng chu kỳ), nhưng không lùi về quá khứ đã bỏ qua (`floor`); chưa có thì từ `startDate`.
 */
function nextDueAfterScheduleChange(rule: RecurringRule, lastDue: string | null, floor: string): string | null {
  const first = computeFirstDueDate(rule);
  let due = lastDue === null ? first : stepRecurringDate(lastDue, rule);
  const lowerBound = lastDue === null || first > floor ? first : floor;
  for (let step = 0; step < MAX_STEPS && due < lowerBound; step += 1) due = stepRecurringDate(due, rule);
  if (due < lowerBound) return null;
  if (rule.endDate !== null && due > rule.endDate) return null;
  if (rule.maxOccurrences !== null && rule.generatedCount >= rule.maxOccurrences) return null;
  return due;
}

/**
 * BR-54: chỉ ảnh hưởng các kỳ chưa sinh. Không bao giờ sửa `Transaction` hay `RecurringOccurrence` đã có
 * (kể cả `PENDING` giữ nguyên số tiền dự kiến). Đổi lịch/chu kỳ thì tính lại `nextDueDate` sau kỳ cuối đã sinh.
 */
export async function updateRecurringRule(
  id: string,
  patch: RecurringRulePatch,
  now: Date = new Date(),
): Promise<RecurringRule> {
  const current = await getRecurringRule(id);
  if (!current) throw new Error('ERR_RULE_NOT_FOUND');

  const v = normalizeRuleInput({
    type: patch.type ?? current.type,
    amount: patch.amount ?? current.amount,
    amountIsEstimate: patch.amountIsEstimate ?? current.amountIsEstimate,
    categoryId: patch.categoryId === undefined ? current.categoryId : patch.categoryId,
    note: patch.note === undefined ? current.note : patch.note,
    frequency: patch.frequency ?? current.frequency,
    interval: patch.interval ?? current.interval,
    startDate: patch.startDate ?? current.startDate,
    endDate: patch.endDate === undefined ? current.endDate : patch.endDate,
    maxOccurrences: patch.maxOccurrences === undefined ? current.maxOccurrences : patch.maxOccurrences,
    dayOfMonth: patch.dayOfMonth === undefined ? current.dayOfMonth : patch.dayOfMonth,
    postingMode: patch.postingMode ?? current.postingMode,
    remindDaysBefore: patch.remindDaysBefore ?? current.remindDaysBefore,
    isFixedCost: patch.isFixedCost ?? current.isFixedCost,
  });

  const next: RecurringRule = {
    ...current,
    type: v.type,
    amount: v.amount,
    amountIsEstimate: v.amountIsEstimate,
    categoryId: v.categoryId,
    frequency: v.frequency,
    interval: v.interval,
    startDate: v.startDate,
    endDate: v.endDate,
    maxOccurrences: v.maxOccurrences,
    dayOfMonth: v.dayOfMonth,
    postingMode: v.postingMode,
    remindDaysBefore: v.remindDaysBefore,
    isFixedCost: v.isFixedCost,
    updatedAt: now.toISOString(),
  };
  if (v.note === '') delete next.note;
  else next.note = v.note;

  const scheduleChanged = SCHEDULE_KEYS.some((key) => current[key] !== next[key]);
  if (scheduleChanged && current.status !== 'ENDED') {
    const last = await getDb().getFirstAsync<{ last_due: string | null }>(
      'SELECT MAX(due_date) AS last_due FROM recurring_occurrences WHERE rule_id = ?',
      [id],
    );
    const today = toLocalDate(now);
    const floor = current.nextDueDate !== null && current.nextDueDate < today ? current.nextDueDate : today;
    next.nextDueDate = nextDueAfterScheduleChange(next, last?.last_due ?? null, floor);
    if (next.nextDueDate === null) next.status = 'ENDED';
  }

  await getDb().runAsync(
    `UPDATE recurring_rules SET
       type = ?, amount = ?, amount_is_estimate = ?, category_id = ?, note = ?, frequency = ?, interval = ?,
       start_date = ?, end_date = ?, max_occurrences = ?, day_of_month = ?, posting_mode = ?,
       remind_days_before = ?, is_fixed_cost = ?, next_due_date = ?, status = ?, updated_at = ?
     WHERE id = ?`,
    [
      next.type, next.amount, Number(next.amountIsEstimate), next.categoryId, next.note ?? null, next.frequency,
      next.interval, next.startDate, next.endDate, next.maxOccurrences, next.dayOfMonth, next.postingMode,
      next.remindDaysBefore, Number(next.isFixedCost), next.nextDueDate, next.status, next.updatedAt, id,
    ],
  );
  return next;
}

/**
 * `ACTIVE ↔ PAUSED` hoặc `→ ENDED` (không quay lại từ `ENDED`). Tiếp tục sau khi tạm dừng không sinh bù các kỳ
 * trong thời gian dừng: `nextDueDate` tiến tới kỳ đầu tiên từ hôm nay.
 */
export async function setRecurringRuleStatus(
  id: string,
  status: RecurringRuleStatus,
  now: Date = new Date(),
): Promise<RecurringRule> {
  const current = await getRecurringRule(id);
  if (!current) throw new Error('ERR_RULE_NOT_FOUND');
  if (current.status === 'ENDED' && status !== 'ENDED') throw new Error('ERR_RULE_ENDED');

  const next: RecurringRule = { ...current, status, updatedAt: now.toISOString() };
  if (status === 'ENDED') {
    next.nextDueDate = null;
  } else if (status === 'ACTIVE' && current.status === 'PAUSED' && current.nextDueDate !== null) {
    const today = toLocalDate(now);
    let due: string | null = current.nextDueDate;
    for (let step = 0; step < MAX_STEPS && due !== null && due < today; step += 1) {
      due = stepRecurringDate(due, current);
    }
    if (due !== null && current.endDate !== null && due > current.endDate) {
      next.status = 'ENDED';
      due = null;
    }
    next.nextDueDate = due;
  }

  await getDb().runAsync(
    'UPDATE recurring_rules SET status = ?, next_due_date = ?, updated_at = ? WHERE id = ?',
    [next.status, next.nextDueDate, next.updatedAt, id],
  );
  return next;
}

/** BR-55: giữ cả kỳ quá hạn 7+ ngày; sắp xếp theo hạn tăng dần. */
export async function listPendingOccurrences(): Promise<{ occurrence: RecurringOccurrence; rule: RecurringRule }[]> {
  const occurrences = await getDb().getAllAsync<OccurrenceRow>(
    `SELECT ${RECURRING_OCCURRENCE_COLUMNS} FROM recurring_occurrences
     WHERE status = 'PENDING' ORDER BY due_date ASC, rowid ASC`,
  );
  const rules = new Map((await listRecurringRules()).map((rule) => [rule.id, rule]));
  const result: { occurrence: RecurringOccurrence; rule: RecurringRule }[] = [];
  for (const row of occurrences) {
    const rule = rules.get(row.rule_id);
    if (rule) result.push({ occurrence: toOccurrence(row), rule });
  }
  return result;
}

export async function listOccurrencesInMonth(month: string): Promise<RecurringOccurrence[]> {
  const rows = await getDb().getAllAsync<OccurrenceRow>(
    `SELECT ${RECURRING_OCCURRENCE_COLUMNS} FROM recurring_occurrences
     WHERE due_date >= ? AND due_date <= ? ORDER BY due_date ASC, rowid ASC`,
    [`${month}-01`, `${month}-31`],
  );
  return rows.map(toOccurrence);
}

function buildTransaction(
  rule: RecurringRule,
  occurrenceId: string,
  dueDate: string,
  amount: number,
  iso: string,
  newId: () => string,
): Transaction {
  return {
    id: newId(),
    type: rule.type,
    amount,
    categoryId: rule.type === 'INCOME' ? null : rule.categoryId,
    ...(rule.note ? { note: rule.note } : {}),
    date: dueDate,
    createdAt: iso,
    updatedAt: iso,
    deletedAt: null,
    source: 'RECURRING',
    recurringOccurrenceId: occurrenceId,
  };
}

/**
 * BR-51, BR-52, BR-53: chạy bù mọi kỳ tới hạn đến `today` (tối đa 31 kỳ/quy tắc), nguyên tử trong một transaction.
 * `INSERT OR IGNORE` + khoá duy nhất `(rule_id, due_date)` chống sinh trùng. Chế độ `AUTO` ghi luôn giao dịch.
 */
export async function materializeDueOccurrences(
  today: string,
  now: Date = new Date(),
  newId: () => string = randomUUID,
): Promise<{ createdPending: number; createdAuto: number }> {
  const db = getDb();
  const iso = now.toISOString();
  let createdPending = 0;
  let createdAuto = 0;

  await runExclusiveTransaction(async () => {
    const rows = await db.getAllAsync<RuleRow>(
      `SELECT ${RECURRING_RULE_COLUMNS} FROM recurring_rules
       WHERE status = 'ACTIVE' AND next_due_date IS NOT NULL AND next_due_date <= ?
       ORDER BY created_at ASC, rowid ASC`,
      [today],
    );

    for (const row of rows) {
      const rule = toRule(row);
      const generated = generateDueDates(rule, today);

      for (const dueDate of generated.dueDates) {
        const occurrenceId = newId();
        const inserted = await db.runAsync(
          `INSERT OR IGNORE INTO recurring_occurrences
             (id, rule_id, due_date, expected_amount, status, transaction_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'PENDING', NULL, ?, ?)`,
          [occurrenceId, rule.id, dueDate, rule.amount, iso, iso],
        );
        if (inserted.changes !== 1) continue; // BR-52: kỳ này đã có, không sinh lại.

        if (rule.postingMode === 'AUTO') {
          const tx = buildTransaction(rule, occurrenceId, dueDate, rule.amount, iso, newId);
          await saveTransaction(tx);
          await db.runAsync(
            `UPDATE recurring_occurrences SET status = 'POSTED', transaction_id = ?, updated_at = ? WHERE id = ?`,
            [tx.id, iso, occurrenceId],
          );
          createdAuto += 1;
        } else {
          createdPending += 1;
        }
      }

      await db.runAsync(
        `UPDATE recurring_rules
         SET next_due_date = ?, generated_count = generated_count + ?, status = ?, updated_at = ?
         WHERE id = ?`,
        [generated.nextDueDate, generated.totalAdvanced, generated.ended ? 'ENDED' : 'ACTIVE', iso, rule.id],
      );
    }
  });

  return { createdPending, createdAuto };
}

async function loadPending(occurrenceId: string): Promise<{ occurrence: OccurrenceRow; rule: RecurringRule }> {
  const db = getDb();
  const occurrence = await db.getFirstAsync<OccurrenceRow>(
    `SELECT ${RECURRING_OCCURRENCE_COLUMNS} FROM recurring_occurrences WHERE id = ?`,
    [occurrenceId],
  );
  if (!occurrence) throw new Error('ERR_OCCURRENCE_NOT_FOUND');
  if (occurrence.status !== 'PENDING') throw new Error('ERR_OCCURRENCE_NOT_PENDING');
  const rule = await getRecurringRule(occurrence.rule_id);
  if (!rule) throw new Error('ERR_RULE_NOT_FOUND');
  return { occurrence, rule };
}

/** AC4: xác nhận kỳ `PENDING` (có thể sửa số tiền), tạo giao dịch và chuyển `POSTED` nguyên tử. */
export async function confirmOccurrence(
  occurrenceId: string,
  actualAmount?: number,
  now: Date = new Date(),
  newId: () => string = randomUUID,
): Promise<Transaction> {
  const db = getDb();
  const iso = now.toISOString();
  let created: Transaction | undefined;

  await runExclusiveTransaction(async () => {
    const { occurrence, rule } = await loadPending(occurrenceId);
    const amount = actualAmount ?? occurrence.expected_amount;
    assertAmount(amount);

    const tx = buildTransaction(rule, occurrenceId, occurrence.due_date, amount, iso, newId);
    await saveTransaction(tx);
    await db.runAsync(
      `UPDATE recurring_occurrences
       SET status = 'POSTED', expected_amount = ?, transaction_id = ?, updated_at = ? WHERE id = ?`,
      [amount, tx.id, iso, occurrenceId],
    );
    created = tx;
  });

  if (!created) throw new Error('ERR_OCCURRENCE_NOT_PENDING');
  return created;
}

/** `PENDING → SKIPPED` ("Bỏ qua kỳ này"). */
export async function skipOccurrence(occurrenceId: string, now: Date = new Date()): Promise<void> {
  const db = getDb();
  await runExclusiveTransaction(async () => {
    await loadPending(occurrenceId);
    await db.runAsync(
      `UPDATE recurring_occurrences SET status = 'SKIPPED', updated_at = ? WHERE id = ? AND status = 'PENDING'`,
      [now.toISOString(), occurrenceId],
    );
  });
}
