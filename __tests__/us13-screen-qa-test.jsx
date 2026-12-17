import { JSDOM } from 'jsdom';
import { act } from 'react';
import { TestRouter, getTestRouter } from 'expo-router';
import HomeRoute from '@/app/(tabs)/index';
import BudgetRoute from '@/app/(tabs)/budget';
import ReportRoute from '@/app/(tabs)/report';
import AddRoute from '@/app/add';
import EditRoute from '@/app/edit/[id]';
import HistoryRoute from '@/app/history';
import SettingsRoute from '@/app/settings';
import WalletListRoute from '@/app/wallets/index';
import WalletFormRoute from '@/app/wallets/form';
import WalletDetailRoute from '@/app/wallets/[id]';
import { computeDailyAllowance } from '@/logic/dailyAllowance';
import { ensureAppMeta } from '@/storage/appMeta';
import { setBudget } from '@/storage/budgets';
import { initStorage } from '@/storage/db';
import { CURRENT_SCHEMA_VERSION } from '@/storage/migrations';
import { getSettings, updateSettings } from '@/storage/settings';
import { saveTransaction } from '@/storage/transactions';
import { createWallet, deleteWallet } from '@/storage/wallets';
import { darkColors, lightColors } from '@/theme/colors';
import { ThemeProvider } from '@/theme/ThemeContext';
import { makeTestDb } from './helpers/sqljsDb';

// Giữ nguyên màn hình, hook và SQLite. Chỉ thay host native, điều hướng và nhắc nhở hệ thống.
jest.mock('react-native', () => {
  function css(styles) {
    const { backgroundColor, color, borderColor, minHeight, minWidth, height, width } =
      Object.assign({}, ...[styles].flat(Infinity).filter(Boolean));
    return { backgroundColor, color, borderColor, minHeight, minWidth, height, width };
  }

  return {
    AppState: { addEventListener: () => ({ remove() {} }) },
    PanResponder: { create: () => ({ panHandlers: {} }) },
    Platform: { OS: 'android' },
    StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
    useColorScheme: () => 'light',
    useWindowDimensions: () => ({ width: 360 }),
    View: ({ children, style, ref, accessibilityRole, accessibilityLabel, accessibilityViewIsModal }) => (
      <div ref={ref} role={accessibilityRole} aria-label={accessibilityLabel}
        data-modal-surface={accessibilityViewIsModal || undefined} style={css(style)}>{children}</div>
    ),
    Text: ({ children, style, accessibilityRole }) => (
      <span role={accessibilityRole === 'header' ? 'heading' : accessibilityRole} style={css(style)}>{children}</span>
    ),
    TextInput: ({ accessibilityLabel, value, onChangeText, onFocus, onBlur, editable }) => (
      <input aria-label={accessibilityLabel} value={value} readOnly={editable === false}
        onChange={() => {}} onInput={(event) => onChangeText(event.currentTarget.value)}
        onFocus={onFocus} onBlur={onBlur} />
    ),
    Pressable: ({
      children, style, onPress, onLongPress, accessibilityLabel, accessibilityHint,
      accessibilityRole, accessibilityState, disabled,
    }) => (
      <button aria-label={accessibilityLabel} data-hint={accessibilityHint} role={accessibilityRole}
        aria-checked={accessibilityState?.checked} aria-pressed={accessibilityState?.selected}
        aria-expanded={accessibilityState?.expanded} disabled={disabled ?? accessibilityState?.disabled}
        onClick={onPress} onContextMenu={onLongPress}
        style={css(typeof style === 'function' ? style({ pressed: false }) : style)}>{children}</button>
    ),
    Modal: ({ visible, children }) => visible ? <div role="dialog">{children}</div> : null,
    ScrollView: ({ children, style }) => <div style={css(style)}>{children}</div>,
    FlatList: ({ data, renderItem, keyExtractor, ListHeaderComponent, ListFooterComponent, ListEmptyComponent }) => (
      <div>
        {ListHeaderComponent}
        {data.map((item, index) => <div key={keyExtractor(item, index)}>{renderItem({ item, index })}</div>)}
        {data.length === 0 ? ListEmptyComponent : null}
        {ListFooterComponent}
      </div>
    ),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children, style }) => <div style={{ backgroundColor: style?.backgroundColor }}>{children}</div>,
}));
jest.mock('react-native-svg', () => {
  const Svg = ({ children }) => <svg>{children}</svg>;
  return { __esModule: true, default: Svg, Svg, Path: () => null, Circle: () => null, G: ({ children }) => children };
});
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.0.0' } } }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('@/reminder/scheduler', () => ({
  syncReminders: jest.fn(async () => {}),
  getReminderPermissionStatus: jest.fn(async () => 'denied'),
}));

