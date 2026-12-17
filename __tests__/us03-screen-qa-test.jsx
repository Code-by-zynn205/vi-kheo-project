import { JSDOM } from 'jsdom';
import { act } from 'react';
import { getTestNavigation, TestNavigation } from 'expo-router';
import { AppState, FlatList, Pressable } from 'react-native';
import RootLayout from '@/app/_layout';
import { HomeScreen } from '@/screens/HomeScreen';
import { ensureAppMeta } from '@/storage/appMeta';
import { getBudget } from '@/storage/budgets';
import { openAppDb } from '@/storage/openAppDb';
import { getSettings, updateSettings } from '@/storage/settings';
import { listTransactions } from '@/storage/transactions';
import { colors } from '@/theme/colors';
import { lightSurfaces } from '@/theme/surfaces';
import { makeTestDb } from './helpers/sqljsDb';

// Chạy màn hình, hook và lưu Settings thật. Thay phần trình bày, sự kiện và điều hướng native bằng DOM.
jest.mock('react-native', () => {
  const { useImperativeHandle } = jest.requireActual('react');
  const styleKeys = ['backgroundColor', 'color', 'height', 'minHeight', 'minWidth', 'width'];
  const hostStyle = (style) => {
    const flat = Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
    return Object.fromEntries(styleKeys.map((key) => [key, flat[key]]));
  };
  const scrollToIndex = jest.fn();
  return {
    AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
    StyleSheet: { create: (styles) => styles },
    useWindowDimensions: () => ({ width: 360 }),
    View: ({ children, style, accessibilityLabel, accessibilityRole, accessibilityValue }) => (
      <div
        style={hostStyle(style)}
        aria-label={accessibilityLabel}
        role={accessibilityRole}
        aria-valuenow={accessibilityValue?.now}
      >
        {children}
      </div>
    ),
    Text: ({ children, style }) => <span style={hostStyle(style)}>{children}</span>,
    Pressable: jest.fn(({ onPress, disabled, accessibilityLabel, style, children }) => (
      <button
        onClick={onPress}
        disabled={disabled}
        aria-label={accessibilityLabel}
        style={hostStyle(typeof style === 'function' ? style({ pressed: false }) : style)}
      >
        {children}
      </button>
    )),
    ScrollView: ({ children }) => <div>{children}</div>,
    FlatList: jest.fn(({ ref, data, renderItem, keyExtractor, ListHeaderComponent }) => {
      useImperativeHandle(ref, () => ({ scrollToIndex }), []);
      return (
        <div>
          {ListHeaderComponent}
          {data.map((item, index) => <div key={keyExtractor(item)}>{renderItem({ item, index })}</div>)}
        </div>
      );
    }),
    scrollToIndex,
  };
});

jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }) => <div>{children}</div> }));
jest.mock('@/reminder/scheduler', () => ({
  syncReminders: jest.fn().mockResolvedValue(undefined),
  subscribeReminderTap: jest.fn(() => () => {}),
}));

jest.mock('expo-router', () => {
  const { createContext, useContext, useEffect, useRef, useState } = jest.requireActual('react');
  const NavigationContext = createContext(null);
  let navigation;

  function TestNavigation({ children }) {
    const [history, setHistory] = useState(['/']);
    const actions = useRef(null);
    if (!actions.current) {
      actions.current = {
        push: jest.fn((path) => setHistory((previous) => [...previous, path])),
        replace: jest.fn((path) => setHistory((previous) => [...previous.slice(0, -1), path])),
        back: () => setHistory((previous) => previous.length > 1 ? previous.slice(0, -1) : previous),
      };
    }
    navigation = actions.current;
    const path = history.at(-1);
    // Tạo router mới khi route đổi để effect ở RootLayout chạy lại và thực sự kiểm redirect một lần.
    return <NavigationContext.Provider value={{ path, router: { ...navigation } }}>{children}</NavigationContext.Provider>;
  }

  function Stack({ children }) {
    const { path } = useContext(NavigationContext);
    const name = path === '/' ? '(tabs)' : path.slice(1);
    if (!children.some((screen) => screen.props.name === name)) throw new Error(`Chưa đăng ký route ${name}`);
    const routes = {
      '/': () => jest.requireActual('@/app/(tabs)/index').default,
      '/onboarding': () => jest.requireActual('@/app/onboarding').default,
      '/onboarding-budget': () => jest.requireActual('@/app/onboarding-budget').default,
    };
    const Screen = routes[path]();
    return <main data-path={path}><Screen /></main>;
  }

  Stack.Screen = () => null;
  return {
    Stack,
    TestNavigation,
    getTestNavigation: () => navigation,
    useRouter: () => useContext(NavigationContext).router,
    useLocalSearchParams: () => ({}),
    useFocusEffect: (callback) => useEffect(callback, [callback]),
  };
});

