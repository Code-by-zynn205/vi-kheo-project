import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { act } from 'react';
import { useRouter } from 'expo-router';
import TabsLayout from '@/app/(tabs)/_layout';
import ReportRoute from '@/app/(tabs)/report';
import DeleteAllDataRoute from '@/app/delete-all-data';
import EditRoute from '@/app/edit/[id]';
import HistoryRoute from '@/app/history';
import RecurringFormRoute from '@/app/recurring/form';
import RecurringListRoute from '@/app/recurring/index';
import ReportDetailRoute from '@/app/report-category';
import { DonutChart } from '@/components/DonutChart';
import { Icon } from '@/components/Icon';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Snackbar } from '@/components/Snackbar';
import { TransactionItem } from '@/components/TransactionItem';
import { SYSTEM_CATEGORIES } from '@/logic/categories';
import { syncReminders } from '@/reminder/scheduler';
import { createCategory, setCategoryHidden } from '@/storage/categories';
import { initStorage } from '@/storage/db';
import { listRecurringRules } from '@/storage/recurring';
import { getTransaction, listTransactions, saveTransaction } from '@/storage/transactions';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { makeTestDb } from './helpers/sqljsDb';

jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('@/reminder/scheduler', () => ({ syncReminders: jest.fn(async () => {}) }));
jest.mock('@/theme/colors', () => {
  const theme = jest.requireActual('@/theme/colors');
  // Hai token trùng mã hex ở chế độ sáng. Tách chúng trước khi các component tạo style.
  return { ...theme, colors: { ...theme.colors, onPrimary: '#FDFCF7' } };
});

// Giữ route, màn hình, component, hook và SQLite thật. Ghi lại prop native để kiểm bằng JSDOM.
jest.mock('react-native', () => {
  const layout = (style) => {
    const resolved = typeof style === 'function' ? style({ pressed: false }) : style;
    return JSON.stringify(Object.assign({}, ...[resolved].flat(Infinity).filter(Boolean)));
  };
  const View = ({ accessibilityLabel, accessibilityRole, children, pointerEvents, ref, style }) => (
    <div ref={ref} role={accessibilityRole === 'image' ? 'img' : accessibilityRole}
      aria-label={accessibilityLabel} data-pointer-events={pointerEvents} data-layout={layout(style)}>
      {children}
    </div>
  );

  return {
    AccessibilityInfo: { setAccessibilityFocus: () => {} },
    AppState: { addEventListener: () => ({ remove() {} }) },
    findNodeHandle: () => null,
    PanResponder: { create: () => ({ panHandlers: {} }) },
    Platform: { OS: 'android' },
    StyleSheet: { create: (styles) => styles },
    KeyboardAvoidingView: View,
    View,
    Pressable: ({ accessibilityLabel, accessibilityRole, accessibilityState, children, disabled, onPress, style }) => (
      <button type="button" role={accessibilityRole ?? 'button'} aria-label={accessibilityLabel}
        aria-checked={accessibilityState?.checked} aria-selected={accessibilityState?.selected}
        disabled={disabled} onClick={onPress} data-layout={layout(style)}>
        {children}
      </button>
    ),
    Text: ({ accessibilityLabel, accessibilityRole, adjustsFontSizeToFit, children, minimumFontScale, numberOfLines, style }) => (
      <span role={accessibilityRole === 'header' ? 'heading' : accessibilityRole} aria-label={accessibilityLabel}
        data-layout={layout(style)} data-lines={numberOfLines} data-adjusts={adjustsFontSizeToFit}
        data-minimum-scale={minimumFontScale}>
        {children}
      </span>
    ),
    TextInput: ({ accessibilityLabel, editable, onBlur, onChangeText, onFocus, placeholder, ref, value }) => (
      <input ref={ref} aria-label={accessibilityLabel} placeholder={placeholder} value={value}
        disabled={editable === false} onChange={() => {}}
        onInput={(event) => onChangeText(event.currentTarget.value)} onFocus={onFocus} onBlur={onBlur} />
    ),
    ScrollView: ({ children, style, contentContainerStyle }) => (
      <div data-scroll-view="" data-layout={layout(style)}>
        <div data-scroll-content="" data-layout={layout(contentContainerStyle)}>{children}</div>
      </div>
    ),
    Modal: ({ visible, children }) => visible ? <div role="dialog">{children}</div> : null,
    FlatList: ({ data, keyExtractor, ListHeaderComponent, ListFooterComponent, renderItem }) => (
      <div>
        {ListHeaderComponent}
        {data.map((item, index) => <div key={keyExtractor(item, index)}>{renderItem({ item, index })}</div>)}
        {ListFooterComponent}
      </div>
    ),
  };
});
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireMock('react-native').View }));
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: ({ children, width, height }) => <svg width={width} height={height}>{children}</svg>,
  Circle: ({ stroke }) => <circle stroke={stroke} />,
}));

