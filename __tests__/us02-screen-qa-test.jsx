import { JSDOM } from 'jsdom';
import { act, useState } from 'react';
import { AppState } from 'react-native';
import { getRoutes } from 'expo-router/build/getRoutes';
import RootLayout from '@/app/_layout';
import { getBudget, getPreviousBudget, saveOnboardingBudget, setBudget } from '@/storage/budgets';
import { updateSettings } from '@/storage/settings';
import { listTransactions } from '@/storage/transactions';

jest.mock('react-native', () => {
  function flatten(style) {
    if (Array.isArray(style)) return Object.assign({}, ...style.filter(Boolean).map(flatten));
    return style || {};
  }

  const View = ({ accessibilityLabel, accessibilityRole, accessibilityLiveRegion, children, style }) => (
    <div
      aria-label={accessibilityLabel}
      aria-live={accessibilityLiveRegion}
      role={accessibilityRole}
      data-padding-x={flatten(style).paddingHorizontal}
      data-gap={flatten(style).gap}
      data-direction={flatten(style).flexDirection}
    >
      {children}
    </div>
  );
  return {
    AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
    StyleSheet: { create: (styles) => styles },
    View,
    ScrollView: View,
    Text: ({ accessibilityRole, accessibilityLiveRegion, children }) => (
      <span role={accessibilityRole} aria-live={accessibilityLiveRegion}>{children}</span>
    ),
    Pressable: ({ onPress, disabled, accessibilityLabel, accessibilityRole, accessibilityState, children, style }) => {
      const resolved = flatten(typeof style === 'function' ? style({ pressed: false }) : style);
      return (
        <button
          onClick={onPress}
          disabled={disabled}
          aria-label={accessibilityLabel}
          aria-disabled={accessibilityState?.disabled}
          role={accessibilityRole}
          data-min-height={resolved.minHeight}
          data-min-width={resolved.minWidth}
          data-flex={resolved.flex}
        >
          {children}
        </button>
      );
    },
    FlatList: ({ data, renderItem, keyExtractor, ListHeaderComponent }) => (
      <div>
        {ListHeaderComponent}
        {data.map((item) => <div key={keyExtractor(item)}>{renderItem({ item })}</div>)}
      </div>
    ),
  };
});

jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }) => <div>{children}</div> }));
jest.mock('@/reminder/scheduler', () => ({
  syncReminders: jest.fn().mockResolvedValue(undefined),
  subscribeReminderTap: jest.fn(() => () => {}),
}));
jest.mock('@/hooks/useAppBootstrap', () => ({ useAppBootstrap: () => ({ status: 'ready', retry: jest.fn() }) }));
jest.mock('@/storage/budgets', () => ({
  getBudget: jest.fn(), getPreviousBudget: jest.fn(), setBudget: jest.fn(), saveOnboardingBudget: jest.fn(),
}));
jest.mock('@/storage/settings', () => ({ updateSettings: jest.fn() }));
jest.mock('@/storage/transactions', () => ({ listTransactions: jest.fn() }));

