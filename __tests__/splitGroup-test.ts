import {
  MAX_GROUP_MEMBERS,
  MIN_GROUP_MEMBERS,
  computeEqualShares,
  computeMemberBalances,
  computePercentShares,
  suggestSettlements,
  validateExactShares,
  type MemberBalance,
} from '@/logic/splitGroup';
import type { Settlement, SplitExpense, SplitMember, SplitShare } from '@/types';

const sum = (items: readonly { shareAmount: number }[]) => items.reduce((acc, i) => acc + i.shareAmount, 0);
const byId = <T extends { memberId: string }>(items: readonly T[]) => Object.fromEntries(items.map((i) => [i.memberId, i]));

test('hằng số số thành viên nhóm', () => {
  expect(MIN_GROUP_MEMBERS).toBe(2);
  expect(MAX_GROUP_MEMBERS).toBe(20);
});

describe('computeEqualShares (BR-80, EC-19, AC2)', () => {
  test('EC-19: 100.000đ ÷ 3, Minh (isMe) trả → 33.000 / 33.000 / 34.000 cho người trả', () => {
    const shares = computeEqualShares(100_000, ['me', 'a', 'b'], 'me');
    expect(shares).toEqual([
      { memberId: 'me', shareAmount: 34_000 },
      { memberId: 'a', shareAmount: 33_000 },
      { memberId: 'b', shareAmount: 33_000 },
    ]);
    expect(sum(shares)).toBe(100_000);
  });

  test('người trả không đứng đầu danh sách vẫn nhận phần dư', () => {
    const shares = byId(computeEqualShares(100_000, ['a', 'b', 'me'], 'me'));
    expect(shares.me.shareAmount).toBe(34_000);
    expect(shares.a.shareAmount).toBe(33_000);
    expect(shares.b.shareAmount).toBe(33_000);
  });

  test('người trả không tham gia → phần dư cho người đầu tiên trong danh sách', () => {
    const shares = computeEqualShares(100_000, ['a', 'b', 'c'], 'payer-not-in');
    expect(shares).toEqual([
      { memberId: 'a', shareAmount: 34_000 },
      { memberId: 'b', shareAmount: 33_000 },
      { memberId: 'c', shareAmount: 33_000 },
    ]);
  });

  test('chia hết 1.000đ thì không có phần dư', () => {
    const shares = computeEqualShares(300_000, ['me', 'a', 'b'], 'me');
    expect(shares.map((s) => s.shareAmount)).toEqual([100_000, 100_000, 100_000]);
  });

  test('số tiền nhỏ hơn n × 1.000đ chỉ lấy phần nguyên, dư dồn cho người trả', () => {
    const shares = computeEqualShares(2_500, ['me', 'a', 'b'], 'a');
    expect(byId(shares).a.shareAmount).toBe(834); // 833 + dư 1
    expect(byId(shares).me.shareAmount).toBe(833);
    expect(sum(shares)).toBe(2_500);
  });

  test('một người tham gia gánh toàn bộ; danh sách rỗng trả mảng rỗng', () => {
    expect(computeEqualShares(50_000, ['me'], 'me')).toEqual([{ memberId: 'me', shareAmount: 50_000 }]);
    expect(computeEqualShares(50_000, [], 'me')).toEqual([]);
  });

  test('tổng luôn bằng số tiền với mọi số người từ 1 đến 20', () => {
    for (let n = 1; n <= 20; n += 1) {
      const ids = Array.from({ length: n }, (_, i) => `m${i}`);
      for (const total of [1, 999, 1_000, 99_999, 100_000, 123_457, 99_999_999]) {
        const shares = computeEqualShares(total, ids, 'm0');
        expect(sum(shares)).toBe(total);
        expect(shares.every((s) => Number.isInteger(s.shareAmount) && s.shareAmount >= 0)).toBe(true);
      }
    }
  });

  test('id trùng chỉ tính một lần', () => {
    expect(computeEqualShares(100_000, ['a', 'a', 'b'], 'a')).toEqual([
      { memberId: 'a', shareAmount: 50_000 },
      { memberId: 'b', shareAmount: 50_000 },
    ]);
  });
});

