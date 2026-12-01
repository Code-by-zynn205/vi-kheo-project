import {
  DEBT_REMINDER_TIME,
  MAX_DEBT_AMOUNT,
  MAX_DEBT_NAME_LENGTH,
  MAX_NOTIFICATIONS_PER_DAY,
  buildDebtReminderSlots,
  computeDebtSummary,
  computeStoredDebtStatus,
  summarizeDebtsByDirection,
  validateDebtDates,
  validateDebtPayment,
} from '@/logic/debt';
import type { Debt, DebtPayment } from '@/types';

const STAMP = '2026-11-01T00:00:00.000Z';

function debt(patch: Partial<Debt> = {}): Debt {
  return {
    id: 'd1',
    direction: 'I_OWE',
    counterpartyName: 'Nam',
    principal: 500_000,
    startDate: '2026-11-01',
    dueDate: null,
    affectsWallet: false,
    status: 'OPEN',
    forgiveTransactionId: null,
    createdAt: STAMP,
    updatedAt: STAMP,
    deletedAt: null,
    ...patch,
  };
}

function pay(id: string, amount: number, patch: Partial<DebtPayment> = {}): DebtPayment {
  return { id, debtId: 'd1', amount, date: '2026-11-10', createdAt: STAMP, deletedAt: null, ...patch };
}

describe('hằng số', () => {
  test('khớp SPEC-US12', () => {
    expect(MAX_DEBT_NAME_LENGTH).toBe(40);
    expect(MAX_DEBT_AMOUNT).toBe(99_999_999);
    expect(DEBT_REMINDER_TIME).toBe('09:00');
    expect(MAX_NOTIFICATIONS_PER_DAY).toBe(3);
  });
});

describe('computeStoredDebtStatus (BR-70)', () => {
  test.each([
    [500_000, 0, 'OPEN', 'OPEN'],
    [500_000, -5, 'OPEN', 'OPEN'],
    [500_000, 200_000, 'OPEN', 'PARTIALLY_PAID'],
    [500_000, 499_999, 'PARTIALLY_PAID', 'PARTIALLY_PAID'],
    [500_000, 500_000, 'PARTIALLY_PAID', 'SETTLED'],
    [500_000, 600_000, 'OPEN', 'SETTLED'],
    [500_000, 0, 'SETTLED', 'OPEN'],
    [500_000, 100_000, 'SETTLED', 'PARTIALLY_PAID'],
    [500_000, 0, 'FORGIVEN', 'FORGIVEN'],
    [500_000, 500_000, 'FORGIVEN', 'FORGIVEN'],
  ] as const)('gốc %i, đã trả %i, hiện %s → %s', (principal, paid, current, expected) => {
    expect(computeStoredDebtStatus(principal, paid, current)).toBe(expected);
  });
});

