import { JSDOM } from 'jsdom';
import { act } from 'react';
import { useRouter } from 'expo-router';
import EditRoute from '@/app/edit/[id]';
import { HomeScreen } from '@/screens/HomeScreen';
import { createMonthlyBudget } from '@/logic/budgetForm';
import { syncReminders } from '@/reminder/scheduler';
import { setBudget } from '@/storage/budgets';
import { initStorage } from '@/storage/db';
import { getTransaction, listEntryDates, listTransactions, saveTransaction } from '@/storage/transactions';
import { makeTestDb } from './helpers/sqljsDb';

jest.mock('react-native', () => ({
  AppState: { addEventListener: () => ({ remove() {} }) },
  PanResponder: { create: () => ({ panHandlers: {} }) },
  StyleSheet: { create: (styles) => styles },
  View: ({ children, accessibilityLabel, accessibilityRole, ref }) => (
    <div ref={ref} aria-label={accessibilityLabel} role={accessibilityRole}>{children}</div>
  ),
  ScrollView: ({ children }) => <div>{children}</div>,
  Text: ({ children, accessibilityRole }) => <span role={accessibilityRole === 'header' ? 'heading' : undefined}>{children}</span>,
  TextInput: ({ accessibilityLabel, value, onChangeText, onFocus, onBlur }) => (
    <input
      aria-label={accessibilityLabel}
      value={value}
      onChange={() => {}}
      onInput={(event) => onChangeText(event.currentTarget.value)}
      onFocus={onFocus}
      onBlur={onBlur}
    />
  ),
  Modal: ({ visible, children }) => visible ? <div role="dialog">{children}</div> : null,
  Pressable: ({ children, onPress, disabled, accessibilityLabel, accessibilityRole, accessibilityState }) => (
    <button
      onClick={onPress}
      disabled={disabled}
      aria-label={accessibilityLabel}
      role={accessibilityRole}
      aria-checked={accessibilityState?.checked}
    >
      {children}
    </button>
  ),
  FlatList: ({ data, renderItem, keyExtractor, ListHeaderComponent }) => (
    <div>
      {ListHeaderComponent}
      {data.map((item) => <div key={keyExtractor(item)}>{renderItem({ item })}</div>)}
    </div>
  ),
}));

jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }) => <div>{children}</div> }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('@/reminder/scheduler', () => ({ syncReminders: jest.fn().mockResolvedValue(undefined) }));

jest.mock('expo-router', () => {
  const { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } = jest.requireActual('react');
  const RouteContext = createContext();
  const router = { back: jest.fn(), push: jest.fn(), dismissTo: jest.fn(), setParams: jest.fn() };

  function TestRouter({ home, edit, initialId }) {
    const [homeParams, setHomeParams] = useState({});
    const [editRoute, setEditRoute] = useState(() => initialId ? { id: initialId } : null);
    const prevention = useRef(null);
    const closeEdit = () => setEditRoute(null);
    router.push.mockImplementation(({ pathname, params }) => {
      if (pathname !== '/edit/[id]') throw new Error(`Route ngoài phạm vi kiểm thử: ${pathname}`);
      setEditRoute(params);
    });
    router.dismissTo.mockImplementation(({ pathname, params }) => {
      if (pathname !== '/') throw new Error(`Route ngoài phạm vi kiểm thử: ${pathname}`);
      setHomeParams(params);
      closeEdit();
    });
    router.back.mockImplementation(() => {
      if (prevention.current) prevention.current({ repeat: closeEdit });
      else closeEdit();
    });
    router.setParams.mockImplementation((params) => setHomeParams((current) => ({ ...current, ...params })));

    // Home vẫn được gắn trong stack khi sheet mở, nên các lần Hoàn tác dùng chung trạng thái.
    return (
      <>
        <RouteContext.Provider value={{ params: homeParams, focused: editRoute === null, prevention }}>
          <div hidden={editRoute !== null}>{home}</div>
        </RouteContext.Provider>
        {editRoute && (
          <RouteContext.Provider value={{ params: editRoute, focused: true, prevention }}>
            <div>{edit}</div>
          </RouteContext.Provider>
        )}
      </>
    );
  }

  return {
    TestRouter,
    useRouter: () => router,
    useLocalSearchParams: () => useContext(RouteContext).params,
    useFocusEffect: (callback) => {
      const { focused } = useContext(RouteContext);
      useEffect(() => focused ? callback() : undefined, [callback, focused]);
    },
    usePreventRemove: (enabled, callback) => {
      const { prevention } = useContext(RouteContext);
      useLayoutEffect(() => {
        prevention.current = enabled ? callback : null;
        return () => { prevention.current = null; };
      }, [enabled, callback, prevention]);
      return () => { prevention.current = null; };
    },
  };
});

