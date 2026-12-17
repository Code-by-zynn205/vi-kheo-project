import { MAX_CATEGORY_NAME_LENGTH } from '@/logic/categories';
import { MAX_ALERT_AT_PERCENT, MIN_ALERT_AT_PERCENT, validateCategoryBudgetAmount } from '@/logic/categoryBudget';
import { MAX_TAG_LENGTH, isTagColorKey } from '@/logic/tagSearch';
import { DEFAULT_WALLET_ID, MAX_WALLET_AMOUNT, MAX_WALLET_NAME_LENGTH, isWalletType } from '@/logic/wallets';
import type {
  Category,
  CategoryBudget,
  Debt,
  DebtPayment,
  GoalContribution,
  MonthlyBudget,
  RecurringOccurrence,
  RecurringRule,
  SavingsGoal,
  Settings,
  Settlement,
  SplitExpense,
  SplitGroup,
  SplitMember,
  SplitShare,
  Tag,
  Transaction,
  TransactionSplit,
  TransactionTagLink,
  Wallet,
} from '@/types';

/** US10: hàm thuần cho sao lưu/khôi phục. Không đọc DB, không đọc giờ máy, không gọi expo. */

export const BACKUP_APP_ID = 'vi-kheo';

export type BackupErrorCode = 'ERR_IMPORT_NEWER_SCHEMA' | 'ERR_IMPORT_INVALID_FILE';

/** BR-128: không có `installId` hay thông tin định danh. */
export interface BackupData {
  transactions: Transaction[];
  monthlyBudgets: MonthlyBudget[];
  settings: Settings;
  appMeta: { firstOpenDate: string };
  /** US24: tuỳ chọn; file `schemaVersion <= 4` không có hai mảng này vẫn hợp lệ. */
  tags?: Tag[];
  transactionTags?: TransactionTagLink[];
  /** US09a: tuỳ chọn để file sao lưu cũ (schemaVersion <= 3) vẫn hợp lệ. */
  recurringRules?: RecurringRule[];
  recurringOccurrences?: RecurringOccurrence[];
  /** US11: tuỳ chọn, chỉ xuất khi có dữ liệu; file `schemaVersion <= 5` không có hai mảng này vẫn hợp lệ. */
  savingsGoals?: SavingsGoal[];
  goalContributions?: GoalContribution[];
  /** US22b: tuỳ chọn, chỉ xuất khi có phần chia; file `schemaVersion <= 6` không có mảng này vẫn hợp lệ. */
  transactionSplits?: TransactionSplit[];
  /** US15: tuỳ chọn, chỉ xuất khi có dữ liệu để file/checksum `schemaVersion <= 7` không đổi. */
  splitGroups?: SplitGroup[];
  splitMembers?: SplitMember[];
  splitExpenses?: SplitExpense[];
  splitShares?: SplitShare[];
  settlements?: Settlement[];
  /** US23: tuỳ chọn, chỉ xuất khi khác 7 bản seed nguyên bản để file/checksum `schemaVersion <= 8` không đổi. */
  categories?: Category[];
  /** US14: tuỳ chọn, chỉ xuất khi có hạn mức danh mục. */
  categoryBudgets?: CategoryBudget[];
  /** US12: tuỳ chọn, chỉ xuất khi có dữ liệu để file/checksum `schemaVersion <= 9` không đổi. */
  debts?: Debt[];
  debtPayments?: DebtPayment[];
  /** US13a: tuỳ chọn, chỉ xuất khi khác đúng 1 ví seed `'wallet_default'` để file/checksum `schemaVersion <= 11` không đổi. */
  wallets?: Wallet[];
}

export interface BackupPayload {
  app: typeof BACKUP_APP_ID;
  schemaVersion: number;
  exportedAt: string;
  checksum: string;
  data: BackupData;
}

export type ParseBackupResult =
  | { ok: true; payload: BackupPayload }
  | { ok: false; code: BackupErrorCode };

