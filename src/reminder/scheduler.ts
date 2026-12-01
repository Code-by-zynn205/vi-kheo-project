import * as Notifications from 'expo-notifications';
import { buildRecurringReminderSlots } from '@/logic/recurring';
import { computeReminderSlots } from '@/logic/reminderSchedule';
import { listRecurringRules } from '@/storage/recurring';
import { getSettings } from '@/storage/settings';
import { listEntryDates } from '@/storage/transactions';
import { toLocalDate } from '@/utils/date';

// ADR-04: module DUY NHẤT import `expo-notifications`. `src/storage` và `src/logic` không gọi thông báo.

export const REMINDER_CHANNEL_ID = 'daily-reminder';
export const REMINDER_TITLE = 'Ví Khéo';
export const REMINDER_BODY = 'Hôm nay bạn có khoản chi nào chưa ghi không?';
/** US09a (BR-122): kênh riêng cho nhắc khoản định kỳ 20:00, tách khỏi nhắc ghi chép 21:00 của US05. */
export const RECURRING_REMINDER_CHANNEL_ID = 'recurring-reminders';

/** Android 13+ chỉ hiện hộp xin quyền khi đã có ít nhất một kênh, nên tạo kênh trước (ADR-04 §6.1). */
export async function ensureReminderPermission(): Promise<'granted' | 'denied'> {
  await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
    name: 'Nhắc ghi chép',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  await Notifications.setNotificationChannelAsync(RECURRING_REMINDER_CHANNEL_ID, {
    name: 'Nhắc khoản định kỳ',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  const result = await Notifications.requestPermissionsAsync();
  return result.status === 'granted' ? 'granted' : 'denied';
}

export async function getReminderPermissionStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
  const result = await Notifications.getPermissionsAsync();
  if (result.status === 'granted') return 'granted';
  if (result.status === 'denied') return 'denied';
  return 'undetermined';
}

/** `YYYY-MM-DDT21:00` → Date theo giờ địa phương (không qua UTC). */
function slotToDate(slot: string): Date {
  const [datePart, timePart] = slot.split('T');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hour, minute] = timePart.split(':').map(Number);
  return new Date(year, month - 1, day, hour, minute, 0, 0);
}

/**
 * Huỷ hết rồi hẹn lại lịch cuộn 7 ngày (ADR-04). Luôn huỷ trước nên tắt nhắc xoá sạch (AC9) và gọi
 * nhiều lần liên tiếp không nhân đôi thông báo. Gọi khi mở app, lưu / xoá / hoàn tác khoản, bật / tắt nhắc.
 */
async function runSyncReminders(now: Date): Promise<void> {
  const settings = await getSettings();
  await Notifications.cancelAllScheduledNotificationsAsync();

  // US09a: quy tắc định kỳ bật nhắc trước hạn; lỗi đọc thì bỏ qua để nhắc ghi chép US05 vẫn chạy.
  let recurringRules: Awaited<ReturnType<typeof listRecurringRules>> = [];
  try {
    recurringRules = (await listRecurringRules()).filter(
      (rule) => rule.status === 'ACTIVE' && rule.remindDaysBefore > 0,
    );
  } catch {
    recurringRules = [];
  }
  if (!settings.reminderEnabled && recurringRules.length === 0) return;

  const permission = await Notifications.getPermissionsAsync();
  if (permission.status !== 'granted') return;

  const today = toLocalDate(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const reservedSlotsPerDate: Record<string, number> = {};

  if (settings.reminderEnabled) {
    const todayDates = await listEntryDates(today, today);
    const hasEntryToday = todayDates.includes(today);
    const slots = computeReminderSlots({ enabled: true, today, nowMinutes, hasEntryToday });

    for (const slot of slots) {
      await Notifications.scheduleNotificationAsync({
        content: { title: REMINDER_TITLE, body: REMINDER_BODY, data: { target: '/add' } },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: slotToDate(slot),
          channelId: REMINDER_CHANNEL_ID,
        },
      });
      const date = slot.slice(0, 10);
      reservedSlotsPerDate[date] = (reservedSlotsPerDate[date] ?? 0) + 1;
    }
  }

  // BR-122, BR-127: nhắc định kỳ lúc 20:00, tối đa 1 thông báo định kỳ/ngày và tổng không quá 3/ngày.
  const recurringSlots = buildRecurringReminderSlots({
    rules: recurringRules,
    today,
    nowMinutes,
    reservedSlotsPerDate,
  });
  for (const slot of recurringSlots) {
    await Notifications.scheduleNotificationAsync({
      content: { title: slot.title, body: slot.body, data: { target: '/recurring' } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: slotToDate(slot.slot),
        channelId: RECURRING_REMINDER_CHANNEL_ID,
      },
    });
  }
}

// Hàng đợi dùng chung cấp module: mọi lần đồng bộ chạy tuần tự, không bao giờ xen kẽ. Nếu không, hai lần gọi
// chồng nhau sẽ cùng huỷ rồi cùng hẹn (nhân đôi), hoặc lần cũ hẹn lại sau khi người dùng đã tắt nhắc (AC9).
let syncQueue: Promise<void> = Promise.resolve();

/**
 * Huỷ hết rồi hẹn lại lịch cuộn 7 ngày, tuần tự theo `syncQueue`. Lần gọi sau đọc lại cài đặt sau khi lần trước xong.
 * Lỗi của một lần vẫn trả về cho chính caller của nó, nhưng hàng đợi tự hấp thụ để lần kế tiếp vẫn chạy.
 */
export function syncReminders(now?: Date): Promise<void> {
  const run = syncQueue.then(() => runSyncReminders(now ?? new Date()));
  syncQueue = run.catch(() => undefined);
  return run;
}

/**
 * Bấm thông báo khi app đã tắt (cold start) hoặc đang chạy / nền (warm) đều gọi `onTap`.
 * Khử trùng theo `request.identifier` để cùng một thông báo không mở màn nhập hai lần.
 * Trả về hàm gỡ listener.
 */
export function subscribeReminderTap(onTap: () => void): () => void {
  const handled = new Set<string>();
  let active = true;

  const handle = (response: Notifications.NotificationResponse | null) => {
    if (!active || !response) return;
    const id = response.notification.request.identifier;
    if (handled.has(id)) return;
    handled.add(id);
    onTap();
  };

  const subscription = Notifications.addNotificationResponseReceivedListener(handle);
  void Notifications.getLastNotificationResponseAsync().then(handle, () => undefined);

  return () => {
    active = false;
    subscription.remove();
  };
}
