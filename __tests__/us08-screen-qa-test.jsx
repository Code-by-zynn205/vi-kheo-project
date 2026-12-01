import { JSDOM } from 'jsdom';
import { act } from 'react';
import { useRouter } from 'expo-router';
import RootLayout from '@/app/_layout';
import EditRoute from '@/app/edit/[id]';
import HistoryRoute from '@/app/history';
import { HomeScreen } from '@/screens/HomeScreen';
import { syncReminders } from '@/reminder/scheduler';
import { ensureAppMeta } from '@/storage/appMeta';
import { initStorage } from '@/storage/db';
import { openAppDb } from '@/storage/openAppDb';
import { getTransaction, listTransactions, saveTransaction } from '@/storage/transactions';
import { makeTestDb } from './helpers/sqljsDb';

jest.mock('react-native', () => {
  const styleOf = (style) => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
  const domStyle = (style) => {
    const { flex, flexDirection, height, minHeight, minWidth, paddingHorizontal, width } = styleOf(style);
    return { flex, flexDirection, height, minHeight, minWidth, paddingInline: paddingHorizontal, width };
  };

  return {
    AppState: { addEventListener: () => ({ remove() {} }) },
    PanResponder: { create: () => ({ panHandlers: {} }) },
    StyleSheet: { create: (styles) => styles },
    View: ({ accessibilityLabel, accessibilityRole, children, ref, style }) => (
      <div ref={ref} aria-label={accessibilityLabel} role={accessibilityRole} style={domStyle(style)}>{children}</div>
    ),
    Text: ({ accessibilityRole, children }) => (
      <span role={accessibilityRole === 'header' ? 'heading' : accessibilityRole}>{children}</span>
    ),
    ScrollView: ({ children }) => <div>{children}</div>,
    TextInput: ({ accessibilityLabel, value, onChangeText, onFocus, onBlur }) => (
      <input aria-label={accessibilityLabel} value={value} onChange={() => {}}
        onInput={(event) => onChangeText(event.currentTarget.value)} onFocus={onFocus} onBlur={onBlur} />
    ),
    Modal: ({ visible, children }) => visible ? <div role="dialog">{children}</div> : null,
    Pressable: ({ accessibilityLabel, accessibilityRole, accessibilityState, children, disabled, onPress, style }) => (
      <button aria-label={accessibilityLabel} aria-disabled={accessibilityState?.disabled}
        aria-selected={accessibilityState?.selected} disabled={disabled} role={accessibilityRole} onClick={onPress}
        style={domStyle(typeof style === 'function' ? style({ pressed: false }) : style)}>
        {children}
      </button>
    ),
    FlatList: ({ data, renderItem, keyExtractor, ListHeaderComponent, ListFooterComponent }) => (
      <div>
        {ListHeaderComponent}
        {data.map((item) => <div key={keyExtractor(item)}>{renderItem({ item })}</div>)}
        {ListFooterComponent}
      </div>
    ),
  };
});

jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }) => <div>{children}</div> }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('@/storage/openAppDb', () => ({ openAppDb: jest.fn() }));
jest.mock('@/reminder/scheduler', () => ({
  subscribeReminderTap: jest.fn(() => () => {}),
  syncReminders: jest.fn(),
}));

