import { JSDOM } from 'jsdom';
import { act } from 'react';
import RootLayout from '@/app/_layout';
import ReportRoute from '@/app/(tabs)/report';
import ReportCategoryRoute from '@/app/report-category';
import EditRoute from '@/app/edit/[id]';
import { ReportCategoryDetailScreen } from '@/screens/ReportCategoryDetailScreen';
import { ReportScreen } from '@/screens/ReportScreen';
import { syncReminders } from '@/reminder/scheduler';
import { ensureAppMeta } from '@/storage/appMeta';
import { initStorage } from '@/storage/db';
import { openAppDb } from '@/storage/openAppDb';
import { getTransaction, saveTransaction } from '@/storage/transactions';
import { makeTestDb } from './helpers/sqljsDb';

jest.mock('react-native', () => {
  function flatten(style) {
    return Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean).map(flatten)) : style || {};
  }

  function toCss(style) {
    const { paddingHorizontal, paddingVertical, lineHeight, ...properties } = flatten(style);
    return {
      ...properties,
      ...(paddingHorizontal === undefined ? {} : { paddingLeft: paddingHorizontal, paddingRight: paddingHorizontal }),
      ...(paddingVertical === undefined ? {} : { paddingTop: paddingVertical, paddingBottom: paddingVertical }),
      lineHeight: lineHeight === undefined ? undefined : `${lineHeight}px`,
    };
  }

  const flexView = { boxSizing: 'border-box', display: 'flex', flexDirection: 'column', flexShrink: 0, position: 'relative' };
  const View = ({ accessibilityLabel, accessibilityRole, accessibilityValue, children, ref, style }) => (
    <div
      ref={ref}
      role={accessibilityRole === 'image' ? 'img' : accessibilityRole}
      aria-label={accessibilityLabel}
      aria-valuemin={accessibilityValue?.min}
      aria-valuemax={accessibilityValue?.max}
      aria-valuenow={accessibilityValue?.now}
      style={{ ...flexView, ...toCss(style) }}
    >
      {children}
    </div>
  );

  return {
    AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
    PanResponder: { create: () => ({ panHandlers: {} }) },
    StyleSheet: { create: (styles) => styles },
    View,
    ScrollView: ({ children, style, contentContainerStyle }) => (
      <View style={style}>
        <View style={contentContainerStyle}>{children}</View>
      </View>
    ),
    FlatList: ({ data, renderItem, keyExtractor, ListHeaderComponent, ItemSeparatorComponent, style, contentContainerStyle }) => (
      <View style={style}>
        <View style={contentContainerStyle}>
          {ListHeaderComponent}
          {data.map((item, index) => (
            <div key={keyExtractor(item)}>
              {index > 0 && ItemSeparatorComponent ? <ItemSeparatorComponent /> : null}
              {renderItem({ item })}
            </div>
          ))}
        </View>
      </View>
    ),
    TextInput: ({ accessibilityLabel, value, onChangeText, onFocus, onBlur }) => (
      <input aria-label={accessibilityLabel} value={value} onChange={() => {}}
        onInput={(event) => onChangeText(event.currentTarget.value)} onFocus={onFocus} onBlur={onBlur} />
    ),
    Modal: ({ visible, children }) => (visible ? <div role="dialog">{children}</div> : null),
    Text: ({ accessibilityRole, children, style }) => (
      <span role={accessibilityRole === 'header' ? 'heading' : accessibilityRole} style={toCss(style)}>{children}</span>
    ),
    Pressable: ({ accessibilityLabel, accessibilityState, children, disabled, onPress, style }) => (
      <button
        type="button"
        aria-label={accessibilityLabel}
        aria-pressed={accessibilityState?.selected}
        disabled={disabled}
        onClick={onPress}
        style={{ ...flexView, ...toCss(typeof style === 'function' ? style({ pressed: false }) : style) }}
      >
        {children}
      </button>
    ),
  };
});

jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireMock('react-native').View }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('@/storage/openAppDb', () => ({ openAppDb: jest.fn() }));
jest.mock('@/reminder/scheduler', () => ({
  subscribeReminderTap: jest.fn(() => () => {}),
  syncReminders: jest.fn(),
}));

