import { JSDOM } from 'jsdom';
import { act } from 'react';
import { Tabs } from 'expo-router';
import TabsLayout from '@/app/(tabs)/_layout';
import ReportRoute from '@/app/(tabs)/report';
import { DailyAllowanceCard } from '@/components/DailyAllowanceCard';
import { ProgressBar } from '@/components/ProgressBar';
import { ReportScreen } from '@/screens/ReportScreen';
import { initStorage } from '@/storage/db';
import { deleteTransaction, saveTransaction } from '@/storage/transactions';
import { categoryColors, colors } from '@/theme/colors';
import { lightSurfaces, resolveCategoryTint } from '@/theme/surfaces';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { makeTestDb } from './helpers/sqljsDb';

jest.mock('react-native', () => {
  function flatten(style) {
    return Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean).map(flatten)) : style || {};
  }

  function toCss(style) {
    const { paddingHorizontal, paddingVertical, lineHeight, ...properties } = flatten(style);
    return {
      ...properties,
      borderStyle: properties.borderStyle ?? (properties.borderWidth ? 'solid' : undefined),
      ...(paddingHorizontal === undefined ? {} : { paddingLeft: paddingHorizontal, paddingRight: paddingHorizontal }),
      ...(paddingVertical === undefined ? {} : { paddingTop: paddingVertical, paddingBottom: paddingVertical }),
      lineHeight: lineHeight === undefined ? undefined : `${lineHeight}px`,
    };
  }

  const flexView = {
    boxSizing: 'border-box', display: 'flex', flexDirection: 'column', flexShrink: 0, position: 'relative',
  };
  const View = ({ accessibilityLabel, accessibilityRole, accessibilityValue, children, pointerEvents, style }) => (
    <div
      role={accessibilityRole === 'image' ? 'img' : accessibilityRole}
      aria-label={accessibilityLabel}
      aria-valuemin={accessibilityValue?.min}
      aria-valuemax={accessibilityValue?.max}
      aria-valuenow={accessibilityValue?.now}
      style={{ ...flexView, ...toCss(style), pointerEvents }}
    >
      {children}
    </div>
  );

  return {
    AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
    StyleSheet: { create: (styles) => styles },
    View,
    ScrollView: ({ children, style, contentContainerStyle }) => (
      <View style={[style, { overflowY: 'auto', minHeight: 0 }]}>
        <View style={contentContainerStyle}>{children}</View>
      </View>
    ),
    Text: ({ accessibilityRole, children, numberOfLines, style }) => (
      <span
        role={accessibilityRole === 'header' ? 'heading' : accessibilityRole}
        data-number-of-lines={numberOfLines}
        style={{
          ...toCss(style),
          ...(numberOfLines === 1 ? { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } : {}),
        }}
      >
        {children}
      </span>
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

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireMock('react-native').View,
}));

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
  const { Children, createContext, useContext, useEffect } = jest.requireActual('react');
  const Focus = createContext(true);
  const router = { push: jest.fn() };
  const Tabs = ({ children }) => (
    <nav>
      {Children.toArray(children)
        .filter(({ props }) => props.options.href !== null)
        .map(({ props: { name, options } }) => (
          <button key={name} role="tab">{options.title}</button>
        ))}
    </nav>
  );
  Tabs.Screen = () => null;

  return {
    Focus,
    Tabs,
    useRouter: () => router,
    useFocusEffect: (callback) => {
      const focused = useContext(Focus);
      useEffect(() => focused ? callback() : undefined, [callback, focused]);
    },
  };
});