jest.mock('expo-router', () => {
  const { createContext, useContext, useEffect, useState } = jest.requireActual('react');
  const RouteContext = createContext();
  const router = { back: jest.fn(), push: jest.fn(), dismissTo: jest.fn(), setParams: jest.fn(), replace: jest.fn() };

  function Stack({ children }) {
    return <div data-registered-routes={children.map((child) => child.props.name).join(',')} />;
  }
  Stack.Screen = () => null;

  function TestRouter({ home, history, edit, initialPath }) {
    const screens = { '/': home, '/history': history, '/edit/[id]': edit };
    const [routes, setRoutes] = useState([{ pathname: initialPath, params: {} }]);
    router.push.mockImplementation((destination) => {
      const route = typeof destination === 'string' ? { pathname: destination, params: {} } : destination;
      if (!(route.pathname in screens)) throw new Error(`Route ngoài phạm vi kiểm thử: ${route.pathname}`);
      setRoutes((current) => [...current, route]);
    });
    router.back.mockImplementation(() => setRoutes((current) => current.slice(0, -1)));
    router.dismissTo.mockImplementation(({ pathname, params }) => {
      setRoutes((current) => {
        const index = current.findIndex((route) => route.pathname === pathname);
        if (index < 0) throw new Error(`Route đích chưa có trong stack: ${pathname}`);
        return [...current.slice(0, index), { pathname, params }];
      });
    });
    router.setParams.mockImplementation((params) => {
      setRoutes((current) => {
        const active = current.at(-1);
        return [...current.slice(0, -1), { ...active, params: { ...active.params, ...params } }];
      });
    });

    return routes.map(({ pathname, params }, index) => {
      const focused = index === routes.length - 1;
      return (
        <RouteContext.Provider key={pathname} value={{ params, focused }}>
          <div hidden={!focused}>{screens[pathname]}</div>
        </RouteContext.Provider>
      );
    });
  }

  return {
    Stack,
    TestRouter,
    useRouter: () => router,
    useLocalSearchParams: () => useContext(RouteContext).params,
    useFocusEffect: (callback) => {
      const { focused } = useContext(RouteContext);
      useEffect(() => focused ? callback() : undefined, [callback, focused]);
    },
    usePreventRemove: () => () => {},
  };
});

const { TestRouter } = jest.requireMock('expo-router');
const router = useRouter();
const today = '2026-11-20';
const yesterday = '2026-11-19';
const emptyMessage = 'Ngày này không có khoản nào';
const loadError = 'Không tải được dữ liệu. Thử lại.';
let dom;
let createRoot;
let root;
let container;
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
  syncReminders.mockReset().mockResolvedValue(undefined);
  db = await makeTestDb();
  openAppDb.mockResolvedValue(db);
  await initStorage(db);
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 10, 20, 12, 0));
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

const visible = (selector, scope = container) => [...scope.querySelectorAll(selector)].filter(
  (node) => !node.closest('[hidden]'),
);
const button = (label, scope = container) => visible('button', scope).find(
  (node) => (node.getAttribute('aria-label') ?? node.textContent) === label,
);
const text = (value) => visible('span').find((node) => node.textContent === value);
const dialog = () => visible('[role="dialog"]')[0];
const alert = () => visible('[role="alert"]')[0];
const dateButton = (label) => `Chọn ngày, đang xem ${label}`;

function expectDay(label) {
  expect(button(dateButton(label))).toBeDefined();
}

function expectSummary(value) {
  expect(text(value)).toBeDefined();
}

function expectSnackbar(message, action) {
  expect(alert()?.firstElementChild?.textContent).toBe(message);
  if (action) expect(button(action, alert())).toBeDefined();
}

async function press(...labels) {
  for (const label of labels) {
    const control = button(label);
    expect(control?.disabled).toBe(false);
    await act(async () => control.click());
  }
}

async function pressDisabled(label) {
  const control = button(label);
  expect(control?.disabled).toBe(true);
  expect(control.getAttribute('aria-disabled')).toBe('true');
  await act(async () => control.click());
}

async function doublePress(label) {
  const control = button(label);
  expect(control?.disabled).toBe(false);
  await act(async () => {
    control.click();
    expect(control.isConnected).toBe(true);
    expect(control.disabled).toBe(false);
    control.click();
  });
}

function mount(initialPath = '/history') {
  return act(async () => root.render(
    <TestRouter home={<HomeScreen />} history={<HistoryRoute />} edit={<EditRoute />} initialPath={initialPath} />,
  ));
}

function seed(id, amount, { date = yesterday, time = '08:00', type = 'EXPENSE', deletedAt = null,
  createdDate = date } = {}) {
  const createdAt = new Date(`${createdDate}T${time}:00`).toISOString();
  return saveTransaction({ id, type, amount, date, note: id, createdAt, updatedAt: createdAt, deletedAt,
    categoryId: type === 'EXPENSE' ? 'an_uong' : null });
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((finish, fail) => { resolve = finish; reject = fail; });
  return { promise, resolve, reject };
}