jest.mock('expo-router', () => {
  const { createContext, useContext, useEffect, useMemo, useState } = jest.requireActual('react');
  const Route = createContext(null);
  const asRoute = (target) => typeof target === 'string' ? { pathname: target, params: {} } : target;
  let activeRouter;
  function TestRouter({ screens, initialPath }) {
    const [stack, setStack] = useState([asRoute(initialPath)]);
    const router = useMemo(() => ({
      push: (target) => setStack((current) => [...current, asRoute(target)]),
      back: () => setStack((current) => current.length > 1 ? current.slice(0, -1) : current),
      dismissTo(target) {
        const next = asRoute(target);
        setStack((current) => {
          const index = current.findLastIndex((route) => route.pathname === next.pathname);
          return index < 0 ? [...current.slice(0, -1), next] : [...current.slice(0, index), next];
        });
      },
      setParams: (params) => setStack((current) => [
        ...current.slice(0, -1), { ...current.at(-1), params: { ...current.at(-1).params, ...params } },
      ]),
    }), []);
    activeRouter = router;
    return stack.map(({ pathname, params }, index) => {
      const Screen = screens[pathname];
      const focused = index === stack.length - 1;
      return (
        <Route.Provider key={`${index}-${pathname}`} value={{ focused, params, router }}>
          <section data-path={pathname} hidden={!focused}><Screen /></section>
        </Route.Provider>
      );
    });
  }
  return {
    TestRouter,
    getTestRouter: () => activeRouter,
    useRouter: () => useContext(Route).router,
    useLocalSearchParams: () => useContext(Route).params,
    usePreventRemove: () => () => {},
    useFocusEffect(callback) {
      const { focused } = useContext(Route);
      useEffect(() => focused ? callback() : undefined, [callback, focused]);
    },
  };
});

const screens = {
  '/': HomeRoute, '/budget': BudgetRoute, '/report': ReportRoute, '/add': AddRoute,
  '/edit/[id]': EditRoute, '/history': HistoryRoute, '/settings': SettingsRoute,
  '/wallets': WalletListRoute, '/wallets/form': WalletFormRoute, '/wallets/[id]': WalletDetailRoute,
};
const month = '2026-12';
const today = '2026-12-05';
const yesterday = '2026-12-04';
const now = new Date(2026, 11, 5, 12);
const timestamp = now.toISOString();
const mainId = 'wallet_default';
const dayLabel = 'Hôm nay còn được tiêu';
const monthLabel = 'Ngân sách tháng còn lại';
const bankName = 'Ngân hàng';
const savingsName = 'Tiết kiệm';
const searchLabel = 'Tìm theo ghi chú, nhãn...';
const defaultBudget = { month, amount: 27_000_000, source: 'MANUAL', createdAt: timestamp, updatedAt: timestamp };

let dom;
let createRoot;
let container;
let root;
let db;
let mountCount;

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
  jest.setSystemTime(now);
  db = await makeTestDb();
  await initStorage(db);
  await updateSettings({ onboardingDoneAt: timestamp, reminderInviteShownAt: timestamp });
  await ensureAppMeta(yesterday);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  mountCount = 0;
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  jest.restoreAllMocks();
  jest.useRealTimers();
  db.close();
});

function mount(initialPath = '/') {
  mountCount += 1;
  return act(async () => root.render(
    <ThemeProvider key={mountCount}><TestRouter initialPath={initialPath} screens={screens} /></ThemeProvider>,
  ));
}

const screen = () => container.querySelector('section:not([hidden])');
const dialog = () => screen().querySelector('[role="dialog"]');
const nodes = (selector, scope = screen()) => [...scope.querySelectorAll(selector)];
const texts = (value, scope = screen()) => nodes('span', scope).filter((node) => node.textContent === value);
const text = (value, scope) => texts(value, scope)[0];
const label = (node) => node.getAttribute('aria-label') ?? node.textContent;

function button(name, scope = screen()) {
  return nodes('button', scope).find((node) => name instanceof RegExp ? name.test(label(node)) : label(node) === name);
}