// ReportScreen nạp firstOpenDate bằng import() động; Jest không có --experimental-vm-modules nên import() bị từ chối
// và màn rơi về nhánh best-effort (firstOpenDate = hôm nay). Ép firstOpenDate ở lớp logic để kiểm chứng điều hướng kỳ quá khứ.
let mockFirstOpenDate = '2026-09-10';
jest.mock('@/logic/reportPeriods', () => {
  const actual = jest.requireActual('@/logic/reportPeriods');
  const pick = (original) => (mockFirstOpenDate === null ? original : mockFirstOpenDate);
  return {
    ...actual,
    resolveReportPeriod: (period, offset, today, first) => actual.resolveReportPeriod(period, offset, today, pick(first)),
    stepReportPeriod: (period, offset, delta, today, first) => actual.stepReportPeriod(period, offset, delta, today, pick(first)),
  };
});

jest.mock('react-native-svg', () => {
  const Svg = ({ children, ...props }) => <svg {...props}>{children}</svg>;
  const element = (Tag) => ({ rotation, origin, transform, ...props }) => {
    const center = origin?.replaceAll(',', ' ') ?? '0 0';
    const rotated = rotation === undefined ? transform : `rotate(${rotation} ${center})`;
    return <Tag {...props} transform={rotated} />;
  };
  return { __esModule: true, default: Svg, Svg, Circle: element('circle'), Path: element('path'), G: element('g') };
});

jest.mock('expo-router', () => {
  const { createContext, useContext, useEffect, useState } = jest.requireActual('react');
  const RouteContext = createContext({ params: {}, focused: true });
  const router = { back: jest.fn(), push: jest.fn(), dismissTo: jest.fn(), setParams: jest.fn(), replace: jest.fn() };

  function Stack({ children }) {
    return <div data-registered-routes={children.map((child) => child.props.name).join(',')} />;
  }
  Stack.Screen = () => null;

  function TestRouter({ screens, initialRoutes }) {
    const [routes, setRoutes] = useState(initialRoutes);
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
    return routes.map(({ pathname, params }, index) => (
      <RouteContext.Provider key={`${pathname}#${index}`} value={{ params: params ?? {}, focused: index === routes.length - 1 }}>
        <div hidden={index !== routes.length - 1}>{screens[pathname]}</div>
      </RouteContext.Provider>
    ));
  }

  return {
    Stack,
    TestRouter,
    useRouter: () => router,
    useLocalSearchParams: () => useContext(RouteContext).params,
    useFocusEffect: (callback) => {
      const { focused } = useContext(RouteContext);
      useEffect(() => (focused ? callback() : undefined), [callback, focused]);
    },
    usePreventRemove: () => () => {},
  };
});

const { TestRouter, useRouter } = jest.requireMock('expo-router');
const router = useRouter();
const today = '2026-11-20';
const firstOpenDate = '2026-09-10';
const monthNov = { from: '2026-11-01', to: '2026-11-30' };
const monthOct = { from: '2026-10-01', to: '2026-10-31' };

let dom;
let createRoot;
let container;
let root;
let db;
let reads;
let sqlRead;
let nextId;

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
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 10, 20, 12, 0));
  nextId = 0;
  mockFirstOpenDate = '2026-09-10';
  db = await makeTestDb();
  openAppDb.mockResolvedValue(db);
  await initStorage(db);
  sqlRead = db.getAllAsync.bind(db);
  reads = jest.spyOn(db, 'getAllAsync');
  await ensureAppMeta(firstOpenDate);
  container = document.createElement('main');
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

// ---------- helpers ----------
const visible = (selector) => [...container.querySelectorAll(selector)].filter((node) => !node.closest('[hidden]'));
const button = (label) => visible('button').find((node) => node.getAttribute('aria-label') === label);
const text = (copy) => visible('span').find((node) => node.textContent === copy);
const chart = () => visible('[role="img"]')[0];
const heading = () => visible('[role="heading"]').map((node) => node.textContent);
const screenText = () => visible('span').map((node) => node.textContent).join('|');
// US23: màn báo cáo còn đọc bảng `categories`; chỉ đếm các lần đọc khoản (đúng ý của các ca kiểm chứng kỳ).
const readRanges = () =>
  reads.mock.calls.filter(([sql]) => /FROM transactions/.test(sql)).map(([, params]) => params);