jest.mock('expo-router', () => {
  const { Children, createContext, useContext, useEffect, useState } = jest.requireActual('react');
  const Location = createContext(null);
  const Route = createContext({ focused: false, params: {} });
  const router = { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), setParams: jest.fn() };
  function Stack({ children }) {
    const { pathname } = useContext(Location);
    const [, ...parts] = pathname.split('/');
    const name = pathname === '/' || pathname === '/budget' ? '(tabs)' : parts.join('/');
    if (!Children.toArray(children).some(({ props }) => props.name === name)) {
      throw new Error(`Route chưa đăng ký trong Stack: ${pathname}`);
    }
    const Screen = mockLoadScreen(name);
    return <Screen />;
  }
  function Tabs({ children }) {
    const { pathname, params } = useContext(Location);
    const screens = Children.toArray(children).map(({ props }) => props);
    const [visited, setVisited] = useState([pathname]);
    useEffect(() => setVisited((paths) => paths.includes(pathname) ? paths : [...paths, pathname]), [pathname]);
    return (
      <>
        {[...new Set([...visited, pathname])].map((path) => {
          const name = path === '/' ? 'index' : path.slice(1);
          const Screen = mockLoadScreen(name, '(tabs)');
          const focused = path === pathname;
          return (
            <Route.Provider key={path} value={{ focused, params: focused ? params : {} }}>
              <main hidden={!focused}><Screen /></main>
            </Route.Provider>
          );
        })}
        <nav>
          {screens.filter(({ options }) => options.href !== null).map(({ name, options }) => (
            <button key={name} role="tab" onClick={() => router.navigate(name === 'index' ? '/' : `/${name}`)}>
              {options.title}
            </button>
          ))}
        </nav>
      </>
    );
  }
  Stack.Screen = Tabs.Screen = () => null;
  return {
    Location, Stack, Tabs,
    useRouter: () => router,
    useLocalSearchParams: () => useContext(Route).params,
    useFocusEffect: (callback) => {
      const { focused } = useContext(Route);
      useEffect(() => focused ? callback() : undefined, [callback, focused]);
    },
  };
});

const { Location, useRouter } = jest.requireMock('expo-router');
const router = useRouter();
const routes = {
  './_layout.tsx': () => require('@/app/_layout'),
  './(tabs)/_layout.tsx': () => require('@/app/(tabs)/_layout'),
  './(tabs)/index.tsx': () => require('@/app/(tabs)/index'),
  './(tabs)/budget.tsx': () => require('@/app/(tabs)/budget'),
  './onboarding-budget.tsx': () => require('@/app/onboarding-budget'),
};
const routeContext = Object.assign((key) => routes[key](), { keys: () => Object.keys(routes) });
const routeTree = getRoutes(routeContext);

function mockLoadScreen(name, group) {
  const parent = group ? routeTree.children.find(({ route }) => route === group) : routeTree;
  const node = parent?.children.find(({ route }) => route === name);
  if (!node) throw new Error(`Expo Router không tìm thấy route ${name}`);
  return node.loadRoute().default;
}

// Giữ các tab đã mở và phát focus/blur. Chỉ mô phỏng bộ điều hướng native,
// còn đăng ký Stack/Tabs và nội dung từng route lấy từ module thật của app.
function App({ initialPath = '/' }) {
  const [location, setLocation] = useState({ pathname: initialPath, params: {} });
  const go = (href) => setLocation(typeof href === 'string' ? { pathname: href, params: {} } : href);
  router.push.mockImplementation(go);
  router.navigate.mockImplementation(go);
  router.replace.mockImplementation(go);
  router.setParams.mockImplementation((patch) => setLocation((current) => ({
    ...current,
    params: { ...current.params, ...patch },
  })));
  return <Location.Provider value={location}><RootLayout /></Location.Provider>;
}

const savedMessage = 'Đã cập nhật ngân sách';
const saveError = 'Chưa lưu được. Thử lại.';
const readError = 'Không tải được dữ liệu. Thử mở lại app.';
const maxError = 'Ngân sách tối đa 99.999.999đ';
const noBudgetMessage = 'Đặt ngân sách để biết hôm nay được tiêu bao nhiêu';
const updateLabel = 'Cập nhật ngân sách';
const startLabel = 'Bắt đầu dùng';
const december = new Date(2026, 11, 1, 9);
let dom;
let createRoot;
let container;
let root;
let budgets;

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
  jest.clearAllMocks();
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 10, 1, 9));
  budgets = new Map();
  getBudget.mockReset().mockImplementation(async (month) => budgets.get(month) ?? null);
  getPreviousBudget.mockReset().mockImplementation(async (month) => {
    const [year, value] = month.split('-').map(Number);
    return budgets.get(new Date(Date.UTC(year, value - 2, 1)).toISOString().slice(0, 7)) ?? null;
  });
  setBudget.mockReset().mockImplementation(persistBudget);
  saveOnboardingBudget.mockReset().mockImplementation(persistBudget);
  updateSettings.mockReset().mockResolvedValue(undefined);
  listTransactions.mockReset().mockResolvedValue([]);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  jest.useRealTimers();
});

