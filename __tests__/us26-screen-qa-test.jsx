import { JSDOM } from 'jsdom';
import { act } from 'react';
import * as Notifications from 'expo-notifications';
import { TestRouter, getTestRouter } from 'expo-router';
import RootLayout from '@/app/_layout';
import { setBudget } from '@/storage/budgets';
import { initStorage } from '@/storage/db';
import { openAppDb } from '@/storage/openAppDb';
import { createRecurringRule } from '@/storage/recurring';
import { getSettings, updateSettings } from '@/storage/settings';
import { saveTransaction } from '@/storage/transactions';
import { darkColors, lightColors } from '@/theme/colors';
import { darkSurfaces } from '@/theme/surfaces';
import { pickBackupJsonFile, shareBackupFile } from '@/utils/backupFileAdapter';
import { makeTestDb } from './helpers/sqljsDb';

// Chỉ thay host native, điều hướng và thao tác tệp. Giữ màn hình, bootstrap, scheduler và SQLite thật.
jest.mock('react-native', () => {
  const { useSyncExternalStore } = jest.requireActual('react');
  const style = (styles) => {
    const { backgroundColor, borderTopColor, color, minHeight, minWidth, width } =
      Object.assign({}, ...[styles].flat(Infinity).filter(Boolean));
    return { backgroundColor, borderTopColor, color, minHeight, minWidth, width };
  };
  const Wrapper = ({ children }) => <div>{children}</div>;
  const listeners = new Set();
  let systemScheme = 'light';
  const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    AppState: { addEventListener: () => ({ remove() {} }) },
    Linking: { openSettings: jest.fn() },
    Platform: { OS: 'android' },
    StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
    useColorScheme: () => useSyncExternalStore(subscribe, () => systemScheme),
    setTestSystemScheme(scheme) {
      systemScheme = scheme;
      listeners.forEach((listener) => listener());
    },
    useWindowDimensions: () => ({ width: 360 }),
    StatusBar: ({ barStyle }) => <div data-status-bar={barStyle} />,
    View: ({ children, style: styles, accessibilityRole, accessibilityLabel, accessibilityValue }) => (
      <div role={accessibilityRole} aria-label={accessibilityLabel}
        aria-valuenow={accessibilityValue?.now} style={style(styles)}>{children}</div>
    ),
    Text: ({ children, style: styles, accessibilityRole }) => (
      <span role={accessibilityRole === 'header' ? 'heading' : accessibilityRole}
        style={style(styles)}>{children}</span>
    ),
    Pressable: ({ children, style: styles, accessibilityLabel, accessibilityRole, accessibilityState, disabled, onPress }) => (
      <button aria-label={accessibilityLabel} role={accessibilityRole}
        aria-checked={accessibilityState?.checked} aria-pressed={accessibilityState?.selected}
        disabled={disabled ?? accessibilityState?.disabled} onClick={onPress}
        style={style(typeof styles === 'function' ? styles({ pressed: false }) : styles)}>{children}</button>
    ),
    TextInput: ({ accessibilityLabel, value, onChangeText, editable }) => (
      <input aria-label={accessibilityLabel} value={value} readOnly={!editable}
        onChange={() => {}} onInput={(event) => onChangeText(event.currentTarget.value)} />
    ),
    Modal: ({ visible, children }) => visible ? <div role="dialog">{children}</div> : null,
    ScrollView: Wrapper,
    KeyboardAvoidingView: Wrapper,
    FlatList: ({ data, keyExtractor, ListHeaderComponent, ListFooterComponent, renderItem }) => (
      <div>
        {ListHeaderComponent}
        {data.map((item, index) => <div key={keyExtractor(item, index)}>{renderItem({ item, index })}</div>)}
        {ListFooterComponent}
      </div>
    ),
  };
});

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children, style }) => <div style={{ backgroundColor: style?.backgroundColor }}>{children}</div>,
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.0.0' } } }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove() {} })),
  cancelAllScheduledNotificationsAsync: jest.fn(),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  scheduleNotificationAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
}));
jest.mock('@/storage/openAppDb', () => ({ openAppDb: jest.fn() }));
jest.mock('@/storage/settings', () => {
  const storage = jest.requireActual('@/storage/settings');
  return { ...storage, getSettings: jest.fn(storage.getSettings) };
});
jest.mock('@/utils/backupFileAdapter', () => ({
  computeSha256: async (data) => jest.requireActual('node:crypto').createHash('sha256').update(data).digest('hex'),
  pickBackupJsonFile: jest.fn(),
  shareBackupFile: jest.fn(),
}));