jest.mock('@/storage/openAppDb', () => ({ openAppDb: jest.fn() }));
jest.mock('@/storage/appMeta', () => ({ ensureAppMeta: jest.fn() }));
jest.mock('@/storage/budgets', () => ({ getBudget: jest.fn() }));
jest.mock('@/storage/transactions', () => ({ listTransactions: jest.fn() }));
jest.mock('@/storage/settings', () => {
  const storage = jest.requireActual('@/storage/settings');
  return { getSettings: jest.fn(storage.getSettings), updateSettings: jest.fn(storage.updateSettings) };
});

const heroLabel = 'Hôm nay còn được tiêu';
const noBudget = 'Đặt ngân sách để biết hôm nay được tiêu bao nhiêu';
const warning = 'Sắp chạm hạn mức hôm nay';
const over = 'Đã vượt 15.000đ';
const exhausted = 'Đã dùng hết ngân sách tháng';
const skipLabel = 'Bỏ qua';
const saveError = 'Chưa lưu được. Thử lại.';
const today = '2026-11-16';
const yesterday = '2026-11-15';
const pages = [
  ['Ghi một khoản chi trong 5 giây', 'Mở app, gõ số tiền, bấm Lưu. Danh mục Ăn uống được chọn sẵn.', 'bolt'],
  ['Luôn biết hôm nay còn được tiêu bao nhiêu',
    'Ví Khéo chia ngân sách tháng thành hạn mức mỗi ngày và tự tính lại sau mỗi khoản chi.', 'target'],
  ['Dữ liệu chỉ nằm trên điện thoại của bạn', 'Không đăng nhập, không quảng cáo. Gỡ app sẽ mất dữ liệu.', 'lock'],
];

let dom;
let createRoot;
let container;
let root;
let db;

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
  db = await makeTestDb();
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 10, 16, 9));
  openAppDb.mockReset().mockResolvedValue(db);
  getBudget.mockReset().mockResolvedValue(null);
  listTransactions.mockReset().mockResolvedValue([]);
  container = document.createElement('div');
  container.style.width = '360px';
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  db.close();
  jest.useRealTimers();
});

function deferred() {
  let resolve;
  const promise = new Promise((finish) => { resolve = finish; });
  return { promise, resolve };
}

function entry(note, date, amount, type = 'EXPENSE', time = '02:00') {
  const timestamp = `${date}T${time}:00.000Z`;
  return {
    id: note, note, date, amount, type, categoryId: type === 'EXPENSE' ? 'an_uong' : null,
    createdAt: timestamp, updatedAt: timestamp, deletedAt: null,
  };
}

const text = (copy) => [...container.querySelectorAll('span')].find((node) => node.textContent === copy);
const button = (label) => container.querySelector(`button[aria-label="${label}"]`);
const path = () => container.querySelector('main')?.dataset.path;
const progress = () => container.querySelector('[role="progressbar"]');
const cssColor = (token) => {
  const node = document.createElement('span');
  node.style.color = token;
  return node.style.color;
};

async function renderApp() {
  await act(async () => root.render(<TestNavigation><RootLayout /></TestNavigation>));
}

async function renderHome() {
  await act(async () => root.render(<TestNavigation><HomeScreen /></TestNavigation>));
}

async function press(label) {
  const control = button(label);
  expect(control).not.toBeNull();
  await act(async () => control.click());
}

function expectProgress(percent, fill, label, labelColor = lightSurfaces.onHeroMuted) {
  const bar = progress();
  expect(bar).not.toBeNull();
  const clamped = Math.min(percent, 100);
  expect(bar.getAttribute('aria-valuenow')).toBe(String(clamped));
  expect(bar.style.backgroundColor).toBe(cssColor(lightSurfaces.heroTrack));
  expect(bar.firstElementChild.style.width).toBe(`${clamped}%`);
  expect(bar.firstElementChild.style.backgroundColor).toBe(cssColor(fill));
  expect(text(label)?.style.color).toBe(cssColor(labelColor));
}