async function persistBudget(budget) {
  budgets.set(budget.month, budget);
}

function fixtureBudget(month, amount = 3_000_000) {
  const timestamp = `${month}-01T02:00:00.000Z`;
  return { month, amount, source: 'MANUAL', createdAt: timestamp, updatedAt: timestamp };
}

function expense(date, amount) {
  const timestamp = `${date}T02:00:00.000Z`;
  return { id: date, date, amount, type: 'EXPENSE', categoryId: 'an_uong', createdAt: timestamp, updatedAt: timestamp, deletedAt: null };
}

const visible = (node) => !node.closest('[hidden]');
const screen = () => container.querySelector('main:not([hidden])') ?? container;
const hasText = (copy) => [...screen().querySelectorAll('span')].some((node) => node.textContent === copy);
const amountInput = (display) => screen().querySelector(`[aria-label="Số tiền ${display}"]`);
const alertText = () => screen().querySelector('[role="alert"]')?.textContent;

function control(label, role = 'button') {
  return [...container.querySelectorAll(`button[role="${role}"]`)].find((button) => (
    visible(button) && (button.getAttribute('aria-label') ?? button.textContent) === label
  ));
}

async function open(path) {
  await act(async () => root.render(<App initialPath={path} />));
}

async function press(...labels) {
  for (const label of labels) {
    const button = control(label);
    if (!button) throw new Error(`Không tìm thấy nút ${label}`);
    await act(async () => button.click());
  }
}

async function tab(label) {
  const button = control(label, 'tab');
  if (!button) throw new Error(`Không tìm thấy tab ${label}`);
  await act(async () => button.click());
}

async function enterThreeMillion() {
  await press('3', 'Ba số không', 'Ba số không');
}

function deferredSave(write = setBudget) {
  let resolve;
  write.mockImplementationOnce((budget) => new Promise((done) => {
    resolve = async () => {
      await persistBudget(budget);
      done();
    };
  }));
  return () => resolve();
}

test('AC1/AC4/TC1: Budget có đúng tiêu đề, nút khóa và xem trước chỉ hiện khi nhập số dương', async () => {
  await open('/budget');
  expect(hasText('Ngân sách tháng 11/2026')).toBe(true);
  expect(amountInput('0đ')).not.toBeNull();
  expect(control(updateLabel).disabled).toBe(true);
  expect(control(updateLabel).getAttribute('aria-disabled')).toBe('true');
  expect(control('Dùng lại số này')).toBeUndefined();
  expect(screen().textContent).not.toContain('Từ hôm nay đến hết tháng');
  await press(updateLabel);
  expect(setBudget).not.toHaveBeenCalled();

  await enterThreeMillion();
  expect(amountInput('3.000.000đ')).not.toBeNull();
  expect(control(updateLabel).disabled).toBe(false);
  expect(hasText('Từ hôm nay đến hết tháng, mỗi ngày bạn được tiêu khoảng 100.000đ.')).toBe(true);
  expect(hasText('Đã chi tháng này: 0đ · Còn 30 ngày')).toBe(true);
});

test.each([
  ['AC5', '/budget', updateLabel],
  ['AC11', '/onboarding-budget', startLabel],
])('%s: %s giữ nguyên 99.999.999đ và báo trần đúng 3 giây', async (_ac, path, submit) => {
  await open(path);
  await press(...Array(8).fill('9'), '1');
  expect(amountInput('99.999.999đ')).not.toBeNull();
  expect(hasText(maxError)).toBe(true);
  expect(screen().querySelector('[aria-live="polite"]').textContent).toBe(maxError);
  expect(control(submit).disabled).toBe(false);
  await act(async () => jest.advanceTimersByTime(2999));
  expect(hasText(maxError)).toBe(true);
  await act(async () => jest.advanceTimersByTime(1));
  expect(hasText(maxError)).toBe(false);
  expect(amountInput('99.999.999đ')).not.toBeNull();
});

