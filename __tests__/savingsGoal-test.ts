import { computeDayLimit } from '@/logic/dailyAllowance';
import {
  CELEBRATION_COOLDOWN_DAYS,
  MAX_GOAL_AMOUNT,
  MAX_GOAL_NAME_LENGTH,
  MIN_GOAL_AMOUNT,
  computeGoalProgress,
  computeGoalsFundImpact,
  computeMonthlyGoalReserveRemaining,
  computeRequiredMonthly,
  computeSavedAmount,
  monthsRemaining,
  shouldCelebrateAchievement,
} from '@/logic/savingsGoal';
import type { GoalContribution, GoalContributionDirection, SavingsGoal } from '@/types';

const STAMP = '2026-11-01T03:00:00.000Z';

function goal(patch: Partial<SavingsGoal> = {}): SavingsGoal {
  return {
    id: 'g1',
    name: 'Mua laptop',
    targetAmount: 3_000_000,
    targetDate: '2027-02-28',
    reserveMonthly: false,
    status: 'ACTIVE',
    lastCelebratedAt: null,
    createdAt: STAMP,
    updatedAt: STAMP,
    deletedAt: null,
    ...patch,
  };
}

let seq = 0;
function contribution(
  amount: number,
  direction: GoalContributionDirection = 'DEPOSIT',
  date = '2026-12-01',
  patch: Partial<GoalContribution> = {},
): GoalContribution {
  seq += 1;
  return { id: `c${seq}`, goalId: 'g1', amount, date, direction, createdAt: STAMP, deletedAt: null, ...patch };
}

describe('hằng số', () => {
  test('khớp SPEC-US11', () => {
    expect(MIN_GOAL_AMOUNT).toBe(10_000);
    expect(MAX_GOAL_AMOUNT).toBe(999_999_999);
    expect(MAX_GOAL_NAME_LENGTH).toBe(40);
    expect(CELEBRATION_COOLDOWN_DAYS).toBe(30);
  });
});

describe('computeSavedAmount (BR-60)', () => {
  test('DEPOSIT trừ WITHDRAW, bỏ bản ghi đã xoá mềm', () => {
    expect(
      computeSavedAmount([
        contribution(500_000),
        contribution(200_000, 'WITHDRAW'),
        contribution(300_000, 'DEPOSIT', '2026-12-01', { deletedAt: STAMP }),
      ]),
    ).toBe(300_000);
  });

  test('rỗng là 0 và không bao giờ âm', () => {
    expect(computeSavedAmount([])).toBe(0);
    expect(computeSavedAmount([contribution(100_000, 'WITHDRAW')])).toBe(0);
  });
});

describe('monthsRemaining', () => {
  test('tính cả tháng hiện tại', () => {
    expect(monthsRemaining('2026-12-01', '2026-12-31')).toBe(1);
    expect(monthsRemaining('2026-12-15', '2027-02-01')).toBe(3);
    expect(monthsRemaining('2026-11-30', '2027-11-30')).toBe(13);
  });

  test('quá hạn thì tối thiểu 1', () => {
    expect(monthsRemaining('2027-03-01', '2027-01-15')).toBe(1);
  });
});

describe('computeRequiredMonthly (BR-62)', () => {
  test('G1/AC2: 2.000.000 / 3 → 667.000 (làm tròn lên 1.000đ)', () => {
    expect(computeRequiredMonthly(2_000_000, 3)).toBe(667_000);
  });

  test('chia hết thì giữ nguyên, không làm tròn thừa', () => {
    expect(computeRequiredMonthly(3_000_000, 3)).toBe(1_000_000);
    expect(computeRequiredMonthly(1_000, 1)).toBe(1_000);
    expect(computeRequiredMonthly(1_001, 1)).toBe(2_000);
  });

  test('còn lại <= 0 trả 0; monthsLeft < 1 coi là 1', () => {
    expect(computeRequiredMonthly(0, 3)).toBe(0);
    expect(computeRequiredMonthly(-5, 3)).toBe(0);
    expect(computeRequiredMonthly(500_000, 0)).toBe(500_000);
  });
});

