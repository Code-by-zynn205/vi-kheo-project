import { buildReportInsights } from '@/logic/reportInsights';
import { computeCashflowSummary } from '@/logic/reportPeriods';
import type { Transaction } from '@/types';

function makeTx(overrides: Partial<Transaction> = {}): Transaction {
  const stamp = '2026-11-18T08:00:00.000Z';
  return {
    id: overrides.id ?? Math.random().toString(36).slice(2),
    type: overrides.type ?? 'EXPENSE',
    amount: overrides.amount ?? 50_000,
    categoryId: overrides.categoryId ?? 'an_uong',
    note: overrides.note,
    date: overrides.date ?? '2026-11-18',
    createdAt: overrides.createdAt ?? stamp,
    updatedAt: overrides.updatedAt ?? stamp,
    deletedAt: overrides.deletedAt ?? null,
    excludeFromReport: overrides.excludeFromReport ?? false,
  };
}

describe('buildReportInsights', () => {
  test('chia 7 ngày T2..CN ở kỳ tuần, bỏ khoản xoá và excludeFromReport', () => {
    const range = { from: '2026-11-16', to: '2026-11-22' };
    const txs: Transaction[] = [
      makeTx({ id: 't1', date: '2026-11-16', amount: 40_000 }),
      makeTx({ id: 't2', date: '2026-11-19', amount: 120_000 }),
      makeTx({ id: 't3', date: '2026-11-19', amount: 80_000 }),
      makeTx({ id: 't4', date: '2026-11-20', amount: 500_000, deletedAt: '2026-11-20T09:00:00.000Z' }),
      makeTx({ id: 't5', date: '2026-11-20', amount: 300_000, excludeFromReport: true }),
      makeTx({ id: 't6', date: '2026-11-18', amount: 1_000_000, type: 'INCOME', categoryId: null }),
    ];
    const cashflow = computeCashflowSummary(txs, range, null);
    const insights = buildReportInsights(txs, range, 'week', '2026-11-19', cashflow);

    expect(insights.buckets.map((b) => b.label)).toEqual(['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']);
    expect(insights.buckets[0]).toMatchObject({ detailLabel: '16/11', amount: 40_000, count: 1 });
    expect(insights.buckets[3]).toMatchObject({ detailLabel: '19/11', amount: 200_000, count: 2 });
    expect(insights.peakBucket?.label).toBe('T5');
    expect(insights.maxAmount).toBe(200_000);
    expect(insights.txCount).toBe(3);
    // Từ 16/11 đến 19/11 là 4 ngày -> 240.000 / 4 = 60.000.
    expect(insights.avgPerDay).toBe(60_000);
    // 2 ngày có chi -> 240.000 / 2 = 120.000.
    expect(insights.avgPerBucket).toBe(120_000);
    expect(insights.savingsRatePercent).toBe(76);
  });

  test('chia tháng 30 ngày thành 5 mốc T1..T5 và trả savingsRatePercent = null khi không có thu', () => {
    const range = { from: '2026-11-01', to: '2026-11-30' };
    const txs: Transaction[] = [
      makeTx({ id: 'm1', date: '2026-11-03', amount: 100_000 }),
      makeTx({ id: 'm2', date: '2026-11-29', amount: 250_000 }),
    ];
    const cashflow = computeCashflowSummary(txs, range, { from: '2026-10-01', to: '2026-10-31' });
    const insights = buildReportInsights(txs, range, 'month', '2026-11-30', cashflow);

    expect(insights.buckets).toHaveLength(5);
    expect(insights.buckets[0]).toMatchObject({ label: 'T1', detailLabel: '01/11 – 07/11', amount: 100_000 });
    expect(insights.buckets[4]).toMatchObject({ label: 'T5', detailLabel: '29/11 – 30/11', amount: 250_000 });
    expect(insights.peakBucket?.label).toBe('T5');
    expect(insights.savingsRatePercent).toBeNull();
  });

  test('tháng Hai 28 ngày chia thành 4 mốc T1..T4', () => {
    const range = { from: '2026-02-01', to: '2026-02-28' };
    const cashflow = computeCashflowSummary([], range, null);
    const insights = buildReportInsights([], range, 'month', '2026-02-15', cashflow);

    expect(insights.buckets.map((b) => b.label)).toEqual(['T1', 'T2', 'T3', 'T4']);
    expect(insights.peakBucket).toBeNull();
    expect(insights.avgPerBucket).toBe(0);
  });
});