test('AC2/AC3/AC12: tab mở route Budget, hiện số hiện tại, cập nhật tại chỗ rồi Home đọc lại', async () => {
  budgets.set('2026-11', fixtureBudget('2026-11'));
  budgets.set('2026-10', fixtureBudget('2026-10', 2_000_000));
  await open('/');
  expect(control('Trang chủ', 'tab')).toBeDefined();
  expect(control('Ngân sách', 'tab')).toBeDefined();
  expect(control('Báo cáo', 'tab')).toBeDefined();
  const options = mockLoadScreen('(tabs)')().props.children.map(({ props }) => props);
  expect(options.find(({ name }) => name === 'report').options).toEqual({
    title: 'Báo cáo',
    tabBarIcon: expect.any(Function),
  });
  expect(options.find(({ name }) => name === 'budget').options.href).not.toBeNull();
  await tab('Ngân sách');
  expect(router.navigate).toHaveBeenLastCalledWith('/budget');
  expect(amountInput('3.000.000đ')).not.toBeNull();
  expect(control('Dùng lại số này')).toBeUndefined();
  await press(...Array(7).fill('Xoá lùi'), '2', '5', '0', '0', 'Ba số không');
  await press(updateLabel);
  expect(setBudget).toHaveBeenCalledWith(expect.objectContaining({ amount: 2_500_000, source: 'MANUAL' }));
  expect(alertText()).toBe(savedMessage);
  expect(router.navigate).toHaveBeenCalledTimes(1);
  getBudget.mockClear();
  await tab('Trang chủ');
  expect(getBudget).toHaveBeenCalledWith('2026-11');
  expect(await getBudget.mock.results[0].value).toEqual(expect.objectContaining({ amount: 2_500_000 }));
  expect(hasText('Hôm nay còn được tiêu')).toBe(true);
  expect(hasText('83.000đ')).toBe(true);
  expect(hasText('Ngân sách tháng đã dùng 0% (0đ / 2.500.000đ)')).toBe(true);
  expect(alertText()).toBeUndefined();
});

test('AC2/AC6/TC10: Home chưa có ngân sách mở /budget?from=home, lưu quay về Home và hiện Snackbar một lần', async () => {
  jest.setSystemTime(december);
  budgets.set('2026-11', fixtureBudget('2026-11'));
  listTransactions.mockResolvedValue([expense('2026-12-01', 47_000)]);
  await open('/');
  expect(getBudget).toHaveBeenCalledWith('2026-12');
  expect(hasText('Chi tiêu hôm nay')).toBe(true);
  expect(hasText(noBudgetMessage)).toBe(true);
  expect(screen().querySelector('[role="progressbar"]')).toBeNull();
  expect(screen().textContent).not.toMatch(/Hôm nay còn được tiêu|Ngân sách tháng đã dùng|Xem các ngày trước/);
  await press('Đặt ngân sách tháng');
  expect(router.push).toHaveBeenCalledWith({ pathname: '/budget', params: { from: 'home' } });
  expect(router.setParams).toHaveBeenCalledWith({ from: undefined });
  expect(hasText('Ngân sách tháng 12/2026')).toBe(true);
  expect(control('Dùng lại số này')).toBeDefined();
  await enterThreeMillion();
  await press(updateLabel);
  expect(router.navigate).toHaveBeenLastCalledWith({ pathname: '/', params: { budgetSaved: '1' } });
  expect(router.setParams).toHaveBeenCalledWith({ budgetSaved: undefined });
  expect(hasText('Hôm nay')).toBe(true);
  expect(control('Đặt ngân sách tháng')).toBeUndefined();
  expect(hasText(noBudgetMessage)).toBe(false);
  expect(hasText('Hôm nay còn được tiêu')).toBe(true);
  expect(hasText('49.000đ')).toBe(true);
  expect(hasText('Ngân sách tháng đã dùng 2% (47.000đ / 3.000.000đ)')).toBe(true);
  expect(hasText('Đã dùng hết ngân sách tháng')).toBe(false);
  expect(alertText()).toBe(savedMessage);
  await act(async () => jest.advanceTimersByTime(8000));
  expect(alertText()).toBeUndefined();

  let finishRefresh;
  getPreviousBudget.mockImplementationOnce(() => new Promise((resolve) => { finishRefresh = resolve; }));
  await tab('Ngân sách');
  expect(getPreviousBudget).toHaveBeenLastCalledWith('2026-12');
  // Ngân sách vừa lưu phải ẩn gợi ý trước cả khi lần đọc khi lấy focus hoàn tất.
  expect(control('Dùng lại số này')).toBeUndefined();
  await act(async () => finishRefresh(budgets.get('2026-11')));
  await press(updateLabel);
  expect(router.navigate).toHaveBeenLastCalledWith('/budget');
  expect(hasText('Ngân sách tháng 12/2026')).toBe(true);
  expect(alertText()).toBe(savedMessage);
});

