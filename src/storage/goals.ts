import {
  MAX_GOAL_AMOUNT,
  MAX_GOAL_NAME_LENGTH,
  MIN_GOAL_AMOUNT,
  shouldCelebrateAchievement,
} from '@/logic/savingsGoal';
import type { GoalContribution, GoalContributionDirection, SavingsGoal, SavingsGoalStatus } from '@/types';
import { formatMoney } from '@/utils/formatMoney';
import { getDb } from './db';
import { runExclusiveTransaction } from './transactions';

/**
 * US11: lớp lưu trữ mục tiêu tiết kiệm (E12) và các lần góp/rút (E13).
 * Mọi thao tác ghi nhiều bảng chạy nguyên tử trong `withTransactionAsync`.
 */

// Nạp `expo-crypto` khi cần để nạp module này không kéo theo native module (bootstrap, test màn hình).
function randomUUID(): string {
  return (require('expo-crypto') as typeof import('expo-crypto')).randomUUID();
}

export type GoalErrorCode =
  | 'ERR_GOAL_INVALID'
  | 'ERR_GOAL_NOT_FOUND'
  | 'ERR_GOAL_OVERWITHDRAW'
  | 'ERR_GOAL_CANCELLED';

export class GoalStorageError extends Error {
  constructor(
    public readonly code: GoalErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'GoalStorageError';
  }
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_NOTE_LENGTH = 100;
const CANCEL_REFUND_NOTE = 'Hoàn trả khi huỷ mục tiêu';

export interface GoalRow {
  id: string;
  name: string;
  target_amount: number;
  target_date: string | null;
  reserve_monthly: number;
  status: SavingsGoalStatus;
  last_celebrated_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface GoalContributionRow {
  id: string;
  goal_id: string;
  amount: number;
  date: string;
  direction: GoalContributionDirection;
  note: string | null;
  created_at: string;
  deleted_at: string | null;
}

export const GOAL_COLUMNS =
  'id, name, target_amount, target_date, reserve_monthly, status, last_celebrated_at, created_at, updated_at, deleted_at';
export const GOAL_CONTRIBUTION_COLUMNS = 'id, goal_id, amount, date, direction, note, created_at, deleted_at';

export function toGoal(row: GoalRow): SavingsGoal {
  return {
    id: row.id,
    name: row.name,
    targetAmount: row.target_amount,
    targetDate: row.target_date,
    reserveMonthly: row.reserve_monthly === 1,
    status: row.status,
    lastCelebratedAt: row.last_celebrated_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

export function toGoalContribution(row: GoalContributionRow): GoalContribution {
  return {
    id: row.id,
    goalId: row.goal_id,
    amount: row.amount,
    date: row.date,
    direction: row.direction,
    ...(row.note === null ? {} : { note: row.note }),
    createdAt: row.created_at,
    deletedAt: row.deleted_at,
  };
}

export interface GoalInput {
  name: string;
  targetAmount: number;
  targetDate?: string | null;
  reserveMonthly?: boolean;
}

export type GoalPatch = Partial<GoalInput>;

export interface ContributeInput {
  goalId: string;
  amount: number;
  direction: GoalContributionDirection;
  date: string;
  note?: string;
}

export interface ContributeResult {
  goal: SavingsGoal;
  contribution: GoalContribution;
  celebrated: boolean;
}

export interface CancelResult {
  goal: SavingsGoal;
  refundAmount: number;
}

function invalid(message: string): GoalStorageError {
  return new GoalStorageError('ERR_GOAL_INVALID', message);
}

function assertDate(value: string, label: string): void {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  // So khớp vòng tròn để loại ngày không tồn tại (vd. 2026-02-30).
  if (!DATE_PATTERN.test(value) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw invalid(`${label} phải có dạng YYYY-MM-DD hợp lệ.`);
  }
}

function normalizeName(name: string): string {
  const trimmed = typeof name === 'string' ? name.trim() : '';
  if (trimmed.length < 1 || trimmed.length > MAX_GOAL_NAME_LENGTH) {
    throw invalid(`Tên mục tiêu phải từ 1 đến ${MAX_GOAL_NAME_LENGTH} ký tự.`);
  }
  return trimmed;
}

function assertTargetAmount(amount: number): void {
  if (!Number.isInteger(amount) || amount < MIN_GOAL_AMOUNT || amount > MAX_GOAL_AMOUNT) {
    throw invalid(
      `Số tiền mục tiêu phải là số nguyên VND từ ${formatMoney(MIN_GOAL_AMOUNT)} đến ${formatMoney(MAX_GOAL_AMOUNT)}.`,
    );
  }
}

async function readGoal(id: string): Promise<SavingsGoal | null> {
  const row = await getDb().getFirstAsync<GoalRow>(
    `SELECT ${GOAL_COLUMNS} FROM savings_goals WHERE id = ? AND deleted_at IS NULL`,
    [id],
  );
  return row ? toGoal(row) : null;
}

async function requireGoal(id: string): Promise<SavingsGoal> {
  const goal = await readGoal(id);
  if (!goal) throw new GoalStorageError('ERR_GOAL_NOT_FOUND', 'Không tìm thấy mục tiêu.');
  return goal;
}

async function readSavedAmount(goalId: string): Promise<number> {
  const row = await getDb().getFirstAsync<{ saved: number | null }>(
    `SELECT COALESCE(SUM(CASE direction WHEN 'DEPOSIT' THEN amount ELSE -amount END), 0) AS saved
     FROM goal_contributions WHERE goal_id = ? AND deleted_at IS NULL`,
    [goalId],
  );
  return Math.max(0, row?.saved ?? 0);
}

async function insertContribution(c: GoalContribution): Promise<void> {
  await getDb().runAsync(
    `INSERT INTO goal_contributions (${GOAL_CONTRIBUTION_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [c.id, c.goalId, c.amount, c.date, c.direction, c.note ?? null, c.createdAt, c.deletedAt],
  );
}

/** AC1: tạo mục tiêu `ACTIVE`. `reserveMonthly` chỉ bật được khi có `targetDate`. */
export async function createGoal(
  input: GoalInput,
  today: string,
  now: Date = new Date(),
  newId: () => string = randomUUID,
): Promise<SavingsGoal> {
  const name = normalizeName(input.name);
  assertTargetAmount(input.targetAmount);
  const targetDate = input.targetDate ?? null;
  if (targetDate !== null) {
    assertDate(targetDate, 'Hạn mục tiêu');
    if (targetDate <= today) throw invalid('Hạn mục tiêu phải sau hôm nay.');
  }
  const iso = now.toISOString();
  const goal: SavingsGoal = {
    id: newId(),
    name,
    targetAmount: input.targetAmount,
    targetDate,
    reserveMonthly: targetDate !== null && input.reserveMonthly === true,
    status: 'ACTIVE',
    lastCelebratedAt: null,
    createdAt: iso,
    updatedAt: iso,
    deletedAt: null,
  };
  await getDb().runAsync(
    `INSERT INTO savings_goals (${GOAL_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      goal.id, goal.name, goal.targetAmount, goal.targetDate, Number(goal.reserveMonthly), goal.status,
      goal.lastCelebratedAt, goal.createdAt, goal.updatedAt, goal.deletedAt,
    ],
  );
  return goal;
}

/**
 * Sửa mục tiêu (không sửa được mục tiêu `CANCELLED`). Đổi `targetAmount` thì kiểm lại `ACTIVE ↔ ACHIEVED`
 * (EC-21); việc sửa không chúc mừng và không ghi `lastCelebratedAt`.
 * `targetDate` chỉ phải `> today` khi giá trị thay đổi so với hiện có.
 */
export async function updateGoal(
  id: string,
  patch: GoalPatch,
  today: string,
  now: Date = new Date(),
): Promise<SavingsGoal> {
  let result: SavingsGoal | undefined;
  await runExclusiveTransaction(async () => {
    const db = getDb();
    const goal = await requireGoal(id);
    if (goal.status === 'CANCELLED') {
      throw new GoalStorageError('ERR_GOAL_CANCELLED', 'Mục tiêu đã huỷ, không thể sửa.');
    }
    const name = patch.name === undefined ? goal.name : normalizeName(patch.name);
    const targetAmount = patch.targetAmount === undefined ? goal.targetAmount : patch.targetAmount;
    assertTargetAmount(targetAmount);
    const targetDate = patch.targetDate === undefined ? goal.targetDate : patch.targetDate;
    if (targetDate !== null) {
      assertDate(targetDate, 'Hạn mục tiêu');
      if (targetDate !== goal.targetDate && targetDate <= today) throw invalid('Hạn mục tiêu phải sau hôm nay.');
    }
    const reserveMonthly = targetDate !== null && (patch.reserveMonthly ?? goal.reserveMonthly);

    const saved = await readSavedAmount(id);
    let status: SavingsGoalStatus = goal.status;
    if (saved >= targetAmount) status = 'ACHIEVED';
    else if (goal.status === 'ACHIEVED') status = 'ACTIVE';

    await db.runAsync(
      `UPDATE savings_goals SET name = ?, target_amount = ?, target_date = ?, reserve_monthly = ?, status = ?,
         updated_at = ? WHERE id = ?`,
      [name, targetAmount, targetDate, Number(reserveMonthly), status, now.toISOString(), id],
    );
    result = await requireGoal(id);
  });
  return result as SavingsGoal;
}

export async function getGoal(id: string): Promise<SavingsGoal | null> {
  return readGoal(id);
}

export async function listGoals(): Promise<SavingsGoal[]> {
  const rows = await getDb().getAllAsync<GoalRow>(
    `SELECT ${GOAL_COLUMNS} FROM savings_goals WHERE deleted_at IS NULL ORDER BY created_at DESC, rowid DESC`,
  );
  return rows.map(toGoal);
}

export async function listGoalContributions(goalId?: string): Promise<GoalContribution[]> {
  const db = getDb();
  const order = 'ORDER BY date DESC, created_at DESC, rowid DESC';
  const rows =
    goalId === undefined
      ? await db.getAllAsync<GoalContributionRow>(
          `SELECT ${GOAL_CONTRIBUTION_COLUMNS} FROM goal_contributions WHERE deleted_at IS NULL ${order}`,
        )
      : await db.getAllAsync<GoalContributionRow>(
          `SELECT ${GOAL_CONTRIBUTION_COLUMNS} FROM goal_contributions
           WHERE goal_id = ? AND deleted_at IS NULL ${order}`,
          [goalId],
        );
  return rows.map(toGoalContribution);
}

/**
 * BR-60, BR-61, BR-63, BR-124, EC-21: góp/rút nguyên tử.
 * Rút quá số đã góp → `ERR_GOAL_OVERWITHDRAW`. Đạt mục tiêu → `ACHIEVED` (chúc mừng khi qua cooldown 30 ngày,
 * chỉ tại lần chuyển sang `ACHIEVED`); đang `ACHIEVED` mà rút xuống dưới mục tiêu → về `ACTIVE`.
 */
export async function contributeToGoal(
  input: ContributeInput,
  now: Date = new Date(),
  newId: () => string = randomUUID,
): Promise<ContributeResult> {
  if (!Number.isInteger(input.amount) || input.amount < 1 || input.amount > MAX_GOAL_AMOUNT) {
    throw invalid(`Số tiền phải là số nguyên VND từ 1 đến ${formatMoney(MAX_GOAL_AMOUNT)}.`);
  }
  if (input.direction !== 'DEPOSIT' && input.direction !== 'WITHDRAW') throw invalid('Loại giao dịch không hợp lệ.');
  assertDate(input.date, 'Ngày góp');
  const note = input.note === undefined ? '' : input.note.trim();
  if (note.length > MAX_NOTE_LENGTH) throw invalid(`Ghi chú tối đa ${MAX_NOTE_LENGTH} ký tự.`);

  const iso = now.toISOString();
  let result: ContributeResult | undefined;
  await runExclusiveTransaction(async () => {
    const db = getDb();
    const goal = await requireGoal(input.goalId);
    if (goal.status === 'CANCELLED') {
      throw new GoalStorageError('ERR_GOAL_CANCELLED', 'Mục tiêu đã huỷ, không thể góp hay rút.');
    }
    const currentSaved = await readSavedAmount(goal.id);
    if (input.direction === 'WITHDRAW' && input.amount > currentSaved) {
      throw new GoalStorageError('ERR_GOAL_OVERWITHDRAW', `Mục tiêu chỉ có ${formatMoney(currentSaved)}`);
    }

    const contribution: GoalContribution = {
      id: newId(),
      goalId: goal.id,
      amount: input.amount,
      date: input.date,
      direction: input.direction,
      ...(note === '' ? {} : { note }),
      createdAt: iso,
      deletedAt: null,
    };
    await insertContribution(contribution);

    const nextSaved = currentSaved + (input.direction === 'DEPOSIT' ? input.amount : -input.amount);
    let status = goal.status;
    let lastCelebratedAt = goal.lastCelebratedAt;
    let celebrated = false;
    if (nextSaved >= goal.targetAmount) {
      status = 'ACHIEVED';
      if (goal.status !== 'ACHIEVED' && shouldCelebrateAchievement(goal.lastCelebratedAt, iso)) {
        lastCelebratedAt = iso;
        celebrated = true;
      }
    } else if (goal.status === 'ACHIEVED') {
      status = 'ACTIVE';
    }

    await db.runAsync(
      'UPDATE savings_goals SET status = ?, last_celebrated_at = ?, updated_at = ? WHERE id = ?',
      [status, lastCelebratedAt, iso, goal.id],
    );
    result = { goal: await requireGoal(goal.id), contribution, celebrated };
  });
  return result as ContributeResult;
}

/**
 * AC7, mục 9.4: huỷ mục tiêu nguyên tử. Số đã góp > 0 được hoàn trả bằng một bản ghi `WITHDRAW`
 * (ngày `today`), rồi `status = 'CANCELLED'` và `reserve_monthly = 0`.
 */
export async function cancelGoal(
  id: string,
  today: string,
  now: Date = new Date(),
  newId: () => string = randomUUID,
): Promise<CancelResult> {
  assertDate(today, 'Ngày huỷ');
  const iso = now.toISOString();
  let result: CancelResult | undefined;
  await runExclusiveTransaction(async () => {
    const db = getDb();
    const goal = await requireGoal(id);
    if (goal.status === 'CANCELLED') throw new GoalStorageError('ERR_GOAL_CANCELLED', 'Mục tiêu đã được huỷ.');
    const refundAmount = await readSavedAmount(id);
    // Mỗi dòng goal_contributions bị CHECK amount <= MAX_GOAL_AMOUNT: chia nhỏ khoản hoàn trả.
    let remainingRefund = refundAmount;
    while (remainingRefund > 0) {
      const chunk = Math.min(remainingRefund, MAX_GOAL_AMOUNT);
      await insertContribution({
        id: newId(),
        goalId: id,
        amount: chunk,
        date: today,
        direction: 'WITHDRAW',
        note: CANCEL_REFUND_NOTE,
        createdAt: iso,
        deletedAt: null,
      });
      remainingRefund -= chunk;
    }
    await db.runAsync(
      "UPDATE savings_goals SET status = 'CANCELLED', reserve_monthly = 0, updated_at = ? WHERE id = ?",
      [iso, id],
    );
    result = { goal: await requireGoal(id), refundAmount };
  });
  return result as CancelResult;
}
