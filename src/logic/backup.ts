import { MAX_TAG_LENGTH, isTagColorKey } from '@/logic/tagSearch';
import type { MonthlyBudget, Settings, Tag, Transaction, TransactionTagLink } from '@/types';

/** US10: hàm thuần cho sao lưu/khôi phục. Không đọc DB, không đọc giờ máy, không gọi expo. */

export const BACKUP_APP_ID = 'vi-kheo';

export type BackupErrorCode = 'ERR_IMPORT_NEWER_SCHEMA' | 'ERR_IMPORT_INVALID_FILE';

/** BR-128: không có `installId` hay thông tin định danh. */
export interface BackupData {
  transactions: Transaction[];
  monthlyBudgets: MonthlyBudget[];
  settings: Settings;
  appMeta: { firstOpenDate: string };
  /** US24: tuỳ chọn; file `schemaVersion <= 3` không có hai mảng này vẫn hợp lệ. */
  tags?: Tag[];
  transactionTags?: TransactionTagLink[];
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
const TRANSACTION_TYPES: readonly string[] = ['EXPENSE', 'INCOME'];
const BUDGET_SOURCES: readonly string[] = ['MANUAL', 'COPIED_FROM_PREVIOUS'];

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
  };
}

function pickBudget(b: MonthlyBudget) {
  return { month: b.month, amount: b.amount, source: b.source, createdAt: b.createdAt, updatedAt: b.updatedAt };
}

function pickTag(t: Tag) {
  return { id: t.id, name: t.name, normalizedName: t.normalizedName, color: t.color, createdAt: t.createdAt };
}

function pickTagLink(l: TransactionTagLink) {
  return { transactionId: l.transactionId, tagId: l.tagId };
}

function pickSettings(s: Settings) {
  return {
    reminderEnabled: s.reminderEnabled,
    reminderTime: s.reminderTime,
    weekStartsOn: s.weekStartsOn,
    onboardingDoneAt: s.onboardingDoneAt ?? null,
    reminderInviteShownAt: s.reminderInviteShownAt ?? null,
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

function isValidTransaction(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isStr(v.id) && v.id !== '' &&
    isStr(v.type) && TRANSACTION_TYPES.includes(v.type) &&
    isAmount(v.amount) &&
    isNullableStr(v.categoryId) &&
    (v.note === undefined || v.note === null || (isStr(v.note) && v.note.length <= MAX_NOTE_LENGTH)) &&
    isStr(v.date) && isStr(v.createdAt) && isStr(v.updatedAt) &&
    (v.deletedAt === undefined || isNullableStr(v.deletedAt))
  );
}

function isValidBudget(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    isStr(v.month) && v.month !== '' &&
    isAmount(v.amount) &&
    isStr(v.source) && BUDGET_SOURCES.includes(v.source) &&
    isStr(v.createdAt) && isStr(v.updatedAt)
  );
}

function isValidSettings(v: unknown): boolean {
  if (!isObj(v)) return false;
  return (
    typeof v.reminderEnabled === 'boolean' &&
    isStr(v.reminderTime) &&
    (v.weekStartsOn === undefined || v.weekStartsOn === 'MONDAY') &&
    (v.onboardingDoneAt === undefined || isNullableStr(v.onboardingDoneAt)) &&
    (v.reminderInviteShownAt === undefined || isNullableStr(v.reminderInviteShownAt))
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
    (v.transactionTags === undefined || (Array.isArray(v.transactionTags) && v.transactionTags.every(isValidTagLink)))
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