test('AC6/TC10: Home rời ngân sách tháng cũ khi đồng hồ qua tháng mới', async () => {
  jest.setSystemTime(new Date(2026, 10, 30, 23, 59, 59));
  budgets.set('2026-11', fixtureBudget('2026-11'));
  await open('/');
  expect(control('Đặt ngân sách tháng')).toBeUndefined();
  expect(hasText(noBudgetMessage)).toBe(false);
  await act(async () => jest.advanceTimersByTime(1100));
  expect(getBudget).toHaveBeenLastCalledWith('2026-12');
  expect(hasText('Thứ Ba, 01/12')).toBe(true);
  expect(hasText(noBudgetMessage)).toBe(true);
  expect(control('Đặt ngân sách tháng')).toBeDefined();
});

test.each([
  ['COPIED_FROM_PREVIOUS', 3_000_000, []],
  ['MANUAL', 3_000_001, ['Xoá lùi', '1']],
])('AC7/Focus 4: bấm gợi ý chỉ điền, lưu %s khi bấm cập nhật', async (source, amount, edits) => {
  jest.setSystemTime(december);
  budgets.set('2026-11', fixtureBudget('2026-11'));
  await open('/budget');
  expect(hasText('Tháng trước bạn đặt 3.000.000đ')).toBe(true);
  expect(control(updateLabel).disabled).toBe(true);
  await press('Dùng lại số này');
  expect(amountInput('3.000.000đ')).not.toBeNull();
  expect(control(updateLabel).disabled).toBe(false);
  expect(setBudget).not.toHaveBeenCalled();
  expect(budgets.has('2026-12')).toBe(false);
  await press(...edits, updateLabel);
  expect(setBudget).toHaveBeenCalledTimes(1);
  expect(setBudget).toHaveBeenCalledWith(expect.objectContaining({ month: '2026-12', amount, source }));
  expect(control('Dùng lại số này')).toBeUndefined();
});

test('AC7/Focus 3: không hiện thẻ gợi ý khi bỏ trống tháng liền trước', async () => {
  jest.setSystemTime(december);
  budgets.set('2026-10', fixtureBudget('2026-10'));
  await open('/budget');
  expect(getPreviousBudget).toHaveBeenCalledWith('2026-12');
  expect(control('Dùng lại số này')).toBeUndefined();
  expect(screen().textContent).not.toContain('Tháng trước bạn đặt');
});

