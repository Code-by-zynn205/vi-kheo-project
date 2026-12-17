import { JSDOM } from 'jsdom';
import { act } from 'react';
import { usePreventRemove, useRouter } from 'expo-router';
import { PanResponder } from 'react-native';
import { TransactionItem } from '@/components/TransactionItem';
import { AddExpenseScreen } from '@/screens/AddExpenseScreen';
import { HomeScreen } from '@/screens/HomeScreen';
import { setBudget } from '@/storage/budgets';
import { initStorage } from '@/storage/db';
import { listTransactions, saveTransaction } from '@/storage/transactions';
import { colors } from '@/theme/colors';
import { lightSurfaces } from '@/theme/surfaces';
import { typography } from '@/theme/typography';
import { makeTestDb } from './helpers/sqljsDb';

// React, screens, components, hooks, and SQLite storage run unchanged. Adapt native hosts and router events to DOM.
jest.mock('react-native', () => {
  const hostStyle = (style) => {
    const flat = Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
    return Object.fromEntries(
      ['backgroundColor', 'color', 'fontSize', 'fontWeight', 'minHeight', 'width'].map((key) => [key, flat[key]]),
    );
  };
  return {
    AppState: { addEventListener: () => ({ remove() {} }) },
    PanResponder: { create: jest.fn(() => ({ panHandlers: {} })) },
    StyleSheet: { create: (styles) => styles },
    View: ({ children, style, accessibilityLabel, accessibilityRole, accessibilityValue, pointerEvents }) => (
      <div
        aria-label={accessibilityLabel}
        role={accessibilityRole}
        aria-valuenow={accessibilityValue?.now}
        data-pointer-events={pointerEvents}
        style={hostStyle(style)}
      >
        {children}
      </div>
    ),
    ScrollView: ({ children }) => <div>{children}</div>,
    Text: ({ children, style, accessibilityRole }) => (
      <span role={accessibilityRole} style={hostStyle(style)}>{children}</span>
    ),
    Pressable: ({ onPress, disabled, style, accessibilityRole, accessibilityLabel, accessibilityState, children }) => (
      <button
        onClick={onPress}
        disabled={disabled}
        role={accessibilityRole}
        aria-label={accessibilityLabel}
        aria-checked={accessibilityState?.checked}
        aria-pressed={accessibilityState?.selected}
        aria-disabled={accessibilityState?.disabled}
        style={hostStyle(typeof style === 'function' ? style({ pressed: false }) : style)}
      >
        {children}
      </button>
    ),
    TextInput: ({ accessibilityLabel, onBlur, onChangeText, onFocus, placeholder, value }) => (
      <input
        aria-label={accessibilityLabel}
        onBlur={onBlur}
        onChange={() => {}}
        onFocus={onFocus}
        onInput={(event) => onChangeText(event.currentTarget.value)}
        placeholder={placeholder}
        value={value}
      />
    ),
    Modal: ({ visible, children }) => visible ? <div role="dialog">{children}</div> : null,
    FlatList: ({ data, renderItem, keyExtractor, ListHeaderComponent }) => (
      <div>
        {ListHeaderComponent}
        {data.map((item) => <div key={keyExtractor(item)}>{renderItem({ item })}</div>)}
      </div>
    ),
  };
});

jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }) => <div>{children}</div> }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('@/reminder/scheduler', () => ({
  syncReminders: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  const router = { back: jest.fn(), dismissTo: jest.fn(), push: jest.fn(), setParams: jest.fn() };
  return {
    useRouter: () => router,
    useLocalSearchParams: () => router.dismissTo.mock.lastCall?.[0]?.params ?? {},
    useFocusEffect: (callback) => useEffect(callback, [callback]),
    usePreventRemove: jest.fn(),
  };
});

const today = '2026-11-16';
const noteCopy = 'Lương làm thêm';
const incomePlaceholder = 'Ví dụ: lương làm thêm, nhà gửi';
const maxError = 'Số tiền tối đa 99.999.999đ';
const saveError = 'Chưa lưu được. Thử lại.';
const homeRoute = { pathname: '/', params: { saved: '1' } };
const router = useRouter();
const releaseRemoval = jest.fn();
const removed = jest.fn();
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
  await initStorage(db);
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 10, 16, 9, 7));
  usePreventRemove.mockReturnValue(releaseRemoval);
  router.back.mockImplementation(() => {
    const [prevented, onRemove] = usePreventRemove.mock.lastCall;
    if (prevented) onRemove({ repeat: removed });
    else removed();
  });
  container = document.createElement('div');
  container.style.width = '360px';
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

