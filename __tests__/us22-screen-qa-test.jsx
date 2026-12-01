import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { act } from 'react';
import { useRouter } from 'expo-router';
import AddRoute from '@/app/add';
import HistoryRoute from '@/app/history';
import EditRoute from '@/app/edit/[id]';
import ReportRoute from '@/app/(tabs)/report';
import ReportCategoryRoute from '@/app/report-category';
import { BudgetScreen } from '@/screens/BudgetScreen';
import { HomeScreen } from '@/screens/HomeScreen';
import { validateEntryDate } from '@/logic/entryOptions';
import { ensureAppMeta } from '@/storage/appMeta';
import { setBudget } from '@/storage/budgets';
import { initStorage } from '@/storage/db';
import { openAppDb } from '@/storage/openAppDb';
import { getTransactionSplits } from '@/storage/splits';
import { getTransaction } from '@/storage/transactions';
import { makeTestDb } from './helpers/sqljsDb';

// Chỉ thay bộ kết xuất native, điều hướng và dịch vụ thiết bị. Màn hình, hook và SQL dùng mã thật.
jest.mock('react-native', () => {
  const layout = (style) => JSON.stringify(Object.assign({}, ...[style].flat(Infinity).filter(Boolean)));
  const View = ({ accessibilityLabel, accessibilityRole, children, ref, style }) => (
    <div ref={ref} aria-label={accessibilityLabel} role={accessibilityRole === 'image' ? 'img' : accessibilityRole}
      data-layout={layout(style)}>{children}</div>
  );

  return {
    AccessibilityInfo: { setAccessibilityFocus: () => {} },
    findNodeHandle: () => null,
    AppState: { addEventListener: () => ({ remove() {} }) },
    PanResponder: { create: () => ({ panHandlers: {} }) },
    StyleSheet: { create: (styles) => styles },
    View,
    Text: ({ accessibilityRole, children }) => (
      <span role={accessibilityRole === 'header' ? 'heading' : accessibilityRole}>{children}</span>
    ),
    ScrollView: ({ children, style, contentContainerStyle }) => (
      <View style={style}><View style={contentContainerStyle}>{children}</View></View>
    ),
    TextInput: ({ accessibilityLabel, value, onChangeText, onFocus, onBlur, style }) => (
      <input aria-label={accessibilityLabel} value={value} onChange={() => {}} data-layout={layout(style)}
        onInput={(event) => onChangeText(event.currentTarget.value)} onFocus={onFocus} onBlur={onBlur} />
    ),
    Modal: ({ visible, children }) => visible ? <div role="dialog">{children}</div> : null,
    Pressable: ({ accessibilityHint, accessibilityLabel, accessibilityRole, accessibilityState,
      children, disabled, hitSlop, onPress, style }) => (
      <button type="button" aria-label={accessibilityLabel} title={accessibilityHint} role={accessibilityRole}
        aria-checked={accessibilityState?.checked} aria-selected={accessibilityState?.selected}
        disabled={disabled} onClick={onPress} data-hitslop={JSON.stringify(hitSlop)}
        data-layout={layout(typeof style === 'function' ? style({ pressed: false }) : style)}>{children}</button>
    ),
    FlatList: ({ data, renderItem, keyExtractor, ListHeaderComponent, ListFooterComponent }) => (
      <div>
        {ListHeaderComponent}
        {data.map((item, index) => <div key={keyExtractor(item)}>{renderItem({ item, index })}</div>)}
        {ListFooterComponent}
      </div>
    ),
  };
});

jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireMock('react-native').View }));
jest.mock('react-native-svg', () => {
  const Svg = ({ children, width, height }) => <svg width={width} height={height}>{children}</svg>;
  return { __esModule: true, default: Svg, Svg, Circle: () => null, Path: () => null };
});
jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('@/storage/openAppDb', () => ({ openAppDb: jest.fn() }));
jest.mock('@/reminder/scheduler', () => ({ syncReminders: jest.fn().mockResolvedValue(undefined) }));

