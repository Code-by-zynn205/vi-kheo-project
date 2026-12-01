import type { Debt, DebtDirection, DebtDisplayStatus, DebtPayment, DebtStatus } from '@/types';
import { addDays } from '@/utils/date';
import { formatMoney } from '@/utils/formatMoney';

/** US12: hàm thuần cho vay mượn bạn bè. Không đọc DB, không đọc giờ máy, không gọi expo. */

export const MAX_DEBT_NAME_LENGTH = 40;
export const MAX_DEBT_AMOUNT = 99_999_999;
export const MAX_DEBT_NOTE_LENGTH = 100;

/** BR-123: nhắc vay mượn lúc 09:00, tách khỏi nhắc ghi chép 21:00 (US05) và nhắc định kỳ 20:00 (US09a). */
export const DEBT_REMINDER_TIME = '09:00';
const DEBT_REMINDER_MINUTES = 9 * 60;
/** BR-127: mỗi ngày tối đa 3 thông báo cục bộ (US05 + định kỳ + vay mượn). */
export const MAX_NOTIFICATIONS_PER_DAY = 3;
/** BR-123: sau hạn, nhắc lại tối đa 1 lần / 3 ngày. */
export const DEBT_OVERDUE_REMINDER_INTERVAL_DAYS = 3;
const DEFAULT_WINDOW_DAYS = 7;

/** BR-70: trạng thái LƯU trong DB (không bao giờ là OVERDUE — BR-74). `FORGIVEN` là trạng thái cuối. */
export function computeStoredDebtStatus(principal: number, paidAmount: number, currentStatus: DebtStatus): DebtStatus {
  if (currentStatus === 'FORGIVEN') return 'FORGIVEN';
  if (paidAmount <= 0) return 'OPEN';
  if (paidAmount >= principal) return 'SETTLED';
  return 'PARTIALLY_PAID';
}

export interface DebtSummary {
  debt: Debt;
  paidAmount: number;
  remainingAmount: number;
  storedStatus: DebtStatus;
  displayStatus: DebtDisplayStatus;
  isOverdue: boolean;
}

/**
 * BR-70, BR-74: tổng đã trả / còn lại và trạng thái hiển thị. `OVERDUE` chỉ tính động khi khoản còn nợ
 * (`OPEN` / `PARTIALLY_PAID`), có hạn và hạn < `today`; KHÔNG lưu vào DB.
 */
export function computeDebtSummary(debt: Debt, payments: readonly DebtPayment[], today: string): DebtSummary {
  let paidAmount = 0;
  for (const payment of payments) {
    if (payment.deletedAt === null && payment.debtId === debt.id) paidAmount += payment.amount;
  }
  const remainingAmount = Math.max(0, debt.principal - paidAmount);
  const storedStatus = computeStoredDebtStatus(debt.principal, paidAmount, debt.status);
  const isOverdue =
    (storedStatus === 'OPEN' || storedStatus === 'PARTIALLY_PAID') && debt.dueDate !== null && debt.dueDate < today;
  const displayStatus: DebtDisplayStatus = isOverdue ? 'OVERDUE' : storedStatus;
  return { debt, paidAmount, remainingAmount, storedStatus, displayStatus, isOverdue };
}

export type DebtPaymentValidation =
  | { ok: true }
  | { ok: false; code: 'ERR_INVALID_AMOUNT' | 'ERR_DEBT_OVERPAY'; message?: string };

/** BR-71 (AC2): không trả quá số còn nợ. */
export function validateDebtPayment(amount: number, remainingAmount: number): DebtPaymentValidation {
  if (!Number.isInteger(amount) || amount < 1) return { ok: false, code: 'ERR_INVALID_AMOUNT' };
  if (amount > remainingAmount) {
    return { ok: false, code: 'ERR_DEBT_OVERPAY', message: `Chỉ còn nợ ${formatMoney(remainingAmount)}` };
  }
  return { ok: true };
}

export type DebtDatesValidation = { ok: true } | { ok: false; code: 'ERR_DEBT_DUE_BEFORE_START' };

export function validateDebtDates(startDate: string, dueDate: string | null): DebtDatesValidation {
  if (dueDate !== null && dueDate < startDate) return { ok: false, code: 'ERR_DEBT_DUE_BEFORE_START' };
  return { ok: true };
}

export interface DebtDirectionSummary {
  iOweTotal: number;
  owedToMeTotal: number;
  iOweCount: number;
  owedToMeCount: number;
}

/** Tổng còn nợ theo chiều: chỉ khoản chưa xoá mềm và đang `OPEN` / `PARTIALLY_PAID` (kể cả quá hạn). */
export function summarizeDebtsByDirection(
  debts: readonly Debt[],
  payments: readonly DebtPayment[],
  today: string,
): DebtDirectionSummary {
  const result: DebtDirectionSummary = { iOweTotal: 0, owedToMeTotal: 0, iOweCount: 0, owedToMeCount: 0 };
  for (const debt of debts) {
    if (debt.deletedAt !== null) continue;
    const summary = computeDebtSummary(debt, payments, today);
    if (summary.storedStatus !== 'OPEN' && summary.storedStatus !== 'PARTIALLY_PAID') continue;
    if (debt.direction === 'I_OWE') {
      result.iOweTotal += summary.remainingAmount;
      result.iOweCount += 1;
    } else {
      result.owedToMeTotal += summary.remainingAmount;
      result.owedToMeCount += 1;
    }
  }
  return result;
}