jest.mock('expo-router', () => {
  const { Children, createContext, useContext, useEffect, useState } = jest.requireActual('react');
  const RouteContext = createContext({});
  const asRoute = (target) => typeof target === 'string' ? { pathname: target, params: {} } : target;
  const router = { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn(), setParams: jest.fn() };

  function TestRouter({ initial, routes }) {
    const [stack, setStack] = useState(() => [asRoute(initial)]);
    router.push.mockImplementation((target) => setStack((current) => [...current, asRoute(target)]));
    router.back.mockImplementation(() => setStack((current) => current.length > 1 ? current.slice(0, -1) : current));
    router.dismissTo.mockImplementation((target) => setStack([asRoute(target)]));
    router.setParams.mockImplementation((params) => setStack((current) => [
      ...current.slice(0, -1), { ...current.at(-1), params: { ...current.at(-1).params, ...params } },
    ]));
    return stack.map(({ pathname, params }, index) => {
      const Route = routes[pathname];
      const focused = index === stack.length - 1;
      return (
        <RouteContext.Provider key={index + ':' + pathname} value={{ focused, params }}>
          <div hidden={!focused}><Route /></div>
        </RouteContext.Provider>
      );
    });
  }

  function Tabs({ children, screenOptions }) {
    const [selected, setSelected] = useState('index');
    return (
      <div role="tablist">
        {Children.map(children, ({ props: { name, options } }) => {
          const focused = selected === name;
          const color = focused ? screenOptions.tabBarActiveTintColor : screenOptions.tabBarInactiveTintColor;
          return (
            <button type="button" role="tab" aria-label={options.title} aria-selected={focused}
              onClick={() => setSelected(name)}>
              {options.tabBarIcon?.({ focused, color, size: 24 })}
            </button>
          );
        })}
      </div>
    );
  }

  Tabs.Screen = () => null;
  return {
    Tabs,
    TestRouter,
    useRouter: () => router,
    useLocalSearchParams: () => useContext(RouteContext).params,
    useFocusEffect(callback) {
      const { focused } = useContext(RouteContext);
      useEffect(() => focused ? callback() : undefined, [callback, focused]);
    },
    usePreventRemove: () => () => {},
  };
});

const { TestRouter } = jest.requireMock('expo-router');
const router = useRouter();
const routes = {
  '/delete-all-data': DeleteAllDataRoute,
  '/edit/[id]': EditRoute,
  '/history': HistoryRoute,
  '/recurring': RecurringListRoute,
  '/recurring/form': RecurringFormRoute,
  '/report': ReportRoute,
  '/report-category': ReportDetailRoute,
};
const DATE = '2026-11-18';
const STAMP = DATE + 'T02:00:00.000Z';
const REPORT_DETAIL = {
  pathname: '/report-category',
  params: { categoryId: 'an_uong', from: '2026-11-01', to: '2026-11-30' },
};
const REPORT_ROW = 'Bữa trưa, 09:00, −35.000đ';
const LOAD_ERROR = 'Không tải được dữ liệu. Thử lại.';
const SAVE_ERROR = 'Chưa lưu được. Thử lại.';
const DELETE_HELPER = 'Gõ chữ in hoa XOÁ (hoặc XOA không dấu)';
const CUSTOM_EXPENSE = { kind: 'EXPENSE', name: 'Phòng gym', iconKey: 'target', colorKey: 'mua_sam' };
let dom;
let createRoot;
let root;
let container;
let db;