jest.mock('expo-router', () => {
  const { createContext, useContext, useEffect, useState } = jest.requireActual('react');
  const RouteContext = createContext();
  const router = { back: jest.fn(), push: jest.fn(), dismissTo: jest.fn(), setParams: jest.fn() };

  function TestRouter({ screens }) {
    const [routes, setRoutes] = useState([{ pathname: '/', params: {} }]);
    router.push.mockImplementation((destination) => {
      const route = typeof destination === 'string' ? { pathname: destination, params: {} } : destination;
      if (!(route.pathname in screens)) throw new Error(`Thiếu màn hình ${route.pathname}`);
      setRoutes((current) => [...current, route]);
    });
    router.back.mockImplementation(() => setRoutes((current) => current.slice(0, -1)));
    router.dismissTo.mockImplementation(({ pathname, params }) => {
      setRoutes((current) => {
        const index = current.findLastIndex((route) => route.pathname === pathname);
        if (index < 0) throw new Error(`Thiếu màn hình đích ${pathname}`);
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
        <RouteContext.Provider key={`${pathname}:${index}`} value={{ params, focused }}>
          <div hidden={!focused}>{screens[pathname]}</div>
        </RouteContext.Provider>
      );
    });
  }

  return {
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
const FOOD = 'Ăn uống';
const SHOPPING = 'Mua sắm & Sinh hoạt';
const SPLIT = 'Chia danh mục';
const CONFIRM = 'Xác nhận chia';
const EXCLUDE = 'Không tính vào báo cáo';
const NEXT_MONTH = 'Tính vào quỹ tháng sau';
const SAVE = 'Lưu khoản chi';
const SAVE_EDIT = 'Lưu thay đổi';
const MISMATCH = 'Tổng các phần phải bằng 250.000đ';
const STALE = 'Số tiền đã đổi, cần chia lại danh mục';
const FUTURE = 'Không ghi khoản cho ngày tương lai';
const TOO_OLD = 'Chỉ ghi được trong 60 ngày gần nhất';

let dom;
let createRoot;
let root;
let container;
let db;
let mountKey;

function freeze(day, month = 11) {
  jest.setSystemTime(new Date(2026, month - 1, day, 12));
}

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
  openAppDb.mockResolvedValue(db);
  await initStorage(db);
  await ensureAppMeta('2026-09-01');
  jest.useFakeTimers();
  freeze(20);
  mountKey = 0;
  container = document.createElement('main');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  jest.useRealTimers();
  db.close();
});

const visible = (selector, scope = container) => [...scope.querySelectorAll(selector)].filter(
  (node) => !node.closest('[hidden]'),
);
const label = (node) => node.getAttribute('aria-label') ?? node.textContent;
const button = (name, scope) => visible('button', scope).find((node) => label(node) === name);
const buttonStarting = (prefix, scope) => visible('button', scope).find((node) => label(node).startsWith(prefix));
const copy = (value, scope) => expect(visible('span', scope).map((node) => node.textContent)).toContain(value);
const rowForAmount = (value) => visible('button').find((node) => label(node).endsWith(`, ${value}`));
const dialog = () => visible('[role="dialog"]')[0];
const alert = (value, scope) => expect(visible('[role="alert"]', scope).map((node) => node.textContent)).toContain(value);
const amount = (value) => expect(visible(`[aria-label="Số tiền ${value}"]`)).toHaveLength(1);
const allowance = (value) => {
  const heading = visible('span').find((node) => node.textContent === 'Hôm nay còn được tiêu');
  expect(heading?.nextElementSibling?.textContent).toBe(value);
};
const chartTotal = (value) => {
  const chart = visible('[role="img"]')[0];
  expect(chart?.getAttribute('aria-label')).toBe(`Tổng chi ${value}`);
  copy(value, chart);
};

async function click(control) {
  expect(control).toBeDefined();
  expect(control.disabled).toBe(false);
  await act(async () => control.click());
}

async function press(...labels) {
  for (const name of labels) await click(button(name, dialog() ?? container));
}

async function enterNote(name, value) {
  const field = visible('input', dialog() ?? container).find((node) => label(node) === name);
  expect(field).toBeDefined();
  await act(async () => {
    field.value = value;
    field.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
}

async function clearAmount() {
  for (let digit = 0; digit < 6; digit += 1) await press('Xoá lùi');
}

async function enterThousands(value) {
  await press(...String(value), 'Ba số không');
}

function mount() {
  return act(async () => root.render(
    <TestRouter key={++mountKey} screens={{
      '/': <HomeScreen />,
      '/add': <AddRoute />,
      '/history': <HistoryRoute />,
      '/edit/[id]': <EditRoute />,
      '/report': <ReportRoute />,
      '/report-category': <ReportCategoryRoute />,
      '/budget': <BudgetScreen />,
    }} />,
  ));
}

const go = (path) => act(async () => router.push(path));
const back = () => act(async () => router.back());
const openAdd = () => press('+ Ghi khoản chi');
const rows = () => db.getAllAsync('SELECT * FROM transactions ORDER BY rowid');
const sqlSplits = () => db.getAllAsync('SELECT * FROM transaction_splits ORDER BY rowid');

async function setMonthlyBudget(month, value) {
  const stamp = new Date().toISOString();
  await setBudget({ month, amount: value, source: 'MANUAL', createdAt: stamp, updatedAt: stamp });
}

async function startSplit() {
  await openAdd();
  await enterThousands(250);
  await press(SPLIT);
}

async function setSplitAmount(part, value) {
  const control = buttonStarting(`Số tiền phần ${part}:`, dialog());
  await click(control);
  if (!label(control).endsWith(': 0đ')) await clearAmount();
  await enterThousands(value);
}

async function split250(secondAmount = 100) {
  await startSplit();
  await setSplitAmount(1, 150);
  await press('Danh mục phần 2: Di chuyển', SHOPPING);
  await setSplitAmount(2, secondAmount);
}

async function saveSplit() {
  await split250();
  await press(CONFIRM, SAVE);
  const [parent] = await rows();
  return parent.id;
}

describe('US22a – ghi ngày quá khứ, báo cáo, quỹ tháng sau', () => {
  test('AC1: ghi 40.000đ ngày 18/11, giảm hạn mức ngày 20/11, chỉ hiện ở Lịch sử', async () => {
    await setMonthlyBudget('2026-11', 1_100_000);
    await mount();
    allowance('100.000đ');
    await openAdd();
    await enterThousands(40);
    await press('Hôm nay', 'Ngày 18');
    expect(button('18/11/2026')?.getAttribute('aria-selected')).toBe('true');
    copy('Khoản này sẽ tính vào ngày 18/11');
    await press(SAVE);
    expect(await rows()).toEqual([expect.objectContaining({ date: '2026-11-18', amount: 40_000 })]);
    allowance('96.000đ');
    copy('Chưa có khoản chi nào hôm nay');
    expect(buttonStarting(FOOD)).toBeUndefined();
    await press('Xem các ngày trước', 'Ngày trước');
    expect(buttonStarting(`${FOOD},`)?.textContent).toContain('−40.000đ');
  });

  test('AC1: Lịch sử xem được ngày 18/11 khi lần đầu mở app là 20/11', async () => {
    await db.runAsync('DELETE FROM app_meta');
    await ensureAppMeta('2026-11-20');
    await mount();
    await openAdd();
    await enterThousands(40);
    await press('Hôm nay', 'Ngày 18', SAVE);
    expect(await rows()).toEqual([expect.objectContaining({ date: '2026-11-18', amount: 40_000 })]);
    await press('Xem các ngày trước');
    await click(buttonStarting('Chọn ngày, đang xem'));
    expect(button('Ngày 18', dialog())?.disabled).toBe(false);
    await press('Ngày 18');
    expect(rowForAmount('−40.000đ')).toBeDefined();
  });

  test('AC2: lịch khoá tương lai và ngày thứ 61, cho chọn và lưu đúng ngày thứ 60', async () => {
    expect(validateEntryDate('2026-11-21', '2026-11-20')).toEqual({ ok: false, code: 'ERR_DATE_FUTURE', message: FUTURE });
    expect(validateEntryDate('2026-09-20', '2026-11-20')).toEqual({ ok: false, code: 'ERR_DATE_TOO_OLD', message: TOO_OLD });
    expect(validateEntryDate('2026-09-21', '2026-11-20')).toEqual({ ok: true });
    await mount();
    await openAdd();
    await enterThousands(10);
    await press('Hôm nay');
    expect(button('Ngày 21', dialog())?.disabled).toBe(true);
    expect(button('Tháng sau', dialog())?.disabled).toBe(true);
    await press('Tháng trước', 'Tháng trước');
    expect(button('Tháng trước', dialog())?.disabled).toBe(true);
    expect(button('Ngày 20', dialog())?.disabled).toBe(true);
    await press('Ngày 21');
    copy('Khoản này sẽ tính vào ngày 21/09');
    await press(SAVE);
    expect(await rows()).toEqual([expect.objectContaining({ date: '2026-09-21', amount: 10_000 })]);
  });

  test.each([
    ['ngày tương lai', 22, ['Ngày 21'], '21/11/2026', FUTURE],
    ['quá 60 ngày', 19, ['Tháng trước', 'Tháng trước', 'Ngày 20'], '20/09/2026', TOO_OLD],
  ])('AC2: kiểm lại lúc bấm Lưu sau đổi đồng hồ, báo %s', async (_case, initialDay, select, date, message) => {
    freeze(initialDay);
    await mount();
    await openAdd();
    await enterThousands(10);
    await press('Hôm nay', ...select);
    expect(button(date)).toBeDefined();
    freeze(20);
    await press(SAVE);
    alert(message);
    expect(await rows()).toEqual([]);
  });

  test('AC3: chi 500.000đ bị ẩn khỏi tổng quan và chi tiết, hạn mức vẫn trừ đủ', async () => {
    await setMonthlyBudget('2026-11', 11_000_000);
    await mount();
    await openAdd();
    await enterThousands(50);
    await press(SAVE);
    allowance('950.000đ');
    await openAdd();
    await enterThousands(500);
    await enterNote('Ghi chú', 'Khoản loại khỏi báo cáo');
    await press(EXCLUDE);
    expect(button(EXCLUDE)?.getAttribute('aria-checked')).toBe('true');
    copy('Vẫn trừ vào hạn mức ngày, chỉ ẩn khỏi biểu đồ báo cáo');
    await press(SAVE);
    allowance('450.000đ');
    expect(await rows()).toContainEqual(expect.objectContaining({ amount: 500_000, exclude_from_report: 1 }));
    await go('/report');
    chartTotal('50.000đ');
    copy('50.000đ', button(FOOD));
    const cardTitle = visible('span').find((node) => node.textContent === 'Thu – Chi kỳ này');
    copy('−50.000đ', cardTitle.parentElement);
    await press(FOOD);
    copy('100% tổng chi · 1 khoản');
    copy('−50.000đ');
    expect(buttonStarting('Khoản loại khỏi báo cáo,')).toBeUndefined();
  });

  test('AC4: khoản thu ngày 28/11 vào quỹ tháng 12 trên Home và màn Ngân sách', async () => {
    await setMonthlyBudget('2026-11', 2_000_000);
    await setMonthlyBudget('2026-12', 3_100_000);
    freeze(28);
    await mount();
    await openAdd();
    await press('Thu');
    await enterThousands(2500);
    expect(button(EXCLUDE)).toBeUndefined();
    expect(button(SPLIT)).toBeUndefined();
    await press(NEXT_MONTH);
    expect(button(NEXT_MONTH)?.getAttribute('aria-checked')).toBe('true');
    await press('Lưu khoản thu');
    expect(await rows()).toEqual([expect.objectContaining({
      type: 'INCOME', amount: 2_500_000, date: '2026-11-28', budget_month: '2026-12',
    })]);

    freeze(29);
    await mount();
    allowance('1.000.000đ');
    copy('Ngân sách tháng đã dùng 0% (0đ / 2.000.000đ)');
    await go('/budget');
    copy('Từ hôm nay đến hết tháng, mỗi ngày bạn được tiêu khoảng 1.000.000đ.');

    freeze(1, 12);
    await mount();
    allowance('180.000đ');
    copy('Ngân sách tháng đã dùng 0% (0đ / 5.600.000đ)');
    await go('/budget');
    copy('Từ hôm nay đến hết tháng, mỗi ngày bạn được tiêu khoảng 180.000đ.');
  });

  test('AC5: ba thao tác trên màn ghi nhanh, giữ nguyên bản ghi mặc định', async () => {
    await mount();
    await openAdd();
    expect(button('Hôm nay')).toBeDefined();
    expect(button(EXCLUDE)?.getAttribute('aria-checked')).toBe('false');
    expect(button(SPLIT)?.disabled).toBe(true);
    await press('5', 'Ba số không', SAVE);
    const saved = await rows();
    expect(saved).toEqual([expect.objectContaining({
      date: '2026-11-20', amount: 5_000, category_id: 'an_uong', exclude_from_report: 0, budget_month: null, has_splits: 0,
    })]);
    expect(await getTransaction(saved[0].id)).toEqual({
      id: saved[0].id, type: 'EXPENSE', amount: 5_000, categoryId: 'an_uong',
      date: '2026-11-20', createdAt: saved[0].created_at, updatedAt: saved[0].updated_at, deletedAt: null,
    });
    expect(await sqlSplits()).toEqual([]);
  });
});

describe('US22b – chia nhiều danh mục', () => {
  test('Khởi tạo theo PRD §2: phần 1 là 250.000đ, phần 2 là 0đ', async () => {
    await mount();
    await startSplit();
    expect(visible('button', dialog()).map(label).filter((name) => name.startsWith('Số tiền phần '))).toEqual([
      'Số tiền phần 1: 250.000đ', 'Số tiền phần 2: 0đ',
    ]);
  });

  test('AC1: 150.000đ + 50.000đ báo thiếu 50.000đ, khoá xác nhận; chỉ có 2–6 phần', async () => {
    await mount();
    await split250(50);
    copy('Chia nhiều danh mục', dialog());
    copy('Tổng khoản chi: 250.000đ', dialog());
    copy('Đã chia: 200.000đ · Còn lại: 50.000đ', dialog());
    alert(MISMATCH, dialog());
    const confirm = button(CONFIRM, dialog());
    expect(confirm?.disabled).toBe(true);
    await act(async () => confirm.click());
    expect(dialog()).toBeDefined();
    expect(await rows()).toEqual([]);
    expect(button('Xoá phần 2', dialog())).toBeUndefined();
    await press(...Array(4).fill('+ Thêm danh mục'));
    expect(visible('button', dialog()).map(label).filter((name) => name.startsWith('Số tiền phần '))).toHaveLength(6);
    expect(button('+ Thêm danh mục', dialog())).toBeUndefined();
    await press('Xoá phần 6', 'Xoá phần 5', 'Xoá phần 4', 'Xoá phần 3');
    expect(visible('button', dialog()).map(label).filter((name) => name.startsWith('Số tiền phần '))).toHaveLength(2);
    expect(button('Xoá phần 1', dialog())).toBeUndefined();
    expect(button('+ Thêm danh mục', dialog())).toBeDefined();
  });

  test('AC1: sáu phần dương khớp tổng cho phép xác nhận và lưu', async () => {
    await mount();
    await startSplit();
    await press(...Array(4).fill('+ Thêm danh mục'));
    await setSplitAmount(1, 245);
    for (let part = 2; part <= 6; part += 1) await setSplitAmount(part, 1);
    copy('Đã khớp tổng 250.000đ', dialog());
    expect(button('+ Thêm danh mục', dialog())).toBeUndefined();
    await press(CONFIRM, SAVE);
    expect((await sqlSplits()).map((part) => part.amount)).toEqual([245_000, 1_000, 1_000, 1_000, 1_000, 1_000]);
  });

  test('AC2: xác nhận rồi lưu một cha và đúng hai phần trong SQLite', async () => {
    await mount();
    await split250();
    await enterNote('Ghi chú phần 1', '  Bữa trưa  ');
    copy('Đã khớp tổng 250.000đ', dialog());
    await press(CONFIRM);
    expect(dialog()).toBeUndefined();
    expect(button(FOOD)).toBeUndefined();
    expect(await rows()).toEqual([]);
    expect(await sqlSplits()).toEqual([]);
    await press(SAVE);
    const [parent] = await rows();
    expect(await rows()).toEqual([expect.objectContaining({ amount: 250_000, category_id: null, has_splits: 1 })]);
    expect(await getTransaction(parent.id)).toMatchObject({ amount: 250_000, categoryId: null, hasSplits: true });
    expect(await sqlSplits()).toEqual([
      expect.objectContaining({ transaction_id: parent.id, category_id: 'an_uong', amount: 150_000, note: 'Bữa trưa' }),
      expect.objectContaining({ transaction_id: parent.id, category_id: 'mua_sam', amount: 100_000, note: null }),
    ]);
  });

  test('AC2 SP4: trigger SQLite hỏng ở phần thứ hai, rollback cả hai bảng và lưu lại được', async () => {
    await mount();
    await split250();
    await press(CONFIRM);
    // Chỉ kích hoạt sau khi cả cha và phần đầu đã được chèn trong giao dịch thật.
    await db.execAsync(`CREATE TRIGGER us22_fail_second BEFORE INSERT ON transaction_splits
      WHEN EXISTS (SELECT 1 FROM transactions WHERE id = NEW.transaction_id)
        AND EXISTS (SELECT 1 FROM transaction_splits WHERE transaction_id = NEW.transaction_id)
      BEGIN SELECT RAISE(ABORT, 'US22 QA: second split'); END;`);
    await press(SAVE);
    alert('Chưa lưu được. Thử lại.');
    expect(router.dismissTo).not.toHaveBeenCalled();
    expect(await rows()).toEqual([]);
    expect(await sqlSplits()).toEqual([]);
    await db.execAsync('DROP TRIGGER us22_fail_second');
    await press(SAVE);
    expect(await rows()).toHaveLength(1);
    expect(await sqlSplits()).toHaveLength(2);
  });

  test('Sau xác nhận, tóm tắt hiển thị số tiền từng phần theo PRD §2', async () => {
    await mount();
    await split250();
    await press(CONFIRM);
    const summary = visible('span').find((node) => node.textContent.startsWith('Đã chia 2 danh mục:'));
    expect(summary?.textContent).toMatch(/^Đã chia 2 danh mục: Ăn uống 150\.000đ, Mua sắm(?: & Sinh hoạt)? 100\.000đ$/);
  });

  test('AC3: Home trừ đúng khoản cha, báo cáo 150.000đ + 100.000đ; chi tiết mở cha 250.000đ', async () => {
    await setMonthlyBudget('2026-11', 11_000_000);
    await mount();
    allowance('1.000.000đ');
    const id = await saveSplit();
    allowance('750.000đ');
    const homeRows = visible('button').map(label).filter((name) => /−[\d.]+đ$/.test(name));
    expect(homeRows).toEqual([expect.stringMatching(/^Nhiều danh mục(?: \(2\))?, 12:00, −250\.000đ$/)]);
    await go('/report');
    chartTotal('250.000đ');
    copy('150.000đ', button(FOOD));
    copy('100.000đ', button(SHOPPING));
    await press(FOOD);
    copy('60% tổng chi · 1 khoản');
    const detailRow = rowForAmount('−150.000đ');
    expect(detailRow).toBeDefined();
    copy('−150.000đ', detailRow);
    await click(detailRow);
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/edit/[id]', params: { id, from: 'report-detail' } });
    copy('Sửa khoản chi');
    amount('250.000đ');
  });

  test('AC3: dòng khoản chia trên Home có nhãn "Nhiều danh mục" hoặc "Nhiều danh mục (2)"', async () => {
    await mount();
    await saveSplit();
    const row = rowForAmount('−250.000đ');
    expect(row).toBeDefined();
    expect(visible('span', row).map((node) => node.textContent)).toContainEqual(
      expect.stringMatching(/^Nhiều danh mục(?: \(2\))?$/),
    );
  });

  test('AC4: đổi cha trên màn Ghi khoá Lưu, chia lại thành 300.000đ mở khoá và lưu', async () => {
    await mount();
    await split250();
    await press(CONFIRM);
    await clearAmount();
    await enterThousands(300);
    alert(STALE);
    expect(button(SAVE)?.disabled).toBe(true);
    await act(async () => button(SAVE).click());
    expect(await rows()).toEqual([]);
    await press('Chỉnh chia');
    await setSplitAmount(2, 150);
    await press(CONFIRM, SAVE);
    expect(await rows()).toEqual([expect.objectContaining({ amount: 300_000, has_splits: 1 })]);
    expect((await sqlSplits()).map((part) => part.amount)).toEqual([150_000, 150_000]);
  });

  test('AC4: đổi cha trên màn Sửa khoá Lưu, Bỏ chia mở khoá và giữ ngày 18/11', async () => {
    await mount();
    await split250();
    await press(CONFIRM, 'Hôm nay', 'Ngày 18', SAVE);
    const [parent] = await rows();
    await press('Xem các ngày trước', 'Ngày trước');
    await click(buttonStarting('Nhiều danh mục,'));
    amount('250.000đ');
    expect(button('18/11/2026')).toBeUndefined();
    await clearAmount();
    await enterThousands(300);
    alert(STALE);
    expect(button(SAVE_EDIT)?.disabled).toBe(true);
    await act(async () => button(SAVE_EDIT).click());
    expect(await getTransaction(parent.id)).toMatchObject({ amount: 250_000, date: '2026-11-18', hasSplits: true });
    await press('Bỏ chia nhỏ', SAVE_EDIT);
    expect(await rows()).toEqual([expect.objectContaining({ date: '2026-11-18', amount: 300_000, has_splits: 0 })]);
    expect(await sqlSplits()).toEqual([]);
  });

  test('AC5: xoá mềm qua Home, cả hai báo cáo mất phần; Hoàn tác trong 8 giây khôi phục', async () => {
    await mount();
    const id = await saveSplit();
    await openAdd();
    await enterThousands(50);
    await press(SAVE);
    await go('/report');
    chartTotal('300.000đ');
    copy('200.000đ', button(FOOD));
    copy('67%', button(FOOD));
    copy('33%', button(SHOPPING));
    await back();
    await click(buttonStarting('Nhiều danh mục'));
    await press('Xoá khoản này');
    expect((await getTransaction(id)).deletedAt).not.toBeNull();
    expect(await getTransactionSplits(id)).toHaveLength(2);
    copy('Đã xoá khoản 250.000đ');
    await go('/report');
    chartTotal('50.000đ');
    expect(button(SHOPPING)).toBeUndefined();
    await press(FOOD);
    copy('100% tổng chi · 1 khoản');
    expect(rowForAmount('−150.000đ')).toBeUndefined();
    await back();
    await back();
    await act(async () => jest.advanceTimersByTimeAsync(7_999));
    await press('Hoàn tác');
    expect((await getTransaction(id)).deletedAt).toBeNull();
    await go('/report');
    chartTotal('300.000đ');
    copy('200.000đ', button(FOOD));
    copy('100.000đ', button(SHOPPING));
    await press(FOOD);
    copy('67% tổng chi · 2 khoản');
    expect(rowForAmount('−150.000đ')).toBeDefined();
  });
});

describe('Ràng buộc giao diện US22', () => {
  const styleOf = (node) => JSON.parse(node.dataset.layout ?? '{}');
  const dimension = (node, key) => {
    const style = styleOf(node);
    const min = `min${key[0].toUpperCase()}${key.slice(1)}`;
    return Math.max(style[key] ?? 0, style[min] ?? 0);
  };

  test('Chip, công tắc và điều khiển chia khoản khai báo kích thước chạm phù hợp', async () => {
    await mount();
    await openAdd();
    for (const name of ['Hôm nay', SPLIT, EXCLUDE, SAVE]) {
      expect(dimension(button(name), 'height')).toBeGreaterThanOrEqual(48);
    }
    await press('Thu');
    expect(dimension(button(NEXT_MONTH), 'height')).toBeGreaterThanOrEqual(48);
    await press('Chi');
    await enterThousands(250);
    await press(SPLIT);
    await press('+ Thêm danh mục');
    for (const name of ['Đóng', 'Xoá phần 3', '+ Thêm danh mục', CONFIRM]) {
      const control = button(name, dialog());
      expect(dimension(control, 'width')).toBeGreaterThanOrEqual(48);
      expect(dimension(control, 'height')).toBeGreaterThanOrEqual(48);
    }
    for (const prefix of ['Danh mục phần 1:', 'Số tiền phần 1:', 'Ghi chú phần 1', '1']) {
      const control = visible('button,input', dialog()).find((node) => label(node).startsWith(prefix));
      expect(dimension(control, 'height')).toBeGreaterThanOrEqual(48);
      expect(styleOf(control).flex).toBeGreaterThan(0);
    }
    await press('Danh mục phần 1: Ăn uống');
    for (const radio of visible('[role="radio"]', dialog())) {
      expect(dimension(radio, 'height')).toBeGreaterThanOrEqual(48);
      const { paddingHorizontal, gap, borderWidth } = styleOf(radio);
      const minWidth = dimension(radio.firstElementChild, 'width') + gap + 2 * (paddingHorizontal + borderWidth);
      expect(minWidth).toBeGreaterThanOrEqual(48);
    }
  });

  test('Lịch của màn Ghi: ô ngày hợp lệ đạt 48×48 tại bề rộng màn 360', async () => {
    await mount();
    await openAdd();
    await press('Hôm nay');
    const day = button('Ngày 18', dialog());
    const week = day.parentElement;
    const padding = styleOf(week.parentElement).paddingHorizontal;
    const extra = JSON.parse(day.dataset.hitslop ?? '0');
    const hitSlop = typeof extra === 'number' ? { top: extra, bottom: extra, left: extra, right: extra } : extra;
    const height = dimension(day, 'height') + (hitSlop.top ?? 0) + (hitSlop.bottom ?? 0);
    const width = (360 - 2 * padding) / week.children.length + (hitSlop.left ?? 0) + (hitSlop.right ?? 0);
    expect(Object.entries({ height, width }).filter(([, size]) => size < 48)).toEqual([]);
  });

  const sources = ['src/screens', 'src/components'].flatMap((dir) => readdirSync(dir, { recursive: true })
    .filter((file) => /\.[jt]sx?$/.test(file))
    .map((file) => ({ file: join(dir, file), lines: readFileSync(join(dir, file), 'utf8').split(/\r?\n/) })));

  test.each([
    ['mã màu hex cứng', /(?<![\w#])#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})(?![\da-z])/i],
    ['emoji', /\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3/u],
  ])('Không có %s trong src/screens và src/components', (_name, pattern) => {
    const findings = sources.flatMap(({ file, lines }) => lines.flatMap((line, index) =>
      pattern.test(line) ? [`${file}:${index + 1}: ${line.trim()}`] : []));
    expect(findings).toEqual([]);
  });
});