function expectDots(current) {
  const dots = container.querySelector(`[aria-label="Trang ${current + 1} trên 3"]`);
  expect(dots).not.toBeNull();
  expect([...dots.children].map((node) => node.style.backgroundColor))
    .toEqual([0, 1, 2].map((index) => cssColor(index === current ? colors.primary : colors.border)));
}

async function swipeTo(page) {
  const [list] = FlatList.mock.lastCall;
  await act(async () => list.onMomentumScrollEnd({ nativeEvent: { contentOffset: { x: 360 * page } } }));
}

test('Home NO_BUDGET: có lời mời đặt ngân sách, ẩn Hero và thanh %', async () => {
  await renderHome();
  expect(text(noBudget)).toBeDefined();
  expect(text(heroLabel)).toBeUndefined();
  expect(progress()).toBeNull();
  const set = button('Đặt ngân sách tháng');
  expect(set).not.toBeNull();
  expect(parseInt(set.style.minHeight, 10)).toBeGreaterThanOrEqual(48);
  expect(parseInt(set.style.minWidth, 10)).toBeGreaterThanOrEqual(48);
  await press('Đặt ngân sách tháng');
  expect(getTestNavigation().push).toHaveBeenCalledWith({ pathname: '/budget', params: { from: 'home' } });
});

test.each([
  ['SAFE', 1_800_000, 47_000, '33.000đ', lightSurfaces.onHero, null, lightSurfaces.heroProgressFill, 62, '1.847.000đ'],
  ['WARNING', 1_800_000, 60_000, '20.000đ', lightSurfaces.onHero, warning, lightSurfaces.heroProgressFill, 62, '1.860.000đ'],
  ['OVER', 1_800_000, 95_000, '−15.000đ', lightSurfaces.onHero, over, lightSurfaces.heroProgressFill, 63, '1.895.000đ'],
  ['OUT_OF_BUDGET', 3_000_000, 0, '0đ', lightSurfaces.onHero, exhausted, lightSurfaces.heroProgressFill, 100, '3.000.000đ'],
])('Home %s: hiện số, màu token và dòng phụ chính xác', async (
  heroStatus, past, spent, hero, heroColor, sub, fillColor, percent, used,
) => {
  getBudget.mockResolvedValue({ amount: 3_000_000 });
  listTransactions.mockResolvedValue([
    entry('Khoản cũ', yesterday, past),
    ...(spent ? [entry('Khoản mới', today, spent)] : []),
  ]);
  await renderHome();
  const labelNode = text(heroLabel);
  expect(labelNode).toBeDefined();
  expect(labelNode.parentElement.style.backgroundColor).toBe(cssColor(lightSurfaces.hero[heroStatus].base));
  expect(text(hero)?.style.color).toBe(cssColor(heroColor));
  for (const copy of [warning, over, exhausted]) expect(Boolean(text(copy))).toBe(copy === sub);
  expectProgress(percent, fillColor, `Ngân sách tháng đã dùng ${percent}% (${used} / 3.000.000đ)`);
  expect(text('Khoản cũ')).toBeUndefined();
  expect(Boolean(text('Khoản mới'))).toBe(spent > 0);
});

test('AC9: lấy đủ tháng, cộng thu vào mẫu số và danh sách chỉ hiện hôm nay theo thứ tự mới nhất', async () => {
  getBudget.mockResolvedValue({ amount: 2_500_000 });
  listTransactions.mockResolvedValue([
    entry('Hôm nay sớm', '2026-11-20', 17_000),
    entry('Khoản chi hôm qua', '2026-11-19', 1_530_000),
    entry('Hôm nay muộn', '2026-11-20', 30_000, 'EXPENSE', '03:00'),
    entry('Thu cuối tháng', '2026-11-30', 500_000, 'INCOME'),
  ]);
  jest.setSystemTime(new Date(2026, 10, 20, 9));
  await renderHome();
  expect(getBudget).toHaveBeenCalledWith('2026-11');
  expect(listTransactions).toHaveBeenCalledWith('2026-11-01', '2026-11-30');
  expect(text('86.000đ')?.style.color).toBe(cssColor(lightSurfaces.onHero));
  expect(text('Chi tiêu hôm nay')).toBeDefined();
  expect(text('−47.000đ')).toBeDefined();
  expect(text('Khoản chi hôm qua')).toBeUndefined();
  expect(text('Thu cuối tháng')).toBeUndefined();
  const todayRows = [...container.querySelectorAll('button[aria-label]')]
    .map((node) => node.getAttribute('aria-label'))
    .filter((label) => label.startsWith('Hôm nay '));
  expect(todayRows).toEqual(['Hôm nay muộn, 10:00, −30.000đ', 'Hôm nay sớm, 09:00, −17.000đ']);
  expectProgress(53, lightSurfaces.heroProgressFill, 'Ngân sách tháng đã dùng 53% (1.577.000đ / 3.000.000đ)');
});

