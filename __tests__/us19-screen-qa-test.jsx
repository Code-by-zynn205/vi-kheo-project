import { JSDOM } from 'jsdom';
import { act } from 'react';
import { AppState } from 'react-native';
import Constants from 'expo-constants';
import { setInitialRoute } from 'expo-router';
import RootLayout from '@/app/_layout';
import { ensureAppMeta } from '@/storage/appMeta';
import { openAppDb } from '@/storage/openAppDb';
import { getSettings } from '@/storage/settings';
import { listEntryDates, listTransactions } from '@/storage/transactions';
import { colors } from '@/theme/colors';

// Chạy screen, route, bootstrap và hook thật, rồi thay phần native bằng DOM như US01 QA.
jest.mock('react-native', () => {
  function hostStyle(style) {
    const flat = [style].flat(Infinity).filter(Boolean);
    const combined = Object.assign({}, ...flat);
    const properties = [
      'backgroundColor', 'borderRadius', 'color', 'flex', 'flexDirection',
      'fontSize', 'height', 'marginRight', 'minHeight', 'minWidth', 'width',
    ];
    return Object.fromEntries(properties.map((key) => [key, combined[key]]));
  }

  return {
    AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
    Linking: { openSettings: jest.fn().mockResolvedValue(undefined) },
    Modal: ({ visible, children }) => visible ? <div role="dialog">{children}</div> : null,
    StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
    View: ({ accessibilityLabel, children, style }) => (
      <div aria-label={accessibilityLabel} style={hostStyle(style)}>{children}</div>
    ),
    ScrollView: ({ children }) => <div>{children}</div>,
    Text: ({ accessibilityRole, children, style }) => (
      <span role={accessibilityRole === 'header' ? 'heading' : undefined} style={hostStyle(style)}>{children}</span>
    ),
    Pressable: ({ accessibilityLabel, accessibilityRole, children, disabled, onPress, style }) => (
      <button
        aria-label={accessibilityLabel}
        role={accessibilityRole}
        disabled={disabled}
        onClick={onPress}
        style={hostStyle(typeof style === 'function' ? style({ pressed: false }) : style)}
      >
        {children}
      </button>
    ),
    FlatList: ({ data, keyExtractor, ListHeaderComponent, renderItem }) => (
      <div>
        {ListHeaderComponent}
        {data.map((item) => <div key={keyExtractor(item)}>{renderItem({ item })}</div>)}
      </div>
    ),
  };
});

jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }) => <div>{children}</div> }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '2.3.4' } } }));
jest.mock('@/reminder/scheduler', () => ({
  getReminderPermissionStatus: jest.fn().mockResolvedValue('undetermined'),
  syncReminders: jest.fn().mockResolvedValue(undefined),
  subscribeReminderTap: jest.fn(() => () => {}),
}));
jest.mock('expo-router', () => {
  const { createContext, useContext, useEffect, useMemo, useState } = jest.requireActual('react');
  const RouterContext = createContext(null);
  let initialRoute = '/';

  function Stack({ children }) {
    const [history, setHistory] = useState(() => [initialRoute]);
    const router = useMemo(() => ({
      push: (path) => setHistory((previous) => [...previous, path]),
      back: () => setHistory((previous) => previous.length > 1 ? previous.slice(0, -1) : previous),
    }), []);
    const path = history.at(-1);
    const name = path === '/' ? '(tabs)' : path.slice(1);
    if (!children.some((screen) => screen.props.name === name)) throw new Error(`Chưa đăng ký route ${name}`);

    const routes = {
      '/': jest.requireActual('@/screens/HomeScreen').HomeScreen,
      '/settings': jest.requireActual('@/app/settings').default,
      '/trial-info': jest.requireActual('@/app/trial-info').default,
    };
    const Screen = routes[path];
    return <RouterContext.Provider value={router}><Screen /></RouterContext.Provider>;
  }

  Stack.Screen = () => null;
  return {
    Stack,
    setInitialRoute: (path) => { initialRoute = path; },
    useRouter: () => useContext(RouterContext),
    useLocalSearchParams: () => ({}),
    useFocusEffect: (callback) => useEffect(callback, [callback]),
  };
});

jest.mock('@/storage/appMeta', () => ({ ensureAppMeta: jest.fn() }));
jest.mock('@/storage/db', () => ({ initStorage: jest.fn() }));
jest.mock('@/storage/openAppDb', () => ({ openAppDb: jest.fn() }));
jest.mock('@/storage/settings', () => ({ getSettings: jest.fn() }));
jest.mock('@/storage/transactions', () => ({ listEntryDates: jest.fn(), listTransactions: jest.fn() }));