const { TestRouter } = jest.requireMock('expo-router');
const router = useRouter();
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
  await initStorage(db);
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 10, 20, 12, 10));
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  db.close();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const button = (label, scope = container) => [...scope.querySelectorAll('button')].find(
  (control) => control.getAttribute('aria-label') === label && !control.closest('[hidden]'),
) ?? null;
const visible = (selector) => container.querySelector(`${selector}:not([hidden] *)`);
const alert = () => visible('[role="alert"]');

function expectSnackbar(message, action) {
  const snackbar = alert();
  expect(snackbar?.firstElementChild?.textContent).toBe(message);
  if (action) expect(button(action, snackbar)).not.toBeNull();
}

async function press(...labels) {
  for (const label of labels) {
    const control = button(label);
    expect(control).not.toBeNull();
    expect(control.disabled).toBe(false);
    await act(async () => control.click());
  }
}

async function doublePress(label) {
  const control = button(label);
  expect(control).not.toBeNull();
  await act(async () => {
    control.click();
    expect(control.isConnected).toBe(true);
    expect(control.disabled).toBe(false);
    control.click();
  });
}

test('AC6/AC7: lần ghi hoàn tác lỗi hiển thị nút thử lại và khôi phục khoản chi khi ghi lại thành công', async () => {
  await seedExpense(lunch);
  await mount();
  const rowLabel = lunch.row;
  await press(rowLabel);
  expect(router.push).toHaveBeenCalledWith({ pathname: '/edit/[id]', params: { id: 'lunch' } });
  expect(container.textContent).toContain('Ghi lúc 12:05, Thứ Sáu 20/11');

  await press('Xoá khoản này');
  expect(router.dismissTo).toHaveBeenCalledWith({
    pathname: '/', params: { deletedId: 'lunch', deletedAmount: '30000' },
  });
  expect(container.querySelector('[role="dialog"]')).toBeNull();
  expectSnackbar('Đã xoá khoản 30.000đ', 'Hoàn tác');
  expect(button(rowLabel)).toBeNull();
  expect((await getTransaction('lunch')).deletedAt).not.toBeNull();

  const write = jest.spyOn(db, 'runAsync').mockRejectedValueOnce(new Error('SQLITE_BUSY'));
  await doublePress('Hoàn tác');
  expect(write).toHaveBeenCalledTimes(1);
  expect(write).toHaveBeenCalledWith(expect.stringContaining('SET deleted_at = NULL'), expect.arrayContaining(['lunch']));
  expect((await getTransaction('lunch')).deletedAt).not.toBeNull();
  expectSnackbar('Không hoàn tác được. Thử lại.', 'Thử lại');

  await press('Thử lại');
  expect(write).toHaveBeenCalledTimes(2);
  expect(write).toHaveBeenLastCalledWith(expect.stringContaining('SET deleted_at = NULL'), expect.arrayContaining(['lunch']));
  expect((await getTransaction('lunch')).deletedAt).toBeNull();
  expect(button(rowLabel)).not.toBeNull();
});

const lunch = { id: 'lunch', note: 'Cơm trưa', row: 'Cơm trưa, 12:05, −30.000đ' };
const coffee = { id: 'coffee', note: 'Cà phê', row: 'Cà phê, 12:06, −30.000đ' };

