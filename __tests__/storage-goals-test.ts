import { computeGoalsFundImpact } from '@/logic/savingsGoal';
import {
  GoalStorageError,
  cancelGoal,
  contributeToGoal,
  createGoal,
  getGoal,
  listGoalContributions,
  listGoals,
  updateGoal,
} from '@/storage/goals';
import { initStorage } from '@/storage/db';
import { makeTestDb } from './helpers/sqljsDb';

let db: Awaited<ReturnType<typeof makeTestDb>>;
let seq = 0;
const newId = () => `id-${++seq}`;

const TODAY = '2026-12-01';
const NOW = new Date('2026-12-01T03:00:00.000Z');

function at(dayOffset: number): Date {
  return new Date(NOW.getTime() + dayOffset * 24 * 60 * 60 * 1000);
}

function dateOf(d: Date): string {
  return d.toISOString().slice(0, 10);
}

async function makeGoal(patch: Partial<Parameters<typeof createGoal>[0]> = {}) {
  return createGoal(
    { name: 'Mua laptop', targetAmount: 1_000_000, targetDate: '2027-03-31', reserveMonthly: true, ...patch },
    TODAY,
    NOW,
    newId,
  );
}

async function deposit(goalId: string, amount: number, now = NOW) {
  return contributeToGoal({ goalId, amount, direction: 'DEPOSIT', date: dateOf(now) }, now, newId);
}

async function withdraw(goalId: string, amount: number, now = NOW) {
  return contributeToGoal({ goalId, amount, direction: 'WITHDRAW', date: dateOf(now) }, now, newId);
}

async function errorCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof GoalStorageError) return error.code;
    throw error;
  }
  return 'NO_ERROR';
}