// JSDOM's selector engine can misread the literal '+' in a quoted attribute selector.
const button = (label) => [...container.querySelectorAll('button[aria-label]')]
  .find((node) => node.getAttribute('aria-label') === label) ?? null;
const visibleText = (copy, scope = container) => [...scope.querySelectorAll('span')].find((node) => node.textContent === copy);
const noteInput = () => container.querySelector('input[aria-label="Ghi chú"]');
const dialog = () => container.querySelector('[role="dialog"]');
const render = async (element) => act(async () => root.render(element));
const advance = async (ms) => act(async () => jest.advanceTimersByTime(ms));

async function press(...labels) {
  for (const label of labels) {
    const control = button(label);
    if (!control) throw new Error(`Không tìm thấy nút ${label}`);
    await act(async () => control.click());
  }
}

async function inputNote(value) {
  await act(async () => {
    const input = noteInput();
    input.value = value;
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
}

async function swipeDown() {
  const [gesture] = PanResponder.create.mock.lastCall;
  expect(gesture.onMoveShouldSetPanResponder({}, { dx: 0, dy: 20 })).toBe(true);
  await act(async () => gesture.onPanResponderRelease({}, { dx: 0, dy: 90 }));
}

function expectColor(node, token, property = 'color') {
  const swatch = document.createElement('span');
  swatch.style[property] = token;
  expect(node?.style[property]).toBe(swatch.style[property]);
}

function expectSelected(label, selected) {
  expect(button(label)?.getAttribute('aria-pressed')).toBe(String(selected));
}

function expectIncomeRow(title) {
  const row = button(`${title}, 09:07, +1.200.000đ`);
  expect(row).not.toBeNull();
  expect([...row.querySelectorAll('span')].map((node) => node.textContent)).toEqual([title, '09:07', '+1.200.000đ']);
  expectColor(visibleText('+1.200.000đ', row), colors.successText);
  // Icon renders its shapes inside a non-interactive native View.
  expect(row.querySelector('[data-pointer-events="none"]')).toBeNull();
}

function entry(id, date, type, amount, fields = {}) {
  const timestamp = `${date}T02:07:00.000Z`;
  return {
    id, date, type, amount, categoryId: type === 'EXPENSE' ? 'an_uong' : null,
    createdAt: timestamp, updatedAt: timestamp, deletedAt: null, ...fields,
  };
}

async function novemberBudget(amount = 2_500_000) {
  const timestamp = '2026-11-01T02:07:00.000Z';
  await setBudget({ month: '2026-11', amount, source: 'MANUAL', createdAt: timestamp, updatedAt: timestamp });
}

test('AC1: Chi mặc định với sáu danh mục, đổi Thu rồi quay lại giữ khoản đang nhập', async () => {
  await render(<AddExpenseScreen />);
  expectSelected('Chi', true);
  expectSelected('Thu', false);
  expect(visibleText('Ghi khoản chi')).toBeDefined();
  expect([...container.querySelectorAll('[role="radiogroup"] [role="radio"]')].map((chip) => chip.getAttribute('aria-label')))
    .toEqual(['Ăn uống', 'Di chuyển', 'Nhà trọ & Điện nước', 'Học tập & Tài liệu', 'Mua sắm & Sinh hoạt', 'Khác']);
  expectSelected('Ăn uống', true);
  for (const label of ['Chi', 'Thu']) {
    const segment = button(label);
    expect(segment.getAttribute('role')).toBe('button');
    expect(parseInt(segment.style.minHeight, 10)).toBeGreaterThanOrEqual(48);
  }
  expectColor(button('Chi'), colors.primary, 'backgroundColor');
  expectColor(button('Thu').parentElement, colors.bgCard, 'backgroundColor');
  expectColor(visibleText('Chi'), colors.bgCard);
  expect(visibleText('Chi').style.fontSize).toBe(`${typography.sectionTitle.fontSize}px`);
  expect(visibleText('Chi').style.fontWeight).toBe(typography.sectionTitle.fontWeight);
  expectColor(visibleText('Thu'), colors.textSecondary);
  expect(visibleText('Thu').style.fontSize).toBe(`${typography.body.fontSize}px`);
  expect(visibleText('Thu').style.fontWeight).toBe(typography.body.fontWeight);

  await press('Di chuyển', '5', '0', 'Ba số không');
  await inputNote(noteCopy);
  expectColor(visibleText('50.000đ'), colors.textPrimary);
  await press('Thu');
  expectSelected('Chi', false);
  expectSelected('Thu', true);
  expect(visibleText('Ghi khoản thu')).toBeDefined();
  expect(container.querySelector('[role="radiogroup"]')).toBeNull();
  expect(container.querySelectorAll('[role="radio"]')).toHaveLength(0);
  expectColor(visibleText('50.000đ'), colors.successText);
  expect(noteInput().value).toBe(noteCopy);
  expect(noteInput().placeholder).toBe(incomePlaceholder);
  expect(button('Lưu khoản thu').disabled).toBe(false);
  expect(button('Lưu khoản chi')).toBeNull();

  await press('Chi');
  expect(visibleText('Ghi khoản chi')).toBeDefined();
  expectSelected('Di chuyển', true);
  expectSelected('Ăn uống', false);
  expectColor(visibleText('50.000đ'), colors.textPrimary);
  expect(noteInput().value).toBe(noteCopy);
  expect(noteInput().placeholder).toBe('Ghi chú nhanh (không bắt buộc)…');
});

test.each([['Chi', 'Thu'], ['Thu', 'Chi']])('AC3 TC13/RF1: đổi %s sang %s xoá lỗi ngay, lỗi mới hiện đúng 3 giây', async (from, to) => {
  const timeouts = jest.spyOn(globalThis, 'setTimeout');
  const cancellations = jest.spyOn(globalThis, 'clearTimeout');
  await render(<AddExpenseScreen />);
  await press(from, ...Array(8).fill('9'), '1');
  expect(visibleText(maxError)).toBeDefined();
  const timeoutIndex = timeouts.mock.calls.findLastIndex(([, delay]) => delay === 3000);
  expect(timeoutIndex).toBeGreaterThanOrEqual(0);
  const oldTimeout = timeouts.mock.results[timeoutIndex].value;
  await advance(1000);
  await press(from);
  expect(visibleText(maxError)).toBeDefined();
  expect(cancellations).not.toHaveBeenCalledWith(oldTimeout);
  await press(to);
  expect(visibleText(maxError)).toBeUndefined();
  expect(cancellations).toHaveBeenCalledWith(oldTimeout);
  expect(visibleText('99.999.999đ')).toBeDefined();
  await press('1');
  await advance(2000); // Hết hạn timer cũ, lỗi mới vẫn còn 1000 ms.
  expect(visibleText(maxError)).toBeDefined();
  await advance(999);
  expect(visibleText(maxError)).toBeDefined();
  await advance(1);
  expect(visibleText(maxError)).toBeUndefined();
  expect(visibleText('99.999.999đ')).toBeDefined();
});

test.each([['có', noteCopy, noteCopy], ['không có', undefined, 'Khoản thu']])(
  'AC2: lưu 1.200.000đ %s ghi chú, danh mục null, về Home với saved=1',
  async (_case, note, title) => {
    await render(<AddExpenseScreen />);
    await press('Di chuyển', 'Thu', '1', '2', '0', '0', 'Ba số không');
    if (note) await inputNote(note);
    await press('Lưu khoản thu');

    const saved = await listTransactions(today, today);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ type: 'INCOME', amount: 1_200_000, categoryId: null, date: today });
    expect(saved[0].note).toBe(note);
    expect(router.dismissTo).toHaveBeenCalledTimes(1);
    expect(router.dismissTo).toHaveBeenCalledWith(homeRoute);
    expect(releaseRemoval).toHaveBeenCalledTimes(1);
    await render(<HomeScreen />);
    expectIncomeRow(title);
    expect(visibleText('Đã lưu')).toBeDefined();
    expect(router.setParams).toHaveBeenCalledWith({ saved: undefined });
  },
);

