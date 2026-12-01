import {
  computeMemberBalances,
  suggestSettlements,
  validateExactShares,
  MAX_GROUP_MEMBERS,
  MIN_GROUP_MEMBERS,
  type MemberBalance,
  type SettlementSuggestion,
} from '@/logic/splitGroup';
import type {
  CategoryId,
  Settlement,
  SplitExpense,
  SplitGroup,
  SplitGroupStatus,
  SplitMember,
  SplitMethod,
  SplitShare,
  Transaction,
} from '@/types';
import { getDb } from './db';
import { runExclusiveTransaction, saveTransaction } from './transactions';

/**
 * US15: lớp lưu trữ chia tiền nhóm (E16, E17, E18).
 * Mã lỗi: `ERR_GROUP_INVALID`, `ERR_GROUP_NOT_FOUND`, `ERR_SPLIT_SUM_MISMATCH`, `ERR_SETTLEMENT_INVALID`.
 */

// Nạp `expo-crypto` khi cần để nạp module này không kéo theo native module (bootstrap, test màn hình).
function randomUUID(): string {
  return (require('expo-crypto') as typeof import('expo-crypto')).randomUUID();
}

export type SplitGroupErrorCode =
  | 'ERR_GROUP_INVALID'
  | 'ERR_GROUP_NOT_FOUND'
  | 'ERR_SPLIT_SUM_MISMATCH'
  | 'ERR_SETTLEMENT_INVALID';

export class SplitGroupError extends Error {
  constructor(
    public readonly code: SplitGroupErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'SplitGroupError';
  }
}

const MAX_AMOUNT = 99_999_999;
const MAX_GROUP_NAME = 40;
const MAX_MEMBER_NAME = 30;
const MAX_NOTE = 100;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES: readonly SplitGroupStatus[] = ['ACTIVE', 'ARCHIVED'];
const METHODS: readonly SplitMethod[] = ['EQUAL', 'EXACT', 'PERCENT'];
const CATEGORY_IDS: readonly CategoryId[] = ['an_uong', 'di_chuyen', 'nha_tro', 'hoc_tap', 'mua_sam', 'khac'];

export interface SplitGroupRow {
  id: string;
  name: string;
  status: SplitGroupStatus;
  created_at: string;
  updated_at: string;
}

export interface SplitMemberRow {
  id: string;
  group_id: string;
  display_name: string;
  is_me: number;
  created_at: string;
}

export interface SplitExpenseRow {
  id: string;
  group_id: string;
  payer_member_id: string;
  amount: number;
  note: string | null;
  category_id: CategoryId;
  split_method: SplitMethod;
  date: string;
  my_transaction_id: string | null;
  created_at: string;
  deleted_at: string | null;
}

export interface SplitShareRow {
  id: string;
  expense_id: string;
  member_id: string;
  share_amount: number;
  percent: number | null;
}

export interface SettlementRow {
  id: string;
  group_id: string;
  from_member_id: string;
  to_member_id: string;
  amount: number;
  date: string;
  note: string | null;
  created_at: string;
  deleted_at: string | null;
}

export const SPLIT_GROUP_COLUMNS = 'id, name, status, created_at, updated_at';
export const SPLIT_MEMBER_COLUMNS = 'id, group_id, display_name, is_me, created_at';
export const SPLIT_EXPENSE_COLUMNS =
  'id, group_id, payer_member_id, amount, note, category_id, split_method, date, my_transaction_id, created_at, deleted_at';
export const SPLIT_SHARE_COLUMNS = 'id, expense_id, member_id, share_amount, percent';
export const SETTLEMENT_COLUMNS =
  'id, group_id, from_member_id, to_member_id, amount, date, note, created_at, deleted_at';

export function toSplitGroup(row: SplitGroupRow): SplitGroup {
  return { id: row.id, name: row.name, status: row.status, createdAt: row.created_at, updatedAt: row.updated_at };
}