test('AC8/Focus 5: cảnh báo tính cả chi hôm nay, xem trước 0đ và vẫn lưu được', async () => {
  jest.setSystemTime(new Date(2026, 10, 20, 9));
  listTransactions.mockResolvedValueOnce([expense('2026-11-19', 1_530_000), expense('2026-11-20', 47_000)]);
  await open('/budget');
  await press('1', 'Ba số không', 'Ba số không');
  expect(listTransactions).toHaveBeenCalledWith('2026-11-01', '2026-11-30');
  expect(hasText('Từ hôm nay đến hết tháng, mỗi ngày bạn được tiêu khoảng 0đ.')).toBe(true);
  expect(hasText('Đã chi tháng này: 1.577.000đ · Còn 11 ngày')).toBe(true);
  expect(hasText('Ngân sách thấp hơn số bạn đã chi tháng này (1.577.000đ)')).toBe(true);
  expect(control(updateLabel).disabled).toBe(false);
  await press(updateLabel);
  expect(setBudget).toHaveBeenCalledWith(expect.objectContaining({ amount: 1_000_000 }));
});

test('TC8/Focus 1: Budget ngày cuối tháng xem trước toàn bộ 50.000đ còn lại', async () => {
  jest.setSystemTime(new Date(2026, 10, 30, 9));
  listTransactions.mockResolvedValueOnce([expense('2026-11-29', 2_950_000)]);
  await open('/budget');
  await enterThreeMillion();
  expect(hasText('Từ hôm nay đến hết tháng, mỗi ngày bạn được tiêu khoảng 50.000đ.')).toBe(true);
  expect(hasText('Đã chi tháng này: 2.950.000đ · Còn 1 ngày')).toBe(true);
});

test('Focus 2: Budget lấy tháng mới tại lúc bấm dù tiêu đề chưa kịp đổi', async () => {
  jest.setSystemTime(new Date(2026, 10, 30, 23, 59, 59));
  await open('/budget');
  await enterThreeMillion();
  const atSave = new Date(2026, 11, 1, 0, 0, 1);
  jest.setSystemTime(atSave);
  expect(hasText('Ngân sách tháng 11/2026')).toBe(true);
  await press(updateLabel);
  expect(setBudget).toHaveBeenCalledWith({
    month: '2026-12', amount: 3_000_000, source: 'MANUAL',
    createdAt: atSave.toISOString(), updatedAt: atSave.toISOString(),
  });
  expect(budgets.has('2026-11')).toBe(false);
});

test('Focus 2: Budget giữ số đang gõ sau khi màn hình thực sự chuyển sang tháng mới', async () => {
  jest.setSystemTime(new Date(2026, 10, 30, 23, 59, 59));
  await open('/budget');
  await enterThreeMillion();
  await act(async () => jest.advanceTimersByTime(1100));
  expect(hasText('Ngân sách tháng 12/2026')).toBe(true);
  await press(updateLabel);
  expect(setBudget).toHaveBeenCalledWith(expect.objectContaining({ month: '2026-12', amount: 3_000_000 }));
});

test('Budget lỗi ghi giữ số đã nhập, mở khóa và thử lại được', async () => {
  await open('/budget');
  await enterThreeMillion();
  setBudget.mockRejectedValueOnce(new Error('Lỗi ghi'));
  await press(updateLabel);
  expect(alertText()).toBe(saveError);
  expect(amountInput('3.000.000đ')).not.toBeNull();
  expect(control(updateLabel).disabled).toBe(false);
  expect(control('1').disabled).toBe(false);
  expect(router.navigate).not.toHaveBeenCalled();
  await press(updateLabel);
  expect(setBudget).toHaveBeenCalledTimes(2);
  expect(alertText()).toBe(savedMessage);
});

test('Budget chặn hai lần bấm trong cùng lượt và giữ khóa trong lúc ghi', async () => {
  const finish = deferredSave();
  await open('/budget');
  await enterThreeMillion();
  const submit = control(updateLabel);
  await act(async () => {
    submit.click();
    submit.click();
  });
  expect(setBudget).toHaveBeenCalledTimes(1);
  expect(submit.disabled).toBe(true);
  expect(control('1').disabled).toBe(true);
  expect(alertText()).toBeUndefined();
  await act(finish);
  expect(submit.disabled).toBe(false);
  expect(alertText()).toBe(savedMessage);
});