const firstDay = '2026-12-04';
const seventhDay = '2026-12-10';
const t1Dates = [firstDay, '2026-12-05', '2026-12-06', '2026-12-08', seventhDay];
const trialTitle = 'Thông tin dùng thử';
const readError = 'Không tải được dữ liệu. Thử mở lại app.';
const privacyNote = 'Màn này không hiện số tiền. Khi nhóm hỏi, bạn chỉ cần chụp màn hình này gửi lại.';
let dom;
let createRoot;
let container;
let root;

beforeAll(() => {
  dom = new JSDOM();
  globalThis.document = dom.window.document;
  ({ createRoot } = jest.requireActual('react-dom/client'));
});

afterAll(() => {
  dom.window.close();
  delete globalThis.document;
});

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 10, 9));
  setInitialRoute('/');
  Constants.expoConfig = { version: '2.3.4' };
  openAppDb.mockReset().mockResolvedValue({});
  getSettings.mockReset().mockResolvedValue({ onboardingDoneAt: '2026-12-04T02:00:00.000Z' });
  ensureAppMeta.mockReset().mockResolvedValue({ firstOpenDate: firstDay, installId: 'private-install-id', schemaVersion: 1 });
  listEntryDates.mockReset().mockResolvedValue(t1Dates);
  listTransactions.mockReset().mockResolvedValue([]);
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
});

async function render(path = '/') {
  setInitialRoute(path);
  await act(async () => root.render(<RootLayout />));
}

function button(label) {
  const match = container.querySelector(`button[aria-label="${label}"]`);
  if (!match) throw new Error(`Không tìm thấy nút ${label}`);
  return match;
}

async function press(label) {
  await act(async () => button(label).click());
}

function textSpans() {
  return Array.from(container.querySelectorAll('span'), (element) => element.textContent);
}

function expectInfoRow(label, value) {
  const labelElement = [...container.querySelectorAll('span')].find((element) => element.textContent === label);
  expect(labelElement?.nextElementSibling?.textContent).toBe(value);
}

function cssColor(token) {
  const swatch = document.createElement('div');
  swatch.style.backgroundColor = token;
  return swatch.style.backgroundColor;
}

test('AC1 / AC8: Home → Cài đặt → Thông tin dùng thử → Cài đặt → Home', async () => {
  await render();
  const settings = button('Cài đặt');
  expect(settings.parentElement.style.flexDirection).toBe('row');
  expect(settings.parentElement.textContent).toBe('Hôm nayThứ Năm, 10/12');
  expect(settings.parentElement.lastElementChild).toBe(settings);
  expect(settings.previousElementSibling.style.flex).toBeTruthy();
  expect(settings.style.width).toBe('48px');
  expect(settings.style.height).toBe('48px');
  expect(360 - parseFloat(settings.style.width) - parseFloat(settings.style.marginRight)).toBe(308);

  await press('Cài đặt');

  expect(textSpans()).toEqual([
    'Cài đặt',
    'Nhắc nhở',
    'Nhắc ghi chép mỗi tối',
    'Khoảng 21:00, chỉ nhắc khi hôm nay bạn chưa ghi khoản nào',
    'Hiển thị & Ngân sách',
    'Chế độ ngân sách',
    'Hạn mức ngày',
    'Chỉ xem ngân sách tháng',
    'Giao diện',
    'Hệ thống',
    'Sáng',
    'Tối',
    'Về dữ liệu',
    'Dữ liệu chỉ lưu trên điện thoại này. Gỡ app sẽ mất toàn bộ dữ liệu.',
    'Tiện ích mở rộng',
    'Ví của tôi',
    'Chia tiền nhóm',
    'Vay mượn bạn bè',
    'Khác',
    trialTitle,
    'Quyền riêng tư',
    'Giới thiệu',
    'Sao lưu & khôi phục',
    'Xoá toàn bộ dữ liệu',
    'Phiên bản 2.3.4',
  ]);
  expect([...container.querySelectorAll('button:not([role="switch"])')].map((element) => element.getAttribute('aria-label')))
    .toEqual([
      'Quay lại', 'Hạn mức ngày', 'Chỉ xem ngân sách tháng', 'Hệ thống', 'Sáng', 'Tối',
      'Ví của tôi', 'Chia tiền nhóm', 'Vay mượn bạn bè', trialTitle, 'Quyền riêng tư', 'Giới thiệu',
      'Sao lưu & khôi phục', 'Xoá toàn bộ dữ liệu',
    ]);
  expect(button(trialTitle).style.minHeight).toBe('48px');
  expect(button('Quay lại').style.width).toBe('48px');
  expect(button('Quay lại').style.height).toBe('48px');
  const version = [...container.querySelectorAll('span')].at(-1);
  expect(version.style.fontSize).toBe('12px');
  expect(version.style.color).toBe(cssColor(colors.textSecondary));

  await press(trialTitle);
  expect(container.querySelector('[role=heading]').textContent).toBe(trialTitle);
  await press('Quay lại');
  expect(container.querySelector('[role=heading]').textContent).toBe('Cài đặt');
  await press('Quay lại');
  expect(container.querySelector('[role=heading]').textContent).toBe('Hôm nay');
});