async function seed({ date, amount, categoryId = 'an_uong', type = 'EXPENSE', note, createdAt, deletedAt = null }) {
  const id = `us25-${++nextId}`;
  const stamp = createdAt ?? `${date}T05:00:00.000Z`;
  await saveTransaction({
    id,
    date,
    type,
    categoryId: type === 'EXPENSE' ? categoryId : null,
    amount,
    note,
    createdAt: stamp,
    updatedAt: stamp,
    deletedAt,
  });
  return id;
}

const REPORT = { pathname: '/report', params: {} };
const screens = () => ({
  '/': <div>Home</div>,
  '/history': <div>History</div>,
  '/report': <ReportRoute />,
  '/report-category': <ReportCategoryRoute />,
  '/edit/[id]': <EditRoute />,
});

function mount(initialRoutes = [REPORT]) {
  return act(async () => {
    root.render(<TestRouter screens={screens()} initialRoutes={initialRoutes} />);
    // ReportScreen nạp firstOpenDate bằng import() động: cho nó (và các lần đọc SQLite) chạy xong trong act.
    await jest.advanceTimersByTimeAsync(10);
  });
}

async function press(...labels) {
  for (const label of labels) {
    const control = button(label);
    expect(control).toBeDefined();
    expect(control.disabled).toBe(false);
    await act(async () => control.click());
  }
}

async function pressDisabled(label) {
  const control = button(label);
  expect(control?.disabled).toBe(true);
  await act(async () => control.click());
}

async function doublePress(label) {
  const control = button(label);
  expect(control?.disabled).toBe(false);
  await act(async () => {
    control.click();
    control.click();
  });
}

function deferNextRead() {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  reads.mockImplementationOnce(async (...args) => {
    const snapshot = await sqlRead(...args);
    await gate;
    return snapshot;
  });
  return () => act(async () => release());
}

function expectTotal(display) {
  expect(chart()?.getAttribute('aria-label')).toBe(`Tổng chi ${display}`);
}

const topLine = (copy) => expect(text(copy)).toBeDefined();
const cashflowCard = () => text('Thu – Chi kỳ này')?.parentElement;

// Dữ liệu chuẩn: tháng 11 Chi 2.000.000đ (Ăn uống 960.000đ = 48%), Thu 3.700.000đ; tháng 10 Chi 2.500.000đ.
async function seedCashflow({ octoberExpense = 2_500_000 } = {}) {
  await seed({ date: '2026-11-02', amount: 400_000, note: 'an1', createdAt: '2026-11-02T01:00:00.000Z' });
  await seed({ date: '2026-11-10', amount: 300_000, note: 'an2', createdAt: '2026-11-10T01:00:00.000Z' });
  await seed({ date: '2026-11-18', amount: 260_000, note: 'an3', createdAt: '2026-11-18T01:00:00.000Z' });
  await seed({ date: '2026-11-05', amount: 640_000, categoryId: 'nha_tro' });
  await seed({ date: '2026-11-06', amount: 400_000, categoryId: 'di_chuyen' });
  await seed({ date: '2026-11-03', amount: 3_700_000, type: 'INCOME' });
  // Nhiễu: khoản đã xoá, tháng 10 và tháng 12 không được lẫn vào tháng 11.
  await seed({ date: '2026-11-07', amount: 777_000, deletedAt: '2026-11-08T00:00:00.000Z' });
  await seed({ date: '2026-12-01', amount: 555_000 });
  if (octoberExpense > 0) await seed({ date: '2026-10-12', amount: octoberExpense, categoryId: 'khac' });
}

