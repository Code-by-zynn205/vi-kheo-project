import type { Settlement, SplitExpense, SplitMember, SplitShare } from '@/types';

/** US15: hàm thuần chia tiền nhóm. Không đọc DB, không đọc giờ máy, không gọi expo. */

export const MIN_GROUP_MEMBERS = 2;
export const MAX_GROUP_MEMBERS = 20;

export type SplitSumMismatchCode = 'ERR_SPLIT_SUM_MISMATCH';

export interface SplitShareAmount {
  memberId: string;
  shareAmount: number;
}

export type PercentSharesResult =
  | { ok: true; shares: { memberId: string; shareAmount: number; percent: number }[] }
  | { ok: false; code: SplitSumMismatchCode; message: string };

export type ExactSharesResult = { ok: true } | { ok: false; code: SplitSumMismatchCode; message: string };

const ROUND_UNIT = 1000;
const PERCENT_TOLERANCE = 0.01;

const mismatch = (message: string): { ok: false; code: SplitSumMismatchCode; message: string } => ({
  ok: false,
  code: 'ERR_SPLIT_SUM_MISMATCH',
  message,
});

/** BR-80: làm tròn xuống 1.000đ; số tiền nhỏ hơn 1.000đ mỗi người thì chỉ lấy phần nguyên. */
function floorToUnit(amount: number, parts: number): number {
  const each = Math.floor(amount / parts);
  return amount < parts * ROUND_UNIT ? each : Math.floor(each / ROUND_UNIT) * ROUND_UNIT;
}

/** Người nhận phần dư: người trả nếu tham gia, ngược lại người đầu tiên trong danh sách. */
function remainderRecipient(memberIds: readonly string[], payerMemberId: string): string {
  return memberIds.includes(payerMemberId) ? payerMemberId : memberIds[0];
}

/**
 * BR-80 / EC-19: chia đều, mỗi người làm tròn xuống 1.000đ, phần dư dồn cho người trả.
 * Ví dụ `100_000 ÷ 3` (người trả `me`): hai bạn `33_000`, người trả `34_000`; tổng luôn bằng `totalAmount`.
 */
export function computeEqualShares(
  totalAmount: number,
  participantIds: readonly string[],
  payerMemberId: string,
): SplitShareAmount[] {
  const ids = [...new Set(participantIds)];
  if (ids.length === 0) return [];
  const base = floorToUnit(totalAmount, ids.length);
  const remainder = totalAmount - base * ids.length;
  const recipient = remainderRecipient(ids, payerMemberId);
  return ids.map((memberId) => ({ memberId, shareAmount: memberId === recipient ? base + remainder : base }));
}

/**
 * BR-81: tổng phần trăm phải bằng 100 (sai số <= 0.01, mỗi phần >= 0), nếu không báo `ERR_SPLIT_SUM_MISMATCH`.
 * Mỗi phần làm tròn xuống 1.000đ (khi `totalAmount >= 1000`), phần dư dồn cho người trả để tổng `=== totalAmount`.
 */
export function computePercentShares(
  totalAmount: number,
  entries: readonly { memberId: string; percent: number }[],
  payerMemberId: string,
): PercentSharesResult {
  if (!Number.isInteger(totalAmount) || totalAmount < 1) return mismatch('Số tiền khoản chung không hợp lệ.');
  if (entries.length === 0) return mismatch('Cần ít nhất một người tham gia.');
  if (entries.some((e) => !Number.isFinite(e.percent) || e.percent < 0)) {
    return mismatch('Phần trăm phải là số không âm.');
  }
  const sum = entries.reduce((acc, e) => acc + e.percent, 0);
  if (Math.abs(sum - 100) > PERCENT_TOLERANCE) return mismatch('Tổng phần trăm phải bằng 100%.');

  const unit = totalAmount >= ROUND_UNIT ? ROUND_UNIT : 1;
  const rounded = entries.map((e) => {
    // Chia theo `sum` (không phải 100) để tổng trước khi làm tròn <= totalAmount, nên phần dư không bao giờ âm
    // dù tổng phần trăm lệch trong dung sai. `+ 1e-9` chỉ triệt sai số số thực (vd. 0.1 + 0.2).
    const exact = Math.floor((totalAmount * e.percent) / sum + 1e-9);
    return { memberId: e.memberId, percent: e.percent, shareAmount: Math.floor(exact / unit) * unit };
  });
  let remainder = totalAmount - rounded.reduce((acc, r) => acc + r.shareAmount, 0);
  // Chốt chặn cuối: nếu sai số dấu phẩy động vẫn làm tràn, trừ phần vượt từ phần lớn nhất (mọi phần luôn >= 0).
  while (remainder < 0) {
    const largest = rounded.reduce((best, r) => (r.shareAmount > best.shareAmount ? r : best), rounded[0]);
    if (largest.shareAmount <= 0) break;
    const cut = Math.min(largest.shareAmount, -remainder);
    largest.shareAmount -= cut;
    remainder += cut;
  }
  const recipient = remainderRecipient(
    rounded.map((r) => r.memberId),
    payerMemberId,
  );
  const target = rounded.findIndex((r) => r.memberId === recipient);
  rounded[target].shareAmount += remainder;
  return { ok: true, shares: rounded };
}