describe('computeDebtSummary (AC1, AC5, BR-74)', () => {
  test('AC1: gốc 500k, trả 200k → còn 300k PARTIALLY_PAID; trả thêm 300k → còn 0 SETTLED', () => {
    const afterFirst = computeDebtSummary(debt(), [pay('p1', 200_000)], '2026-11-16');
    expect(afterFirst).toMatchObject({ paidAmount: 200_000, remainingAmount: 300_000, storedStatus: 'PARTIALLY_PAID' });
    const afterSecond = computeDebtSummary(debt(), [pay('p1', 200_000), pay('p2', 300_000)], '2026-11-16');
    expect(afterSecond).toMatchObject({
      paidAmount: 500_000, remainingAmount: 0, storedStatus: 'SETTLED', displayStatus: 'SETTLED',
    });
  });

  test('bỏ qua lần trả đã xoá mềm và lần trả của khoản khác', () => {
    const summary = computeDebtSummary(
      debt(),
      [pay('p1', 200_000), pay('p2', 100_000, { deletedAt: STAMP }), pay('p3', 50_000, { debtId: 'khac' })],
      '2026-11-16',
    );
    expect(summary.paidAmount).toBe(200_000);
    expect(summary.remainingAmount).toBe(300_000);
  });

  test('còn lại không âm khi dữ liệu trả vượt gốc', () => {
    expect(computeDebtSummary(debt(), [pay('p1', 700_000)], '2026-11-16').remainingAmount).toBe(0);
  });

  test('AC5: OPEN có hạn 15/11, hôm nay 16/11 → displayStatus OVERDUE, storedStatus vẫn OPEN', () => {
    const summary = computeDebtSummary(debt({ dueDate: '2026-11-15' }), [], '2026-11-16');
    expect(summary).toMatchObject({ isOverdue: true, displayStatus: 'OVERDUE', storedStatus: 'OPEN' });
    expect(summary.debt.status).toBe('OPEN');
  });

  test('PARTIALLY_PAID quá hạn cũng OVERDUE', () => {
    const summary = computeDebtSummary(debt({ dueDate: '2026-11-15' }), [pay('p1', 1000)], '2026-11-16');
    expect(summary).toMatchObject({ displayStatus: 'OVERDUE', storedStatus: 'PARTIALLY_PAID' });
  });

  test.each([
    ['đúng ngày hạn', '2026-11-15', '2026-11-15'],
    ['trước hạn', '2026-11-15', '2026-11-14'],
  ])('%s → chưa quá hạn', (_name, dueDate, today) => {
    expect(computeDebtSummary(debt({ dueDate }), [], today)).toMatchObject({ isOverdue: false, displayStatus: 'OPEN' });
  });

  test('không có hạn → không bao giờ quá hạn', () => {
    expect(computeDebtSummary(debt({ dueDate: null }), [], '2099-01-01').isOverdue).toBe(false);
  });

  test('SETTLED và FORGIVEN quá hạn vẫn không hiển thị OVERDUE', () => {
    expect(computeDebtSummary(debt({ dueDate: '2026-11-15' }), [pay('p1', 500_000)], '2026-11-30').displayStatus).toBe(
      'SETTLED',
    );
    expect(computeDebtSummary(debt({ dueDate: '2026-11-15', status: 'FORGIVEN' }), [], '2026-11-30')).toMatchObject({
      displayStatus: 'FORGIVEN', isOverdue: false,
    });
  });
});

describe('validateDebtPayment (BR-71, AC2)', () => {
  test('AC2: còn 300k, nhập 350k → ERR_DEBT_OVERPAY "Chỉ còn nợ 300.000đ"', () => {
    expect(validateDebtPayment(350_000, 300_000)).toEqual({
      ok: false, code: 'ERR_DEBT_OVERPAY', message: 'Chỉ còn nợ 300.000đ',
    });
  });

  test('đúng bằng số còn lại và nhỏ hơn là hợp lệ', () => {
    expect(validateDebtPayment(300_000, 300_000)).toEqual({ ok: true });
    expect(validateDebtPayment(1, 300_000)).toEqual({ ok: true });
  });

  test.each([0, -1, 1.5, Number.NaN])('số tiền %p → ERR_INVALID_AMOUNT', (amount) => {
    expect(validateDebtPayment(amount, 300_000)).toEqual({ ok: false, code: 'ERR_INVALID_AMOUNT' });
  });

  test('khoản đã trả hết (còn 0đ): mọi lần trả đều vượt', () => {
    expect(validateDebtPayment(1, 0)).toMatchObject({ ok: false, code: 'ERR_DEBT_OVERPAY', message: 'Chỉ còn nợ 0đ' });
  });
});

describe('validateDebtDates', () => {
  test('hạn trước ngày vay không hợp lệ; bằng/sau/không có hạn thì hợp lệ', () => {
    expect(validateDebtDates('2026-11-10', '2026-11-09')).toEqual({ ok: false, code: 'ERR_DEBT_DUE_BEFORE_START' });
    expect(validateDebtDates('2026-11-10', '2026-11-10')).toEqual({ ok: true });
    expect(validateDebtDates('2026-11-10', '2026-12-10')).toEqual({ ok: true });
    expect(validateDebtDates('2026-11-10', null)).toEqual({ ok: true });
  });
});