test('Budget giữ khóa nếu rời rồi quay lại tab khi lần ghi đầu chưa xong', async () => {
  const finish = deferredSave();
  await open('/budget');
  await enterThreeMillion();
  await press(updateLabel);
  await tab('Trang chủ');
  await tab('Ngân sách');
  await press(updateLabel);
  await act(finish);
  expect(setBudget).toHaveBeenCalledTimes(1);
});

test.each([
  ['/budget', 'Ngân sách tháng 11/2026', updateLabel],
  ['/', 'Hôm nay', 'Đặt ngân sách tháng'],
])('%s hiện EmptyState và Thử lại khi getBudget lỗi', async (path, title, recoveredAction) => {
  getBudget.mockRejectedValueOnce(new Error('Lỗi đọc ngân sách'));
  await open(path);
  expect(hasText(title)).toBe(true);
  expect(hasText(readError)).toBe(true);
  expect(control(recoveredAction)).toBeUndefined();
  await press('Thử lại');
  expect(getBudget.mock.calls).toEqual([['2026-11'], ['2026-11']]);
  expect(hasText(readError)).toBe(false);
  expect(control(recoveredAction)).toBeDefined();
});

test('AC9/AC11: onboarding có đúng chữ và xem trước, lưu nguyên tử ngân sách và doneAt theo cùng thời điểm bấm', async () => {
  const finish = deferredSave(saveOnboardingBudget);
  await open('/onboarding-budget');
  expect(hasText('Tháng này bạn có bao nhiêu để chi tiêu?')).toBe(true);
  expect(hasText('Gồm tiền nhà gửi và tiền làm thêm. Sửa được bất cứ lúc nào.')).toBe(true);
  expect(hasText('Ngân sách tháng 11/2026')).toBe(true);
  expect(amountInput('0đ')).not.toBeNull();
  expect(hasText('Từ hôm nay, mỗi ngày bạn được tiêu khoảng')).toBe(false);
  expect(control(startLabel).disabled).toBe(true);
  await press(startLabel);
  expect(saveOnboardingBudget).not.toHaveBeenCalled();
  await enterThreeMillion();
  expect(hasText('Từ hôm nay, mỗi ngày bạn được tiêu khoảng')).toBe(true);
  expect(hasText('100.000đ')).toBe(true);
  expect(control(startLabel).disabled).toBe(false);

  const atSave = new Date(2026, 11, 1, 0, 0, 1);
  jest.setSystemTime(atSave);
  const start = control(startLabel);
  const later = control('Để sau');
  await act(async () => {
    start.click();
    start.click();
    later.click();
  });
  expect(saveOnboardingBudget).toHaveBeenCalledTimes(1);
  expect(start.disabled).toBe(true);
  expect(later.disabled).toBe(true);
  expect(updateSettings).not.toHaveBeenCalled();
  expect(router.replace).not.toHaveBeenCalled();
  jest.setSystemTime(new Date(2026, 11, 1, 0, 0, 10));
  await act(finish);
  const doneAt = atSave.toISOString();
  expect(saveOnboardingBudget).toHaveBeenCalledWith({
    month: '2026-12', amount: 3_000_000, source: 'MANUAL', createdAt: doneAt, updatedAt: doneAt,
  }, doneAt);
  expect(setBudget).not.toHaveBeenCalled();
  expect(updateSettings).not.toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith('/');
  expect(hasText('Hôm nay')).toBe(true);
  expect(hasText(noBudgetMessage)).toBe(false);
});

test('AC10: Để sau ghi doneAt, bỏ số đang nhập và về Home ở NO_BUDGET', async () => {
  await open('/onboarding-budget');
  await enterThreeMillion();
  await press('Để sau');
  expect(setBudget).not.toHaveBeenCalled();
  expect(saveOnboardingBudget).not.toHaveBeenCalled();
  expect(updateSettings).toHaveBeenCalledTimes(1);
  expect(updateSettings).toHaveBeenCalledWith({ onboardingDoneAt: new Date().toISOString() });
  expect(router.replace).toHaveBeenCalledWith('/');
  expect(hasText(noBudgetMessage)).toBe(true);
  expect(control('Đặt ngân sách tháng')).toBeDefined();
});

