import * as Notifications from 'expo-notifications';
import {
  REMINDER_BODY,
  REMINDER_CHANNEL_ID,
  REMINDER_TITLE,
  ensureReminderPermission,
  getReminderPermissionStatus,
  subscribeReminderTap,
  syncReminders,
} from '@/reminder/scheduler';
import { initStorage } from '@/storage/db';
import { getSettings, updateSettings } from '@/storage/settings';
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

describe('ensureReminderPermission / getReminderPermissionStatus', () => {
  test('tạo kênh Android TRƯỚC khi xin quyền (ADR-04 §6.1)', async () => {
    expect(await ensureReminderPermission()).toBe('granted');

    expect(mockCalls).toEqual(['channel', 'request']);
    expect(notifications.setNotificationChannelAsync).toHaveBeenCalledWith('daily-reminder', {
      name: 'Nhắc ghi chép',
      importance: 3,
    });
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