describe('computePercentShares (BR-81, AC3)', () => {
  test('đủ 100%: làm tròn xuống 1.000đ từng phần, dư cộng cho người trả', () => {
    const result = computePercentShares(
      100_000,
      [
        { memberId: 'me', percent: 33.33 },
        { memberId: 'a', percent: 33.33 },
        { memberId: 'b', percent: 33.34 },
      ],
      'me',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const shares = byId(result.shares);
    expect(shares.a.shareAmount).toBe(33_000);
    expect(shares.b.shareAmount).toBe(33_000);
    expect(shares.me.shareAmount).toBe(34_000);
    expect(shares.me.percent).toBe(33.33);
    expect(sum(result.shares)).toBe(100_000);
  });

  test('50% / 30% / 20% của 300.000đ chia đúng, không dư', () => {
    const result = computePercentShares(
      300_000,
      [
        { memberId: 'me', percent: 50 },
        { memberId: 'a', percent: 30 },
        { memberId: 'b', percent: 20 },
      ],
      'me',
    );
    expect(result).toEqual({
      ok: true,
      shares: [
        { memberId: 'me', shareAmount: 150_000, percent: 50 },
        { memberId: 'a', shareAmount: 90_000, percent: 30 },
        { memberId: 'b', shareAmount: 60_000, percent: 20 },
      ],
    });
  });

  test('người trả không có trong danh sách → dư cho phần tử đầu tiên', () => {
    const result = computePercentShares(
      10_000,
      [
        { memberId: 'a', percent: 33.33 },
        { memberId: 'b', percent: 33.33 },
        { memberId: 'c', percent: 33.34 },
      ],
      'outside',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(sum(result.shares)).toBe(10_000);
    expect(byId(result.shares).a.shareAmount).toBe(4_000);
  });

  test('tổng khác 100% (ngoài sai số 0.01) → ERR_SPLIT_SUM_MISMATCH', () => {
    for (const percents of [[50, 40], [60, 50], [33.3, 33.3, 33.3], [99.98]]) {
      const result = computePercentShares(
        100_000,
        percents.map((percent, i) => ({ memberId: `m${i}`, percent })),
        'm0',
      );
      expect(result).toMatchObject({ ok: false, code: 'ERR_SPLIT_SUM_MISMATCH' });
    }
  });

  test('sai số tổng <= 0.01 vẫn chấp nhận và tổng tiền vẫn khớp', () => {
    const result = computePercentShares(
      100_000,
      [
        { memberId: 'me', percent: 50 },
        { memberId: 'a', percent: 49.995 },
      ],
      'me',
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(sum(result.shares)).toBe(100_000);
  });

  test('tổng 100,009% (trong dung sai) không làm phần dư âm: mọi phần >= 0, tổng khớp', () => {
    const result = computePercentShares(
      99_999_999,
      [
        { memberId: 'a', percent: 50.004 },
        { memberId: 'minh', percent: 0.001 },
        { memberId: 'b', percent: 50.004 },
      ],
      'minh',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.shares.every((s) => s.shareAmount >= 0)).toBe(true);
    expect(sum(result.shares)).toBe(99_999_999);
  });

  test('người trả 0% nhận phần dư lẻ 1đ, hai người kia chia đúng', () => {
    const result = computePercentShares(
      1_000_001,
      [
        { memberId: 'a', percent: 50 },
        { memberId: 'minh', percent: 0 },
        { memberId: 'b', percent: 50 },
      ],
      'minh',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const shares = byId(result.shares);
    expect(shares.a.shareAmount).toBe(500_000);
    expect(shares.minh.shareAmount).toBe(1);
    expect(shares.b.shareAmount).toBe(500_000);
    expect(sum(result.shares)).toBe(1_000_001);
  });

  test('phần trăm âm / không hữu hạn / danh sách rỗng → ERR_SPLIT_SUM_MISMATCH', () => {
    expect(computePercentShares(100_000, [{ memberId: 'a', percent: 120 }, { memberId: 'b', percent: -20 }], 'a'))
      .toMatchObject({ ok: false, code: 'ERR_SPLIT_SUM_MISMATCH' });
    expect(computePercentShares(100_000, [{ memberId: 'a', percent: Number.NaN }], 'a'))
      .toMatchObject({ ok: false, code: 'ERR_SPLIT_SUM_MISMATCH' });
    expect(computePercentShares(100_000, [], 'a')).toMatchObject({ ok: false, code: 'ERR_SPLIT_SUM_MISMATCH' });
  });

  test('số tiền dưới 1.000đ không làm tròn xuống 1.000đ nhưng tổng vẫn khớp', () => {
    const result = computePercentShares(
      500,
      [
        { memberId: 'me', percent: 50 },
        { memberId: 'a', percent: 50 },
      ],
      'me',
    );
    expect(result).toMatchObject({ ok: true });
    if (result.ok) expect(result.shares.map((s) => s.shareAmount)).toEqual([250, 250]);
  });

  test('số tiền không hợp lệ → ERR_SPLIT_SUM_MISMATCH', () => {
    expect(computePercentShares(0, [{ memberId: 'a', percent: 100 }], 'a')).toMatchObject({ ok: false });
    expect(computePercentShares(1000.5, [{ memberId: 'a', percent: 100 }], 'a')).toMatchObject({ ok: false });
  });

  test('100% một người trả toàn bộ', () => {
    expect(computePercentShares(123_456, [{ memberId: 'a', percent: 100 }], 'a')).toEqual({
      ok: true,
      shares: [{ memberId: 'a', shareAmount: 123_456, percent: 100 }],
    });
  });
});

describe('validateExactShares (BR-81, AC3)', () => {
  test('tổng khớp → ok (kể cả phần 0đ)', () => {
    expect(validateExactShares(100_000, [
      { memberId: 'me', shareAmount: 60_000 },
      { memberId: 'a', shareAmount: 40_000 },
      { memberId: 'b', shareAmount: 0 },
    ])).toEqual({ ok: true });
  });

  test.each([
    ['tổng thiếu', [{ memberId: 'a', shareAmount: 60_000 }, { memberId: 'b', shareAmount: 30_000 }]],
    ['tổng thừa', [{ memberId: 'a', shareAmount: 60_000 }, { memberId: 'b', shareAmount: 50_000 }]],
    ['phần âm', [{ memberId: 'a', shareAmount: 110_000 }, { memberId: 'b', shareAmount: -10_000 }]],
    ['phần lẻ', [{ memberId: 'a', shareAmount: 50_000.5 }, { memberId: 'b', shareAmount: 49_999.5 }]],
    ['danh sách rỗng', []],
  ] as const)('%s → ERR_SPLIT_SUM_MISMATCH', (_name, entries) => {
    expect(validateExactShares(100_000, entries)).toMatchObject({ ok: false, code: 'ERR_SPLIT_SUM_MISMATCH' });
  });
});

describe('computeMemberBalances / suggestSettlements (BR-82, BR-83, AC5, AC6)', () => {
  const members: SplitMember[] = ['me', 'an', 'binh', 'chi'].map((id) => ({
    id,
    groupId: 'g1',
    displayName: id === 'me' ? 'Tôi' : id,
    isMe: id === 'me',
    createdAt: 'x',
  }));

  let seq = 0;
  function expense(payer: string, shareList: Record<string, number>, patch: Partial<SplitExpense> = {}) {
    seq += 1;
    const e: SplitExpense = {
      id: `e${seq}`,
      groupId: 'g1',
      payerMemberId: payer,
      amount: Object.values(shareList).reduce((a, b) => a + b, 0),
      categoryId: 'khac',
      splitMethod: 'EXACT',
      date: '2026-11-30',
      myTransactionId: null,
      createdAt: 'x',
      deletedAt: null,
      ...patch,
    };
    const s: SplitShare[] = Object.entries(shareList).map(([memberId, shareAmount], i) => ({
      id: `s${seq}-${i}`,
      expenseId: e.id,
      memberId,
      shareAmount,
    }));
    return { e, s };
  }
  const settle = (from: string, to: string, amount: number, deletedAt: string | null = null): Settlement => {
    seq += 1;
    return { id: `st${seq}`, groupId: 'g1', fromMemberId: from, toMemberId: to, amount, date: '2026-12-01', createdAt: 'x', deletedAt };
  };
  const balanceTotal = (balances: readonly MemberBalance[]) => balances.reduce((a, b) => a + b.balance, 0);
  const balanceOf = (balances: readonly MemberBalance[], id: string) => balances.find((b) => b.memberId === id)?.balance;

  beforeEach(() => {
    seq = 0;
  });

  test('AC4 tình huống: Minh trả 300.000đ chia 3 → Minh +200.000, hai bạn −100.000', () => {
    const { e, s } = expense('me', { me: 100_000, an: 100_000, binh: 100_000 });
    const balances = computeMemberBalances(members, [e], s, []);
    expect(balanceOf(balances, 'me')).toBe(200_000);
    expect(balanceOf(balances, 'an')).toBe(-100_000);
    expect(balanceOf(balances, 'binh')).toBe(-100_000);
    expect(balanceOf(balances, 'chi')).toBe(0);
    expect(balances.map((b) => b.displayName)).toEqual(['Tôi', 'an', 'binh', 'chi']);
    expect(balances.find((b) => b.isMe)?.memberId).toBe('me');
  });

  test('AC5: nhiều khoản chung + thanh toán nhóm 4 người → tổng số dư luôn = 0 ở mọi bước', () => {
    const e1 = expense('me', { me: 100_000, an: 100_000, binh: 100_000, chi: 100_000 });
    const e2 = expense('an', { me: 50_000, an: 50_000, binh: 150_000 });
    const e3 = expense('chi', { an: 33_000, binh: 33_000, chi: 34_000 });
    const expenses = [e1.e, e2.e, e3.e];
    const shares = [...e1.s, ...e2.s, ...e3.s];

    expect(balanceTotal(computeMemberBalances(members, expenses, shares, []))).toBe(0);
    const withSettlements = [settle('binh', 'me', 100_000), settle('an', 'chi', 20_000)];
    expect(balanceTotal(computeMemberBalances(members, expenses, shares, withSettlements))).toBe(0);
  });

  test('AC6: An trả Minh 100.000đ → An +100.000, Minh −100.000, tổng vẫn 0', () => {
    const { e, s } = expense('me', { me: 100_000, an: 100_000, binh: 100_000 });
    const before = computeMemberBalances(members, [e], s, []);
    const after = computeMemberBalances(members, [e], s, [settle('an', 'me', 100_000)]);
    expect(balanceOf(after, 'an')! - balanceOf(before, 'an')!).toBe(100_000);
    expect(balanceOf(after, 'me')! - balanceOf(before, 'me')!).toBe(-100_000);
    expect(balanceOf(after, 'an')).toBe(0);
    expect(balanceTotal(after)).toBe(0);
  });

  test('BR-82: khoản chung và thanh toán đã xoá mềm không được tính', () => {
    const live = expense('me', { me: 50_000, an: 50_000 });
    const gone = expense('an', { me: 500_000, an: 500_000 }, { deletedAt: '2026-12-01T00:00:00.000Z' });
    const balances = computeMemberBalances(members, [live.e, gone.e], [...live.s, ...gone.s], [
      settle('an', 'me', 10_000, '2026-12-01T00:00:00.000Z'),
    ]);
    expect(balanceOf(balances, 'me')).toBe(50_000);
    expect(balanceOf(balances, 'an')).toBe(-50_000);
    expect(balanceTotal(balances)).toBe(0);
  });

  test('không có dữ liệu → mọi số dư 0, không gợi ý thanh toán', () => {
    const balances = computeMemberBalances(members, [], [], []);
    expect(balances.every((b) => b.balance === 0)).toBe(true);
    expect(suggestSettlements(balances)).toEqual([]);
  });

  test('BR-83: ghép âm lớn nhất với dương lớn nhất, số lượt chuyển <= N − 1 và áp dụng xong thì cân bằng', () => {
    const b = (memberId: string, balance: number): MemberBalance => ({ memberId, displayName: memberId.toUpperCase(), isMe: false, balance });
    const balances = [b('a', -70_000), b('b', -30_000), b('c', 60_000), b('d', 40_000)];

    const suggestions = suggestSettlements(balances);

    expect(suggestions).toEqual([
      { fromMemberId: 'a', fromName: 'A', toMemberId: 'c', toName: 'C', amount: 60_000 },
      { fromMemberId: 'b', fromName: 'B', toMemberId: 'd', toName: 'D', amount: 30_000 },
      { fromMemberId: 'a', fromName: 'A', toMemberId: 'd', toName: 'D', amount: 10_000 },
    ]);
    expect(suggestions.length).toBeLessThanOrEqual(balances.length - 1);

    const net = new Map(balances.map((x) => [x.memberId, x.balance]));
    for (const s of suggestions) {
      net.set(s.fromMemberId, net.get(s.fromMemberId)! + s.amount);
      net.set(s.toMemberId, net.get(s.toMemberId)! - s.amount);
    }
    expect([...net.values()].every((v) => v === 0)).toBe(true);
  });

  test('BR-83: bằng tiền thì xếp theo memberId nên kết quả ổn định dù đảo thứ tự đầu vào', () => {
    const b = (memberId: string, balance: number): MemberBalance => ({ memberId, displayName: memberId, isMe: false, balance });
    const forward = suggestSettlements([b('x', -50_000), b('y', -50_000), b('p', 50_000), b('q', 50_000)]);
    const reversed = suggestSettlements([b('q', 50_000), b('p', 50_000), b('y', -50_000), b('x', -50_000)]);
    expect(forward).toEqual(reversed);
    expect(forward).toEqual([
      { fromMemberId: 'x', fromName: 'x', toMemberId: 'p', toName: 'p', amount: 50_000 },
      { fromMemberId: 'y', fromName: 'y', toMemberId: 'q', toName: 'q', amount: 50_000 },
    ]);
  });

  test('BR-83: nhóm 1 con nợ ↔ 1 chủ nợ → đúng 1 lượt; người số dư 0 không xuất hiện', () => {
    const { e, s } = expense('me', { me: 100_000, an: 100_000 });
    const suggestions = suggestSettlements(computeMemberBalances(members, [e], s, []));
    expect(suggestions).toEqual([
      { fromMemberId: 'an', fromName: 'an', toMemberId: 'me', toName: 'Tôi', amount: 100_000 },
    ]);
  });

  test('tính chất ngẫu nhiên: tổng = 0 và gợi ý <= N − 1 lượt, áp dụng xong cân bằng hoàn toàn', () => {
    let seed = 20261201;
    const rand = (max: number) => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return Math.floor((seed / 4294967296) * max);
    };
    for (let round = 0; round < 50; round += 1) {
      const n = 2 + rand(7);
      const ids = Array.from({ length: n }, (_, i) => `m${i}`);
      const group: SplitMember[] = ids.map((id, i) => ({ id, groupId: 'g1', displayName: id, isMe: i === 0, createdAt: 'x' }));
      seq = 0;
      const expenses: SplitExpense[] = [];
      const shares: SplitShare[] = [];
      for (let k = 0; k < 1 + rand(6); k += 1) {
        const total = 1_000 * (1 + rand(300));
        const payer = ids[rand(n)];
        const equal = computeEqualShares(total, ids, payer);
        const { e, s } = expense(payer, Object.fromEntries(equal.map((x) => [x.memberId, x.shareAmount])), { splitMethod: 'EQUAL' });
        expenses.push(e);
        shares.push(...s);
      }
      const balances = computeMemberBalances(group, expenses, shares, []);
      expect(balanceTotal(balances)).toBe(0);
      const suggestions = suggestSettlements(balances);
      expect(suggestions.length).toBeLessThanOrEqual(n - 1);
      const settlements = suggestions.map((x) => settle(x.fromMemberId, x.toMemberId, x.amount));
      expect(computeMemberBalances(group, expenses, shares, settlements).every((x) => x.balance === 0)).toBe(true);
    }
  });
});