jest.setTimeout(15_000);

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
  jest.setSystemTime(new Date(STAMP));
  db = await makeTestDb();
  await initStorage(db);
  container = document.createElement('main');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  jest.restoreAllMocks();
  db.close();
  jest.useRealTimers();
});

const render = (element) => act(async () => root.render(element));
const open = (initial) => render(<TestRouter initial={initial} routes={routes} />);
const visible = (selector, scope = container) => [...scope.querySelectorAll(selector)]
  .filter((node) => !node.closest('[hidden]'));
const named = (name, role = 'button', scope) => visible('[role="' + role + '"]', scope)
  .find((node) => (node.getAttribute('aria-label') ?? node.textContent) === name) ?? null;
const textNodes = (content, scope) => visible('span', scope).filter((node) => node.textContent === content);
const text = (content, scope) => textNodes(content, scope)[0] ?? null;
const styleOf = (node) => JSON.parse(node.dataset.layout);
const press = async (name, role) => {
  const node = named(name, role);
  expect(node).not.toBeNull();
  expect(node.disabled).toBe(false);
  await act(async () => node.click());
};
const tick = (ms) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
const iconIn = (scope) => scope.querySelector('[data-pointer-events="none"]');
const strokesOf = (icon) => [...icon.children].map(styleOf);
const expectIcon = (icon, reference, color) => {
  expect(icon).not.toBeNull();
  expect(styleOf(icon)).toMatchObject({ width: 24, height: 24 });
  const strokes = strokesOf(icon);
  expect(strokes.length).toBeGreaterThan(0);
  expect(strokes).toEqual(strokesOf(reference));
  for (const stroke of strokes) expect(stroke.backgroundColor ?? stroke.borderColor).toBe(color);
};
const makeTransaction = (fields = {}) => ({
  id: 'lunch', type: 'EXPENSE', categoryId: 'an_uong', note: 'Bữa trưa', amount: 35_000,
  date: DATE, createdAt: STAMP, updatedAt: STAMP, deletedAt: null, ...fields,
});

async function openReportEdit() {
  await saveTransaction(makeTransaction());
  await saveTransaction(makeTransaction({
    id: 'older-lunch', date: '2026-10-18', note: 'Ngoài kỳ báo cáo', amount: 70_000,
    createdAt: '2026-10-18T02:00:00.000Z', updatedAt: '2026-10-18T02:00:00.000Z',
  }));
  await open(REPORT_DETAIL);
  expect(text('Ngoài kỳ báo cáo')).toBeNull();
  await press(REPORT_ROW);
  expect(router.push).toHaveBeenCalledWith({ pathname: '/edit/[id]', params: { id: 'lunch', from: 'report-detail' } });
}
async function deleteFromReport() {
  await openReportEdit();
  await press('Xoá khoản này');
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(router.dismissTo).not.toHaveBeenCalled();
  expect(text('Không còn khoản chi nào trong mục này')).not.toBeNull();
  expect(named(REPORT_ROW)).toBeNull();
}