describe('shouldCelebrateAchievement (BR-124)', () => {
  const last = '2026-12-01T03:00:00.000Z';

  test('chưa từng chúc mừng thì true', () => {
    expect(shouldCelebrateAchievement(null, last)).toBe(true);
  });

  test('G2: sau 10 ngày false, sau 31 ngày true', () => {
    expect(shouldCelebrateAchievement(last, '2026-12-11T03:00:00.000Z')).toBe(false);
    expect(shouldCelebrateAchievement(last, '2027-01-01T03:00:00.000Z')).toBe(true);
  });

  test('biên: đúng 30 ngày là true, thiếu 1 ms là false', () => {
    expect(shouldCelebrateAchievement(last, '2026-12-31T03:00:00.000Z')).toBe(true);
    expect(shouldCelebrateAchievement(last, '2026-12-31T02:59:59.999Z')).toBe(false);
  });
});

describe('computeGoalProgress', () => {
  test('AC2: 3.000.000, đã góp 1.000.000, còn 3 tháng → cần 667.000/tháng', () => {
    const progress = computeGoalProgress(goal(), [contribution(1_000_000)], '2026-12-15');
    expect(progress).toMatchObject({
      savedAmount: 1_000_000,
      remaining: 2_000_000,
      percent: 33,
      monthsLeft: 3,
      requiredMonthly: 667_000,
    });
  });

  test('không có hạn → monthsLeft/requiredMonthly null, không chậm tiến độ', () => {
    const progress = computeGoalProgress(goal({ targetDate: null }), [contribution(500_000)], '2027-06-01');
    expect(progress.monthsLeft).toBeNull();
    expect(progress.requiredMonthly).toBeNull();
    expect(progress.isBehindSchedule).toBe(false);
  });

  test('percent kẹp 100 và remaining về 0 khi vượt mục tiêu', () => {
    const progress = computeGoalProgress(goal({ status: 'ACHIEVED' }), [contribution(3_500_000)], '2026-12-15');
    expect(progress).toMatchObject({ savedAmount: 3_500_000, remaining: 0, percent: 100, requiredMonthly: 0 });
  });

  describe('isBehindSchedule', () => {
    test('quá hạn mà chưa đạt thì chậm', () => {
      expect(computeGoalProgress(goal(), [contribution(2_900_000)], '2027-03-01').isBehindSchedule).toBe(true);
    });

    test('chưa trôi qua 1 tháng thì chưa chậm dù chưa góp', () => {
      expect(computeGoalProgress(goal(), [], '2026-11-29').isBehindSchedule).toBe(false);
    });

    test('sau >= 1 tháng, đã góp ít hơn tỷ lệ thời gian thì chậm; đủ thì không', () => {
      // 2026-11-01 → 2027-02-28 = 119 ngày; đến 2027-01-01 đã 61 ngày ⇒ kỳ vọng ≈ 1.537.815đ.
      expect(computeGoalProgress(goal(), [contribution(1_000_000)], '2027-01-01').isBehindSchedule).toBe(true);
      expect(computeGoalProgress(goal(), [contribution(1_600_000)], '2027-01-01').isBehindSchedule).toBe(false);
    });

    test('mục tiêu đã đạt hoặc đã huỷ không bao giờ chậm', () => {
      expect(computeGoalProgress(goal({ status: 'ACHIEVED' }), [], '2027-03-01').isBehindSchedule).toBe(false);
      expect(computeGoalProgress(goal({ status: 'CANCELLED' }), [], '2027-03-01').isBehindSchedule).toBe(false);
    });
  });
});