test.each([
  ['ghi nguyên tử ngân sách và doneAt', startLabel, saveOnboardingBudget],
  ['ghi doneAt khi bỏ qua', 'Để sau', updateSettings],
])('Onboarding lỗi %s vẫn giữ màn hình và số, mở khóa rồi thử lại được', async (_step, label, write) => {
  write.mockRejectedValueOnce(new Error('Lỗi ghi onboarding'));
  await open('/onboarding-budget');
  await enterThreeMillion();
  await press(label);
  expect(alertText()).toBe(saveError);
  expect(amountInput('3.000.000đ')).not.toBeNull();
  expect(control(startLabel).disabled).toBe(false);
  expect(control('Để sau').disabled).toBe(false);
  expect(router.replace).not.toHaveBeenCalled();
  await press(label);
  expect(write).toHaveBeenCalledTimes(2);
  expect(setBudget).not.toHaveBeenCalled();
  if (write === saveOnboardingBudget) expect(updateSettings).not.toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledTimes(1);
  expect(hasText('Hôm nay')).toBe(true);
});

test('AC10: sau lỗi ghi nguyên tử trong Bắt đầu dùng, Để sau vẫn về Home ở NO_BUDGET', async () => {
  saveOnboardingBudget.mockRejectedValueOnce(new Error('Lỗi ghi onboarding, transaction rollback'));
  await open('/onboarding-budget');
  await enterThreeMillion();
  await press(startLabel);
  expect(alertText()).toBe(saveError);
  expect(updateSettings).not.toHaveBeenCalled();
  expect(router.replace).not.toHaveBeenCalled();
  await press('Để sau');
  expect(hasText('Hôm nay')).toBe(true);
  expect(saveOnboardingBudget).toHaveBeenCalledTimes(1);
  expect(setBudget).not.toHaveBeenCalled();
  expect(updateSettings).toHaveBeenCalledWith({ onboardingDoneAt: new Date().toISOString() });
  expect(hasText(noBudgetMessage)).toBe(true);
});

test.each([
  ['/budget', [updateLabel, 'Dùng lại số này']],
  ['/onboarding-budget', [startLabel, 'Để sau']],
  ['/', ['Đặt ngân sách tháng']],
])('%s có nhãn truy cập, vùng chạm đủ 48, không emoji hay điều khiển ngoài US02', async (path, actions) => {
  jest.setSystemTime(december);
  budgets.set('2026-11', fixtureBudget('2026-11'));
  await open(path);
  for (const label of actions) {
    const button = control(label);
    expect(Number(button.dataset.minHeight)).toBeGreaterThanOrEqual(48);
    expect(Number(button.dataset.minWidth)).toBeGreaterThanOrEqual(48);
  }
  const digitKeys = screen().querySelectorAll('button[data-flex="1"]');
  expect(digitKeys).toHaveLength(path === '/' ? 0 : 12);
  for (const key of digitKeys) {
    expect(key.getAttribute('aria-label')).toBeTruthy();
    expect(Number(key.dataset.minHeight)).toBeGreaterThanOrEqual(48);
    const row = key.parentElement;
    const footer = row.parentElement.parentElement;
    const keyWidth = (360 - 2 * Number(footer.dataset.paddingX) - 2 * Number(row.dataset.gap)) / row.childElementCount;
    expect(keyWidth).toBeGreaterThanOrEqual(48);
  }
  expect(screen().textContent).not.toMatch(/\p{Extended_Pictographic}|\p{Emoji_Presentation}/u);
  expect(screen().querySelector('[role="progressbar"]')).toBeNull();
  if (path !== '/') expect(control('Cài đặt')).toBeUndefined();
});