// ---------- AC1 ----------
test('AC1: điều hướng tháng từ Tháng 11 về Tháng 09 và dừng ở biên firstOpenDate', async () => {
  await mount();

  expect(text('Tháng 11/2026')).toBeDefined();
  expect(text('01/11 – 30/11')).toBeDefined();
  expect(button('Kỳ sau').disabled).toBe(true);
  expect(button('Kỳ trước').disabled).toBe(false);
  for (const label of ['Kỳ trước', 'Kỳ sau']) {
    expect(Number.parseFloat(button(label).style.width)).toBeGreaterThanOrEqual(48);
    expect(Number.parseFloat(button(label).style.height)).toBeGreaterThanOrEqual(48);
  }

  await press('Kỳ trước');
  expect(text('Tháng 10/2026')).toBeDefined();
  expect(text('01/10 – 31/10')).toBeDefined();
  expect(button('Kỳ sau').disabled).toBe(false);
  await press('Kỳ trước');
  expect(text('Tháng 09/2026')).toBeDefined();
  expect(button('Kỳ trước').disabled).toBe(true);
  await pressDisabled('Kỳ trước');
  expect(text('Tháng 09/2026')).toBeDefined();

  await press('Kỳ sau', 'Kỳ sau');
  expect(text('Tháng 11/2026')).toBeDefined();
  expect(button('Kỳ sau').disabled).toBe(true);
});

test('AC1 / Focus: bấm Kỳ trước hai lần cùng tick không vượt quá Tháng 09/2026', async () => {
  await mount();
  await press('Kỳ trước'); // Tháng 10, còn đúng một bước lùi
  expect(text('Tháng 10/2026')).toBeDefined();

  await doublePress('Kỳ trước');

  expect(text('Tháng 09/2026')).toBeDefined();
  expect(text('Tháng 08/2026')).toBeUndefined();
  expect(button('Kỳ trước').disabled).toBe(true);
  expect(readRanges().every(([from]) => from >= '2026-08-01')).toBe(true);

  // Đối xứng: hai lần bấm Kỳ sau từ Tháng 10 không vượt quá Tháng 11.
  await press('Kỳ sau');
  await press('Kỳ trước');
  await doublePress('Kỳ sau');
  expect(text('Tháng 11/2026')).toBeDefined();
  expect(text('Tháng 12/2026')).toBeUndefined();
  expect(button('Kỳ sau').disabled).toBe(true);
});

test('AC1: Tuần này đặt lại về tuần hiện tại, lùi/tiến tuần dừng đúng biên và Tháng này về lại kỳ hiện tại', async () => {
  await mount();
  await press('Kỳ trước', 'Tuần này');

  expect(text('16/11 – 22/11')).toBeDefined();
  expect(button('Kỳ sau').disabled).toBe(true);
  expect(text('Tháng 10/2026')).toBeUndefined();
  expect(readRanges().at(-1)).toEqual(['2026-11-16', '2026-11-22']);

  // firstOpenDate 10/09/2026 nằm trong tuần 07/09 – 13/09: 10 bước lùi.
  for (let step = 0; step < 9; step += 1) await press('Kỳ trước');
  expect(button('Kỳ trước').disabled).toBe(false);
  await doublePress('Kỳ trước');
  expect(text('07/09 – 13/09')).toBeDefined();
  expect(button('Kỳ trước').disabled).toBe(true);
  expect(readRanges().at(-1)).toEqual(['2026-09-07', '2026-09-13']);

  await doublePress('Kỳ sau');
  await press('Kỳ sau', 'Kỳ sau', 'Kỳ sau', 'Kỳ sau', 'Kỳ sau', 'Kỳ sau', 'Kỳ sau', 'Kỳ sau');
  expect(text('16/11 – 22/11')).toBeDefined();
  expect(button('Kỳ sau').disabled).toBe(true);

  await press('Kỳ trước', 'Tháng này');
  expect(text('Tháng 11/2026')).toBeDefined();
  expect(button('Kỳ sau').disabled).toBe(true);
});

test('AC1: chưa đọc được firstOpenDate thì chỉ xem được kỳ hiện tại (best-effort, không crash)', async () => {
  mockFirstOpenDate = null;
  await mount();

  expect(text('Tháng 11/2026')).toBeDefined();
  expect(button('Kỳ trước').disabled).toBe(true);
  expect(button('Kỳ sau').disabled).toBe(true);
});