describe('computeMonthlyGoalReserveRemaining (BR-63, AC6, G4)', () => {
  // Còn 3 tháng (12/2026–02/2027), chưa góp trước tháng 12: cần 1.000.000 / tháng.
  const reserved = () => goal({ reserveMonthly: true });
  const month = '2026-12';
  const today = '2026-12-10';

  test('không dành sẵn / không có hạn / không ACTIVE → 0', () => {
    expect(computeMonthlyGoalReserveRemaining(goal(), [], month, today)).toBe(0);
    expect(computeMonthlyGoalReserveRemaining(reserved(), [], month, today)).toBe(1_000_000);
    expect(computeMonthlyGoalReserveRemaining(goal({ reserveMonthly: true, targetDate: null }), [], month, today)).toBe(0);
    expect(computeMonthlyGoalReserveRemaining({ ...reserved(), status: 'ACHIEVED' }, [], month, today)).toBe(0);
    expect(computeMonthlyGoalReserveRemaining({ ...reserved(), status: 'CANCELLED' }, [], month, today)).toBe(0);
  });

  test('AC6: cần 400.000, đã góp 150.000 → còn thiếu 250.000; góp đủ → 0', () => {
    const g = goal({ reserveMonthly: true, targetAmount: 1_200_000 });
    expect(computeMonthlyGoalReserveRemaining(g, [], month, today)).toBe(400_000);
    expect(computeMonthlyGoalReserveRemaining(g, [contribution(150_000, 'DEPOSIT', '2026-12-05')], month, today)).toBe(
      250_000,
    );
    expect(
      computeMonthlyGoalReserveRemaining(
        g,
        [contribution(150_000, 'DEPOSIT', '2026-12-05'), contribution(250_000, 'DEPOSIT', '2026-12-09')],
        month,
        today,
      ),
    ).toBe(0);
  });

  test('góp vượt phần cần góp thì kẹp 0, không âm', () => {
    expect(computeMonthlyGoalReserveRemaining(reserved(), [contribution(2_000_000, 'DEPOSIT', '2026-12-02')], month, today)).toBe(0);
  });

  test('số đã góp trước tháng làm giảm phần cần góp đầu tháng', () => {
    // Đã góp 900.000 từ tháng trước ⇒ còn 2.100.000 / 3 = 700.000.
    expect(computeMonthlyGoalReserveRemaining(reserved(), [contribution(900_000, 'DEPOSIT', '2026-11-20')], month, today)).toBe(700_000);
  });

  test('rút trong tháng làm net âm: không cộng thêm, dùng max(0, net)', () => {
    const history = [contribution(900_000, 'DEPOSIT', '2026-11-20'), contribution(100_000, 'WITHDRAW', '2026-12-03')];
    // Đầu tháng (trước 12-01): đã góp 900.000 ⇒ cần 700.000; net tháng = -100.000 → coi 0.
    expect(computeMonthlyGoalReserveRemaining(reserved(), history, month, today)).toBe(700_000);
  });
});

