import * as Notifications from 'expo-notifications';
import {
  DEBT_REMINDER_CHANNEL_ID,
  RECURRING_REMINDER_CHANNEL_ID,
  REMINDER_BODY,
  REMINDER_CHANNEL_ID,
  REMINDER_TITLE,
  ensureReminderPermission,
  getReminderPermissionStatus,
  subscribeReminderTap,
  syncReminders,
} from '@/reminder/scheduler';
import { initStorage } from '@/storage/db';
import { addDebtPayment, createDebt, deleteDebt, deleteDebtPayment, forgiveDebt } from '@/storage/debts';
import { getSettings, updateSettings } from '@/storage/settings';
import { createRecurringRule, setRecurringRuleStatus, type RecurringRuleInput } from '@/storage/recurring';
import { countAllTransactions, saveTransaction } from '@/storage/transactions';
import type { Transaction } from '@/types';
import { makeTestDb } from './helpers/sqljsDb';

// Thông báo lên lịch giả lập có trạng thái để kiểm "không nhân đôi" (Review Focus 4).
const mockScheduled: Array<{ content: unknown; trigger: { type: string; date: Date; channelId: string } }> = [];
const mockCalls: string[] = [];

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationChannelAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  cancelAllScheduledNotificationsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(),
  getLastNotificationResponseAsync: jest.fn(),
}));

const notifications = jest.mocked(Notifications);

let db: Awaited<ReturnType<typeof makeTestDb>>;

const local = (month: number, day: number, hour = 21, minute = 0) => new Date(2026, month - 1, day, hour, minute);