const MAX_AMOUNT = 99_999_999;
const MAX_NOTE_LENGTH = 100;
// US13a/US13b: giao dịch có đủ 5 loại; quy tắc định kỳ vẫn chỉ EXPENSE / INCOME.
const TRANSACTION_TYPES: readonly string[] = ['EXPENSE', 'INCOME', 'TRANSFER_OUT', 'TRANSFER_IN', 'ADJUSTMENT'];
const RULE_TYPES: readonly string[] = ['EXPENSE', 'INCOME'];
const WALLET_STATUSES: readonly string[] = ['ACTIVE', 'ARCHIVED'];
const BUDGET_SOURCES: readonly string[] = ['MANUAL', 'COPIED_FROM_PREVIOUS'];
const TRANSACTION_SOURCES: readonly string[] = ['MANUAL', 'RECURRING', 'SPLIT', 'DEBT'];
const DEBT_DIRECTIONS: readonly string[] = ['I_OWE', 'OWED_TO_ME'];
const DEBT_STATUSES: readonly string[] = ['OPEN', 'PARTIALLY_PAID', 'SETTLED', 'FORGIVEN'];
const SPLIT_GROUP_STATUSES: readonly string[] = ['ACTIVE', 'ARCHIVED'];
const SPLIT_METHODS: readonly string[] = ['EXACT', 'EQUAL', 'PERCENT'];
const FREQUENCIES: readonly string[] = ['DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY', 'YEARLY'];
const POSTING_MODES: readonly string[] = ['CONFIRM', 'AUTO'];
const RULE_STATUSES: readonly string[] = ['ACTIVE', 'PAUSED', 'ENDED'];
const OCCURRENCE_STATUSES: readonly string[] = ['PENDING', 'POSTED', 'SKIPPED'];
const GOAL_STATUSES: readonly string[] = ['ACTIVE', 'ACHIEVED', 'CANCELLED'];
const GOAL_DIRECTIONS: readonly string[] = ['DEPOSIT', 'WITHDRAW'];
const MIN_GOAL_AMOUNT = 10_000;
const MAX_GOAL_AMOUNT = 999_999_999;
const MAX_GOAL_NAME_LENGTH = 40;

/** `date` dạng `YYYYMMDD` hoặc `YYYY-MM-DD` → `vi-kheo-YYYYMMDD.<ext>`. */
export function buildBackupFileName(date: string, ext: 'json' | 'csv'): string {
  return `${BACKUP_APP_ID}-${date.replace(/-/g, '')}.${ext}`;
}

function pickTransaction(t: Transaction) {
  return {
    id: t.id,
    type: t.type,
    amount: t.amount,
    categoryId: t.categoryId ?? null,
    note: t.note ?? null,
    date: t.date,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
    deletedAt: t.deletedAt ?? null,
    // US09a: chỉ ghi khi khác mặc định để checksum của dữ liệu cũ không đổi.
    ...(t.source === 'RECURRING' || t.source === 'SPLIT' || t.source === 'DEBT' ? { source: t.source } : {}),
    ...(t.recurringOccurrenceId ? { recurringOccurrenceId: t.recurringOccurrenceId } : {}),
    // US22: chỉ ghi khi khác mặc định để checksum của file <= v5 không đổi.
    ...(t.excludeFromReport === true ? { excludeFromReport: true } : {}),
    ...(t.budgetMonth ? { budgetMonth: t.budgetMonth } : {}),
    ...(t.hasSplits === true ? { hasSplits: true } : {}),
    // US13a/US13b: chỉ ghi khi khác mặc định ('wallet_default' / null) để checksum của file <= v11 không đổi.
    ...(t.walletId && t.walletId !== DEFAULT_WALLET_ID ? { walletId: t.walletId } : {}),
    ...(t.transferPeerId ? { transferPeerId: t.transferPeerId } : {}),
    ...(t.signedDelta === null || t.signedDelta === undefined ? {} : { signedDelta: t.signedDelta }),
  };
}

function pickWallet(w: Wallet) {
  return {
    id: w.id,
    name: w.name,
    normalizedName: w.normalizedName,
    type: w.type,
    openingBalance: w.openingBalance,
    includeInBudget: w.includeInBudget,
    status: w.status,
    sortOrder: w.sortOrder,
    createdAt: w.createdAt,
    updatedAt: w.updatedAt,
  };
}

function pickSplit(s: TransactionSplit) {
  return {
    id: s.id,
    transactionId: s.transactionId,
    categoryId: s.categoryId,
    amount: s.amount,
    note: s.note ?? null,
  };
}

function pickBudget(b: MonthlyBudget) {
  return {
    month: b.month,
    amount: b.amount,
    source: b.source,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
    ...(b.reserveFixedCosts ? { reserveFixedCosts: true } : {}),
  };
}

