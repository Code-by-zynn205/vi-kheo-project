import { setTimeout as delay } from 'node:timers/promises';
import { JSDOM } from 'jsdom';
import { act } from 'react';
import AddRoute from '@/app/add';
import BudgetRoute from '@/app/(tabs)/budget';
import CategoryBudgetRoute from '@/app/category-budgets';
import CategoryFormRoute from '@/app/categories/form';
import CategoryManageRoute from '@/app/categories';
import EditRoute from '@/app/edit/[id]';
import HistoryRoute from '@/app/history';
import HomeRoute from '@/app/(tabs)/index';
import ReportRoute from '@/app/(tabs)/report';
import ReportDetailRoute from '@/app/report-category';
import { createMonthlyBudget } from '@/logic/budgetForm';
import { setBudget } from '@/storage/budgets';
import { getCategoryBudget, upsertCategoryBudget } from '@/storage/categoryBudgets';
import { createCategory, getCategory, listCategories, undoCategoryMerge } from '@/storage/categories';
import { initStorage } from '@/storage/db';
import { CURRENT_SCHEMA_VERSION } from '@/storage/migrations';
import { createRecurringRule } from '@/storage/recurring';
import { saveTransactionWithSplits } from '@/storage/splits';
import { getTransaction, saveTransaction } from '@/storage/transactions';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { makeTestDb } from './helpers/sqljsDb';

jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('@/reminder/scheduler', () => ({ syncReminders: jest.fn(async () => {}) }));
// Cùng cách render với QA US22/US25: giữ màn hình, component, hook và SQLite thật.
jest.mock('react-native', () => {
  const layout = (style) => JSON.stringify(Object.assign({}, ...[style].flat(Infinity).filter(Boolean)));
  const View = ({
    accessibilityLabel, accessibilityRole, accessibilityValue, accessibilityViewIsModal,
    children, pointerEvents, ref, style,
  }) => (
    <div ref={ref} role={accessibilityViewIsModal ? 'dialog' : accessibilityRole === 'image' ? 'img' : accessibilityRole}
      aria-modal={accessibilityViewIsModal} aria-label={accessibilityLabel}
      aria-valuenow={accessibilityValue?.now} data-pointer-events={pointerEvents} data-layout={layout(style)}>
      {children}
    </div>
  );
  const Pressable = ({
    accessibilityLabel, accessibilityRole, accessibilityState, children, disabled,
    onPress, onLongPress, style,
  }) => (
    <button type="button" role={accessibilityRole ?? 'button'} aria-label={accessibilityLabel}
      aria-checked={accessibilityState?.checked} aria-selected={accessibilityState?.selected}
      aria-disabled={accessibilityState?.disabled} disabled={disabled} onClick={onPress}
      onContextMenu={onLongPress && !disabled ? (event) => {
        event.preventDefault();
        onLongPress();
      } : undefined}
      data-layout={layout(typeof style === 'function' ? style({ pressed: false }) : style)}>
      {children}
    </button>
  );
  return {
    AccessibilityInfo: { setAccessibilityFocus: () => {} },
    findNodeHandle: () => null,
    AppState: { addEventListener: () => ({ remove() {} }) },
    PanResponder: { create: () => ({ panHandlers: {} }) },
    StyleSheet: { create: (styles) => styles },
    View,
    Pressable,
    Text: ({ accessibilityLabel, accessibilityRole, children, style }) => (
      <span role={accessibilityRole === 'header' ? 'heading' : accessibilityRole} aria-label={accessibilityLabel}
        data-layout={layout(style)}>{children}</span>
    ),
    TextInput: ({ accessibilityLabel, placeholder, value, onChangeText, onFocus, onBlur, ref }) => (
      <input ref={ref} aria-label={accessibilityLabel} placeholder={placeholder} value={value} onChange={() => {}}
        onInput={(event) => onChangeText(event.currentTarget.value)} onFocus={onFocus} onBlur={onBlur} />
    ),
    ScrollView: ({ children, style, contentContainerStyle }) => (
      <View style={style}><View style={contentContainerStyle}>{children}</View></View>
    ),
    Modal: ({ visible, children }) => visible ? <div>{children}</div> : null,
    FlatList: ({ data, renderItem, keyExtractor, ListHeaderComponent, ListFooterComponent }) => (
      <div>
        {ListHeaderComponent}
        {data.map((item, index) => <div key={keyExtractor(item, index)}>{renderItem({ item, index })}</div>)}
        {ListFooterComponent}
      </div>
    ),
  };
});
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireMock('react-native').View }));
jest.mock('react-native-svg', () => {
  const Svg = ({ children, width, height }) => <svg width={width} height={height}>{children}</svg>;
  const Circle = ({ stroke }) => <circle stroke={stroke} />;
  return { __esModule: true, default: Svg, Svg, Circle };
});