test('AC9: trên 100% giữ số thật, thanh đầy màu nhấn Hero và chữ heroOverFill ngay cả khi Hero an toàn', async () => {
  getBudget.mockResolvedValue({ amount: 3_000_000 });
  listTransactions.mockResolvedValue([entry('Khoản sau hôm nay', '2026-11-30', 3_600_000)]);
  await renderHome();
  expect(text('200.000đ')?.style.color).toBe(cssColor(lightSurfaces.onHero));
  expectProgress(120, lightSurfaces.heroOverFill, 'Ngân sách tháng đã dùng 120% (3.600.000đ / 3.000.000đ)', lightSurfaces.heroOverFill);
});

test('AC7: nửa đêm ẩn dữ liệu ngày cũ trong khi đọc lại, sau đó tính lại hạn mức', async () => {
  const late = entry('Khoản lúc 23:59', '2026-11-01', 47_000, 'EXPENSE', '16:59');
  const reading = deferred();
  jest.setSystemTime(new Date(2026, 10, 1, 23, 59, 59));
  getBudget.mockResolvedValue({ amount: 3_000_000 });
  listTransactions.mockResolvedValueOnce([late]).mockReturnValueOnce(reading.promise);
  await renderHome();
  expect(text('53.000đ')).toBeDefined();
  expect(text('Khoản lúc 23:59')).toBeDefined();
  await act(async () => jest.advanceTimersByTime(1100));
  expect(text('Thứ Hai, 02/11')).toBeDefined();
  expect(listTransactions).toHaveBeenCalledTimes(2);
  expect(text(heroLabel)).toBeUndefined();
  expect(progress()).toBeNull();
  expect(text('Khoản lúc 23:59')).toBeUndefined();
  await act(async () => reading.resolve([late]));
  expect(text('101.000đ')).toBeDefined();
  expect(text('Khoản lúc 23:59')).toBeUndefined();
  expectProgress(2, lightSurfaces.heroProgressFill, 'Ngân sách tháng đã dùng 2% (47.000đ / 3.000.000đ)');
});

async function setActiveTime(date) {
  const [, onAppState] = AppState.addEventListener.mock.lastCall;
  jest.setSystemTime(date);
  await act(async () => onAppState('active'));
}

test('AC7 ABA: lần đọc từ ngày A cũ hoàn tất sau A mới không được thay thế allowance, progress và danh sách', async () => {
  const oldRead = deferred();
  const nextRead = deferred();
  getBudget.mockResolvedValue({ amount: 3_000_000 });
  listTransactions.mockReturnValueOnce(oldRead.promise).mockReturnValueOnce(nextRead.promise)
    .mockResolvedValueOnce([entry('A mới', today, 30_000)]);
  await renderHome();
  await setActiveTime(new Date(2026, 10, 17, 9));
  await setActiveTime(new Date(2026, 10, 16, 9));
  expect(listTransactions).toHaveBeenCalledTimes(3);
  expect(text('170.000đ')).toBeDefined();
  await act(async () => {
    nextRead.resolve([entry('B cũ', '2026-11-17', 60_000)]);
    oldRead.resolve([entry('A cũ', today, 90_000)]);
  });
  expect(text('A mới')).toBeDefined();
  expect(text('A cũ')).toBeUndefined();
  expect(text('B cũ')).toBeUndefined();
  expect(text('170.000đ')).toBeDefined();
  expectProgress(1, lightSurfaces.heroProgressFill, 'Ngân sách tháng đã dùng 1% (30.000đ / 3.000.000đ)');
});

test('AC7 ABA: dữ liệu cũ đã hiện ở A không được hiện lại trong khi lần đọc A mới còn chờ', async () => {
  const secondA = deferred();
  getBudget.mockResolvedValue({ amount: 3_000_000 });
  listTransactions.mockResolvedValueOnce([entry('A cũ đã hiển thị', today, 90_000)])
    .mockReturnValueOnce(deferred().promise)
    .mockReturnValueOnce(secondA.promise);
  await renderHome();
  expect(text('A cũ đã hiển thị')).toBeDefined();
  await setActiveTime(new Date(2026, 10, 17, 9));
  expect(text('A cũ đã hiển thị')).toBeUndefined();
  await setActiveTime(new Date(2026, 10, 16, 9));
  expect(listTransactions).toHaveBeenCalledTimes(3);
  expect(text('A cũ đã hiển thị')).toBeUndefined();
  expect(progress()).toBeNull();
  await act(async () => secondA.resolve([entry('A mới', today, 30_000)]));
  expect(text('A mới')).toBeDefined();
  expect(text('170.000đ')).toBeDefined();
});