test.each([false, true])('AC1: Home có giao dịch hôm nay = %s, lịch sử vào đúng hôm qua và sắp mới trước', async (populated) => {
  await ensureAppMeta('2026-11-01');
  await seed('Cũ', 15_000);
  await seed('Mới', 200_000, { time: '10:00', createdDate: today });
  await seed('Đã xoá', 500_000, { deletedAt: new Date().toISOString() });
  if (populated) await seed('Hôm nay có chi', 40_000, { date: today });
  await mount('/');

  expect(Boolean(text('Chi tiêu hôm nay'))).toBe(populated);
  expect(Boolean(text('Chưa có khoản chi nào hôm nay'))).toBe(!populated);
  expect(button('Xem các ngày trước')?.style.minHeight).toBe('48px');
  await press('Xem các ngày trước');
  expect(router.push).toHaveBeenLastCalledWith('/history');
  expect(text('Lịch sử')).toBeDefined();
  expectDay('Thứ Năm, 19/11');
  expectSummary('Chi −215.000đ · Thu +0đ');
  const rows = visible('button[aria-label]').map((node) => node.getAttribute('aria-label'));
  expect(rows.filter((label) => /[+−][\d.]+đ$/.test(label))).toEqual(['Mới, 10:00, −200.000đ', 'Cũ, 08:00, −15.000đ']);
});

test('Route history được đăng ký trên root stack', async () => {
  await act(async () => root.render(<RootLayout />));
  const registered = container.querySelector('[data-registered-routes]')?.getAttribute('data-registered-routes');
  expect(registered?.split(',')).toContain('history');
});

test('AC2, Focus 3: ngày đầu là hôm nay, cả hai mũi tên vô hiệu', async () => {
  await ensureAppMeta(today);
  await mount();
  expectDay('Hôm nay');
  await pressDisabled('Ngày trước');
  await pressDisabled('Ngày sau');
  expectDay('Hôm nay');
  expect(text(emptyMessage)).toBeDefined();
});

test('AC3, Focus 2: điều hướng từng ngày và dừng ở hai đầu', async () => {
  await ensureAppMeta('2026-11-01');
  await mount();
  await press('Ngày sau');
  expectDay('Hôm nay');
  await pressDisabled('Ngày sau');
  expectDay('Hôm nay');
  await press('Ngày trước');
  expectDay('Thứ Năm, 19/11');
  await press('Ngày trước');
  expectDay('Thứ Tư, 18/11');
  await press(...Array(17).fill('Ngày trước'));
  expectDay('Chủ Nhật, 01/11');
  await pressDisabled('Ngày trước');
  expectDay('Chủ Nhật, 01/11');
});

test('AC4: lịch T2–CN đủ sáu tuần, chặn ngày ngoài biên và mở giao dịch tháng trước', async () => {
  await ensureAppMeta('2026-10-15');
  await seed('Tháng trước', 50_000, { date: '2026-10-15' });
  await seed('Hôm qua', 15_000);
  await mount();
  for (const label of ['Quay lại', 'Ngày trước', 'Ngày sau', dateButton('Thứ Năm, 19/11')]) {
    const { height, minHeight } = button(label).style;
    expect(Math.max(parseFloat(height) || 0, parseFloat(minHeight) || 0)).toBeGreaterThanOrEqual(48);
  }
  await press(dateButton('Thứ Năm, 19/11'));
  expect(text('Tháng 11/2026')).toBeDefined();
  const weekday = visible('span', dialog()).find((node) => node.textContent === 'T2').parentElement.parentElement;
  expect([...weekday.children].map((node) => node.textContent)).toEqual(['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']);
  const weeks = [...weekday.parentElement.children].slice(-6);
  expect(weeks.map((week) => week.children.length)).toEqual([7, 7, 7, 7, 7, 7]);
  expect(weeks.every((week) => week.style.flexDirection === 'row')).toBe(true);
  expect(weeks.flatMap((week) => [...week.children]).every((cell) => cell.style.flex.startsWith('1'))).toBe(true);
  expect(weeks[0].children[6].textContent).toBe('1');
  expect(weeks[5].children[0].textContent).toBe('30');
  for (const label of ['Tháng trước', 'Tháng sau']) {
    expect(button(label).style.height).toBe('48px');
    expect(button(label).style.width).toBe('48px');
  }
  await pressDisabled('Ngày 21');
  await pressDisabled('Tháng sau');
  expect(text('Tháng 11/2026')).toBeDefined();
  await press('Tháng trước');
  expect(text('Tháng 10/2026')).toBeDefined();
  await pressDisabled('Ngày 14');
  await pressDisabled('Tháng trước');
  expect(text('Tháng 10/2026')).toBeDefined();
  await press('Ngày 15');
  expect(dialog()).toBeUndefined();
  expectDay('Thứ Năm, 15/10');
  expectSummary('Chi −50.000đ · Thu +0đ');
  expect(button('Tháng trước, 08:00, −50.000đ')).toBeDefined();
  expect(button('Hôm qua, 08:00, −15.000đ')).toBeUndefined();
});

