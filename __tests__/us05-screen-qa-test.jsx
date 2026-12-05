import { JSDOM } from 'jsdom';
import { act } from 'react';
import { AppState, Linking } from 'react-native';
import * as Notifications from 'expo-notifications';
import { getTestRouter, TestRouter } from 'expo-router';
import RootLayout from '@/app/_layout';
import { syncReminders } from '@/reminder/scheduler';
import { initStorage } from '@/storage/db';
import { openAppDb } from '@/storage/openAppDb';
import { getSettings, updateSettings } from '@/storage/settings';
import { listTransactions } from '@/storage/transactions';
import { makeTestDb } from './helpers/sqljsDb';

// Keep screens, bootstrap, SQLite queries, and the scheduler real. Adapt native hosts to DOM.
jest.mock('react-native', () => ({
  AppState: { addEventListener: jest.fn() },
  Linking: { openSettings: jest.fn() },
  PanResponder: { create: () => ({ panHandlers: {} }) },
  StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
  View: ({ accessibilityRole, children }) => <div role={accessibilityRole}>{children}</div>,
  ScrollView: ({ children }) => <div>{children}</div>,
  Text: ({ accessibilityRole, children }) => (
    <span role={accessibilityRole === 'header' ? 'heading' : accessibilityRole}>{children}</span>
  ),
  Pressable: ({ accessibilityLabel, accessibilityRole, accessibilityState, children, disabled, onPress, style }) => {
    const nativeStyle = typeof style === 'function' ? style({ pressed: false }) : style;
    const { minHeight } = Object.assign({}, ...[nativeStyle].flat(Infinity).filter(Boolean));
    return (
      <button
        aria-label={accessibilityLabel}
        aria-checked={accessibilityState?.checked}
        aria-pressed={accessibilityState?.selected}
        disabled={disabled}
        onClick={onPress}
        role={accessibilityRole}
        style={{ minHeight }}
      >
        {children}
      </button>
    );
  },
  TextInput: ({ accessibilityLabel, placeholder, value }) => (
    <input aria-label={accessibilityLabel} placeholder={placeholder} readOnly value={value} />
  ),
  Modal: ({ visible, children }) => visible ? <div role="dialog">{children}</div> : null,
  FlatList: ({ data, keyExtractor, ListHeaderComponent, renderItem }) => (
    <div>
      {ListHeaderComponent}
      {data.map((item) => <div key={keyExtractor(item)}>{renderItem({ item })}</div>)}
    </div>
  ),
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }) => <div>{children}</div> }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.0.0' } } }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('@/storage/openAppDb', () => ({ openAppDb: jest.fn() }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  addNotificationResponseReceivedListener: jest.fn(),
  cancelAllScheduledNotificationsAsync: jest.fn(),
  getLastNotificationResponseAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
}));

jest.mock('expo-router', () => {
  const { createContext, useContext, useEffect, useMemo, useState } = jest.requireActual('react');
  const RouterContext = createContext(null);
  let testRouter;

  function asRoute(target) {
    return typeof target === 'string' ? { pathname: target, params: {} } : target;
  }

  // Expo Router supplies navigation to the root layout even before its Stack mounts.
  function TestRouter({ initialRoute, children }) {
    const [history, setHistory] = useState(() => [asRoute(initialRoute)]);
    const route = history.at(-1);
    const router = useMemo(() => ({
      push: jest.fn((target) => setHistory((previous) => [...previous, asRoute(target)])),
      dismissTo: jest.fn((target) => setHistory([asRoute(target)])),
      back: jest.fn(() => setHistory((previous) => previous.length > 1 ? previous.slice(0, -1) : previous)),
      setParams: jest.fn((params) => setHistory((previous) => [
        ...previous.slice(0, -1),
        { ...previous.at(-1), params: { ...previous.at(-1).params, ...params } },
      ])),
    }), []);
    testRouter = router;
    return <RouterContext.Provider value={{ router, route }}>{children}</RouterContext.Provider>;
  }

  function Stack({ children }) {
    const { route } = useContext(RouterContext);
    const { pathname } = route;
    const name = pathname === '/' ? '(tabs)' : pathname.slice(1);
    if (!children.some((screen) => screen.props.name === name)) throw new Error(`Route chưa đăng ký: ${name}`);
    const routes = {
      '/': () => jest.requireActual('@/app/(tabs)/index').default,
      '/add': () => jest.requireActual('@/app/add').default,
      '/settings': () => jest.requireActual('@/app/settings').default,
    };
    const Screen = routes[pathname]();
    return <Screen />;
  }

  Stack.Screen = () => null;
  return {
    Stack,
    TestRouter,
    getTestRouter: () => testRouter,
    useRouter: () => useContext(RouterContext).router,
    useLocalSearchParams: () => useContext(RouterContext).route.params,
    useFocusEffect: (callback) => useEffect(callback, [callback]),
    usePreventRemove: () => () => {},
  };
});