function seedExpense({ id, note, amount = 30_000, categoryId = 'an_uong', date = '2026-11-20', time = '12:05', deletedAt = null }) {
  const createdAt = new Date(`${date}T${time}:00`).toISOString();
  return saveTransaction({
    id, type: 'EXPENSE', amount, categoryId, note, date, createdAt, updatedAt: createdAt, deletedAt,
  });
}

async function mount(initialId) {
  await act(async () => root.render(<TestRouter home={<HomeScreen />} edit={<EditRoute />} initialId={initialId} />));
}

async function deleteFromHome(row) {
  await press(row);
  await press('Xoá khoản này');
}

async function startPendingUndo() {
  await seedExpense(lunch);
  await seedExpense({ ...coffee, time: '12:06' });
  await mount();
  await deleteFromHome(lunch.row);

  let resolve;
  let reject;
  const gate = new Promise((onResolve, onReject) => { resolve = onResolve; reject = onReject; });
  const runAsync = db.runAsync.bind(db);
  const write = jest.spyOn(db, 'runAsync').mockImplementationOnce(async (...args) => {
    await gate;
    return runAsync(...args);
  });
  await press('Hoàn tác');
  expect(write).toHaveBeenCalledTimes(1);
  expect(write).toHaveBeenCalledWith(expect.stringContaining('SET deleted_at = NULL'), expect.arrayContaining([lunch.id]));
  expect((await getTransaction(lunch.id)).deletedAt).not.toBeNull();
  return { resolve, reject, write };
}

test('Hồi quy Hoàn tác: lỗi đến muộn của A giữ nguyên snackbar xoá của B', async () => {
  const pending = await startPendingUndo();
  await deleteFromHome(coffee.row);
  const newerAlert = alert();
  expectSnackbar('Đã xoá khoản 30.000đ', 'Hoàn tác');
  await act(async () => pending.reject(new Error('SQLITE_BUSY')));
  expect(alert()).toBe(newerAlert);
  expect(button('Thử lại')).toBeNull();

  await press('Hoàn tác');
  expect(pending.write).toHaveBeenLastCalledWith(expect.stringContaining('SET deleted_at = NULL'), expect.arrayContaining([coffee.id]));
  expect((await getTransaction(coffee.id)).deletedAt).toBeNull();
  expect((await getTransaction(lunch.id)).deletedAt).not.toBeNull();
});

test('Hồi quy Hoàn tác: khôi phục B thành công khi thao tác khôi phục A còn chờ', async () => {
  const pending = await startPendingUndo();
  await deleteFromHome(coffee.row);
  await press('Hoàn tác');
  expect(pending.write).toHaveBeenCalledTimes(3); // Hoàn tác A, xoá B, hoàn tác B.
  expect(pending.write).toHaveBeenLastCalledWith(expect.stringContaining('SET deleted_at = NULL'), expect.arrayContaining([coffee.id]));
  expect((await getTransaction(coffee.id)).deletedAt).toBeNull();
  expect((await getTransaction(lunch.id)).deletedAt).not.toBeNull();
  expect(button(coffee.row)).not.toBeNull();
  expect(button(lunch.row)).toBeNull();

  await act(async () => pending.resolve());
  expect((await getTransaction(lunch.id)).deletedAt).toBeNull();
  expect(button(lunch.row)).not.toBeNull();
  expect(button(coffee.row)).not.toBeNull();
});

const saveLabel = 'Lưu thay đổi';
const deleteLabel = 'Xoá khoản này';
const lunchEditedRow = 'Cơm trưa, 12:05, −35.000đ';
const noteInput = () => visible('input[aria-label="Ghi chú"]');
const dialog = () => visible('[role="dialog"]');
const heading = () => visible('[role="heading"]');

function expectAmount(text) {
  expect(visible(`[aria-label="Số tiền ${text}"]`)?.textContent).toBe(text);
}

function expectRemaining(text) {
  const label = [...container.querySelectorAll('span')].find((node) => node.textContent === 'Hôm nay còn được tiêu');
  expect(label?.nextElementSibling?.textContent).toBe(text);
}

async function setAmount(digits) {
  await press(...Array(8).fill('Xoá lùi'), ...digits);
}