test('UI-BUG-01: cả ba tab vẽ icon 24px và đổi màu khi đổi tab', async () => {
  const tabs = [['Trang chủ', 'home'], ['Ngân sách', 'wallet'], ['Báo cáo', 'report']];
  await render(<>
    <TabsLayout />
    <div data-default-icon=""><Icon name="khac" color={colors.primary} /></div>
    {tabs.map(([label, icon]) => [colors.primary, colors.textSecondary].map((color) => (
      <div key={icon + color} data-icon={icon} data-color={color}><Icon name={icon} color={color} /></div>
    )))}
  </>);
  expect(visible('[role="tab"]')).toHaveLength(3);
  const reference = (icon, color) => iconIn(container.querySelector('[data-icon="' + icon + '"][data-color="' + color + '"]'));
  const fallback = strokesOf(iconIn(container.querySelector('[data-default-icon]')));
  const geometries = tabs.map(([, icon]) => strokesOf(reference(icon, colors.primary)));
  for (const geometry of geometries) expect(geometry).not.toEqual(fallback);
  expect(new Set(geometries.map((shape) => JSON.stringify(shape))).size).toBe(3);
  const check = (activeTab) => {
    for (const [label, icon] of tabs) {
      const tab = named(label, 'tab');
      const active = activeTab === label;
      const color = active ? colors.primary : colors.textSecondary;
      expect(tab.getAttribute('aria-selected')).toBe(String(active));
      expectIcon(iconIn(tab), reference(icon, color), color);
    }
  };
  check('Trang chủ');
  await press('Ngân sách', 'tab');
  check('Ngân sách');
  await press('Báo cáo', 'tab');
  check('Báo cáo');
});

test('UI-BUG-02: sửa từ chi tiết báo cáo quay lại bằng back, giữ kỳ và hiện tổng mới', async () => {
  await openReportEdit();
  await press('0');
  await press('Lưu thay đổi');
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(router.dismissTo).not.toHaveBeenCalled();
  expect(text('Đã lưu thay đổi', container.querySelector('[role="alert"]'))).not.toBeNull();
  expect((await getTransaction('lunch')).amount).toBe(350_000);
  expect(text('Ngoài kỳ báo cáo')).toBeNull();
  expect(named('Bữa trưa, 09:00, −350.000đ')).not.toBeNull();
  expect(textNodes('−350.000đ')).toHaveLength(2);
  expect(text('100% tổng chi · 1 khoản')).not.toBeNull();
});

test('UI-BUG-02: xoá khoản cuối, Snackbar dùng tiền đã lưu, Hoàn tác khôi phục danh sách và tổng', async () => {
  await openReportEdit();
  await press('0');
  await press('Xoá khoản này');
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(router.dismissTo).not.toHaveBeenCalled();
  expect(text('Không còn khoản chi nào trong mục này')).not.toBeNull();
  expect(named(REPORT_ROW)).toBeNull();
  expect(await listTransactions(REPORT_DETAIL.params.from, REPORT_DETAIL.params.to)).toEqual([]);
  expect(text('Đã xoá khoản 35.000đ', container.querySelector('[role="alert"]'))).not.toBeNull();
  await tick(7_999);
  const undo = named('Hoàn tác');
  expect(undo).not.toBeNull();

  const write = jest.spyOn(db, 'runAsync');
  syncReminders.mockClear();
  await act(async () => {
    undo.click();
    undo.click();
  });
  expect(write.mock.calls.filter(([sql]) => /SET deleted_at = NULL/.test(sql))).toHaveLength(1);
  expect(syncReminders).toHaveBeenCalledTimes(1);
  expect(named(REPORT_ROW)).not.toBeNull();
  expect(text('Không còn khoản chi nào trong mục này')).toBeNull();
  expect(textNodes('−35.000đ')).toHaveLength(2);
  expect(text('100% tổng chi · 1 khoản')).not.toBeNull();
  expect(text('Đã xoá khoản 35.000đ')).toBeNull();
});

test('UI-BUG-02: nút Hoàn tác tự ẩn đúng 8 giây', async () => {
  await deleteFromReport();
  await tick(7_999);
  expect(named('Hoàn tác')).not.toBeNull();
  await tick(1);
  expect(named('Hoàn tác')).toBeNull();
  expect(text('Đã xoá khoản 35.000đ')).toBeNull();
});