jest.mock('expo-router', () => {
  const { createContext, useContext, useEffect, useMemo, useState } = jest.requireActual('react');
  const RouterContext = createContext(null);
  const IsFocused = createContext(false);
  const routes = {
    '/': () => jest.requireActual('@/app/(tabs)/_layout').default,
    '/settings': () => jest.requireActual('@/app/settings').default,
    '/backup': () => jest.requireActual('@/app/backup').default,
    '/delete-all-data': () => jest.requireActual('@/app/delete-all-data').default,
    '/onboarding': () => jest.requireActual('@/app/onboarding').default,
  };
  let activeRouter;

  function TestRouter({ children, initialPath }) {
    const [paths, setPaths] = useState([initialPath]);
    const router = useMemo(() => ({
      push: (path) => setPaths((current) => [...current, path]),
      back: () => setPaths((current) => current.length > 1 ? current.slice(0, -1) : current),
      replace: (path) => setPaths((current) => [...current.slice(0, -1), path]),
      dismissAll: () => setPaths((current) => current.slice(0, 1)),
    }), []);
    activeRouter = router;
    return <RouterContext.Provider value={{ paths, router }}>{children}</RouterContext.Provider>;
  }

  function Stack({ children, screenOptions }) {
    const { paths } = useContext(RouterContext);
    return <div data-stack style={screenOptions.contentStyle}>
      {paths.map((path, index) => {
        const name = path === '/' ? '(tabs)' : path.slice(1);
        if (!children.some((screen) => screen.props.name === name)) throw new Error(`Chưa đăng ký ${path}`);
        const Screen = routes[path]();
        const focused = index === paths.length - 1;
        return <section data-path={path} hidden={!focused} key={`${index}-${path}`}>
          <IsFocused.Provider value={focused}><Screen /></IsFocused.Provider>
        </section>;
      })}
    </div>;
  }

  function Tabs({ screenOptions }) {
    const HomeRoute = jest.requireActual('@/app/(tabs)/index').default;
    return <>
      <HomeRoute />
      <nav style={screenOptions.tabBarStyle}>
        <span style={{ color: screenOptions.tabBarActiveTintColor }}>Trang chủ</span>
        <span style={{ color: screenOptions.tabBarInactiveTintColor }}>Ngân sách</span>
      </nav>
    </>;
  }

  Stack.Screen = Tabs.Screen = () => null;
  return {
    TestRouter, Stack, Tabs,
    getTestRouter: () => activeRouter,
    useRouter: () => useContext(RouterContext).router,
    useLocalSearchParams: () => ({}),
    usePreventRemove: () => () => {},
    useFocusEffect(callback) {
      const focused = useContext(IsFocused);
      useEffect(() => focused ? callback() : undefined, [callback, focused]);
    },
  };
});

const month = '2026-12';
const evening = new Date(2026, 11, 5, 20, 45);
const timestamp = evening.toISOString();
const dailyLabel = 'Hôm nay còn được tiêu';
const monthlyLabel = 'Ngân sách tháng còn lại';
const monthlyOption = 'Chỉ xem ngân sách tháng';
const saveError = 'Chưa lưu được. Thử lại.';
const noBudget = 'Đặt ngân sách để biết hôm nay được tiêu bao nhiêu';
let dom;
let createRoot;
let container;
let root;
let db;
let scheduled;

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
  jest.clearAllMocks();
  jest.useFakeTimers();
  jest.setSystemTime(evening);
  jest.requireMock('react-native').setTestSystemScheme('light');
  db = await makeTestDb();
  await initStorage(db);
  await updateSettings({ onboardingDoneAt: timestamp, reminderEnabled: true });
  openAppDb.mockResolvedValue(db);
  scheduled = [];
  Notifications.cancelAllScheduledNotificationsAsync.mockImplementation(async () => { scheduled.length = 0; });
  Notifications.scheduleNotificationAsync.mockImplementation(async (request) => {
    scheduled.push(request);
    return String(scheduled.length);
  });
  container = document.createElement('div');
  container.style.width = '360px';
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