function pickRule(r: RecurringRule) {
  return {
    id: r.id,
    type: r.type,
    amount: r.amount,
    amountIsEstimate: r.amountIsEstimate,
    categoryId: r.categoryId ?? null,
    note: r.note ?? null,
    frequency: r.frequency,
    interval: r.interval,
    startDate: r.startDate,
    endDate: r.endDate ?? null,
    maxOccurrences: r.maxOccurrences ?? null,
    dayOfMonth: r.dayOfMonth ?? null,
    postingMode: r.postingMode,
    remindDaysBefore: r.remindDaysBefore,
    isFixedCost: r.isFixedCost,
    nextDueDate: r.nextDueDate ?? null,
    generatedCount: r.generatedCount,
    status: r.status,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

function pickOccurrence(o: RecurringOccurrence) {
  return {
    id: o.id,
    ruleId: o.ruleId,
    dueDate: o.dueDate,
    expectedAmount: o.expectedAmount,
    status: o.status,
    transactionId: o.transactionId ?? null,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
  };
}

function pickGoal(g: SavingsGoal) {
  return {
    id: g.id,
    name: g.name,
    targetAmount: g.targetAmount,
    targetDate: g.targetDate ?? null,
    reserveMonthly: g.reserveMonthly,
    status: g.status,
    lastCelebratedAt: g.lastCelebratedAt ?? null,
    createdAt: g.createdAt,
    updatedAt: g.updatedAt,
    deletedAt: g.deletedAt ?? null,
  };
}

function pickGoalContribution(c: GoalContribution) {
  return {
    id: c.id,
    goalId: c.goalId,
    amount: c.amount,
    date: c.date,
    direction: c.direction,
    note: c.note ?? null,
    createdAt: c.createdAt,
    deletedAt: c.deletedAt ?? null,
  };
}

function pickTag(t: Tag) {
  return { id: t.id, name: t.name, normalizedName: t.normalizedName, color: t.color, createdAt: t.createdAt };
}

function pickTagLink(l: TransactionTagLink) {
  return { transactionId: l.transactionId, tagId: l.tagId };
}

function pickSplitGroup(g: SplitGroup) {
  return { id: g.id, name: g.name, status: g.status, createdAt: g.createdAt, updatedAt: g.updatedAt };
}

function pickSplitMember(m: SplitMember) {
  return { id: m.id, groupId: m.groupId, displayName: m.displayName, isMe: m.isMe, createdAt: m.createdAt };
}

function pickSplitExpense(e: SplitExpense) {
  return {
    id: e.id,
    groupId: e.groupId,
    payerMemberId: e.payerMemberId,
    amount: e.amount,
    note: e.note ?? null,
    categoryId: e.categoryId,
    splitMethod: e.splitMethod,
    date: e.date,
    myTransactionId: e.myTransactionId ?? null,
    createdAt: e.createdAt,
    deletedAt: e.deletedAt ?? null,
  };
}

function pickSplitShare(s: SplitShare) {
  return {
    id: s.id,
    expenseId: s.expenseId,
    memberId: s.memberId,
    shareAmount: s.shareAmount,
    percent: s.percent ?? null,
  };
}

function pickSettlement(s: Settlement) {
  return {
    id: s.id,
    groupId: s.groupId,
    fromMemberId: s.fromMemberId,
    toMemberId: s.toMemberId,
    amount: s.amount,
    date: s.date,
    note: s.note ?? null,
    createdAt: s.createdAt,
    deletedAt: s.deletedAt ?? null,
  };
}

function pickCategory(c: Category) {
  return {
    id: c.id,
    kind: c.kind,
    name: c.name,
    normalizedName: c.normalizedName,
    iconKey: c.iconKey,
    colorKey: c.colorKey,
    parentId: c.parentId ?? null,
    sortOrder: c.sortOrder,
    isSystem: c.isSystem,
    hidden: c.hidden,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

function pickCategoryBudget(b: CategoryBudget) {
  return {
    id: b.id,
    month: b.month,
    categoryId: b.categoryId,
    amount: b.amount,
    rolloverPolicy: b.rolloverPolicy,
    alertAtPercent: b.alertAtPercent,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
  };
}

function pickDebt(d: Debt) {
  return {
    id: d.id,
    direction: d.direction,
    counterpartyName: d.counterpartyName,
    principal: d.principal,
    startDate: d.startDate,
    dueDate: d.dueDate ?? null,
    note: d.note ?? null,
    affectsWallet: d.affectsWallet,
    status: d.status,
    forgiveTransactionId: d.forgiveTransactionId ?? null,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
    deletedAt: d.deletedAt ?? null,
  };
}

function pickDebtPayment(p: DebtPayment) {
  return {
    id: p.id,
    debtId: p.debtId,
    amount: p.amount,
    date: p.date,
    note: p.note ?? null,
    createdAt: p.createdAt,
    deletedAt: p.deletedAt ?? null,
  };
}

function pickSettings(s: Settings) {
  return {
    reminderEnabled: s.reminderEnabled,
    reminderTime: s.reminderTime,
    weekStartsOn: s.weekStartsOn,
    onboardingDoneAt: s.onboardingDoneAt ?? null,
    reminderInviteShownAt: s.reminderInviteShownAt ?? null,
    // US26: chỉ ghi khi khác mặc định để checksum của dữ liệu mặc định/cũ (v1–v10) không đổi.
    ...(s.budgetMode !== undefined && s.budgetMode !== 'DAILY_ALLOWANCE' ? { budgetMode: s.budgetMode } : {}),
    ...(s.themeMode !== undefined && s.themeMode !== 'SYSTEM' ? { themeMode: s.themeMode } : {}),
    // US13a: chỉ ghi khi khác ví mặc định để checksum của dữ liệu cũ (v1–v11) không đổi.
    ...(s.defaultWalletId !== undefined && s.defaultWalletId !== DEFAULT_WALLET_ID
      ? { defaultWalletId: s.defaultWalletId }
      : {}),
  };
}

/** Chuỗi JSON ổn định (thứ tự khoá cố định, không thụt lề) để tính SHA-256. Bỏ mọi khoá lạ, gồm `installId`. */
export function serializeBackupData(data: BackupData): string {
  // Hai khoá US24 chỉ xuất hiện khi có mặt trong dữ liệu để checksum của file cũ (<= v3) không đổi.
  return JSON.stringify({
    transactions: data.transactions.map(pickTransaction),
    monthlyBudgets: data.monthlyBudgets.map(pickBudget),
    settings: pickSettings(data.settings),
    appMeta: { firstOpenDate: data.appMeta.firstOpenDate },
    ...(data.tags === undefined ? {} : { tags: data.tags.map(pickTag) }),
    ...(data.transactionTags === undefined ? {} : { transactionTags: data.transactionTags.map(pickTagLink) }),
    // US09a: chỉ có mặt khi dữ liệu có khoản định kỳ, nên file/checksum cũ không đổi.
    ...(data.recurringRules && data.recurringRules.length > 0
      ? { recurringRules: data.recurringRules.map(pickRule) }
      : {}),
    ...(data.recurringOccurrences && data.recurringOccurrences.length > 0
      ? { recurringOccurrences: data.recurringOccurrences.map(pickOccurrence) }
      : {}),
    // US11: chỉ có mặt khi có mục tiêu/đóng góp, nên file/checksum `<= v5` không đổi.
    ...(data.savingsGoals && data.savingsGoals.length > 0
      ? { savingsGoals: data.savingsGoals.map(pickGoal) }
      : {}),
    ...(data.goalContributions && data.goalContributions.length > 0
      ? { goalContributions: data.goalContributions.map(pickGoalContribution) }
      : {}),
    // US22b: chỉ có mặt khi có phần chia, nên file/checksum `<= v6` không đổi.
    ...(data.transactionSplits && data.transactionSplits.length > 0
      ? { transactionSplits: data.transactionSplits.map(pickSplit) }
      : {}),
    // US15: chỉ có mặt khi có dữ liệu chia tiền nhóm, nên file/checksum `<= v7` không đổi.
    ...(data.splitGroups && data.splitGroups.length > 0 ? { splitGroups: data.splitGroups.map(pickSplitGroup) } : {}),
    ...(data.splitMembers && data.splitMembers.length > 0
      ? { splitMembers: data.splitMembers.map(pickSplitMember) }
      : {}),
    ...(data.splitExpenses && data.splitExpenses.length > 0
      ? { splitExpenses: data.splitExpenses.map(pickSplitExpense) }
      : {}),
    ...(data.splitShares && data.splitShares.length > 0 ? { splitShares: data.splitShares.map(pickSplitShare) } : {}),
    ...(data.settlements && data.settlements.length > 0 ? { settlements: data.settlements.map(pickSettlement) } : {}),
    // US23 + US14: chỉ có mặt khi có danh mục tuỳ biến / hạn mức danh mục, nên file/checksum `<= v8` không đổi.
    ...(data.categories && data.categories.length > 0 ? { categories: data.categories.map(pickCategory) } : {}),
    ...(data.categoryBudgets && data.categoryBudgets.length > 0
      ? { categoryBudgets: data.categoryBudgets.map(pickCategoryBudget) }
      : {}),
    // US12: chỉ có mặt khi có khoản vay mượn, nên file/checksum `<= v9` không đổi.
    ...(data.debts && data.debts.length > 0 ? { debts: data.debts.map(pickDebt) } : {}),
    ...(data.debtPayments && data.debtPayments.length > 0
      ? { debtPayments: data.debtPayments.map(pickDebtPayment) }
      : {}),
    // US13a: chỉ có mặt khi có ví khác bản seed, nên file/checksum `<= v11` không đổi.
    ...(data.wallets && data.wallets.length > 0 ? { wallets: data.wallets.map(pickWallet) } : {}),
  });
}

/** BR-128: dựng lại `data` từ các trường được phép, nên `installId` lọt vào đầu vào cũng không ra file. */
export function buildBackupPayload(
  data: BackupData,
  schemaVersion: number,
  exportedAt: string,
  checksum: string,
): BackupPayload {
  return {
    app: BACKUP_APP_ID,
    schemaVersion,
    exportedAt,
    checksum,
    data: JSON.parse(serializeBackupData(data)) as BackupData,
  };
}

function escapeCsvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

const CSV_HEADER = 'date,type,categoryId,amount,note,createdAt';

/** BR-92: UTF-8 BOM, chỉ giao dịch chưa xoá mềm, RFC 4180 (dòng cách nhau `\r\n`, kết thúc bằng `\r\n`). */
export function serializeTransactionsToCsv(transactions: readonly Transaction[]): string {
  const rows = transactions
    .filter((t) => t.deletedAt === null)
    .map((t) =>
      [t.date, t.type, t.categoryId ?? '', String(t.amount), t.note ?? '', t.createdAt]
        .map(escapeCsvField)
        .join(','),
    );
  return `\uFEFF${[CSV_HEADER, ...rows].join('\r\n')}\r\n`;
}

type Obj = Record<string, unknown>;

function isObj(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const isNullableStr = (v: unknown): v is string | null => v === null || typeof v === 'string';
const isAmount = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_AMOUNT;
/** US13a/US13b: thu/chi giữ trần 99.999.999; chuyển tiền / điều chỉnh số dư tới 999.999.999. */
const isTransactionAmount = (type: unknown, v: unknown): v is number =>
  type === 'EXPENSE' || type === 'INCOME'
    ? isAmount(v)
    : typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_WALLET_AMOUNT;
const isOptionalSignedDelta = (v: unknown): boolean =>
  v === undefined || v === null ||
  (typeof v === 'number' && Number.isInteger(v) && v !== 0 && Math.abs(v) <= MAX_WALLET_AMOUNT);

function isValidTransaction(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isStr(v.id) && v.id !== '' &&
    isStr(v.type) && TRANSACTION_TYPES.includes(v.type) &&
    isTransactionAmount(v.type, v.amount) &&
    isNullableStr(v.categoryId) &&
    (v.note === undefined || v.note === null || (isStr(v.note) && v.note.length <= MAX_NOTE_LENGTH)) &&
    isStr(v.date) && isStr(v.createdAt) && isStr(v.updatedAt) &&
    (v.deletedAt === undefined || isNullableStr(v.deletedAt)) &&
    (v.source === undefined || (isStr(v.source) && TRANSACTION_SOURCES.includes(v.source))) &&
    (v.recurringOccurrenceId === undefined || isNullableStr(v.recurringOccurrenceId)) &&
    (v.excludeFromReport === undefined || typeof v.excludeFromReport === 'boolean') &&
    (v.budgetMonth === undefined || isNullableStr(v.budgetMonth)) &&
    (v.hasSplits === undefined || typeof v.hasSplits === 'boolean') &&
    (v.walletId === undefined || (isStr(v.walletId) && v.walletId !== '')) &&
    (v.transferPeerId === undefined || isNullableStr(v.transferPeerId)) &&
    isOptionalSignedDelta(v.signedDelta)
  );
}

function isValidWallet(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isStr(v.id) && v.id !== '' &&
    isStr(v.name) && v.name.trim() !== '' && Array.from(v.name).length <= MAX_WALLET_NAME_LENGTH &&
    isStr(v.normalizedName) && v.normalizedName !== '' &&
    isWalletType(v.type) &&
    typeof v.openingBalance === 'number' && Number.isInteger(v.openingBalance) &&
    v.openingBalance >= 0 && v.openingBalance <= MAX_WALLET_AMOUNT &&
    typeof v.includeInBudget === 'boolean' &&
    isStr(v.status) && WALLET_STATUSES.includes(v.status) &&
    typeof v.sortOrder === 'number' && Number.isInteger(v.sortOrder) &&
    isStr(v.createdAt) && isStr(v.updatedAt)
  );
}

function isValidSplit(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isStr(v.id) && v.id !== '' &&
    isStr(v.transactionId) && v.transactionId !== '' &&
    isStr(v.categoryId) && v.categoryId !== '' &&
    isAmount(v.amount) &&
    (v.note === undefined || v.note === null || (isStr(v.note) && v.note.length <= MAX_NOTE_LENGTH))
  );
}

function isValidBudget(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isStr(v.month) && v.month !== '' &&
    isAmount(v.amount) &&
    isStr(v.source) && BUDGET_SOURCES.includes(v.source) &&
    isStr(v.createdAt) && isStr(v.updatedAt) &&
    (v.reserveFixedCosts === undefined || typeof v.reserveFixedCosts === 'boolean')
  );
}

const isNullableInt = (v: unknown): v is number | null => v === null || (typeof v === 'number' && Number.isInteger(v));

function isValidRule(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isStr(v.id) && v.id !== '' &&
    isStr(v.type) && RULE_TYPES.includes(v.type) &&
    isAmount(v.amount) &&
    typeof v.amountIsEstimate === 'boolean' &&
    (v.categoryId === undefined || isNullableStr(v.categoryId)) &&
    (v.note === undefined || v.note === null || (isStr(v.note) && v.note.length <= MAX_NOTE_LENGTH)) &&
    isStr(v.frequency) && FREQUENCIES.includes(v.frequency) &&
    typeof v.interval === 'number' && Number.isInteger(v.interval) && v.interval >= 1 &&
    isStr(v.startDate) &&
    (v.endDate === undefined || isNullableStr(v.endDate)) &&
    (v.maxOccurrences === undefined || (isNullableInt(v.maxOccurrences) && (v.maxOccurrences === null || v.maxOccurrences >= 1))) &&
    (v.dayOfMonth === undefined || (isNullableInt(v.dayOfMonth) && (v.dayOfMonth === null || (v.dayOfMonth >= 1 && v.dayOfMonth <= 31)))) &&
    isStr(v.postingMode) && POSTING_MODES.includes(v.postingMode) &&
    typeof v.remindDaysBefore === 'number' && Number.isInteger(v.remindDaysBefore) &&
    v.remindDaysBefore >= 0 && v.remindDaysBefore <= 7 &&
    typeof v.isFixedCost === 'boolean' &&
    (v.nextDueDate === undefined || isNullableStr(v.nextDueDate)) &&
    typeof v.generatedCount === 'number' && Number.isInteger(v.generatedCount) && v.generatedCount >= 0 &&
    isStr(v.status) && RULE_STATUSES.includes(v.status) &&
    isStr(v.createdAt) && isStr(v.updatedAt)
  );
}