const today = '2026-12-01';
const evening = new Date(2026, 11, 1, 20);
const toggleLabel = 'Nhắc ghi chép mỗi tối';
const blockedCopy = 'Điện thoại đang chặn thông báo của Ví Khéo';
const deniedCopy = 'Bạn có thể bật lại trong cài đặt điện thoại';
const inviteCopy = 'Muốn được nhắc ghi chép mỗi tối?';
const saveError = 'Chưa lưu được. Thử lại.';
const savedRoute = { pathname: '/', params: { saved: '1' } };
let dom;
let createRoot;
let container;
let root;
let db;
let permission;
let scheduled;
let notificationListener;
let removeNotificationListener;

beforeAll(() => {
  dom = new JSDOM();
  globalThis.document = dom.window.document;
  ({ createRoot } = jest.requireActual('react-dom/client'));
});

afterAll(() => {
  dom.window.close();
  delete globalThis.document;
});

beforeEach(async () => {
  jest.resetAllMocks();
  db = await makeTestDb();
  await initStorage(db);
  await updateSettings({ onboardingDoneAt: '2026-12-01T00:00:00.000Z' });
  openAppDb.mockResolvedValue(db);
  jest.useFakeTimers();
  jest.setSystemTime(evening);
  permission = 'undetermined';
  scheduled = [];
  notificationListener = undefined;
  removeNotificationListener = jest.fn();
  AppState.addEventListener.mockImplementation(() => ({ remove: jest.fn() }));
  Linking.openSettings.mockResolvedValue(undefined);
  Notifications.addNotificationResponseReceivedListener.mockImplementation((listener) => {
    notificationListener = listener;
    return { remove: removeNotificationListener };
  });
  Notifications.getLastNotificationResponseAsync.mockResolvedValue(null);
  Notifications.getPermissionsAsync.mockImplementation(async () => ({ status: permission }));
  Notifications.requestPermissionsAsync.mockImplementation(async () => ({ status: permission }));
  Notifications.setNotificationChannelAsync.mockResolvedValue({});
  Notifications.cancelAllScheduledNotificationsAsync.mockImplementation(async () => { scheduled.length = 0; });
  Notifications.scheduleNotificationAsync.mockImplementation(async (request) => {
    scheduled.push(request);
    return String(scheduled.length);
  });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  jest.restoreAllMocks();
  jest.useRealTimers();
  db.close();
});

const render = async (path = '/') => act(async () => {
  root.render(<TestRouter initialRoute={path}><RootLayout /></TestRouter>);
});
const button = (label) => [...container.querySelectorAll('button[aria-label]')]
  .find((node) => node.getAttribute('aria-label') === label);
const visibleText = (copy, scope = container) => [...scope.querySelectorAll('span')]
  .find((node) => node.textContent === copy);