describe('computeGoalsFundImpact (AC3, AC4, AC6, AC7, G4)', () => {
  const month = '2026-12';
  const today = '2026-12-10';

  test('không có mục tiêu/đóng góp → toàn 0 (hành vi cũ giữ nguyên)', () => {
    expect(computeGoalsFundImpact([], [], month, today)).toEqual({
      netContributionInMonth: 0,
      reserveRemaining: 0,
      totalFundImpact: 0,
      reservedGoalCount: 0,
    });
  });

  test('AC3: góp không dành sẵn vẫn trừ quỹ tháng đúng số vừa góp', () => {
    const impact = computeGoalsFundImpact([goal()], [contribution(300_000, 'DEPOSIT', '2026-12-05')], month, today);
    expect(impact).toMatchObject({ netContributionInMonth: 300_000, reserveRemaining: 0, totalFundImpact: 300_000 });
  });

  test('AC4: rút trả tiền lại quỹ (net âm khi rút tiền góp từ tháng trước)', () => {
    const contributions = [contribution(1_000_000, 'DEPOSIT', '2026-11-20'), contribution(200_000, 'WITHDRAW', '2026-12-05')];
    expect(computeGoalsFundImpact([goal()], contributions, month, today).totalFundImpact).toBe(-200_000);
  });

  test('AC7: huỷ mục tiêu hoàn trả và hết dành sẵn', () => {
    const cancelled = goal({ status: 'CANCELLED', reserveMonthly: false });
    const contributions = [
      contribution(500_000, 'DEPOSIT', '2026-11-20'),
      contribution(500_000, 'WITHDRAW', '2026-12-05', { note: 'Hoàn trả khi huỷ mục tiêu' }),
    ];
    expect(computeGoalsFundImpact([cancelled], contributions, month, today)).toMatchObject({
      netContributionInMonth: -500_000,
      reserveRemaining: 0,
      totalFundImpact: -500_000,
      reservedGoalCount: 0,
    });
  });

  test('G4: dành sẵn + góp dần trong tháng KHÔNG trừ 2 lần — tổng ảnh hưởng luôn bằng phần cần góp', () => {
    const g = goal({ reserveMonthly: true, targetAmount: 1_200_000 }); // cần 400.000/tháng
    const steps = [
      [] as GoalContribution[],
      [contribution(150_000, 'DEPOSIT', '2026-12-04')],
      [contribution(150_000, 'DEPOSIT', '2026-12-04'), contribution(250_000, 'DEPOSIT', '2026-12-08')],
    ];
    const impacts = steps.map((contributions) => computeGoalsFundImpact([g], contributions, month, today));
    expect(impacts.map((i) => i.totalFundImpact)).toEqual([400_000, 400_000, 400_000]);
    expect(impacts.map((i) => i.reserveRemaining)).toEqual([400_000, 250_000, 0]);
    expect(impacts[2]).toMatchObject({ netContributionInMonth: 400_000, reservedGoalCount: 1 });
  });

  test('AC6: truyền totalFundImpact vào reservedAmount của computeDayLimit không trừ đúp', () => {
    const g = goal({ reserveMonthly: true, targetAmount: 1_200_000 });
    const allowanceOf = (contributions: GoalContribution[]) => {
      const { totalFundImpact } = computeGoalsFundImpact([g], contributions, month, today);
      return computeDayLimit({
        budget: 6_000_000,
        incomeThisMonth: 0,
        spentBeforeToday: 0,
        today,
        reservedAmount: totalFundImpact,
      });
    };
    const before = allowanceOf([]);
    const after = allowanceOf([contribution(150_000, 'DEPOSIT', '2026-12-04')]);
    expect(after).toEqual(before);
  });

  test('chỉ tính contributions chưa xoá mềm và đúng tháng; mục tiêu khác nhau tính riêng', () => {
    const a = goal({ id: 'a', reserveMonthly: true, targetAmount: 1_200_000 });
    const b = goal({ id: 'b', reserveMonthly: true, targetAmount: 600_000 });
    const contributions = [
      contribution(100_000, 'DEPOSIT', '2026-12-02', { goalId: 'a' }),
      contribution(999_000, 'DEPOSIT', '2026-12-02', { goalId: 'a', deletedAt: STAMP }),
      contribution(50_000, 'DEPOSIT', '2026-12-03', { goalId: 'b' }),
      contribution(700_000, 'DEPOSIT', '2026-11-30', { goalId: 'b' }),
    ];
    const impact = computeGoalsFundImpact([a, b], contributions, month, today);
    // a: cần 400.000, net 100.000 ⇒ 300.000. b: đầu tháng đã 700.000 > mục tiêu ⇒ cần 0 ⇒ 0.
    expect(impact.reserveRemaining).toBe(300_000);
    expect(impact.netContributionInMonth).toBe(150_000);
    expect(impact.totalFundImpact).toBe(450_000);
    expect(impact.reservedGoalCount).toBe(2);
  });

  test('hàm thuần: không đổi đầu vào', () => {
    const goals = [goal({ reserveMonthly: true })];
    const contributions = [contribution(100_000)];
    const snapshot = JSON.stringify({ goals, contributions });
    computeGoalsFundImpact(goals, contributions, month, today);
    expect(JSON.stringify({ goals, contributions })).toBe(snapshot);
  });
});
