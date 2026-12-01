import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { act } from 'react';
import { useRouter } from 'expo-router';
import AddRoute from '@/app/add';
import EditRoute from '@/app/edit/[id]';
import HistoryRoute from '@/app/history';
import { HomeScreen } from '@/screens/HomeScreen';
import { filterTransactions, normalizeTagName, stripVietnameseDiacritics } from '@/logic/tagSearch';
import { syncReminders } from '@/reminder/scheduler';
import { ensureAppMeta } from '@/storage/appMeta';
import { initStorage } from '@/storage/db';
import { openAppDb } from '@/storage/openAppDb';
import { createTag, getTransactionTags, listTags, setTransactionTags, TagStorageError } from '@/storage/tags';
import { getTransaction, saveTransaction } from '@/storage/transactions';
import { makeTestDb } from './helpers/sqljsDb';

jest.mock('react-native', () => {
  const styleOf = (style) => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
  const domStyle = (style) => {
    const { flex, flexDirection, height, minHeight, minWidth, paddingHorizontal, width } = styleOf(style);
    return { flex, flexDirection, height, minHeight, minWidth, paddingInline: paddingHorizontal, width };
  };

  return {
    AccessibilityInfo: { setAccessibilityFocus: () => {} },
    findNodeHandle: () => null,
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
    TextInput: ({ accessibilityLabel, placeholder, value, onChangeText, onFocus, onBlur }) => (
      <input aria-label={accessibilityLabel} placeholder={placeholder} value={value} onChange={() => {}}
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

  function TestRouter({ home, history, edit, add, initialPath }) {
    const screens = { '/': home, '/history': history, '/edit/[id]': edit, '/add': add };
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
        <RouteContext.Provider key={`${pathname}:${index}`} value={{ params, focused }}>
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
const twoDaysAgo = '2026-11-18';
const noResult = 'Không tìm thấy khoản nào phù hợp';
const loadError = 'Không tải được dữ liệu. Thử lại.';
const SEARCH = 'Tìm theo ghi chú, nhãn...';
const PICKER_INPUT = 'Tìm hoặc tạo nhãn mới';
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
const labelOf = (node) => node.getAttribute('aria-label') ?? node.textContent;
const button = (label, scope = container) => visible('button', scope).find((node) => labelOf(node) === label);
const buttonStarting = (prefix) => visible('button').find((node) => labelOf(node).startsWith(prefix));
const text = (value) => visible('span').find((node) => node.textContent === value);
const input = (label) => visible('input').find((node) => node.getAttribute('aria-label') === label);
const dialog = () => visible('[role="dialog"]')[0];
const alert = () => visible('[role="alert"]')[0];
const dateButton = (label) => `Chọn ngày, đang xem ${label}`;
const expectDay = (label) => expect(button(dateButton(label))).toBeDefined();
const expectSummary = (value) => expect(text(value)).toBeDefined();
const rowLabels = () => visible('button[aria-label]').map(labelOf).filter((l) => /[+−][\d.]+đ(,|$)/.test(l));
const rowNames = () => rowLabels().map((l) => l.split(',')[0]);
const px = (node, key) => parseFloat(node.style[key]) || 0;
const touchOk = (node) => Math.max(px(node, 'height'), px(node, 'minHeight')) >= 48;
const clearButtons = () => visible('button').filter((b) => labelOf(b) === 'Xoá bộ lọc');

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

async function typeInto(label, value) {
  const field = input(label);
  expect(field).toBeDefined();
  await act(async () => {
    field.value = value;
    field.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
}

function mount(initialPath = '/history') {
  return act(async () => root.render(
    <TestRouter home={<HomeScreen />} history={<HistoryRoute />} edit={<EditRoute />} add={<AddRoute />}
      initialPath={initialPath} />,
  ));
}

async function seed(id, amount, { date = yesterday, note = id, type = 'EXPENSE', categoryId, deletedAt = null,
  tags = [], time = '08:00' } = {}) {
  const createdAt = new Date(`${date}T${time}:00`).toISOString();
  await saveTransaction({ id, type, amount, date, note, createdAt, updatedAt: createdAt, deletedAt,
    categoryId: type === 'EXPENSE' ? (categoryId ?? 'an_uong') : null });
  if (tags.length > 0) await setTransactionTags(id, tags.map((tag) => tag.id));
}

const row = (note) => buttonStarting(`${note},`);
const openFilter = () => press('Lọc');
const openEdit = (id, from = 'history') => act(async () => router.push({ pathname: '/edit/[id]', params: { id, from } }));

describe('TG1–TG3 và hợp đồng chuẩn hoá', () => {
  test('TG1, Focus 1: chuẩn hoá tiếng Việt, bỏ # đầu, trim, đ/Đ và dấu NFD', () => {
    expect(normalizeTagName('#  Đồ Án  ')).toEqual({ ok: true, name: 'Đồ Án', normalizedName: 'do an' });
    expect(normalizeTagName('#cuoi-tuan  ')).toEqual({ ok: true, name: 'cuoi-tuan', normalizedName: 'cuoi-tuan' });
    expect(normalizeTagName('##  ')).toEqual({ ok: false, code: 'ERR_TAG_EMPTY' });
    expect(normalizeTagName('a'.repeat(21))).toEqual({ ok: false, code: 'ERR_TAG_TOO_LONG' });
    expect(normalizeTagName('a'.repeat(20)).ok).toBe(true);
    expect(stripVietnameseDiacritics('Đồ Án')).toBe('do an');
    expect(stripVietnameseDiacritics('Cơm trưa')).toBe('com trua');
    expect(stripVietnameseDiacritics('Cờm  trưa')).toBe('com trua');
    expect(stripVietnameseDiacritics('ĐĂNG Ký')).toBe('dang ky');
  });

  test('TG2, AC1: tạo hai nhãn không phân biệt hoa/thường và dấu → ERR_NAME_DUPLICATE "Tên này đã có"', async () => {
    await createTag('do-an');
    await expect(createTag('DO-AN')).rejects.toMatchObject({ code: 'ERR_NAME_DUPLICATE', message: 'Tên này đã có' });
    await createTag('Đồ Án');
    await expect(createTag('#do  an')).rejects.toBeInstanceOf(TagStorageError);
    await expect(createTag('  ')).rejects.toMatchObject({ code: 'ERR_TAG_EMPTY' });
    expect((await listTags()).map((t) => t.normalizedName).sort()).toEqual(['do an', 'do-an']);
  });

  test('AC2: setTransactionTags chặn quá 5 nhãn và khử trùng id', async () => {
    const tags = [];
    for (let i = 0; i < 6; i += 1) tags.push(await createTag(`t${i}`));
    await seed('X', 1_000);
    await expect(setTransactionTags('X', tags.map((t) => t.id))).rejects.toMatchObject({
      code: 'ERR_TAG_LIMIT', message: 'Tối đa 5 nhãn mỗi khoản',
    });
    expect(await getTransactionTags('X')).toEqual([]);
    await setTransactionTags('X', [...tags.slice(0, 5).map((t) => t.id), tags[0].id]);
    expect(await getTransactionTags('X')).toHaveLength(5);
  });

  test('TG3, BR-91: từ khoá không dấu + nhãn + loại, bỏ khoản xoá mềm', async () => {
    const canTin = await createTag('can-tin');
    await seed('a', 35_000, { note: 'Cơm trưa', tags: [canTin] });
    await seed('b', 20_000, { note: 'Cà phê' });
    await seed('c', 45_000, { note: 'Cơm tối', tags: [canTin], deletedAt: new Date().toISOString() });
    await seed('d', 90_000, { note: 'Cơm trưa thu', type: 'INCOME', tags: [canTin], time: '09:00' });
    const all = [await getTransaction('a'), await getTransaction('b'), await getTransaction('c'),
      await getTransaction('d')];
    const tagsBy = { a: [canTin], c: [canTin], d: [canTin] };
    const result = filterTransactions(all, tagsBy, { keyword: 'com trua', tagIds: [canTin.id], type: 'EXPENSE' });
    expect(result.items.map((t) => t.id)).toEqual(['a']);
    expect(result).toMatchObject({ count: 1, totalExpense: 35_000, totalIncome: 0 });
    expect(filterTransactions(all, tagsBy, { keyword: 'com' }).items.map((t) => t.id)).toEqual(['d', 'a']);
    expect(filterTransactions(all, tagsBy, {}).items.map((t) => t.id)).not.toContain('c');
  });
});

describe('TagPickerSheet (AC1, AC2, biên)', () => {
  beforeEach(async () => {
    await ensureAppMeta('2026-11-01');
    await seed('Sửa', 30_000);
  });

  async function openPicker() {
    await mount('/history');
    await openEdit('Sửa');
    await press('Gắn nhãn');
    expect(dialog()).toBeDefined();
  }

  test('AC1: "#cuoi-tuan  " được tạo thành cuoi-tuan, tự chọn; tạo lại "CUOI-TUAN" báo "Tên này đã có"', async () => {
    await openPicker();
    expect(text('Chưa có nhãn nào. Nhập tên để tạo nhãn đầu tiên, ví dụ #cuoi-tuan, #do-an')).toBeDefined();
    expect(text('Đã chọn 0/5 nhãn')).toBeDefined();
    await typeInto(PICKER_INPUT, '#cuoi-tuan  ');
    await press('+ Tạo nhãn #cuoi-tuan');
    expect((await listTags()).map((t) => t.name)).toEqual(['cuoi-tuan']);
    expect(button('#cuoi-tuan').getAttribute('aria-selected')).toBe('true');
    expect(text('Đã chọn 1/5 nhãn')).toBeDefined();
    expect(input(PICKER_INPUT).value).toBe('');

    await typeInto(PICKER_INPUT, 'CUOI-TUAN');
    await press('+ Tạo nhãn #CUOI-TUAN');
    expect(alert()?.textContent).toBe('Tên này đã có');
    expect(await listTags()).toHaveLength(1);
    expect(text('Đã chọn 1/5 nhãn')).toBeDefined();
    await typeInto(PICKER_INPUT, 'cuoi-tuan-2');
    expect(alert()).toBeUndefined();
  });

  test('AC1 biên: trùng theo dấu ("Đồ Án" rồi "do an"), rỗng không có nút tạo, quá 20 ký tự báo lỗi', async () => {
    await openPicker();
    await typeInto(PICKER_INPUT, 'Đồ Án');
    await press('+ Tạo nhãn #Đồ Án');
    await typeInto(PICKER_INPUT, '#do an');
    await press('+ Tạo nhãn #do an');
    expect(alert()?.textContent).toBe('Tên này đã có');
    expect(await listTags()).toHaveLength(1);

    await typeInto(PICKER_INPUT, '#   ');
    expect(visible('button').some((b) => labelOf(b).startsWith('+ Tạo nhãn'))).toBe(false);
    await typeInto(PICKER_INPUT, 'a'.repeat(21));
    expect(visible('button').some((b) => labelOf(b).startsWith('+ Tạo nhãn'))).toBe(false);
    expect(alert()?.textContent).toBe('Tên nhãn tối đa 20 ký tự');
    expect(await listTags()).toHaveLength(1);
  });

  test('Biên: bấm đúp "Tạo nhãn" cùng tick chỉ tạo một nhãn và không báo trùng', async () => {
    await openPicker();
    await typeInto(PICKER_INPUT, 'cuoi-tuan');
    const write = jest.spyOn(db, 'runAsync');
    await doublePress('+ Tạo nhãn #cuoi-tuan');
    expect(write.mock.calls.filter(([sql]) => /INSERT INTO tags/.test(sql))).toHaveLength(1);
    expect(await listTags()).toHaveLength(1);
    expect(alert()).toBeUndefined();
    expect(text('Đã chọn 1/5 nhãn')).toBeDefined();
  });

  test('AC2: đủ 5 nhãn thì chip còn lại bị khoá và hiện "Tối đa 5 nhãn mỗi khoản"; bỏ một nhãn thì mở lại', async () => {
    for (let i = 1; i <= 6; i += 1) await createTag(`n${i}`);
    await openPicker();
    expect(text('Tối đa 5 nhãn mỗi khoản')).toBeUndefined();
    const names = (await listTags()).map((t) => `#${t.name}`);
    for (const name of names.slice(0, 5)) await press(name);
    expect(text('Đã chọn 5/5 nhãn')).toBeDefined();
    expect(text('Tối đa 5 nhãn mỗi khoản')).toBeDefined();
    await pressDisabled(names[5]);
    expect(text('Đã chọn 5/5 nhãn')).toBeDefined();
    expect(button(names[5]).getAttribute('aria-selected')).toBe('false');
    await press(names[0]);
    expect(text('Tối đa 5 nhãn mỗi khoản')).toBeUndefined();
    await press(names[5]);
    expect(text('Đã chọn 5/5 nhãn')).toBeDefined();
  });

  test('AC2: tạo nhãn khi đã đủ 5 nhãn không vượt quá 5 (nhãn mới được tạo nhưng không tự chọn)', async () => {
    for (let i = 1; i <= 5; i += 1) await createTag(`n${i}`);
    await openPicker();
    for (const tag of await listTags()) await press(`#${tag.name}`);
    await typeInto(PICKER_INPUT, 'thu-sau');
    await press('+ Tạo nhãn #thu-sau');
    expect(text('Đã chọn 5/5 nhãn')).toBeDefined();
    expect(button('#thu-sau').getAttribute('aria-selected')).toBe('false');
    expect(await listTags()).toHaveLength(6);
  });

  test('Biên: lỗi tải nhãn hiện thông báo và "Thử lại" tải lại được', async () => {
    await createTag('a-nhan');
    await mount('/history');
    await openEdit('Sửa');
    jest.spyOn(db, 'getAllAsync').mockRejectedValueOnce(new Error('SQLITE_BUSY'));
    await press('Gắn nhãn');
    expect(text('Không tải được nhãn. Thử lại.')).toBeDefined();
    expect(button('#a-nhan')).toBeUndefined();
    await press('Thử lại');
    expect(text('Không tải được nhãn. Thử lại.')).toBeUndefined();
    expect(button('#a-nhan')).toBeDefined();
  });

  test('Biên: lỗi ghi khi tạo nhãn không sập, báo lỗi và cho tạo lại', async () => {
    await openPicker();
    await typeInto(PICKER_INPUT, 'cuoi-tuan');
    jest.spyOn(db, 'runAsync').mockRejectedValueOnce(new Error('SQLITE_BUSY'));
    await press('+ Tạo nhãn #cuoi-tuan');
    expect(alert()?.textContent).toBe('Chưa tạo được nhãn. Thử lại.');
    expect(await listTags()).toHaveLength(0);
    await press('+ Tạo nhãn #cuoi-tuan');
    expect(await listTags()).toHaveLength(1);
  });

  test('Biên: đóng sheet không áp dụng bản nháp; mở lại lấy đúng nhãn của khoản', async () => {
    await createTag('a-nhan');
    await openPicker();
    await press('#a-nhan');
    expect(text('Đã chọn 1/5 nhãn')).toBeDefined();
    await press('Đóng gắn nhãn');
    await press('Gắn nhãn');
    expect(text('Đã chọn 0/5 nhãn')).toBeDefined();
  });

  test('Tìm kiếm trong sheet không dấu: "do" lọc "Đồ Án"', async () => {
    await createTag('Đồ Án');
    await createTag('xe-bus');
    await openPicker();
    await typeInto(PICKER_INPUT, 'do');
    expect(button('#Đồ Án')).toBeDefined();
    expect(button('#xe-bus')).toBeUndefined();
  });

  test('Vùng bấm ≥ 48px cho nút Gắn nhãn, chip, Tạo nhãn và Xong', async () => {
    await createTag('a-nhan');
    await mount('/history');
    await openEdit('Sửa');
    expect(touchOk(button('Gắn nhãn'))).toBe(true);
    await press('Gắn nhãn');
    expect(touchOk(button('#a-nhan'))).toBe(true);
    expect(touchOk(button('Xong'))).toBe(true);
    await typeInto(PICKER_INPUT, 'moi');
    expect(touchOk(button('+ Tạo nhãn #moi'))).toBe(true);
  });
});

describe('Gắn nhãn khi thêm và sửa khoản', () => {
  beforeEach(async () => {
    await ensureAppMeta('2026-11-01');
  });

  test('Thêm khoản chi kèm 2 nhãn: lưu khoản rồi gắn nhãn; nút đổi thành "Gắn nhãn (2)"', async () => {
    const a = await createTag('can-tin');
    const b = await createTag('ban-be');
    await mount('/');
    await act(async () => router.push('/add'));
    await press('Gắn nhãn', '#can-tin', '#ban-be', 'Xong');
    expect(button('Gắn nhãn (2)')).toBeDefined();
    await press('5', 'Ba số không', 'Lưu khoản chi');
    const rows = await db.getAllAsync('SELECT id, amount FROM transactions');
    expect(rows).toHaveLength(1);
    expect(rows[0].amount).toBe(5000);
    expect((await getTransactionTags(rows[0].id)).map((t) => t.id).sort()).toEqual([a.id, b.id].sort());
  });

  test('Thêm khoản không chạm nhãn: không ghi transaction_tags (US01 giữ nguyên)', async () => {
    await mount('/');
    await act(async () => router.push('/add'));
    await press('5', 'Ba số không', 'Lưu khoản chi');
    expect(await db.getAllAsync('SELECT * FROM transaction_tags')).toEqual([]);
    expect(await db.getAllAsync('SELECT id FROM transactions')).toHaveLength(1);
  });

  test('Lỗi gắn nhãn sau khi lưu là best-effort: khoản vẫn được lưu và màn vẫn đóng', async () => {
    await createTag('can-tin');
    await mount('/');
    await act(async () => router.push('/add'));
    await press('Gắn nhãn', '#can-tin', 'Xong', '5', 'Ba số không');
    const real = db.withTransactionAsync.bind(db);
    jest.spyOn(db, 'withTransactionAsync').mockImplementation(async (fn) => {
      if (/transaction_tags/.test(String(fn))) throw new Error('SQLITE_BUSY');
      return real(fn);
    });
    await press('Lưu khoản chi');
    expect(await db.getAllAsync('SELECT id FROM transactions')).toHaveLength(1);
    expect(router.dismissTo).toHaveBeenCalled();
  });

  test('Sửa chỉ nhãn: "Lưu thay đổi" bật, ghi nhãn mới, không đổi số tiền và updatedAt', async () => {
    const a = await createTag('a-nhan');
    const b = await createTag('b-nhan');
    await seed('Sửa', 30_000, { tags: [a] });
    const before = await getTransaction('Sửa');
    await mount('/history');
    await openEdit('Sửa');
    expect(button('Gắn nhãn (1)')).toBeDefined();
    await pressDisabled('Lưu thay đổi');
    await press('Gắn nhãn (1)', '#b-nhan', 'Xong');
    expect(button('Gắn nhãn (2)')).toBeDefined();
    await press('Lưu thay đổi');
    expect(router.dismissTo).toHaveBeenLastCalledWith({ pathname: '/history', params: { edited: '1' } });
    expect((await getTransactionTags('Sửa')).map((t) => t.id).sort()).toEqual([a.id, b.id].sort());
    expect(await getTransaction('Sửa')).toMatchObject({ amount: 30_000, updatedAt: before.updatedAt });
  });

  test('Sửa nhãn rồi hoàn về như cũ thì không còn "đã sửa"; bỏ hết nhãn vẫn lưu được', async () => {
    const a = await createTag('a-nhan');
    await seed('Sửa', 30_000, { tags: [a] });
    await mount('/history');
    await openEdit('Sửa');
    await press('Gắn nhãn (1)', '#a-nhan', 'Xong');
    expect(button('Gắn nhãn')).toBeDefined();
    expect(button('Lưu thay đổi').disabled).toBe(false);
    await press('Gắn nhãn', '#a-nhan', 'Xong');
    expect(button('Lưu thay đổi').disabled).toBe(true);
    await press('Gắn nhãn (1)', '#a-nhan', 'Xong', 'Lưu thay đổi');
    expect(await getTransactionTags('Sửa')).toEqual([]);
  });

  test('Lỗi đọc nhãn khi mở sửa: khoá nút "Gắn nhãn" để không ghi đè nhãn cũ, vẫn sửa được số tiền', async () => {
    const a = await createTag('a-nhan');
    await seed('Sửa', 30_000, { tags: [a] });
    await mount('/history');
    const real = db.getAllAsync.bind(db);
    jest.spyOn(db, 'getAllAsync').mockImplementation(async (sql, params) => {
      if (/FROM tags t JOIN transaction_tags/.test(sql)) throw new Error('SQLITE_BUSY');
      return real(sql, params);
    });
    await openEdit('Sửa');
    expect(button('Gắn nhãn').disabled).toBe(true);
    await press('Xoá lùi', '1', 'Lưu thay đổi');
    jest.restoreAllMocks();
    expect(await getTransaction('Sửa')).toMatchObject({ amount: 30_001 });
    expect((await getTransactionTags('Sửa')).map((t) => t.id)).toEqual([a.id]);
  });

  test('Lỗi ghi nhãn khi sửa: giữ nguyên màn, báo "Chưa lưu được. Thử lại." và thử lại được', async () => {
    const a = await createTag('a-nhan');
    await seed('Sửa', 30_000);
    await mount('/history');
    await openEdit('Sửa');
    await press('Gắn nhãn', '#a-nhan', 'Xong');
    jest.spyOn(db, 'withTransactionAsync').mockRejectedValueOnce(new Error('SQLITE_BUSY'));
    await press('Lưu thay đổi');
    expect(alert()?.textContent).toBe('Chưa lưu được. Thử lại.');
    expect(router.dismissTo).not.toHaveBeenCalled();
    await press('Lưu thay đổi');
    expect((await getTransactionTags('Sửa')).map((t) => t.id)).toEqual([a.id]);
  });
});

describe('HistoryScreen tìm kiếm và lọc (AC3, AC4)', () => {
  let canTin;
  beforeEach(async () => {
    await ensureAppMeta('2026-11-01');
    canTin = await createTag('can-tin');
    await seed('Cơm trưa', 35_000, { tags: [canTin] });
    await seed('Cà phê', 20_000);
    await seed('Cơm tối đã xoá', 45_000, { tags: [canTin], deletedAt: new Date().toISOString() });
  });

  test('AC3: gõ "com" chỉ hiện Cơm trưa, tóm tắt đúng, ẩn DateNavigator, ẩn khoản xoá mềm (BR-91)', async () => {
    await mount();
    expectDay('Thứ Năm, 19/11');
    expect(rowLabels()).toHaveLength(2);
    await typeInto(SEARCH, 'com');
    expect(rowLabels()).toEqual(['Cơm trưa, 08:00, −35.000đ, nhãn can-tin']);
    expectSummary('1 khoản · Chi −35.000đ · Thu +0đ');
    expect(button(dateButton('Thứ Năm, 19/11'))).toBeUndefined();
    expect(button('Ngày trước')).toBeUndefined();
    expect(button('Xoá bộ lọc')).toBeDefined();
    expect(visible('span').some((s) => s.textContent.includes('19/11 08:00'))).toBe(true);
  });

  test('AC3: "COM", "Cơm" và "#can" cũng khớp (không phân biệt hoa/thường, dấu, dấu # đầu, tên nhãn)', async () => {
    await mount();
    for (const q of ['COM', 'Cơm', 'cơm trưa', '#can', 'can-tin']) {
      await typeInto(SEARCH, q);
      expect(rowLabels()).toEqual(['Cơm trưa, 08:00, −35.000đ, nhãn can-tin']);
    }
    await typeInto(SEARCH, 'ca phe');
    expect(rowLabels()).toEqual(['Cà phê, 08:00, −20.000đ']);
  });

  test('AC3: lọc theo nhãn #can-tin trên bảng lọc, kèm badge số bộ lọc', async () => {
    await mount();
    await openFilter();
    expect(text('Loại')).toBeDefined();
    expect(text('Khoảng ngày')).toBeDefined();
    await press('#can-tin');
    expect(rowLabels()).toEqual(['Cơm trưa, 08:00, −35.000đ, nhãn can-tin']);
    expectSummary('1 khoản · Chi −35.000đ · Thu +0đ');
    expect(button('Lọc').textContent).toContain('1');
    await press('#can-tin');
    expect(button(dateButton('Thứ Năm, 19/11'))).toBeDefined();
  });

  test('AC3: bảng lọc báo "Chưa có nhãn nào" khi chưa tạo nhãn', async () => {
    await db.runAsync('DELETE FROM transaction_tags');
    await db.runAsync('DELETE FROM tags');
    await mount();
    await openFilter();
    expect(text('Chưa có nhãn nào')).toBeDefined();
  });

  test('AC3: nhiều tiêu chí (Loại + Danh mục + Nhãn + Khoảng ngày) và tổng chi/thu của tập kết quả', async () => {
    const xeBus = await createTag('xe-bus');
    await seed('Xe buýt', 7_000, { date: twoDaysAgo, categoryId: 'di_chuyen', tags: [xeBus, canTin] });
    await seed('Lương', 5_000_000, { type: 'INCOME', date: twoDaysAgo, tags: [canTin] });
    await seed('Cơm cũ', 10_000, { date: '2026-11-02', tags: [canTin] });
    await mount();
    await openFilter();
    await press('#can-tin');
    expectSummary('4 khoản · Chi −52.000đ · Thu +5.000.000đ');
    await press('Loại: Chi');
    expectSummary('3 khoản · Chi −52.000đ · Thu +0đ');
    await press('Danh mục: Ăn uống');
    expectSummary('2 khoản · Chi −45.000đ · Thu +0đ');
    await press('Khoảng ngày: 7 ngày');
    expectSummary('1 khoản · Chi −35.000đ · Thu +0đ');
    await press('Danh mục: Tất cả', 'Khoảng ngày: Tất cả', '#xe-bus');
    expect(rowNames()).toEqual(['Xe buýt']);
    expect(button('Lọc').textContent).toContain('3');
  });

  test('AC3: Khoảng ngày — 7 ngày/Tháng này dùng đúng biên theo hôm nay', async () => {
    await seed('Ngày -6', 1_000, { date: '2026-11-14' });
    await seed('Ngày -7', 2_000, { date: '2026-11-13' });
    await seed('Hôm nay', 4_000, { date: today });
    await mount();
    await openFilter();
    await press('Khoảng ngày: 7 ngày');
    expect(rowNames().sort()).toEqual(['Cà phê', 'Cơm trưa', 'Hôm nay', 'Ngày -6']);
    await press('Khoảng ngày: Tháng này');
    expect(rowNames()).toHaveLength(5);
    await press('Khoảng ngày: Tất cả');
    expect(button(dateButton('Thứ Năm, 19/11'))).toBeDefined();
  });

  test('AC3: sắp xếp mới nhất trước (ngày, rồi giờ tạo)', async () => {
    await seed('Sớm', 1_000, { time: '07:00' });
    await seed('Muộn', 1_000, { time: '18:00' });
    await seed('Hôm nay', 1_000, { date: today });
    await mount();
    await typeInto(SEARCH, 'o');
    const names = rowNames();
    expect(names.indexOf('Hôm nay')).toBeLessThan(names.indexOf('Muộn'));
    expect(names.indexOf('Muộn')).toBeLessThan(names.indexOf('Sớm'));
  });

  test('AC4: nhiều bộ lọc không khớp → EmptyState + "Xoá bộ lọc"; bấm quay về chế độ từng ngày', async () => {
    await mount();
    await typeInto(SEARCH, 'khong-co-gi');
    await openFilter();
    await press('Loại: Chi', 'Danh mục: Ăn uống');
    expect(text(noResult)).toBeDefined();
    expect(rowLabels()).toEqual([]);
    expect(clearButtons().length).toBeGreaterThanOrEqual(1);
    await act(async () => clearButtons().at(-1).click());
    expect(text(noResult)).toBeUndefined();
    expectDay('Thứ Năm, 19/11');
    expect(input(SEARCH).value).toBe('');
    expect(button('Lọc').textContent).toBe('Lọc');
    expect(rowLabels()).toHaveLength(2);
  });

  test('Review Focus #3: "Xoá bộ lọc" quay lại đúng ngày đang xem (không phải hôm qua)', async () => {
    await seed('Ngày 18', 9_000, { date: twoDaysAgo });
    await mount();
    await press('Ngày trước');
    expectDay('Thứ Tư, 18/11');
    await typeInto(SEARCH, 'zzz');
    expect(text(noResult)).toBeDefined();
    await press('Xoá bộ lọc');
    expectDay('Thứ Tư, 18/11');
    expect(row('Ngày 18')).toBeDefined();
    await press('Ngày sau', 'Ngày sau');
    expectDay('Hôm nay');
    await typeInto(SEARCH, 'cơm');
    await press('Xoá tìm kiếm');
    expectDay('Hôm nay');
    expect(input(SEARCH).value).toBe('');
  });

  test('Chế độ từng ngày giữ nguyên: hiển thị nhãn dưới khoản, không có DD/MM, tổng ngày đúng', async () => {
    await mount();
    expect(row('Cơm trưa').getAttribute('aria-label')).toBe('Cơm trưa, 08:00, −35.000đ, nhãn can-tin');
    expect(row('Cà phê').getAttribute('aria-label')).toBe('Cà phê, 08:00, −20.000đ');
    expect(visible('span').some((s) => s.textContent.includes('19/11 08:00'))).toBe(false);
    expectSummary('Chi −55.000đ · Thu +0đ');
  });

  test('Chỉ khoảng trắng không tính là bộ lọc (vẫn ở chế độ từng ngày)', async () => {
    await mount();
    await typeInto(SEARCH, '   ');
    expectDay('Thứ Năm, 19/11');
    expect(button('Lọc').textContent).toBe('Lọc');
  });

  test('Lỗi tải dữ liệu tìm kiếm có "Thử lại" và hồi phục', async () => {
    await mount();
    const real = db.getAllAsync.bind(db);
    let fail = true;
    jest.spyOn(db, 'getAllAsync').mockImplementation(async (sql, params) => {
      if (fail && /FROM transactions/.test(sql) && params?.[0] === '0000-01-01') throw new Error('SQLITE_BUSY');
      return real(sql, params);
    });
    await typeInto(SEARCH, 'com');
    expect(text(loadError)).toBeDefined();
    fail = false;
    await press('Thử lại');
    expect(text(loadError)).toBeUndefined();
    expect(rowLabels()).toHaveLength(1);
  });

  test('Lỗi đọc nhãn của chế độ ngày chỉ làm mất nhãn, không phá danh sách', async () => {
    const real = db.getAllAsync.bind(db);
    jest.spyOn(db, 'getAllAsync').mockImplementation(async (sql, params) => {
      if (/FROM transaction_tags tt JOIN tags/.test(sql)) throw new Error('SQLITE_BUSY');
      return real(sql, params);
    });
    await mount();
    expect(rowLabels().sort()).toEqual(['Cà phê, 08:00, −20.000đ', 'Cơm trưa, 08:00, −35.000đ']);
  });

  test('Giao diện: vùng bấm ≥ 48px cho Lọc, Xoá tìm kiếm, Xoá bộ lọc và các chip tuỳ chọn', async () => {
    await mount();
    await typeInto(SEARCH, 'com');
    await openFilter();
    for (const label of ['Lọc', 'Xoá tìm kiếm', 'Xoá bộ lọc', 'Loại: Chi', 'Danh mục: Ăn uống', '#can-tin',
      'Khoảng ngày: 7 ngày']) {
      expect(touchOk(button(label))).toBe(true);
    }
  });
});

describe('AC5: sửa và xoá ngay trong kết quả tìm/lọc', () => {
  let canTin;
  beforeEach(async () => {
    await ensureAppMeta('2026-11-01');
    canTin = await createTag('can-tin');
    await seed('Cơm trưa', 35_000, { tags: [canTin] });
    await seed('Cơm tối', 45_000, { tags: [canTin], date: twoDaysAgo });
    await seed('Cà phê', 20_000);
    await mount();
    await typeInto(SEARCH, 'com');
    expectSummary('2 khoản · Chi −80.000đ · Thu +0đ');
  });

  test('Sửa số tiền: về lại Lịch sử vẫn đang lọc, danh sách và tổng tự làm mới', async () => {
    await press('Cơm trưa, 08:00, −35.000đ, nhãn can-tin');
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/edit/[id]', params: { id: 'Cơm trưa', from: 'history' },
    });
    await press('Xoá lùi', '1', 'Lưu thay đổi');
    expect(router.dismissTo).toHaveBeenLastCalledWith({ pathname: '/history', params: { edited: '1' } });
    expect(input(SEARCH).value).toBe('com');
    expectSummary('2 khoản · Chi −80.001đ · Thu +0đ');
  });

  test('Chỉ đổi nhãn trên EditTransactionSheet: gỡ nhãn đang lọc → khoản rời kết quả, tổng cập nhật', async () => {
    await press('Xoá tìm kiếm', 'Lọc', '#can-tin');
    expectSummary('2 khoản · Chi −80.000đ · Thu +0đ');
    await press('Cơm trưa, 08:00, −35.000đ, nhãn can-tin');
    await press('Gắn nhãn (1)', '#can-tin', 'Xong', 'Lưu thay đổi');
    expect(rowNames()).toEqual(['Cơm tối']);
    expectSummary('1 khoản · Chi −45.000đ · Thu +0đ');
  });

  test('Thêm nhãn cho khoản trong kết quả: nhãn hiện ngay trên dòng sau khi lưu', async () => {
    await createTag('ban-be');
    await press('Cơm trưa, 08:00, −35.000đ, nhãn can-tin');
    await press('Gắn nhãn (1)', '#ban-be', 'Xong', 'Lưu thay đổi');
    expect(row('Cơm trưa').getAttribute('aria-label')).toMatch(/^Cơm trưa, 08:00, −35\.000đ, nhãn (can-tin, ban-be|ban-be, can-tin)$/);
  });

  test('Xoá khoản trong kết quả: biến mất khỏi danh sách và tổng; Hoàn tác trả lại khi vẫn đang lọc', async () => {
    await press('Cơm trưa, 08:00, −35.000đ, nhãn can-tin', 'Xoá khoản này');
    expect(router.dismissTo).toHaveBeenLastCalledWith({
      pathname: '/history', params: { deletedId: 'Cơm trưa', deletedAmount: '35000' },
    });
    expect(alert()?.firstElementChild?.textContent).toBe('Đã xoá khoản 35.000đ');
    expect(input(SEARCH).value).toBe('com');
    expect(rowNames()).toEqual(['Cơm tối']);
    expectSummary('1 khoản · Chi −45.000đ · Thu +0đ');

    await press('Hoàn tác');
    expect((await getTransaction('Cơm trưa')).deletedAt).toBeNull();
    expect(rowNames()).toEqual(['Cơm trưa', 'Cơm tối']);
    expectSummary('2 khoản · Chi −80.000đ · Thu +0đ');
    expect((await getTransactionTags('Cơm trưa')).map((t) => t.id)).toEqual([canTin.id]);
  });

  test('Xoá hết kết quả → EmptyState; "Xoá bộ lọc" về đúng ngày đang xem', async () => {
    await press('Cơm trưa, 08:00, −35.000đ, nhãn can-tin', 'Xoá khoản này');
    await press('Cơm tối, 08:00, −45.000đ, nhãn can-tin', 'Xoá khoản này');
    expect(text(noResult)).toBeDefined();
    await press('Xoá bộ lọc');
    expectDay('Thứ Năm, 19/11');
    expect(rowLabels()).toEqual(['Cà phê, 08:00, −20.000đ']);
  });

  test('Xoá một khoản ở chế độ lọc rồi xoá bộ lọc: chế độ ngày không còn khoản đã xoá', async () => {
    await press('Cơm trưa, 08:00, −35.000đ, nhãn can-tin', 'Xoá khoản này', 'Xoá bộ lọc');
    expectDay('Thứ Năm, 19/11');
    expect(row('Cơm trưa')).toBeUndefined();
    expectSummary('Chi −20.000đ · Thu +0đ');
  });
});

describe('Kiểm tra tĩnh (design-system)', () => {
  const walk = (dir) => readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
  const sources = ['src/screens', 'src/components'].flatMap((dir) => walk(join(process.cwd(), dir)))
    .filter((file) => /\.tsx?$/.test(file));

  test('0 mã hex cứng trong src/screens và src/components', () => {
    expect(sources.filter((file) => /#[0-9A-Fa-f]{6}\b/.test(readFileSync(file, 'utf8')))).toEqual([]);
  });

  test('0 emoji trong src/screens và src/components', () => {
    expect(sources.filter((file) => /\p{Extended_Pictographic}/u.test(readFileSync(file, 'utf8')))).toEqual([]);
  });

  test('TagChip/TagPickerSheet chỉ dùng token màu (không chuỗi màu cứng)', () => {
    for (const name of ['TagChip', 'TagPickerSheet']) {
      const code = readFileSync(join(process.cwd(), `src/components/${name}.tsx`), 'utf8');
      expect(code).not.toMatch(/['"]#[0-9a-fA-F]{3,8}['"]/);
      expect(code).not.toMatch(/rgba?\(/);
    }
  });
});
