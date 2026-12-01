import { computeEqualShares } from '@/logic/splitGroup';
import { initStorage } from '@/storage/db';
import {
  SplitGroupError,
  addSharedExpense,
  createSplitGroup,
  getSplitGroupDetail,
  listSplitGroups,
  recordSettlement,
  setSplitGroupStatus,
  type SharedExpenseInput,
} from '@/storage/splitGroups';
import { getTransaction, listTransactions } from '@/storage/transactions';
import { makeTestDb } from './helpers/sqljsDb';

jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));

type TestDb = Awaited<ReturnType<typeof makeTestDb>>;

const NOW = new Date('2026-11-30T03:00:00.000Z');
const LATER = new Date('2026-12-01T03:00:00.000Z');

let db: TestDb;
let seq = 0;
const ids = () => `id-${(seq += 1)}`;

beforeEach(async () => {
  seq = 0;
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => db.close());

async function count(table: string): Promise<number> {
  const row = await db.getFirstAsync<{ count: number }>(`SELECT COUNT(*) AS count FROM ${table}`);
  return row?.count ?? -1;
}

const trio = [
  { displayName: 'Tôi', isMe: true },
  { displayName: 'An', isMe: false },
  { displayName: 'Bình', isMe: false },
];

async function makeGroup(members: readonly { displayName: string; isMe: boolean }[] = trio) {
  return createSplitGroup({ name: 'Phòng 302', members }, NOW, ids);
}

function equalInput(
  g: Awaited<ReturnType<typeof makeGroup>>,
  patch: Partial<SharedExpenseInput> = {},
): SharedExpenseInput {
  const [me, an, binh] = g.members;
  return {
    groupId: g.group.id,
    payerMemberId: me.id,
    amount: 300_000,
    note: 'Ăn lẩu',
    categoryId: 'an_uong',
    splitMethod: 'EQUAL',
    date: '2026-11-30',
    shares: computeEqualShares(300_000, [me.id, an.id, binh.id], me.id),
    recordMyExpense: true,
    ...patch,
  };
}

describe('createSplitGroup (AC1)', () => {
  test('tạo nhóm + thành viên nguyên tử, trim tên, đúng 1 isMe', async () => {
    const { group, members } = await createSplitGroup(
      { name: '  Phòng 302  ', members: [{ displayName: ' Tôi ', isMe: true }, { displayName: 'An', isMe: false }] },
      NOW,
      ids,
    );
    expect(group).toEqual({
      id: 'id-1', name: 'Phòng 302', status: 'ACTIVE', createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(),
    });
    expect(members).toEqual([
      { id: 'id-2', groupId: 'id-1', displayName: 'Tôi', isMe: true, createdAt: NOW.toISOString() },
      { id: 'id-3', groupId: 'id-1', displayName: 'An', isMe: false, createdAt: NOW.toISOString() },
    ]);
    expect(await count('split_groups')).toBe(1);
    expect(await count('split_members')).toBe(2);
    expect(await db.getAllAsync('SELECT display_name, is_me FROM split_members ORDER BY rowid')).toEqual([
      { display_name: 'Tôi', is_me: 1 },
      { display_name: 'An', is_me: 0 },
    ]);
  });

  test('chấp nhận biên 2 và 20 thành viên, tên nhóm 40 ký tự, tên thành viên 30 ký tự', async () => {
    await expect(createSplitGroup({ name: 'a'.repeat(40), members: [
      { displayName: 'b'.repeat(30), isMe: true }, { displayName: 'An', isMe: false },
    ] }, NOW, ids)).resolves.toBeDefined();
    const twenty = Array.from({ length: 20 }, (_, i) => ({ displayName: `Bạn ${i}`, isMe: i === 0 }));
    const created = await createSplitGroup({ name: 'Đông', members: twenty }, NOW, ids);
    expect(created.members).toHaveLength(20);
  });

  test.each([
    ['tên nhóm rỗng', '   ', trio],
    ['tên nhóm dài hơn 40 ký tự', 'a'.repeat(41), trio],
    ['chỉ 1 thành viên', 'Nhóm', [{ displayName: 'Tôi', isMe: true }]],
    ['21 thành viên', 'Nhóm', Array.from({ length: 21 }, (_, i) => ({ displayName: `B${i}`, isMe: i === 0 }))],
    ['không có thành viên isMe', 'Nhóm', [{ displayName: 'A', isMe: false }, { displayName: 'B', isMe: false }]],
    ['hai thành viên isMe', 'Nhóm', [{ displayName: 'A', isMe: true }, { displayName: 'B', isMe: true }]],
    ['tên thành viên rỗng', 'Nhóm', [{ displayName: 'Tôi', isMe: true }, { displayName: '  ', isMe: false }]],
    ['tên thành viên dài hơn 30 ký tự', 'Nhóm', [{ displayName: 'Tôi', isMe: true }, { displayName: 'a'.repeat(31), isMe: false }]],
  ] as const)('từ chối %s bằng ERR_GROUP_INVALID và không ghi gì', async (_name, name, members) => {
    await expect(createSplitGroup({ name, members }, NOW, ids)).rejects.toMatchObject({
      name: 'SplitGroupError',
      code: 'ERR_GROUP_INVALID',
    });
    expect(await count('split_groups')).toBe(0);
    expect(await count('split_members')).toBe(0);
  });

  test('lỗi ghi thành viên làm rollback cả nhóm', async () => {
    await db.execAsync(`
      CREATE TRIGGER fail_member BEFORE INSERT ON split_members
      BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
    `);
    await expect(makeGroup()).rejects.toThrow('simulated failure');
    expect(await count('split_groups')).toBe(0);
  });

  test('SplitGroupError mang code và message mặc định là code', () => {
    const error = new SplitGroupError('ERR_GROUP_NOT_FOUND');
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe('ERR_GROUP_NOT_FOUND');
    expect(error.message).toBe('ERR_GROUP_NOT_FOUND');
  });
});

describe('addSharedExpense (AC4, BR-84)', () => {
  test('AC4: Minh trả 300.000đ chia đều 3 → đúng 1 giao dịch cá nhân 100.000đ (SPLIT), không ghi 200.000đ trả hộ', async () => {
    const g = await makeGroup();
    const result = await addSharedExpense(equalInput(g), NOW, ids);

    expect(result.myTransaction).toMatchObject({
      type: 'EXPENSE', amount: 100_000, categoryId: 'an_uong', note: 'Ăn lẩu', date: '2026-11-30', source: 'SPLIT', deletedAt: null,
    });
    expect(result.expense).toMatchObject({
      payerMemberId: g.members[0].id, amount: 300_000, splitMethod: 'EQUAL', note: 'Ăn lẩu',
      categoryId: 'an_uong', myTransactionId: result.myTransaction!.id, deletedAt: null,
    });
    expect(result.shares.map((s) => s.shareAmount)).toEqual([100_000, 100_000, 100_000]);

    expect(await count('transactions')).toBe(1);
    expect(await count('split_expenses')).toBe(1);
    expect(await count('split_shares')).toBe(3);
    const saved = await getTransaction(result.myTransaction!.id);
    expect(saved).toMatchObject({ amount: 100_000, categoryId: 'an_uong' });
    const rows = await db.getAllAsync<{ source: string; amount: number }>('SELECT source, amount FROM transactions');
    expect(rows).toEqual([{ source: 'SPLIT', amount: 100_000 }]);
    // Tổng chi cá nhân của ngày không chứa phần 200.000đ trả hộ bạn.
    const personal = await listTransactions('2026-11-30', '2026-11-30');
    expect(personal.reduce((acc, t) => acc + t.amount, 0)).toBe(100_000);
  });

  test('EC-19: người trả Minh chịu phần dư 34.000đ và giao dịch cá nhân ghi đúng 34.000đ', async () => {
    const g = await makeGroup();
    const [me, an, binh] = g.members;
    const result = await addSharedExpense(
      equalInput(g, {
        amount: 100_000,
        note: undefined,
        categoryId: undefined,
        shares: computeEqualShares(100_000, [me.id, an.id, binh.id], me.id),
      }),
      NOW,
      ids,
    );
    expect(result.shares.map((s) => [s.memberId, s.shareAmount])).toEqual([
      [me.id, 34_000], [an.id, 33_000], [binh.id, 33_000],
    ]);
    // Mặc định danh mục 'khac' và ghi chú là tên nhóm.
    expect(result.myTransaction).toMatchObject({ amount: 34_000, categoryId: 'khac', note: 'Phòng 302' });
    expect(result.expense.categoryId).toBe('khac');
    expect(result.expense.note).toBeUndefined();
  });

  test('recordMyExpense = false → không ghi giao dịch cá nhân', async () => {
    const g = await makeGroup();
    const result = await addSharedExpense(equalInput(g, { recordMyExpense: false }), NOW, ids);
    expect(result.myTransaction).toBeNull();
    expect(result.expense.myTransactionId).toBeNull();
    expect(await count('transactions')).toBe(0);
    expect(await count('split_expenses')).toBe(1);
  });

  test('phần của mình = 0đ hoặc mình không tham gia → không ghi giao dịch cá nhân', async () => {
    const g = await makeGroup();
    const [me, an, binh] = g.members;
    const zero = await addSharedExpense(
      equalInput(g, {
        splitMethod: 'EXACT',
        shares: [
          { memberId: me.id, shareAmount: 0 },
          { memberId: an.id, shareAmount: 150_000 },
          { memberId: binh.id, shareAmount: 150_000 },
        ],
      }),
      NOW,
      ids,
    );
    expect(zero.myTransaction).toBeNull();

    const excluded = await addSharedExpense(
      equalInput(g, {
        payerMemberId: an.id,
        shares: computeEqualShares(300_000, [an.id, binh.id], an.id),
      }),
      NOW,
      ids,
    );
    expect(excluded.myTransaction).toBeNull();
    expect(await count('transactions')).toBe(0);
  });

  test('người khác trả hộ mình: giao dịch cá nhân vẫn chỉ là phần của mình', async () => {
    const g = await makeGroup();
    const [me, an, binh] = g.members;
    const result = await addSharedExpense(
      equalInput(g, { payerMemberId: an.id, shares: computeEqualShares(300_000, [me.id, an.id, binh.id], an.id) }),
      NOW,
      ids,
    );
    expect(result.myTransaction?.amount).toBe(100_000);
    expect(await count('transactions')).toBe(1);
  });

  test('PERCENT lưu percent trên từng phần; EQUAL/EXACT lưu null', async () => {
    const g = await makeGroup();
    const [me, an, binh] = g.members;
    const percent = await addSharedExpense(
      equalInput(g, {
        splitMethod: 'PERCENT',
        shares: [
          { memberId: me.id, shareAmount: 150_000, percent: 50 },
          { memberId: an.id, shareAmount: 90_000, percent: 30 },
          { memberId: binh.id, shareAmount: 60_000, percent: 20 },
        ],
      }),
      NOW,
      ids,
    );
    expect(percent.shares.map((s) => s.percent)).toEqual([50, 30, 20]);
    expect(percent.myTransaction?.amount).toBe(150_000);
    expect(await db.getAllAsync('SELECT percent FROM split_shares WHERE expense_id = ? ORDER BY rowid', [percent.expense.id])).toEqual([
      { percent: 50 }, { percent: 30 }, { percent: 20 },
    ]);
    const equal = await addSharedExpense(equalInput(g), NOW, ids);
    expect(equal.shares.every((s) => s.percent === undefined)).toBe(true);
  });

  test('AC3: tổng phần ≠ số tiền → ERR_SPLIT_SUM_MISMATCH và không ghi gì', async () => {
    const g = await makeGroup();
    const [me, an, binh] = g.members;
    await expect(
      addSharedExpense(
        equalInput(g, {
          splitMethod: 'EXACT',
          shares: [
            { memberId: me.id, shareAmount: 100_000 },
            { memberId: an.id, shareAmount: 100_000 },
            { memberId: binh.id, shareAmount: 50_000 },
          ],
        }),
        NOW,
        ids,
      ),
    ).rejects.toMatchObject({ code: 'ERR_SPLIT_SUM_MISMATCH' });
    expect(await count('transactions')).toBe(0);
    expect(await count('split_expenses')).toBe(0);
    expect(await count('split_shares')).toBe(0);
  });

  test('lỗi ghi phần chia sau khi đã ghi giao dịch cá nhân → rollback toàn bộ (nguyên tử)', async () => {
    const g = await makeGroup();
    await db.execAsync(`
      CREATE TRIGGER fail_share BEFORE INSERT ON split_shares
      BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
    `);
    await expect(addSharedExpense(equalInput(g), NOW, ids)).rejects.toThrow('simulated failure');
    expect(await count('transactions')).toBe(0);
    expect(await count('split_expenses')).toBe(0);
    expect(await count('split_shares')).toBe(0);
  });

  test.each([
    ['số tiền bằng 0', { amount: 0, shares: [] }],
    ['số tiền vượt 99.999.999', { amount: 100_000_000, shares: [] }],
    ['số tiền lẻ', { amount: 1000.5, shares: [] }],
    ['ngày không tồn tại', { date: '2026-02-30' }],
    ['ngày sai định dạng', { date: '30/11/2026' }],
    ['cách chia lạ', { splitMethod: 'RANDOM' as never }],
    ['danh mục lạ', { categoryId: 'xa_xi' as never }],
    ['ghi chú dài hơn 100 ký tự', { note: 'a'.repeat(101) }],
    ['người trả không thuộc nhóm', { payerMemberId: 'ghost' }],
  ] as const)('từ chối %s bằng ERR_GROUP_INVALID', async (_name, patch) => {
    const g = await makeGroup();
    await expect(addSharedExpense(equalInput(g, patch as Partial<SharedExpenseInput>), NOW, ids)).rejects.toMatchObject({
      code: 'ERR_GROUP_INVALID',
    });
    expect(await count('split_expenses')).toBe(0);
    expect(await count('transactions')).toBe(0);
  });

  test('phần chia của người ngoài nhóm hoặc trùng người → ERR_GROUP_INVALID', async () => {
    const g = await makeGroup();
    const [me, an] = g.members;
    await expect(
      addSharedExpense(equalInput(g, { shares: [{ memberId: me.id, shareAmount: 200_000 }, { memberId: 'ghost', shareAmount: 100_000 }] }), NOW, ids),
    ).rejects.toMatchObject({ code: 'ERR_GROUP_INVALID' });
    await expect(
      addSharedExpense(equalInput(g, { shares: [{ memberId: me.id, shareAmount: 200_000 }, { memberId: me.id, shareAmount: 100_000 }, { memberId: an.id, shareAmount: 0 }] }), NOW, ids),
    ).rejects.toMatchObject({ code: 'ERR_GROUP_INVALID' });
    expect(await count('transactions')).toBe(0);
  });

  test('nhóm không tồn tại → ERR_GROUP_NOT_FOUND', async () => {
    const g = await makeGroup();
    await expect(addSharedExpense(equalInput(g, { groupId: 'nope' }), NOW, ids)).rejects.toMatchObject({
      code: 'ERR_GROUP_NOT_FOUND',
    });
    expect(await count('transactions')).toBe(0);
  });
});

describe('recordSettlement (AC6)', () => {
  const base = (g: Awaited<ReturnType<typeof makeGroup>>, patch = {}) => ({
    groupId: g.group.id,
    fromMemberId: g.members[1].id,
    toMemberId: g.members[0].id,
    amount: 100_000,
    date: '2026-12-01',
    ...patch,
  });

  test('chỉ ghi bảng settlements, KHÔNG tạo giao dịch cá nhân', async () => {
    const g = await makeGroup();
    const settlement = await recordSettlement({ ...base(g), note: ' Trả tiền lẩu ' }, LATER, ids);
    expect(settlement).toMatchObject({
      groupId: g.group.id, fromMemberId: g.members[1].id, toMemberId: g.members[0].id, amount: 100_000,
      date: '2026-12-01', note: 'Trả tiền lẩu', createdAt: LATER.toISOString(), deletedAt: null,
    });
    expect(await count('settlements')).toBe(1);
    expect(await count('transactions')).toBe(0);
    expect(await count('split_expenses')).toBe(0);
  });

  test('ghi chú rỗng được bỏ; số tiền 1 và 99.999.999 hợp lệ', async () => {
    const g = await makeGroup();
    expect((await recordSettlement({ ...base(g), note: '  ', amount: 1 }, LATER, ids)).note).toBeUndefined();
    await expect(recordSettlement({ ...base(g), amount: 99_999_999 }, LATER, ids)).resolves.toBeDefined();
  });

  test.each([
    ['người trả trùng người nhận', (g: Awaited<ReturnType<typeof makeGroup>>) => ({ toMemberId: g.members[1].id })],
    ['số tiền bằng 0', () => ({ amount: 0 })],
    ['số tiền lẻ', () => ({ amount: 10.5 })],
    ['số tiền vượt mức', () => ({ amount: 100_000_000 })],
    ['ngày sai', () => ({ date: '2026-13-01' })],
    ['ghi chú quá dài', () => ({ note: 'a'.repeat(101) })],
    ['người nhận ngoài nhóm', () => ({ toMemberId: 'ghost' })],
    ['người trả ngoài nhóm', () => ({ fromMemberId: 'ghost' })],
  ] as const)('từ chối %s bằng ERR_SETTLEMENT_INVALID', async (_name, patch) => {
    const g = await makeGroup();
    await expect(recordSettlement({ ...base(g), ...patch(g) }, LATER, ids)).rejects.toMatchObject({
      code: 'ERR_SETTLEMENT_INVALID',
    });
    expect(await count('settlements')).toBe(0);
  });

  test('nhóm không tồn tại → ERR_GROUP_NOT_FOUND', async () => {
    const g = await makeGroup();
    await expect(recordSettlement({ ...base(g), groupId: 'nope' }, LATER, ids)).rejects.toMatchObject({
      code: 'ERR_GROUP_NOT_FOUND',
    });
  });
});

describe('getSplitGroupDetail / listSplitGroups (BR-82, BR-83, AC5, AC6)', () => {
  test('số dư theo khoản chung + thanh toán, tổng = 0, gợi ý giảm dần về cân bằng', async () => {
    const g = await makeGroup();
    const [me, an, binh] = g.members;
    await addSharedExpense(equalInput(g), NOW, ids); // Tôi trả 300.000 chia 3.

    let detail = await getSplitGroupDetail(g.group.id);
    expect(detail.balances.map((b) => [b.displayName, b.balance, b.isMe])).toEqual([
      ['Tôi', 200_000, true], ['An', -100_000, false], ['Bình', -100_000, false],
    ]);
    expect(detail.balances.reduce((acc, b) => acc + b.balance, 0)).toBe(0);
    expect(detail.suggestions).toEqual([
      { fromMemberId: an.id, fromName: 'An', toMemberId: me.id, toName: 'Tôi', amount: 100_000 },
      { fromMemberId: binh.id, fromName: 'Bình', toMemberId: me.id, toName: 'Tôi', amount: 100_000 },
    ].sort((a, b) => (a.fromMemberId < b.fromMemberId ? -1 : 1)));
    expect(detail.expenses).toHaveLength(1);
    expect(detail.shares).toHaveLength(3);

    // AC6: An trả Tôi 100.000đ → An 0, Tôi 100.000.
    await recordSettlement(
      { groupId: g.group.id, fromMemberId: an.id, toMemberId: me.id, amount: 100_000, date: '2026-12-01' },
      LATER,
      ids,
    );
    detail = await getSplitGroupDetail(g.group.id);
    expect(detail.balances.map((b) => b.balance)).toEqual([100_000, 0, -100_000]);
    expect(detail.balances.reduce((acc, b) => acc + b.balance, 0)).toBe(0);
    expect(detail.settlements).toHaveLength(1);
    expect(detail.suggestions).toEqual([
      { fromMemberId: binh.id, fromName: 'Bình', toMemberId: me.id, toName: 'Tôi', amount: 100_000 },
    ]);
    expect(await count('transactions')).toBe(1); // chỉ phần của Tôi, không có giao dịch giả cho thanh toán
  });

  test('khoản chung / thanh toán đã xoá mềm bị bỏ qua khỏi số dư và danh sách', async () => {
    const g = await makeGroup();
    const [me, an] = g.members;
    const { expense } = await addSharedExpense(equalInput(g), NOW, ids);
    const s = await recordSettlement(
      { groupId: g.group.id, fromMemberId: an.id, toMemberId: me.id, amount: 50_000, date: '2026-12-01' },
      LATER,
      ids,
    );
    await db.runAsync('UPDATE split_expenses SET deleted_at = ? WHERE id = ?', [LATER.toISOString(), expense.id]);
    await db.runAsync('UPDATE settlements SET deleted_at = ? WHERE id = ?', [LATER.toISOString(), s.id]);

    const detail = await getSplitGroupDetail(g.group.id);
    expect(detail.expenses).toEqual([]);
    expect(detail.shares).toEqual([]);
    expect(detail.settlements).toEqual([]);
    expect(detail.balances.every((b) => b.balance === 0)).toBe(true);
    expect(detail.suggestions).toEqual([]);
  });

  test('danh sách khoản chung và thanh toán mới nhất trước', async () => {
    const g = await makeGroup();
    const [me, an] = g.members;
    const older = await addSharedExpense(equalInput(g, { date: '2026-11-20', recordMyExpense: false }), NOW, ids);
    const newer = await addSharedExpense(equalInput(g, { date: '2026-11-29', recordMyExpense: false }), NOW, ids);
    const s1 = await recordSettlement({ groupId: g.group.id, fromMemberId: an.id, toMemberId: me.id, amount: 1_000, date: '2026-12-01' }, NOW, ids);
    const s2 = await recordSettlement({ groupId: g.group.id, fromMemberId: an.id, toMemberId: me.id, amount: 2_000, date: '2026-12-02' }, NOW, ids);
    const detail = await getSplitGroupDetail(g.group.id);
    expect(detail.expenses.map((e) => e.id)).toEqual([newer.expense.id, older.expense.id]);
    expect(detail.settlements.map((s) => s.id)).toEqual([s2.id, s1.id]);
  });

  test('nhóm không tồn tại → ERR_GROUP_NOT_FOUND', async () => {
    await expect(getSplitGroupDetail('nope')).rejects.toMatchObject({ code: 'ERR_GROUP_NOT_FOUND' });
  });

  test('listSplitGroups: ACTIVE trước ARCHIVED, kèm thành viên và số dư của mình; nhóm khác không lẫn số dư', async () => {
    const first = await makeGroup();
    const second = await createSplitGroup(
      { name: 'Đi Đà Lạt', members: [{ displayName: 'Tôi', isMe: true }, { displayName: 'Chi', isMe: false }] },
      LATER,
      ids,
    );
    await addSharedExpense(equalInput(first), NOW, ids); // Tôi +200.000 ở nhóm 1.
    const chi = second.members[1];
    await addSharedExpense(
      {
        groupId: second.group.id,
        payerMemberId: chi.id,
        amount: 80_000,
        splitMethod: 'EQUAL',
        date: '2026-12-01',
        shares: computeEqualShares(80_000, second.members.map((m) => m.id), chi.id),
        recordMyExpense: false,
      },
      LATER,
      ids,
    ); // Tôi −40.000 ở nhóm 2.

    let list = await listSplitGroups();
    expect(list.map((x) => [x.group.name, x.myBalance, x.members.length])).toEqual([
      ['Đi Đà Lạt', -40_000, 2],
      ['Phòng 302', 200_000, 3],
    ]);

    const archived = await setSplitGroupStatus(second.group.id, 'ARCHIVED', LATER);
    expect(archived).toMatchObject({ status: 'ARCHIVED', updatedAt: LATER.toISOString() });
    list = await listSplitGroups();
    expect(list.map((x) => [x.group.name, x.group.status])).toEqual([
      ['Phòng 302', 'ACTIVE'],
      ['Đi Đà Lạt', 'ARCHIVED'],
    ]);
  });

  test('listSplitGroups rỗng khi chưa có nhóm', async () => {
    expect(await listSplitGroups()).toEqual([]);
  });
});

describe('setSplitGroupStatus', () => {
  test('lưu trữ rồi khôi phục nhóm; trạng thái lạ → ERR_GROUP_INVALID; nhóm lạ → ERR_GROUP_NOT_FOUND', async () => {
    const g = await makeGroup();
    expect((await setSplitGroupStatus(g.group.id, 'ARCHIVED', LATER)).status).toBe('ARCHIVED');
    expect((await setSplitGroupStatus(g.group.id, 'ACTIVE', LATER)).status).toBe('ACTIVE');
    await expect(setSplitGroupStatus(g.group.id, 'GONE' as never)).rejects.toMatchObject({ code: 'ERR_GROUP_INVALID' });
    await expect(setSplitGroupStatus('nope', 'ARCHIVED')).rejects.toMatchObject({ code: 'ERR_GROUP_NOT_FOUND' });
  });
});