// ---------- AC2 ----------
test('AC2: dòng kết luận danh mục chi nhiều nhất nằm dưới DonutChart', async () => {
  await seedCashflow();
  await mount();

  expectTotal('2.000.000đ');
  const line = text('Ăn uống là danh mục chi nhiều nhất (48%)');
  expect(line).toBeDefined();
  // Dòng kết luận nằm sau biểu đồ trong cùng thẻ.
  expect(chart().parentElement.parentElement).toBe(line.parentElement);
  expect(line.parentElement.children[1]).toBe(line);
  expect(container.textContent).not.toMatch(/NaN|Infinity|\p{Extended_Pictographic}/u);
});

test('AC2: không có khoản chi thì không hiện dòng kết luận mà giữ EmptyState của US04', async () => {
  await seed({ date: '2026-11-03', amount: 500_000, type: 'INCOME' });
  await mount();

  expect(text('Chưa có khoản chi nào trong tháng này')).toBeDefined();
  expect(screenText()).not.toContain('danh mục chi nhiều nhất');
  expect(cashflowCard()).toBeUndefined();
});

// ---------- AC3 / Focus #1 ----------
test('AC3: thẻ Thu – Chi tháng 11 và so sánh Giảm 20% so với tháng trước', async () => {
  await seedCashflow();
  await mount();

  const card = cashflowCard();
  expect(card).toBeDefined();
  expect([...card.querySelectorAll('span')].map((node) => node.textContent)).toEqual([
    'Thu – Chi kỳ này',
    'Tổng thu', '+3.700.000đ',
    'Tổng chi', '−2.000.000đ',
    'Chênh lệch', '+1.700.000đ',
    'Thu',
    'Chi kỳ này',
    'Chi kỳ trước',
    'Giảm 20% so với tháng trước',
  ]);
  // Tháng 12 / tháng 10 / khoản đã xoá không lẫn vào thẻ.
  expect(readRanges()).toEqual([['2026-10-01', '2026-11-30']]);
});

test.each([
  [2_000_000, 'Bằng tháng trước'],
  [1_600_000, 'Tăng 25% so với tháng trước'],
])('AC3: tháng trước chi %i đ hiện đúng dòng "%s"', async (octoberExpense, expected) => {
  await seedCashflow({ octoberExpense });
  await mount();
  expect(text(expected)).toBeDefined();
});

test('AC3 / Focus #1: tháng trước chi 0 thì ẩn dòng so sánh, không có NaN/Infinity', async () => {
  await seedCashflow({ octoberExpense: 0 });
  await mount();

  const card = cashflowCard();
  expect(card).toBeDefined();
  expect(card.textContent).toContain('−2.000.000đ');
  expect(screenText()).not.toMatch(/so với tháng trước|Bằng tháng trước/);
  expect(container.textContent).not.toMatch(/NaN|Infinity/);
});

test('AC3: chênh lệch âm hiện −đ và chi 0 trong tháng vẫn không chia cho 0', async () => {
  await seed({ date: '2026-11-03', amount: 100_000, type: 'INCOME' });
  await seed({ date: '2026-11-04', amount: 350_000 });
  await mount();

  expect([...cashflowCard().querySelectorAll('span')].map((node) => node.textContent)).toEqual([
    'Thu – Chi kỳ này', 'Tổng thu', '+100.000đ', 'Tổng chi', '−350.000đ', 'Chênh lệch', '−250.000đ',
    'Thu', 'Chi kỳ này',
  ]);
});

test('AC3: chế độ Tuần này không hiện thẻ Thu – Chi và chỉ đọc đúng phạm vi tuần', async () => {
  await seedCashflow();
  await seed({ date: '2026-11-17', amount: 50_000, categoryId: 'di_chuyen' });
  await mount();
  expect(cashflowCard()).toBeDefined();

  await press('Tuần này');

  expect(cashflowCard()).toBeUndefined();
  expect(screenText()).not.toMatch(/Tổng thu|so với tháng trước/);
  expect(readRanges().at(-1)).toEqual(['2026-11-16', '2026-11-22']);
  expectTotal('310.000đ'); // an3 260.000đ (18/11) + di_chuyen 50.000đ (17/11)
  expect(text('Chưa có khoản chi nào trong tuần này')).toBeUndefined();
});