test('AC11: bootstrap chờ Settings, vào onboarding một lần, ba trang đúng chữ và sang màn ngân sách', async () => {
  const reading = deferred();
  getSettings.mockReturnValueOnce(reading.promise);
  await renderApp();
  expect(text('Ví Khéo')).toBeDefined();
  expect(path()).toBeUndefined();
  expect(getSettings).toHaveBeenCalledTimes(1);
  expect(getTestNavigation().replace).not.toHaveBeenCalled();
  await act(async () => reading.resolve({ onboardingDoneAt: null }));
  expect(path()).toBe('/onboarding');
  expect(openAppDb).toHaveBeenCalledTimes(1);
  expect(ensureAppMeta).toHaveBeenCalledWith(today);
  expect(getSettings).toHaveBeenCalledTimes(3); // Bootstrap, Home lấy focus trước redirect, ThemeProvider.
  expect(getTestNavigation().replace.mock.calls).toEqual([['/onboarding']]);
  const [list] = FlatList.mock.lastCall;
  expect(list.horizontal).toBe(true);
  expect(list.pagingEnabled).toBe(true);
  expect(list.data.map((page) => page.icon)).toEqual(pages.map((page) => page[2]));
  expect(list.getItemLayout(list.data, 2)).toEqual({ length: 360, offset: 720, index: 2 });
  for (const [title, description] of pages) {
    expect(text(title)).toBeDefined();
    expect(text(description)).toBeDefined();
    const icon = text(title).previousElementSibling.firstElementChild;
    expect(icon.style.width).toBe('80px');
    expect(icon.style.height).toBe('80px');
    expect(icon.childElementCount).toBeGreaterThan(0);
    for (const shape of icon.children) {
      expect(shape.tagName).toBe('DIV');
    }
  }
  expectDots(0);
  const primary = button('Tiếp tục');
  expect(parseInt(primary.style.minWidth, 10)).toBeGreaterThanOrEqual(48);
  expect(parseInt(primary.style.minHeight, 10)).toBeGreaterThanOrEqual(48);
  await press('Tiếp tục');
  expect(jest.requireMock('react-native').scrollToIndex).toHaveBeenLastCalledWith({ index: 1, animated: true });
  expectDots(1);
  await swipeTo(0);
  expectDots(0);
  await swipeTo(1);
  await press('Tiếp tục');
  expect(jest.requireMock('react-native').scrollToIndex).toHaveBeenLastCalledWith({ index: 2, animated: true });
  expectDots(2);
  await press('Bắt đầu');
  expect(getTestNavigation().replace).toHaveBeenCalledWith('/onboarding-budget');
  expect(path()).toBe('/onboarding-budget');
  expect(text('Tháng này bạn có bao nhiêu để chi tiêu?')).toBeDefined();
  await press('Để sau');
  expect(path()).toBe('/');
  expect(text(noBudget)).toBeDefined();
  expect(getTestNavigation().replace.mock.calls).toEqual([['/onboarding'], ['/onboarding-budget'], ['/']]);
  expect(openAppDb).toHaveBeenCalledTimes(1);
  expect(getSettings).toHaveBeenCalledTimes(4); // Home lấy focus sau khi hoàn tất onboarding.
});

test('BR-120: Back trên Home sau khi hoàn tất bước ngân sách không được mở lại onboarding', async () => {
  await renderApp();
  await swipeTo(2);
  await press('Bắt đầu');
  await press('Để sau');
  expect(path()).toBe('/');
  expect(await jest.requireActual('@/storage/settings').getSettings())
    .toMatchObject({ onboardingDoneAt: '2026-11-16T02:00:00.000Z' });
  await act(async () => getTestNavigation().back());
  expect(path()).not.toBe('/onboarding');
  expect(button(skipLabel)).toBeNull();
});