beforeEach(async () => {
  seq = 0;
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => db.close());

describe('createGoal (AC1)', () => {
  test('dữ liệu hợp lệ lưu với status ACTIVE, trim tên, lưu đúng cột', async () => {
    const goal = await makeGoal({ name: '  Mua laptop  ' });
    expect(goal).toEqual({
      id: 'id-1',
      name: 'Mua laptop',
      targetAmount: 1_000_000,
      targetDate: '2027-03-31',
      reserveMonthly: true,
      status: 'ACTIVE',
      lastCelebratedAt: null,
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
      deletedAt: null,
    });
    expect(await getGoal('id-1')).toEqual(goal);
    expect(await listGoals()).toEqual([goal]);
  });

  test('biên hợp lệ: tên 1 và 40 ký tự, 10.000 và 999.999.999đ', async () => {
    await makeGoal({ name: 'a', targetAmount: 10_000 });
    await makeGoal({ name: 'b'.repeat(40), targetAmount: 999_999_999 });
    expect(await listGoals()).toHaveLength(2);
  });

  test.each([
    ['tên rỗng', { name: '' }],
    ['tên toàn khoảng trắng', { name: '   ' }],
    ['tên 41 ký tự', { name: 'x'.repeat(41) }],
    ['số tiền 9.999', { targetAmount: 9_999 }],
    ['số tiền 1.000.000.000', { targetAmount: 1_000_000_000 }],
    ['số tiền không nguyên', { targetAmount: 50_000.5 }],
    ['hạn = hôm nay', { targetDate: TODAY }],
    ['hạn trong quá khứ', { targetDate: '2026-11-30' }],
    ['hạn sai định dạng', { targetDate: '2027-13-01' }],
    ['hạn không tồn tại', { targetDate: '2027-02-30' }],
  ])('từ chối %s bằng ERR_GOAL_INVALID', async (_label, patch) => {
    expect(await errorCode(makeGoal(patch))).toBe('ERR_GOAL_INVALID');
    expect(await listGoals()).toHaveLength(0);
  });

  test('không có hạn thì reserveMonthly bị ép false', async () => {
    const goal = await makeGoal({ targetDate: null, reserveMonthly: true });
    expect(goal.targetDate).toBeNull();
    expect(goal.reserveMonthly).toBe(false);
  });

  test('listGoals bỏ mục tiêu xoá mềm', async () => {
    const a = await makeGoal();
    await makeGoal({ name: 'Mua xe' });
    await db.runAsync('UPDATE savings_goals SET deleted_at = ? WHERE id = ?', [NOW.toISOString(), a.id]);
    expect((await listGoals()).map((g) => g.name)).toEqual(['Mua xe']);
    expect(await getGoal(a.id)).toBeNull();
  });
});

describe('contributeToGoal', () => {
  test('AC3: góp đủ 700k + 300k → ACHIEVED, chúc mừng và ghi lastCelebratedAt', async () => {
    const goal = await makeGoal();
    const first = await deposit(goal.id, 700_000);
    expect(first.celebrated).toBe(false);
    expect(first.goal.status).toBe('ACTIVE');

    const second = await deposit(goal.id, 300_000);
    expect(second.celebrated).toBe(true);
    expect(second.goal.status).toBe('ACHIEVED');
    expect(second.goal.lastCelebratedAt).toBe(NOW.toISOString());
    expect(second.contribution).toMatchObject({ goalId: goal.id, amount: 300_000, direction: 'DEPOSIT', deletedAt: null });
  });

  test('AC4/EC-21/BR-124: rút từ ACHIEVED → ACTIVE; góp lại trong 30 ngày → ACHIEVED nhưng KHÔNG chúc mừng', async () => {
    const goal = await makeGoal();
    await deposit(goal.id, 1_000_000);

    const afterWithdraw = await withdraw(goal.id, 200_000, at(2));
    expect(afterWithdraw.goal.status).toBe('ACTIVE');
    expect(afterWithdraw.celebrated).toBe(false);

    const afterRedeposit = await deposit(goal.id, 200_000, at(12));
    expect(afterRedeposit.goal.status).toBe('ACHIEVED');
    expect(afterRedeposit.celebrated).toBe(false);
    expect(afterRedeposit.goal.lastCelebratedAt).toBe(NOW.toISOString());
  });

  test('G2: rút rồi góp lại sau 31 ngày → chúc mừng lại và cập nhật lastCelebratedAt', async () => {
    const goal = await makeGoal();
    await deposit(goal.id, 1_000_000);
    await withdraw(goal.id, 100_000, at(1));
    const again = await deposit(goal.id, 100_000, at(31));
    expect(again.goal.status).toBe('ACHIEVED');
    expect(again.celebrated).toBe(true);
    expect(again.goal.lastCelebratedAt).toBe(at(31).toISOString());
  });

  test('góp thêm khi đang ACHIEVED giữ ACHIEVED và không chúc mừng lại', async () => {
    const goal = await makeGoal();
    await deposit(goal.id, 1_000_000);
    const extra = await deposit(goal.id, 50_000, at(40));
    expect(extra.goal.status).toBe('ACHIEVED');
    expect(extra.celebrated).toBe(false);
  });

  test('AC5/G3: rút 600.000 khi chỉ có 500.000 → ERR_GOAL_OVERWITHDRAW, không ghi gì', async () => {
    const goal = await makeGoal();
    await deposit(goal.id, 500_000);
    const error = await withdraw(goal.id, 600_000).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GoalStorageError);
    expect(error).toMatchObject({ code: 'ERR_GOAL_OVERWITHDRAW', message: 'Mục tiêu chỉ có 500.000đ' });
    expect(await listGoalContributions(goal.id)).toHaveLength(1);
    expect((await getGoal(goal.id))?.status).toBe('ACTIVE');
  });

  test('rút đúng bằng số đã góp được phép (về 0)', async () => {
    const goal = await makeGoal();
    await deposit(goal.id, 500_000);
    const result = await withdraw(goal.id, 500_000);
    expect(result.contribution.direction).toBe('WITHDRAW');
    expect(await errorCode(withdraw(goal.id, 1))).toBe('ERR_GOAL_OVERWITHDRAW');
  });

  test('số tiền, hướng, ngày, ghi chú không hợp lệ → ERR_GOAL_INVALID', async () => {
    const goal = await makeGoal();
    const base = { goalId: goal.id, amount: 100_000, direction: 'DEPOSIT' as const, date: TODAY };
    expect(await errorCode(contributeToGoal({ ...base, amount: 0 }, NOW, newId))).toBe('ERR_GOAL_INVALID');
    expect(await errorCode(contributeToGoal({ ...base, amount: -5 }, NOW, newId))).toBe('ERR_GOAL_INVALID');
    expect(await errorCode(contributeToGoal({ ...base, amount: 1.5 }, NOW, newId))).toBe('ERR_GOAL_INVALID');
    expect(await errorCode(contributeToGoal({ ...base, amount: 1_000_000_000 }, NOW, newId))).toBe('ERR_GOAL_INVALID');
    expect(await errorCode(contributeToGoal({ ...base, date: '2026-02-30' }, NOW, newId))).toBe('ERR_GOAL_INVALID');
    expect(await errorCode(contributeToGoal({ ...base, note: 'x'.repeat(101) }, NOW, newId))).toBe('ERR_GOAL_INVALID');
    expect(await listGoalContributions()).toHaveLength(0);
  });

  test('mục tiêu không tồn tại → ERR_GOAL_NOT_FOUND', async () => {
    expect(await errorCode(deposit('missing', 100_000))).toBe('ERR_GOAL_NOT_FOUND');
  });

  test('mục tiêu CANCELLED không nhận góp/rút → ERR_GOAL_CANCELLED', async () => {
    const goal = await makeGoal();
    await cancelGoal(goal.id, TODAY, NOW, newId);
    expect(await errorCode(deposit(goal.id, 100_000))).toBe('ERR_GOAL_CANCELLED');
    expect(await errorCode(withdraw(goal.id, 100_000))).toBe('ERR_GOAL_CANCELLED');
  });

  test('ghi chú được trim; ghi chú trống bị bỏ', async () => {
    const goal = await makeGoal();
    const withNote = await contributeToGoal(
      { goalId: goal.id, amount: 50_000, direction: 'DEPOSIT', date: TODAY, note: '  lương tháng 12  ' },
      NOW,
      newId,
    );
    const blank = await contributeToGoal(
      { goalId: goal.id, amount: 50_000, direction: 'DEPOSIT', date: TODAY, note: '   ' },
      NOW,
      newId,
    );
    expect(withNote.contribution.note).toBe('lương tháng 12');
    expect(blank.contribution.note).toBeUndefined();
  });

  test('nguyên tử: lỗi khi cập nhật mục tiêu thì rollback cả bản ghi góp', async () => {
    const goal = await makeGoal();
    await db.execAsync(`
      CREATE TRIGGER fail_goal_update BEFORE UPDATE ON savings_goals
      BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
    `);
    await expect(deposit(goal.id, 100_000)).rejects.toThrow('simulated failure');
    expect(await listGoalContributions(goal.id)).toHaveLength(0);
  });

  test('hai lần gọi đồng thời được xếp hàng, không BEGIN lồng và không rút quá', async () => {
    const goal = await makeGoal();
    await deposit(goal.id, 500_000);
    const results = await Promise.allSettled([withdraw(goal.id, 400_000), withdraw(goal.id, 400_000)]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    const rejected = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(rejected?.reason).toMatchObject({ code: 'ERR_GOAL_OVERWITHDRAW', message: 'Mục tiêu chỉ có 100.000đ' });
  });
});

describe('listGoalContributions', () => {
  test('sắp xếp date DESC, created_at DESC; lọc xoá mềm và theo goalId', async () => {
    const a = await makeGoal();
    const b = await makeGoal({ name: 'Mua xe' });
    await contributeToGoal({ goalId: a.id, amount: 10_000, direction: 'DEPOSIT', date: '2026-12-01' }, at(0), newId);
    await contributeToGoal({ goalId: a.id, amount: 20_000, direction: 'DEPOSIT', date: '2026-12-03' }, at(1), newId);
    await contributeToGoal({ goalId: a.id, amount: 30_000, direction: 'DEPOSIT', date: '2026-12-03' }, at(2), newId);
    const gone = await contributeToGoal({ goalId: a.id, amount: 40_000, direction: 'DEPOSIT', date: '2026-12-05' }, at(3), newId);
    await contributeToGoal({ goalId: b.id, amount: 50_000, direction: 'DEPOSIT', date: '2026-12-02' }, at(4), newId);
    await db.runAsync('UPDATE goal_contributions SET deleted_at = ? WHERE id = ?', [NOW.toISOString(), gone.contribution.id]);

    expect((await listGoalContributions(a.id)).map((c) => c.amount)).toEqual([30_000, 20_000, 10_000]);
    expect((await listGoalContributions()).map((c) => c.amount)).toEqual([30_000, 20_000, 50_000, 10_000]);
  });
});

describe('cancelGoal (AC7)', () => {
  test('hoàn trả toàn bộ số đã góp bằng một WITHDRAW, CANCELLED, reserve_monthly = 0', async () => {
    const goal = await makeGoal();
    await deposit(goal.id, 500_000);
    const result = await cancelGoal(goal.id, '2026-12-05', at(4), newId);

    expect(result.refundAmount).toBe(500_000);
    expect(result.goal).toMatchObject({ status: 'CANCELLED', reserveMonthly: false });
    const [refund] = await listGoalContributions(goal.id);
    expect(refund).toMatchObject({
      amount: 500_000,
      direction: 'WITHDRAW',
      date: '2026-12-05',
      note: 'Hoàn trả khi huỷ mục tiêu',
    });
    expect(await listGoalContributions(goal.id)).toHaveLength(2);
  });

  test('tổng đã góp vượt trần 1 dòng → chia nhỏ hoàn trả thành nhiều dòng WITHDRAW, vẫn thành công', async () => {
    const goal = await makeGoal({ targetAmount: 999_999_999 });
    await deposit(goal.id, 999_999_999);
    await deposit(goal.id, 1);
    const result = await cancelGoal(goal.id, TODAY, at(1), newId);

    expect(result.refundAmount).toBe(1_000_000_000);
    expect(result.goal).toMatchObject({ status: 'CANCELLED' });
    const all = await listGoalContributions(goal.id);
    const net = all.reduce((sum, c) => sum + (c.direction === 'DEPOSIT' ? c.amount : -c.amount), 0);
    expect(net).toBe(0); // savedAmount về 0
    const refunds = all.filter((c) => c.note === 'Hoàn trả khi huỷ mục tiêu');
    expect(refunds.map((c) => c.amount).sort((a, b) => b - a)).toEqual([999_999_999, 1]);
    expect(refunds.every((c) => c.direction === 'WITHDRAW')).toBe(true);
  });

  test('chưa góp gì thì không tạo bản ghi hoàn trả', async () => {
    const goal = await makeGoal();
    const result = await cancelGoal(goal.id, TODAY, NOW, newId);
    expect(result.refundAmount).toBe(0);
    expect(result.goal.status).toBe('CANCELLED');
    expect(await listGoalContributions(goal.id)).toHaveLength(0);
  });

  test('mục tiêu ACHIEVED cũng huỷ được và hoàn trả đủ', async () => {
    const goal = await makeGoal();
    await deposit(goal.id, 1_000_000);
    const result = await cancelGoal(goal.id, TODAY, NOW, newId);
    expect(result).toMatchObject({ refundAmount: 1_000_000, goal: { status: 'CANCELLED' } });
  });

  test('huỷ lần hai hoặc mục tiêu không có → lỗi, không tạo thêm bản ghi', async () => {
    const goal = await makeGoal();
    await deposit(goal.id, 100_000);
    await cancelGoal(goal.id, TODAY, NOW, newId);
    expect(await errorCode(cancelGoal(goal.id, TODAY, NOW, newId))).toBe('ERR_GOAL_CANCELLED');
    expect(await errorCode(cancelGoal('missing', TODAY, NOW, newId))).toBe('ERR_GOAL_NOT_FOUND');
    expect(await listGoalContributions(goal.id)).toHaveLength(2);
  });

  test('nguyên tử: lỗi khi đổi trạng thái thì rollback cả bản ghi hoàn trả', async () => {
    const goal = await makeGoal();
    await deposit(goal.id, 500_000);
    await db.execAsync(`
      CREATE TRIGGER fail_goal_cancel BEFORE UPDATE ON savings_goals
      BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
    `);
    await expect(cancelGoal(goal.id, TODAY, NOW, newId)).rejects.toThrow('simulated failure');
    expect(await listGoalContributions(goal.id)).toHaveLength(1);
    expect((await getGoal(goal.id))?.status).toBe('ACTIVE');
  });

  test('tích hợp: sau huỷ không còn dành sẵn và quỹ tháng được trả lại', async () => {
    const goal = await makeGoal({ targetAmount: 1_200_000, targetDate: '2027-02-28' });
    await deposit(goal.id, 500_000);
    const { goal: cancelled } = await cancelGoal(goal.id, TODAY, NOW, newId);
    const impact = computeGoalsFundImpact([cancelled], await listGoalContributions(), '2026-12', TODAY);
    expect(impact).toMatchObject({ reserveRemaining: 0, netContributionInMonth: 0, totalFundImpact: 0 });
  });
});

describe('updateGoal', () => {
  test('sửa tên, số tiền, hạn, reserveMonthly; reserveMonthly tắt khi bỏ hạn', async () => {
    const goal = await makeGoal();
    const edited = await updateGoal(goal.id, { name: ' Mua máy ', targetAmount: 2_000_000 }, TODAY, at(1));
    expect(edited).toMatchObject({ name: 'Mua máy', targetAmount: 2_000_000, reserveMonthly: true });
    expect(edited.updatedAt).toBe(at(1).toISOString());

    const noDate = await updateGoal(goal.id, { targetDate: null }, TODAY, at(2));
    expect(noDate).toMatchObject({ targetDate: null, reserveMonthly: false });
  });

  test('hạn mới phải > hôm nay, giữ nguyên hạn cũ đã trôi qua thì được phép', async () => {
    const goal = await makeGoal();
    expect(await errorCode(updateGoal(goal.id, { targetDate: TODAY }, TODAY, NOW))).toBe('ERR_GOAL_INVALID');
    expect(await errorCode(updateGoal(goal.id, { name: '' }, TODAY, NOW))).toBe('ERR_GOAL_INVALID');
    expect(await errorCode(updateGoal(goal.id, { targetAmount: 5_000 }, TODAY, NOW))).toBe('ERR_GOAL_INVALID');
    const later = await updateGoal(goal.id, { name: 'Đổi tên' }, '2027-06-01', NOW);
    expect(later.name).toBe('Đổi tên');
  });

  test('hạ số tiền xuống ≤ đã góp → ACHIEVED (không chúc mừng, không ghi lastCelebratedAt)', async () => {
    const goal = await makeGoal();
    await deposit(goal.id, 600_000);
    const edited = await updateGoal(goal.id, { targetAmount: 500_000 }, TODAY, at(1));
    expect(edited.status).toBe('ACHIEVED');
    expect(edited.lastCelebratedAt).toBeNull();
  });

  test('nâng số tiền cao hơn đã góp khi ACHIEVED → ACTIVE (EC-21)', async () => {
    const goal = await makeGoal();
    await deposit(goal.id, 1_000_000);
    const edited = await updateGoal(goal.id, { targetAmount: 2_000_000 }, TODAY, at(1));
    expect(edited.status).toBe('ACTIVE');
    expect(edited.lastCelebratedAt).toBe(NOW.toISOString());
  });

  test('mục tiêu CANCELLED không được sửa; không tồn tại → ERR_GOAL_NOT_FOUND', async () => {
    const goal = await makeGoal();
    await cancelGoal(goal.id, TODAY, NOW, newId);
    expect(await errorCode(updateGoal(goal.id, { name: 'x' }, TODAY, NOW))).toBe('ERR_GOAL_CANCELLED');
    expect(await errorCode(updateGoal('missing', { name: 'x' }, TODAY, NOW))).toBe('ERR_GOAL_NOT_FOUND');
  });
});

describe('tích hợp với quỹ chi tiêu (AC3, AC4, AC6, G4)', () => {
  test('dành sẵn + góp dần: tổng ảnh hưởng quỹ không đổi, rút làm quỹ tăng lại', async () => {
    const goal = await makeGoal({ targetAmount: 1_200_000, targetDate: '2027-02-28' }); // cần 400.000/tháng
    const impactOf = async () =>
      computeGoalsFundImpact(await listGoals(), await listGoalContributions(), '2026-12', TODAY).totalFundImpact;

    expect(await impactOf()).toBe(400_000);
    await deposit(goal.id, 150_000);
    expect(await impactOf()).toBe(400_000);
    await deposit(goal.id, 250_000);
    expect(await impactOf()).toBe(400_000);
    await withdraw(goal.id, 200_000);
    // Rút trong tháng giảm net 200.000 nhưng phần còn phải dành sẵn tăng lại 200.000: tổng vẫn là phần cần góp.
    expect(await impactOf()).toBe(400_000);
  });
});