const dialog = () => container.querySelector('[role="dialog"]');
const alert = (copy) => visibleText(copy)?.closest('[role="alert"]');

async function press(...labels) {
  for (const label of labels) {
    const control = button(label);
    if (!control) throw new Error(`Không tìm thấy nút ${label}`);
    await act(async () => control.click());
  }
}

async function saveFromHome(mode = 'Chi') {
  await press('+ Ghi khoản chi');
  if (mode === 'Thu') await press('Thu');
  await press('5', 'Ba số không', mode === 'Thu' ? 'Lưu khoản thu' : 'Lưu khoản chi');
}

function expectToggle(enabled) {
  const toggle = button(toggleLabel);
  expect(toggle?.getAttribute('role')).toBe('switch');
  expect(toggle.getAttribute('aria-checked')).toBe(String(enabled));
}

function expectEnableDialog() {
  const prompt = dialog();
  expect(prompt).not.toBeNull();
  expect([...prompt.querySelectorAll('span')].map((node) => node.textContent)).toEqual([
    'Bật nhắc ghi chép?',
    'Ví Khéo sẽ gửi 1 thông báo vào buổi tối để bạn nhớ ghi các khoản đã tiêu. Không quảng cáo.',
    'Bật nhắc',
    'Để sau',
  ]);
  expect(button('Bật nhắc').closest('[role="dialog"]')).toBe(prompt);
  expect(button('Để sau').closest('[role="dialog"]')).toBe(prompt);
}

function expectWeek(firstDay) {
  expect(scheduled).toEqual(Array.from({ length: 7 }, (_, index) => ({
    content: {
      title: 'Ví Khéo',
      body: 'Hôm nay bạn có khoản chi nào chưa ghi không?',
      data: { target: '/add' },
    },
    trigger: { type: 'date', date: new Date(2026, 11, firstDay + index, 21), channelId: 'daily-reminder' },
  })));
}

function deferred() {
  let resolve;
  const promise = new Promise((finish) => { resolve = finish; });
  return { promise, resolve };
}

function response(identifier) {
  return { notification: { request: { identifier, content: { data: { target: '/add' } } } } };
}

test('AC1: cài mới, mục Nhắc nhở đứng trước Về dữ liệu và công tắc mặc định tắt', async () => {
  await render('/settings');

  expect([...container.querySelectorAll('[role="heading"]')].map((node) => node.textContent))
    .toEqual(['Cài đặt', 'Nhắc nhở', 'Hiển thị & Ngân sách', 'Về dữ liệu', 'Tiện ích mở rộng', 'Khác']);
  expect(button('Chia tiền nhóm')?.textContent).toBe('Chia tiền nhóm');
  const toggle = button(toggleLabel);
  expect([...toggle.querySelectorAll('span')].map((node) => node.textContent))
    .toEqual(['Nhắc ghi chép mỗi tối', 'Khoảng 21:00, chỉ nhắc khi hôm nay bạn chưa ghi khoản nào']);
  expect(parseFloat(toggle.style.minHeight)).toBeGreaterThanOrEqual(56);
  expectToggle(false);
  expect((await getSettings()).reminderEnabled).toBe(false);
  expect(dialog()).toBeNull();
});

test('AC3: Để sau đóng câu giải thích mà không xin quyền hay ghi cài đặt', async () => {
  await render('/settings');
  const write = jest.spyOn(db, 'runAsync');
  await press(toggleLabel);
  expectEnableDialog();
  await press('Để sau');

  expect(dialog()).toBeNull();
  expectToggle(false);
  expect(write).not.toHaveBeenCalled();
  expect(Notifications.setNotificationChannelAsync).not.toHaveBeenCalled();
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(scheduled).toEqual([]);
});

