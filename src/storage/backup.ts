import { randomUUID } from 'expo-crypto';
import { stripVietnameseDiacritics, MAX_TAGS_PER_TRANSACTION } from '@/logic/tagSearch';
import { computeStoredDebtStatus } from '@/logic/debt';
import { upgradeBackupPayload, type BackupData, type BackupPayload } from '@/logic/backup';
import { SYSTEM_CATEGORIES, isPristineSystemCategories } from '@/logic/categories';
import { DEFAULT_WALLET_ID, isPristineDefaultWallets, normalizeWalletName } from '@/logic/wallets';
import type {
  BackupKind,
  BackupRecord,
  BudgetMode,
  BudgetSource,
  Category,
  CategoryBudget,
  CategoryId,
  Debt,
  DebtPayment,
  DebtStatus,
  GoalContribution,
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
  TagColorKey,
  ThemeMode,
  Transaction,
  TransactionSource,
  TransactionSplit,
  TransactionTagLink,
  TransactionType,
  Wallet,
  WeekStartsOn,
} from '@/types';
import { toLocalDate } from '@/utils/date';
import { getDb, type SqlDb } from './db';
import { CATEGORY_COLUMNS, toCategory, type CategoryRow } from './categories';
import { CATEGORY_BUDGET_COLUMNS, toCategoryBudget } from './categoryBudgets';
import { CURRENT_SCHEMA_VERSION } from './migrations';
import {
  DEBT_COLUMNS,
  DEBT_PAYMENT_COLUMNS,
  toDebt,
  toDebtPayment,
  type DebtPaymentRow,
  type DebtRow,
} from './debts';
import {
  GOAL_COLUMNS,
  GOAL_CONTRIBUTION_COLUMNS,
  toGoal,
  toGoalContribution,
  type GoalContributionRow,
  type GoalRow,
} from './goals';
import {
  SETTLEMENT_COLUMNS,
  SPLIT_EXPENSE_COLUMNS,
  SPLIT_GROUP_COLUMNS,
  SPLIT_MEMBER_COLUMNS,
  SPLIT_SHARE_COLUMNS,
  toSettlement,
  toSplitExpense,
  toSplitGroup,
  toSplitMember,
  toSplitShare,
  type SettlementRow,
  type SplitExpenseRow,
  type SplitGroupRow,
  type SplitMemberRow,
  type SplitShareRow,
} from './splitGroups';
import {
  RECURRING_OCCURRENCE_COLUMNS,
  RECURRING_RULE_COLUMNS,
  toOccurrence,
  toRule,
  type OccurrenceRow,
  type RuleRow,
} from './recurring';
import { WALLET_COLUMNS, toWallet, type WalletRow } from './wallets';

interface TransactionRow {
  id: string;
  type: TransactionType;
  amount: number;
  category_id: CategoryId | null;
  note: string | null;
  date: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  source: TransactionSource;
  recurring_occurrence_id: string | null;
  exclude_from_report: number;
  budget_month: string | null;
  has_splits: number;
  wallet_id: string | null;
  transfer_peer_id: string | null;
  signed_delta: number | null;
}

interface SplitRow {
  id: string;
  transaction_id: string;
  category_id: CategoryId;
  amount: number;
  note: string | null;
}

interface BudgetRow {
  month: string;
  amount: number;
  source: BudgetSource;
  created_at: string;
  updated_at: string;
  reserve_fixed_costs: number;
}

interface SettingsRow {
  reminder_enabled: number;
  reminder_time: string;
  week_starts_on: WeekStartsOn;
  onboarding_done_at: string | null;
  reminder_invite_shown_at: string | null;
  budget_mode: BudgetMode | null;
  theme_mode: ThemeMode | null;
  default_wallet_id: string | null;
}

interface TagRow {
  id: string;
  name: string;
  normalized_name: string;
  color: TagColorKey;
  created_at: string;
}

interface CategoryBudgetRow {
  id: string;
  month: string;
  category_id: string;
  amount: number;
  rollover_policy: CategoryBudget['rolloverPolicy'];
  alert_at_percent: number;
  created_at: string;
  updated_at: string;
}

interface BackupRecordRow {
  id: string;
  kind: BackupKind;
  created_at: string;
  schema_version: number;
  record_count: number;
  checksum: string | null;
}

export interface ExportSnapshot {
  data: BackupData;
  schemaVersion: number;
  exportedAt: string;
}

export interface ImportSummary {
  importedTransactions: number;
  importedBudgets: number;
  /** Số bản ghi trong file đã được xét (gồm cả khoản giữ bản trên máy vì mới hơn). */
  totalProcessed: number;
}