test.each([
  ['Tháng trước', 'Tháng 10/2026', 'Tháng 11/2026', false],
  ['Tháng sau', 'Tháng 11/2026', 'Tháng 10/2026', true],
])('AC4, Focus 2: hai lần bấm %s trong cùng lượt render vẫn dừng tại %s', async (arrow, bound, start, openOctober) => {
  await ensureAppMeta('2026-10-15');
  await mount();
  await press(dateButton('Thứ Năm, 19/11'));
  if (openOctober) await press('Tháng trước');
  expect(visible('[role="heading"]', dialog())[0]?.textContent).toBe(start);

  await doublePress(arrow);
  expect(visible('[role="heading"]', dialog())[0]?.textContent).toBe(bound);
  await pressDisabled(arrow);
});

test('AC5: tổng chi, thu và chi bằng 0 dùng đúng dấu và định dạng VND', async () => {
  await ensureAppMeta('2026-11-01');
  await seed('Chỉ chi', 215_000);
  await seed('Có chi', 215_000, { date: '2026-11-18' });
  await seed('Có thu', 1_200_000, { date: '2026-11-18', type: 'INCOME' });
  await seed('Chỉ thu', 1_200_000, { date: '2026-11-17', type: 'INCOME' });
  await mount();
  expectSummary('Chi −215.000đ · Thu +0đ');
  await press('Ngày trước');
  expectSummary('Chi −215.000đ · Thu +1.200.000đ');
  await press('Ngày trước');
  expectSummary('Chi 0đ · Thu +1.200.000đ');
});

test('AC6: ngày không có khoản nào hiện đúng thông báo và không có nút hành động', async () => {
  await ensureAppMeta('2026-11-01');
  await mount();
  expectSummary('Chi 0đ · Thu +0đ');
  expect(text(emptyMessage)).toBeDefined();
  expect(visible('button').map((node) => node.getAttribute('aria-label'))).toEqual([
    'Quay lại', 'Lọc', 'Ngày trước', dateButton('Thứ Năm, 19/11'), 'Ngày sau',
  ]);
});

test.each(['getFirstAsync', 'getAllAsync'])('AC8: lỗi SQLite tại %s có Thử lại và trả dữ liệu thật', async (method) => {
  await ensureAppMeta('2026-11-01');
  await seed('Khoản đã ghi', 30_000);
  // US22a: HistoryScreen còn đọc listEntryDates (best-effort, SELECT DISTINCT date) để kéo minDate lùi; bỏ qua truy vấn đó.
  // US23: và đọc danh mục (best-effort, FROM categories) để hiện tên/icon danh mục tự tạo; cũng bỏ qua.
  const original = db[method].bind(db);
  let failed = false;
  const read = jest.spyOn(db, method).mockImplementation(async (query, params) => {
    if (!failed && !String(query).includes('SELECT DISTINCT date') && !String(query).includes('FROM categories')) {
      failed = true;
      throw new Error('SQLITE_BUSY');
    }
    return original(query, params);
  });
  await mount();
  expect(text(loadError)).toBeDefined();
  expect(button('Khoản đã ghi, 08:00, −30.000đ')).toBeUndefined();
  await press('Thử lại');
  expect(read.mock.calls.length).toBeGreaterThanOrEqual(2);
  expect(text(loadError)).toBeUndefined();
  expectDay('Thứ Năm, 19/11');
  expectSummary('Chi −30.000đ · Thu +0đ');
  expect(button('Khoản đã ghi, 08:00, −30.000đ')).toBeDefined();
});