const { Focus, useRouter } = jest.requireMock('expo-router');
const router = useRouter();
const monthDates = ['2026-11-01', '2026-11-30'];
const weekDates = ['2026-11-16', '2026-11-22'];
// US25: chế độ Tháng đọc thêm tháng liền trước (prevMonthRange.from) để tính so sánh; Tuần vẫn đọc đúng tuần.
const monthReads = ['2026-10-01', '2026-11-30'];
const tc18 = [
  { id: 'an_uong', name: 'Ăn uống', amount: 757_000, display: '757.000đ', percent: 48 },
  { id: 'nha_tro', name: 'Nhà trọ & Điện nước', amount: 505_000, display: '505.000đ', percent: 32 },
  { id: 'di_chuyen', name: 'Di chuyển', amount: 142_000, display: '142.000đ', percent: 9 },
  { id: 'hoc_tap', name: 'Học tập & Tài liệu', amount: 95_000, display: '95.000đ', percent: 6 },
  { id: 'mua_sam', name: 'Mua sắm & Sinh hoạt', amount: 78_000, display: '78.000đ', percent: 5 },
];
const tc19 = [
  { name: 'Ăn uống', display: '30.000đ', percent: 60 },
  { name: 'Di chuyển', display: '20.000đ', percent: 40 },
];

let dom;
let createRoot;
let container;
let root;
let db;
let sqlRead;
let reads;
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
  router.push.mockClear();
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 10, 19, 9));
  nextId = 0;
  db = await makeTestDb();
  await initStorage(db);
  sqlRead = db.getAllAsync.bind(db);
  reads = jest.spyOn(db, 'getAllAsync');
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

async function record({ date = '2026-11-19', type = 'EXPENSE', categoryId = 'an_uong', amount }) {
  const id = `us04-${++nextId}`;
  // Cố tình ghi cùng thời điểm để phân biệt ngày phát sinh với ngày ghi.
  const stamp = '2026-11-25T02:00:00.000Z';
  await saveTransaction({ id, date, type, categoryId, amount, createdAt: stamp, updatedAt: stamp, deletedAt: null });
  return id;
}

const expense = (categoryId, amount, date) => record({ categoryId, amount, date });
const income = (amount, date) => record({ type: 'INCOME', categoryId: null, amount, date });

async function render(element) {
  await act(async () => root.render(element));
}

async function open(focused = true) {
  await render(<Focus.Provider value={focused}><ReportRoute /></Focus.Provider>);
}

const control = (name) => [...container.querySelectorAll('button')].find((button) => button.getAttribute('aria-label') === name) ?? null;
const text = (copy) => [...container.querySelectorAll('span')].find((node) => node.textContent === copy);
const chart = () => container.querySelector('[role="img"]');
const progressBars = () => [...container.querySelectorAll('[role="progressbar"]')];
const rowElements = () => progressBars().map((bar) => bar.parentElement);
const displayRows = () => rowElements().map((row) => [...row.querySelectorAll('span')].map((node) => node.textContent));
const expectedRows = (rows) => rows.map(({ name, display, percent }) => [name, `${percent}%`, display]);
// US23: màn báo cáo còn đọc bảng `categories`; chỉ đếm các lần đọc khoản (đúng ý của các ca kiểm chứng kỳ).
const readRanges = () =>
  reads.mock.calls.filter(([sql]) => /FROM transactions/.test(sql)).map(([, params]) => params);

async function press(name) {
  const button = control(name);
  expect(button).not.toBeNull();
  await act(async () => button.click());
}

function expectTotal(display) {
  expect(chart()?.getAttribute('aria-label')).toBe(`Tổng chi ${display}`);
  expect([...chart().querySelectorAll('span')].map((node) => node.textContent)).toEqual(['Tổng chi', display]);
}

function categoryArcs() {
  return [...chart().querySelectorAll('circle[stroke]')].filter((arc) => arc.getAttribute('stroke') !== colors.border);
}