test('AC3/AC5: Bật nhắc xin quyền sau giải thích, lưu true rồi hẹn đúng bảy tối', async () => {
  await render('/settings');
  await press(toggleLabel);
  expectEnableDialog();
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  const nativeReply = deferred();
  Notifications.requestPermissionsAsync.mockReturnValueOnce(nativeReply.promise);

  await press('Bật nhắc');
  expect(dialog()).toBeNull();
  expectToggle(false);
  expect((await getSettings()).reminderEnabled).toBe(false);
  expect(scheduled).toEqual([]);
  expect(Notifications.setNotificationChannelAsync)
    .toHaveBeenCalledWith('daily-reminder', { name: 'Nhắc ghi chép', importance: 3 });
  expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(Notifications.setNotificationChannelAsync.mock.invocationCallOrder[0])
    .toBeLessThan(Notifications.requestPermissionsAsync.mock.invocationCallOrder[0]);

  await act(async () => {
    permission = 'granted';
    nativeReply.resolve({ status: permission });
  });
  expectToggle(true);
  expect((await getSettings()).reminderEnabled).toBe(true);
  expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(2);
  expectWeek(1);
});

test('AC4: từ chối lưu false, hiện snackbar và nút mở cài đặt điện thoại', async () => {
  await render('/settings');
  const write = jest.spyOn(db, 'runAsync');
  Notifications.requestPermissionsAsync.mockImplementationOnce(async () => {
    permission = 'denied';
    return { status: permission };
  });
  await press(toggleLabel, 'Bật nhắc');

  expectToggle(false);
  expect(write).toHaveBeenCalledWith(expect.stringContaining('UPDATE settings SET'), [0, null, null, 0, null, 0, null, null, null, null]);
  expect((await getSettings()).reminderEnabled).toBe(false);
  expect(alert(deniedCopy)).toBeTruthy();
  const settingsButton = button('Mở cài đặt điện thoại');
  expect(settingsButton.textContent).toBe('Mở cài đặt điện thoại');
  expect(settingsButton.closest('[role="alert"]')).toBe(alert(blockedCopy));
  await press('Mở cài đặt điện thoại');
  expect(Linking.openSettings).toHaveBeenCalledTimes(1);
  expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);

  // Cấp quyền ngoài app vẫn cần bật lại công tắc vì lần từ chối đã lưu false.
  permission = 'granted';
  const [, onAppStateChange] = AppState.addEventListener.mock.lastCall;
  await act(async () => onAppStateChange('active'));
  expectToggle(false);
  expect(visibleText(blockedCopy)).toBeUndefined();
  expect(scheduled).toEqual([]);
});

test('AC2: chỉ khoản thứ ba lưu dấu mời; Bật từ Home mở ngay hộp giải thích', async () => {
  await render();
  const router = getTestRouter();
  for (const count of [1, 2]) {
    await saveFromHome();
    expect(await listTransactions(today, today)).toHaveLength(count);
    expect(router.dismissTo).toHaveBeenLastCalledWith(savedRoute);
    expect((await getSettings()).reminderInviteShownAt).toBeNull();
    expect(alert('Đã lưu')).toBeTruthy();
    expect(visibleText(inviteCopy)).toBeUndefined();
  }

  const thirdSave = new Date(2026, 11, 1, 20, 3);
  jest.setSystemTime(thirdSave);
  await saveFromHome();
  expect(await listTransactions(today, today)).toHaveLength(3);
  expect((await getSettings()).reminderInviteShownAt).toBe(thirdSave.toISOString());
  expect(router.dismissTo).toHaveBeenLastCalledWith({ pathname: '/', params: { saved: '1', inviteReminder: '1' } });
  expect(router.setParams).toHaveBeenLastCalledWith({ saved: undefined, inviteReminder: undefined });
  expect(alert(inviteCopy)).toBeTruthy();
  expect(alert('Đã lưu')).toBeUndefined();
  expect(button('Bật').textContent).toBe('Bật');

  await press('Bật');
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/settings', params: { askReminder: '1' } });
  expect(router.setParams).toHaveBeenLastCalledWith({ askReminder: undefined });
  expectEnableDialog();
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  await press('Để sau', 'Quay lại');

  jest.setSystemTime(new Date(2026, 11, 1, 20, 4));
  await saveFromHome();
  expect(await listTransactions(today, today)).toHaveLength(4);
  expect(router.dismissTo).toHaveBeenLastCalledWith(savedRoute);
  expect((await getSettings()).reminderInviteShownAt).toBe(thirdSave.toISOString());
  expect(alert('Đã lưu')).toBeTruthy();
  expect(visibleText(inviteCopy)).toBeUndefined();
  expect(button('Bật')).toBeUndefined();
});