const screen = () => container.querySelector('section[data-path]:not([hidden])');
const dialog = () => screen().querySelector('[role="dialog"]');
const text = (copy, scope = screen()) => [...scope.querySelectorAll('span')].find((node) => node.textContent === copy);
const button = (label, scope = screen()) => scope.querySelector(`button[aria-label="${label}"]`);
const alert = () => screen().querySelector('[role="alert"]');
const reminderCopy = (time) => `Khoảng ${time}, chỉ nhắc khi hôm nay bạn chưa ghi khoản nào`;
const scheduledDates = () => scheduled.map(({ trigger }) => trigger.date);
const cssColor = (value) => {
  const node = document.createElement('div');
  node.style.color = value;
  return node.style.color;
};

async function press(label, scope = screen()) {
  const control = button(label, scope);
  expect(control).not.toBeNull();
  expect(control.disabled).toBe(false);
  await act(async () => control.click());
}

async function mount(path = '/') {
  await act(async () => root.render(<TestRouter initialPath={path}><RootLayout /></TestRouter>));
}

async function remount(path) {
  await act(async () => root.unmount());
  root = createRoot(container);
  await mount(path);
}

async function systemScheme(scheme) {
  await act(async () => jest.requireMock('react-native').setTestSystemScheme(scheme));
}

function themeIs(palette) {
  expect(screen().firstElementChild.style.backgroundColor).toBe(cssColor(palette.bgPage));
  expect(container.querySelector('[data-stack]').style.backgroundColor).toBe(cssColor(palette.bgPage));
  expect(container.querySelector('[data-status-bar]').dataset.statusBar)
    .toBe(palette === darkColors ? 'light-content' : 'dark-content');
}

function failSettingsWrite() {
  const run = db.runAsync;
  return jest.spyOn(db, 'runAsync').mockImplementation(async (sql, params) => {
    if (/^UPDATE settings SET/.test(sql)) throw new Error('SQLite bận');
    return run(sql, params);
  });
}

async function budgetWithExpense(amount, reserveFixedCosts = false) {
  await setBudget({ month, amount: 1_000_000, source: 'MANUAL', reserveFixedCosts, createdAt: timestamp, updatedAt: timestamp });
  await saveTransaction({
    id: 'chi-thang', type: 'EXPENSE', amount, date: '2026-12-04', categoryId: 'an_uong',
    note: null, createdAt: timestamp, updatedAt: timestamp, deletedAt: null,
  });
}

test('AC1: chọn 20:30 lúc 20:45 huỷ lịch 21:00, hẹn đúng bảy ngày từ ngày mai', async () => {
  await mount('/settings');
  expect(scheduledDates()).toEqual(Array.from({ length: 7 }, (_, i) => new Date(2026, 11, 5 + i, 21)));
  expect(text(reminderCopy('21:00'))).toBeDefined();
  expect(button('Giờ nhắc').textContent).toBe('Giờ nhắc21:00');
  await press('Giờ nhắc');
  const options = [...dialog().querySelectorAll('button[aria-label]')].filter((node) => /^\d{2}:\d{2}$/.test(node.ariaLabel));
  expect(options.map((node) => node.ariaLabel)).toEqual([
    '18:00', '18:15', '18:30', '18:45', '19:00', '19:15', '19:30', '19:45',
    '20:00', '20:15', '20:30', '20:45', '21:00', '21:15', '21:30', '21:45',
    '22:00', '22:15', '22:30', '22:45', '23:00', '23:15', '23:30',
  ]);
  expect(options.every((node) => node.getAttribute('role') === 'button' && node.style.minHeight === '48px')).toBe(true);
  expect(button('21:00', dialog()).getAttribute('aria-pressed')).toBe('true');
  await press('20:30', dialog());
  expect(dialog()).toBeNull();
  expect(text(reminderCopy('20:30'))).toBeDefined();
  expect(button('Giờ nhắc').textContent).toBe('Giờ nhắc20:30');
  expect((await getSettings()).reminderTime).toBe('20:30');
  expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(2);
  expect(scheduledDates()).toEqual(Array.from({ length: 7 }, (_, i) => new Date(2026, 11, 6 + i, 20, 30)));
  expect(scheduled.every(({ trigger }) => trigger.channelId === 'daily-reminder')).toBe(true);
});

