export type TransactionType = 'EXPENSE' | 'INCOME';

export type CategoryId =
  | 'an_uong'
  | 'di_chuyen'
  | 'nha_tro'
  | 'hoc_tap'
  | 'mua_sam'
  | 'khac';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number; // Số nguyên VND, 1..99_999_999.
  categoryId: CategoryId | null; // Có danh mục với EXPENSE, null với INCOME.
  note?: string; // Đã trim, tối đa 100 ký tự, bỏ trống nếu rỗng.
  date: string; // YYYY-MM-DD theo giờ địa phương.
  createdAt: string; // ISO 8601.
  updatedAt: string; // ISO 8601.
  deletedAt: string | null;
}

export type BudgetSource = 'MANUAL' | 'COPIED_FROM_PREVIOUS';

export interface MonthlyBudget {
  month: string; // YYYY-MM.
  amount: number; // Số nguyên VND, 1..99_999_999.
  source: BudgetSource;
  createdAt: string;
  updatedAt: string;
}

export type WeekStartsOn = 'MONDAY';

export interface Settings {
  reminderEnabled: boolean;
  reminderTime: string; // Mặc định 21:00.
  weekStartsOn: WeekStartsOn;
  onboardingDoneAt: string | null;
  reminderInviteShownAt: string | null; // ISO 8601; null = chưa mời bật nhắc (US05, AC6).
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
