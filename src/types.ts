/** US13a/US13b: thêm chuyển tiền giữa ví (cặp TRANSFER_OUT/TRANSFER_IN) và điều chỉnh số dư (ADJUSTMENT). */
export type TransactionType = 'EXPENSE' | 'INCOME' | 'TRANSFER_OUT' | 'TRANSFER_IN' | 'ADJUSTMENT';

// US13a (E02): ví tiền. Số dư KHÔNG lưu cứng, luôn tính lại từ giao dịch (BR-06, BR-34).
export type WalletType = 'CASH' | 'BANK' | 'EWALLET' | 'SAVINGS' | 'OTHER';
export type WalletStatus = 'ACTIVE' | 'ARCHIVED';

export interface Wallet {
  id: string;
  name: string; // 1..30 ký tự (đã trim).
  normalizedName: string; // trim().toLowerCase(), duy nhất (ERR_NAME_DUPLICATE).
  type: WalletType;
  openingBalance: number; // Số nguyên VND 0..999_999_999 (siêu dữ liệu; số dư thật nằm ở ADJUSTMENT ban đầu).
  includeInBudget: boolean; // Mặc định true, riêng SAVINGS mặc định false.
  status: WalletStatus;
  sortOrder: number;
  createdAt: string; // ISO 8601.
  updatedAt: string; // ISO 8601.
}

export type BuiltinCategoryId =
  | 'an_uong'
  | 'di_chuyen'
  | 'nha_tro'
  | 'hoc_tap'
  | 'mua_sam'
  | 'khac';

export type BuiltinIncomeCategoryId = 'thu_nhap';

/**
 * US23: 6 mã chi hệ thống, `thu_nhap` và UUID danh mục tự tạo, mà không vỡ code cũ.
 * `thu_nhap` thuộc `string & {}` nên không liệt kê riêng: nếu liệt kê, `Record<CategoryId, string>` (vd. `categoryColors`
 * trong `src/theme/colors.ts`, thuộc FE) sẽ bắt buộc có khoá `thu_nhap` và vỡ typecheck. Dùng `BuiltinIncomeCategoryId` khi cần.
 */
export type CategoryId = BuiltinCategoryId | (string & {});

export type CategoryKind = 'EXPENSE' | 'INCOME';
export type CategoryColorKey =
  | 'an_uong'
  | 'di_chuyen'
  | 'nha_tro'
  | 'hoc_tap'
  | 'mua_sam'
  | 'khac'
  | 'primary'
  | 'success';
export type CategoryIconKey =
  | 'an_uong'
  | 'di_chuyen'
  | 'nha_tro'
  | 'hoc_tap'
  | 'mua_sam'
  | 'khac'
  | 'wallet'
  | 'bolt'
  | 'target';

// US23 (E04 R2.2): danh mục tối đa 2 cấp; 6 danh mục chi + `thu_nhap` là danh mục hệ thống (BR-40).
export interface Category {
  id: CategoryId;
  kind: CategoryKind;
  name: string; // 1..30 ký tự (đã trim).
  normalizedName: string; // Chữ thường chuẩn hoá để chống trùng trong cùng kind + parentId.
  iconKey: CategoryIconKey;
  colorKey: CategoryColorKey;
  parentId: CategoryId | null; // null = cấp 1; non-null = cấp 2.
  sortOrder: number;
  isSystem: boolean; // Không xoá được (BR-40).
  hidden: boolean; // Ẩn khỏi màn nhập, vẫn hiện trong Báo cáo & Lịch sử.
  createdAt: string; // ISO 8601.
  updatedAt: string; // ISO 8601.
}

export interface CategoryMergeRecord {
  id: string;
  sourceCategoryId: CategoryId;
  targetCategoryId: CategoryId;
  kind: CategoryKind;
  mergedAt: string; // ISO 8601.
  expiresAt: string; // mergedAt + 24 giờ (BR-42).
  undoneAt: string | null;
}

// US14 (E04 R2.2): hạn mức từng danh mục chi cấp 1 theo tháng.
export type CategoryRolloverPolicy = 'NONE' | 'CARRY_LEFTOVER';
export type CategoryBudgetStatus = 'SAFE' | 'WARNING' | 'OVER';