test('AC1: lỗi ghi giờ nhắc giữ giờ cũ trong UI, SQLite và lịch; thử lại lưu được', async () => {
  await mount('/settings');
  const previousDates = scheduledDates();
  const write = failSettingsWrite();
  await press('Giờ nhắc');
  await press('20:30', dialog());
  expect(alert().textContent).toBe(saveError);
  expect(text(reminderCopy('21:00'))).toBeDefined();
  expect((await getSettings()).reminderTime).toBe('21:00');
  expect(scheduledDates()).toEqual(previousDates);
  expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
  write.mockRestore();
  await press('Giờ nhắc');
  await press('20:30', dialog());
  expect((await getSettings()).reminderTime).toBe('20:30');
});

test('AC1: chọn lại cùng giờ khôi phục lịch khi lần đăng ký thông báo trước đó lỗi', async () => {
  await mount('/settings');
  Notifications.scheduleNotificationAsync.mockRejectedValueOnce(new Error('Không đăng ký được thông báo'));
  await press('Giờ nhắc');
  await press('20:30', dialog());
  expect((await getSettings()).reminderTime).toBe('20:30');
  expect(scheduledDates()).toEqual([]);
  await press('Giờ nhắc');
  await press('20:30', dialog());
  expect(scheduledDates()).toEqual(Array.from({ length: 7 }, (_, i) => new Date(2026, 11, 6 + i, 20, 30)));
});

test.each([
  ['SAFE', 450_000, '550.000đ', 'SAFE', darkSurfaces.heroProgressFill, 45, null],
  ['WARNING', 700_000, '300.000đ', 'WARNING', darkSurfaces.heroProgressFill, 70, 'Sắp chạm ngân sách tháng'],
  ['OVER', 1_050_000, '−50.000đ', 'OVER', darkSurfaces.heroOverFill, 100, 'Đã vượt ngân sách tháng 50.000đ'],
])('AC2 / AC3: MONTHLY_ONLY %s dùng số và màu trạng thái tháng, giữ thanh tiến độ',
  async (_status, amount, hero, heroKey, fillColor, percent, subtitle) => {
    await budgetWithExpense(amount);
    await mount();
    expect(text(dailyLabel)).toBeDefined();
    await press('Cài đặt');
    await press(monthlyOption);
    await press('Tối');
    expect(await getSettings()).toMatchObject({ budgetMode: 'MONTHLY_ONLY', themeMode: 'DARK' });
    await press('Quay lại');
    const label = text(monthlyLabel);
    expect(label).toBeDefined();
    expect(text(dailyLabel)).toBeUndefined();
    const card = label.parentElement;
    expect(card.style.backgroundColor).toBe(cssColor(darkSurfaces.hero[heroKey].base));
    expect(text(hero, card)?.style.color).toBe(cssColor(darkSurfaces.onHero));
    const progress = card.querySelector('[role="progressbar"]');
    expect(progress.getAttribute('aria-valuenow')).toBe(String(percent));
    expect(progress.firstElementChild.style.backgroundColor).toBe(cssColor(fillColor));
    if (subtitle) expect(text(subtitle, card)).toBeDefined();
    else expect(text('Sắp chạm ngân sách tháng', card)).toBeUndefined();
    themeIs(darkColors);
    const tabs = screen().querySelector('nav');
    expect(tabs.style.backgroundColor).toBe(cssColor(darkColors.bgCard));
    expect(tabs.style.borderTopColor).toBe(cssColor(darkColors.border));
    expect(tabs.firstElementChild.style.color).toBe(cssColor(darkColors.primary));
    expect(tabs.lastElementChild.style.color).toBe(cssColor(darkColors.textSecondary));
  },
);