test('RF2: TransactionItem bỏ qua danh mục khác null của khoản thu cũ', async () => {
  const legacy = entry('legacy', today, 'INCOME', 1_200_000, { categoryId: 'di_chuyen' });
  await render(<TransactionItem transaction={legacy} />);
  expectIncomeRow('Khoản thu');
  await render(<TransactionItem transaction={{ ...legacy, note: noteCopy }} />);
  expectIncomeRow(noteCopy);
});

test('AC3 TC12: Thu 0đ vô hiệu nút lưu và không ghi giao dịch', async () => {
  await render(<AddExpenseScreen />);
  await press('Thu', '0', 'Ba số không');
  expect(visibleText('0đ')).toBeDefined();
  expect(button('Lưu khoản thu').disabled).toBe(true);
  await press('Lưu khoản thu');
  expect(await listTransactions(today, today)).toEqual([]);
  expect(router.dismissTo).not.toHaveBeenCalled();
});

test('AC3 TC15: dán 150 ký tự tiếng Việt vào ô Thu giữ 100 và hiện bộ đếm', async () => {
  await render(<AddExpenseScreen />);
  await press('Thu');
  await inputNote('ế'.repeat(150));
  expect(noteInput().value).toBe('ế'.repeat(100));
  expectColor(visibleText('100/100'), colors.warningText);
});