export function toSplitMember(row: SplitMemberRow): SplitMember {
  return {
    id: row.id,
    groupId: row.group_id,
    displayName: row.display_name,
    isMe: row.is_me === 1,
    createdAt: row.created_at,
  };
}

export function toSplitExpense(row: SplitExpenseRow): SplitExpense {
  return {
    id: row.id,
    groupId: row.group_id,
    payerMemberId: row.payer_member_id,
    amount: row.amount,
    ...(row.note === null ? {} : { note: row.note }),
    categoryId: row.category_id,
    splitMethod: row.split_method,
    date: row.date,
    myTransactionId: row.my_transaction_id,
    createdAt: row.created_at,
    deletedAt: row.deleted_at,
  };
}

export function toSplitShare(row: SplitShareRow): SplitShare {
  return {
    id: row.id,
    expenseId: row.expense_id,
    memberId: row.member_id,
    shareAmount: row.share_amount,
    ...(row.percent === null ? {} : { percent: row.percent }),
  };
}

export function toSettlement(row: SettlementRow): Settlement {
  return {
    id: row.id,
    groupId: row.group_id,
    fromMemberId: row.from_member_id,
    toMemberId: row.to_member_id,
    amount: row.amount,
    ...(row.note === null ? {} : { note: row.note }),
    date: row.date,
    createdAt: row.created_at,
    deletedAt: row.deleted_at,
  };
}