function isValidOccurrence(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isStr(v.id) && v.id !== '' &&
    isStr(v.ruleId) && v.ruleId !== '' &&
    isStr(v.dueDate) &&
    isAmount(v.expectedAmount) &&
    isStr(v.status) && OCCURRENCE_STATUSES.includes(v.status) &&
    (v.transactionId === undefined || isNullableStr(v.transactionId)) &&
    isStr(v.createdAt) && isStr(v.updatedAt)
  );
}

const isGoalAmount = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_GOAL_AMOUNT;

function isValidGoal(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isStr(v.id) && v.id !== '' &&
    isStr(v.name) && v.name.length >= 1 && v.name.length <= MAX_GOAL_NAME_LENGTH &&
    typeof v.targetAmount === 'number' && Number.isInteger(v.targetAmount) &&
    v.targetAmount >= MIN_GOAL_AMOUNT && v.targetAmount <= MAX_GOAL_AMOUNT &&
    (v.targetDate === undefined || isNullableStr(v.targetDate)) &&
    typeof v.reserveMonthly === 'boolean' &&
    isStr(v.status) && GOAL_STATUSES.includes(v.status) &&
    (v.lastCelebratedAt === undefined || isNullableStr(v.lastCelebratedAt)) &&
    isStr(v.createdAt) && isStr(v.updatedAt) &&
    (v.deletedAt === undefined || isNullableStr(v.deletedAt))
  );
}

