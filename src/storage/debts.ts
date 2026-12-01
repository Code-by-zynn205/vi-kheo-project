import { clampNote } from '@/logic/amountInput';
import {
  MAX_DEBT_AMOUNT,
  MAX_DEBT_NAME_LENGTH,
  MAX_DEBT_NOTE_LENGTH,
  computeStoredDebtStatus,
  validateDebtDates,
} from '@/logic/debt';
import type { Debt, DebtDirection, DebtPayment, DebtStatus, Transaction } from '@/types';
import { formatMoney } from '@/utils/formatMoney';
import { getDb } from './db';
import { runExclusiveTransaction, saveTransaction } from './transactions';

/**
 * US12: lớp lưu trữ vay mượn bạn bè (E14) và các lần trả (E15). Mọi thao tác ghi nhiều bảng chạy nguyên tử trong
 * `withTransactionAsync`. BR-72/73 (Q10): tạo khoản vay và ghi trả KHÔNG BAO GIỜ tạo `Transaction`; duy nhất
 * `forgiveDebt` có thể ghi 1 khoản chi `khac` (`source = 'DEBT'`) khi người dùng chủ động chọn (BR-75).
 */

// Nạp `expo-crypto` khi cần để nạp module này không kéo theo native module (bootstrap, test màn hình).
function randomUUID(): string {
  return (require('expo-crypto') as typeof import('expo-crypto')).randomUUID();
}

export type DebtErrorCode =
  | 'ERR_DEBT_INVALID'
  | 'ERR_DEBT_NOT_FOUND'
  | 'ERR_DEBT_OVERPAY'
  | 'ERR_DEBT_FORGIVEN'
  | 'ERR_DEBT_PRINCIPAL_BELOW_PAID';