test.each([0, 1, 2])('AC12: bỏ qua ở trang %i lưu thời điểm rồi thay route bằng Home NO_BUDGET', async (page) => {
  await renderApp();
  expect(path()).toBe('/onboarding');
  await swipeTo(page);
  expectDots(page);
  const skip = button(skipLabel);
  expect(parseInt(skip.style.minWidth, 10)).toBeGreaterThanOrEqual(48);
  expect(parseInt(skip.style.minHeight, 10)).toBeGreaterThanOrEqual(48);
  expect(text(skipLabel)?.style.color).toBe(cssColor(colors.textSecondary));
  await press(skipLabel);
  const patch = { onboardingDoneAt: '2026-11-16T02:00:00.000Z' };
  expect(updateSettings).toHaveBeenCalledTimes(1);
  expect(updateSettings).toHaveBeenCalledWith(patch);
  expect(getTestNavigation().replace.mock.calls).toEqual([['/onboarding'], ['/']]);
  expect(path()).toBe('/');
  expect(text(noBudget)).toBeDefined();
  expect(progress()).toBeNull();
  expect(await jest.requireActual('@/storage/settings').getSettings()).toMatchObject(patch);
});

test('AC12 / Focus 5: lần gọi đúp khi đang ghi chỉ lưu một lần, mở app lại đọc Settings từ SQLite', async () => {
  const writing = deferred();
  const actualUpdate = jest.requireActual('@/storage/settings').updateSettings;
  updateSettings.mockImplementationOnce(async (patch) => {
    await writing.promise;
    await actualUpdate(patch);
  });
  await renderApp();
  const skipPress = Pressable.mock.calls.findLast(([props]) => props.accessibilityLabel === skipLabel)[0].onPress;
  await act(async () => {
    void skipPress();
    void skipPress();
  });
  expect(updateSettings).toHaveBeenCalledTimes(1);
  expect(button(skipLabel).disabled).toBe(true);
  expect(path()).toBe('/onboarding');
  expect(getTestNavigation().replace.mock.calls).toEqual([['/onboarding']]);
  await act(async () => writing.resolve());
  expect(path()).toBe('/');
  expect(getSettings).toHaveBeenCalledTimes(4);
  await act(async () => root.unmount());
  root = createRoot(container);
  await renderApp();
  expect(path()).toBe('/');
  expect(text(noBudget)).toBeDefined();
  expect(button(skipLabel)).toBeNull();
  expect(getSettings).toHaveBeenCalledTimes(7); // Mở lại: bootstrap, Home lấy focus, ThemeProvider.
  expect(getTestNavigation().replace).not.toHaveBeenCalled();
});

test('AC12: lỗi ghi hiện snackbar, giữ trang, cho bấm lại và chỉ thay route sau khi ghi thành công', async () => {
  updateSettings.mockRejectedValueOnce(new Error('SQLite bận'));
  await renderApp();
  await swipeTo(1);
  await press(skipLabel);
  expect(getTestNavigation().replace.mock.calls).toEqual([['/onboarding']]);
  expect(path()).toBe('/onboarding');
  expectDots(1);
  expect(container.querySelector('[role="alert"]')?.textContent).toBe(saveError);
  expect(button(skipLabel).disabled).toBe(false);
  await press(skipLabel);
  expect(updateSettings).toHaveBeenCalledTimes(2);
  expect(path()).toBe('/');
  expect(getTestNavigation().replace.mock.calls).toEqual([['/onboarding'], ['/']]);
  expect(text(saveError)).toBeUndefined();
});

test('bootstrap Settings lỗi mở Home, Thử lại đọc thành công bản ghi null và chuyển onboarding đúng một lần', async () => {
  getSettings.mockRejectedValueOnce(new Error('Không đọc được Settings'));
  await renderApp();
  expect(path()).toBe('/');
  expect(text('Không tải được dữ liệu. Thử mở lại app.')).toBeDefined();
  expect(getSettings).toHaveBeenCalledTimes(2); // Bootstrap lỗi, Home lấy focus ở trạng thái lỗi.
  expect(getTestNavigation().replace).not.toHaveBeenCalled();
  await press('Thử lại');
  expect(openAppDb).toHaveBeenCalledTimes(2);
  expect(ensureAppMeta).toHaveBeenCalledTimes(2);
  expect(getSettings).toHaveBeenCalledTimes(5); // Sau thử lại: bootstrap, Home lấy focus, ThemeProvider.
  expect(path()).toBe('/onboarding');
  expect(getTestNavigation().replace.mock.calls).toEqual([['/onboarding']]);
  await press(skipLabel);
  expect(path()).toBe('/');
  expect(getTestNavigation().replace.mock.calls).toEqual([['/onboarding'], ['/']]);
});