test('AC6/Focus 1: lưu lúc 20:59 huỷ thông báo đã hẹn cho 21:00 hôm nay', async () => {
  permission = 'granted';
  jest.setSystemTime(new Date(2026, 11, 1, 20, 59));
  await updateSettings({ reminderEnabled: true });
  await render();
  expectWeek(1);

  await saveFromHome();

  expect(await listTransactions(today, today)).toEqual([
    expect.objectContaining({ type: 'EXPENSE', createdAt: new Date(2026, 11, 1, 20, 59).toISOString() }),
  ]);
  expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(2);
  expectWeek(2);
});

test('AC7: sync sau xoá mềm khoản duy nhất hẹn lại cho 21:00 hôm nay', async () => {
  permission = 'granted';
  await updateSettings({ reminderEnabled: true });
  await render();
  await saveFromHome();
  expectWeek(2);

  // US06 sở hữu luồng xoá. Mô phỏng bản ghi đã xoá và gọi API scheduler của US05.
  const [entry] = await listTransactions(today, today);
  await db.runAsync('UPDATE transactions SET deleted_at = ? WHERE id = ?', [new Date().toISOString(), entry.id]);
  expect(await listTransactions(today, today)).toEqual([]);
  await syncReminders();

  expectWeek(1);
});

test.each([
  ['Chi', 'EXPENSE', 'an_uong'],
  ['Thu', 'INCOME', null],
])('lưu %s và về Home kể cả khi scheduler reject', async (mode, type, categoryId) => {
  await render();
  Notifications.cancelAllScheduledNotificationsAsync.mockRejectedValueOnce(new Error('Native cancel failed'));

  await saveFromHome(mode);

  expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(2);
  await expect(Notifications.cancelAllScheduledNotificationsAsync.mock.results[1].value)
    .rejects.toThrow('Native cancel failed');
  expect(await listTransactions(today, today))
    .toEqual([expect.objectContaining({ type, amount: 5000, categoryId })]);
  expect(getTestRouter().dismissTo).toHaveBeenCalledWith(savedRoute);
  expect(alert('Đã lưu')).toBeTruthy();
  expect(visibleText(saveError)).toBeUndefined();
});

test('AC10/Focus 3: đợi bootstrap ready, lúc 21:30 chỉ hẹn từ ngày mai', async () => {
  permission = 'granted';
  await updateSettings({ reminderEnabled: true });
  jest.setSystemTime(new Date(2026, 11, 1, 21, 30));
  const opening = deferred();
  openAppDb.mockReturnValueOnce(opening.promise);

  await render();
  expect(visibleText('Biết hôm nay còn được tiêu bao nhiêu')).toBeTruthy();
  expect(Notifications.cancelAllScheduledNotificationsAsync).not.toHaveBeenCalled();
  expect(Notifications.addNotificationResponseReceivedListener).not.toHaveBeenCalled();

  await act(async () => opening.resolve(db));
  expect(visibleText('Hôm nay')).toBeTruthy();
  expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
  expectWeek(2);
});