function isValidDate(value: string): boolean {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  // So khớp vòng tròn để loại ngày không tồn tại (vd. 2026-02-30).
  return DATE_PATTERN.test(value) && !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

const isMoney = (value: number): boolean => Number.isInteger(value) && value >= 1 && value <= MAX_AMOUNT;

/** Trim ghi chú; rỗng → `undefined`; quá 100 ký tự → ném lỗi với `code`. */
function normalizeNote(note: string | undefined, code: SplitGroupErrorCode): string | undefined {
  const trimmed = note?.trim() ?? '';
  if (trimmed.length > MAX_NOTE) throw new SplitGroupError(code, 'Ghi chú tối đa 100 ký tự.');
  return trimmed === '' ? undefined : trimmed;
}

async function loadGroup(groupId: string): Promise<SplitGroup> {
  const row = await getDb().getFirstAsync<SplitGroupRow>(
    `SELECT ${SPLIT_GROUP_COLUMNS} FROM split_groups WHERE id = ?`,
    [groupId],
  );
  if (!row) throw new SplitGroupError('ERR_GROUP_NOT_FOUND', 'Không tìm thấy nhóm.');
  return toSplitGroup(row);
}

async function loadMembers(groupId: string): Promise<SplitMember[]> {
  const rows = await getDb().getAllAsync<SplitMemberRow>(
    `SELECT ${SPLIT_MEMBER_COLUMNS} FROM split_members WHERE group_id = ? ORDER BY created_at ASC, rowid ASC`,
    [groupId],
  );
  return rows.map(toSplitMember);
}

export interface CreateSplitGroupInput {
  name: string;
  members: readonly { displayName: string; isMe: boolean }[];
}

/** AC1: tên 1–40, 2..20 thành viên (tên 1–30), đúng 1 người `isMe`; ghi nguyên tử nhóm + thành viên. */
export async function createSplitGroup(
  input: CreateSplitGroupInput,
  now: Date = new Date(),
  newId: () => string = randomUUID,
): Promise<{ group: SplitGroup; members: SplitMember[] }> {
  const name = input.name.trim();
  if (name.length < 1 || name.length > MAX_GROUP_NAME) {
    throw new SplitGroupError('ERR_GROUP_INVALID', 'Tên nhóm phải từ 1 đến 40 ký tự.');
  }
  if (input.members.length < MIN_GROUP_MEMBERS || input.members.length > MAX_GROUP_MEMBERS) {
    throw new SplitGroupError('ERR_GROUP_INVALID', 'Nhóm cần từ 2 đến 20 thành viên.');
  }
  if (input.members.filter((m) => m.isMe).length !== 1) {
    throw new SplitGroupError('ERR_GROUP_INVALID', 'Nhóm cần đúng 1 thành viên là bạn.');
  }
  const names = input.members.map((m) => m.displayName.trim());
  if (names.some((n) => n.length < 1 || n.length > MAX_MEMBER_NAME)) {
    throw new SplitGroupError('ERR_GROUP_INVALID', 'Tên thành viên phải từ 1 đến 30 ký tự.');
  }

  const iso = now.toISOString();
  const group: SplitGroup = { id: newId(), name, status: 'ACTIVE', createdAt: iso, updatedAt: iso };
  const members: SplitMember[] = input.members.map((m, index) => ({
    id: newId(),
    groupId: group.id,
    displayName: names[index],
    isMe: m.isMe,
    createdAt: iso,
  }));

  const db = getDb();
  await runExclusiveTransaction(async () => {
    await db.runAsync(`INSERT INTO split_groups (${SPLIT_GROUP_COLUMNS}) VALUES (?, ?, ?, ?, ?)`, [
      group.id, group.name, group.status, group.createdAt, group.updatedAt,
    ]);
    for (const member of members) {
      await db.runAsync(`INSERT INTO split_members (${SPLIT_MEMBER_COLUMNS}) VALUES (?, ?, ?, ?, ?)`, [
        member.id, member.groupId, member.displayName, Number(member.isMe), member.createdAt,
      ]);
    }
  });
  return { group, members };
}

export interface SplitGroupSummary {
  group: SplitGroup;
  members: SplitMember[];
  /** Số dư của mình trong nhóm (BR-82); > 0 được nhận, < 0 cần trả. */
  myBalance: number;
}

export interface SplitGroupDetail {
  group: SplitGroup;
  members: SplitMember[];
  /** Khoản chung chưa xoá mềm, mới nhất trước. */
  expenses: SplitExpense[];
  shares: SplitShare[];
  /** Thanh toán chưa xoá mềm, mới nhất trước. */
  settlements: Settlement[];
  balances: MemberBalance[];
  suggestions: SettlementSuggestion[];
}

/** Chi tiết nhóm: khoản chung, thanh toán, số dư từng người (BR-82) và gợi ý thanh toán (BR-83). */
export async function getSplitGroupDetail(groupId: string): Promise<SplitGroupDetail> {
  const db = getDb();
  const group = await loadGroup(groupId);
  const members = await loadMembers(groupId);
  const expenseRows = await db.getAllAsync<SplitExpenseRow>(
    `SELECT ${SPLIT_EXPENSE_COLUMNS} FROM split_expenses
     WHERE group_id = ? AND deleted_at IS NULL ORDER BY date DESC, created_at DESC, rowid DESC`,
    [groupId],
  );
  const shareRows = await db.getAllAsync<SplitShareRow>(
    `SELECT ${SPLIT_SHARE_COLUMNS} FROM split_shares
     WHERE expense_id IN (SELECT id FROM split_expenses WHERE group_id = ? AND deleted_at IS NULL)
     ORDER BY rowid ASC`,
    [groupId],
  );
  const settlementRows = await db.getAllAsync<SettlementRow>(
    `SELECT ${SETTLEMENT_COLUMNS} FROM settlements
     WHERE group_id = ? AND deleted_at IS NULL ORDER BY date DESC, created_at DESC, rowid DESC`,
    [groupId],
  );

  const expenses = expenseRows.map(toSplitExpense);
  const shares = shareRows.map(toSplitShare);
  const settlements = settlementRows.map(toSettlement);
  const balances = computeMemberBalances(members, expenses, shares, settlements);
  return { group, members, expenses, shares, settlements, balances, suggestions: suggestSettlements(balances) };
}

/** Danh sách nhóm (ACTIVE trước, mới nhất trước) kèm thành viên và số dư của mình. */
export async function listSplitGroups(): Promise<SplitGroupSummary[]> {
  const rows = await getDb().getAllAsync<SplitGroupRow>(
    `SELECT ${SPLIT_GROUP_COLUMNS} FROM split_groups
     ORDER BY CASE status WHEN 'ACTIVE' THEN 0 ELSE 1 END, created_at DESC, rowid DESC`,
  );
  const summaries: SplitGroupSummary[] = [];
  for (const row of rows) {
    const detail = await getSplitGroupDetail(row.id);
    const mine = detail.balances.find((b) => b.isMe);
    summaries.push({ group: detail.group, members: detail.members, myBalance: mine?.balance ?? 0 });
  }
  return summaries;
}

export async function setSplitGroupStatus(
  groupId: string,
  status: SplitGroupStatus,
  now: Date = new Date(),
): Promise<SplitGroup> {
  if (!STATUSES.includes(status)) throw new SplitGroupError('ERR_GROUP_INVALID', 'Trạng thái nhóm không hợp lệ.');
  await loadGroup(groupId);
  await getDb().runAsync('UPDATE split_groups SET status = ?, updated_at = ? WHERE id = ?', [
    status,
    now.toISOString(),
    groupId,
  ]);
  return loadGroup(groupId);
}

export interface SharedExpenseInput {
  groupId: string;
  payerMemberId: string;
  amount: number;
  note?: string;
  categoryId?: CategoryId;
  splitMethod: SplitMethod;
  date: string;
  shares: readonly { memberId: string; shareAmount: number; percent?: number | null }[];
  /** BR-84: ghi phần của mình (và chỉ phần của mình) thành một giao dịch cá nhân. */
  recordMyExpense: boolean;
}

/**
 * AC4, BR-84: ghi nguyên tử khoản chung + các phần + (tuỳ chọn) đúng 1 giao dịch cá nhân bằng phần của mình.
 * Phần trả hộ bạn KHÔNG bao giờ vào `transactions`, nên không trừ hạn mức ngày.
 */
export async function addSharedExpense(
  input: SharedExpenseInput,
  now: Date = new Date(),
  newId: () => string = randomUUID,
): Promise<{ expense: SplitExpense; shares: SplitShare[]; myTransaction: Transaction | null }> {
  if (!isMoney(input.amount)) throw new SplitGroupError('ERR_GROUP_INVALID', 'Số tiền phải từ 1 đến 99.999.999.');
  if (!METHODS.includes(input.splitMethod)) throw new SplitGroupError('ERR_GROUP_INVALID', 'Cách chia không hợp lệ.');
  if (!isValidDate(input.date)) throw new SplitGroupError('ERR_GROUP_INVALID', 'Ngày phải có dạng YYYY-MM-DD hợp lệ.');
  const categoryId = input.categoryId ?? 'khac';
  if (!CATEGORY_IDS.includes(categoryId)) throw new SplitGroupError('ERR_GROUP_INVALID', 'Danh mục không hợp lệ.');
  const note = normalizeNote(input.note, 'ERR_GROUP_INVALID');

  const sum = validateExactShares(input.amount, input.shares);
  if (!sum.ok) throw new SplitGroupError(sum.code, sum.message);

  const db = getDb();
  const iso = now.toISOString();
  const out: { result?: { expense: SplitExpense; shares: SplitShare[]; myTransaction: Transaction | null } } = {};

  await runExclusiveTransaction(async () => {
    const group = await loadGroup(input.groupId);
    const members = await loadMembers(input.groupId);
    const memberIds = new Set(members.map((m) => m.id));
    const shareMemberIds = input.shares.map((s) => s.memberId);
    if (!memberIds.has(input.payerMemberId)) {
      throw new SplitGroupError('ERR_GROUP_INVALID', 'Người trả không thuộc nhóm.');
    }
    if (shareMemberIds.some((id) => !memberIds.has(id)) || new Set(shareMemberIds).size !== shareMemberIds.length) {
      throw new SplitGroupError('ERR_GROUP_INVALID', 'Danh sách phần chia không hợp lệ.');
    }

    const me = members.find((m) => m.isMe);
    const myShare = me ? input.shares.find((s) => s.memberId === me.id) : undefined;
    let myTransaction: Transaction | null = null;
    if (input.recordMyExpense && myShare && myShare.shareAmount > 0) {
      myTransaction = {
        id: newId(),
        type: 'EXPENSE',
        amount: myShare.shareAmount,
        categoryId,
        note: note ?? group.name,
        date: input.date,
        createdAt: iso,
        updatedAt: iso,
        deletedAt: null,
        source: 'SPLIT',
      };
      await saveTransaction(myTransaction);
    }

    const expense: SplitExpense = {
      id: newId(),
      groupId: group.id,
      payerMemberId: input.payerMemberId,
      amount: input.amount,
      ...(note === undefined ? {} : { note }),
      categoryId,
      splitMethod: input.splitMethod,
      date: input.date,
      myTransactionId: myTransaction?.id ?? null,
      createdAt: iso,
      deletedAt: null,
    };
    await db.runAsync(`INSERT INTO split_expenses (${SPLIT_EXPENSE_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
      expense.id, expense.groupId, expense.payerMemberId, expense.amount, note ?? null, expense.categoryId,
      expense.splitMethod, expense.date, expense.myTransactionId, expense.createdAt, null,
    ]);

    const shares: SplitShare[] = [];
    for (const s of input.shares) {
      const share: SplitShare = {
        id: newId(),
        expenseId: expense.id,
        memberId: s.memberId,
        shareAmount: s.shareAmount,
        ...(s.percent === undefined || s.percent === null ? {} : { percent: s.percent }),
      };
      await db.runAsync(`INSERT INTO split_shares (${SPLIT_SHARE_COLUMNS}) VALUES (?, ?, ?, ?, ?)`, [
        share.id, share.expenseId, share.memberId, share.shareAmount, share.percent ?? null,
      ]);
      shares.push(share);
    }
    out.result = { expense, shares, myTransaction };
  });

  if (!out.result) throw new Error('Không ghi được khoản chung.');
  return out.result;
}

export interface SettlementInput {
  groupId: string;
  fromMemberId: string;
  toMemberId: string;
  amount: number;
  date: string;
  note?: string;
}

/** AC6: chỉ ghi bảng `settlements`; KHÔNG tạo khoản thu/chi cá nhân giả. */
export async function recordSettlement(
  input: SettlementInput,
  now: Date = new Date(),
  newId: () => string = randomUUID,
): Promise<Settlement> {
  if (input.fromMemberId === input.toMemberId) {
    throw new SplitGroupError('ERR_SETTLEMENT_INVALID', 'Người trả và người nhận phải khác nhau.');
  }
  if (!isMoney(input.amount)) {
    throw new SplitGroupError('ERR_SETTLEMENT_INVALID', 'Số tiền phải từ 1 đến 99.999.999.');
  }
  if (!isValidDate(input.date)) {
    throw new SplitGroupError('ERR_SETTLEMENT_INVALID', 'Ngày phải có dạng YYYY-MM-DD hợp lệ.');
  }
  const note = normalizeNote(input.note, 'ERR_SETTLEMENT_INVALID');

  await loadGroup(input.groupId);
  const memberIds = new Set((await loadMembers(input.groupId)).map((m) => m.id));
  if (!memberIds.has(input.fromMemberId) || !memberIds.has(input.toMemberId)) {
    throw new SplitGroupError('ERR_SETTLEMENT_INVALID', 'Người trả hoặc người nhận không thuộc nhóm.');
  }

  const settlement: Settlement = {
    id: newId(),
    groupId: input.groupId,
    fromMemberId: input.fromMemberId,
    toMemberId: input.toMemberId,
    amount: input.amount,
    ...(note === undefined ? {} : { note }),
    date: input.date,
    createdAt: now.toISOString(),
    deletedAt: null,
  };
  await getDb().runAsync(`INSERT INTO settlements (${SETTLEMENT_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
    settlement.id, settlement.groupId, settlement.fromMemberId, settlement.toMemberId, settlement.amount,
    settlement.date, note ?? null, settlement.createdAt, null,
  ]);
  return settlement;
}