async function click(control) {
  expect(control).toBeDefined();
  expect(control.disabled).toBe(false);
  await act(async () => control.click());
}

const press = (name, scope) => click(button(name, scope));
const push = (target) => act(async () => getTestRouter().push(target));
const openWallet = (id) => push({ pathname: '/wallets/[id]', params: { id } });
const keyIn = async (keys, scope) => {
  for (const key of keys) await press(key === '000' ? 'Ba số không' : key, scope);
};

async function enter(labelText, value) {
  const input = nodes('input').find((node) => label(node) === labelText);
  expect(input).toBeDefined();
  await act(async () => {
    input.value = value;
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
}

function cssColor(value) {
  const swatch = document.createElement('div');
  swatch.style.color = value;
  return swatch.style.color;
}

const rows = () => db.getAllAsync('SELECT * FROM transactions ORDER BY id');
const walletRows = (id) => db.getAllAsync('SELECT * FROM transactions WHERE wallet_id = ? ORDER BY id', [id]);
const transfers = () => db.getAllAsync("SELECT * FROM transactions WHERE type LIKE 'TRANSFER_%' ORDER BY type DESC");

async function addTx(id, type, amount, walletId = mainId, extra = {}) {
  await saveTransaction({
    id, type, amount, walletId, date: today, note: id,
    categoryId: type === 'EXPENSE' ? 'an_uong' : null,
    createdAt: timestamp, updatedAt: timestamp, deletedAt: null, ...extra,
  });
}

async function budgetFixture() {
  await setBudget(defaultBudget);
  await addTx('Khoản thường: thu', 'INCOME', 270_000);
  await addTx('Khoản thường: chi', 'EXPENSE', 100_000);
}

async function checkHome(daily, monthly) {
  await mount();
  expect(text(daily, text(dayLabel).parentElement)).toBeDefined();
  await press('Cài đặt');
  await press('Chỉ xem ngân sách tháng');
  await press('Quay lại');
  expect(text(monthly, text(monthLabel).parentElement)).toBeDefined();
  await press('Cài đặt');
  await press('Hạn mức ngày');
  await press('Quay lại');
  expect(text(daily, text(dayLabel).parentElement)).toBeDefined();
}

async function checkPreview(dayLimit, spent) {
  await push('/budget');
  expect(text(`Từ hôm nay đến hết tháng, mỗi ngày bạn được tiêu khoảng ${dayLimit}.`)).toBeDefined();
  expect(text(`Đã chi tháng này: ${spent} · Còn 27 ngày`)).toBeDefined();
  await press('Ví của tôi');
  expect(screen().dataset.path).toBe('/wallets');
}

async function checkReport() {
  await push('/report');
  expect(screen().querySelector('[aria-label="Tổng chi 100.000đ"]')).not.toBeNull();
  expect(text('Ăn uống')).toBeDefined();
  const cashflow = text('Thu – Chi kỳ này').parentElement;
  expect(text('+270.000đ', cashflow)).toBeDefined();
  expect(text('−100.000đ', cashflow)).toBeDefined();
}

function checkTransferRow(title, amount) {
  const matching = nodes('button').filter((node) => label(node).startsWith(`${title}, `));
  expect(matching).toHaveLength(1);
  expect(text(title, matching[0])).toBeDefined();
  expect(text(amount, matching[0])).toBeDefined();
  expect(label(matching[0])).toMatch(new RegExp(`, ${amount}$`));
  return matching[0];
}

function checkBalance(typeLabel, amount) {
  expect(text(amount, text(`Số dư hiện tại · ${typeLabel}`).parentElement)).toBeDefined();
}

function transferChoice(side, name) {
  const option = nodes('button', dialog()).find((node) => node.dataset.hint === side && label(node) === name);
  return click(option);
}

async function openTransfer(from, to, keys, note) {
  await press('Chuyển tiền');
  await transferChoice('Từ ví', from);
  await transferChoice('Đến ví', to);
  await keyIn(keys, dialog());
  if (note) await enter('Ghi chú', note);
}

async function expectPair(from, to, amount, note) {
  const pair = await transfers();
  expect(pair).toHaveLength(2);
  const [out, incoming] = pair;
  expect(out).toMatchObject({
    type: 'TRANSFER_OUT', wallet_id: from, transfer_peer_id: incoming.id, amount, date: today, note,
  });
  expect(incoming).toMatchObject({
    type: 'TRANSFER_IN', wallet_id: to, transfer_peer_id: out.id, amount, date: today, note,
  });
  return pair;
}

test('US13a AC1 · nâng v11 lên v12: mọi khoản cũ giữ nguyên và giao diện dùng Ví chính', async () => {
  await setBudget(defaultBudget);
  await db.execAsync(`
    DROP TABLE transactions;
    DROP TABLE wallets;
    ALTER TABLE settings DROP COLUMN default_wallet_id;
    CREATE TABLE transactions (
      id TEXT PRIMARY KEY, type TEXT NOT NULL CHECK (type IN ('EXPENSE', 'INCOME')),
      amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999), category_id TEXT,
      note TEXT CHECK (note IS NULL OR length(note) <= 100), date TEXT NOT NULL,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, source TEXT NOT NULL DEFAULT 'MANUAL',
      recurring_occurrence_id TEXT, exclude_from_report INTEGER NOT NULL DEFAULT 0,
      budget_month TEXT, has_splits INTEGER NOT NULL DEFAULT 0
    );
    PRAGMA user_version = 11;
  `);

  const legacy = [
    { id: 'chi', type: 'EXPENSE', amount: 100_000, categoryId: 'an_uong', note: 'Ăn sáng', date: today, deletedAt: null },
    { id: 'thu', type: 'INCOME', amount: 270_000, categoryId: null, note: 'Tiền thu', date: yesterday, deletedAt: null },
    { id: 'xoa', type: 'EXPENSE', amount: 700_000, categoryId: 'khac', note: 'Đã xoá', date: today, deletedAt: timestamp },
  ].map((tx) => ({ ...tx, createdAt: timestamp, updatedAt: timestamp }));
  for (const tx of legacy) {
    await db.runAsync(
      `INSERT INTO transactions (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [tx.id, tx.type, tx.amount, tx.categoryId, tx.note, tx.date, tx.createdAt, tx.updatedAt, tx.deletedAt],
    );
  }
  const before = await rows();
  const oldAllowance = computeDailyAllowance({ budget: defaultBudget, transactions: legacy, today });
  expect(oldAllowance.remainingToday).toBe(910_000);

  await initStorage(db);

  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: CURRENT_SCHEMA_VERSION });
  expect(await rows()).toEqual(before.map((tx) => ({
    ...tx, wallet_id: mainId, transfer_peer_id: null, signed_delta: null,
  })));
  expect(await db.getAllAsync('SELECT id, name, type, include_in_budget FROM wallets')).toEqual([
    { id: mainId, name: 'Ví chính', type: 'CASH', include_in_budget: 1 },
  ]);
  expect(await db.getFirstAsync('SELECT default_wallet_id FROM settings')).toEqual({ default_wallet_id: mainId });
  await checkHome('910.000đ', '27.170.000đ');
  await press('Cài đặt');
  await press('Ví của tôi');
  expect(button('Ví chính, Tiền mặt, Mặc định, 170.000đ')).toBeDefined();
  expect(button('Thêm ví')).toBeDefined();
});

test('US13a AC2 · ví Tiết kiệm loại khỏi ngân sách, số dư đầu kỳ tính một lần và tên không phân biệt hoa thường', async () => {
  await mount('/wallets');
  const add = button('+ Thêm ví');
  expect([add.style.minWidth, add.style.minHeight]).toEqual(['48px', '48px']);
  await click(add);
  await enter('Tên ví', savingsName);
  await press('Tiết kiệm');
  expect(button('Tính vào ngân sách & hạn mức ngày').getAttribute('aria-checked')).toBe('false');
  await keyIn(['1', '000', '000']);
  await press('Lưu ví');

  const wallet = await db.getFirstAsync('SELECT * FROM wallets WHERE name = ?', [savingsName]);
  expect(wallet).toMatchObject({ type: 'SAVINGS', opening_balance: 1_000_000, include_in_budget: 0 });
  expect(await walletRows(wallet.id)).toEqual([expect.objectContaining({
    type: 'ADJUSTMENT', amount: 1_000_000, signed_delta: 1_000_000, note: 'Số dư ban đầu',
  })]);
  expect(text('1.000.000đ', button('Tiết kiệm, Tiết kiệm, Ngoài ngân sách, 1.000.000đ'))).toBeDefined();
  expect(text('0đ', text('Tổng tài sản tính ngân sách').parentElement)).toBeDefined();

  await press('+ Thêm ví');
  await enter('Tên ví', '  TIẾT KIỆM  ');
  await press('Lưu ví');
  expect(text('Tên này đã có')).toBeDefined();
  expect(await db.getFirstAsync('SELECT COUNT(*) AS count FROM wallets')).toEqual({ count: 2 });
  expect(await rows()).toHaveLength(1);
});

test('US13a AC3 · số dư âm hiển thị màu dangerText trên danh sách và chi tiết', async () => {
  const bank = await createWallet({ name: bankName, type: 'BANK', openingBalance: 500_000 });
  await addTx('thu', 'INCOME', 200_000, bank.id);
  await addTx('chi', 'EXPENSE', 800_000, bank.id);
  await mount('/wallets');

  const card = button('Ngân hàng, Ngân hàng, −100.000đ, Số dư đang âm');
  expect(text('−100.000đ', card).style.color).toBe(cssColor(lightColors.dangerText));
  expect(text('Số dư đang âm', card)).toBeDefined();
  await click(card);
  checkBalance(bankName, '−100.000đ');
  expect(text('−100.000đ').style.color).toBe(cssColor(lightColors.dangerText));
  expect(text('Số dư đang âm')).toBeDefined();
});

test('US13a AC4 · BR-24: ghi chi 200.000đ từ ví ngoài ngân sách, cả hai chế độ Home và preview giữ nguyên', async () => {
  const savings = await createWallet({ name: savingsName, type: 'SAVINGS' });
  await budgetFixture();
  await checkHome('910.000đ', '27.170.000đ');
  await checkPreview('1.010.000đ', '100.000đ');
  await mount();

  await press('+ Ghi khoản chi');
  await press('Ví: Ví chính');
  await press(savingsName);
  await keyIn(['2', '0', '0', '000']);
  await press('Lưu khoản chi');
  expect(await walletRows(savings.id)).toEqual([expect.objectContaining({ type: 'EXPENSE', amount: 200_000 })]);
  expect(text('910.000đ', text(dayLabel).parentElement)).toBeDefined();
  await checkHome('910.000đ', '27.170.000đ');
  await checkPreview('1.010.000đ', '100.000đ');
});

test('US13a AC5 · BR-35 / EC-18: ví 300.000đ chỉ được lưu trữ sau khi chuyển sang ví đã chọn', async () => {
  const bank = await createWallet({ name: bankName, type: 'BANK', openingBalance: 300_000, setAsDefault: true });
  const savings = await createWallet({ name: savingsName, type: 'SAVINGS' });
  await expect(deleteWallet(bank.id)).rejects.toMatchObject({ code: 'ERR_WALLET_HAS_TRANSACTIONS' });
  await mount('/wallets');
  await press('Ngân hàng, Ngân hàng, Mặc định, 300.000đ');
  await press('Sửa ví');
  expect(button('Xoá ví')).toBeUndefined();
  await press('Lưu trữ ví');
  expect(text('Ví còn số dư 300.000đ. Chuyển số dư sang ví khác trước khi lưu trữ?', dialog())).toBeDefined();
  expect(button('Ví chính', dialog()).getAttribute('aria-pressed')).toBe('true');
  await press(savingsName, dialog());
  expect(button(savingsName, dialog()).getAttribute('aria-pressed')).toBe('true');
  await press('Chuyển số dư và lưu trữ', dialog());

  expect(screen().dataset.path).toBe('/wallets');
  await expectPair(bank.id, savings.id, 300_000, null);
  expect(await db.getFirstAsync('SELECT status FROM wallets WHERE id = ?', [bank.id])).toEqual({ status: 'ARCHIVED' });
  expect((await getSettings()).defaultWalletId).toBe(savings.id);
  expect(button(/^Ngân hàng,/)).toBeUndefined();
  expect(button('Ví đã lưu trữ').getAttribute('aria-expanded')).toBe('false');
  await press('Ví đã lưu trữ');
  expect(button('Ngân hàng, Ngân hàng, 0đ')).toBeDefined();
  expect(button('Tiết kiệm, Tiết kiệm, Mặc định, Ngoài ngân sách, 300.000đ')).toBeDefined();

  await mount();
  await press('+ Ghi khoản chi');
  await press('Ví: Tiết kiệm');
  expect(button('Ví chính')).toBeDefined();
  expect(button(savingsName)).toBeDefined();
  expect(button(bankName)).toBeUndefined();
});

test('US13a AC6 · Home ghi nhanh trong ba thao tác vào ví mặc định đã đổi', async () => {
  const bank = await createWallet({ name: bankName, type: 'BANK', setAsDefault: true });
  await budgetFixture();
  await mount();

  await press('+ Ghi khoản chi');
  expect(button('Ví: Ngân hàng')).toBeDefined();
  await press('5');
  await press('Lưu khoản chi');

  expect(screen().dataset.path).toBe('/');
  expect(await walletRows(bank.id)).toEqual([expect.objectContaining({ type: 'EXPENSE', amount: 5 })]);
});

test('US13b AC1 · BR-31: hai ví trùng nhau hiện lỗi chính xác và không lưu được', async () => {
  await createWallet({ name: bankName, type: 'BANK' });
  await mount('/wallets');
  await openTransfer(bankName, bankName, ['5', '0', '0', '000']);

  const sheet = dialog();
  expect(sheet.querySelector('[role="alert"]').textContent).toBe('Chọn hai ví khác nhau');
  expect(button('Lưu', sheet).disabled).toBe(true);
  await act(async () => button('Lưu', sheet).click());
  expect(await rows()).toEqual([]);

  await transferChoice('Đến ví', 'Ví chính');
  expect(button('Lưu', sheet).disabled).toBe(false);
  expect(text('Chọn hai ví khác nhau', sheet)).toBeUndefined();
});

test('US13b AC2 · BR-30/32: chuyển nội bộ 500.000đ thành cặp đối ứng, mỗi màn hiện một dòng và giữ tổng', async () => {
  const bank = await createWallet({ name: bankName, type: 'BANK', openingBalance: 1_000_000 });
  const cash = await createWallet({ name: 'Tiền mặt', type: 'CASH' });
  // Cùng từ khoá để tổng kết quả tìm kiếm phải tính cả chi, thu và bỏ hai dòng chuyển cùng điều chỉnh.
  await budgetFixture();
  await addTx('Khoản thường: điều chỉnh', 'ADJUSTMENT', 30_000, mainId, { signedDelta: 30_000 });
  await mount('/wallets');
  await openTransfer(bankName, cash.name, ['5', '0', '0', '000'], 'Khoản thường: chuyển nội bộ');
  await press('Lưu', dialog());

  await expectPair(bank.id, cash.id, 500_000, 'Khoản thường: chuyển nội bộ');
  const title = 'Ngân hàng → Tiền mặt';
  for (const wallet of [bank, cash]) {
    await press(`${wallet.name}, ${wallet.name}, 500.000đ`);
    checkBalance(wallet.name, '500.000đ');
    checkTransferRow(title, '500.000đ');
    await press('Quay lại');
  }

  await checkHome('910.000đ', '27.170.000đ');
  checkTransferRow(title, '500.000đ');
  await press('Xem các ngày trước');
  await press('Ngày sau');
  checkTransferRow(title, '500.000đ');
  expect(text('Chi −100.000đ · Thu +270.000đ')).toBeDefined();

  await enter(searchLabel, 'khoan thuong');
  checkTransferRow(title, '500.000đ');
  expect(text('4 khoản · Chi −100.000đ · Thu +270.000đ')).toBeDefined();
  await checkReport();
  await checkPreview('1.010.000đ', '100.000đ');
});

test.each([
  {
    from: bankName, to: savingsName,
    note: 'Chuyển sang ví ngoài ngân sách sẽ trừ khỏi quỹ tháng này',
    bankBalance: '500.000đ', savingsBalance: '1.500.000đ', assets: '670.000đ',
    daily: '410.000đ', monthly: '26.670.000đ', dayLimit: '1.010.000đ', spent: '600.000đ',
  },
  {
    from: savingsName, to: bankName,
    note: 'Chuyển từ ví ngoài ngân sách sẽ cộng vào quỹ tháng này',
    bankBalance: '1.500.000đ', savingsBalance: '500.000đ', assets: '1.670.000đ',
    daily: '928.000đ', monthly: '27.670.000đ', dayLimit: '1.028.000đ', spent: '100.000đ',
  },
])('US13b AC3 · BR-33: $from → $to cập nhật quỹ và hạn mức, báo cáo giữ nguyên', async ({
  from, to, note, bankBalance, savingsBalance, assets, daily, monthly, dayLimit, spent,
}) => {
  const bank = await createWallet({ name: bankName, type: 'BANK', openingBalance: 1_000_000 });
  const savings = await createWallet({ name: savingsName, type: 'SAVINGS', openingBalance: 1_000_000 });
  const ids = { [bankName]: bank.id, [savingsName]: savings.id };
  await budgetFixture();
  await checkHome('910.000đ', '27.170.000đ');
  await checkPreview('1.010.000đ', '100.000đ');

  await openTransfer(from, to, ['5', '0', '0', '000'], 'Chuyển qua biên ngân sách');
  expect(text(note, dialog())).toBeDefined();
  await press('Lưu', dialog());
  await expectPair(ids[from], ids[to], 500_000, 'Chuyển qua biên ngân sách');
  expect(button(`Ngân hàng, Ngân hàng, ${bankBalance}`)).toBeDefined();
  expect(button(`Tiết kiệm, Tiết kiệm, Ngoài ngân sách, ${savingsBalance}`)).toBeDefined();
  expect(text(assets, text('Tổng tài sản tính ngân sách').parentElement)).toBeDefined();

  await checkHome(daily, monthly);
  checkTransferRow(`${from} → ${to}`, '500.000đ');
  await checkReport();
  await checkPreview(dayLimit, spent);
});

test('US13b AC4 · EC-17: sửa 500.000đ thành 600.000đ, xoá mềm và hoàn tác cả hai phía qua màn sửa', async () => {
  const bank = await createWallet({ name: bankName, type: 'BANK', openingBalance: 1_000_000 });
  const cash = await createWallet({ name: 'Tiền mặt', type: 'CASH' });
  const title = 'Ngân hàng → Tiền mặt';
  await mount('/wallets');
  await openTransfer(bank.name, cash.name, ['5', '0', '0', '000'], 'Đi lại');
  await press('Lưu', dialog());
  await press('Ngân hàng, Ngân hàng, 500.000đ');

  await click(checkTransferRow(title, '500.000đ'));
  expect(text('Sửa chuyển tiền')).toBeDefined();
  await act(async () => {
    button('Xoá lùi').dispatchEvent(new dom.window.MouseEvent('contextmenu', { bubbles: true }));
  });
  await keyIn(['6', '0', '0', '000']);
  await enter('Ghi chú', 'Đi lại đã sửa');
  await press('Lưu thay đổi');

  expect(screen().dataset.path).toBe('/wallets/[id]');
  checkBalance(bankName, '400.000đ');
  const updated = await expectPair(bank.id, cash.id, 600_000, 'Đi lại đã sửa');
  await press('Quay lại');
  await press('Tiền mặt, Tiền mặt, 600.000đ');
  checkBalance(cash.name, '600.000đ');
  await click(checkTransferRow(title, '600.000đ'));
  // Xoá từ dòng đối ứng để kiểm tra thao tác áp dụng theo cả hai chiều.
  await press('Xoá khoản này');

  expect(screen().dataset.path).toBe('/wallets/[id]');
  expect(text('Đã xoá khoản 600.000đ')).toBeDefined();
  checkBalance(cash.name, '0đ');
  expect(text(title)).toBeUndefined();
  const deleted = await transfers();
  expect(deleted.map((tx) => tx.id)).toEqual(updated.map((tx) => tx.id));
  expect(deleted.map((tx) => tx.deleted_at)).toEqual([timestamp, timestamp]);
  await press('Hoàn tác');
  checkBalance(cash.name, '600.000đ');
  checkTransferRow(title, '600.000đ');
  expect((await transfers()).map((tx) => tx.deleted_at)).toEqual([null, null]);
  await press('Quay lại');
  expect(button('Ngân hàng, Ngân hàng, 400.000đ')).toBeDefined();
});

test('US13b AC4 · SQLite từ chối cập nhật dòng đối ứng thì màn sửa giữ nguyên cả cặp', async () => {
  const bank = await createWallet({ name: bankName, type: 'BANK', openingBalance: 1_000_000 });
  await mount('/wallets');
  await openTransfer(bank.name, 'Ví chính', ['5', '0', '0', '000'], 'Đi lại');
  await press('Lưu', dialog());
  const before = await transfers();
  await db.execAsync(`
    CREATE TRIGGER fail_transfer_in BEFORE UPDATE OF amount ON transactions
    WHEN OLD.type = 'TRANSFER_IN' BEGIN SELECT RAISE(FAIL, 'blocked peer update'); END;
  `);
  await press('Ngân hàng, Ngân hàng, 500.000đ');
  await click(checkTransferRow('Ngân hàng → Ví chính', '500.000đ'));
  await act(async () => {
    button('Xoá lùi').dispatchEvent(new dom.window.MouseEvent('contextmenu', { bubbles: true }));
  });
  await keyIn(['6', '0', '0', '000']);
  await press('Lưu thay đổi');
  expect(text('Chưa lưu được. Thử lại.')).toBeDefined();
  expect(screen().dataset.path).toBe('/edit/[id]');
  expect(await transfers()).toEqual(before);
});

test('US13b AC5 · BR-15/36: đối chiếu 420.000đ lên 450.000đ, ghi đúng một điều chỉnh +30.000đ', async () => {
  const cash = await createWallet({ name: 'Tiền mặt', type: 'CASH', openingBalance: 420_000 });
  await budgetFixture();
  await checkHome('910.000đ', '27.170.000đ');
  await checkReport();
  await openWallet(cash.id);
  await press('Đối chiếu số dư');

  expect(text('Số dư trên app: 420.000đ', dialog())).toBeDefined();
  expect(text('Số dư thực tế hiện có', dialog())).toBeDefined();
  await keyIn(['4', '5', '0', '000'], dialog());
  expect(text('Chênh lệch: +30.000đ', dialog())).toBeDefined();
  await press('Xác nhận', dialog());
  checkBalance(cash.name, '450.000đ');
  expect(text('+30.000đ', button(/^Đối chiếu số dư,/))).toBeDefined();
  expect(await walletRows(cash.id)).toEqual(expect.arrayContaining([
    expect.objectContaining({ type: 'ADJUSTMENT', amount: 420_000, signed_delta: 420_000, note: 'Số dư ban đầu' }),
    expect.objectContaining({
      type: 'ADJUSTMENT', amount: 30_000, signed_delta: 30_000, note: 'Đối chiếu số dư', category_id: null,
      date: today, transfer_peer_id: null,
    }),
  ]));
  expect(await walletRows(cash.id)).toHaveLength(2);
  await checkHome('910.000đ', '27.170.000đ');
  await checkReport();
  await checkPreview('1.010.000đ', '100.000đ');
});

test('DARK đã lưu: WalletList, WalletDetail và TransferSheet lấy màu từ ThemeProvider', async () => {
  await updateSettings({ themeMode: 'DARK' });
  await createWallet({ name: bankName, type: 'BANK' });
  await mount('/wallets');

  expect(screen().firstElementChild.style.backgroundColor).toBe(cssColor(darkColors.bgPage));
  const summary = text('Tổng tài sản tính ngân sách');
  expect(summary.parentElement.style.backgroundColor).toBe(cssColor(darkColors.bgCard));
  expect(text('Ví chính').style.color).toBe(cssColor(darkColors.textPrimary));

  await press('Ví chính, Tiền mặt, Mặc định, 0đ');
  expect(screen().firstElementChild.style.backgroundColor).toBe(cssColor(darkColors.bgPage));
  const balance = text('Số dư hiện tại · Tiền mặt').parentElement;
  expect(balance.style.backgroundColor).toBe(cssColor(darkColors.bgCard));
  expect(text('0đ', balance).style.color).toBe(cssColor(darkColors.textPrimary));

  await press('Chuyển tiền');
  expect(dialog().querySelector('[data-modal-surface]').style.backgroundColor).toBe(cssColor(darkColors.bgPage));
  expect(button('Đóng', dialog()).style.backgroundColor).toBe(cssColor(darkColors.scrim));
  expect(text('Từ ví', dialog()).style.color).toBe(cssColor(darkColors.textPrimary));
  expect(button('1', dialog()).style.backgroundColor).toBe(cssColor(darkColors.bgCard));
});

test.each(['/wallets', { pathname: '/wallets/[id]', params: { id: mainId } }])(
  'lỗi đọc SQLite ở %j hiện đúng thông báo và phục hồi khi bấm Thử lại',
  async (path) => {
    const read = db.getAllAsync;
    const spy = jest.spyOn(db, 'getAllAsync').mockImplementation((sql, params) => /FROM wallets/.test(sql)
      ? Promise.reject(new Error('SQLITE_BUSY'))
      : read(sql, params));
    await mount(path);
    expect(text('Không tải được dữ liệu. Thử lại.')).toBeDefined();
    spy.mockRestore();
    await press('Thử lại');
    expect(text('Không tải được dữ liệu. Thử lại.')).toBeUndefined();
    expect(text('Ví chính')).toBeDefined();
  },
);