test('UI-BUG-02: lỗi ghi khi Hoàn tác hiện đúng Snackbar và Thử lại phục hồi giao dịch', async () => {
  await deleteFromReport();
  await db.execAsync(
    "CREATE TRIGGER qa_fail_restore BEFORE UPDATE OF deleted_at ON transactions " +
    "WHEN NEW.deleted_at IS NULL BEGIN SELECT RAISE(ABORT, 'restore failed'); END",
  );
  await press('Hoàn tác');
  const alert = container.querySelector('[role="alert"]');
  expect(text('Không hoàn tác được. Thử lại.', alert)).not.toBeNull();
  expect(named('Thử lại', 'button', alert)).not.toBeNull();
  expect(named(REPORT_ROW)).toBeNull();

  await db.execAsync('DROP TRIGGER qa_fail_restore');
  await press('Thử lại');
  expect(named(REPORT_ROW)).not.toBeNull();
  expect(textNodes('−35.000đ')).toHaveLength(2);
  expect(text('Không hoàn tác được. Thử lại.')).toBeNull();
});

test('UI-BUG-03: token 600 giữ nguyên kích thước và chiều cao dòng trên chip và nút Snackbar', async () => {
  const category = await createCategory(CUSTOM_EXPENSE);
  await open('/recurring/form');
  await press(category.name, 'radio');
  expect(styleOf(text(category.name))).toMatchObject(typography.captionStrong);
  expect(typography.captionStrong).toMatchObject({ fontSize: 12, fontWeight: '600', lineHeight: 16 });
  await render(<Snackbar message="Đã xoá khoản 35.000đ" visible actionLabel="Hoàn tác" />);
  expect(styleOf(text('Hoàn tác'))).toMatchObject(typography.bodyStrong);
  expect(typography.bodyStrong).toMatchObject({ fontSize: 14, fontWeight: '600', lineHeight: 20 });
});

test('UI-BUG-04: DonutChart tự co 99.999.999đ trên một dòng với tỉ lệ tối thiểu 0,75', async () => {
  await render(<DonutChart total={99_999_999} rows={[{ categoryId: 'an_uong', amount: 99_999_999, percent: 100 }]} />);
  const total = text('99.999.999đ', named('Tổng chi 99.999.999đ', 'img'));
  expect(total.dataset).toMatchObject({ lines: '1', adjusts: 'true', minimumScale: '0.75' });
});

test('UI-BUG-05: lọc Lịch sử theo danh mục tự tạo, gắn tên đúng lên chip và chỉ giữ khoản khớp', async () => {
  const category = await createCategory(CUSTOM_EXPENSE);
  const hidden = await createCategory({ ...CUSTOM_EXPENSE, name: 'Đã ẩn' });
  await setCategoryHidden(hidden.id, true);
  const income = await createCategory({ ...CUSTOM_EXPENSE, kind: 'INCOME', name: 'Làm thêm' });
  await saveTransaction(makeTransaction({ id: 'gym', note: null, categoryId: category.id, amount: 60_000 }));
  await saveTransaction(makeTransaction());
  await open('/history');

  expect(named('Phòng gym, 09:00, −60.000đ')).not.toBeNull();
  expect(named(REPORT_ROW)).not.toBeNull();
  await press('Lọc');
  expect(named('Danh mục: ' + income.name)).not.toBeNull();
  expect(named('Danh mục: ' + hidden.name)).toBeNull();
  await press('Danh mục: ' + category.name);
  expect(named('Danh mục: ' + category.name).getAttribute('aria-selected')).toBe('true');
  await press('Lọc');

  expect(text('1 khoản · Chi −60.000đ · Thu +0đ')).not.toBeNull();
  expect(named(REPORT_ROW)).toBeNull();
  const row = visible('button').find((node) => node.getAttribute('aria-label')?.startsWith('Phòng gym,'));
  expect(row).toBeDefined();
  expect(row.getAttribute('aria-label')).toContain('−60.000đ');
  expect(text(category.name, row)).not.toBeNull();
  expect(textNodes(category.name)).toHaveLength(2);
});