function entry(id: string, date: string, deletedAt: string | null = null): Transaction {
  return {
    id, type: 'EXPENSE', amount: 35000, categoryId: 'an_uong', date,
    createdAt: `${date}T01:00:00.000Z`, updatedAt: `${date}T01:00:00.000Z`, deletedAt,
  };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

function deferred() {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const scheduledDates = () => mockScheduled.map((item) => item.trigger.date);

beforeEach(async () => {
  jest.resetAllMocks();
  mockScheduled.length = 0;
  mockCalls.length = 0;
  notifications.setNotificationChannelAsync.mockImplementation(async () => {
    mockCalls.push('channel');
    return null;
  });
  notifications.requestPermissionsAsync.mockImplementation(async () => {
    mockCalls.push('request');
    return { status: 'granted' } as Notifications.NotificationPermissionsStatus;
  });
  notifications.getPermissionsAsync.mockResolvedValue({ status: 'granted' } as Notifications.NotificationPermissionsStatus);
  notifications.cancelAllScheduledNotificationsAsync.mockImplementation(async () => {
    mockCalls.push('cancelAll');
    mockScheduled.length = 0;
  });
  notifications.scheduleNotificationAsync.mockImplementation(async (request) => {
    mockCalls.push('schedule');
    mockScheduled.push(request as (typeof mockScheduled)[number]);
    return `id-${mockScheduled.length}`;
  });
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(() => db.close());

describe('syncReminders (US05, ADR-04)', () => {
  test('R1: bật nhắc, hôm nay chưa ghi, 20:00 → huỷ hết 1 lần rồi hẹn 7 lần, mốc đầu 26/11 21:00', async () => {
    await updateSettings({ reminderEnabled: true });

    await syncReminders(local(11, 26, 20));

    expect(notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(7);
    expect(mockCalls[0]).toBe('cancelAll');
    expect(mockScheduled[0]).toEqual({
      content: { title: 'Ví Khéo', body: 'Hôm nay bạn có khoản chi nào chưa ghi không?', data: { target: '/add' } },
      trigger: { type: 'date', date: local(11, 26), channelId: 'daily-reminder' },
    });
    expect(scheduledDates()).toEqual([26, 27, 28, 29, 30].map((d) => local(11, d)).concat(local(12, 1), local(12, 2)));
  });

  test('hằng số nội dung và kênh đúng ADR-04', () => {
    expect(REMINDER_CHANNEL_ID).toBe('daily-reminder');
    expect(REMINDER_TITLE).toBe('Ví Khéo');
    expect(REMINDER_BODY).toBe('Hôm nay bạn có khoản chi nào chưa ghi không?');
  });

  test('R2 / Review Focus 1: hôm nay đã ghi → mốc đầu là ngày mai 27/11', async () => {
    await updateSettings({ reminderEnabled: true });
    await saveTransaction(entry('t1', '2026-11-26'));

    await syncReminders(local(11, 26, 20, 59));

    expect(scheduledDates()).toHaveLength(7);
    expect(scheduledDates()[0]).toEqual(local(11, 27));
    expect(scheduledDates()[6]).toEqual(local(12, 3));
  });

  test('khoản hôm nay đã xoá mềm không tính là đã ghi → vẫn hẹn hôm nay', async () => {
    await updateSettings({ reminderEnabled: true });
    await saveTransaction(entry('t1', '2026-11-26', '2026-11-26T02:00:00.000Z'));

    await syncReminders(local(11, 26, 20));

    expect(scheduledDates()[0]).toEqual(local(11, 26));
  });

  test('R3 / Review Focus 3: mở app 21:30 chưa ghi → không hẹn 21:00 đã qua', async () => {
    await updateSettings({ reminderEnabled: true });

    await syncReminders(local(11, 26, 21, 30));

    expect(scheduledDates()).toHaveLength(7);
    expect(scheduledDates()[0]).toEqual(local(11, 27));
    expect(scheduledDates().every((date) => date.getTime() > local(11, 26, 21, 30).getTime())).toBe(true);
  });

  test('R4: tắt nhắc → chỉ huỷ hết, không hẹn, không hỏi quyền', async () => {
    await syncReminders(local(11, 26, 20));

    expect(notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(notifications.getPermissionsAsync).not.toHaveBeenCalled();
  });

  test('AC9: lịch đã hẹn rồi tắt nhắc → huỷ sạch', async () => {
    await updateSettings({ reminderEnabled: true });
    await syncReminders(local(11, 26, 20));
    expect(mockScheduled).toHaveLength(7);

    await updateSettings({ reminderEnabled: false });
    await syncReminders(local(11, 26, 20, 5));

    expect(mockScheduled).toHaveLength(0);
  });

  test('R5: 30/11 20:00 → 30/11 rồi 01/12 … 06/12', async () => {
    await updateSettings({ reminderEnabled: true });

    await syncReminders(local(11, 30, 20));

    expect(scheduledDates()).toEqual([local(11, 30), ...[1, 2, 3, 4, 5, 6].map((d) => local(12, d))]);
  });

  test('Review Focus 4: gọi hai lần liên tiếp → mỗi lần huỷ trước, còn đúng 7 thông báo', async () => {
    await updateSettings({ reminderEnabled: true });

    await syncReminders(local(11, 26, 20));
    await syncReminders(local(11, 26, 20, 1));

    expect(notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(2);
    expect(mockCalls.slice(0, 1)).toEqual(['cancelAll']);
    expect(mockCalls[8]).toBe('cancelAll');
    expect(mockScheduled).toHaveLength(7);
  });

  test('hàng đợi: hai syncReminders song song khi đang bật nhắc → đúng 7 thông báo, không nhân đôi thành 14', async () => {
    await updateSettings({ reminderEnabled: true });
    const gate = deferred();
    notifications.cancelAllScheduledNotificationsAsync.mockImplementationOnce(async () => {
      mockCalls.push('cancelAll');
      mockScheduled.length = 0;
      await gate.promise;
    });

    const first = syncReminders(local(11, 26, 20));
    const second = syncReminders(local(11, 26, 20, 1));
    await flush();
    expect(notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
    gate.resolve();
    await Promise.all([first, second]);

    expect(notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(2);
    expect(mockScheduled).toHaveLength(7);
    expect(mockCalls.indexOf('cancelAll', 1)).toBe(8);
  });

  test('hàng đợi / AC9: tắt nhắc xen giữa lần sync đang dở → SQLite false và còn 0 thông báo', async () => {
    await updateSettings({ reminderEnabled: true });
    const gate = deferred();
    let scheduleCalls = 0;
    notifications.scheduleNotificationAsync.mockImplementation(async (request) => {
      mockCalls.push('schedule');
      scheduleCalls += 1;
      if (scheduleCalls === 1) await gate.promise;
      mockScheduled.push(request as (typeof mockScheduled)[number]);
      return `id-${mockScheduled.length}`;
    });

    const first = syncReminders(local(11, 26, 20));
    await flush();
    expect(scheduleCalls).toBe(1);
    await updateSettings({ reminderEnabled: false });
    const second = syncReminders(local(11, 26, 20, 5));
    await flush();
    gate.resolve();
    await Promise.all([first, second]);

    expect((await getSettings()).reminderEnabled).toBe(false);
    expect(mockScheduled).toHaveLength(0);
  });

  test('hàng đợi tự phục hồi: lần 1 lỗi thì reject, lần 2 vẫn chạy và hẹn đủ 7', async () => {
    await updateSettings({ reminderEnabled: true });
    notifications.cancelAllScheduledNotificationsAsync.mockRejectedValueOnce(new Error('cancel failed'));

    const first = syncReminders(local(11, 26, 20));
    const second = syncReminders(local(11, 26, 20, 1));

    await expect(first).rejects.toThrow('cancel failed');
    await expect(second).resolves.toBeUndefined();
    expect(mockScheduled).toHaveLength(7);
  });

  test('chưa được cấp quyền → huỷ hết nhưng không hẹn', async () => {
    await updateSettings({ reminderEnabled: true });
    notifications.getPermissionsAsync.mockResolvedValue({ status: 'denied' } as Notifications.NotificationPermissionsStatus);

    await syncReminders(local(11, 26, 20));

    expect(notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  test('Review Focus 2: người dùng cấp quyền lại trong cài đặt máy → sync kế tiếp hẹn đủ 7', async () => {
    await updateSettings({ reminderEnabled: true });
    notifications.getPermissionsAsync.mockResolvedValueOnce({ status: 'denied' } as Notifications.NotificationPermissionsStatus);
    await syncReminders(local(11, 26, 20));
    expect(mockScheduled).toHaveLength(0);

    await syncReminders(local(11, 26, 20, 2));

    expect(mockScheduled).toHaveLength(7);
  });

  test('mốc 21:00 theo giờ địa phương, kèm ngày/tháng đúng qua tháng', async () => {
    await updateSettings({ reminderEnabled: true });

    await syncReminders(local(11, 30, 8));

    for (const date of scheduledDates()) {
      expect([date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds()]).toEqual([21, 0, 0, 0]);
    }
    expect(scheduledDates()[1].getMonth()).toBe(11);
    expect(scheduledDates()[1].getDate()).toBe(1);
  });
});

describe('syncReminders — giờ nhắc tuỳ chọn (US26)', () => {
  test('reminderTime 22:15 → 7 thông báo lúc 22:15 giờ địa phương, bắt đầu hôm nay', async () => {
    await updateSettings({ reminderEnabled: true, reminderTime: '22:15' });

    await syncReminders(local(11, 26, 21, 30));

    expect(scheduledDates()).toEqual(
      [26, 27, 28, 29, 30].map((d) => local(11, d, 22, 15)).concat(local(12, 1, 22, 15), local(12, 2, 22, 15)),
    );
  });

  test('Review Focus #1: đổi 21:00 → 20:30 lúc 20:45 → không hẹn hôm nay, mốc đầu ngày mai 20:30', async () => {
    await updateSettings({ reminderEnabled: true });
    await syncReminders(local(12, 5, 20, 45));
    expect(scheduledDates()[0]).toEqual(local(12, 5, 21, 0));

    await updateSettings({ reminderTime: '20:30' });
    await syncReminders(local(12, 5, 20, 45));

    expect(mockScheduled).toHaveLength(7);
    expect(scheduledDates()[0]).toEqual(local(12, 6, 20, 30));
    for (const date of scheduledDates()) {
      expect([date.getHours(), date.getMinutes()]).toEqual([20, 30]);
    }
  });
});

describe('ensureReminderPermission / getReminderPermissionStatus', () => {
  test('tạo kênh Android TRƯỚC khi xin quyền (ADR-04 §6.1)', async () => {
    expect(await ensureReminderPermission()).toBe('granted');

    expect(mockCalls).toEqual(['channel', 'channel', 'channel', 'request']);
    expect(notifications.setNotificationChannelAsync).toHaveBeenCalledWith('daily-reminder', {
      name: 'Nhắc ghi chép',
      importance: 3,
    });
  });

  test('US09a: tạo thêm kênh "Nhắc khoản định kỳ" (recurring-reminders) trước khi xin quyền', async () => {
    await ensureReminderPermission();

    expect(RECURRING_REMINDER_CHANNEL_ID).toBe('recurring-reminders');
    expect(notifications.setNotificationChannelAsync).toHaveBeenCalledWith('recurring-reminders', {
      name: 'Nhắc khoản định kỳ',
      importance: 3,
    });
    expect(mockCalls.indexOf('request')).toBeGreaterThan(mockCalls.lastIndexOf('channel'));
  });

  test('bị từ chối hoặc chưa quyết định → denied', async () => {
    notifications.requestPermissionsAsync.mockResolvedValueOnce({ status: 'denied' } as Notifications.NotificationPermissionsStatus);
    expect(await ensureReminderPermission()).toBe('denied');
    notifications.requestPermissionsAsync.mockResolvedValueOnce({ status: 'undetermined' } as Notifications.NotificationPermissionsStatus);
    expect(await ensureReminderPermission()).toBe('denied');
  });

  test('getReminderPermissionStatus ánh xạ granted / denied / undetermined', async () => {
    for (const status of ['granted', 'denied', 'undetermined'] as const) {
      notifications.getPermissionsAsync.mockResolvedValueOnce({ status } as Notifications.NotificationPermissionsStatus);
      expect(await getReminderPermissionStatus()).toBe(status);
    }
  });
});

describe('subscribeReminderTap', () => {
  const response = (identifier: string) =>
    ({ notification: { request: { identifier } } }) as Notifications.NotificationResponse;
  function setup(last: Notifications.NotificationResponse | null) {
    let listener: (value: Notifications.NotificationResponse) => void = () => undefined;
    const remove = jest.fn();
    notifications.addNotificationResponseReceivedListener.mockImplementation((fn) => {
      listener = fn;
      return { remove };
    });
    notifications.getLastNotificationResponseAsync.mockResolvedValue(last);
    return { emit: (value: Notifications.NotificationResponse) => listener(value), remove };
  }

  test('cold start: thông báo cuối cùng mở màn nhập một lần', async () => {
    setup(response('n1'));
    const onTap = jest.fn();

    subscribeReminderTap(onTap);
    await flush();

    expect(onTap).toHaveBeenCalledTimes(1);
  });

  test('warm / đang mở app (Review Focus 5): listener gọi onTap', async () => {
    const { emit } = setup(null);
    const onTap = jest.fn();

    subscribeReminderTap(onTap);
    await flush();
    emit(response('n2'));

    expect(onTap).toHaveBeenCalledTimes(1);
  });

  test('cùng một thông báo (cold start rồi listener) không mở màn nhập hai lần; thông báo khác thì mở', async () => {
    const { emit } = setup(response('n1'));
    const onTap = jest.fn();

    subscribeReminderTap(onTap);
    await flush();
    emit(response('n1'));
    expect(onTap).toHaveBeenCalledTimes(1);

    emit(response('n3'));
    expect(onTap).toHaveBeenCalledTimes(2);
  });

  test('cleanup gỡ listener và chặn gọi onTap muộn', async () => {
    const { emit, remove } = setup(null);
    const onTap = jest.fn();

    const cleanup = subscribeReminderTap(onTap);
    cleanup();
    emit(response('n4'));
    await flush();

    expect(remove).toHaveBeenCalledTimes(1);
    expect(onTap).not.toHaveBeenCalled();
  });

  test('US12: onTap nhận data.target của thông báo (vd. /debts); thiếu hoặc sai kiểu → undefined', async () => {
    const withData = (identifier: string, data: unknown) =>
      ({ notification: { request: { identifier, content: { data } } } }) as unknown as Notifications.NotificationResponse;
    const { emit } = setup(null);
    const onTap = jest.fn();

    subscribeReminderTap(onTap);
    await flush();
    emit(withData('d1', { target: '/debts' }));
    emit(withData('d2', {}));
    emit(withData('d3', { target: 42 }));
    emit(response('d4'));

    expect(onTap.mock.calls).toEqual([['/debts'], [undefined], [undefined], [undefined]]);
  });

  test('đọc thông báo cuối lỗi → không ném, listener vẫn dùng được', async () => {
    const { emit } = setup(null);
    notifications.getLastNotificationResponseAsync.mockRejectedValue(new Error('boom'));
    const onTap = jest.fn();

    subscribeReminderTap(onTap);
    await flush();
    emit(response('n5'));

    expect(onTap).toHaveBeenCalledTimes(1);
  });
});

describe('countAllTransactions (US05, AC6)', () => {
  test('đếm cả khoản đã xoá mềm', async () => {
    expect(await countAllTransactions()).toBe(0);
    await saveTransaction(entry('a', '2026-11-26'));
    await saveTransaction(entry('b', '2026-11-26', '2026-11-26T03:00:00.000Z'));
    await saveTransaction(entry('c', '2026-11-25'));

    expect(await countAllTransactions()).toBe(3);
  });
});

describe('syncReminders — nhắc khoản định kỳ 20:00 (US09a AC9, BR-122, BR-127)', () => {
  let seq = 0;
  const rent = (patch: Partial<RecurringRuleInput> = {}): RecurringRuleInput => ({
    type: 'EXPENSE', amount: 1_200_000, categoryId: 'nha_tro', note: 'Tiền trọ', frequency: 'MONTHLY',
    startDate: '2026-11-05', dayOfMonth: 5, remindDaysBefore: 2, isFixedCost: true, ...patch,
  });
  const addRule = (patch: Partial<RecurringRuleInput> = {}) => {
    seq += 1;
    return createRecurringRule(rent(patch), new Date(2026, 10, 1), () => `rule-${seq}`);
  };
  const recurringOnly = () =>
    mockScheduled.filter((item) => item.trigger.channelId === RECURRING_REMINDER_CHANNEL_ID);

  beforeEach(() => {
    seq = 0;
  });

  test('AC9: remindDaysBefore = 2, hạn 05/11 → hẹn 03/11 lúc 20:00 trên kênh recurring-reminders, mở /recurring', async () => {
    await addRule();

    await syncReminders(local(11, 2, 19));

    expect(recurringOnly()).toHaveLength(1);
    expect(mockScheduled).toHaveLength(1); // nhắc ghi chép đang tắt
    expect(mockScheduled[0]).toEqual({
      content: {
        title: 'Khoản định kỳ sắp tới hạn',
        body: 'Tiền trọ 1.200.000đ tới hạn ngày 05/11.',
        data: { target: '/recurring' },
      },
      trigger: { type: 'date', date: local(11, 3, 20, 0), channelId: 'recurring-reminders' },
    });
    expect(notifications.getPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  test('bật nhắc ghi chép 21:00: vẫn đúng 7 thông báo US05 như cũ + 1 thông báo định kỳ lúc 20:00', async () => {
    await updateSettings({ reminderEnabled: true });
    await addRule();

    await syncReminders(local(11, 2, 19));

    expect(mockScheduled).toHaveLength(8);
    expect(mockScheduled.filter((item) => item.trigger.channelId === REMINDER_CHANNEL_ID)).toHaveLength(7);
    expect(recurringOnly().map((item) => item.trigger.date)).toEqual([local(11, 3, 20, 0)]);
    expect(mockScheduled[0].content).toEqual({
      title: 'Ví Khéo', body: 'Hôm nay bạn có khoản chi nào chưa ghi không?', data: { target: '/add' },
    });
  });

  test('không có quy tắc bật nhắc (remindDaysBefore = 0) → hành vi US05 giữ nguyên 100%', async () => {
    await updateSettings({ reminderEnabled: true });
    await addRule({ remindDaysBefore: 0 });

    await syncReminders(local(11, 26, 20));

    expect(mockScheduled).toHaveLength(7);
    expect(recurringOnly()).toHaveLength(0);
    expect(notifications.getPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  test('chỉ có quy tắc tắt nhắc và nhắc ghi chép tắt → không hỏi quyền, không hẹn', async () => {
    await addRule({ remindDaysBefore: 0 });

    await syncReminders(local(11, 2, 19));

    expect(notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(notifications.getPermissionsAsync).not.toHaveBeenCalled();
    expect(mockScheduled).toHaveLength(0);
  });

  test('chưa được cấp quyền → không hẹn nhắc định kỳ', async () => {
    await addRule();
    notifications.getPermissionsAsync.mockResolvedValue({ status: 'denied' } as Notifications.NotificationPermissionsStatus);

    await syncReminders(local(11, 2, 19));

    expect(mockScheduled).toHaveLength(0);
  });

  test('ngày nhắc là hôm nay nhưng đã qua 20:00 → bỏ; trước 20:00 → hẹn hôm nay', async () => {
    await addRule();

    await syncReminders(local(11, 3, 20, 30));
    expect(mockScheduled).toHaveLength(0);

    await syncReminders(local(11, 3, 19, 59));
    expect(mockScheduled.map((item) => item.trigger.date)).toEqual([local(11, 3, 20, 0)]);
  });

  test('hạn quá xa ngoài cửa sổ 7 ngày → chưa hẹn', async () => {
    await addRule({ startDate: '2026-11-20', dayOfMonth: 20 });

    await syncReminders(local(11, 2, 19));

    expect(mockScheduled).toHaveLength(0);
  });

  test('BR-127: hai khoản cùng ngày nhắc → gộp thành 1 thông báo định kỳ (kỳ gần nhất, nêu số khoản còn lại)', async () => {
    await updateSettings({ reminderEnabled: true });
    await addRule();
    await addRule({ note: 'Tiền điện', amount: 250_000, startDate: '2026-11-06', dayOfMonth: 6, remindDaysBefore: 3 });

    await syncReminders(local(11, 2, 19));

    const recurring = recurringOnly();
    expect(recurring).toHaveLength(1);
    expect(recurring[0].trigger.date).toEqual(local(11, 3, 20, 0));
    expect(recurring[0].content).toMatchObject({ body: expect.stringContaining('Tiền trọ 1.200.000đ tới hạn ngày 05/11') });
    expect(recurring[0].content).toMatchObject({ body: expect.stringContaining('Còn 1 khoản khác') });
    // Tổng thông báo trong ngày 03/11: 1 nhắc ghi chép 21:00 + 1 nhắc định kỳ 20:00 ≤ 3.
    const on3rd = mockScheduled.filter((item) => item.trigger.date.getDate() === 3 && item.trigger.date.getMonth() === 10);
    expect(on3rd).toHaveLength(2);
  });

  test('quy tắc tạm dừng không được nhắc; tiếp tục lại thì nhắc', async () => {
    const rule = await addRule();
    await setRecurringRuleStatus(rule.id, 'PAUSED', new Date(2026, 10, 1));

    await syncReminders(local(11, 2, 19));
    expect(mockScheduled).toHaveLength(0);

    await setRecurringRuleStatus(rule.id, 'ACTIVE', new Date(2026, 10, 2));
    await syncReminders(local(11, 2, 19));
    expect(recurringOnly()).toHaveLength(1);
  });

  test('gọi liên tiếp không nhân đôi thông báo định kỳ', async () => {
    await addRule();

    await syncReminders(local(11, 2, 19));
    await syncReminders(local(11, 2, 19, 1));

    expect(mockScheduled).toHaveLength(1);
  });

  test('đọc quy tắc lỗi → nhắc ghi chép US05 vẫn chạy', async () => {
    await updateSettings({ reminderEnabled: true });
    await db.execAsync('DROP TABLE recurring_rules');

    await syncReminders(local(11, 26, 20));

    expect(mockScheduled).toHaveLength(7);
  });
});

describe('syncReminders — nhắc vay mượn 09:00 (US12 AC5, BR-123, BR-127)', () => {
  let seq = 0;
  const lend = (patch: Partial<Parameters<typeof createDebt>[0]> = {}) => {
    seq += 1;
    return createDebt(
      { direction: 'I_OWE', counterpartyName: 'Nam', principal: 500_000, startDate: '2026-11-01', dueDate: '2026-11-18', ...patch },
      at(1),
    );
  };
  const at = (day: number) => ({ now: new Date(2026, 10, day), newId: () => `debt-${++seq}` });
  const debtsOnly = () => mockScheduled.filter((item) => item.trigger.channelId === DEBT_REMINDER_CHANNEL_ID);

  beforeEach(() => {
    seq = 0;
  });

  test('máy nâng cấp: syncReminders tạo lại kênh debt-reminders (1 lần) trước khi hẹn nhắc vay mượn', async () => {
    await lend();

    await syncReminders(local(11, 16, 8));

    const debtChannelCalls = notifications.setNotificationChannelAsync.mock.calls.filter(
      ([id]) => id === DEBT_REMINDER_CHANNEL_ID,
    );
    expect(debtChannelCalls).toEqual([['debt-reminders', { name: 'Nhắc vay mượn', importance: 3 }]]);
    expect(notifications.setNotificationChannelAsync).toHaveBeenCalledTimes(1);
    expect(mockCalls.indexOf('channel')).toBeLessThan(mockCalls.indexOf('schedule'));
  });

  test('không có nhắc vay mượn nào cần hẹn → không tạo kênh', async () => {
    await syncReminders(local(11, 16, 8));

    expect(notifications.setNotificationChannelAsync).not.toHaveBeenCalled();
  });

  test('hằng số kênh và tạo kênh "Nhắc vay mượn" trước khi xin quyền', async () => {
    await ensureReminderPermission();

    expect(DEBT_REMINDER_CHANNEL_ID).toBe('debt-reminders');
    expect(notifications.setNotificationChannelAsync).toHaveBeenCalledWith('debt-reminders', {
      name: 'Nhắc vay mượn',
      importance: 3,
    });
    expect(mockCalls.indexOf('request')).toBeGreaterThan(mockCalls.lastIndexOf('channel'));
  });

  test('trước hạn 1 ngày: hẹn 17/11 09:00 trên kênh debt-reminders, mở /debts (kể cả khi nhắc ghi chép tắt)', async () => {
    await lend();

    await syncReminders(local(11, 16, 8));

    const first = debtsOnly()[0];
    expect(first).toEqual({
      content: {
        title: 'Khoản vay sắp đến hạn',
        body: 'Mình nợ Nam 500.000đ, hạn trả ngày 18/11.',
        data: { target: '/debts' },
      },
      trigger: { type: 'date', date: local(11, 17, 9, 0), channelId: 'debt-reminders' },
    });
    expect(notifications.getPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  test('AC5: quá hạn → nhắc ở ngày quá hạn +1, +4 (tối đa 1 lần / 3 ngày)', async () => {
    await lend({ dueDate: '2026-11-15' });

    await syncReminders(local(11, 16, 8));

    expect(debtsOnly().map((item) => item.trigger.date)).toEqual([
      local(11, 16, 9, 0), local(11, 19, 9, 0), local(11, 22, 9, 0),
    ]);
    expect(debtsOnly()[0].content).toMatchObject({ title: 'Khoản vay đã quá hạn' });
  });

  test('đã qua 09:00 thì bỏ nhắc hôm nay', async () => {
    await lend({ dueDate: '2026-11-17' });

    await syncReminders(local(11, 16, 9, 30));

    expect(debtsOnly().map((item) => item.trigger.date)).toEqual([local(11, 18, 9, 0), local(11, 21, 9, 0)]);
  });

  test('khoản đã trả hết / FORGIVEN / đã xoá / không hạn → không hẹn và không hỏi quyền', async () => {
    const settled = await lend();
    await addDebtPayment({ debtId: settled.id, amount: 500_000, date: '2026-11-10' }, at(10));
    const forgiven = await lend({ direction: 'OWED_TO_ME' });
    await forgiveDebt(forgiven.id, { date: '2026-11-10' }, at(10));
    const deleted = await lend();
    await deleteDebt(deleted.id, at(10));
    await lend({ dueDate: null });

    await syncReminders(local(11, 16, 8));

    expect(mockScheduled).toHaveLength(0);
    expect(notifications.getPermissionsAsync).not.toHaveBeenCalled();
  });

  test('trả hết rồi xoá lần trả → khoản mở lại và được nhắc; trả hết thì hết nhắc', async () => {
    const debt = await lend();
    const paid = await addDebtPayment({ debtId: debt.id, amount: 500_000, date: '2026-11-10' }, at(10));

    await syncReminders(local(11, 16, 8));
    expect(debtsOnly()).toHaveLength(0);

    await deleteDebtPayment(paid.payment.id, at(11));
    await syncReminders(local(11, 16, 8));
    expect(debtsOnly()).toHaveLength(3); // 17/11 (trước hạn), 19/11 và 22/11 (quá hạn +1, +4)
  });

  test('chưa được cấp quyền → không hẹn nhắc vay mượn', async () => {
    await lend();
    notifications.getPermissionsAsync.mockResolvedValue({ status: 'denied' } as Notifications.NotificationPermissionsStatus);

    await syncReminders(local(11, 16, 8));

    expect(mockScheduled).toHaveLength(0);
  });

  test('bật nhắc ghi chép 21:00: vẫn 7 thông báo US05 + 1 thông báo vay mượn lúc 09:00', async () => {
    await updateSettings({ reminderEnabled: true });
    await lend();

    await syncReminders(local(11, 16, 8));

    expect(mockScheduled.filter((item) => item.trigger.channelId === REMINDER_CHANNEL_ID)).toHaveLength(7);
    expect(debtsOnly().map((item) => item.trigger.date)).toEqual([
      local(11, 17, 9, 0), local(11, 19, 9, 0), local(11, 22, 9, 0),
    ]);
  });

  test('BR-127: ngày đã có US05 + định kỳ + vay mượn → đúng 3 thông báo, không hơn', async () => {
    await updateSettings({ reminderEnabled: true });
    // Nhắc định kỳ 17/11 20:00: hạn 19/11, nhắc trước 2 ngày.
    await createRecurringRule(
      {
        type: 'EXPENSE', amount: 1_200_000, categoryId: 'nha_tro', note: 'Tiền trọ', frequency: 'MONTHLY',
        startDate: '2026-11-19', dayOfMonth: 19, remindDaysBefore: 2, isFixedCost: true,
      },
      new Date(2026, 10, 1),
      () => 'rule-1',
    );
    await lend();

    await syncReminders(local(11, 16, 8));

    const on17 = mockScheduled.filter((item) => item.trigger.date.getDate() === 17 && item.trigger.date.getMonth() === 10);
    expect(on17.map((item) => item.trigger.channelId).sort()).toEqual([
      'daily-reminder', 'debt-reminders', 'recurring-reminders',
    ]);
    const perDay = new Map<string, number>();
    for (const item of mockScheduled) {
      const key = item.trigger.date.toDateString();
      perDay.set(key, (perDay.get(key) ?? 0) + 1);
    }
    expect(Math.max(...perDay.values())).toBeLessThanOrEqual(3);
  });

  test('BR-127: nhiều khoản cùng ngày gộp thành 1 thông báo vay mượn', async () => {
    await lend();
    await lend({ counterpartyName: 'Bình', direction: 'OWED_TO_ME' });

    await syncReminders(local(11, 16, 8));

    const on17 = debtsOnly().filter((item) => item.trigger.date.getDate() === 17);
    expect(on17).toHaveLength(1);
    expect(on17[0].content).toMatchObject({ title: 'Nhắc khoản vay mượn', body: 'Bạn có 2 khoản vay mượn cần chú ý.' });
  });

  test('gọi liên tiếp không nhân đôi thông báo vay mượn', async () => {
    await lend();

    await syncReminders(local(11, 16, 8));
    const once = debtsOnly().length;
    await syncReminders(local(11, 16, 8, 1));

    expect(debtsOnly()).toHaveLength(once);
  });

  test('đọc khoản vay lỗi → nhắc ghi chép US05 vẫn chạy', async () => {
    await updateSettings({ reminderEnabled: true });
    await db.execAsync('DROP TABLE debts');

    await syncReminders(local(11, 26, 20));

    expect(mockScheduled).toHaveLength(7);
  });

  test('không có khoản vay: hành vi US05 giữ nguyên 100%', async () => {
    await updateSettings({ reminderEnabled: true });

    await syncReminders(local(11, 26, 20));

    expect(mockScheduled).toHaveLength(7);
    expect(debtsOnly()).toHaveLength(0);
  });
});