export interface CategoryBudget {
  id: string;
  month: string; // YYYY-MM.
  categoryId: CategoryId; // Danh mục chi cấp 1.
  amount: number; // Số nguyên VND, 1_000..99_999_999.
  rolloverPolicy: CategoryRolloverPolicy; // Mặc định 'NONE'.
  alertAtPercent: number; // Số nguyên 50..100, mặc định 70.
  createdAt: string;
  updatedAt: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number; // Số nguyên VND, 1..99_999_999.
  categoryId: CategoryId | null; // Có danh mục với EXPENSE; INCOME có thể gắn danh mục thu (US23 AC7) hoặc null.
  note?: string; // Đã trim, tối đa 100 ký tự, bỏ trống nếu rỗng.
  date: string; // YYYY-MM-DD theo giờ địa phương.
  createdAt: string; // ISO 8601.
  updatedAt: string; // ISO 8601.
  deletedAt: string | null;
  // US09a (R2, tương thích ngược): vắng mặt = 'MANUAL' / null.
  source?: TransactionSource;
  recurringOccurrenceId?: string | null; // Lần phát sinh định kỳ đã sinh ra khoản này (EC-16).
  // US22a/US22b (R2, tương thích ngược): chỉ có mặt khi khác mặc định (false / null).
  excludeFromReport?: boolean; // Khoản chi không tính vào báo cáo danh mục (BR-16); vẫn trừ hạn mức ngày.
  budgetMonth?: string | null; // 'YYYY-MM': khoản thu tính vào quỹ tháng sau (PD4).
  hasSplits?: boolean; // true: khoản chi chia nhiều danh mục, `categoryId = null`.
  // US13a/US13b (tương thích ngược: vắng mặt = 'wallet_default' / null).
  walletId?: string;
  transferPeerId?: string | null; // Id dòng đối ứng của cặp TRANSFER_OUT/TRANSFER_IN.
  signedDelta?: number | null; // Dùng cho ADJUSTMENT (âm hoặc dương); `amount = |signedDelta|`.
}

// US22b (E07): một phần của khoản chi chia nhiều danh mục.
export interface TransactionSplit {
  id: string;
  transactionId: string;
  categoryId: CategoryId;
  amount: number; // Số nguyên VND > 0.
  note?: string; // Đã trim, tối đa 100 ký tự.
}

export interface TransactionSplitInput {
  categoryId: CategoryId;
  amount: number;
  note?: string;
}

export type TransactionSource = 'MANUAL' | 'RECURRING' | 'SPLIT' | 'DEBT'; // US15: 'SPLIT' = phần của mình trong khoản chung (BR-84). US12: 'DEBT' = xoá nợ ghi vào chi Khác (BR-75).

export type BudgetSource = 'MANUAL' | 'COPIED_FROM_PREVIOUS';

export interface MonthlyBudget {
  month: string; // YYYY-MM.
  amount: number; // Số nguyên VND, 1..99_999_999.
  source: BudgetSource;
  createdAt: string;
  updatedAt: string;
  reserveFixedCosts?: boolean; // US09b: dành sẵn khoản cố định (mặc định false, công thức 10.2).
}

export type WeekStartsOn = 'MONDAY';

/** US26: chế độ ngân sách (hạn mức ngày hay chỉ xem ngân sách tháng). */
export type BudgetMode = 'DAILY_ALLOWANCE' | 'MONTHLY_ONLY';
/** US26: giao diện sáng/tối. */
export type ThemeMode = 'SYSTEM' | 'LIGHT' | 'DARK';

export interface Settings {
  reminderEnabled: boolean;
  reminderTime: string; // 'HH:mm', mặc định '21:00' (US26: người dùng tự chọn).
  weekStartsOn: WeekStartsOn;
  onboardingDoneAt: string | null;
  reminderInviteShownAt: string | null; // ISO 8601; null = chưa mời bật nhắc (US05, AC6).
  // US26 (tương thích ngược: vắng mặt trong dữ liệu cũ = 'DAILY_ALLOWANCE' / 'SYSTEM').
  budgetMode?: BudgetMode;
  themeMode?: ThemeMode;
  // US13a (tương thích ngược: vắng mặt = 'wallet_default').
  defaultWalletId?: string;
  // US27 (tương thích ngược: trạng thái hoãn nhắc sao lưu trên máy, không xuất vào file backup).
  backupReminderSnoozedUntil?: string | null;
}