test('UI-BUG-05/09: form lưu danh mục chi tự tạo, dòng định kỳ hiện tên, icon, màu và phụ đề một dòng', async () => {
  const category = await createCategory(CUSTOM_EXPENSE);
  await render(<>
    <TestRouter initial="/recurring" routes={routes} />
    <div data-reference=""><Icon name="target" color={colors.catMuaSam} /></div>
  </>);
  await press('+ Thêm');
  await press(category.name, 'radio');
  expect(named(category.name, 'radio').getAttribute('aria-checked')).toBe('true');
  expect(named('Tuỳ chỉnh')).toBeNull();
  await press('6');
  await press('0');
  await press('Ba số không');
  // Chọn ngày sau hôm nay để bản ghi mới chưa sinh kỳ chờ xác nhận.
  await press('Ngày 19');
  await press('Lưu khoản định kỳ');

  expect(router.back).toHaveBeenCalledTimes(1);
  const rules = await listRecurringRules();
  expect(rules).toHaveLength(1);
  expect(rules[0]).toMatchObject({ categoryId: category.id, type: 'EXPENSE', amount: 60_000 });
  const detail = 'Hằng tháng · ngày 19 · Kỳ tới: 19/11';
  const rowName = 'Phòng gym, ' + detail + ', −60.000đ';
  const row = named(rowName);
  expect(text(category.name, row)).not.toBeNull();
  expect(text(detail, row).dataset.lines).toBe('1');
  expectIcon(iconIn(row), iconIn(container.querySelector('[data-reference]')), colors.catMuaSam);
});

test.each([
  ['thu_nhap', undefined, 'Thu nhập', 'wallet', colors.success],
  ['thu_nhap', SYSTEM_CATEGORIES, 'Thu nhập', 'wallet', colors.success],
  ['di_chuyen', undefined, 'Khoản thu', null, null],
  ['di_chuyen', SYSTEM_CATEGORIES, 'Khoản thu', null, null],
  [null, SYSTEM_CATEGORIES, 'Khoản thu', null, null],
])('UI-BUG-06: khoản thu có categoryId %s hiện đúng tiêu đề và badge', async (categoryId, categories, title, icon, color) => {
  await render(<>
    <TransactionItem transaction={makeTransaction({ type: 'INCOME', categoryId, note: null })}
      categories={categories} onPress={() => {}} />
    {icon && <div data-reference=""><Icon name={icon} color={color} /></div>}
  </>);
  const row = named(title + ', 09:00, +35.000đ');
  expect(text(title, row)).not.toBeNull();
  const renderedIcon = iconIn(row);
  if (icon) {
    expect(styleOf(renderedIcon.parentElement)).toMatchObject({ width: spacing.touch - 8, height: spacing.touch - 8 });
    expectIcon(renderedIcon, iconIn(container.querySelector('[data-reference]')), color);
  } else {
    expect(renderedIcon).toBeNull();
  }
});

test('UI-BUG-06: khoản thu tự tạo hiện tên, badge và màu riêng trong Lịch sử', async () => {
  const category = await createCategory({ kind: 'INCOME', name: 'Làm thêm', iconKey: 'bolt', colorKey: 'primary' });
  await saveTransaction(makeTransaction({ type: 'INCOME', categoryId: category.id, note: null }));
  await render(<>
    <TestRouter initial="/history" routes={routes} />
    <div data-reference=""><Icon name="bolt" color={colors.primary} /></div>
  </>);
  const row = named('Làm thêm, 09:00, +35.000đ');
  expect(text('Làm thêm', row)).not.toBeNull();
  const icon = iconIn(row);
  expect(styleOf(icon.parentElement)).toMatchObject({ width: spacing.touch - 8, height: spacing.touch - 8 });
  expectIcon(icon, iconIn(container.querySelector('[data-reference]')), colors.primary);
});

test.each([
  ['danh sách', '/recurring'],
  ['form sửa', { pathname: '/recurring/form', params: { id: 'missing' } }],
])('UI-BUG-07: %s định kỳ phân biệt lỗi đọc SQLite với lỗi lưu', async (_name, initial) => {
  await db.execAsync('DROP TABLE recurring_rules');
  await open(initial);
  expect(text(LOAD_ERROR)).not.toBeNull();
  expect(named('Thử lại')).not.toBeNull();
  expect(text(SAVE_ERROR)).toBeNull();
});