// ---------- AC4 ----------
test('AC4: bấm hàng Ăn uống mở /report-category với categoryId, from, to của kỳ đang xem', async () => {
  await seedCashflow();
  await mount();
  const row = button('Ăn uống');
  expect(Number.parseFloat(row.style.minHeight)).toBeGreaterThanOrEqual(48);

  await press('Ăn uống');
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/report-category',
    params: { categoryId: 'an_uong', from: '2026-11-01', to: '2026-11-30' },
  });
});

test('AC4: ở kỳ quá khứ và chế độ tuần, params mang đúng from/to của kỳ', async () => {
  await seed({ date: '2026-10-12', amount: 90_000, categoryId: 'di_chuyen' });
  await mount();
  await press('Kỳ trước', 'Di chuyển');
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/report-category',
    params: { categoryId: 'di_chuyen', ...monthOct },
  });
});

test('AC4: ReportCategoryDetailScreen hiện tiêu đề, dòng phụ, tóm tắt và chỉ khoản chi an_uong trong kỳ', async () => {
  await seedCashflow();
  await mount();
  await press('Ăn uống');

  expect(heading()).toEqual(['Ăn uống']);
  expect(text('01/11 – 30/11')).toBeDefined();
  expect(text('−960.000đ')).toBeDefined();
  expect(text('48% tổng chi · 3 khoản')).toBeDefined();
  const rows = visible('button').map((node) => node.getAttribute('aria-label')).filter((label) => /[−+][\d.]+đ$/.test(label));
  // createdAt DESC: an3 (18/11) → an2 (10/11) → an1 (02/11); không có Nhà trọ, Di chuyển, thu nhập, đã xoá, tháng 10/12.
  expect(rows).toHaveLength(3);
  expect(rows[0]).toMatch(/^an3, \d{2}:\d{2}, −260\.000đ$/);
  expect(rows[1]).toMatch(/^an2, \d{2}:\d{2}, −300\.000đ$/);
  expect(rows[2]).toMatch(/^an1, \d{2}:\d{2}, −400\.000đ$/);
  expect(screenText()).not.toMatch(/640\.000đ|777\.000đ|555\.000đ|3\.700\.000đ/);
  expect(container.textContent).not.toMatch(/NaN|\p{Extended_Pictographic}/u);
  expect(Number.parseFloat(button('Quay lại').style.height)).toBeGreaterThanOrEqual(48);

  await press('Quay lại');
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(text('Tháng 11/2026')).toBeDefined();
});

test.each([
  ['thiếu categoryId', { from: '2026-11-01', to: '2026-11-30' }],
  ['categoryId lạ', { categoryId: 'khong_co', from: '2026-11-01', to: '2026-11-30' }],
  ['thiếu from', { categoryId: 'an_uong', to: '2026-11-30' }],
  ['sai định dạng ngày', { categoryId: 'an_uong', from: '01/11/2026', to: '2026-11-30' }],
  ['from > to', { categoryId: 'an_uong', from: '2026-11-30', to: '2026-11-01' }],
  ['không có params', {}],
])('AC4: params %s thì router.back() đúng 1 lần, không crash', async (_name, params) => {
  await mount([REPORT, { pathname: '/report-category', params }]);
  await act(async () => jest.advanceTimersByTime(1_000));

  expect(router.back).toHaveBeenCalledTimes(1);
  expect(router.dismissTo).not.toHaveBeenCalled();
  expect(container.textContent).not.toMatch(/NaN|undefined|Infinity/);
});

test('AC4: params lỗi vẫn đóng đúng 1 lần khi render lại màn chi tiết', async () => {
  const params = { categoryId: 'an_uong', from: 'x', to: 'y' };
  await act(async () => root.render(
    <TestRouter screens={{ '/report-category': <ReportCategoryDetailScreen /> }} initialRoutes={[{ pathname: '/report-category', params }]} />,
  ));
  await act(async () => root.render(
    <TestRouter screens={{ '/report-category': <ReportCategoryDetailScreen /> }} initialRoutes={[{ pathname: '/report-category', params }]} />,
  ));
  expect(router.back).toHaveBeenCalledTimes(1);
});