test('Focus 1: A → B → A bỏ dữ liệu A cũ và từ chối kết quả B đến trễ', async () => {
  await ensureAppMeta('2026-11-01');
  await seed('A cũ', 15_000);
  await seed('B', 50_000, { date: today });
  await mount();
  expectSummary('Chi −15.000đ · Thu +0đ');
  await seed('A mới', 200_000, { time: '10:00' });

  const read = db.getAllAsync.bind(db);
  const gates = { [today]: deferred(), [yesterday]: deferred() };
  const listReads = jest.spyOn(db, 'getAllAsync').mockImplementation(async (query, params) => {
    await gates[params[0]].promise;
    return read(query, params);
  });
  await press('Ngày sau');
  expectDay('Hôm nay');
  expect(text('A cũ')).toBeUndefined();
  await press('Ngày trước');
  expectDay('Thứ Năm, 19/11');
  expect(text('A cũ')).toBeUndefined();
  expect(text('Chi −15.000đ · Thu +0đ')).toBeUndefined();
  expect(listReads.mock.calls.map(([, params]) => params)).toEqual([[today, today], [yesterday, yesterday]]);

  await act(async () => gates[yesterday].resolve());
  expectSummary('Chi −215.000đ · Thu +0đ');
  expect(text('A mới')).toBeDefined();
  await act(async () => gates[today].resolve());
  expectSummary('Chi −215.000đ · Thu +0đ');
  expect(text('B')).toBeUndefined();
});

test('Focus 1: truy vấn A đầu tiên đến trong lúc A mới đang tải vẫn bị loại', async () => {
  await ensureAppMeta('2026-11-01');
  await seed('A cũ', 15_000);
  await seed('B', 40_000, { date: today });

  const read = db.getAllAsync.bind(db);
  const firstA = deferred();
  const pendingB = deferred();
  const latestA = deferred();
  const steps = [
    async (query, params) => {
      const rows = await read(query, params);
      await firstA.promise;
      return rows;
    },
    async (query, params) => {
      const rows = await read(query, params);
      await pendingB.promise;
      return rows;
    },
    async (query, params) => {
      await latestA.promise;
      return read(query, params);
    },
  ];
  // US22a: bỏ qua listEntryDates (SELECT DISTINCT date) khi đếm thứ tự các truy vấn đọc ngày.
  jest.spyOn(db, 'getAllAsync').mockImplementation((query, params) => {
    if (String(query).includes('SELECT DISTINCT date') || String(query).includes('FROM categories')) return read(query, params);
    const step = steps.shift();
    return step ? step(query, params) : read(query, params);
  });
  await mount();
  await press('Ngày sau');
  await seed('A mới', 200_000, { time: '10:00' });
  await press('Ngày trước');
  await act(async () => firstA.resolve());
  expectDay('Thứ Năm, 19/11');
  expect(text('A cũ')).toBeUndefined();
  expect(text('Chi −15.000đ · Thu +0đ')).toBeUndefined();
  await act(async () => latestA.resolve());
  expectSummary('Chi −215.000đ · Thu +0đ');
  await act(async () => pendingB.resolve());
  expectSummary('Chi −215.000đ · Thu +0đ');
  expect(text('B')).toBeUndefined();
});

test.each([
  ['/history', yesterday, { id: 'Sửa', from: 'history' }],
  ['/', today, { id: 'Sửa' }],
])('AC7, Focus 4: lưu sửa về đúng %s và nạp lại số tiền từ SQLite', async (path, date, params) => {
  await ensureAppMeta('2026-11-01');
  await seed('Sửa', 30_000, { date });
  await mount(path);
  await press('Sửa, 08:00, −30.000đ');
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/edit/[id]', params });
  expect(text('Sửa khoản chi')).toBeDefined();
  await press('Xoá lùi', '1', 'Lưu thay đổi');
  expect(router.dismissTo).toHaveBeenLastCalledWith({ pathname: path, params: { edited: '1' } });
  expect(router.setParams).toHaveBeenCalledWith({ edited: undefined });
  expectSnackbar('Đã lưu thay đổi');
  expect(button('Sửa, 08:00, −30.001đ')).toBeDefined();
  expect(button('Sửa, 08:00, −30.000đ')).toBeUndefined();
  if (path === '/history') expectSummary('Chi −30.001đ · Thu +0đ');
  expect(await getTransaction('Sửa')).toMatchObject({ amount: 30_001, date });
});

