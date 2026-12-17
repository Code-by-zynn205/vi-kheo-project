import {
  BACKUP_REMINDER_INTERVAL_DAYS,
  BACKUP_REMINDER_MIN_NEW_TX,
  BACKUP_REMINDER_SNOOZE_DAYS,
  HIDDEN_BACKUP_REMINDER,
  daysBetween,
  evaluateBackupReminder,
  formatBackupReminderSubtitle,
  nextBackupSnoozeDate,
} from '@/logic/backupReminder';

describe('backupReminder (US27)', () => {
  test('hằng số cấu hình đúng chuẩn PRD', () => {
    expect(BACKUP_REMINDER_INTERVAL_DAYS).toBe(7);
    expect(BACKUP_REMINDER_MIN_NEW_TX).toBe(20);
    expect(BACKUP_REMINDER_SNOOZE_DAYS).toBe(7);
    expect(HIDDEN_BACKUP_REMINDER).toEqual({
      visible: false,
      reason: null,
      hasBackedUp: false,
      daysSinceBackup: 0,
      newTransactionsSinceBackup: 0,
    });
  });

  test('daysBetween & nextBackupSnoozeDate xử lý qua biên tháng/năm và đồng hồ lùi', () => {
    expect(daysBetween('2026-11-28', '2026-12-05')).toBe(7);
    expect(daysBetween('2026-12-28', '2027-01-04')).toBe(7);
    expect(daysBetween('2026-12-10', '2026-12-05')).toBe(-5);
    expect(nextBackupSnoozeDate('2026-12-10')).toBe('2026-12-17');
    expect(nextBackupSnoozeDate('2026-12-28')).toBe('2027-01-04');
  });

  test('BR1 (AC5): 0 giao dịch hoạt động -> luôn ẩn dù đã dùng 30 ngày', () => {
    expect(
      evaluateBackupReminder({
        today: '2026-12-30',
        firstOpenDate: '2026-12-01',
        lastBackupDate: null,
        newTransactionsSinceBackup: 0,
        totalActiveTransactions: 0,
        snoozedUntil: null,
      }),
    ).toEqual(HIDDEN_BACKUP_REMINDER);
  });

  test('BR2: chưa sao lưu, mới dùng 6 ngày và có 5 giao dịch -> ẩn', () => {
    expect(
      evaluateBackupReminder({
        today: '2026-12-07',
        firstOpenDate: '2026-12-01',
        lastBackupDate: null,
        newTransactionsSinceBackup: 5,
        totalActiveTransactions: 5,
        snoozedUntil: null,
      }),
    ).toEqual({
      visible: false,
      reason: null,
      hasBackedUp: false,
      daysSinceBackup: 6,
      newTransactionsSinceBackup: 5,
    });
  });

  test('BR3 (AC6): chưa từng sao lưu JSON, qua >= 7 ngày và có >= 1 giao dịch -> hiện TIME_ELAPSED', () => {
    const state = evaluateBackupReminder({
      today: '2026-12-08',
      firstOpenDate: '2026-12-01',
      lastBackupDate: null,
      newTransactionsSinceBackup: 1,
      totalActiveTransactions: 1,
      snoozedUntil: null,
    });
    expect(state).toEqual({
      visible: true,
      reason: 'TIME_ELAPSED',
      hasBackedUp: false,
      daysSinceBackup: 7,
      newTransactionsSinceBackup: 1,
    });
    expect(formatBackupReminderSubtitle(state)).toBe('Bạn chưa từng sao lưu dữ liệu trên máy này.');
  });

  test('BR4: đã sao lưu JSON 7 ngày trước nhưng có 0 giao dịch mới -> ẩn', () => {
    expect(
      evaluateBackupReminder({
        today: '2026-12-08',
        firstOpenDate: '2026-11-01',
        lastBackupDate: '2026-12-01',
        newTransactionsSinceBackup: 0,
        totalActiveTransactions: 15,
        snoozedUntil: null,
      }),
    ).toEqual({
      visible: false,
      reason: null,
      hasBackedUp: true,
      daysSinceBackup: 7,
      newTransactionsSinceBackup: 0,
    });
  });

  test('đã từng sao lưu JSON, qua >= 7 ngày và có >= 1 giao dịch mới -> hiện TIME_ELAPSED với số ngày', () => {
    const state = evaluateBackupReminder({
      today: '2026-12-10',
      firstOpenDate: '2026-11-01',
      lastBackupDate: '2026-12-01',
      newTransactionsSinceBackup: 3,
      totalActiveTransactions: 18,
      snoozedUntil: null,
    });
    expect(state).toEqual({
      visible: true,
      reason: 'TIME_ELAPSED',
      hasBackedUp: true,
      daysSinceBackup: 9,
      newTransactionsSinceBackup: 3,
    });
    expect(formatBackupReminderSubtitle(state)).toBe('Đã 9 ngày kể từ lần sao lưu gần nhất.');
  });

  test('BR5 (AC6): có >= 20 giao dịch mới chưa sao lưu ngay trong ngày đầu -> hiện TX_THRESHOLD', () => {
    const state = evaluateBackupReminder({
      today: '2026-12-01',
      firstOpenDate: '2026-12-01',
      lastBackupDate: '2026-12-01',
      newTransactionsSinceBackup: 20,
      totalActiveTransactions: 25,
      snoozedUntil: null,
    });
    expect(state).toEqual({
      visible: true,
      reason: 'TX_THRESHOLD',
      hasBackedUp: true,
      daysSinceBackup: 0,
      newTransactionsSinceBackup: 20,
    });
    expect(formatBackupReminderSubtitle(state)).toBe('Bạn có 20 giao dịch mới chưa sao lưu.');
  });

  test('BR7 (AC7): đang trong thời gian hoãn (today < snoozedUntil) -> ẩn; đúng ngày snoozedUntil -> hiện lại', () => {
    const base = {
      firstOpenDate: '2026-12-01',
      lastBackupDate: null,
      newTransactionsSinceBackup: 25,
      totalActiveTransactions: 25,
      snoozedUntil: '2026-12-17',
    };
    expect(evaluateBackupReminder({ ...base, today: '2026-12-16' }).visible).toBe(false);
    expect(evaluateBackupReminder({ ...base, today: '2026-12-17' })).toMatchObject({
      visible: true,
      reason: 'TX_THRESHOLD',
    });
  });

  test('BR8: đồng hồ máy lùi (today < referenceDate) -> daysSinceBackup = 0, không lỗi', () => {
    expect(
      evaluateBackupReminder({
        today: '2026-11-29',
        firstOpenDate: '2026-12-01',
        lastBackupDate: '2026-12-05',
        newTransactionsSinceBackup: 2,
        totalActiveTransactions: 2,
        snoozedUntil: null,
      }),
    ).toEqual({
      visible: false,
      reason: null,
      hasBackedUp: true,
      daysSinceBackup: 0,
      newTransactionsSinceBackup: 2,
    });
  });
});