describe('summarizeDebtsByDirection', () => {
  test('cộng phần còn lại theo chiều, bỏ khoản đã xoá mềm / SETTLED / FORGIVEN', () => {
    const debts = [
      debt({ id: 'a', direction: 'I_OWE', principal: 500_000 }),
      debt({ id: 'b', direction: 'I_OWE', principal: 200_000, status: 'SETTLED' }),
      debt({ id: 'c', direction: 'OWED_TO_ME', principal: 300_000 }),
      debt({ id: 'd', direction: 'OWED_TO_ME', principal: 100_000, status: 'FORGIVEN' }),
      debt({ id: 'e', direction: 'OWED_TO_ME', principal: 50_000, deletedAt: STAMP }),
      debt({ id: 'f', direction: 'I_OWE', principal: 80_000, dueDate: '2026-11-01' }), // quá hạn vẫn tính
    ];
    const payments = [pay('p1', 200_000, { debtId: 'a' }), pay('p2', 200_000, { debtId: 'b' })];
    expect(summarizeDebtsByDirection(debts, payments, '2026-11-16')).toEqual({
      iOweTotal: 300_000 + 80_000, iOweCount: 2, owedToMeTotal: 300_000, owedToMeCount: 1,
    });
  });

  test('rỗng → toàn 0', () => {
    expect(summarizeDebtsByDirection([], [], '2026-11-16')).toEqual({
      iOweTotal: 0, owedToMeTotal: 0, iOweCount: 0, owedToMeCount: 0,
    });
  });
});