function isValidGoalContribution(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isStr(v.id) && v.id !== '' &&
    isStr(v.goalId) && v.goalId !== '' &&
    isGoalAmount(v.amount) &&
    isStr(v.date) &&
    isStr(v.direction) && GOAL_DIRECTIONS.includes(v.direction) &&
    (v.note === undefined || v.note === null || (isStr(v.note) && v.note.length <= MAX_NOTE_LENGTH)) &&
    isStr(v.createdAt) &&
    (v.deletedAt === undefined || isNullableStr(v.deletedAt))
  );
}

const isNonNegInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const isNonEmptyStr = (v: unknown): v is string => isStr(v) && v !== '';
const isOptionalNote = (v: unknown): boolean =>
  v === undefined || v === null || (isStr(v) && v.length <= MAX_NOTE_LENGTH);

function isValidSplitGroup(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isNonEmptyStr(v.id) &&
    isStr(v.name) && v.name.length >= 1 && v.name.length <= 40 &&
    isStr(v.status) && SPLIT_GROUP_STATUSES.includes(v.status) &&
    isStr(v.createdAt) && isStr(v.updatedAt)
  );
}

function isValidSplitMember(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isNonEmptyStr(v.id) && isNonEmptyStr(v.groupId) &&
    isStr(v.displayName) && v.displayName.length >= 1 && v.displayName.length <= 30 &&
    typeof v.isMe === 'boolean' &&
    isStr(v.createdAt)
  );
}

