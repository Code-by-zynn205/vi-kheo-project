import type { GoalContribution, SavingsGoal } from '@/types';
import { monthOf } from '@/utils/date';

/**
 * US11 (E12, E13): hàm thuần cho mục tiêu tiết kiệm. Không đọc DB, không đọc giờ máy
 * (`today`/`now` luôn là tham số). Tiền là số nguyên VND.
 */

export const MIN_GOAL_AMOUNT = 10_000;
export const MAX_GOAL_AMOUNT = 999_999_999;
export const MAX_GOAL_NAME_LENGTH = 40;
export const CELEBRATION_COOLDOWN_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;
const ROUNDING_STEP = 1000;

/** BR-60: `sum(DEPOSIT) - sum(WITHDRAW)` của các bản ghi chưa xoá mềm, không bao giờ âm. */
export function computeSavedAmount(contributions: readonly GoalContribution[]): number {
  let total = 0;
  for (const c of contributions) {
    if (c.deletedAt !== null) continue;
    total += c.direction === 'DEPOSIT' ? c.amount : -c.amount;
  }
  return Math.max(0, total);
}

function monthIndex(month: string): number {
  return Number(month.slice(0, 4)) * 12 + (Number(month.slice(5, 7)) - 1);
}

/** Số tháng từ tháng của `today` tới tháng của `targetDate`, tính cả tháng hiện tại, tối thiểu 1. */
export function monthsRemaining(today: string, targetDate: string): number {
  return Math.max(1, monthIndex(monthOf(targetDate)) - monthIndex(monthOf(today)) + 1);
}

/** BR-62: số cần góp mỗi tháng, làm tròn LÊN 1.000đ để không trễ hạn. */
export function computeRequiredMonthly(remaining: number, monthsLeft: number): number {
  if (remaining <= 0) return 0;
  return Math.ceil(remaining / Math.max(1, monthsLeft) / ROUNDING_STEP) * ROUNDING_STEP;
}

/** BR-124: chỉ chúc mừng lại khi đã qua ít nhất 30 ngày kể từ lần chúc mừng trước. */
export function shouldCelebrateAchievement(lastCelebratedAt: string | null, nowIso: string): boolean {
  if (lastCelebratedAt === null) return true;
  const last = Date.parse(lastCelebratedAt);
  const now = Date.parse(nowIso);
  if (Number.isNaN(last) || Number.isNaN(now)) return true;
  return now - last >= CELEBRATION_COOLDOWN_DAYS * DAY_MS;
}

export interface GoalProgress {
  savedAmount: number;
  remaining: number;
  percent: number;
  monthsLeft: number | null;
  requiredMonthly: number | null;
  isBehindSchedule: boolean;
}

function dayNumber(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00.000Z`) / DAY_MS);
}

function computeIsBehindSchedule(goal: SavingsGoal, savedAmount: number, today: string): boolean {
  if (goal.status !== 'ACTIVE' || goal.targetDate === null) return false;
  if (today > goal.targetDate) return true;

  const created = goal.createdAt.slice(0, 10);
  // Chỉ so tiến độ theo thời gian khi đã trôi qua ít nhất 1 tháng lịch kể từ ngày tạo.
  if (monthIndex(monthOf(today)) - monthIndex(monthOf(created)) < 1) return false;
  const totalDays = dayNumber(goal.targetDate) - dayNumber(created);
  if (totalDays <= 0) return false;
  const elapsedDays = Math.min(totalDays, Math.max(0, dayNumber(today) - dayNumber(created)));
  const expectedByElapsed = Math.floor((goal.targetAmount * elapsedDays) / totalDays);
  return savedAmount < expectedByElapsed;
}

export function computeGoalProgress(
  goal: SavingsGoal,
  contributions: readonly GoalContribution[],
  today: string,
): GoalProgress {
  const savedAmount = computeSavedAmount(contributions);
  const remaining = Math.max(0, goal.targetAmount - savedAmount);
  const percent =
    goal.targetAmount <= 0 ? 0 : Math.min(100, Math.round((savedAmount * 100) / goal.targetAmount));
  const monthsLeft = goal.targetDate === null ? null : monthsRemaining(today, goal.targetDate);
  const requiredMonthly = monthsLeft === null ? null : computeRequiredMonthly(remaining, monthsLeft);
  return {
    savedAmount,
    remaining,
    percent,
    monthsLeft,
    requiredMonthly,
    isBehindSchedule: computeIsBehindSchedule(goal, savedAmount, today),
  };
}

function netAmount(contributions: readonly GoalContribution[]): number {
  let total = 0;
  for (const c of contributions) {
    if (c.deletedAt !== null) continue;
    total += c.direction === 'DEPOSIT' ? c.amount : -c.amount;
  }
  return total;
}

/**
 * BR-63, AC6, G4: phần còn thiếu phải dành sẵn trong `month` cho một mục tiêu (`contributions` là của chính mục tiêu đó).
 * Đã góp trong tháng thì trừ dần vào phần cần góp, nên không bao giờ trừ đúp vào hạn mức ngày.
 */
export function computeMonthlyGoalReserveRemaining(
  goal: SavingsGoal,
  contributions: readonly GoalContribution[],
  month: string,
  today: string,
): number {
  if (goal.status !== 'ACTIVE' || !goal.reserveMonthly || goal.targetDate === null) return 0;
  const monthStart = `${month}-01`;
  const savedBeforeMonth = computeSavedAmount(contributions.filter((c) => c.date < monthStart));
  const remainingAtMonthStart = Math.max(0, goal.targetAmount - savedBeforeMonth);
  const requiredAtMonthStart = computeRequiredMonthly(
    remainingAtMonthStart,
    monthsRemaining(today, goal.targetDate),
  );
  const netDepositedInMonth = netAmount(contributions.filter((c) => monthOf(c.date) === month));
  return Math.max(0, requiredAtMonthStart - Math.max(0, netDepositedInMonth));
}

export interface GoalsFundImpact {
  netContributionInMonth: number;
  reserveRemaining: number;
  totalFundImpact: number;
  reservedGoalCount: number;
}

/**
 * Tác động của mục tiêu lên quỹ chi tiêu tháng: `totalFundImpact` cộng thẳng vào `reservedAmount`
 * của `computeDailyAllowance` / `budgetPreview`. Góp (kể cả không dành sẵn) trừ quỹ, rút/huỷ trả lại (có thể âm).
 */
export function computeGoalsFundImpact(
  goals: readonly SavingsGoal[],
  contributions: readonly GoalContribution[],
  month: string,
  today: string,
): GoalsFundImpact {
  const netContributionInMonth = netAmount(contributions.filter((c) => monthOf(c.date) === month));
  let reserveRemaining = 0;
  let reservedGoalCount = 0;
  for (const goal of goals) {
    if (goal.deletedAt !== null) continue;
    if (goal.status !== 'ACTIVE' || !goal.reserveMonthly || goal.targetDate === null) continue;
    reservedGoalCount += 1;
    const own = contributions.filter((c) => c.goalId === goal.id);
    reserveRemaining += computeMonthlyGoalReserveRemaining(goal, own, month, today);
  }
  return {
    netContributionInMonth,
    reserveRemaining,
    totalFundImpact: netContributionInMonth + reserveRemaining,
    reservedGoalCount,
  };
}