test('EC-11: bấm Lưu hai lần chỉ ghi một lần, đang lưu chặn đổi chế độ và đóng', async () => {
  const run = db.runAsync.bind(db);
  let finishWrite;
  const pending = new Promise((resolve) => { finishWrite = resolve; });
  const write = jest.spyOn(db, 'runAsync').mockImplementation(async (...args) => {
    await pending;
    return run(...args);
  });
  await render(<AddExpenseScreen />);
  await press('Thu', '1', '2', '0', '0', 'Ba số không');
  await act(async () => {
    const save = button('Lưu khoản thu');
    save.click();
    save.click();
    // Sự kiện trong cùng lượt JS tới trước khi nút nhận trạng thái disabled.
    button('Chi').click();
    button('Đóng').click();
  });
  expect(write).toHaveBeenCalledTimes(1);
  expectSelected('Thu', true);
  expect(button('Chi').getAttribute('aria-disabled')).toBe('true');
  expect(button('Thu').getAttribute('aria-disabled')).toBe('true');
  expect(button('Lưu khoản thu').disabled).toBe(true);
  await press('Chi', 'Đóng');
  await swipeDown();
  expectSelected('Thu', true);
  expect(removed).not.toHaveBeenCalled();
  expect(dialog()).toBeNull();
  expect(router.dismissTo).not.toHaveBeenCalled();
  expect(await listTransactions(today, today)).toEqual([]);

  await act(async () => finishWrite());
  expect(await listTransactions(today, today)).toEqual([expect.objectContaining({ type: 'INCOME', amount: 1_200_000 })]);
  expect(router.dismissTo).toHaveBeenCalledTimes(1);
  expect(router.dismissTo).toHaveBeenCalledWith(homeRoute);
});

test.each(['nút Đóng', 'vuốt xuống'])('US01 AC12 ở Thu: %s hỏi bỏ khoản, có thể tiếp tục hoặc xác nhận bỏ', async (method) => {
  await render(<AddExpenseScreen />);
  await press('Thu', '5', 'Ba số không');
  await inputNote(noteCopy);

  const close = method === 'nút Đóng' ? () => press('Đóng') : swipeDown;
  await close();
  expect(dialog()).not.toBeNull();
  expect(visibleText('Bỏ khoản đang nhập?', dialog())).toBeDefined();
  expect(removed).not.toHaveBeenCalled();
  await press('Tiếp tục nhập');
  expect(dialog()).toBeNull();
  expectSelected('Thu', true);
  expect(visibleText('5.000đ')).toBeDefined();
  expect(noteInput().value).toBe(noteCopy);
  await close();
  await press('Bỏ');
  expect(removed).toHaveBeenCalledTimes(1);
  expect(await listTransactions(today, today)).toEqual([]);
});