/** BR-81: mọi phần là số nguyên >= 0 và tổng `=== totalAmount`; lệch báo `ERR_SPLIT_SUM_MISMATCH`. */
export function validateExactShares(
  totalAmount: number,
  entries: readonly SplitShareAmount[],
): ExactSharesResult {
  if (entries.some((e) => !Number.isInteger(e.shareAmount) || e.shareAmount < 0)) {
    return mismatch('Mỗi phần phải là số tiền nguyên không âm.');
  }
  const sum = entries.reduce((acc, e) => acc + e.shareAmount, 0);
  if (sum !== totalAmount) return mismatch('Tổng các phần phải bằng số tiền khoản chung.');
  return { ok: true };
}

export interface MemberBalance {
  memberId: string;
  displayName: string;
  isMe: boolean;
  balance: number; // > 0: được nhận; < 0: cần trả.
}

/**
 * BR-82: số dư từng thành viên. Chỉ tính khoản chung và thanh toán chưa xoá mềm.
 * Người trả `+amount`, mỗi phần chịu `−shareAmount`; thanh toán `from +amount`, `to −amount`. Tổng luôn = 0.
 */
export function computeMemberBalances(
  members: readonly SplitMember[],
  expenses: readonly SplitExpense[],
  shares: readonly SplitShare[],
  settlements: readonly Settlement[],
): MemberBalance[] {
  const balances = new Map<string, number>(members.map((m) => [m.id, 0]));
  const add = (memberId: string, delta: number) => {
    const current = balances.get(memberId);
    if (current !== undefined) balances.set(memberId, current + delta);
  };

  const activeExpenses = new Map(expenses.filter((e) => e.deletedAt === null).map((e) => [e.id, e]));
  for (const expense of activeExpenses.values()) add(expense.payerMemberId, expense.amount);
  for (const share of shares) {
    if (activeExpenses.has(share.expenseId)) add(share.memberId, -share.shareAmount);
  }
  for (const settlement of settlements) {
    if (settlement.deletedAt !== null) continue;
    add(settlement.fromMemberId, settlement.amount);
    add(settlement.toMemberId, -settlement.amount);
  }

  return members.map((m) => ({
    memberId: m.id,
    displayName: m.displayName,
    isMe: m.isMe,
    balance: balances.get(m.id) ?? 0,
  }));
}

export interface SettlementSuggestion {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amount: number;
}

/**
 * BR-83: tham lam, ghép con nợ lớn nhất với chủ nợ lớn nhất; mỗi lượt triệt tiêu ít nhất một người
 * nên tối đa `N − 1` lượt chuyển. Bằng tiền thì xếp theo `memberId` để kết quả ổn định.
 */
export function suggestSettlements(balances: readonly MemberBalance[]): SettlementSuggestion[] {
  const debtors = balances.filter((b) => b.balance < 0).map((b) => ({ ...b, left: -b.balance }));
  const creditors = balances.filter((b) => b.balance > 0).map((b) => ({ ...b, left: b.balance }));
  const byLargest = (a: { left: number; memberId: string }, b: { left: number; memberId: string }) =>
    b.left - a.left || (a.memberId < b.memberId ? -1 : a.memberId > b.memberId ? 1 : 0);

  const suggestions: SettlementSuggestion[] = [];
  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort(byLargest);
    creditors.sort(byLargest);
    const debtor = debtors[0];
    const creditor = creditors[0];
    const amount = Math.min(debtor.left, creditor.left);
    suggestions.push({
      fromMemberId: debtor.memberId,
      fromName: debtor.displayName,
      toMemberId: creditor.memberId,
      toName: creditor.displayName,
      amount,
    });
    debtor.left -= amount;
    creditor.left -= amount;
    if (debtor.left === 0) debtors.shift();
    if (creditor.left === 0) creditors.shift();
  }
  return suggestions;
}