function dashPair(arc) {
  return arc.getAttribute('stroke-dasharray').trim().split(/[ ,]+/).map(Number);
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

test('TC18 / AC1, AC3–AC5: báo cáo tháng mặc định, năm cung theo số tiền gốc', async () => {
  for (const [index, row] of [...tc18].reverse().entries()) {
    await expense(row.id, row.amount, index === 0 ? monthDates[0] : monthDates[1]);
  }
  await income(1_200_000);
  await expense('khac', 99_000, '2026-10-31');
  await expense('khac', 99_000, '2026-12-01');

  await open();

  expect(container.querySelector('[role="heading"]').textContent).toBe('Báo cáo');
  expect(control('Tháng này').getAttribute('aria-pressed')).toBe('true');
  expect(control('Tuần này').getAttribute('aria-pressed')).toBe('false');
  for (const label of ['Tuần này', 'Tháng này']) {
    expect(Number.parseFloat(control(label).style.minHeight)).toBeGreaterThanOrEqual(48);
  }
  expect(readRanges()).toEqual([monthReads]);
  expect(text('01/11 – 30/11')).toBeDefined();
  expectTotal('1.577.000đ');
  expect(displayRows()).toEqual(expectedRows(tc18));
  expect(text('Khác')).toBeUndefined();
  expect(text('1.200.000đ')).toBeUndefined();
  expect(container.textContent).not.toMatch(/NaN|\p{Extended_Pictographic}|\p{Emoji_Presentation}/u);
  expect(text('Tổng chi').style.fontSize).toBe(`${typography.caption.fontSize}px`);
  expect(text('1.577.000đ').style.fontSize).toBe(`${typography.sectionTitle.fontSize}px`);

  const arcs = categoryArcs();
  expect(arcs).toHaveLength(tc18.length);
  const circumference = 2 * Math.PI * Number(arcs[0].getAttribute('r'));
  let offset = 0;
  for (const [index, row] of tc18.entries()) {
    const arc = arcs[index];
    const [length, gap] = dashPair(arc);
    expect(arc.getAttribute('stroke')).toBe(categoryColors[row.id]);
    expect(length).toBeCloseTo(row.amount * circumference / 1_577_000, 8);
    expect(gap).toBeCloseTo(circumference, 8);
    expect(Number(arc.getAttribute('stroke-dashoffset'))).toBeCloseTo(-offset, 8);
    offset += length;
  }
  expect(offset).toBeCloseTo(circumference, 8);
});

test.each([16, 19, 22])('TC19 / AC2 / Focus 1: ngày %i/11 cùng tuần thứ Hai đến Chủ Nhật', async (day) => {
  jest.setSystemTime(new Date(2026, 10, day, 9));
  await expense('an_uong', 30_000, '2026-11-16');
  await expense('di_chuyen', 15_000, '2026-11-19');
  await expense('di_chuyen', 5_000, '2026-11-22');
  await expense('khac', 99_000, '2026-11-15');
  await expense('khac', 99_000, '2026-11-23');
  await income(500_000, '2026-11-18');
  await deleteTransaction(await expense('mua_sam', 40_000, '2026-11-18'));

  await open();
  await press('Tuần này');

  expect(control('Tuần này').getAttribute('aria-pressed')).toBe('true');
  expect(readRanges()).toEqual([monthReads, weekDates]);
  expect(text('16/11 – 22/11')).toBeDefined();
  expectTotal('50.000đ');
  expect(displayRows()).toEqual(expectedRows(tc19));
});

test('đổi ngày qua nửa đêm tự đọc phạm vi tháng mới và giữ định dạng ngày', async () => {
  jest.setSystemTime(new Date(2026, 10, 30, 23, 59, 59));
  await expense('an_uong', 10_000, '2026-11-30');
  await expense('an_uong', 20_000, '2026-12-01');

  await open();
  expectTotal('10.000đ');
  await act(async () => jest.advanceTimersByTime(1_100));

  expect(readRanges()).toEqual([monthReads, ['2026-11-01', '2026-12-31']]);
  expect(text('01/12 – 31/12')).toBeDefined();
  expect(text('01/11 – 30/11')).toBeUndefined();
  expectTotal('20.000đ');
});

test.each([
  ['tuần', true, weekDates],
  ['tháng', false, monthReads],
])('TC20 / AC6: %s trống hiện đúng chữ và nút ghi khoản chi', async (period, withIncome, dates) => {
  if (withIncome) await income(1_200_000);
  await open();
  if (period === 'tuần') await press('Tuần này');

  expect(readRanges().at(-1)).toEqual(dates);
  expect(text(`Chưa có khoản chi nào trong ${period} này`)).toBeDefined();
  expect(chart()).toBeNull();
  expect(progressBars()).toHaveLength(0);
  expect(Number.parseFloat(control('+ Ghi khoản chi').style.minHeight)).toBeGreaterThanOrEqual(48);
  await press('+ Ghi khoản chi');
  expect(router.push).toHaveBeenCalledTimes(1);
  expect(router.push).toHaveBeenCalledWith('/add');
});

test('AC7: một danh mục dùng Circle liền nét, đúng token và một hàng 100%', async () => {
  await expense('an_uong', 20_000);
  await expense('an_uong', 15_000);
  await open();

  expectTotal('35.000đ');
  expect(displayRows()).toEqual([['Ăn uống', '100%', '35.000đ']]);
  const arcs = categoryArcs();
  expect(arcs).toHaveLength(1);
  expect(arcs[0].getAttribute('stroke')).toBe(categoryColors.an_uong);
  expect(arcs[0].getAttribute('fill')).toBe('none');
  expect(arcs[0].hasAttribute('stroke-dasharray')).toBe(false);
  expect(arcs[0].hasAttribute('stroke-dashoffset')).toBe(false);
  expect(chart().querySelector('path')).toBeNull();
});

test('AC8: tab Báo cáo hiện và route mặc định render ReportScreen', async () => {
  const report = TabsLayout().props.children.find(({ props }) => props.name === 'report');
  expect(report.type).toBe(Tabs.Screen);
  expect(report.props.options.title).toBe('Báo cáo');
  expect(report.props.options.href).not.toBeNull();
  expect(ReportRoute().type).toBe(ReportScreen);

  await render(<TabsLayout />);
  expect([...container.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent)).toContain('Báo cáo');
});

test('Focus 2: ba danh mục bằng tiền, giữ thứ tự gốc CATEGORIES', async () => {
  await expense('an_uong', 50_000);
  await expense('di_chuyen', 50_000);
  await expense('mua_sam', 50_000);
  // SQL đọc các hàng trùng createdAt theo thứ tự nhập ngược.
  await open();

  expectTotal('150.000đ');
  expect(displayRows()).toEqual([
    ['Ăn uống', '33%', '50.000đ'],
    ['Di chuyển', '33%', '50.000đ'],
    ['Mua sắm & Sinh hoạt', '33%', '50.000đ'],
  ]);
});

test('Focus 3: Khác 1.000đ làm tròn 0% vẫn có hàng và cung hữu hạn khác 0', async () => {
  await expense('an_uong', 1_576_000);
  await expense('khac', 1_000);
  await open();

  expectTotal('1.577.000đ');
  expect(displayRows()).toEqual([['Ăn uống', '100%', '1.576.000đ'], ['Khác', '0%', '1.000đ']]);
  const arcs = categoryArcs();
  expect(arcs).toHaveLength(2);
  const tiny = arcs[1];
  const [length] = dashPair(tiny);
  expect(tiny.getAttribute('stroke')).toBe(categoryColors.khac);
  expect(Number.isFinite(length)).toBe(true);
  expect(length).toBeGreaterThan(0);
  expect(length / (2 * Math.PI * Number(tiny.getAttribute('r')))).toBeCloseTo(1_000 / 1_577_000, 10);
  expect(chart().querySelector('svg').outerHTML).not.toMatch(/NaN|Infinity/);
});

test('Focus 4: lần đọc tháng đầu trả muộn sau tuần, kết quả tuần vẫn giữ nguyên', async () => {
  await expense('an_uong', 30_000);
  await expense('khac', 99_000, '2026-11-15');
  const finishMonth = deferNextRead();
  await open();
  await press('Tuần này');
  expectTotal('30.000đ');

  await finishMonth();

  expect(readRanges()).toEqual([monthReads, weekDates]);
  expect(text('16/11 – 22/11')).toBeDefined();
  expectTotal('30.000đ');
  expect(displayRows()).toEqual([['Ăn uống', '100%', '30.000đ']]);
  expect(text('129.000đ')).toBeUndefined();
});

test('Focus 4: tháng → tuần → tháng, chỉ nhận lần đọc tháng mới nhất', async () => {
  await expense('an_uong', 30_000);
  const finishOldMonth = deferNextRead();
  await open();
  const finishWeek = deferNextRead();
  await press('Tuần này');
  await expense('khac', 99_000, '2026-11-15');
  await press('Tháng này');
  expectTotal('129.000đ');

  await finishWeek();
  await finishOldMonth();

  expect(readRanges()).toEqual([monthReads, weekDates, monthReads]);
  expect(text('01/11 – 30/11')).toBeDefined();
  expectTotal('129.000đ');
  expect(displayRows()).toEqual([['Khác', '77%', '99.000đ'], ['Ăn uống', '23%', '30.000đ']]);
});

test('quay lại focus cập nhật khoản thêm và khoản xoá, giữ bộ lọc tuần', async () => {
  const oldId = await expense('an_uong', 30_000);
  await open();
  await press('Tuần này');
  expectTotal('30.000đ');

  await open(false);
  await expense('di_chuyen', 20_000);
  await deleteTransaction(oldId);
  expect(readRanges()).toEqual([monthReads, weekDates]);
  await open();

  expect(readRanges()).toEqual([monthReads, weekDates, weekDates]);
  expect(control('Tuần này').getAttribute('aria-pressed')).toBe('true');
  expectTotal('20.000đ');
  expect(displayRows()).toEqual([['Di chuyển', '100%', '20.000đ']]);
});

test('Focus 5: khung 360px, sáu hàng hai dòng, màu đi cùng tên và số, hàng bấm được mở chi tiết (US25 AC4)', async () => {
  const allRows = [...tc18, { id: 'khac', name: 'Khác', amount: 1_000, display: '1.000đ', percent: 0 }];
  for (const row of allRows) await expense(row.id, row.amount);
  await open();

  expect(container.style.width).toBe('360px');
  expect(displayRows()).toEqual(expectedRows(allRows));
  expect([...container.querySelectorAll('button')].map((button) => button.getAttribute('aria-label')))
    .toEqual([
      'Tuần này',
      'Tháng này',
      'Kỳ trước',
      'Kỳ sau',
      'Biểu đồ cột',
      'Biểu đồ đường',
      'Mốc 01/11 – 07/11',
      'Mốc 08/11 – 14/11',
      'Mốc 15/11 – 21/11',
      'Mốc 22/11 – 28/11',
      'Mốc 29/11 – 30/11',
      ...allRows.map((row) => row.name),
      'Hạn mức danh mục',
    ]);
  const rows = rowElements();
  expect(rows).toHaveLength(6);
  const card = rows[0].closest('button').parentElement;
  expect(card.style.padding).toBe(`${spacing.card}px`);
  expect(card.parentElement.style.paddingLeft).toBe(`${spacing.page}px`);
  expect(card.parentElement.style.paddingRight).toBe(`${spacing.page}px`);
  for (const [index, row] of rows.entries()) {
    const [top, bar] = row.children;
    const [labelGroup, percent, amount] = top.children;
    const [dot, label] = labelGroup.children;
    const expected = allRows[index];
    expect(row.childElementCount).toBe(2);
    expect(row.style.flexDirection).toBe('column');
    expect(top.style.flexDirection).toBe('row');
    expect(top.childElementCount).toBe(3);
    expect(labelGroup.style.flex).toBe('1 1 0%');
    expect(Number.parseFloat(labelGroup.style.minWidth)).toBe(0);
    expect(labelGroup.style.flexShrink).toBe('1');
    expect(label.style.flexShrink).toBe('1');
    expect(Number.parseFloat(label.style.minWidth)).toBe(0);
    expect(label.dataset.numberOfLines).toBe('1');
    expect(percent.style.flexShrink).toBe('0');
    expect(amount.style.flexShrink).toBe('0');
    expect(dot.style.width).toBe(dot.style.height);
    expect(Number.parseFloat(dot.style.borderRadius)).toBeGreaterThan(0);
    const token = document.createElement('div');
    token.style.backgroundColor = categoryColors[expected.id];
    const badgeToken = document.createElement('div');
    badgeToken.style.backgroundColor = resolveCategoryTint(expected.id, lightSurfaces);
    expect(dot.style.backgroundColor).toBe(badgeToken.style.backgroundColor);
    expect(bar.getAttribute('role')).toBe('progressbar');
    expect(bar.getAttribute('aria-valuenow')).toBe(String(expected.percent));
    expect(bar.firstElementChild.style.width).toBe(`${expected.percent}%`);
    expect(bar.firstElementChild.style.backgroundColor).toBe(token.style.backgroundColor);
    const pressable = row.closest('button');
    expect(pressable.getAttribute('aria-label')).toBe(expected.name);
    expect(Number.parseFloat(pressable.style.minHeight)).toBeGreaterThanOrEqual(48);
    expect(row.querySelector('button')).toBeNull();
  }
});

test('lỗi SQL thực hiện truy vấn khi bảng tạm không tồn tại, Thử lại khôi phục báo cáo', async () => {
  await expense('an_uong', 30_000);
  await db.execAsync('ALTER TABLE transactions RENAME TO temporarily_unavailable');
  await open();

  expect(text('Không tải được báo cáo.')).toBeDefined();
  expect(chart()).toBeNull();
  await db.execAsync('ALTER TABLE temporarily_unavailable RENAME TO transactions');
  await press('Thử lại');

  expect(readRanges()).toEqual([monthReads, monthReads]);
  expect(text('Không tải được báo cáo.')).toBeUndefined();
  expect(control('Thử lại')).toBeNull();
  expectTotal('30.000đ');
});

test('ProgressBar giữ safe mặc định, màu tone và clamp 100% khi DailyAllowanceCard vượt ngân sách', async () => {
  await render(
    <>
      <ProgressBar percent={40} />
      <ProgressBar percent={80} tone="warning" />
      <DailyAllowanceCard
        allowance={{ status: 'SAFE', remainingToday: 50_000 }}
        monthUsage={{ percent: 40, used: 40_000, base: 100_000 }}
        onSetBudget={jest.fn()}
      />
      <DailyAllowanceCard
        allowance={{ status: 'OUT_OF_BUDGET' }}
        monthUsage={{ percent: 120, used: 120_000, base: 100_000 }}
        onSetBudget={jest.fn()}
      />
    </>,
  );

  expect(progressBars().map((bar) => bar.getAttribute('aria-valuenow'))).toEqual(['40', '80', '40', '100']);
  const sample = document.createElement('div');
  const expectedColors = [colors.success, colors.warning, lightSurfaces.heroProgressFill, lightSurfaces.heroOverFill].map((color) => {
    sample.style.backgroundColor = color;
    return sample.style.backgroundColor;
  });
  expect(progressBars().map((bar) => bar.firstElementChild.style.backgroundColor)).toEqual(expectedColors);
  expect(text('Ngân sách tháng đã dùng 120% (120.000đ / 100.000đ)')).toBeDefined();
});