test('AC1: hiện phiên bản mặc định khi thiếu cấu hình Expo', async () => {
  Constants.expoConfig = null;
  await render('/settings');

  expect(textSpans()).toContain('Phiên bản 1.0.0');
});

test('T1 / AC2–AC4: đúng chữ, ngày và đủ bảy chấm 32px theo thứ tự', async () => {
  await render('/trial-info');

  expect(textSpans().slice(0, 4)).toEqual([trialTitle, 'Bạn đã dùng Ví Khéo 7 ngày', '5/7 ngày', 'có ghi ít nhất 1 khoản']);
  expectInfoRow('Ngày bắt đầu', '04/12/2026');
  expectInfoRow('Ngày thứ 7', '10/12/2026');
  expectInfoRow('Ngày thứ 7 có ghi', 'Có');

  const expectedDays = [
    ['T6', true], ['T7', true], ['CN', true], ['T2', false], ['T3', true], ['T4', false], ['T5', true],
  ];
  const dots = [...container.querySelectorAll('div[aria-label]')];
  expect(dots).toHaveLength(7);
  expectedDays.forEach(([weekday, hasEntry], index) => {
    const dot = dots[index].firstElementChild;
    expect(dots[index].getAttribute('aria-label')).toBe(`${weekday}, ${hasEntry ? 'có ghi' : 'không ghi'}`);
    expect(dot.nextElementSibling.textContent).toBe(weekday);
    expect(dot.style.width).toBe('32px');
    expect(dot.style.height).toBe('32px');
    expect(dot.style.borderRadius).toBe('16px');
    expect(dot.style.backgroundColor).toBe(cssColor(hasEntry ? colors.success : colors.border));
  });
});

test('T3 / AC5: ngày thứ ba hiện Chưa tới, các ngày trước khi mở dùng màu border', async () => {
  jest.setSystemTime(new Date(2026, 11, 6, 9));
  listEntryDates.mockResolvedValue([firstDay]);
  await render('/trial-info');

  expect(textSpans()).toContain('1/3 ngày');
  expectInfoRow('Ngày thứ 7 có ghi', 'Chưa tới');
  const days = [...container.querySelectorAll('div[aria-label]')];
  expect(days).toHaveLength(7);
  expect(days.slice(0, 4).map((day) => day.firstElementChild.style.backgroundColor))
    .toEqual(Array(4).fill(cssColor(colors.border)));
});

