import type { Transaction } from '@/types';
import { addDays, daysInMonth, monthOf, type DateRange } from '@/utils/date';
import type { CashflowSummary, ReportPeriod } from './reportPeriods';

export interface TrendBucket {
  readonly key: string;
  readonly label: string;
  readonly detailLabel: string;
  readonly amount: number;
  readonly count: number;
}

export interface ReportInsights {
  readonly buckets: readonly TrendBucket[];
  readonly maxAmount: number;
  readonly avgPerBucket: number;
  readonly avgPerDay: number;
  readonly peakBucket: TrendBucket | null;
  readonly txCount: number;
  readonly savingsRatePercent: number | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const SHORT_WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;

function dayStamp(date: string): number {
  return Math.round(new Date(`${date}T00:00:00.000Z`).getTime() / DAY_MS);
}

function shortDayMonth(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

interface MutableBucket {
  key: string;
  label: string;
  detailLabel: string;
  from: string;
  to: string;
  amount: number;
  count: number;
}

function createWeekBuckets(range: DateRange): MutableBucket[] {
  const buckets: MutableBucket[] = [];
  for (let i = 0; i < 7; i += 1) {
    const date = addDays(range.from, i);
    const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
    buckets.push({
      key: date,
      label: SHORT_WEEKDAYS[weekday],
      detailLabel: shortDayMonth(date),
      from: date,
      to: date,
      amount: 0,
      count: 0,
    });
  }
  return buckets;
}

function createMonthBuckets(range: DateRange): MutableBucket[] {
  const month = monthOf(range.from);
  const mm = month.slice(5, 7);
  const totalDays = daysInMonth(month);
  const spans: readonly [number, number][] =
    totalDays > 28
      ? [
          [1, 7],
          [8, 14],
          [15, 21],
          [22, 28],
          [29, totalDays],
        ]
      : [
          [1, 7],
          [8, 14],
          [15, 21],
          [22, 28],
        ];

  return spans.map(([startDay, endDay], index) => {
    const s = String(startDay).padStart(2, '0');
    const e = String(endDay).padStart(2, '0');
    return {
      key: `w${index + 1}`,
      label: `T${index + 1}`,
      detailLabel: `${s}/${mm} – ${e}/${mm}`,
      from: `${month}-${s}`,
      to: `${month}-${e}`,
      amount: 0,
      count: 0,
    };
  });
}

/**
 * Tổng hợp chuỗi chi tiêu theo ngày (kỳ tuần) hoặc theo tuần trong tháng (kỳ tháng)
 * cùng các chỉ số KPI từ đúng mảng giao dịch đã đọc của `ReportScreen` (hàm thuần).
 */
export function buildReportInsights(
  transactions: readonly Transaction[],
  range: DateRange,
  period: ReportPeriod,
  today: string,
  cashflow: CashflowSummary,
): ReportInsights {
  const buckets = period === 'week' ? createWeekBuckets(range) : createMonthBuckets(range);
  let txCount = 0;
  let totalExpense = 0;

  for (const t of transactions) {
    if (
      t.type !== 'EXPENSE' ||
      t.deletedAt !== null ||
      t.excludeFromReport === true ||
      t.date < range.from ||
      t.date > range.to
    ) {
      continue;
    }
    txCount += 1;
    totalExpense += t.amount;
    const target = buckets.find((b) => t.date >= b.from && t.date <= b.to);
    if (target) {
      target.amount += t.amount;
      target.count += 1;
    }
  }

  let maxAmount = 0;
  let peakBucket: TrendBucket | null = null;
  let activeBuckets = 0;
  const resultBuckets: TrendBucket[] = buckets.map((b) => {
    if (b.amount > 0) activeBuckets += 1;
    const item: TrendBucket = {
      key: b.key,
      label: b.label,
      detailLabel: b.detailLabel,
      amount: b.amount,
      count: b.count,
    };
    if (b.amount > maxAmount) {
      maxAmount = b.amount;
      peakBucket = item;
    }
    return item;
  });

  const effectiveEnd = today < range.from ? range.from : today < range.to ? today : range.to;
  const elapsedDays = Math.max(1, dayStamp(effectiveEnd) - dayStamp(range.from) + 1);
  const avgPerDay = Math.round(totalExpense / elapsedDays);
  const avgPerBucket = activeBuckets > 0 ? Math.round(totalExpense / activeBuckets) : 0;

  const savingsRatePercent =
    cashflow.totalIncome > 0
      ? Math.round(((cashflow.totalIncome - cashflow.totalExpense) * 100) / cashflow.totalIncome)
      : null;

  return {
    buckets: resultBuckets,
    maxAmount,
    avgPerBucket,
    avgPerDay,
    peakBucket,
    txCount,
    savingsRatePercent,
  };
}