test('AC2: Home đọc Settings một lần mỗi focus và MONTHLY_ONLY giữ NO_BUDGET', async () => {
  await mount();
  expect(getSettings).toHaveBeenCalledTimes(4); // bootstrap, scheduler, ThemeProvider, Home
  expect(text(noBudget)).toBeDefined();
  await press('Cài đặt');
  expect(getSettings).toHaveBeenCalledTimes(5);
  await press(monthlyOption);
  expect(button(monthlyOption).getAttribute('aria-pressed')).toBe('true');
  expect(getSettings).toHaveBeenCalledTimes(5);
  await press('Quay lại');
  expect(getSettings).toHaveBeenCalledTimes(6);
  expect(text(noBudget)).toBeDefined();
  expect(text(dailyLabel)).toBeUndefined();
  expect(text(monthlyLabel)).toBeUndefined();
  expect(screen().querySelector('[role="progressbar"]')).toBeNull();
  expect(button('Đặt ngân sách tháng')).not.toBeNull();
  await press('Cài đặt');
  expect(getSettings).toHaveBeenCalledTimes(7);
  expect(button(monthlyOption).getAttribute('aria-pressed')).toBe('true');
});

test('AC2: số tháng tính cả thu gán từ tháng trước và khoản cố định dành sẵn', async () => {
  await budgetWithExpense(450_000, true);
  await createRecurringRule({
    type: 'EXPENSE', amount: 200_000, categoryId: 'nha_tro', frequency: 'MONTHLY',
    startDate: '2026-12-20', isFixedCost: true,
  });
  await saveTransaction({
    id: 'thu-thang', type: 'INCOME', amount: 100_000, date: '2026-11-30', budgetMonth: month,
    categoryId: null, createdAt: timestamp, updatedAt: timestamp, deletedAt: null,
  });
  await updateSettings({ budgetMode: 'MONTHLY_ONLY' });
  await mount();
  const card = text(monthlyLabel).parentElement;
  expect(text('450.000đ', card)).toBeDefined();
  expect(text('Đang dành sẵn 200.000đ cho 1 khoản cố định', card)).toBeDefined();
  expect(card.querySelector('[role="progressbar"]')).not.toBeNull();
});

test('AC2: lỗi ghi chế độ ngân sách hoàn nguyên lựa chọn và Home tiếp tục hiển thị hạn mức ngày', async () => {
  await budgetWithExpense(450_000);
  await mount();
  await press('Cài đặt');
  failSettingsWrite();
  await press(monthlyOption);
  expect(alert().textContent).toBe(saveError);
  expect(button('Hạn mức ngày').getAttribute('aria-pressed')).toBe('true');
  expect(button(monthlyOption).getAttribute('aria-pressed')).toBe('false');
  expect((await getSettings()).budgetMode).toBe('DAILY_ALLOWANCE');
  await press('Quay lại');
  expect(text(dailyLabel)).toBeDefined();
});

test('AC3: Hệ thống đổi theo OS, Sáng/Tối ghi đè và Tối còn sau lần mở app mới', async () => {
  await mount('/settings');
  expect(button('Hệ thống').getAttribute('aria-pressed')).toBe('true');
  themeIs(lightColors);
  await systemScheme('dark');
  themeIs(darkColors);
  await press('Sáng');
  themeIs(lightColors);
  expect((await getSettings()).themeMode).toBe('LIGHT');
  await press('Tối');
  await systemScheme('light');
  themeIs(darkColors);
  await remount('/settings');
  expect(button('Tối').getAttribute('aria-pressed')).toBe('true');
  expect((await getSettings()).themeMode).toBe('DARK');
  themeIs(darkColors);
  await press('Hệ thống');
  expect((await getSettings()).themeMode).toBe('SYSTEM');
  themeIs(lightColors);
  await systemScheme('dark');
  themeIs(darkColors);
});

test('AC3: đổi màu ngay khi đang ghi; SQLite lỗi hoàn nguyên màu và lựa chọn', async () => {
  await mount('/settings');
  const run = db.runAsync;
  let rejectWrite;
  const write = new Promise((_resolve, reject) => { rejectWrite = reject; });
  jest.spyOn(db, 'runAsync').mockImplementation((sql, params) => /^UPDATE settings SET/.test(sql) ? write : run(sql, params));
  await press('Tối');
  themeIs(darkColors);
  expect(button('Tối').getAttribute('aria-pressed')).toBe('true');
  await act(async () => rejectWrite(new Error('SQLite bận')));
  expect(alert().textContent).toBe(saveError);
  expect(button('Hệ thống').getAttribute('aria-pressed')).toBe('true');
  expect((await getSettings()).themeMode).toBe('SYSTEM');
  themeIs(lightColors);
});