function isValidSplitExpense(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isNonEmptyStr(v.id) && isNonEmptyStr(v.groupId) && isNonEmptyStr(v.payerMemberId) &&
    isAmount(v.amount) &&
    isOptionalNote(v.note) &&
    isStr(v.categoryId) &&
    isStr(v.splitMethod) && SPLIT_METHODS.includes(v.splitMethod) &&
    isStr(v.date) &&
    (v.myTransactionId === undefined || isNullableStr(v.myTransactionId)) &&
    isStr(v.createdAt) &&
    (v.deletedAt === undefined || isNullableStr(v.deletedAt))
  );
}

function isValidSplitShare(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isNonEmptyStr(v.id) && isNonEmptyStr(v.expenseId) && isNonEmptyStr(v.memberId) &&
    isNonNegInt(v.shareAmount) &&
    (v.percent === undefined || v.percent === null || (typeof v.percent === 'number' && Number.isFinite(v.percent)))
  );
}

function isValidSettlement(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isNonEmptyStr(v.id) && isNonEmptyStr(v.groupId) && isNonEmptyStr(v.fromMemberId) && isNonEmptyStr(v.toMemberId) &&
    isAmount(v.amount) &&
    isStr(v.date) &&
    isOptionalNote(v.note) &&
    isStr(v.createdAt) &&
    (v.deletedAt === undefined || isNullableStr(v.deletedAt))
  );
}