/** `message` luôn là mã lỗi (vd. `Error('ERR_DEBT_OVERPAY')`); mô tả cho người dùng nằm ở `detail`. */
export class DebtStorageError extends Error {
  constructor(
    public readonly code: DebtErrorCode,
    public readonly detail?: string,
  ) {
    super(code);
    this.name = 'DebtStorageError';
  }
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const FORGIVE_NOTE_PREFIX = 'Xoá nợ ';

export interface DebtRow {
  id: string;
  direction: DebtDirection;
  counterparty_name: string;
  principal: number;
  start_date: string;
  due_date: string | null;
  note: string | null;
  affects_wallet: number;
  status: DebtStatus;
  forgive_transaction_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface DebtPaymentRow {
  id: string;
  debt_id: string;
  amount: number;
  date: string;
  note: string | null;
  created_at: string;
  deleted_at: string | null;
}

export const DEBT_COLUMNS =
  'id, direction, counterparty_name, principal, start_date, due_date, note, affects_wallet, status, ' +
  'forgive_transaction_id, created_at, updated_at, deleted_at';
export const DEBT_PAYMENT_COLUMNS = 'id, debt_id, amount, date, note, created_at, deleted_at';

export function toDebt(row: DebtRow): Debt {
  return {
    id: row.id,
    direction: row.direction,
    counterpartyName: row.counterparty_name,
    principal: row.principal,
    startDate: row.start_date,
    dueDate: row.due_date,
    ...(row.note === null ? {} : { note: row.note }),
    affectsWallet: row.affects_wallet === 1,
    status: row.status,
    forgiveTransactionId: row.forgive_transaction_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

export function toDebtPayment(row: DebtPaymentRow): DebtPayment {
  return {
    id: row.id,
    debtId: row.debt_id,
    amount: row.amount,
    date: row.date,
    ...(row.note === null ? {} : { note: row.note }),
    createdAt: row.created_at,
    deletedAt: row.deleted_at,
  };
}

export interface DebtInput {
  direction: DebtDirection;
  counterpartyName: string;
  principal: number;
  startDate: string;
  dueDate?: string | null;
  note?: string;
  affectsWallet?: boolean;
}

export type DebtPatch = Partial<Omit<DebtInput, 'direction'>>;

export interface DebtPaymentInput {
  debtId: string;
  amount: number;
  date: string;
  note?: string;
}

export interface ForgiveOptions {
  recordAsExpense?: boolean;
  date: string;
}

export interface DebtDeps {
  now?: Date;
  newId?: () => string;
}

function invalid(detail: string): DebtStorageError {
  return new DebtStorageError('ERR_DEBT_INVALID', detail);
}

function assertDate(value: unknown, label: string): asserts value is string {
  const parsed = typeof value === 'string' ? new Date(`${value}T00:00:00.000Z`) : null;
  // So khớp vòng tròn để loại ngày không tồn tại (vd. 2026-02-30).
  if (
    typeof value !== 'string' ||
    !DATE_PATTERN.test(value) ||
    parsed === null ||
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  ) {
    throw invalid(`${label} phải có dạng YYYY-MM-DD hợp lệ.`);
  }
}

function assertAmount(amount: number, label: string): void {
  if (!Number.isInteger(amount) || amount < 1 || amount > MAX_DEBT_AMOUNT) {
    throw invalid(`${label} phải là số nguyên VND từ 1 đến ${formatMoney(MAX_DEBT_AMOUNT)}.`);
  }
}

function normalizeName(name: string): string {
  const trimmed = typeof name === 'string' ? name.trim() : '';
  if (trimmed.length < 1 || trimmed.length > MAX_DEBT_NAME_LENGTH) {
    throw invalid(`Tên bạn phải từ 1 đến ${MAX_DEBT_NAME_LENGTH} ký tự.`);
  }
  return trimmed;
}

function normalizeNote(note: string | undefined | null): string | null {
  const trimmed = note === undefined || note === null ? '' : note.trim();
  if (trimmed.length > MAX_DEBT_NOTE_LENGTH) throw invalid(`Ghi chú tối đa ${MAX_DEBT_NOTE_LENGTH} ký tự.`);
  return trimmed === '' ? null : trimmed;
}

function assertDueDate(startDate: string, dueDate: string | null): void {
  if (dueDate !== null) assertDate(dueDate, 'Hạn trả');
  if (!validateDebtDates(startDate, dueDate).ok) throw invalid('Hạn trả không được trước ngày vay.');
}

async function readDebt(id: string): Promise<Debt | null> {
  const row = await getDb().getFirstAsync<DebtRow>(
    `SELECT ${DEBT_COLUMNS} FROM debts WHERE id = ? AND deleted_at IS NULL`,
    [id],
  );
  return row ? toDebt(row) : null;
}

async function requireDebt(id: string): Promise<Debt> {
  const debt = await readDebt(id);
  if (!debt) throw new DebtStorageError('ERR_DEBT_NOT_FOUND', 'Không tìm thấy khoản vay.');
  return debt;
}

async function readPaidAmount(debtId: string): Promise<number> {
  const row = await getDb().getFirstAsync<{ paid: number | null }>(
    'SELECT COALESCE(SUM(amount), 0) AS paid FROM debt_payments WHERE debt_id = ? AND deleted_at IS NULL',
    [debtId],
  );
  return row?.paid ?? 0;
}

export async function getDebt(id: string): Promise<Debt | null> {
  return readDebt(id);
}

export async function listDebts(options: { direction?: DebtDirection; includeDeleted?: boolean } = {}): Promise<Debt[]> {
  const where: string[] = [];
  const params: string[] = [];
  if (options.includeDeleted !== true) where.push('deleted_at IS NULL');
  if (options.direction !== undefined) {
    where.push('direction = ?');
    params.push(options.direction);
  }
  const rows = await getDb().getAllAsync<DebtRow>(
    `SELECT ${DEBT_COLUMNS} FROM debts ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY created_at DESC, rowid DESC`,
    params,
  );
  return rows.map(toDebt);
}

export async function listDebtPayments(
  debtId?: string,
  options: { includeDeleted?: boolean } = {},
): Promise<DebtPayment[]> {
  const where: string[] = [];
  const params: string[] = [];
  if (options.includeDeleted !== true) where.push('deleted_at IS NULL');
  if (debtId !== undefined) {
    where.push('debt_id = ?');
    params.push(debtId);
  }
  const rows = await getDb().getAllAsync<DebtPaymentRow>(
    `SELECT ${DEBT_PAYMENT_COLUMNS} FROM debt_payments ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY date DESC, created_at DESC, rowid DESC`,
    params,
  );
  return rows.map(toDebtPayment);
}

/** AC4 (BR-72/73, Q10): chỉ ghi `debts`; không tạo `Transaction` nào nên hạn mức ngày và báo cáo danh mục không đổi. */
export async function createDebt(input: DebtInput, deps: DebtDeps = {}): Promise<Debt> {
  const { now = new Date(), newId = randomUUID } = deps;
  if (input.direction !== 'I_OWE' && input.direction !== 'OWED_TO_ME') throw invalid('Chiều vay mượn không hợp lệ.');
  const counterpartyName = normalizeName(input.counterpartyName);
  assertAmount(input.principal, 'Số tiền gốc');
  assertDate(input.startDate, 'Ngày vay');
  const dueDate = input.dueDate ?? null;
  assertDueDate(input.startDate, dueDate);
  const note = normalizeNote(input.note);

  const iso = now.toISOString();
  const debt: Debt = {
    id: newId(),
    direction: input.direction,
    counterpartyName,
    principal: input.principal,
    startDate: input.startDate,
    dueDate,
    ...(note === null ? {} : { note }),
    affectsWallet: input.affectsWallet === true,
    status: 'OPEN',
    forgiveTransactionId: null,
    createdAt: iso,
    updatedAt: iso,
    deletedAt: null,
  };
  await getDb().runAsync(`INSERT INTO debts (${DEBT_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
    debt.id, debt.direction, debt.counterpartyName, debt.principal, debt.startDate, debt.dueDate, note,
    Number(debt.affectsWallet), debt.status, debt.forgiveTransactionId, debt.createdAt, debt.updatedAt, debt.deletedAt,
  ]);
  return debt;
}

/**
 * Sửa khoản vay (không sửa được khoản `FORGIVEN`). Chặn giảm `principal` xuống dưới số đã trả; đổi `principal`
 * thì tính lại `status` (vd. tăng gốc của khoản `SETTLED` → `PARTIALLY_PAID`).
 */
export async function updateDebt(id: string, patch: DebtPatch, deps: DebtDeps = {}): Promise<Debt> {
  const { now = new Date() } = deps;
  let result: Debt | undefined;
  await runExclusiveTransaction(async () => {
    const debt = await requireDebt(id);
    if (debt.status === 'FORGIVEN') throw new DebtStorageError('ERR_DEBT_FORGIVEN', 'Khoản vay đã xoá nợ, không thể sửa.');

    const counterpartyName = patch.counterpartyName === undefined ? debt.counterpartyName : normalizeName(patch.counterpartyName);
    const principal = patch.principal === undefined ? debt.principal : patch.principal;
    assertAmount(principal, 'Số tiền gốc');
    const startDate = patch.startDate === undefined ? debt.startDate : patch.startDate;
    assertDate(startDate, 'Ngày vay');
    const dueDate = patch.dueDate === undefined ? debt.dueDate : patch.dueDate;
    assertDueDate(startDate, dueDate);
    const note = patch.note === undefined ? (debt.note ?? null) : normalizeNote(patch.note);
    const affectsWallet = patch.affectsWallet === undefined ? debt.affectsWallet : patch.affectsWallet;

    const paid = await readPaidAmount(id);
    if (principal < paid) {
      throw new DebtStorageError(
        'ERR_DEBT_PRINCIPAL_BELOW_PAID',
        `Đã trả ${formatMoney(paid)}, số tiền gốc không được thấp hơn.`,
      );
    }
    const status = computeStoredDebtStatus(principal, paid, debt.status);

    await getDb().runAsync(
      `UPDATE debts SET counterparty_name = ?, principal = ?, start_date = ?, due_date = ?, note = ?,
         affects_wallet = ?, status = ?, updated_at = ? WHERE id = ?`,
      [counterpartyName, principal, startDate, dueDate, note, Number(affectsWallet), status, now.toISOString(), id],
    );
    result = await requireDebt(id);
  });
  return result as Debt;
}

/** Xoá mềm khoản vay cùng các lần trả của nó trong một transaction. Gọi lại là no-op. */
export async function deleteDebt(id: string, deps: DebtDeps = {}): Promise<void> {
  const iso = (deps.now ?? new Date()).toISOString();
  await runExclusiveTransaction(async () => {
    const db = getDb();
    const res = await db.runAsync('UPDATE debts SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL', [
      iso, iso, id,
    ]);
    if (res.changes === 0) return;
    await db.runAsync('UPDATE debt_payments SET deleted_at = ? WHERE debt_id = ? AND deleted_at IS NULL', [iso, id]);
  });
}

/**
 * BR-70, BR-71, BR-72/73 (AC1, AC2): ghi một lần trả nguyên tử. Đọc lại số đã trả trong cùng transaction nên hai lần
 * ghi chồng nhau không vượt quá số còn nợ; vượt → `ERR_DEBT_OVERPAY`. Khoản `FORGIVEN` coi như còn 0đ.
 * KHÔNG tạo `Transaction`.
 */
export async function addDebtPayment(
  input: DebtPaymentInput,
  deps: DebtDeps = {},
): Promise<{ payment: DebtPayment; debt: Debt }> {
  const { now = new Date(), newId = randomUUID } = deps;
  assertAmount(input.amount, 'Số tiền trả');
  assertDate(input.date, 'Ngày trả');
  const note = normalizeNote(input.note);
  const iso = now.toISOString();

  let result: { payment: DebtPayment; debt: Debt } | undefined;
  await runExclusiveTransaction(async () => {
    const db = getDb();
    const debt = await requireDebt(input.debtId);
    const paid = await readPaidAmount(debt.id);
    const remaining = debt.status === 'FORGIVEN' ? 0 : Math.max(0, debt.principal - paid);
    if (input.amount > remaining) {
      throw new DebtStorageError('ERR_DEBT_OVERPAY', `Chỉ còn nợ ${formatMoney(remaining)}`);
    }

    const payment: DebtPayment = {
      id: newId(),
      debtId: debt.id,
      amount: input.amount,
      date: input.date,
      ...(note === null ? {} : { note }),
      createdAt: iso,
      deletedAt: null,
    };
    await db.runAsync(`INSERT INTO debt_payments (${DEBT_PAYMENT_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?)`, [
      payment.id, payment.debtId, payment.amount, payment.date, note, payment.createdAt, payment.deletedAt,
    ]);
    const status = computeStoredDebtStatus(debt.principal, paid + input.amount, debt.status);
    await db.runAsync('UPDATE debts SET status = ?, updated_at = ? WHERE id = ?', [status, iso, debt.id]);
    result = { payment, debt: await requireDebt(debt.id) };
  });
  return result as { payment: DebtPayment; debt: Debt };
}

/**
 * EC-20 (AC3): xoá mềm một lần trả, tính lại tổng đã trả và đảo trạng thái (`SETTLED → PARTIALLY_PAID` / `OPEN`)
 * trong cùng transaction. Lần trả đã xoá thì no-op.
 */
export async function deleteDebtPayment(paymentId: string, deps: DebtDeps = {}): Promise<Debt> {
  const iso = (deps.now ?? new Date()).toISOString();
  let result: Debt | undefined;
  await runExclusiveTransaction(async () => {
    const db = getDb();
    const row = await db.getFirstAsync<DebtPaymentRow>(
      `SELECT ${DEBT_PAYMENT_COLUMNS} FROM debt_payments WHERE id = ?`,
      [paymentId],
    );
    if (!row) throw new DebtStorageError('ERR_DEBT_NOT_FOUND', 'Không tìm thấy lần trả.');
    const debt = await requireDebt(row.debt_id);
    if (row.deleted_at !== null) {
      result = debt;
      return;
    }
    await db.runAsync('UPDATE debt_payments SET deleted_at = ? WHERE id = ?', [iso, paymentId]);
    const paid = await readPaidAmount(debt.id);
    const status = computeStoredDebtStatus(debt.principal, paid, debt.status);
    await db.runAsync('UPDATE debts SET status = ?, updated_at = ? WHERE id = ?', [status, iso, debt.id]);
    result = await requireDebt(debt.id);
  });
  return result as Debt;
}

/**
 * BR-75 (AC6): xoá nợ → `FORGIVEN`. Chỉ khi `OWED_TO_ME` + `recordAsExpense` + còn nợ > 0 mới tạo đúng 1 khoản chi
 * `khac` (`source = 'DEBT'`, số tiền = phần còn lại) trong cùng transaction. Khoản đã `SETTLED` / `FORGIVEN` là no-op.
 */
export async function forgiveDebt(
  debtId: string,
  options: ForgiveOptions,
  deps: DebtDeps = {},
): Promise<{ debt: Debt; transaction: Transaction | null }> {
  const { now = new Date(), newId = randomUUID } = deps;
  assertDate(options.date, 'Ngày ghi nhận');
  const iso = now.toISOString();

  let result: { debt: Debt; transaction: Transaction | null } | undefined;
  await runExclusiveTransaction(async () => {
    const db = getDb();
    const debt = await requireDebt(debtId);
    const paid = await readPaidAmount(debt.id);
    const remaining = Math.max(0, debt.principal - paid);
    if (debt.status === 'SETTLED' || debt.status === 'FORGIVEN' || remaining === 0) {
      result = { debt, transaction: null };
      return;
    }

    let transaction: Transaction | null = null;
    if (debt.direction === 'OWED_TO_ME' && options.recordAsExpense === true) {
      transaction = {
        id: newId(),
        type: 'EXPENSE',
        amount: remaining,
        categoryId: 'khac',
        note: clampNote(`${FORGIVE_NOTE_PREFIX}${debt.counterpartyName}`),
        date: options.date,
        createdAt: iso,
        updatedAt: iso,
        deletedAt: null,
        source: 'DEBT',
      };
      await saveTransaction(transaction);
    }
    await db.runAsync(
      "UPDATE debts SET status = 'FORGIVEN', forgive_transaction_id = ?, updated_at = ? WHERE id = ?",
      [transaction?.id ?? null, iso, debt.id],
    );
    result = { debt: await requireDebt(debt.id), transaction };
  });
  return result as { debt: Debt; transaction: Transaction | null };
}