test('AC4: Settings áp dụng token nền, chữ và lớp phủ khi mở bộ chọn giờ ở chế độ tối', async () => {
  await updateSettings({ themeMode: 'DARK' });
  await mount('/settings');
  const selectedTheme = button('Tối');
  expect(selectedTheme.style.backgroundColor).toBe(cssColor(darkColors.primary));
  expect(text('Tối', selectedTheme).style.color).toBe(cssColor(darkColors.onPrimary));
  expect(text('Chế độ ngân sách').style.color).toBe(cssColor(darkColors.textPrimary));
  await press('Giờ nhắc');
  expect(dialog().firstElementChild.style.backgroundColor).toBe(cssColor(darkColors.scrim));
  expect(button('20:30', dialog()).style.backgroundColor).toBe(cssColor(darkColors.bgCard));
  expect(text('20:30', dialog()).style.color).toBe(cssColor(darkColors.textPrimary));
});

test('AC3: xuất JSON và khôi phục giao diện, ngân sách, giờ nhắc ngay trong phiên hiện tại', async () => {
  await updateSettings({ reminderTime: '22:30', budgetMode: 'MONTHLY_ONLY', themeMode: 'DARK' });
  await mount('/settings');
  await press('Sao lưu & khôi phục');
  await press('Xuất file sao lưu (JSON)');
  const [name, content, mimeType] = shareBackupFile.mock.lastCall;
  expect(mimeType).toBe('application/json');
  expect(JSON.parse(content).data.settings).toMatchObject({ reminderTime: '22:30', budgetMode: 'MONTHLY_ONLY', themeMode: 'DARK' });
  await press('Quay lại');
  await press('Sáng');
  await press('Hạn mức ngày');
  await press('Giờ nhắc');
  await press('19:00', dialog());
  themeIs(lightColors);
  await press('Sao lưu & khôi phục');
  pickBackupJsonFile.mockResolvedValueOnce({ name, content });
  await press('Chọn file để khôi phục');
  expect(text('Khôi phục dữ liệu?', dialog())).toBeDefined();
  await press('Khôi phục', dialog());
  expect(alert().textContent).toMatch(/^Đã khôi phục /);
  expect(await getSettings()).toMatchObject({ reminderTime: '22:30', budgetMode: 'MONTHLY_ONLY', themeMode: 'DARK' });
  themeIs(darkColors);
  await press('Quay lại');
  expect(button('Tối').getAttribute('aria-pressed')).toBe('true');
  expect(button(monthlyOption).getAttribute('aria-pressed')).toBe('true');
  expect(text(reminderCopy('22:30'))).toBeDefined();
  expect(scheduledDates()).toEqual(Array.from({ length: 7 }, (_, i) => new Date(2026, 11, 5 + i, 22, 30)));
});

test('AC1–AC3: xoá toàn bộ dữ liệu trả về 21:00, DAILY_ALLOWANCE và SYSTEM', async () => {
  await updateSettings({ reminderTime: '22:30', budgetMode: 'MONTHLY_ONLY', themeMode: 'DARK' });
  await systemScheme('dark');
  await mount('/settings');
  await press('Xoá toàn bộ dữ liệu');
  const input = screen().querySelector('input');
  expect(button('Xoá toàn bộ dữ liệu').disabled).toBe(true);
  await act(async () => {
    input.value = 'XOÁ';
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
  await press('Xoá toàn bộ dữ liệu');
  expect(screen().dataset.path).toBe('/onboarding');
  expect(await getSettings()).toMatchObject({
    reminderEnabled: false, reminderTime: '21:00', budgetMode: 'DAILY_ALLOWANCE', themeMode: 'SYSTEM', onboardingDoneAt: null,
  });
  expect(scheduled).toEqual([]);
  expect(container.querySelector('[data-stack]').style.backgroundColor).toBe(cssColor(darkColors.bgPage));
  await systemScheme('light');
  expect(container.querySelector('[data-stack]').style.backgroundColor).toBe(cssColor(lightColors.bgPage));
  await act(async () => getTestRouter().push('/settings'));
  expect(button('Hệ thống').getAttribute('aria-pressed')).toBe('true');
  expect(button('Hạn mức ngày').getAttribute('aria-pressed')).toBe('true');
  expect(text(reminderCopy('21:00'))).toBeDefined();
  expect(button('Giờ nhắc')).toBeNull();
});
