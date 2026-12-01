import { computeLoggingStreak } from '@/logic/streak';

const today = '2026-11-20';

describe('computeLoggingStreak (US16, BR-125)', () => {
  test('S1: ghi liên tiếp 3 ngày tới hôm nay → current 3, best 3, loggedToday true', () => {
    expect(computeLoggingStreak(['2026-11-18', '2026-11-19', '2026-11-20'], today)).toStrictEqual({
      currentStreak: 3, bestStreak: 3, loggedToday: true,
    });
  });

  test('S2: hôm nay chưa ghi nhưng hôm qua có → giữ chuỗi, loggedToday false', () => {
    expect(computeLoggingStreak(['2026-11-18', '2026-11-19'], today)).toStrictEqual({
      currentStreak: 2, bestStreak: 2, loggedToday: false,
    });
  });

  test('S3: hôm nay và hôm qua đều chưa ghi → current 0, best giữ lịch sử', () => {
    expect(computeLoggingStreak(['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-18'], today)).toStrictEqual({
      currentStreak: 0, bestStreak: 3, loggedToday: false,
    });
  });

  test('S4: chuỗi hiện tại ngắn hơn chuỗi tốt nhất trong quá khứ', () => {
    expect(
      computeLoggingStreak(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-19', '2026-11-20'], today),
    ).toStrictEqual({ currentStreak: 2, bestStreak: 4, loggedToday: true });
  });

  test('ngày trùng lặp được khử trùng', () => {
    expect(computeLoggingStreak(['2026-11-20', '2026-11-20', '2026-11-19', '2026-11-19'], today)).toStrictEqual({
      currentStreak: 2, bestStreak: 2, loggedToday: true,
    });
  });

  test('ngày > today bị bỏ qua', () => {
    expect(computeLoggingStreak(['2026-11-19', '2026-11-21', '2026-11-22'], today)).toStrictEqual({
      currentStreak: 1, bestStreak: 1, loggedToday: false,
    });
  });

  test('mảng rỗng → 0, 0, false', () => {
    expect(computeLoggingStreak([], today)).toStrictEqual({ currentStreak: 0, bestStreak: 0, loggedToday: false });
  });

  test('chuỗi qua tháng', () => {
    expect(computeLoggingStreak(['2026-10-30', '2026-10-31', '2026-11-01'], '2026-11-01')).toStrictEqual({
      currentStreak: 3, bestStreak: 3, loggedToday: true,
    });
  });

  test('chuỗi qua năm và qua tháng 2 năm nhuận', () => {
    expect(computeLoggingStreak(['2026-12-31', '2027-01-01', '2027-01-02'], '2027-01-02')).toStrictEqual({
      currentStreak: 3, bestStreak: 3, loggedToday: true,
    });
    expect(computeLoggingStreak(['2028-02-28', '2028-02-29', '2028-03-01'], '2028-03-01')).toStrictEqual({
      currentStreak: 3, bestStreak: 3, loggedToday: true,
    });
  });

  test('đầu vào không sắp xếp vẫn tính đúng và không bị thay đổi', () => {
    const input = Object.freeze(['2026-11-20', '2026-11-18', '2026-11-19']);
    expect(computeLoggingStreak(input, today)).toStrictEqual({ currentStreak: 3, bestStreak: 3, loggedToday: true });
  });
});