test('US01 AC13 ở Thu: lỗi ghi hiện Snackbar, giữ dữ liệu và cho phép thử lưu lại', async () => {
  jest.spyOn(db, 'runAsync').mockRejectedValueOnce(new Error('SQLite write failed'));
  await render(<AddExpenseScreen />);
  await press('Thu', '1', '2', '0', '0', 'Ba số không');
  await inputNote(noteCopy);
  await press('Lưu khoản thu');
  expect(visibleText(saveError)).toBeDefined();
  expectSelected('Thu', true);
  expectColor(visibleText('1.200.000đ'), colors.successText);
  expect(noteInput().value).toBe(noteCopy);
  expect(noteInput().placeholder).toBe(incomePlaceholder);
  expect(button('Chi').getAttribute('aria-disabled')).toBe('false');
  expect(button('Lưu khoản thu').disabled).toBe(false);
  expect(router.dismissTo).not.toHaveBeenCalled();
  expect(await listTransactions(today, today)).toEqual([]);

  await press('Lưu khoản thu');
  expect(visibleText(saveError)).toBeUndefined();
  expect(await listTransactions(today, today)).toEqual([
    expect.objectContaining({ type: 'INCOME', amount: 1_200_000, categoryId: null, note: noteCopy }),
  ]);
  expect(router.dismissTo).toHaveBeenCalledTimes(1);
  expect(router.dismissTo).toHaveBeenCalledWith(homeRoute);
});

test('AC4 TC7: Home 16/11 hiện 113.000đ SAFE và đúng 54% khi có thu ngày 05/11', async () => {
  await novemberBudget();
  await saveTransaction(entry('chi-truoc', '2026-11-15', 'EXPENSE', 2_000_000));
  await saveTransaction(entry('thu-truoc', '2026-11-05', 'INCOME', 1_200_000, { note: noteCopy }));
  await render(<HomeScreen />);
  expect(visibleText('Hôm nay còn được tiêu')).toBeDefined();
  expectColor(visibleText('113.000đ'), lightSurfaces.onHero);
  expect(visibleText('Ngân sách tháng đã dùng 54% (2.000.000đ / 3.700.000đ)')).toBeDefined();
  expect(container.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('54');
  expect(visibleText(noteCopy)).toBeUndefined();
});

test('AC5: Home hiện chi và thu đúng dấu, màu và chỉ cộng chi vào tổng hôm nay', async () => {
  await novemberBudget();
  await saveTransaction(entry('chi', today, 'EXPENSE', 47_000, { note: 'Cơm trưa' }));
  await saveTransaction(entry('thu', today, 'INCOME', 1_200_000, { note: noteCopy }));
  await render(<HomeScreen />);
  const section = visibleText('Chi tiêu hôm nay').parentElement;
  expectColor(visibleText('−47.000đ', section), colors.dangerText);
  const expenseRow = button('Cơm trưa, 09:07, −47.000đ');
  expect(expenseRow).not.toBeNull();
  expectColor(visibleText('−47.000đ', expenseRow), colors.dangerText);
  expect(expenseRow.querySelector('[data-pointer-events="none"]')).not.toBeNull();
  expectIncomeRow(noteCopy);
});

test.each([['có', 2_500_000], ['chưa có', null]])('RF4/RF5: chỉ có khoản thu khi %s ngân sách, tổng 0đ và danh sách vẫn hiện', async (_case, budget) => {
  if (budget !== null) await novemberBudget(budget);
  await saveTransaction(entry('thu', today, 'INCOME', 1_200_000));
  await render(<HomeScreen />);
  const section = visibleText('Chi tiêu hôm nay').parentElement;
  expectColor(visibleText('0đ', section), colors.textSecondary);
  expect(container.textContent).not.toContain('−0đ');
  expect(visibleText('Chưa có khoản chi nào hôm nay')).toBeUndefined();
  expect(button('+ Ghi khoản thu')).toBeNull();
  expectIncomeRow('Khoản thu');
  if (budget === null) {
    expect(visibleText('Đặt ngân sách để biết hôm nay được tiêu bao nhiêu')).toBeDefined();
    expect(visibleText('Hôm nay còn được tiêu')).toBeUndefined();
    expect(container.querySelector('[role="progressbar"]')).toBeNull();
    await press('Đặt ngân sách tháng');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/budget', params: { from: 'home' } });
  }
});