export interface AppMeta {
  installId: string;
  firstOpenDate: string; // YYYY-MM-DD.
  schemaVersion: number;
}

// US10 (E19): lịch sử sao lưu/khôi phục trên máy; không lưu nội dung giao dịch.
export type BackupKind = 'EXPORT_JSON_FULL' | 'EXPORT_CSV' | 'IMPORT_JSON';

export interface BackupRecord {
  id: string;
  kind: BackupKind;
  createdAt: string; // ISO 8601.
  schemaVersion: number;
  recordCount: number;
  checksum: string | null; // SHA-256 hex của phần `data` JSON; null với CSV.
}

// US24 (E08): nhãn `#tag` gắn cho giao dịch, tối đa 5 nhãn mỗi khoản.
export type TagColorKey = 'primary' | 'an_uong' | 'di_chuyen' | 'nha_tro' | 'hoc_tap' | 'mua_sam' | 'khac';

export interface Tag {
  id: string;
  name: string; // 1..20 ký tự, đã bỏ dấu `#` đầu và trim.
  normalizedName: string; // Chữ thường không dấu để chặn trùng hoa/thường và dấu.
  color: TagColorKey; // Chỉ khóa màu hợp lệ trong token design-system, không lưu hex tùy ý.
  createdAt: string; // ISO 8601.
}

export interface TransactionTagLink {
  transactionId: string;
  tagId: string;
}

// US09a (E10, E11): quy tắc định kỳ và các lần phát sinh.
export type RecurringFrequency = 'DAILY' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'YEARLY';
export type RecurringPostingMode = 'CONFIRM' | 'AUTO';
export type RecurringRuleStatus = 'ACTIVE' | 'PAUSED' | 'ENDED';
export type RecurringOccurrenceStatus = 'PENDING' | 'POSTED' | 'SKIPPED';