// Các route và màn hình thật chạy với vòng đời focus và params của ngăn xếp thử nghiệm.
jest.mock('expo-router', () => {
  const { createContext, useContext, useEffect, useState } = jest.requireActual('react');
  const RouteContext = createContext({});
  const asRoute = (target) => typeof target === 'string' ? { pathname: target, params: {} } : target;
  const router = {};

  function TestRouter({ initial, routes }) {
    const [stack, setStack] = useState(() => [asRoute(initial)]);
    router.push = (target) => setStack((current) => [...current, asRoute(target)]);
    router.back = () => setStack((current) => current.length > 1 ? current.slice(0, -1) : current);
    router.dismissTo = (target) => setStack([asRoute(target)]);
    router.setParams = (params) => setStack((current) => [
      ...current.slice(0, -1), { ...current.at(-1), params: { ...current.at(-1).params, ...params } },
    ]);
    return stack.map(({ pathname, params }, index) => {
      const Route = routes[pathname];
      if (!Route) throw new Error(`Route chưa được khai báo: ${pathname}`);
      const focused = index === stack.length - 1;
      return (
        <RouteContext.Provider key={`${index}:${pathname}`} value={{ focused, params }}>
          <div hidden={!focused}>
            <Route />
          </div>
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
// Cho vòng đời render và SQLite đủ thời gian khi các suite Jest chạy song song.
jest.setTimeout(15_000);

const routes = {
  '/': HomeRoute,
  '/add': AddRoute,
  '/budget': BudgetRoute,
  '/categories': CategoryManageRoute,
  '/categories/form': CategoryFormRoute,
  '/category-budgets': CategoryBudgetRoute,
  '/edit/[id]': EditRoute,
  '/history': HistoryRoute,
  '/report': ReportRoute,
  '/report-category': ReportDetailRoute,
};

const NOV = '2026-11';
const DEC = '2026-12';
const TODAY = '2026-11-18';
const YESTERDAY = '2026-11-17';
const NOW = new Date(`${TODAY}T09:00:00+07:00`);
const DAY_MS = 24 * 60 * 60 * 1000;
const NAME_FIELD = 'Ví dụ: Cà phê, Học phí';
const INCOME_NOTE = 'Ví dụ: lương làm thêm, nhà gửi';
const SAVE_LIMIT = 'Lưu hạn mức';
const CARRY_LABEL = 'Chuyển phần dư sang tháng sau';
const TODAY_AMOUNT = '−35.000đ';
const CATEGORY_NAVIGATION_WAIT = { timeout: 5_000 };
const realNow = Date.now;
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
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  db = await makeTestDb();
  await initStorage(db);
});

afterEach(async () => {
  await unmount();
  db?.close();
  jest.useRealTimers();
});

async function open(initial) {
  container = document.createElement('main');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<TestRouter initial={initial} routes={routes} />));
  return { unmount };
}

async function unmount() {
  if (!root) return;
  await act(async () => root.unmount());
  container.remove();
  root = null;
}

// Dùng thời gian thực cho việc chờ render, giữ nguyên đồng hồ giả của luồng gộp 24 giờ.
async function waitFor(check, { timeout = 1_000 } = {}) {
  const deadline = realNow() + timeout;
  for (;;) {
    try {
      return await check();
    } catch (error) {
      if (realNow() >= deadline) throw error;
      await act(async () => delay(20));
    }
  }
}

const visible = (selector, scope = container) => [...scope.querySelectorAll(selector)]
  .filter((node) => !node.closest('[hidden], [aria-hidden="true"]'));
const label = (node) => node.getAttribute('aria-label') ?? node.textContent;
const matches = (actual, expected) => expected instanceof RegExp ? expected.test(actual) : actual === expected;
const roleNodes = (role, { name, checked, disabled } = {}, scope) => visible(`[role="${role}"]`, scope)
  .filter((node) => name === undefined || matches(label(node), name))
  .filter((node) => checked === undefined || node.getAttribute('aria-checked') === String(checked))
  .filter((node) => disabled === undefined || (node.disabled || node.getAttribute('aria-disabled') === 'true') === disabled);
const queryRole = (role, options, scope) => roleNodes(role, options, scope)[0] ?? null;
const textNodes = (text, scope) => visible('span', scope).filter((node) => matches(node.textContent, text));
const queryText = (text, scope) => textNodes(text, scope)[0] ?? null;
const queryLabel = (name, scope) => visible('[aria-label]', scope).find((node) => label(node) === name) ?? null;
const styleOf = (node) => JSON.parse(node.dataset.layout);

function requireNode(node, name) {
  if (!node) throw new Error(`Không tìm thấy phần tử đang hiển thị: ${name}`);
  return node;
}

const findRole = (role, name, waitOptions) => waitFor(() => requireNode(queryRole(role, { name }), name), waitOptions);
const button = (name, scope) => requireNode(queryRole('button', { name }, scope), name);
const showButton = (name, waitOptions) => findRole('button', name, waitOptions);
const radio = (name, scope) => requireNode(queryRole('radio', { name }, scope), name);
const click = (control) => act(async () => control.click());
const press = (name, scope) => click(button(name, scope));
const showText = (text) => waitFor(() => requireNode(queryText(text), text));
const editCategory = async (name) => click(await showButton(name));
const input = (placeholder) => requireNode(visible('input').find((node) => node.placeholder === placeholder) ?? null, placeholder);
const typeText = (field, value) => act(async () => {
  field.value = value;
  field.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
});
const typeName = (name) => typeText(input(NAME_FIELD), name);
// Sự kiện riêng mô phỏng nhấn giữ tại ranh giới Pressable, kết nối onLongPress thật của NumericKeypad.
const longPressBackspace = () => act(async () => {
  button('Xoá lùi').dispatchEvent(new dom.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
});
const openBudget = (month = NOV) => open({ pathname: '/category-budgets', params: { month } });
const seedCategory = (name, overrides = {}) => createCategory({
  name, kind: 'EXPENSE', iconKey: 'bolt', colorKey: 'hoc_tap', ...overrides,
});
const seedLimit = (categoryId, amount, overrides = {}) => upsertCategoryBudget({
  categoryId, amount, month: NOV, ...overrides,
});
const seedMonthlyBudget = (amount) => setBudget(createMonthlyBudget({ amount, source: 'MANUAL' }, NOW));

function entry(id, categoryId, amount, props = {}) {
  return {
    id, type: 'EXPENSE', date: TODAY, amount, categoryId,
    createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), deletedAt: null, ...props,
  };
}

async function enterDigits(digits) {
  for (const digit of digits) await press(digit);
}

function dialogAt(title) {
  return requireNode(queryRole('heading', { name: title })?.closest('[aria-modal="true"]') ?? null, title);
}

function transactionPresentation(row, expectedName) {
  // Icon dựng bằng View. Dấu nhận diện tia chớp là 6 nét cùng màu đã lưu SQLite.
  const icon = visible('[data-pointer-events="none"]', row).find((node) => styleOf(node).width === 24);
  return {
    title: label(row).split(', ')[0],
    hasName: queryText(expectedName, row) !== null,
    iconStrokes: icon ? [...icon.children].map((node) => styleOf(node).backgroundColor) : [],
  };
}

test('US23 AC1 · migration v8 → v9 giữ giao dịch cũ và có đủ 6 danh mục chi, 1 danh mục thu hệ thống', async () => {
  // Dùng schema trước v9 của fixture, bỏ đúng ba bảng bổ sung ở v9 trước khi ghi dữ liệu cũ.
  await db.execAsync('DROP TABLE IF EXISTS debt_payments; DROP TABLE IF EXISTS debts; DROP TABLE category_budgets; DROP TABLE category_merges; DROP TABLE categories; PRAGMA user_version = 8;');
  const ids = ['an_uong', 'di_chuyen', 'nha_tro', 'hoc_tap', 'mua_sam', 'khac'];
  for (const id of ids) await saveTransaction(entry(`old-${id}`, id, 25_000));
  await saveTransaction(entry('old-income', null, 50_000, { type: 'INCOME' }));
  const original = await db.getAllAsync('SELECT * FROM transactions ORDER BY id');
  await initStorage(db);

  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
  expect(await db.getAllAsync('SELECT * FROM transactions ORDER BY id')).toEqual(original);
  expect((await listCategories({ includeHidden: true })).map(({ id, kind, isSystem }) => [id, kind, isSystem])).toEqual([
    ...ids.map((id) => [id, 'EXPENSE', true]), ['thu_nhap', 'INCOME', true],
  ]);
  await open('/categories');
  await showText('Quản lý danh mục');
  await showButton('Ăn uống');
  expect(textNodes('Hệ thống')).toHaveLength(6);
  await press('Danh mục thu');
  await showButton('Thu nhập', CATEGORY_NAVIGATION_WAIT);
  expect(textNodes('Hệ thống')).toHaveLength(1);
});

test('US23 AC2 · tạo Cà phê cấp 2, chặn cấp 3 và báo trùng tên cùng cha không phân biệt hoa thường', async () => {
  await open('/add');
  await press('Tuỳ chỉnh');
  await click(await showButton('+ Thêm', CATEGORY_NAVIGATION_WAIT));
  await typeName('Cà phê');
  await click(await findRole('radio', 'Ăn uống'));
  await click(radio('Biểu tượng Tia chớp'));
  await press('Lưu danh mục');
  await showButton('Cà phê');
  const [child] = (await listCategories()).filter(({ name }) => name === 'Cà phê');
  expect(child).toMatchObject({
    id: expect.stringMatching(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu),
    parentId: 'an_uong', kind: 'EXPENSE', iconKey: 'bolt', isSystem: false,
  });

  await press('+ Thêm');
  await findRole('radio', 'Ăn uống');
  expect(queryRole('radio', { name: 'Cà phê' })).toBeNull();
  await expect(seedCategory('Cấp ba', { parentId: child.id })).rejects.toThrow('ERR_CATEGORY_MAX_DEPTH');
  await typeName('cÀ PHÊ');
  await click(radio('Ăn uống'));
  await press('Lưu danh mục');
  await showText('Tên này đã có');
  expect((await listCategories()).filter(({ parentId }) => parentId === 'an_uong')).toEqual([child]);
});

test('US23 AC2 · quay lại từ Tuỳ chỉnh thì màn nhập đang mở phải có chip danh mục vừa tạo', async () => {
  await open('/add');
  await click(await showButton('Tuỳ chỉnh'));
  await click(await showButton('+ Thêm', CATEGORY_NAVIGATION_WAIT));
  await typeName('Cà phê');
  await click(await findRole('radio', 'Ăn uống'));
  await press('Lưu danh mục');
  await showButton('Cà phê');
  await press('Quay lại');
  await waitFor(() => {
    const chipNames = roleNodes('radio').map(label);
    expect(chipNames).toContain('Cà phê');
  }, CATEGORY_NAVIGATION_WAIT);
});

test('US23 × US22 · chọn danh mục tự tạo rồi mở Chia danh mục không lỗi render', async () => {
  await seedCategory('Cà phê', { parentId: 'an_uong' });
  await open('/add');
  await click(await findRole('radio', 'Cà phê'));
  await enterDigits(['5', '0', 'Ba số không']);
  await press('Chia danh mục');
  await showText('Chia nhiều danh mục');
  await showButton('Danh mục phần 1: Cà phê');
});

test('US23 AC3 · xoá danh mục trống và hạn mức, danh mục có 3 giao dịch mở hộp thoại đúng chữ và nút ẩn', async () => {
  const unused = await seedCategory('Trống');
  await seedLimit(unused.id, 25_000);
  const used = await seedCategory('Đã dùng');
  for (const id of ['one', 'two', 'three']) await saveTransaction(entry(id, used.id, 10_000));

  await open('/categories');
  await editCategory(unused.name);
  await click(await showButton('Xoá danh mục'));
  await showText('Xoá danh mục này?');
  await press('Xoá danh mục', dialogAt('Xoá danh mục này?'));
  await showButton(used.name);
  expect(await getCategory(unused.id)).toBeNull();
  expect(await getCategoryBudget(NOV, unused.id)).toBeNull();

  await editCategory(used.name);
  await click(await showButton('Xoá danh mục'));
  const title = 'Danh mục này đã có 3 giao dịch';
  await showText(title);
  const dialog = dialogAt(title);
  expect(queryText('Không thể xoá để giữ lịch sử báo cáo. Bạn có thể ẩn khỏi màn nhập.', dialog)).not.toBeNull();
  expect(button('Để sau', dialog).disabled).toBe(false);
  await press('Ẩn danh mục', dialog);
  await showButton('Đã ẩn (1)');
  expect(await getCategory(used.id)).toMatchObject({ hidden: true });
  await press('Đã ẩn (1)');
  expect(queryText('Đang ẩn')).not.toBeNull();
  expect(button('Hiện lại Đã dùng').disabled).toBe(false);
  expect(await db.getAllAsync('SELECT category_id FROM transactions')).toEqual(
    Array.from({ length: 3 }, () => ({ category_id: used.id })),
  );
});

test('US23 AC3 · danh mục hệ thống cho đổi tên và ẩn, không cho xoá hoặc đổi cấu hình', async () => {
  await open('/categories');
  await editCategory('Ăn uống');
  expect((await showButton('Ẩn danh mục')).disabled).toBe(false);
  expect(button('Thu').getAttribute('aria-disabled')).toBe('true');
  await press('Thu');
  expect(button('Chi').getAttribute('aria-selected')).toBe('true');
  expect(queryRole('button', { name: 'Xoá danh mục' })).toBeNull();
  await press('Ẩn danh mục');
  expect((await showButton('Hiện lại danh mục')).disabled).toBe(false);
  await typeName('Ăn uống mới');
  await press('Lưu danh mục');
  await showButton('Đã ẩn (1)');
  expect(await getCategory('an_uong')).toMatchObject({
    name: 'Ăn uống mới', hidden: true, parentId: null, iconKey: 'an_uong', colorKey: 'an_uong', isSystem: true,
  });

  await press('Đã ẩn (1)');
  await editCategory('Ăn uống mới');
  await showButton('Hiện lại danh mục');
  expect({
    merge: queryRole('button', { name: 'Gộp vào danh mục khác' }) !== null,
    enabledIconChoices: roleNodes('radio', { name: /^Biểu tượng /, disabled: false }).length,
    enabledColorChoices: roleNodes('radio', { name: /^Màu /, disabled: false }).length,
  }).toEqual({ merge: false, enabledIconChoices: 0, enabledColorChoices: 0 });
});

describe('US23 AC4 · danh mục A ẩn vẫn giữ tên và biểu tượng ở giao dịch không ghi chú', () => {
  let category;

  beforeEach(async () => {
    category = await seedCategory('Danh mục A');
    await seedMonthlyBudget(3_000_000);
    await saveTransaction(entry('old-a', category.id, 35_000, { date: YESTERDAY }));
    await saveTransaction(entry('today-a', category.id, 35_000));
    await db.runAsync('UPDATE categories SET hidden = 1 WHERE id = ?', [category.id]);
  });

  test('AddExpense bỏ chip A, báo cáo vẫn có A và cung DonutChart lấy màu danh mục', async () => {
    const add = await open('/add');
    await findRole('radio', 'Ăn uống');
    expect(queryRole('radio', { name: category.name })).toBeNull();
    await add.unmount();

    await open('/report');
    await press('Tháng này');
    const row = await showButton(category.name);
    expect(queryText('70.000đ', row)).not.toBeNull();
    expect(queryText('100%', row)).not.toBeNull();
    const chart = requireNode(queryLabel('Tổng chi 70.000đ'), 'Tổng chi 70.000đ');
    const strokes = visible('circle', chart).map((circle) => circle.getAttribute('stroke'));
    expect(strokes.filter((stroke) => stroke === colors.catHocTap)).toHaveLength(1);
  });

  test.each([
    ['History', '/history', 'old-a'],
    ['Home', '/', 'today-a'],
  ])('%s hiện tên và icon A trên khoản chi không ghi chú', async (_name, route, id) => {
    await open(route);
    const row = await showButton(new RegExp(`${TODAY_AMOUNT}$`, 'u'));
    expect(await getTransaction(id)).toMatchObject({ type: 'EXPENSE', categoryId: category.id });
    expect((await getTransaction(id)).note).toBeUndefined();
    expect(transactionPresentation(row, category.name)).toEqual({
      title: category.name,
      hasName: true,
      iconStrokes: Array(6).fill(colors.catHocTap),
    });
  });
});

test('US23 AC5 · báo cáo gộp 50.000đ Cà phê + 100.000đ Ăn uống và chi tiết giữ hai dòng', async () => {
  const coffee = await seedCategory('Cà phê', { parentId: 'an_uong' });
  await saveTransaction(entry('child-expense', coffee.id, 50_000));
  await saveTransaction(entry('parent-expense', 'an_uong', 100_000));
  await open('/report');
  await press('Tháng này');
  const parent = await showButton('Ăn uống');
  expect(queryText('150.000đ', parent)).not.toBeNull();
  expect(queryRole('button', { name: 'Cà phê' })).toBeNull();
  await click(parent);
  await showText('100% tổng chi · 2 khoản');
  const childRow = button(/^Cà phê, .*−50\.000đ$/u);
  expect(transactionPresentation(childRow, coffee.name)).toEqual({
    title: coffee.name, hasName: true, iconStrokes: Array(6).fill(colors.catHocTap),
  });
  expect(button(/^Ăn uống, .*−100\.000đ$/u)).not.toBeNull();
});

async function seedMerge() {
  const source = await seedCategory('Danh mục A');
  const target = await seedCategory('Danh mục B');
  await seedCategory('Danh mục thu', { kind: 'INCOME' });
  const hiddenTarget = await seedCategory('Đích ẩn');
  await db.runAsync('UPDATE categories SET hidden = 1 WHERE id = ?', [hiddenTarget.id]);
  await saveTransaction(entry('expense-a', source.id, 20_000));
  await saveTransaction(entry('expense-b', target.id, 40_000));
  await saveTransactionWithSplits(entry('split-expense', null, 30_000), [
    { categoryId: source.id, amount: 10_000 }, { categoryId: target.id, amount: 20_000 },
  ]);
  await createRecurringRule({
    type: 'EXPENSE', amount: 25_000, categoryId: source.id, frequency: 'MONTHLY', startDate: TODAY,
  });
  await seedLimit(source.id, 300_000, { rolloverPolicy: 'CARRY_LEFTOVER', alertAtPercent: 50 });
  await seedLimit(target.id, 700_000, { alertAtPercent: 90 });
  await seedLimit(source.id, 200_000, { month: DEC });
  return { source, target };
}

async function mergeFromScreen(source, target) {
  await open('/categories');
  await editCategory(source.name);
  await click(await showButton('Gộp vào danh mục khác'));
  const dialog = dialogAt('Gộp vào danh mục khác');
  expect(button('Gộp danh mục', dialog).disabled).toBe(true);
  for (const name of [source.name, 'Danh mục thu', 'Đích ẩn']) {
    expect(queryRole('radio', { name }, dialog)).toBeNull();
  }
  await click(radio(target.name, dialog));
  expect(queryText(
    'Mọi giao dịch và hạn mức của Danh mục A sẽ chuyển sang Danh mục B, sau đó Danh mục A sẽ bị ẩn. Bạn có thể hoàn tác trong 24 giờ.',
    dialog,
  )).not.toBeNull();
  expect(button('Huỷ', dialog).disabled).toBe(false);
  await press('Gộp danh mục', dialog);
  await showText('Đã gộp Danh mục A vào Danh mục B');
  expect(button('Hoàn tác').disabled).toBe(false);
  return db.getFirstAsync('SELECT * FROM category_merges');
}

async function mergeSnapshot() {
  return {
    transactions: await db.getAllAsync('SELECT * FROM transactions ORDER BY id'),
    splits: await db.getAllAsync('SELECT * FROM transaction_splits ORDER BY id'),
    rules: await db.getAllAsync('SELECT * FROM recurring_rules ORDER BY id'),
    budgets: await db.getAllAsync('SELECT * FROM category_budgets ORDER BY id'),
    // Dấu thời gian cập nhật của danh mục ghi nhận thao tác hoàn tác.
    categories: await db.getAllAsync(`SELECT id, kind, name, normalized_name, icon_key, color_key,
      parent_id, sort_order, is_system, hidden, created_at FROM categories ORDER BY id`),
  };
}

test('US23 AC6 + US14 AC6 · gộp toàn bộ tham chiếu/hạn mức rồi Hoàn tác tại đúng mốc 24 giờ', async () => {
  const { source, target } = await seedMerge();
  const before = await mergeSnapshot();
  const merge = await mergeFromScreen(source, target);
  const deadline = new Date(NOW.getTime() + DAY_MS);
  expect(merge).toMatchObject({
    source_category_id: source.id, target_category_id: target.id, kind: 'EXPENSE',
    merged_at: NOW.toISOString(), expires_at: deadline.toISOString(), undone_at: null,
  });
  const after = await mergeSnapshot();
  const moved = (rows) => rows.map((row) => row.category_id === source.id ? { ...row, category_id: target.id } : row);
  expect(after.transactions).toEqual(moved(before.transactions));
  expect(after.splits).toEqual(moved(before.splits));
  expect(after.rules).toEqual(moved(before.rules));
  expect(after.categories).toEqual(before.categories.map((row) => row.id === source.id ? { ...row, hidden: 1 } : row));
  expect(await getCategoryBudget(NOV, source.id)).toBeNull();
  expect(await getCategoryBudget(NOV, target.id)).toMatchObject({ amount: 1_000_000, alertAtPercent: 90 });
  expect(await getCategoryBudget(DEC, source.id)).toBeNull();
  expect(await getCategoryBudget(DEC, target.id)).toMatchObject({ amount: 200_000 });

  jest.setSystemTime(deadline);
  await press('Hoàn tác');
  await showButton(source.name);
  expect(await mergeSnapshot()).toEqual(before);
  expect(queryRole('button', { name: 'Hoàn tác' })).toBeNull();
  expect(await db.getFirstAsync('SELECT undone_at FROM category_merges WHERE id = ?', [merge.id])).toEqual({
    undone_at: deadline.toISOString(),
  });
});

test('US23 AC6 · hết 24 giờ, màn đang mở phải bỏ Hoàn tác và SQLite từ chối yêu cầu quá hạn', async () => {
  const { source, target } = await seedMerge();
  const merge = await mergeFromScreen(source, target);
  const after = await mergeSnapshot();
  await act(async () => { await jest.advanceTimersByTimeAsync(DAY_MS + 1); });
  await expect(undoCategoryMerge(merge.id)).rejects.toThrow('ERR_MERGE_UNDO_EXPIRED');
  expect(await mergeSnapshot()).toEqual(after);
  expect({
    banner: queryText('Đã gộp Danh mục A vào Danh mục B') !== null,
    undo: queryRole('button', { name: 'Hoàn tác' }) !== null,
  }).toEqual({ banner: false, undo: false });
});

test('US23 AC7 · tạo chip thu Gia đình và Làm thêm, lưu qua màn thêm/sửa, giữ null khi sửa khoản thu cũ', async () => {
  await saveTransaction(entry('old-income', null, 95_000, { type: 'INCOME', date: YESTERDAY }));
  const manage = await open('/categories');
  await click(await showButton('Danh mục thu'));
  for (const name of ['Gia đình', 'Làm thêm']) {
    await click(await showButton('+ Thêm'));
    expect(button('Thu').getAttribute('aria-selected')).toBe('true');
    await typeName(name);
    await press('Lưu danh mục');
    await showButton(name);
  }
  const income = Object.fromEntries((await listCategories({ kind: 'INCOME' })).map(({ name, id }) => [name, id]));
  await manage.unmount();

  const add = await open('/add');
  await press('Thu');
  await findRole('radio', 'Gia đình');
  expect(queryRole('radio', { name: 'Làm thêm' })).not.toBeNull();
  expect(queryRole('radio', { name: 'Thu nhập' })).not.toBeNull();
  expect(queryRole('radio', { name: 'Ăn uống' })).toBeNull();
  await click(radio('Gia đình'));
  await enterDigits(['1', '5', '0', 'Ba số không']);
  await press('Lưu khoản thu');
  const saved = await waitFor(async () => {
    const row = await db.getFirstAsync('SELECT id, category_id, amount FROM transactions WHERE date = ? AND type = ?', [TODAY, 'INCOME']);
    expect(row).toMatchObject({ category_id: income['Gia đình'], amount: 150_000 });
    return row;
  });
  await click(await showButton(/\+150\.000đ$/u));
  expect((await findRole('radio', 'Gia đình')).getAttribute('aria-checked')).toBe('true');
  await click(radio('Làm thêm'));
  await press('Lưu thay đổi');
  await waitFor(async () => expect(await getTransaction(saved.id)).toMatchObject({ categoryId: income['Làm thêm'], amount: 150_000 }));
  await add.unmount();

  await open('/history');
  await click(await showButton(/\+95\.000đ$/u));
  await findRole('radio', 'Gia đình');
  expect(roleNodes('radio', { checked: true })).toHaveLength(0);
  await typeText(input(INCOME_NOTE), 'Khoản thu cũ');
  await press('Lưu thay đổi');
  await waitFor(async () => expect(await getTransaction('old-income')).toMatchObject({
    categoryId: null, amount: 95_000, note: 'Khoản thu cũ', type: 'INCOME', date: YESTERDAY,
  }));
});

test('US14 AC1 · 999đ bị chặn, 1.000đ và 99.999.999đ lưu được, sửa giữ duy nhất một dòng', async () => {
  await openBudget();
  await click(await showButton('Đặt hạn mức Ăn uống'));
  await showText('Hạn mức · Ăn uống');
  await enterDigits('999');
  expect(button(SAVE_LIMIT).disabled).toBe(true);
  expect(queryText('Số tiền tối thiểu 1.000đ')).not.toBeNull();
  await longPressBackspace();
  await enterDigits(['1', 'Ba số không']);
  expect(button(SAVE_LIMIT).disabled).toBe(false);
  await press(SAVE_LIMIT);
  await showButton('Hạn mức Ăn uống');
  const saved = await getCategoryBudget(NOV, 'an_uong');
  expect(saved).toMatchObject({ amount: 1_000, rolloverPolicy: 'NONE', alertAtPercent: 70 });

  await press('Hạn mức Ăn uống');
  expect(queryLabel('Số tiền 1.000đ')).not.toBeNull();
  await longPressBackspace();
  await enterDigits('99999999');
  expect(queryLabel('Số tiền 99.999.999đ')).not.toBeNull();
  await press(SAVE_LIMIT);
  await showText('Đã chi 0đ / 99.999.999đ (Còn 99.999.999đ)');
  expect(await getCategoryBudget(NOV, 'an_uong')).toMatchObject({ id: saved.id, amount: 99_999_999 });
  expect(await db.getAllAsync('SELECT month, category_id FROM category_budgets')).toEqual([{ month: NOV, category_id: 'an_uong' }]);
});

test('US14 AC1 · nhập 100.000.000đ bị chặn, nhấn giữ Xoá lùi rồi lưu được 1.000đ', async () => {
  const maxAmountError = 'Số tiền tối đa 99.999.999đ';
  await openBudget();
  await click(await showButton('Đặt hạn mức Ăn uống'));
  await enterDigits('10000000');
  expect(queryLabel('Số tiền 10.000.000đ')).not.toBeNull();
  expect(button(SAVE_LIMIT).disabled).toBe(false);

  await press('0');
  await showText(maxAmountError);
  expect(button(SAVE_LIMIT).disabled).toBe(true);
  await press(SAVE_LIMIT);
  expect(await getCategoryBudget(NOV, 'an_uong')).toBeNull();

  await longPressBackspace();
  expect(queryLabel('Số tiền 0đ')).not.toBeNull();
  expect(queryText(maxAmountError)).toBeNull();
  expect(button(SAVE_LIMIT).disabled).toBe(true);

  await enterDigits(['1', 'Ba số không']);
  expect(queryLabel('Số tiền 1.000đ')).not.toBeNull();
  expect(button(SAVE_LIMIT).disabled).toBe(false);
  await press(SAVE_LIMIT);
  await showText('Đã chi 0đ / 1.000đ (Còn 1.000đ)');
  expect(await getCategoryBudget(NOV, 'an_uong')).toMatchObject({ amount: 1_000 });
});

test('US14 AC2 · tổng 3.500.000đ > 3.000.000đ, đúng chữ/màu cảnh báo và vẫn lưu', async () => {
  await seedMonthlyBudget(3_000_000);
  await seedLimit('an_uong', 2_000_000);
  await open('/budget');
  await click(await showButton('Hạn mức theo danh mục'));
  await click(await showButton('Đặt hạn mức Di chuyển'));
  await enterDigits(['1', '5', '0', '0', 'Ba số không']);
  expect(button(SAVE_LIMIT).disabled).toBe(false);
  await press(SAVE_LIMIT);
  const warning = await showText('Tổng hạn mức danh mục (3.500.000đ) đang lớn hơn ngân sách tháng (3.000.000đ)');
  expect(styleOf(warning).color).toBe(colors.warningText);
  expect(warning.parentElement.getAttribute('role')).toBe('alert');
  expect(styleOf(warning.parentElement).backgroundColor).toBe(colors.warningLight);
  expect(await getCategoryBudget(NOV, 'di_chuyen')).toMatchObject({ amount: 1_500_000 });
  await press('Hạn mức Di chuyển');
  expect(queryLabel('Số tiền 1.500.000đ')).not.toBeNull();
  expect(button(SAVE_LIMIT).disabled).toBe(false);
  await longPressBackspace();
  await enterDigits(['1', '6', '0', '0', 'Ba số không']);
  await press(SAVE_LIMIT);
  await showText('Tổng hạn mức danh mục (3.600.000đ) đang lớn hơn ngân sách tháng (3.000.000đ)');
  expect(await getCategoryBudget(NOV, 'di_chuyen')).toMatchObject({ amount: 1_600_000 });
});

test.each([
  [99_999, 70, 'An toàn', 'Đã chi 699.999đ / 1.000.000đ (Còn 300.001đ)'],
  [100_000, 70, 'Sắp chạm', 'Đã chi 700.000đ / 1.000.000đ (Còn 300.000đ)'],
  [150_000, 75, 'Sắp chạm', 'Đã chi 750.000đ / 1.000.000đ (Còn 250.000đ)'],
  [520_000, 100, 'Vượt mức', 'Đã vượt 120.000đ'],
])('US14 AC3 · 600.000đ cha + %iđ con → tiến độ %i%%, %s và số tiền chính xác', async (childSpend, percent, status, copy) => {
  const coffee = await seedCategory('Cà phê', { parentId: 'an_uong' });
  await seedLimit('an_uong', 1_000_000);
  await saveTransaction(entry('parent-spend', 'an_uong', 600_000));
  await saveTransaction(entry('child-spend', coffee.id, childSpend));
  await openBudget();
  const row = await showButton('Hạn mức Ăn uống');
  expect(queryLabel(`Trạng thái: ${status}`, row)).not.toBeNull();
  const summary = requireNode(queryText(copy, row), copy);
  const progress = queryRole('progressbar', {}, row);
  expect(progress?.getAttribute('aria-valuenow')).toBe(String(percent));
  expect(queryRole('button', { name: 'Đặt hạn mức Cà phê' })).toBeNull();
  if (status === 'Vượt mức') expect(styleOf(summary).color).toBe(colors.dangerText);
});

test('US14 AC4 · bật CARRY_LEFTOVER trong sheet, tháng 12 có 1.150.000đ và chú thích +150.000đ', async () => {
  await saveTransaction(entry('nov-spend', 'an_uong', 850_000));
  await seedLimit('an_uong', 1_000_000, { month: DEC });
  const november = await openBudget();
  await click(await showButton('Đặt hạn mức Ăn uống'));
  expect(queryText('Chỉ chuyển phần dư dương; chi lố không trừ sang tháng sau')).not.toBeNull();
  await click(requireNode(queryRole('switch', { name: CARRY_LABEL, checked: false }), CARRY_LABEL));
  await enterDigits(['1', 'Ba số không', 'Ba số không']);
  await press(SAVE_LIMIT);
  await showButton('Hạn mức Ăn uống');
  expect(await getCategoryBudget(NOV, 'an_uong')).toMatchObject({ rolloverPolicy: 'CARRY_LEFTOVER' });
  await november.unmount();

  await openBudget(DEC);
  const december = await showButton('Hạn mức Ăn uống');
  expect(queryText('Đã chi 0đ / 1.150.000đ (Còn 1.150.000đ)', december)).not.toBeNull();
  expect(queryText('+150.000đ dư tháng trước', december)).not.toBeNull();
});

test('US14 AC5 · tháng 11 vượt 120.000đ, tháng 12 vẫn 500.000đ và không hiện dư tháng trước', async () => {
  await seedLimit('mua_sam', 500_000, { rolloverPolicy: 'CARRY_LEFTOVER' });
  await seedLimit('mua_sam', 500_000, { month: DEC });
  await saveTransaction(entry('nov-over', 'mua_sam', 620_000));
  const november = await openBudget();
  await showText('Đã vượt 120.000đ');
  await november.unmount();
  await openBudget(DEC);
  const december = await showButton('Hạn mức Mua sắm & Sinh hoạt');
  expect(queryText('Đã chi 0đ / 500.000đ (Còn 500.000đ)', december)).not.toBeNull();
  expect(queryText(/dư tháng trước/u, december)).toBeNull();
});

test('M13/M14 · vùng chạm đo theo style và khoảng trống hàng điều khiển ở viewport 360dp', async () => {
  const width = 360;
  const minimum = 48;
  function expectTarget(node) {
    const { width, height, minWidth, minHeight } = styleOf(node);
    expect(minWidth ?? width).toBeGreaterThanOrEqual(minimum);
    expect(minHeight ?? height).toBeGreaterThanOrEqual(minimum);
  }
  const manage = await open('/categories');
  expectTarget(await showButton('+ Thêm'));
  expectTarget(button('Quay lại'));
  expectTarget(await showButton('Chuyển Ăn uống xuống'));
  expectTarget(button('Chuyển Di chuyển lên'));
  await press('+ Thêm');
  expectTarget(await findRole('radio', 'Ăn uống'));
  for (const cell of roleNodes('radio', { name: /^(Biểu tượng |Màu )/u })) expectTarget(cell);
  expectTarget(button('Lưu danh mục'));
  await manage.unmount();

  await openBudget();
  const unbudgeted = await showButton('Đặt hạn mức Ăn uống');
  expect(styleOf(unbudgeted).minHeight).toBeGreaterThanOrEqual(minimum);
  await click(unbudgeted);
  const dialog = dialogAt('Hạn mức · Ăn uống');
  expectTarget(button('Đóng', dialog));
  expectTarget(button(SAVE_LIMIT, dialog));
  const thresholdChips = roleNodes('radio', {}, dialog);
  expect(thresholdChips).toHaveLength(5);
  for (const chip of thresholdChips) expectTarget(chip);
  const chipGap = styleOf(thresholdChips[0].parentElement).gap;
  expect(thresholdChips.length * minimum + (thresholdChips.length - 1) * chipGap + 2 * spacing.page).toBeLessThanOrEqual(width);
  const key = button('1', dialog);
  expect(styleOf(key).minHeight).toBeGreaterThanOrEqual(minimum);
  expect((width - 2 * spacing.page - 2 * styleOf(key.parentElement).gap) / 3).toBeGreaterThanOrEqual(minimum);
});