const CATEGORY_KINDS: readonly string[] = ['EXPENSE', 'INCOME'];
const ROLLOVER_POLICIES: readonly string[] = ['NONE', 'CARRY_LEFTOVER'];

function isValidCategory(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isNonEmptyStr(v.id) &&
    isStr(v.kind) && CATEGORY_KINDS.includes(v.kind) &&
    isStr(v.name) && v.name.length >= 1 && Array.from(v.name).length <= MAX_CATEGORY_NAME_LENGTH &&
    isStr(v.normalizedName) && v.normalizedName !== '' &&
    isNonEmptyStr(v.iconKey) && isNonEmptyStr(v.colorKey) &&
    (v.parentId === undefined || isNullableStr(v.parentId)) &&
    typeof v.sortOrder === 'number' && Number.isInteger(v.sortOrder) &&
    typeof v.isSystem === 'boolean' && typeof v.hidden === 'boolean' &&
    isStr(v.createdAt) && isStr(v.updatedAt)
  );
}

function isValidCategoryBudget(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isNonEmptyStr(v.id) &&
    isStr(v.month) && v.month !== '' &&
    isNonEmptyStr(v.categoryId) &&
    typeof v.amount === 'number' && validateCategoryBudgetAmount(v.amount) &&
    isStr(v.rolloverPolicy) && ROLLOVER_POLICIES.includes(v.rolloverPolicy) &&
    typeof v.alertAtPercent === 'number' && Number.isInteger(v.alertAtPercent) &&
    v.alertAtPercent >= MIN_ALERT_AT_PERCENT && v.alertAtPercent <= MAX_ALERT_AT_PERCENT &&
    isStr(v.createdAt) && isStr(v.updatedAt)
  );
}

function isValidDebt(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isNonEmptyStr(v.id) &&
    isStr(v.direction) && DEBT_DIRECTIONS.includes(v.direction) &&
    isStr(v.counterpartyName) && v.counterpartyName.length >= 1 && v.counterpartyName.length <= 40 &&
    isAmount(v.principal) &&
    isStr(v.startDate) &&
    (v.dueDate === undefined || isNullableStr(v.dueDate)) &&
    isOptionalNote(v.note) &&
    typeof v.affectsWallet === 'boolean' &&
    isStr(v.status) && DEBT_STATUSES.includes(v.status) &&
    (v.forgiveTransactionId === undefined || isNullableStr(v.forgiveTransactionId)) &&
    isStr(v.createdAt) && isStr(v.updatedAt) &&
    (v.deletedAt === undefined || isNullableStr(v.deletedAt))
  );
}

function isValidDebtPayment(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isNonEmptyStr(v.id) && isNonEmptyStr(v.debtId) &&
    isAmount(v.amount) &&
    isStr(v.date) &&
    isOptionalNote(v.note) &&
    isStr(v.createdAt) &&
    (v.deletedAt === undefined || isNullableStr(v.deletedAt))
  );
}

const isOptionalList = (v: unknown, valid: (item: unknown) => boolean): boolean =>
  v === undefined || (Array.isArray(v) && v.every(valid));
function isValidSettings(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    typeof v.reminderEnabled === 'boolean' &&
    isStr(v.reminderTime) &&
    (v.weekStartsOn === undefined || v.weekStartsOn === 'MONDAY') &&
    (v.onboardingDoneAt === undefined || isNullableStr(v.onboardingDoneAt)) &&
    (v.reminderInviteShownAt === undefined || isNullableStr(v.reminderInviteShownAt)) &&
    (v.budgetMode === undefined || v.budgetMode === 'DAILY_ALLOWANCE' || v.budgetMode === 'MONTHLY_ONLY') &&
    (v.themeMode === undefined || v.themeMode === 'SYSTEM' || v.themeMode === 'LIGHT' || v.themeMode === 'DARK') &&
    (v.defaultWalletId === undefined || (isStr(v.defaultWalletId) && v.defaultWalletId !== '')) &&
    (v.backupReminderSnoozedUntil === undefined || isNullableStr(v.backupReminderSnoozedUntil))
  );
}

function isValidTag(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isStr(v.id) && v.id !== '' &&
    isStr(v.name) && v.name.length >= 1 && v.name.length <= MAX_TAG_LENGTH &&
    isStr(v.normalizedName) && v.normalizedName !== '' &&
    isTagColorKey(v.color) &&
    isStr(v.createdAt)
  );
}