async function setNote(text) {
  const input = noteInput();
  await act(async () => {
    input.value = text;
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
}

async function advance(ms) {
  await act(async () => jest.advanceTimersByTime(ms));
}

function seedNovemberBudget(amount) {
  return setBudget(createMonthlyBudget({ amount, source: 'MANUAL' }, new Date(2026, 10, 1)));
}

async function openPastTransaction(id) {
  // US08 chưa có trên nhánh này. Mở route sửa trực tiếp như khi nhận một đường dẫn.
  await act(async () => router.push({ pathname: '/edit/[id]', params: { id } }));
}

test('AC1/AC3/Review Focus #5: mở đúng khoản, điền sẵn dữ liệu, hoàn nguyên và đóng ngay', async () => {
  await seedExpense({ ...lunch, categoryId: 'di_chuyen' });
  await mount();
  await press(lunch.row);
  expect(router.push).toHaveBeenCalledTimes(1);
  expect(router.push).toHaveBeenCalledWith({ pathname: '/edit/[id]', params: { id: lunch.id } });
  expect(heading()?.textContent).toBe('Sửa khoản chi');
  expect([...container.querySelectorAll('span')].some((node) => node.textContent === 'Ghi lúc 12:05, Thứ Sáu 20/11')).toBe(true);
  expectAmount('30.000đ');
  expect(noteInput()?.value).toBe('Cơm trưa');
  expect(button('Di chuyển')?.getAttribute('aria-checked')).toBe('true');
  expect(button(saveLabel)?.disabled).toBe(true);
  expect(button('Chi')).toBeNull();
  expect(button('Thu')).toBeNull();
  expect(visible('input[type="date"]')).toBeNull();
  expect([...container.querySelectorAll('button:not([hidden] *)')].map((control) => control.getAttribute('aria-label')))
    .toEqual(expect.not.arrayContaining([expect.stringMatching(/ngày|lịch/i)]));

  await setAmount('35000');
  expectAmount('35.000đ');
  expect(button(saveLabel)?.disabled).toBe(false);
  await setAmount('30000');
  expectAmount('30.000đ');
  expect(button(saveLabel)?.disabled).toBe(true);
  await press('Đóng');
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(dialog()).toBeNull();
  expect(button(lunch.row)).not.toBeNull();
});

test('AC2/AC3/AC6/Review Focus #2: lưu 35.000đ, tính lại hạn mức rồi xoá đúng số tiền đã lưu', async () => {
  await seedNovemberBudget(1_100_000);
  await seedExpense(lunch);
  const original = await getTransaction(lunch.id);
  await mount();
  expectRemaining('70.000đ');

  await press(lunch.row);
  await setAmount('35000');
  await press('Di chuyển');
  await press(saveLabel);
  expect(router.dismissTo).toHaveBeenLastCalledWith({ pathname: '/', params: { edited: '1' } });
  expect(router.setParams).toHaveBeenCalledWith({ edited: undefined });
  expect(alert()?.textContent).toBe('Đã lưu thay đổi');
  expect(button(lunchEditedRow)?.textContent).toContain('−35.000đ');
  expect(button(lunch.row)).toBeNull();
  expectRemaining('65.000đ');
  const saved = await getTransaction(lunch.id);
  expect(saved).toEqual({ ...original, amount: 35_000, categoryId: 'di_chuyen', updatedAt: new Date().toISOString() });
  expect(saved.updatedAt).not.toBe(original.updatedAt);

  await deleteFromHome(lunchEditedRow);
  expect(dialog()).toBeNull();
  expect(button(deleteLabel)).toBeNull();
  expect(router.dismissTo).toHaveBeenLastCalledWith({
    pathname: '/', params: { deletedId: lunch.id, deletedAmount: '35000' },
  });
  expect(router.setParams).toHaveBeenCalledWith({ deletedId: undefined, deletedAmount: undefined });
  expectSnackbar('Đã xoá khoản 35.000đ', 'Hoàn tác');
  expect(button(lunchEditedRow)).toBeNull();
  expect(await getTransaction(lunch.id)).toMatchObject({ amount: 35_000, deletedAt: new Date().toISOString() });
  expectRemaining('100.000đ');
  await advance(7999);
  expectSnackbar('Đã xoá khoản 35.000đ', 'Hoàn tác');
  await advance(1001);
  expect(alert()).toBeNull();
  expect(button('Hoàn tác')).toBeNull();
});

test('AC4: chặn lưu 0đ, giữ trần 99.999.999đ, ẩn lỗi sau 3 giây và chỉ lưu 100 ký tự ghi chú', async () => {
  await seedExpense(lunch);
  await mount();
  await press(lunch.row);
  await setAmount('');
  expectAmount('0đ');
  expect(button(saveLabel)?.disabled).toBe(true);

  await press(...'99999999');
  expectAmount('99.999.999đ');
  expect(button(saveLabel)?.disabled).toBe(false);
  await press('9');
  const error = 'Số tiền tối đa 99.999.999đ';
  expectAmount('99.999.999đ');
  expect(container.textContent).toContain(error);
  await advance(2999);
  expect(container.textContent).toContain(error);
  await advance(1);
  expect(container.textContent).not.toContain(error);

  const maxNote = 'a'.repeat(99) + '🍜';
  await setNote(maxNote + 'b');
  expect(noteInput()?.value).toBe(maxNote);
  expect(container.textContent).toContain('100/100');
  await press(saveLabel);
  expect(await getTransaction(lunch.id)).toMatchObject({ amount: 99_999_999, note: maxNote });
});

test('AC5/TC16: xoá khoản hôm qua 50.000đ nâng hạn mức từ 80.000đ lên 83.000đ, hoàn tác về 80.000đ', async () => {
  jest.setSystemTime(new Date(2026, 10, 16, 12, 10));
  await seedNovemberBudget(2_500_000);
  await seedExpense({ id: 'early', date: '2026-11-05', amount: 1_250_000 });
  await seedExpense({ id: 'yesterday', date: '2026-11-15', amount: 50_000 });
  await mount();
  expectRemaining('80.000đ');

  await openPastTransaction('yesterday');
  expectAmount('50.000đ');
  await press(deleteLabel);
  expectRemaining('83.000đ');
  expect((await getTransaction('yesterday')).deletedAt).not.toBeNull();
  await press('Hoàn tác');
  expectRemaining('80.000đ');
  expect((await getTransaction('yesterday')).deletedAt).toBeNull();
});

test('AC7/Review Focus #1: hoàn tác sau khi ghi khoản mới đưa khoản cũ về đúng thứ tự và tính lại hạn mức', async () => {
  await seedNovemberBudget(1_100_000);
  await seedExpense(lunch);
  const { createdAt } = await getTransaction(lunch.id);
  await mount();
  await deleteFromHome(lunch.row);
  expectRemaining('100.000đ');

  const newerRow = 'Cà phê, 12:10, −10.000đ';
  await advance(6000);
  await seedExpense({ ...coffee, time: '12:10', amount: 10_000 });
  await press('Hoàn tác');
  expect(await getTransaction(lunch.id)).toMatchObject({ createdAt, deletedAt: null });
  const visibleRows = [...container.querySelectorAll('button[aria-label]:not([hidden] *)')]
    .map((control) => control.getAttribute('aria-label'))
    .filter((label) => label === newerRow || label === lunch.row);
  expect(visibleRows).toEqual([newerRow, lunch.row]);
  expectRemaining('60.000đ');
});

test('AC6/AC8: hai khoản cùng số tiền có hai cửa sổ Hoàn tác đủ 8 giây; quá 9 giây vẫn bị xoá', async () => {
  await seedExpense(lunch);
  await seedExpense({ ...coffee, time: '12:06' });
  await mount();
  await deleteFromHome(lunch.row);
  const first = alert();
  expectSnackbar('Đã xoá khoản 30.000đ', 'Hoàn tác');
  await advance(5000);
  expect(button('Hoàn tác')).not.toBeNull();

  await deleteFromHome(coffee.row);
  expect(alert()).not.toBe(first);
  expectSnackbar('Đã xoá khoản 30.000đ', 'Hoàn tác');
  await advance(7999);
  expect(button('Hoàn tác')).not.toBeNull();
  await advance(1);
  expect(alert()).toBeNull();
  await advance(1000);
  expect(alert()).toBeNull();
  expect(button('Hoàn tác')).toBeNull();
  expect(syncReminders).toHaveBeenCalledTimes(2);
  expect(await listTransactions('2026-11-20', '2026-11-20')).toEqual([]);
});

test('AC9: sửa khoản tháng 10 chỉ thay đổi tổng tháng 10, hạn mức và mức dùng tháng 11 giữ nguyên', async () => {
  jest.setSystemTime(new Date(2026, 10, 16, 12, 10));
  await seedNovemberBudget(3_000_000);
  await seedExpense({ id: 'oct', date: '2026-10-15', amount: 200_000 });
  await seedExpense({ id: 'nov', date: '2026-11-10', amount: 1_800_000 });
  await mount();
  const monthUsage = 'Ngân sách tháng đã dùng 60% (1.800.000đ / 3.000.000đ)';
  expectRemaining('80.000đ');
  expect(container.textContent).toContain(monthUsage);
  expect(await listTransactions('2026-10-01', '2026-10-31')).toEqual([expect.objectContaining({ amount: 200_000 })]);

  await openPastTransaction('oct');
  await setAmount('250000');
  await press(saveLabel);
  expect(alert()?.textContent).toBe('Đã lưu thay đổi');
  expect(await listTransactions('2026-10-01', '2026-10-31')).toEqual([expect.objectContaining({ id: 'oct', amount: 250_000 })]);
  expectRemaining('80.000đ');
  expect(container.textContent).toContain(monthUsage);
});

test('AC10: Tiếp tục sửa giữ bản nháp và Bỏ đóng sheet mà không ghi', async () => {
  await seedExpense(lunch);
  await mount();
  await press(lunch.row);
  await setAmount('35000');
  const write = jest.spyOn(db, 'runAsync');

  await press('Đóng');
  expect(dialog()?.querySelector('[role="heading"]')?.textContent).toBe('Bỏ thay đổi?');
  expect(button('Bỏ', dialog())).not.toBeNull();
  expect(button('Tiếp tục sửa', dialog())).not.toBeNull();
  await press('Tiếp tục sửa');
  expect(dialog()).toBeNull();
  expectAmount('35.000đ');
  expect(button(saveLabel)?.disabled).toBe(false);
  await press('Đóng', 'Bỏ');
  expect(dialog()).toBeNull();
  expect(button(lunch.row)).not.toBeNull();
  expect(write).not.toHaveBeenCalled();
  expect((await getTransaction(lunch.id)).amount).toBe(30_000);
});

test('AC11: khoản thu +1.200.000đ mở đúng sheet, không có danh mục và lưu categoryId null', async () => {
  const createdAt = new Date(2026, 10, 20, 12, 5).toISOString();
  await saveTransaction({
    id: 'income', type: 'INCOME', amount: 1_200_000, categoryId: null, note: 'Lương làm thêm',
    date: '2026-11-20', createdAt, updatedAt: createdAt, deletedAt: null,
  });
  await mount();
  const row = 'Lương làm thêm, 12:05, +1.200.000đ';
  expect(button(row)?.textContent).toContain('+1.200.000đ');
  await press(row);
  expect(heading()?.textContent).toBe('Sửa khoản thu');
  expectAmount('1.200.000đ');
  expect(visible('[role="radiogroup"]')).toBeNull();
  expect(visible('[role="radio"]')).toBeNull();
  await setNote('Lương làm thêm tháng 11');
  await press(saveLabel);
  expect(await getTransaction('income')).toMatchObject({
    note: 'Lương làm thêm tháng 11', amount: 1_200_000, type: 'INCOME', categoryId: null,
  });
});

test.each(['unknown', 'deleted'])('Review Focus #3: mở id %s thì quay lại đúng một lần', async (id) => {
  if (id === 'deleted') await seedExpense({ id, deletedAt: new Date().toISOString() });
  await mount(id);
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(heading()?.textContent).toBe('Hôm nay');
  expect(container.textContent).not.toContain('Không tải được giao dịch.');
  expect(alert()).toBeNull();
});

test('Review Focus #4: lỗi scheduler sau xoá và hoàn tác vẫn cập nhật Home và SQLite', async () => {
  await seedExpense(lunch);
  await mount();
  const entryDatesAtSync = [];
  syncReminders.mockImplementation(async () => {
    entryDatesAtSync.push(await listEntryDates('2026-11-20', '2026-11-20'));
    throw new Error('scheduler failed');
  });
  await deleteFromHome(lunch.row);
  expect(syncReminders).toHaveBeenCalledTimes(1);
  expect(entryDatesAtSync).toEqual([[]]);
  expectSnackbar('Đã xoá khoản 30.000đ', 'Hoàn tác');
  expect(button(lunch.row)).toBeNull();

  await press('Hoàn tác');
  expect(syncReminders).toHaveBeenCalledTimes(2);
  expect(entryDatesAtSync).toEqual([[], ['2026-11-20']]);
  expect(alert()).toBeNull();
  expect(button(lunch.row)).not.toBeNull();
  expect((await getTransaction(lunch.id)).deletedAt).toBeNull();
});

test('Lỗi đọc SQLite hiện EmptyState; Thử lại nạp giao dịch vào form', async () => {
  await seedExpense(lunch);
  await mount();
  const read = jest.spyOn(db, 'getFirstAsync').mockRejectedValueOnce(new Error('SQLITE_BUSY'));
  await press(lunch.row);
  expect(read).toHaveBeenCalledWith(expect.stringContaining('WHERE id = ?'), [lunch.id]);
  expect(container.textContent).toContain('Không tải được giao dịch.');
  expect(button('Đóng')).not.toBeNull();
  expect(button(saveLabel)).toBeNull();
  expect(router.back).not.toHaveBeenCalled();

  await press('Thử lại');
  expect(read).toHaveBeenCalledTimes(2);
  expect(container.textContent).not.toContain('Không tải được giao dịch.');
  expect(heading()?.textContent).toBe('Sửa khoản chi');
  expectAmount('30.000đ');
});

test.each([
  { action: saveLabel, message: 'Chưa lưu được. Thử lại.', sql: 'SET amount = ?', deleted: false },
  { action: deleteLabel, message: 'Chưa xoá được. Thử lại.', sql: 'SET deleted_at = ?', deleted: true },
])('$action: bấm đúp chỉ ghi một lần; lỗi mở khoá để thử lại', async ({ action, message, sql, deleted }) => {
  await seedExpense(lunch);
  await mount();
  await press(lunch.row);
  await setAmount('35000');
  const write = jest.spyOn(db, 'runAsync').mockRejectedValueOnce(new Error('SQLITE_BUSY'));

  await doublePress(action);
  expect(write).toHaveBeenCalledTimes(1);
  expect(write).toHaveBeenCalledWith(expect.stringContaining(sql), expect.arrayContaining([lunch.id]));
  expect(alert()?.textContent).toBe(message);
  expectAmount('35.000đ');
  expect(button(saveLabel)?.disabled).toBe(false);
  expect(button(deleteLabel)?.disabled).toBe(false);
  expect(router.dismissTo).not.toHaveBeenCalled();
  expect(syncReminders).not.toHaveBeenCalled();
  expect(await getTransaction(lunch.id)).toMatchObject({ amount: 30_000, deletedAt: null });

  await doublePress(action);
  expect(write).toHaveBeenCalledTimes(2);
  expect(router.dismissTo).toHaveBeenCalledTimes(1);
  const tx = await getTransaction(lunch.id);
  if (deleted) {
    expect(tx).toMatchObject({ amount: 30_000, deletedAt: new Date().toISOString() });
    expectSnackbar('Đã xoá khoản 30.000đ', 'Hoàn tác');
  } else {
    expect(tx).toMatchObject({ amount: 35_000, deletedAt: null });
    expect(alert()?.textContent).toBe('Đã lưu thay đổi');
  }
});