function toTransaction(row: TransactionRow): Transaction {
  const t: Transaction = {
    id: row.id,
    type: row.type,
    amount: row.amount,
    categoryId: row.category_id,
    date: row.date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
  if (row.note !== null) t.note = row.note;
  if (row.source === 'RECURRING' || row.source === 'SPLIT' || row.source === 'DEBT') t.source = row.source;
  if (row.recurring_occurrence_id !== null) t.recurringOccurrenceId = row.recurring_occurrence_id;
  // US22: chỉ gắn khi khác mặc định để dữ liệu thường giữ nguyên hình dạng cũ.
  if (row.exclude_from_report === 1) t.excludeFromReport = true;
  if (row.budget_month !== null) t.budgetMonth = row.budget_month;
  if (row.has_splits === 1) t.hasSplits = true;
  // US13a/US13b: chỉ gắn khi khác mặc định để dữ liệu cũ giữ nguyên hình dạng (và checksum).
  if (row.wallet_id && row.wallet_id !== DEFAULT_WALLET_ID) t.walletId = row.wallet_id;
  if (row.transfer_peer_id) t.transferPeerId = row.transfer_peer_id;
  if (row.signed_delta !== null && row.signed_delta !== undefined) t.signedDelta = row.signed_delta;
  return t;
}

/** Đọc toàn bộ dữ liệu để xuất JSON đầy đủ (gồm xoá mềm). KHÔNG đọc `install_id` (BR-128). */
export async function exportSnapshot(now: Date = new Date()): Promise<ExportSnapshot> {
  const db = getDb();
  const transactionRows = await db.getAllAsync<TransactionRow>(
    `SELECT id, type, amount, category_id, note, date, created_at, updated_at, deleted_at, source,
            recurring_occurrence_id, exclude_from_report, budget_month, has_splits, wallet_id, transfer_peer_id,
            signed_delta
     FROM transactions ORDER BY date ASC, created_at ASC, id ASC`,
  );
  const budgetRows = await db.getAllAsync<BudgetRow>(
    `SELECT month, amount, source, created_at, updated_at, reserve_fixed_costs
     FROM monthly_budgets ORDER BY month ASC`,
  );
  const ruleRows = await db.getAllAsync<RuleRow>(
    `SELECT ${RECURRING_RULE_COLUMNS} FROM recurring_rules ORDER BY created_at ASC, id ASC`,
  );
  const occurrenceRows = await db.getAllAsync<OccurrenceRow>(
    `SELECT ${RECURRING_OCCURRENCE_COLUMNS} FROM recurring_occurrences ORDER BY due_date ASC, id ASC`,
  );
  const goalRows = await db.getAllAsync<GoalRow>(
    `SELECT ${GOAL_COLUMNS} FROM savings_goals ORDER BY created_at ASC, id ASC`,
  );
  const goalContributionRows = await db.getAllAsync<GoalContributionRow>(
    `SELECT ${GOAL_CONTRIBUTION_COLUMNS} FROM goal_contributions ORDER BY date ASC, created_at ASC, id ASC`,
  );
  const debtRows = await db.getAllAsync<DebtRow>(
    `SELECT ${DEBT_COLUMNS} FROM debts ORDER BY created_at ASC, id ASC`,
  );
  const debtPaymentRows = await db.getAllAsync<DebtPaymentRow>(
    `SELECT ${DEBT_PAYMENT_COLUMNS} FROM debt_payments ORDER BY date ASC, created_at ASC, id ASC`,
  );
  const splitRows = await db.getAllAsync<SplitRow>(
    'SELECT id, transaction_id, category_id, amount, note FROM transaction_splits ORDER BY transaction_id ASC, rowid ASC',
  );
  const splitGroupRows = await db.getAllAsync<SplitGroupRow>(
    `SELECT ${SPLIT_GROUP_COLUMNS} FROM split_groups ORDER BY created_at ASC, id ASC`,
  );
  const splitMemberRows = await db.getAllAsync<SplitMemberRow>(
    `SELECT ${SPLIT_MEMBER_COLUMNS} FROM split_members ORDER BY group_id ASC, created_at ASC, rowid ASC`,
  );
  const splitExpenseRows = await db.getAllAsync<SplitExpenseRow>(
    `SELECT ${SPLIT_EXPENSE_COLUMNS} FROM split_expenses ORDER BY date ASC, created_at ASC, id ASC`,
  );
  const splitShareRows = await db.getAllAsync<SplitShareRow>(
    `SELECT ${SPLIT_SHARE_COLUMNS} FROM split_shares ORDER BY expense_id ASC, rowid ASC`,
  );
  const settlementRows = await db.getAllAsync<SettlementRow>(
    `SELECT ${SETTLEMENT_COLUMNS} FROM settlements ORDER BY date ASC, created_at ASC, id ASC`,
  );
  const categoryRows = await db.getAllAsync<CategoryRow>(
    `SELECT ${CATEGORY_COLUMNS} FROM categories ORDER BY kind ASC, sort_order ASC, created_at ASC, id ASC`,
  );
  const categoryBudgetRows = await db.getAllAsync<CategoryBudgetRow>(
    `SELECT ${CATEGORY_BUDGET_COLUMNS} FROM category_budgets ORDER BY month ASC, created_at ASC, id ASC`,
  );
  const categories = categoryRows.map(toCategory);
  const walletRows = await db.getAllAsync<WalletRow>(
    `SELECT ${WALLET_COLUMNS} FROM wallets ORDER BY sort_order ASC, created_at ASC, id ASC`,
  );
  const wallets = walletRows.map(toWallet);
  const tagRows = await db.getAllAsync<TagRow>(
    'SELECT id, name, normalized_name, color, created_at FROM tags ORDER BY created_at ASC, id ASC',
  );
  const linkRows = await db.getAllAsync<{ transaction_id: string; tag_id: string }>(
    'SELECT transaction_id, tag_id FROM transaction_tags ORDER BY transaction_id ASC, tag_id ASC',
  );
  const settingsRow = await db.getFirstAsync<SettingsRow>(
    `SELECT reminder_enabled, reminder_time, week_starts_on, onboarding_done_at, reminder_invite_shown_at,
       budget_mode, theme_mode, default_wallet_id
     FROM settings WHERE id = 1`,
  );
  const meta = await db.getFirstAsync<{ first_open_date: string }>(
    'SELECT first_open_date FROM app_meta WHERE id = 1',
  );
  const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');

  const settings: Settings = settingsRow
    ? {
        reminderEnabled: settingsRow.reminder_enabled === 1,
        reminderTime: settingsRow.reminder_time,
        weekStartsOn: settingsRow.week_starts_on,
        onboardingDoneAt: settingsRow.onboarding_done_at,
        reminderInviteShownAt: settingsRow.reminder_invite_shown_at,
        budgetMode: settingsRow.budget_mode ?? 'DAILY_ALLOWANCE',
        themeMode: settingsRow.theme_mode ?? 'SYSTEM',
        defaultWalletId: settingsRow.default_wallet_id ?? DEFAULT_WALLET_ID,
      }
    : {
        reminderEnabled: false,
        reminderTime: '21:00',
        weekStartsOn: 'MONDAY',
        onboardingDoneAt: null,
        reminderInviteShownAt: null,
      };

  const data: BackupData = {
    transactions: transactionRows.map(toTransaction),
    monthlyBudgets: budgetRows.map((row) => ({
      month: row.month,
      amount: row.amount,
      source: row.source,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      ...(row.reserve_fixed_costs ? { reserveFixedCosts: true } : {}),
    })),
    settings,
    appMeta: { firstOpenDate: meta?.first_open_date ?? toLocalDate(now) },
    tags: tagRows.map(
      (row): Tag => ({
        id: row.id,
        name: row.name,
        normalizedName: row.normalized_name,
        color: row.color,
        createdAt: row.created_at,
      }),
    ),
    transactionTags: linkRows.map(
      (row): TransactionTagLink => ({ transactionId: row.transaction_id, tagId: row.tag_id }),
    ),
    // US09a: chỉ xuất khi có dữ liệu, để file của người chưa dùng định kỳ giữ nguyên hình dạng cũ.
    ...(ruleRows.length > 0 ? { recurringRules: ruleRows.map(toRule) } : {}),
    ...(occurrenceRows.length > 0 ? { recurringOccurrences: occurrenceRows.map(toOccurrence) } : {}),
    // US11: chỉ xuất khi có dữ liệu để file của người chưa dùng mục tiêu giữ nguyên hình dạng cũ.
    ...(goalRows.length > 0 ? { savingsGoals: goalRows.map(toGoal) } : {}),
    ...(goalContributionRows.length > 0 ? { goalContributions: goalContributionRows.map(toGoalContribution) } : {}),
    // US22b: chỉ xuất khi có phần chia, để file/checksum của người chưa chia danh mục không đổi.
    ...(splitRows.length > 0
      ? {
          transactionSplits: splitRows.map(
            (row): TransactionSplit => ({
              id: row.id,
              transactionId: row.transaction_id,
              categoryId: row.category_id,
              amount: row.amount,
              ...(row.note === null ? {} : { note: row.note }),
            }),
          ),
        }
      : {}),
    // US15: chỉ xuất khi có dữ liệu, để file/checksum của người chưa dùng chia tiền nhóm giữ nguyên.
    ...(splitGroupRows.length > 0 ? { splitGroups: splitGroupRows.map(toSplitGroup) } : {}),
    ...(splitMemberRows.length > 0 ? { splitMembers: splitMemberRows.map(toSplitMember) } : {}),
    ...(splitExpenseRows.length > 0 ? { splitExpenses: splitExpenseRows.map(toSplitExpense) } : {}),
    ...(splitShareRows.length > 0 ? { splitShares: splitShareRows.map(toSplitShare) } : {}),
    ...(settlementRows.length > 0 ? { settlements: settlementRows.map(toSettlement) } : {}),
    // US23 + US14: chỉ xuất khi có danh mục tuỳ biến (hoặc 7 danh mục hệ thống đã bị sửa) / hạn mức danh mục,
    // để file/checksum của dữ liệu chưa dùng hai tính năng này giữ nguyên như `<= v8`.
    ...(categories.length > 0 && !isPristineSystemCategories(categories) ? { categories } : {}),
    ...(categoryBudgetRows.length > 0 ? { categoryBudgets: categoryBudgetRows.map(toCategoryBudget) } : {}),
    // US12: chỉ xuất khi có dữ liệu, để file/checksum của người chưa dùng vay mượn giữ nguyên.
    ...(debtRows.length > 0 ? { debts: debtRows.map(toDebt) } : {}),
    ...(debtPaymentRows.length > 0 ? { debtPayments: debtPaymentRows.map(toDebtPayment) } : {}),
    // US13a: chỉ xuất khi khác đúng 1 ví seed nguyên bản, để file/checksum của người chưa dùng đa ví giữ như `<= v11`.
    ...(wallets.length > 0 && !isPristineDefaultWallets(wallets) ? { wallets } : {}),
  };
  return { data, schemaVersion: version?.user_version ?? CURRENT_SCHEMA_VERSION, exportedAt: now.toISOString() };
}

/** `true` khi `incoming` mới hơn `existing` (so theo thời điểm nên ISO khác múi giờ vẫn đúng). */
function isNewer(incoming: string, existing: string): boolean {
  const a = Date.parse(incoming);
  const b = Date.parse(existing);
  if (Number.isNaN(a) || Number.isNaN(b)) return incoming > existing;
  return a > b;
}

async function insertRecord(db: SqlDb, record: BackupRecord): Promise<void> {
  await db.runAsync(
    `INSERT INTO backup_records (id, kind, created_at, schema_version, record_count, checksum)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [record.id, record.kind, record.createdAt, record.schemaVersion, record.recordCount, record.checksum],
  );
}

/**
 * US24: khôi phục nhãn và liên kết. Nhãn trùng `normalized_name` với nhãn trên máy dùng lại nhãn trên máy (đổi id liên kết).
 * Liên kết của khoản vừa được ghi từ file thì thay hoàn toàn theo file; khoản giữ bản trên máy (mới hơn) giữ nhãn cũ.
 */
async function restoreTags(
  db: SqlDb,
  tags: readonly Tag[],
  links: readonly TransactionTagLink[] | undefined,
  writtenTransactionIds: ReadonlySet<string>,
): Promise<void> {
  const tagIdMap = new Map<string, string>();
  for (const tag of tags) {
    const normalizedName = stripVietnameseDiacritics(tag.name);
    const byId = await db.getFirstAsync<{ id: string }>('SELECT id FROM tags WHERE id = ?', [tag.id]);
    if (byId) {
      tagIdMap.set(tag.id, byId.id);
      continue;
    }
    const byName = await db.getFirstAsync<{ id: string }>('SELECT id FROM tags WHERE normalized_name = ?', [
      normalizedName,
    ]);
    if (byName) {
      tagIdMap.set(tag.id, byName.id);
      continue;
    }
    await db.runAsync('INSERT INTO tags (id, name, normalized_name, color, created_at) VALUES (?, ?, ?, ?, ?)', [
      tag.id,
      tag.name,
      normalizedName,
      tag.color,
      tag.createdAt,
    ]);
    tagIdMap.set(tag.id, tag.id);
  }

  if (links === undefined) return;
  const wanted = new Map<string, string[]>();
  for (const link of links) {
    if (!writtenTransactionIds.has(link.transactionId)) continue;
    const tagId = tagIdMap.get(link.tagId) ?? (await tagExists(db, link.tagId) ? link.tagId : null);
    if (!tagId) continue;
    const list = wanted.get(link.transactionId) ?? [];
    if (!list.includes(tagId) && list.length < MAX_TAGS_PER_TRANSACTION) list.push(tagId);
    wanted.set(link.transactionId, list);
  }
  for (const transactionId of writtenTransactionIds) {
    await db.runAsync('DELETE FROM transaction_tags WHERE transaction_id = ?', [transactionId]);
    for (const tagId of wanted.get(transactionId) ?? []) {
      await db.runAsync('INSERT INTO transaction_tags (transaction_id, tag_id) VALUES (?, ?)', [transactionId, tagId]);
    }
  }
}

async function tagExists(db: SqlDb, id: string): Promise<boolean> {
  return (await db.getFirstAsync<{ id: string }>('SELECT id FROM tags WHERE id = ?', [id])) !== null;
}

async function restoreSplits(
  db: SqlDb,
  splits: readonly TransactionSplit[],
  writtenTransactionIds: ReadonlySet<string>,
): Promise<void> {
  for (const transactionId of writtenTransactionIds) {
    await db.runAsync('DELETE FROM transaction_splits WHERE transaction_id = ?', [transactionId]);
  }
  for (const split of splits) {
    if (!writtenTransactionIds.has(split.transactionId)) continue;
    await db.runAsync(
      'INSERT OR REPLACE INTO transaction_splits (id, transaction_id, category_id, amount, note) VALUES (?, ?, ?, ?, ?)',
      [split.id, split.transactionId, split.categoryId, split.amount, split.note ?? null],
    );
  }
}

const SYSTEM_CATEGORY_IDS: ReadonlySet<string> = new Set(SYSTEM_CATEGORIES.map((c) => c.id));

/**
 * US23: nhập danh mục theo `id`; bản trong file chỉ ghi đè khi `updatedAt` mới hơn.
 * 7 mã hệ thống luôn giữ `is_system = 1`, `kind` và cấp 1; mã khác luôn `is_system = 0` dù file ghi gì.
 */
async function importCategory(db: SqlDb, c: Category): Promise<void> {
  const isSystem = SYSTEM_CATEGORY_IDS.has(c.id);
  const existing = await db.getFirstAsync<{ updated_at: string }>('SELECT updated_at FROM categories WHERE id = ?', [
    c.id,
  ]);
  const parentId = isSystem ? null : (c.parentId ?? null);
  if (!existing) {
    await db.runAsync(
      `INSERT INTO categories (${CATEGORY_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        c.id, c.kind, c.name, c.normalizedName, c.iconKey, c.colorKey, parentId, c.sortOrder, Number(isSystem),
        Number(c.hidden), c.createdAt, c.updatedAt,
      ],
    );
  } else if (isNewer(c.updatedAt, existing.updated_at)) {
    await db.runAsync(
      `UPDATE categories SET name = ?, normalized_name = ?, icon_key = ?, color_key = ?, parent_id = ?,
         sort_order = ?, hidden = ?, created_at = ?, updated_at = ? WHERE id = ?`,
      [c.name, c.normalizedName, c.iconKey, c.colorKey, parentId, c.sortOrder, Number(c.hidden), c.createdAt, c.updatedAt, c.id],
    );
  }
}

/** US14: nhập hạn mức theo `(month, category_id)`; bản trong file chỉ ghi đè khi `updatedAt` mới hơn (giữ `id` trên máy). */
async function importCategoryBudget(db: SqlDb, b: CategoryBudget, newId: () => string): Promise<void> {
  const existing = await db.getFirstAsync<{ updated_at: string }>(
    'SELECT updated_at FROM category_budgets WHERE month = ? AND category_id = ?',
    [b.month, b.categoryId],
  );
  if (!existing) {
    const idTaken = await db.getFirstAsync<{ id: string }>('SELECT id FROM category_budgets WHERE id = ?', [b.id]);
    await db.runAsync(`INSERT INTO category_budgets (${CATEGORY_BUDGET_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
      idTaken ? newId() : b.id, b.month, b.categoryId, b.amount, b.rolloverPolicy, b.alertAtPercent, b.createdAt,
      b.updatedAt,
    ]);
  } else if (isNewer(b.updatedAt, existing.updated_at)) {
    await db.runAsync(
      `UPDATE category_budgets SET amount = ?, rollover_policy = ?, alert_at_percent = ?, created_at = ?, updated_at = ?
       WHERE month = ? AND category_id = ?`,
      [b.amount, b.rolloverPolicy, b.alertAtPercent, b.createdAt, b.updatedAt, b.month, b.categoryId],
    );
  }
}

const MAX_IMPORTED_WALLET_NAME_LENGTH = 30;

/** Tên ví chưa ví nào trên máy dùng (theo `normalized_name`): cắt gọn và gắn hậu tố ` (2)`, ` (3)`… trong 30 ký tự. */
async function pickUniqueWalletName(db: SqlDb, name: string): Promise<string> {
  const base = Array.from(name.trim()).slice(0, MAX_IMPORTED_WALLET_NAME_LENGTH).join('').trim() || 'Ví';
  const isFree = async (candidate: string): Promise<boolean> =>
    !(await db.getFirstAsync<{ id: string }>('SELECT id FROM wallets WHERE normalized_name = ?', [
      normalizeWalletName(candidate),
    ]));
  if (await isFree(base)) return base;
  for (let n = 2; ; n++) {
    const suffix = ` (${n})`;
    const room = MAX_IMPORTED_WALLET_NAME_LENGTH - Array.from(suffix).length;
    const candidate = `${Array.from(base).slice(0, room).join('').trimEnd()}${suffix}`;
    if (await isFree(candidate)) return candidate;
  }
}

/**
 * US13a: nhập ví theo `id`; bản trong file chỉ ghi đè khi `updatedAt` mới hơn (tên trùng ví khác trên máy thì giữ
 * tên trên máy). Ví mới trùng tên (đã chuẩn hoá) với ví khác id trên máy → dùng lại ví trên máy và đổi `wallet_id`
 * của giao dịch trong file sang ví đó (như nhãn US24), CHỈ KHI ví đó chưa được ví nào khác trong file chiếm và cùng
 * `includeInBudget` (BR-31/BR-33: không gộp hai ví khác nhau làm một, không gộp ví ngoài ngân sách vào ví trong ngân
 * sách). Ngược lại ví được thêm riêng với `id` của nó và một tên chưa dùng. Bảng đổi id trả về luôn đơn ánh.
 */
async function importWallets(db: SqlDb, wallets: readonly Wallet[]): Promise<Map<string, string>> {
  const idMap = new Map<string, string>();
  // Ví trong file đã có cùng `id` trên máy giữ chỗ trước, để ví khác trong file không chiếm qua tên.
  const usedTargetIds = new Set<string>();
  for (const w of wallets) {
    const row = await db.getFirstAsync<{ id: string }>('SELECT id FROM wallets WHERE id = ?', [w.id]);
    if (row) usedTargetIds.add(w.id);
  }
  for (const w of wallets) {
    const normalizedName = normalizeWalletName(w.name);
    const existing = await db.getFirstAsync<{ updated_at: string }>('SELECT updated_at FROM wallets WHERE id = ?', [
      w.id,
    ]);
    if (existing) {
      idMap.set(w.id, w.id);
      usedTargetIds.add(w.id);
      if (!isNewer(w.updatedAt, existing.updated_at)) continue;
      const clash = await db.getFirstAsync<{ id: string }>(
        'SELECT id FROM wallets WHERE normalized_name = ? AND id <> ?',
        [normalizedName, w.id],
      );
      await db.runAsync(
        `UPDATE wallets SET
           name = CASE WHEN ? = 1 THEN name ELSE ? END,
           normalized_name = CASE WHEN ? = 1 THEN normalized_name ELSE ? END,
           type = ?, opening_balance = ?, include_in_budget = ?, status = ?, sort_order = ?, created_at = ?,
           updated_at = ?
         WHERE id = ?`,
        [
          Number(clash !== null), w.name.trim(), Number(clash !== null), normalizedName,
          w.type, w.openingBalance, Number(w.includeInBudget), w.status, w.sortOrder, w.createdAt, w.updatedAt, w.id,
        ],
      );
      continue;
    }
    const byName = await db.getFirstAsync<{ id: string; include_in_budget: number }>(
      'SELECT id, include_in_budget FROM wallets WHERE normalized_name = ?',
      [normalizedName],
    );
    if (byName && !usedTargetIds.has(byName.id) && Boolean(byName.include_in_budget) === w.includeInBudget) {
      idMap.set(w.id, byName.id);
      usedTargetIds.add(byName.id);
      continue;
    }
    const name = byName ? await pickUniqueWalletName(db, w.name) : w.name.trim();
    await db.runAsync(`INSERT INTO wallets (${WALLET_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
      w.id, name, normalizeWalletName(name), w.type, w.openingBalance, Number(w.includeInBudget), w.status,
      w.sortOrder, w.createdAt, w.updatedAt,
    ]);
    idMap.set(w.id, w.id);
    usedTargetIds.add(w.id);
  }
  return idMap;
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * US27: khi khôi phục thành công, xoá trạng thái hoãn nhắc sao lưu trên máy (`backup_reminder_snoozed_until`).
 * Nếu khôi phục từ Onboarding (`markOnboardingDone = true`), đặt `onboarding_done_at` nếu file cũ chưa có.
 */
async function restoreSettings(
  db: SqlDb,
  settings: Settings,
  walletIdMap: ReadonlyMap<string, string>,
  options?: { markOnboardingDone?: boolean; nowIso?: string },
): Promise<void> {
  const fileDefault = settings.defaultWalletId ?? DEFAULT_WALLET_ID;
  const defaultWalletId = walletIdMap.get(fileDefault) ?? fileDefault;
  await db.runAsync('INSERT INTO settings (id) VALUES (1) ON CONFLICT(id) DO NOTHING');
  // Mốc onboarding / lời mời nhắc: file không có thì giữ giá trị trên máy, không đưa người dùng về onboarding.
  await db.runAsync(
    `UPDATE settings SET
       reminder_enabled = ?,
       reminder_time = CASE WHEN ? = 1 THEN ? ELSE reminder_time END,
       week_starts_on = 'MONDAY',
       onboarding_done_at = COALESCE(?, onboarding_done_at),
       reminder_invite_shown_at = COALESCE(?, reminder_invite_shown_at),
       budget_mode = ?,
       theme_mode = ?,
       default_wallet_id = CASE
         WHEN EXISTS (SELECT 1 FROM wallets WHERE id = ? AND status = 'ACTIVE') THEN ?
         ELSE default_wallet_id
       END,
       backup_reminder_snoozed_until = NULL
     WHERE id = 1`,
    [
      Number(settings.reminderEnabled),
      Number(TIME_PATTERN.test(settings.reminderTime)),
      settings.reminderTime,
      settings.onboardingDoneAt ?? (options?.markOnboardingDone ? options.nowIso ?? null : null),
      settings.reminderInviteShownAt ?? null,
      // US26: file cũ (v1–v10) không có → mặc định; giá trị lạ (đã qua isValidSettings) cũng về mặc định.
      settings.budgetMode === 'MONTHLY_ONLY' ? 'MONTHLY_ONLY' : 'DAILY_ALLOWANCE',
      settings.themeMode === 'LIGHT' || settings.themeMode === 'DARK' ? settings.themeMode : 'SYSTEM',
      // US13a: file cũ (v1–v11) không có → ví mặc định; ví không còn hoạt động thì giữ ví mặc định trên máy.
      defaultWalletId, defaultWalletId,
    ],
  );
}

/** US09a: nhập quy tắc định kỳ theo `id`; bản trong file chỉ ghi đè khi `updatedAt` mới hơn. */
async function importRule(db: SqlDb, rule: RecurringRule): Promise<void> {
  const values = [
    rule.type, rule.amount, Number(rule.amountIsEstimate), rule.type === 'INCOME' ? null : (rule.categoryId ?? null),
    rule.note ?? null, rule.frequency, rule.interval, rule.startDate, rule.endDate ?? null,
    rule.maxOccurrences ?? null, rule.dayOfMonth ?? null, rule.postingMode, rule.remindDaysBefore,
    Number(rule.isFixedCost), rule.nextDueDate ?? null, rule.generatedCount, rule.status, rule.createdAt,
    rule.updatedAt,
  ];
  const existing = await db.getFirstAsync<{ updated_at: string }>(
    'SELECT updated_at FROM recurring_rules WHERE id = ?',
    [rule.id],
  );
  if (!existing) {
    await db.runAsync(
      `INSERT INTO recurring_rules (${RECURRING_RULE_COLUMNS})
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [rule.id, ...values],
    );
  } else if (isNewer(rule.updatedAt, existing.updated_at)) {
    await db.runAsync(
      `UPDATE recurring_rules SET type = ?, amount = ?, amount_is_estimate = ?, category_id = ?, note = ?,
         frequency = ?, interval = ?, start_date = ?, end_date = ?, max_occurrences = ?, day_of_month = ?,
         posting_mode = ?, remind_days_before = ?, is_fixed_cost = ?, next_due_date = ?, generated_count = ?,
         status = ?, created_at = ?, updated_at = ? WHERE id = ?`,
      [...values, rule.id],
    );
  }
}

/** US09a: nhập lần phát sinh theo `id`; trùng `(rule_id, due_date)` với bản khác id thì giữ bản trên máy (BR-52). */
async function importOccurrence(db: SqlDb, occ: RecurringOccurrence): Promise<void> {
  const existing = await db.getFirstAsync<{ updated_at: string }>(
    'SELECT updated_at FROM recurring_occurrences WHERE id = ?',
    [occ.id],
  );
  const values = [
    occ.ruleId, occ.dueDate, occ.expectedAmount, occ.status, occ.transactionId ?? null, occ.createdAt, occ.updatedAt,
  ];
  if (!existing) {
    await db.runAsync(
      `INSERT OR IGNORE INTO recurring_occurrences (${RECURRING_OCCURRENCE_COLUMNS})
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [occ.id, ...values],
    );
  } else if (isNewer(occ.updatedAt, existing.updated_at)) {
    await db.runAsync(
      `UPDATE recurring_occurrences SET rule_id = ?, due_date = ?, expected_amount = ?, status = ?,
         transaction_id = ?, created_at = ?, updated_at = ? WHERE id = ?`,
      [...values, occ.id],
    );
  }
}

/** US11: nhập mục tiêu theo `id`; bản trong file chỉ ghi đè khi `updatedAt` mới hơn. */
async function importGoal(db: SqlDb, goal: SavingsGoal): Promise<void> {
  const values = [
    goal.name, goal.targetAmount, goal.targetDate ?? null, Number(goal.reserveMonthly), goal.status,
    goal.lastCelebratedAt ?? null, goal.createdAt, goal.updatedAt, goal.deletedAt ?? null,
  ];
  const existing = await db.getFirstAsync<{ updated_at: string }>('SELECT updated_at FROM savings_goals WHERE id = ?', [
    goal.id,
  ]);
  if (!existing) {
    await db.runAsync(`INSERT INTO savings_goals (${GOAL_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
      goal.id,
      ...values,
    ]);
  } else if (isNewer(goal.updatedAt, existing.updated_at)) {
    await db.runAsync(
      `UPDATE savings_goals SET name = ?, target_amount = ?, target_date = ?, reserve_monthly = ?, status = ?,
         last_celebrated_at = ?, created_at = ?, updated_at = ?, deleted_at = ? WHERE id = ?`,
      [...values, goal.id],
    );
  }
}

/** US11: bản ghi góp/rút bất biến; chỉ thêm khi chưa có `id`, và áp dụng xoá mềm từ file. */
async function importGoalContribution(db: SqlDb, c: GoalContribution): Promise<void> {
  const existing = await db.getFirstAsync<{ deleted_at: string | null }>(
    'SELECT deleted_at FROM goal_contributions WHERE id = ?',
    [c.id],
  );
  if (!existing) {
    await db.runAsync(`INSERT INTO goal_contributions (${GOAL_CONTRIBUTION_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
      c.id, c.goalId, c.amount, c.date, c.direction, c.note ?? null, c.createdAt, c.deletedAt ?? null,
    ]);
  } else if (existing.deleted_at === null && c.deletedAt) {
    await db.runAsync('UPDATE goal_contributions SET deleted_at = ? WHERE id = ?', [c.deletedAt, c.id]);
  }
}

/** US15: nhóm nhập theo `id`; bản trong file chỉ ghi đè khi `updatedAt` mới hơn. */
async function importSplitGroup(db: SqlDb, g: SplitGroup): Promise<void> {
  const existing = await db.getFirstAsync<{ updated_at: string }>('SELECT updated_at FROM split_groups WHERE id = ?', [
    g.id,
  ]);
  if (!existing) {
    await db.runAsync(`INSERT INTO split_groups (${SPLIT_GROUP_COLUMNS}) VALUES (?, ?, ?, ?, ?)`, [
      g.id, g.name, g.status, g.createdAt, g.updatedAt,
    ]);
  } else if (isNewer(g.updatedAt, existing.updated_at)) {
    await db.runAsync('UPDATE split_groups SET name = ?, status = ?, created_at = ?, updated_at = ? WHERE id = ?', [
      g.name, g.status, g.createdAt, g.updatedAt, g.id,
    ]);
  }
}

/** US15: thành viên và phần chia bất biến sau khi tạo, nên trùng `id` thì giữ bản trên máy. */
async function importSplitMember(db: SqlDb, m: SplitMember): Promise<void> {
  await db.runAsync(`INSERT OR IGNORE INTO split_members (${SPLIT_MEMBER_COLUMNS}) VALUES (?, ?, ?, ?, ?)`, [
    m.id, m.groupId, m.displayName, Number(m.isMe), m.createdAt,
  ]);
}

async function importSplitShare(db: SqlDb, s: SplitShare): Promise<void> {
  await db.runAsync(`INSERT OR IGNORE INTO split_shares (${SPLIT_SHARE_COLUMNS}) VALUES (?, ?, ?, ?, ?)`, [
    s.id, s.expenseId, s.memberId, s.shareAmount, s.percent ?? null,
  ]);
}

/** US15: khoản chung/thanh toán chỉ có thêm dấu xoá mềm: trùng `id` thì nhận dấu xoá mềm từ file (xoá thắng). */
async function importSplitExpense(db: SqlDb, e: SplitExpense): Promise<void> {
  const existing = await db.getFirstAsync<{ deleted_at: string | null }>(
    'SELECT deleted_at FROM split_expenses WHERE id = ?',
    [e.id],
  );
  if (!existing) {
    await db.runAsync(
      `INSERT INTO split_expenses (${SPLIT_EXPENSE_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        e.id, e.groupId, e.payerMemberId, e.amount, e.note ?? null, e.categoryId ?? 'khac', e.splitMethod, e.date,
        e.myTransactionId ?? null, e.createdAt, e.deletedAt ?? null,
      ],
    );
  } else if (existing.deleted_at === null && e.deletedAt) {
    await db.runAsync('UPDATE split_expenses SET deleted_at = ? WHERE id = ?', [e.deletedAt, e.id]);
  }
}

async function importSettlement(db: SqlDb, s: Settlement): Promise<void> {
  const existing = await db.getFirstAsync<{ deleted_at: string | null }>(
    'SELECT deleted_at FROM settlements WHERE id = ?',
    [s.id],
  );
  if (!existing) {
    await db.runAsync(`INSERT INTO settlements (${SETTLEMENT_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
      s.id, s.groupId, s.fromMemberId, s.toMemberId, s.amount, s.date, s.note ?? null, s.createdAt, s.deletedAt ?? null,
    ]);
  } else if (existing.deleted_at === null && s.deletedAt) {
    await db.runAsync('UPDATE settlements SET deleted_at = ? WHERE id = ?', [s.deletedAt, s.id]);
  }
}

/** US12: khoản vay nhập theo `id`; bản trong file chỉ ghi đè khi `updatedAt` mới hơn. */
async function importDebt(db: SqlDb, d: Debt): Promise<void> {
  const values = [
    d.direction, d.counterpartyName, d.principal, d.startDate, d.dueDate ?? null, d.note ?? null,
    Number(d.affectsWallet), d.status, d.forgiveTransactionId ?? null, d.createdAt, d.updatedAt, d.deletedAt ?? null,
  ];
  const existing = await db.getFirstAsync<{ updated_at: string }>('SELECT updated_at FROM debts WHERE id = ?', [d.id]);
  if (!existing) {
    await db.runAsync(`INSERT INTO debts (${DEBT_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
      d.id,
      ...values,
    ]);
  } else if (isNewer(d.updatedAt, existing.updated_at)) {
    await db.runAsync(
      `UPDATE debts SET direction = ?, counterparty_name = ?, principal = ?, start_date = ?, due_date = ?, note = ?,
         affects_wallet = ?, status = ?, forgive_transaction_id = ?, created_at = ?, updated_at = ?, deleted_at = ?
       WHERE id = ?`,
      [...values, d.id],
    );
  }
}

/**
 * US12: lần trả bất biến; chỉ thêm khi chưa có `id`, và nhận dấu xoá mềm từ file (xoá thắng, như `goalContributions`).
 * KHÔNG chặn quá gốc ở đây: bất biến BR-70/71 được kiểm một lần SAU khi áp dụng đủ `debts` + `debtPayments`
 * (`verifyDebtInvariant`), vì thứ tự nhập từng bản ghi không phản ánh trạng thái cuối cùng.
 */
async function importDebtPayment(db: SqlDb, p: DebtPayment): Promise<void> {
  const existing = await db.getFirstAsync<{ deleted_at: string | null }>(
    'SELECT deleted_at FROM debt_payments WHERE id = ?',
    [p.id],
  );
  if (!existing) {
    await db.runAsync(`INSERT INTO debt_payments (${DEBT_PAYMENT_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?)`, [
      p.id, p.debtId, p.amount, p.date, p.note ?? null, p.createdAt, p.deletedAt ?? null,
    ]);
    return;
  }
  if (existing.deleted_at === null && p.deletedAt) {
    await db.runAsync('UPDATE debt_payments SET deleted_at = ? WHERE id = ?', [p.deletedAt, p.id]);
  }
}

async function sumActiveDebtPayments(db: SqlDb, debtId: string): Promise<number> {
  const row = await db.getFirstAsync<{ paid: number | null }>(
    'SELECT COALESCE(SUM(amount), 0) AS paid FROM debt_payments WHERE debt_id = ? AND deleted_at IS NULL',
    [debtId],
  );
  return row?.paid ?? 0;
}

/**
 * BR-70/71, EC-13, EC-20: hậu kiểm sau khi đã áp dụng đủ khoản vay và lần trả của file, trong cùng transaction.
 * Tổng đã trả còn hiệu lực > gốc → ném `ERR_DEBT_OVERPAY` (rollback cả lần khôi phục). Ngược lại đồng bộ
 * `debts.status` theo tổng đã trả (FORGIVEN giữ nguyên). Khoản đã xoá mềm không cần kiểm.
 */
async function verifyDebtInvariant(db: SqlDb, debtId: string): Promise<void> {
  const debt = await db.getFirstAsync<{ principal: number; status: DebtStatus }>(
    'SELECT principal, status FROM debts WHERE id = ? AND deleted_at IS NULL',
    [debtId],
  );
  if (!debt) return;
  const paid = await sumActiveDebtPayments(db, debtId);
  if (paid > debt.principal) throw new Error('ERR_DEBT_OVERPAY');
  const nextStatus = computeStoredDebtStatus(debt.principal, paid, debt.status);
  if (nextStatus !== debt.status) await db.runAsync('UPDATE debts SET status = ? WHERE id = ?', [nextStatus, debtId]);
}

export interface ImportOptions {
  markOnboardingDone?: boolean;
}

/**
 * EC-13, BR-93: khôi phục nguyên tử trong một `withTransactionAsync`. Lỗi ở bất kỳ bước nào
 * thì rollback toàn bộ. Khoản trùng `id`/`month` chỉ bị ghi đè khi bản trong file có `updatedAt` mới hơn.
 */
export async function importSnapshotAtomic(
  payload: BackupPayload,
  currentSchemaVersion: number = CURRENT_SCHEMA_VERSION,
  now: Date = new Date(),
  newId: () => string = randomUUID,
  options?: ImportOptions,
): Promise<ImportSummary> {
  if (payload.schemaVersion > currentSchemaVersion) throw new Error('ERR_IMPORT_NEWER_SCHEMA');
  const upgraded =
    payload.schemaVersion < currentSchemaVersion ? upgradeBackupPayload(payload, currentSchemaVersion) : payload;
  const { transactions, monthlyBudgets, settings, appMeta, tags, transactionTags } = upgraded.data;
  const recurringRules = upgraded.data.recurringRules ?? [];
  const recurringOccurrences = upgraded.data.recurringOccurrences ?? [];
  const savingsGoals = upgraded.data.savingsGoals ?? [];
  const goalContributions = upgraded.data.goalContributions ?? [];
  const transactionSplits = upgraded.data.transactionSplits ?? [];
  const splitGroups = upgraded.data.splitGroups ?? [];
  const splitMembers = upgraded.data.splitMembers ?? [];
  const splitExpenses = upgraded.data.splitExpenses ?? [];
  const splitShares = upgraded.data.splitShares ?? [];
  const settlements = upgraded.data.settlements ?? [];
  const categories = upgraded.data.categories ?? [];
  const categoryBudgets = upgraded.data.categoryBudgets ?? [];
  const debts = upgraded.data.debts ?? [];
  const debtPayments = upgraded.data.debtPayments ?? [];
  const wallets = upgraded.data.wallets ?? [];

  const db = getDb();
  let importedTransactions = 0;
  let importedBudgets = 0;
  const writtenTransactionIds = new Set<string>();
  const totalProcessed =
    transactions.length +
    monthlyBudgets.length +
    recurringRules.length +
    recurringOccurrences.length +
    savingsGoals.length +
    goalContributions.length +
    splitGroups.length +
    splitExpenses.length +
    settlements.length +
    debts.length +
    debtPayments.length +
    wallets.length;

  await db.withTransactionAsync(async () => {
    // US23: danh mục nhập trước giao dịch để mọi `category_id` trong file đều có danh mục tương ứng.
    for (const category of categories) await importCategory(db, category);
    // US13a: ví nhập trước giao dịch để mọi `wallet_id` trong file đều có ví tương ứng.
    const walletIdMap = await importWallets(db, wallets);
    for (const t of transactions) {
      const existing = await db.getFirstAsync<{ updated_at: string }>(
        'SELECT updated_at FROM transactions WHERE id = ?',
        [t.id],
      );
      const values = [
        t.type,
        t.amount,
        // US23 (AC7): giữ danh mục thu của khoản INCOME; file cũ (<= v8) vốn đã là null.
        t.categoryId ?? null,
        t.note ?? null,
        t.date,
        t.createdAt,
        t.updatedAt,
        t.deletedAt ?? null,
        t.source ?? 'MANUAL',
        t.recurringOccurrenceId ?? null,
        Number(t.excludeFromReport === true),
        t.type === 'INCOME' ? (t.budgetMonth ?? null) : null,
        Number(t.hasSplits === true),
        // US13a/US13b: file cũ (<= v11) không có → ví mặc định / NULL.
        walletIdMap.get(t.walletId ?? DEFAULT_WALLET_ID) ?? (t.walletId ?? DEFAULT_WALLET_ID),
        t.transferPeerId ?? null,
        t.signedDelta ?? null,
      ];
      if (!existing) {
        await db.runAsync(
          `INSERT INTO transactions
             (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at, source,
              recurring_occurrence_id, exclude_from_report, budget_month, has_splits, wallet_id, transfer_peer_id,
              signed_delta)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [t.id, ...values],
        );
        importedTransactions += 1;
        writtenTransactionIds.add(t.id);
      } else if (isNewer(t.updatedAt, existing.updated_at)) {
        await db.runAsync(
          `UPDATE transactions SET type = ?, amount = ?, category_id = ?, note = ?, date = ?,
             created_at = ?, updated_at = ?, deleted_at = ?, source = ?, recurring_occurrence_id = ?,
             exclude_from_report = ?, budget_month = ?, has_splits = ?, wallet_id = ?, transfer_peer_id = ?,
             signed_delta = ? WHERE id = ?`,
          [...values, t.id],
        );
        importedTransactions += 1;
        writtenTransactionIds.add(t.id);
      }
    }

    // US22b: phần chia đi theo khoản cha vừa được ghi từ file (thay hoàn toàn); khoản giữ bản trên máy giữ phần cũ.
    await restoreSplits(db, transactionSplits, writtenTransactionIds);

    for (const b of monthlyBudgets) {
      const existing = await db.getFirstAsync<{ updated_at: string }>(
        'SELECT updated_at FROM monthly_budgets WHERE month = ?',
        [b.month],
      );
      if (!existing) {
        await db.runAsync(
          `INSERT INTO monthly_budgets (month, amount, source, created_at, updated_at, reserve_fixed_costs)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [b.month, b.amount, b.source, b.createdAt, b.updatedAt, Number(b.reserveFixedCosts ?? false)],
        );
        importedBudgets += 1;
      } else if (isNewer(b.updatedAt, existing.updated_at)) {
        await db.runAsync(
          `UPDATE monthly_budgets
           SET amount = ?, source = ?, created_at = ?, updated_at = ?, reserve_fixed_costs = ? WHERE month = ?`,
          [b.amount, b.source, b.createdAt, b.updatedAt, Number(b.reserveFixedCosts ?? false), b.month],
        );
        importedBudgets += 1;
      }
    }

    // File cũ (<= v4) không có hai mảng này: giữ nguyên nhãn trên máy.
    if (tags !== undefined || transactionTags !== undefined) {
      await restoreTags(db, tags ?? [], transactionTags, writtenTransactionIds);
    }
    for (const rule of recurringRules) await importRule(db, rule);
    for (const occ of recurringOccurrences) await importOccurrence(db, occ);
    for (const goal of savingsGoals) await importGoal(db, goal);
    for (const c of goalContributions) await importGoalContribution(db, c);
    for (const group of splitGroups) await importSplitGroup(db, group);
    for (const member of splitMembers) await importSplitMember(db, member);
    for (const expense of splitExpenses) await importSplitExpense(db, expense);
    for (const share of splitShares) await importSplitShare(db, share);
    for (const settlement of settlements) await importSettlement(db, settlement);
    for (const budget of categoryBudgets) await importCategoryBudget(db, budget, newId);
    const touchedDebtIds = new Set<string>();
    for (const debt of debts) {
      await importDebt(db, debt);
      touchedDebtIds.add(debt.id);
    }
    for (const payment of debtPayments) {
      await importDebtPayment(db, payment);
      touchedDebtIds.add(payment.debtId);
    }
    for (const debtId of touchedDebtIds) await verifyDebtInvariant(db, debtId);

    await restoreSettings(db, settings, walletIdMap, {
      markOnboardingDone: options?.markOnboardingDone,
      nowIso: now.toISOString(),
    });

    const meta = await db.getFirstAsync<{ first_open_date: string }>(
      'SELECT first_open_date FROM app_meta WHERE id = 1',
    );
    // Chỉ lùi ngày dùng đầu tiên về sớm hơn; `install_id` của máy luôn giữ nguyên (file không có `installId`).
    if (!meta) {
      await db.runAsync('INSERT INTO app_meta (id, install_id, first_open_date) VALUES (1, ?, ?)', [
        newId(),
        appMeta.firstOpenDate,
      ]);
    } else if (appMeta.firstOpenDate < meta.first_open_date) {
      await db.runAsync('UPDATE app_meta SET first_open_date = ? WHERE id = 1', [appMeta.firstOpenDate]);
    }

    await insertRecord(db, {
      id: newId(),
      kind: 'IMPORT_JSON',
      createdAt: now.toISOString(),
      schemaVersion: upgraded.schemaVersion,
      recordCount: totalProcessed,
      checksum: upgraded.checksum,
    });
  });

  return { importedTransactions, importedBudgets, totalProcessed };
}

export async function recordBackup(
  input: Omit<BackupRecord, 'id'>,
  newId: () => string = randomUUID,
): Promise<BackupRecord> {
  const record: BackupRecord = { id: newId(), ...input };
  const db = getDb();
  if (input.kind === 'EXPORT_JSON_FULL') {
    await db.withTransactionAsync(async () => {
      await insertRecord(db, record);
      // US27: xuất JSON đầy đủ thành công -> xoá trạng thái hoãn nhắc sao lưu.
      await db.runAsync('UPDATE settings SET backup_reminder_snoozed_until = NULL WHERE id = 1');
    });
    return record;
  }
  await insertRecord(db, record);
  return record;
}

export { getBackupReminderMetrics, getLastRestorableBackupRecord } from './backupReminder';

function toBackupRecord(row: BackupRecordRow): BackupRecord {
  return {
    id: row.id,
    kind: row.kind,
    createdAt: row.created_at,
    schemaVersion: row.schema_version,
    recordCount: row.record_count,
    checksum: row.checksum,
  };
}

export async function getLastBackupRecord(): Promise<BackupRecord | null> {
  const row = await getDb().getFirstAsync<BackupRecordRow>(
    `SELECT id, kind, created_at, schema_version, record_count, checksum
     FROM backup_records ORDER BY created_at DESC, rowid DESC LIMIT 1`,
  );
  return row ? toBackupRecord(row) : null;
}