function isValidTagLink(v: unknown): boolean {
  return isObj(v) && isStr(v.transactionId) && v.transactionId !== '' && isStr(v.tagId) && v.tagId !== '';
}

function isValidData(v: unknown): v is BackupData {
  if (!isObj(v)) return false;
  return (
    Array.isArray(v.transactions) && v.transactions.every(isValidTransaction) &&
    Array.isArray(v.monthlyBudgets) && v.monthlyBudgets.every(isValidBudget) &&
    isValidSettings(v.settings) &&
    isObj(v.appMeta) && isStr(v.appMeta.firstOpenDate) && v.appMeta.firstOpenDate !== '' &&
    (v.tags === undefined || (Array.isArray(v.tags) && v.tags.every(isValidTag))) &&
    (v.transactionTags === undefined || (Array.isArray(v.transactionTags) && v.transactionTags.every(isValidTagLink))) &&
    (v.recurringRules === undefined || (Array.isArray(v.recurringRules) && v.recurringRules.every(isValidRule))) &&
    (v.recurringOccurrences === undefined ||
      (Array.isArray(v.recurringOccurrences) && v.recurringOccurrences.every(isValidOccurrence))) &&
    (v.savingsGoals === undefined || (Array.isArray(v.savingsGoals) && v.savingsGoals.every(isValidGoal))) &&
    (v.goalContributions === undefined ||
      (Array.isArray(v.goalContributions) && v.goalContributions.every(isValidGoalContribution))) &&
    (v.transactionSplits === undefined ||
      (Array.isArray(v.transactionSplits) && v.transactionSplits.every(isValidSplit))) &&
    isOptionalList(v.splitGroups, isValidSplitGroup) &&
    isOptionalList(v.splitMembers, isValidSplitMember) &&
    isOptionalList(v.splitExpenses, isValidSplitExpense) &&
    isOptionalList(v.splitShares, isValidSplitShare) &&
    isOptionalList(v.settlements, isValidSettlement) &&
    isOptionalList(v.categories, isValidCategory) &&
    isOptionalList(v.categoryBudgets, isValidCategoryBudget) &&
    isOptionalList(v.debts, isValidDebt) &&
    isOptionalList(v.debtPayments, isValidDebtPayment) &&
    isOptionalList(v.wallets, isValidWallet)
  );
}

const invalid: ParseBackupResult = { ok: false, code: 'ERR_IMPORT_INVALID_FILE' };

/**
 * Đọc và kiểm file sao lưu. Thứ tự kiểm: JSON → khung (`app`, `schemaVersion`) → EC-23 (bản mới hơn app)
 * → cấu trúc `data` → checksum. `verifyChecksum` nhận chuỗi `serializeBackupData(data)` và checksum trong file.
 */
export function parseBackupJson(
  raw: string,
  currentSchemaVersion: number,
  verifyChecksum?: (dataJson: string, expected: string) => boolean,
): ParseBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.replace(/^\uFEFF/, ''));
  } catch {
    return invalid;
  }
  if (!isObj(parsed) || parsed.app !== BACKUP_APP_ID) return invalid;

  const { schemaVersion, exportedAt, checksum, data } = parsed;
  if (typeof schemaVersion !== 'number' || !Number.isInteger(schemaVersion) || schemaVersion < 1) return invalid;
  if (schemaVersion > currentSchemaVersion) return { ok: false, code: 'ERR_IMPORT_NEWER_SCHEMA' };
  if (!isStr(exportedAt) || !isStr(checksum) || !isValidData(data)) return invalid;

  if (verifyChecksum && !verifyChecksum(serializeBackupData(data), checksum)) return invalid;

  return { ok: true, payload: { app: BACKUP_APP_ID, schemaVersion, exportedAt, checksum, data } };
}

/**
 * Nâng payload cũ lên `targetSchemaVersion`, giữ nguyên mọi trường hiện có.
 * v1 → v2: thêm `settings.reminderInviteShownAt = null`. Mọi bản: `weekStartsOn = 'MONDAY'`.
 * Không đổi `checksum` (checksum của dữ liệu gốc đã được kiểm trước khi nâng cấp).
 */
export function upgradeBackupPayload(payload: BackupPayload, targetSchemaVersion: number): BackupPayload {
  const settings: Settings = {
    ...payload.data.settings,
    weekStartsOn: 'MONDAY',
    onboardingDoneAt: payload.data.settings.onboardingDoneAt ?? null,
    reminderInviteShownAt: payload.data.settings.reminderInviteShownAt ?? null,
  };
  return {
    ...payload,
    schemaVersion: Math.max(payload.schemaVersion, targetSchemaVersion),
    data: { ...payload.data, settings },
  };
}