// ---------- AC5 / Focus #3 ----------
const detailRoute = { pathname: '/report-category', params: { categoryId: 'an_uong', ...monthNov } };
const itemButton = (note) => visible('button').find((node) => node.getAttribute('aria-label')?.startsWith(`${note}, `));

test('AC5: bấm một khoản mở /edit/[id] với from: report-detail', async () => {
  await seedCashflow();
  const id = await seed({ date: '2026-11-19', amount: 50_000, note: 'an4', createdAt: '2026-11-19T01:00:00.000Z' });
  await mount([REPORT, detailRoute]);
  expect(text('49% tổng chi · 4 khoản')).toBeDefined(); // 1.010.000đ / 2.050.000đ

  await act(async () => itemButton('an4').click());
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/edit/[id]', params: { id, from: 'report-detail' } });
  expect(text('Sửa khoản chi')).toBeDefined();
});

test('AC5: lưu từ report-detail gọi router.back() (không dismissTo) và chi tiết tải lại số mới', async () => {
  await seedCashflow();
  await mount([REPORT, detailRoute]);
  await act(async () => itemButton('an3').click());

  await press('Xoá lùi', '1', 'Lưu thay đổi');

  expect(router.back).toHaveBeenCalledTimes(1);
  expect(router.dismissTo).not.toHaveBeenCalled();
  expect(heading()).toEqual(['Ăn uống']);
  expect(itemButton('an3').getAttribute('aria-label')).toMatch(/−260\.001đ$/);
  expect(text('−960.001đ')).toBeDefined();
});

test('AC5: xoá từ report-detail gọi router.back() và chi tiết tự bỏ khoản đã xoá', async () => {
  await seedCashflow();
  const id = await seed({ date: '2026-11-19', amount: 50_000, note: 'an4', createdAt: '2026-11-19T01:00:00.000Z' });
  await mount([REPORT, detailRoute]);
  await act(async () => itemButton('an4').click());

  await press('Xoá khoản này');

  expect(router.back).toHaveBeenCalledTimes(1);
  expect(router.dismissTo).not.toHaveBeenCalled();
  expect(itemButton('an4')).toBeUndefined();
  expect((await getTransaction(id)).deletedAt).not.toBeNull();
  expect(text('−960.000đ')).toBeDefined();
});

test.each([
  ['history', '/history', { edited: '1' }],
  [undefined, '/', { edited: '1' }],
])('AC5: from=%s vẫn lưu về %s bằng dismissTo, không dùng router.back()', async (from, path, params) => {
  const id = await seed({ date: '2026-11-19', amount: 30_000, note: 'x' });
  await mount([
    { pathname: '/', params: {} },
    { pathname: '/history', params: {} },
    { pathname: '/edit/[id]', params: from ? { id, from } : { id } },
  ]);

  await press('Xoá lùi', '1', 'Lưu thay đổi');

  expect(router.dismissTo).toHaveBeenLastCalledWith({ pathname: path, params });
  expect(router.back).not.toHaveBeenCalled();
});

test.each([
  ['history', '/history'],
  [undefined, '/'],
])('AC5: from=%s vẫn xoá về %s bằng dismissTo kèm deletedId', async (from, path) => {
  const id = await seed({ date: '2026-11-19', amount: 30_000, note: 'x' });
  await mount([
    { pathname: '/', params: {} },
    { pathname: '/history', params: {} },
    { pathname: '/edit/[id]', params: from ? { id, from } : { id } },
  ]);

  await press('Xoá khoản này');

  expect(router.dismissTo).toHaveBeenLastCalledWith({ pathname: path, params: { deletedId: id, deletedAmount: '30000' } });
  expect(router.back).not.toHaveBeenCalled();
});