test('AC8/Focus 5: thông báo khi app đang mở điều hướng /add một lần và gỡ listener', async () => {
  await render();
  const router = getTestRouter();
  const tap = response('reminder-warm');
  expect(Notifications.addNotificationResponseReceivedListener).toHaveBeenCalledTimes(1);
  await act(async () => {
    notificationListener(tap);
    notificationListener(tap);
  });
  expect(router.push.mock.calls).toEqual([['/add']]);
  expect(visibleText('Ghi khoản chi')).toBeTruthy();

  await act(async () => root.render(null));
  expect(removeNotificationListener).toHaveBeenCalledTimes(1);
  await act(async () => notificationListener(response('late')));
  expect(router.push.mock.calls).toEqual([['/add']]);
});

test('AC8: cold start và callback trùng identifier chỉ mở /add một lần', async () => {
  const tap = response('reminder-cold');
  Notifications.getLastNotificationResponseAsync.mockResolvedValueOnce(tap);

  await render();
  await act(async () => notificationListener(tap));

  expect(getTestRouter().push.mock.calls).toEqual([['/add']]);
  expect(visibleText('Ghi khoản chi')).toBeTruthy();
});

test('AC9/Focus 4: đồng bộ hai lần giữ bảy mốc; tắt nhắc xoá hết và giữ false khi mở lại', async () => {
  permission = 'granted';
  await updateSettings({ reminderEnabled: true });
  await render('/settings');
  expectWeek(1);
  await syncReminders();
  expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(2);
  expectWeek(1);

  await press(toggleLabel);
  expectToggle(false);
  expect((await getSettings()).reminderEnabled).toBe(false);
  expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(3);
  expect(scheduled).toEqual([]);

  await act(async () => root.render(null));
  await render('/settings');
  expectToggle(false);
  expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(4);
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(14);
  expect(scheduled).toEqual([]);
});

test('AC11/Focus 2: bật trong app nhưng máy chặn; active sau cấp lại quyền ẩn cảnh báo và hẹn lại', async () => {
  permission = 'denied';
  await updateSettings({ reminderEnabled: true });
  await render('/settings');
  expectToggle(true);
  expect(alert(blockedCopy)).toBeTruthy();
  expect(scheduled).toEqual([]);
  await press('Mở cài đặt điện thoại');
  expect(Linking.openSettings).toHaveBeenCalledTimes(1);

  const [, onAppStateChange] = AppState.addEventListener.mock.lastCall;
  await act(async () => onAppStateChange('background'));
  permission = 'granted';
  await act(async () => onAppStateChange('active'));

  expectToggle(true);
  expect((await getSettings()).reminderEnabled).toBe(true);
  expect(visibleText(blockedCopy)).toBeUndefined();
  expect(button('Mở cài đặt điện thoại')).toBeUndefined();
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(2);
  expectWeek(1);
});

test('bấm tắt nhanh chỉ ghi một lần; lỗi ghi hiện snackbar và đọc lại trạng thái SQLite', async () => {
  permission = 'granted';
  await updateSettings({ reminderEnabled: true });
  await render('/settings');
  expectToggle(true);

  // Thay đổi nền mô phỏng giao diện đang giữ giá trị cũ trước khi lần ghi kế tiếp thất bại.
  await updateSettings({ reminderEnabled: false });
  const writeGate = deferred();
  const write = jest.spyOn(db, 'runAsync');
  write.mockImplementationOnce(async () => {
    await writeGate.promise;
    throw new Error('SQLite write failed');
  });

  const toggle = button(toggleLabel);
  await act(async () => {
    toggle.click();
    expect(toggle.disabled).toBe(false);
    toggle.click();
  });
  expect(write).toHaveBeenCalledTimes(1);
  expect(toggle.disabled).toBe(true);
  expectToggle(true);

  await act(async () => writeGate.resolve());
  expect(alert(saveError)).toBeTruthy();
  expectToggle(false);
  expect(button(toggleLabel).disabled).toBe(false);
  expect((await getSettings()).reminderEnabled).toBe(false);
  expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
});
