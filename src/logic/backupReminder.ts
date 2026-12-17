import { addDays } from '@/utils/date';

/** US27: logic thuần đánh giá thẻ nhắc sao lưu định kỳ trên HomeScreen. Không đọc DB hay giờ máy. */

export const BACKUP_REMINDER_INTERVAL_DAYS = 7;
export const BACKUP_REMINDER_MIN_NEW_TX = 20;
export const BACKUP_REMINDER_SNOOZE_DAYS = 7;

export type BackupReminderReason = 'TIME_ELAPSED' | 'TX_THRESHOLD';

export interface BackupReminderInput {
  today: string;
  firstOpenDate: string;
  lastBackupDate: string | null;
  newTransactionsSinceBackup: number;
  totalActiveTransactions: number;
  snoozedUntil: string | null;
}

export interface BackupReminderState {
  visible: boolean;
  reason: BackupReminderReason | null;
  hasBackedUp: boolean;
  daysSinceBackup: number;
  newTransactionsSinceBackup: number;
}

export const HIDDEN_BACKUP_REMINDER: BackupReminderState = {
  visible: false,
  reason: null,
  hasBackedUp: false,
  daysSinceBackup: 0,
  newTransactionsSinceBackup: 0,
};

const MS_PER_DAY = 86_400_000;

/** Số ngày nguyên giữa hai mốc `'YYYY-MM-DD'` (âm nếu `toDate < fromDate`). */
export function daysBetween(fromDate: string, toDate: string): number {
  const fromMs = Date.parse(`${fromDate}T00:00:00.000Z`);
  const toMs = Date.parse(`${toDate}T00:00:00.000Z`);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return 0;
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

/** Mốc ngày hết hoãn nhắc khi người dùng bấm "Để sau" (`today + 7 ngày`). */
export function nextBackupSnoozeDate(today: string): string {
  return addDays(today, BACKUP_REMINDER_SNOOZE_DAYS);
}

/**
 * Đánh giá xem có nên hiện `BackupReminderCard` hay không:
 * - Không bao giờ nhắc khi chưa có giao dịch hoạt động (`totalActiveTransactions <= 0`).
 * - Đang trong thời gian hoãn (`today < snoozedUntil`) thì ẩn.
 * - Hiện khi có >= 20 giao dịch mới/cập nhật chưa sao lưu JSON, hoặc >= 7 ngày kể từ lần sao lưu JSON gần nhất
 *   (hoặc `firstOpenDate` nếu chưa từng sao lưu) và có ít nhất 1 giao dịch mới/cập nhật.
 */
export function evaluateBackupReminder(input: BackupReminderInput): BackupReminderState {
  if (input.totalActiveTransactions <= 0) return HIDDEN_BACKUP_REMINDER;

  const hasBackedUp = input.lastBackupDate !== null;
  const referenceDate = input.lastBackupDate ?? input.firstOpenDate;
  const daysSinceBackup = Math.max(0, daysBetween(referenceDate, input.today));
  const newCount = Math.max(0, input.newTransactionsSinceBackup);

  const build = (visible: boolean, reason: BackupReminderReason | null): BackupReminderState => ({
    visible,
    reason,
    hasBackedUp,
    daysSinceBackup,
    newTransactionsSinceBackup: newCount,
  });

  if (input.snoozedUntil !== null && input.today < input.snoozedUntil) {
    return build(false, null);
  }
  if (newCount >= BACKUP_REMINDER_MIN_NEW_TX) {
    return build(true, 'TX_THRESHOLD');
  }
  if (daysSinceBackup >= BACKUP_REMINDER_INTERVAL_DAYS && newCount > 0) {
    return build(true, 'TIME_ELAPSED');
  }
  return build(false, null);
}

/** Dòng phụ giải thích lý do nhắc sao lưu theo đúng trạng thái. */
export function formatBackupReminderSubtitle(state: BackupReminderState): string {
  if (state.reason === 'TX_THRESHOLD') {
    return `Bạn có ${state.newTransactionsSinceBackup} giao dịch mới chưa sao lưu.`;
  }
  if (!state.hasBackedUp) {
    return 'Bạn chưa từng sao lưu dữ liệu trên máy này.';
  }
  return `Đã ${state.daysSinceBackup} ngày kể từ lần sao lưu gần nhất.`;
}