export type DebtReminderKind = 'DUE_SOON' | 'OVERDUE';

export interface DebtReminderSlot {
  slot: string; // `YYYY-MM-DDT09:00`, giờ địa phương.
  kind: DebtReminderKind; // `DUE_SOON` nếu trong ngày có khoản sắp đến hạn, ngược lại `OVERDUE`.
  debtIds: string[];
  title: string;
  body: string;
}

export interface BuildDebtReminderInput {
  debts: readonly Debt[];
  payments: readonly DebtPayment[];
  today: string;
  nowMinutes: number;
  reservedSlotsPerDate?: Readonly<Record<string, number>>;
  windowDays?: number;
}

const shortDate = (date: string): string => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

function diffDays(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / 86_400_000);
}

interface ReminderItem {
  debt: Debt;
  remainingAmount: number;
  kind: DebtReminderKind;
}

function reminderMessage(direction: DebtDirection, item: ReminderItem): { title: string; body: string } {
  const { debt, remainingAmount, kind } = item;
  const amount = formatMoney(remainingAmount);
  const due = debt.dueDate === null ? '' : shortDate(debt.dueDate);
  if (kind === 'DUE_SOON') {
    return {
      title: 'Khoản vay sắp đến hạn',
      body:
        direction === 'I_OWE'
          ? `Mình nợ ${debt.counterpartyName} ${amount}, hạn trả ngày ${due}.`
          : `${debt.counterpartyName} còn nợ mình ${amount}, hạn trả ngày ${due}.`,
    };
  }
  return {
    title: 'Khoản vay đã quá hạn',
    body:
      direction === 'I_OWE'
        ? `Mình nợ ${debt.counterpartyName} ${amount}, đã quá hạn từ ngày ${due}.`
        : `${debt.counterpartyName} còn nợ mình ${amount}, đã quá hạn từ ngày ${due}.`,
  };
}

/**
 * BR-123, BR-127: nhắc lúc 09:00 cho khoản chưa xoá mềm, còn nợ, có hạn, trong `windowDays` ngày kể từ `today`.
 * - Trước hạn 1 ngày: nhắc `DUE_SOON`.
 * - Quá hạn: nhắc ở ngày quá hạn thứ 1, 4, 7… (tối đa 1 lần / 3 ngày) — mốc tính theo hạn nên ổn định giữa các lần đồng bộ.
 * Mỗi ngày tối đa 1 thông báo vay mượn (nhiều khoản gộp lại); ngày đã đủ 3 thông báo (gồm `reservedSlotsPerDate`) thì bỏ.
 */
export function buildDebtReminderSlots(input: BuildDebtReminderInput): DebtReminderSlot[] {
  const { debts, payments, today, nowMinutes, reservedSlotsPerDate = {} } = input;
  const windowDays = Math.max(1, input.windowDays ?? DEFAULT_WINDOW_DAYS);

  const open: { debt: Debt; remainingAmount: number }[] = [];
  for (const debt of debts) {
    if (debt.deletedAt !== null || debt.dueDate === null) continue;
    const summary = computeDebtSummary(debt, payments, today);
    if (summary.storedStatus !== 'OPEN' && summary.storedStatus !== 'PARTIALLY_PAID') continue;
    open.push({ debt, remainingAmount: summary.remainingAmount });
  }

  const slots: DebtReminderSlot[] = [];
  for (let offset = 0; offset < windowDays; offset += 1) {
    const date = addDays(today, offset);
    if (date === today && nowMinutes >= DEBT_REMINDER_MINUTES) continue;
    if ((reservedSlotsPerDate[date] ?? 0) >= MAX_NOTIFICATIONS_PER_DAY) continue;

    const items: ReminderItem[] = [];
    for (const { debt, remainingAmount } of open) {
      const dueDate = debt.dueDate as string;
      if (date === addDays(dueDate, -1)) {
        items.push({ debt, remainingAmount, kind: 'DUE_SOON' });
      } else if (date > dueDate) {
        const daysOverdue = diffDays(dueDate, date);
        if ((daysOverdue - 1) % DEBT_OVERDUE_REMINDER_INTERVAL_DAYS === 0) {
          items.push({ debt, remainingAmount, kind: 'OVERDUE' });
        }
      }
    }
    if (items.length === 0) continue;

    items.sort(
      (a, b) =>
        Number(b.kind === 'DUE_SOON') - Number(a.kind === 'DUE_SOON') ||
        (a.debt.dueDate as string).localeCompare(b.debt.dueDate as string) ||
        a.debt.id.localeCompare(b.debt.id),
    );
    const [first] = items;
    const message =
      items.length === 1
        ? reminderMessage(first.debt.direction, first)
        : { title: 'Nhắc khoản vay mượn', body: `Bạn có ${items.length} khoản vay mượn cần chú ý.` };
    slots.push({
      slot: `${date}T${DEBT_REMINDER_TIME}`,
      kind: first.kind,
      debtIds: items.map((item) => item.debt.id),
      ...message,
    });
  }
  return slots;
}