test('AC5 / Focus #3: xoá hết khoản của danh mục → EmptyState, Quay lại báo cáo, danh mục biến mất khỏi ReportScreen', async () => {
  await seedCashflow();
  await mount();
  await press('Ăn uống');
  expect(text('48% tổng chi · 3 khoản')).toBeDefined();

  for (const note of ['an3', 'an2', 'an1']) {
    await act(async () => itemButton(note).click());
    await press('Xoá khoản này');
  }

  expect(text('Không còn khoản chi nào trong mục này')).toBeDefined();
  expect(screenText()).not.toMatch(/tổng chi · /);
  expect(Number.parseFloat(button('Quay lại báo cáo').style.minHeight)).toBeGreaterThanOrEqual(48);
  const backCalls = router.back.mock.calls.length;

  await press('Quay lại báo cáo');

  expect(router.back).toHaveBeenCalledTimes(backCalls + 1);
  expect(text('Tháng 11/2026')).toBeDefined();
  expect(button('Ăn uống')).toBeUndefined();
  expect(button('Nhà trọ & Điện nước')).toBeDefined();
  expectTotal('1.040.000đ');
});

test('AC5: lỗi đọc SQLite ở chi tiết hiện EmptyState + Thử lại và khôi phục', async () => {
  await seedCashflow();
  await db.execAsync('ALTER TABLE transactions RENAME TO temporarily_unavailable');
  await mount([REPORT, detailRoute]);

  expect(text('Không tải được dữ liệu. Thử mở lại app.')).toBeDefined();
  expect(text('Không còn khoản chi nào trong mục này')).toBeUndefined();
  expect(Number.parseFloat(button('Thử lại').style.minHeight)).toBeGreaterThanOrEqual(48);

  await db.execAsync('ALTER TABLE temporarily_unavailable RENAME TO transactions');
  await press('Thử lại');

  expect(text('Không tải được dữ liệu. Thử mở lại app.')).toBeUndefined();
  expect(text('48% tổng chi · 3 khoản')).toBeDefined();
});

// ---------- AC6 / Focus #2 ----------
test('AC6 / Focus #2: query tháng 11 resolve trễ sau tháng 10 không ghi đè dữ liệu tháng 10', async () => {
  await seed({ date: '2026-11-05', amount: 30_000 });
  await seed({ date: '2026-10-12', amount: 70_000, categoryId: 'di_chuyen' });
  const finishNov = deferNextRead();
  await mount();
  expect(chart()).toBeUndefined();

  await press('Kỳ trước');
  expect(text('Tháng 10/2026')).toBeDefined();
  expectTotal('70.000đ');

  await finishNov();

  expect(text('Tháng 10/2026')).toBeDefined();
  expectTotal('70.000đ');
  expect(screenText()).not.toContain('30.000đ');
  expect(button('Di chuyển')).toBeDefined();
  expect(button('Ăn uống')).toBeUndefined();
});

test('AC6 / Focus #2: A → B → A (tháng 11 → 10 → 11) chỉ nhận lần đọc tháng 11 mới nhất', async () => {
  await seed({ date: '2026-11-05', amount: 30_000 });
  await seed({ date: '2026-10-12', amount: 70_000, categoryId: 'di_chuyen' });
  const finishOldNov = deferNextRead();
  await mount();
  const finishOct = deferNextRead();
  await press('Kỳ trước');
  await press('Kỳ sau');
  expect(text('Tháng 11/2026')).toBeDefined();
  expectTotal('30.000đ');

  await finishOct();
  await finishOldNov();

  expect(text('Tháng 11/2026')).toBeDefined();
  expectTotal('30.000đ');
  expect(button('Ăn uống')).toBeDefined();
  expect(button('Di chuyển')).toBeUndefined();
  expect(readRanges()).toHaveLength(3);
});

test('AC6: route report-category export đúng màn và _layout đăng ký report-category', async () => {
  expect(ReportCategoryRoute().type).toBe(ReportCategoryDetailScreen);
  expect(ReportRoute().type).toBe(ReportScreen);

  await act(async () => root.render(<RootLayout />));
  const registered = container.querySelector('[data-registered-routes]')?.getAttribute('data-registered-routes');
  expect(registered?.split(',')).toContain('report-category');
  expect(registered?.split(',')).toContain('history');
});