test('AC7 / BR-126: chỉ đọc ngày, hiện ghi chú chụp màn hình và không gửi dữ liệu', async () => {
  const fetch = jest.fn().mockRejectedValue(new Error('Offline'));
  const xhr = jest.fn(() => {
    throw new Error('Offline');
  });
  listTransactions.mockResolvedValue([{ amount: 45678, categoryId: 'an_uong', note: 'Ghi chú riêng' }]);

  const originals = ['fetch', 'XMLHttpRequest'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  // Tránh khởi tạo fetch native từ lazy getter của Jest Expo trong DOM giả lập.
  Object.defineProperty(globalThis, 'fetch', { configurable: true, value: fetch });
  Object.defineProperty(globalThis, 'XMLHttpRequest', { configurable: true, value: xhr });
  try {
    await render('/trial-info');
  } finally {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }

  expect(listEntryDates).toHaveBeenCalledTimes(1);
  expect(listEntryDates).toHaveBeenCalledWith(firstDay, seventhDay);
  expect(listTransactions).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
  expect(xhr).not.toHaveBeenCalled();
  expect(textSpans().at(-1)).toBe(privacyNote);
  expect(container.textContent).not.toMatch(/45678|45[., ]678|an_uong|Ăn uống|Ghi chú riêng|private-install-id/i);
  expect([...container.querySelectorAll('button')].map((element) => element.getAttribute('aria-label'))).toEqual(['Quay lại']);
});

test('lỗi truy vấn ngày hiện đúng lời báo và Thử lại khôi phục T1', async () => {
  listEntryDates.mockRejectedValueOnce(new Error('SQLite read failed'));
  await render('/trial-info');

  expect(textSpans()).toEqual([trialTitle, readError, 'Thử lại']);
  expect(button('Thử lại').style.minHeight).toBe('48px');
  expect(button('Thử lại').style.minWidth).toBe('200px');
  await press('Thử lại');

  expect(listEntryDates.mock.calls).toEqual([[firstDay, seventhDay], [firstDay, seventhDay]]);
  expect(textSpans()).toContain('5/7 ngày');
  expect(textSpans()).not.toContain(readError);
});

test('lỗi mở SQLite lúc khởi động: Thử lại trong Thông tin dùng thử phải mở lại cơ sở dữ liệu', async () => {
  openAppDb.mockRejectedValueOnce(new Error('SQLite open failed'));
  ensureAppMeta.mockImplementation(async () => {
    if (openAppDb.mock.calls.length === 1) throw new Error('Cơ sở dữ liệu chưa được khởi tạo.');
    return { firstOpenDate: firstDay };
  });
  await render();
  await press('Cài đặt');
  await press(trialTitle);
  expect(textSpans()).toContain(readError);

  await press('Thử lại');

  expect(openAppDb).toHaveBeenCalledTimes(2);
});

test('qua nửa đêm: ẩn thống kê đang hiện tới khi có dữ liệu ngày mới', async () => {
  jest.setSystemTime(new Date(2026, 11, 9, 23, 59, 59));
  let finishNew;
  listEntryDates
    .mockResolvedValueOnce([firstDay])
    .mockImplementationOnce(() => new Promise((resolve) => { finishNew = resolve; }));
  await render('/trial-info');
  expect(textSpans()).toContain('1/6 ngày');

  await act(async () => jest.advanceTimersByTime(1100));
  expect(listEntryDates).toHaveBeenLastCalledWith(firstDay, seventhDay);
  expect(textSpans()).toEqual([trialTitle]);

  await act(async () => finishNew(t1Dates));
  expect(textSpans()).toContain('5/7 ngày');
});

test('qua nửa đêm: bỏ kết quả đang chờ của ngày cũ kể cả khi nó trả về sau ngày mới', async () => {
  jest.setSystemTime(new Date(2026, 11, 9, 23, 59, 59));
  let finishOld;
  listEntryDates.mockImplementationOnce(() => new Promise((resolve) => { finishOld = resolve; }));
  await render('/trial-info');
  expect(listEntryDates).toHaveBeenLastCalledWith(firstDay, '2026-12-09');

  await act(async () => jest.advanceTimersByTime(1100));
  expect(listEntryDates).toHaveBeenLastCalledWith(firstDay, seventhDay);
  expect(textSpans()).toContain('5/7 ngày');

  await act(async () => finishOld([firstDay]));
  expect(textSpans()).toContain('5/7 ngày');
  expect(textSpans()).not.toContain('1/6 ngày');
});

test('đổi ngày A → B → A: chờ lần đọc mới thay vì hiện lại thống kê A đã lưu', async () => {
  jest.setSystemTime(new Date(2026, 11, 9, 23, 59, 59));
  let finishLaterDay;
  let finishReturnedDay;
  listEntryDates
    .mockResolvedValueOnce([firstDay])
    .mockImplementationOnce(() => new Promise((resolve) => { finishLaterDay = resolve; }))
    .mockImplementationOnce(() => new Promise((resolve) => { finishReturnedDay = resolve; }));
  await render('/trial-info');
  expect(textSpans()).toContain('1/6 ngày');

  await act(async () => jest.advanceTimersByTime(1100));
  expect(textSpans()).toEqual([trialTitle]);

  const [, onAppStateChange] = AppState.addEventListener.mock.lastCall;
  await act(async () => {
    jest.setSystemTime(new Date(2026, 11, 9, 12));
    onAppStateChange('active');
  });
  expect(listEntryDates.mock.calls).toEqual([[firstDay, '2026-12-09'], [firstDay, seventhDay], [firstDay, '2026-12-09']]);
  expect(textSpans()).toEqual([trialTitle]);

  await act(async () => finishReturnedDay([firstDay, '2026-12-09']));
  expect(textSpans()).toContain('2/6 ngày');
  await act(async () => finishLaterDay(t1Dates));
  expect(textSpans()).toContain('2/6 ngày');
});