test('UI-BUG-07: form định kỳ vẫn báo lỗi lưu khi SQLite từ chối ghi', async () => {
  await db.execAsync(
    "CREATE TRIGGER qa_fail_save BEFORE INSERT ON recurring_rules BEGIN SELECT RAISE(ABORT, 'save failed'); END",
  );
  await open('/recurring/form');
  await press('5');
  await press('Ba số không');
  await press('Lưu khoản định kỳ');

  expect(text(SAVE_ERROR, container.querySelector('[role="alert"]'))).not.toBeNull();
  expect(text(LOAD_ERROR)).toBeNull();
  expect(router.back).not.toHaveBeenCalled();
  expect(named('Lưu khoản định kỳ').disabled).toBe(false);
  expect(await listRecurringRules()).toEqual([]);
});

test('UI-BUG-08: helper khớp đặc tả và xác nhận chấp nhận XOÁ lẫn XOA in hoa', async () => {
  expect(readFileSync('docs/design/screens/DeleteAllDataScreen.md', 'utf8')).toContain(DELETE_HELPER);
  await open('/delete-all-data');
  expect(text(DELETE_HELPER)).not.toBeNull();
  const input = container.querySelector('input[aria-label="Gõ XOÁ để xác nhận"]');
  const deleteButton = named('Xoá toàn bộ dữ liệu');
  expect(deleteButton.disabled).toBe(true);
  for (const [value, disabled] of [['xoa', true], ['XOÁ', false], ['XOA', false], ['XO', true]]) {
    await act(async () => {
      input.value = value;
      input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    });
    expect(deleteButton.disabled).toBe(disabled);
  }
});

test('UI-BUG-09: nút xoá ở cuối vùng cuộn, lưu và bàn phím nằm trong footer riêng', async () => {
  await openReportEdit();
  const deleteButton = named('Xoá khoản này');
  const save = named('Lưu thay đổi');
  const keypad = named('Xoá lùi');
  const scrollContent = deleteButton.closest('[data-scroll-content]');
  expect(scrollContent.lastElementChild).toBe(deleteButton);
  expect(named('Gắn nhãn').parentElement).toBe(scrollContent);
  expect(styleOf(deleteButton)).toMatchObject({ marginTop: spacing.xl, minHeight: spacing.touch });
  expect(save.closest('[data-scroll-view]')).toBeNull();
  expect(keypad.closest('[data-scroll-view]')).toBeNull();
  expect(save.parentElement.contains(keypad)).toBe(true);
});

test('UI-BUG-09: Hạn mức danh mục chỉ hiện khi báo cáo tải thành công', async () => {
  await saveTransaction(makeTransaction());
  let rejectRead;
  const read = jest.spyOn(db, 'getAllAsync').mockImplementationOnce(() => new Promise((_resolve, reject) => {
    rejectRead = reject;
  }));
  await open('/report');
  expect(read.mock.calls[0][0]).toContain('FROM transactions');
  expect(named('Hạn mức danh mục')).toBeNull();
  expect(text('Không tải được báo cáo.')).toBeNull();

  await act(async () => rejectRead(new Error('read failed')));
  expect(text('Không tải được báo cáo.')).not.toBeNull();
  expect(named('Hạn mức danh mục')).toBeNull();
  await press('Thử lại');
  expect(text('Không tải được báo cáo.')).toBeNull();
  expect(named('Hạn mức danh mục')).not.toBeNull();
});

test('UI-BUG-09: chữ sáng của SegmentedControl và Snackbar dùng colors.onPrimary', async () => {
  expect(colors.onPrimary).not.toBe(colors.bgCard);
  await render(<>
    <SegmentedControl options={[{ value: 'CHI', label: 'Chi' }, { value: 'THU', label: 'Thu' }]}
      value="CHI" onChange={() => {}} />
    <Snackbar message="Đã lưu thay đổi" visible />
  </>);
  expect(styleOf(text('Chi')).color).toBe(colors.onPrimary);
  expect(styleOf(text('Thu')).color).toBe(colors.textSecondary);
  expect(styleOf(text('Đã lưu thay đổi')).color).toBe(colors.onPrimary);
});