async function deleteFromHistory(id, amount = '30.000') {
  await press(`${id}, 08:00, −${amount}đ`, 'Xoá khoản này');
}

test('AC7, Focus 4: xoá mềm, Hoàn tác còn hiệu lực tại 7.999 giây và lỗi nhắc lịch vẫn nạp lại', async () => {
  await ensureAppMeta('2026-11-01');
  await seed('Xoá', 30_000);
  await mount();
  await deleteFromHistory('Xoá');
  expect(router.dismissTo).toHaveBeenLastCalledWith({
    pathname: '/history', params: { deletedId: 'Xoá', deletedAmount: '30000' },
  });
  expect(router.setParams).toHaveBeenCalledWith({ deletedId: undefined, deletedAmount: undefined });
  expect(await listTransactions(yesterday, yesterday)).toEqual([]);
  expectSummary('Chi 0đ · Thu +0đ');
  await act(async () => jest.advanceTimersByTime(7999));
  expectSnackbar('Đã xoá khoản 30.000đ', 'Hoàn tác');

  syncReminders.mockClear().mockRejectedValueOnce(new Error('Không hẹn được lịch nhắc'));
  await press('Hoàn tác');
  expect(syncReminders).toHaveBeenCalledTimes(1);
  expect(await getTransaction('Xoá')).toMatchObject({ deletedAt: null });
  expectSummary('Chi −30.000đ · Thu +0đ');
  expect(button('Xoá, 08:00, −30.000đ')).toBeDefined();
  expect(alert()).toBeUndefined();

  await deleteFromHistory('Xoá');
  await act(async () => jest.advanceTimersByTime(7999));
  expectSnackbar('Đã xoá khoản 30.000đ', 'Hoàn tác');
  await act(async () => jest.advanceTimersByTime(1));
  expect(alert()).toBeUndefined();
  expect(await listTransactions(yesterday, yesterday)).toEqual([]);
});

test('AC7, Focus 4: hai lần bấm ghi một lần và Thử lại SQLITE_BUSY giữ nguyên id', async () => {
  await ensureAppMeta('2026-11-01');
  await seed('Xoá', 30_000);
  await mount();
  await deleteFromHistory('Xoá');
  const write = jest.spyOn(db, 'runAsync').mockRejectedValueOnce(new Error('SQLITE_BUSY'));
  await doublePress('Hoàn tác');
  expect(write).toHaveBeenCalledTimes(1);
  expect(write).toHaveBeenLastCalledWith(expect.stringContaining('SET deleted_at = NULL'), expect.arrayContaining(['Xoá']));
  expectSnackbar('Không hoàn tác được. Thử lại.', 'Thử lại');
  expect(await listTransactions(yesterday, yesterday)).toEqual([]);
  await press('Thử lại');
  expect(write).toHaveBeenCalledTimes(2);
  expect(write).toHaveBeenLastCalledWith(expect.stringContaining('SET deleted_at = NULL'), expect.arrayContaining(['Xoá']));
  expect(await getTransaction('Xoá')).toMatchObject({ deletedAt: null });
  expectSummary('Chi −30.000đ · Thu +0đ');
  expect(button('Xoá, 08:00, −30.000đ')).toBeDefined();
});

test('AC7, Focus 4: Hoàn tác lỗi đến muộn không thay snackbar xoá mới hơn', async () => {
  await ensureAppMeta('2026-11-01');
  await seed('A', 30_000);
  await seed('B', 40_000);
  await mount();
  await deleteFromHistory('A');
  const pending = deferred();
  jest.spyOn(db, 'runAsync').mockImplementationOnce(() => pending.promise);
  await press('Hoàn tác');
  await deleteFromHistory('B', '40.000');
  expectSnackbar('Đã xoá khoản 40.000đ', 'Hoàn tác');
  await act(async () => pending.reject(new Error('SQLITE_BUSY')));
  expectSnackbar('Đã xoá khoản 40.000đ', 'Hoàn tác');
  await press('Hoàn tác');
  expect((await listTransactions(yesterday, yesterday)).map(({ id }) => id)).toEqual(['B']);
  expectSummary('Chi −40.000đ · Thu +0đ');
});