describe('buildDebtReminderSlots (BR-123, BR-127, AC5)', () => {
  const build = (
    debts: Debt[],
    over: Partial<Parameters<typeof buildDebtReminderSlots>[0]> = {},
  ) => buildDebtReminderSlots({ debts, payments: [], today: '2026-11-16', nowMinutes: 8 * 60, ...over });

  test('nhắc trước hạn 1 ngày lúc 09:00 (DUE_SOON)', () => {
    const slots = build([debt({ dueDate: '2026-11-18' })], { windowDays: 3 });
    expect(slots).toHaveLength(1);
    expect(slots[0]).toMatchObject({
      slot: '2026-11-17T09:00', kind: 'DUE_SOON', debtIds: ['d1'], title: 'Khoản vay sắp đến hạn',
      body: 'Mình nợ Nam 500.000đ, hạn trả ngày 18/11.',
    });
  });

  test('chiều OWED_TO_ME dùng nội dung "còn nợ mình"', () => {
    const [slot] = build([debt({ direction: 'OWED_TO_ME', dueDate: '2026-11-18' })], { windowDays: 3 });
    expect(slot.body).toBe('Nam còn nợ mình 500.000đ, hạn trả ngày 18/11.');
  });

  test('khoản quá hạn: nhắc ở ngày quá hạn +1, +4, +7… (tối đa 1 lần / 3 ngày), trong cửa sổ 7 ngày', () => {
    // Hạn 10/11 → +1 = 11/11, +4 = 14/11, +7 = 17/11, +10 = 20/11. Cửa sổ 16/11..22/11 → 17/11, 20/11.
    const slots = build([debt({ dueDate: '2026-11-10' })]);
    expect(slots.map((s) => s.slot)).toEqual(['2026-11-17T09:00', '2026-11-20T09:00']);
    expect(slots.every((s) => s.kind === 'OVERDUE')).toBe(true);
    expect(slots[0].title).toBe('Khoản vay đã quá hạn');
    expect(slots[0].body).toBe('Mình nợ Nam 500.000đ, đã quá hạn từ ngày 10/11.');
  });

  test('AC5: hạn 15/11, hôm nay 16/11 (quá hạn +1) → nhắc 16/11 09:00 nếu còn trước 09:00; sau đó +4 = 19/11', () => {
    const slots = build([debt({ dueDate: '2026-11-15' })]);
    expect(slots.map((s) => s.slot)).toEqual(['2026-11-16T09:00', '2026-11-19T09:00', '2026-11-22T09:00']);
    // Không bao giờ có hai nhắc liên tiếp cách nhau dưới 3 ngày.
    const days = slots.map((s) => Number(s.slot.slice(8, 10)));
    for (let i = 1; i < days.length; i += 1) expect(days[i] - days[i - 1]).toBeGreaterThanOrEqual(3);
  });

  test('không nhắc đúng ngày hạn và không nhắc ngày quá hạn +2, +3', () => {
    const slots = build([debt({ dueDate: '2026-11-16' })], { today: '2026-11-16' });
    // 16/11 là ngày hạn (không nhắc); 15/11 đã qua; +1 = 17/11; +4 = 20/11.
    expect(slots.map((s) => s.slot)).toEqual(['2026-11-17T09:00', '2026-11-20T09:00']);
  });

  test('hôm nay đã qua 09:00 thì bỏ nhắc hôm nay; 08:59 thì còn', () => {
    const due = [debt({ dueDate: '2026-11-17' })]; // trước hạn 1 ngày = 16/11 (hôm nay)
    expect(build(due, { nowMinutes: 9 * 60, windowDays: 1 })).toEqual([]);
    expect(build(due, { nowMinutes: 9 * 60 - 1, windowDays: 1 }).map((s) => s.slot)).toEqual(['2026-11-16T09:00']);
  });

  test('chỉ xét khoản còn nợ, chưa xoá mềm, có hạn', () => {
    const slots = build([
      debt({ id: 'a', dueDate: '2026-11-18', status: 'FORGIVEN' }),
      debt({ id: 'b', dueDate: '2026-11-18', deletedAt: STAMP }),
      debt({ id: 'c', dueDate: null }),
      debt({ id: 'e', dueDate: '2026-11-18' }), // trả hết bên dưới
    ], { payments: [pay('p1', 500_000, { debtId: 'e' })] });
    expect(slots).toEqual([]);
  });

  test('hạn ngoài cửa sổ 7 ngày → chưa hẹn; windowDays mở rộng thì có', () => {
    const far = [debt({ dueDate: '2026-12-10' })];
    expect(build(far)).toEqual([]);
    expect(build(far, { windowDays: 25 }).map((s) => s.slot)).toEqual(['2026-12-09T09:00']);
  });

  test('BR-127: nhiều khoản cùng ngày gộp thành 1 thông báo "Nhắc khoản vay mượn" nêu số khoản', () => {
    const slots = build([
      debt({ id: 'a', dueDate: '2026-11-18' }),
      debt({ id: 'b', dueDate: '2026-11-18', direction: 'OWED_TO_ME' }),
      debt({ id: 'c', dueDate: '2026-11-18' }),
    ], { windowDays: 3 });
    expect(slots).toHaveLength(1);
    expect(slots[0]).toMatchObject({
      slot: '2026-11-17T09:00', title: 'Nhắc khoản vay mượn', body: 'Bạn có 3 khoản vay mượn cần chú ý.',
      debtIds: ['a', 'b', 'c'],
    });
  });

  test('gộp khoản sắp đến hạn và khoản quá hạn cùng ngày → kind DUE_SOON, vẫn 1 thông báo', () => {
    // Hôm nay 16/11: khoản a hạn 17/11 (trước hạn 1 ngày = 16/11); khoản b hạn 15/11 (quá hạn +1 = 16/11).
    const slots = build([debt({ id: 'a', dueDate: '2026-11-17' }), debt({ id: 'b', dueDate: '2026-11-15' })], {
      windowDays: 1,
    });
    expect(slots).toHaveLength(1);
    expect(slots[0]).toMatchObject({ kind: 'DUE_SOON', debtIds: ['a', 'b'] });
  });

  test('BR-127: ngày đã đủ 3 thông báo (US05 + định kỳ + ...) thì bỏ; 2 thông báo thì vẫn thêm được', () => {
    const due = [debt({ dueDate: '2026-11-18' })];
    expect(build(due, { windowDays: 3, reservedSlotsPerDate: { '2026-11-17': 3 } })).toEqual([]);
    expect(build(due, { windowDays: 3, reservedSlotsPerDate: { '2026-11-17': 2 } })).toHaveLength(1);
    // Ngày khác không ảnh hưởng.
    expect(build(due, { windowDays: 3, reservedSlotsPerDate: { '2026-11-16': 3 } })).toHaveLength(1);
  });

  test('tổng không bao giờ vượt 3/ngày kể cả khi nhiều khoản', () => {
    const many = Array.from({ length: 10 }, (_, i) => debt({ id: `d${i}`, dueDate: '2026-11-18' }));
    const slots = build(many, { windowDays: 3, reservedSlotsPerDate: { '2026-11-17': 2 } });
    expect(slots).toHaveLength(1);
    expect(2 + slots.length).toBeLessThanOrEqual(MAX_NOTIFICATIONS_PER_DAY);
  });

  test('qua ranh giới tháng và năm', () => {
    const slots = build([debt({ dueDate: '2027-01-01' })], { today: '2026-12-30', windowDays: 2 });
    expect(slots.map((s) => s.slot)).toEqual(['2026-12-31T09:00']);
  });

  test('không đọc đồng hồ: cùng đầu vào cho cùng kết quả', () => {
    const input = [debt({ dueDate: '2026-11-18' })];
    expect(build(input)).toEqual(build(input));
  });
});