export interface RecurringRule {
  id: string;
  type: TransactionType;
  amount: number; // Số nguyên VND, 1..99_999_999.
  amountIsEstimate: boolean;
  categoryId: CategoryId | null; // EXPENSE phải có danh mục; INCOME là null.
  note?: string; // Đã trim, tối đa 100 ký tự.
  frequency: RecurringFrequency;
  interval: number; // >= 1, mặc định 1.
  startDate: string; // YYYY-MM-DD.
  endDate: string | null; // YYYY-MM-DD | null.
  maxOccurrences: number | null; // >= 1 | null.
  dayOfMonth: number | null; // 1..31 cho MONTHLY (và tuỳ chọn cho YEARLY), null nếu không dùng.
  postingMode: RecurringPostingMode; // Mặc định 'CONFIRM'.
  remindDaysBefore: number; // Số nguyên 0..7.
  isFixedCost: boolean; // Dùng cho US09b.
  nextDueDate: string | null; // YYYY-MM-DD | null (null khi ENDED).
  generatedCount: number; // Số kỳ đã tới hạn tính đến nay.
  status: RecurringRuleStatus;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringOccurrence {
  id: string;
  ruleId: string;
  dueDate: string; // YYYY-MM-DD; duy nhất theo (ruleId, dueDate) — BR-52.
  expectedAmount: number; // Số nguyên VND.
  status: RecurringOccurrenceStatus;
  transactionId: string | null;
  createdAt: string;
  updatedAt: string;
}

// US11 (E12, E13): mục tiêu tiết kiệm và các lần góp/rút.
export type SavingsGoalStatus = 'ACTIVE' | 'ACHIEVED' | 'CANCELLED';
export type GoalContributionDirection = 'DEPOSIT' | 'WITHDRAW';

export interface SavingsGoal {
  id: string;
  name: string; // 1..40 ký tự (đã trim).
  targetAmount: number; // Số nguyên VND 10_000..999_999_999.
  targetDate: string | null; // YYYY-MM-DD | null (> today khi tạo).
  reserveMonthly: boolean; // Trừ phần cần góp tháng này khỏi hạn mức ngày (BR-63, mục 10.2).
  status: SavingsGoalStatus;
  lastCelebratedAt: string | null; // ISO 8601 (BR-124: chống chúc mừng lại trong 30 ngày).
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface GoalContribution {
  id: string;
  goalId: string;
  amount: number; // Số nguyên VND > 0.
  date: string; // YYYY-MM-DD.
  direction: GoalContributionDirection;
  note?: string; // <= 100 ký tự.
  createdAt: string;
  deletedAt: string | null;
}

// US15 (E16, E17, E18): chia tiền nhóm phòng trọ. Chỉ lưu tên gọi, không thu SĐT/email.
export type SplitGroupStatus = 'ACTIVE' | 'ARCHIVED';
export type SplitMethod = 'EQUAL' | 'EXACT' | 'PERCENT';

export interface SplitGroup {
  id: string;
  name: string; // 1..40 ký tự.
  status: SplitGroupStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SplitMember {
  id: string;
  groupId: string;
  displayName: string; // 1..30 ký tự (chỉ tên gọi, không thu SĐT/email).
  isMe: boolean; // Đúng 1 thành viên isMe = true trong mỗi nhóm.
  createdAt: string;
}

export interface SplitExpense {
  id: string;
  groupId: string;
  payerMemberId: string;
  amount: number; // Số nguyên VND, 1..99_999_999.
  note?: string; // <= 100 ký tự.
  categoryId: CategoryId; // Mặc định 'khac' hoặc danh mục chọn để ghi phần của mình.
  splitMethod: SplitMethod;
  date: string; // YYYY-MM-DD.
  myTransactionId: string | null; // BR-84: id giao dịch cá nhân chỉ chứa phần của mình (nếu bật).
  createdAt: string;
  deletedAt: string | null;
}

export interface SplitShare {
  id: string;
  expenseId: string;
  memberId: string;
  shareAmount: number; // Số nguyên VND >= 0; tổng các share = expense.amount.
  percent?: number | null; // Dùng khi splitMethod === 'PERCENT'.
}

export interface Settlement {
  id: string;
  groupId: string;
  fromMemberId: string;
  toMemberId: string;
  amount: number; // Số nguyên VND > 0.
  date: string; // YYYY-MM-DD.
  note?: string;
  createdAt: string;
  deletedAt: string | null;
}

// US12 (E14, E15): vay mượn bạn bè. Chỉ lưu tên gọi, không thu SĐT.
export type DebtDirection = 'I_OWE' | 'OWED_TO_ME';
export type DebtStatus = 'OPEN' | 'PARTIALLY_PAID' | 'SETTLED' | 'FORGIVEN';
/** BR-74: OVERDUE chỉ tính động khi hiển thị, KHÔNG lưu vào cột `status`. */
export type DebtDisplayStatus = DebtStatus | 'OVERDUE';

export interface Debt {
  id: string;
  direction: DebtDirection;
  counterpartyName: string; // 1..40 ký tự (chỉ tên gọi, không thu SĐT).
  principal: number; // Số nguyên VND 1..99_999_999.
  startDate: string; // YYYY-MM-DD.
  dueDate: string | null; // YYYY-MM-DD | null (>= startDate nếu có).
  note?: string; // <= 100 ký tự.
  affectsWallet: boolean; // Mặc định false (dành cho đa ví US13a); dù bật/tắt vẫn không đổi hạn mức ngày (BR-72/73).
  status: DebtStatus;
  forgiveTransactionId: string | null; // BR-75: id giao dịch chi Khác nếu bật khi xoá nợ OWED_TO_ME.
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface DebtPayment {
  id: string;
  debtId: string;
  amount: number; // Số nguyên VND 1..99_999_999.
  date: string; // YYYY-MM-DD.
  note?: string; // <= 100 ký tự.
  createdAt: string;
  deletedAt: string | null;
}
