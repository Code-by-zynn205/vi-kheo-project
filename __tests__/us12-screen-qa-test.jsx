import { JSDOM } from 'jsdom';
import { act } from 'react';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { createHash } from 'node:crypto';
import RootLayout from '@/app/_layout';
import DebtDetailRoute from '@/app/debts/[id]';
import DebtFormRoute from '@/app/debts/form';
import DebtListRoute from '@/app/debts/index';
import SettingsRoute from '@/app/settings';
import { DebtPaymentSheet } from '@/components/DebtPaymentSheet';
import { buildBackupPayload, serializeBackupData } from '@/logic/backup';
import { computeDailyAllowance } from '@/logic/dailyAllowance';
import { buildDebtReminderSlots } from '@/logic/debt';
import { reportByCategory } from '@/logic/reportByCategory';
import { exportSnapshot, importSnapshotAtomic } from '@/storage/backup';
import { getBudget, setBudget } from '@/storage/budgets';
import { initStorage } from '@/storage/db';
import { addDebtPayment, createDebt, getDebt, listDebtPayments, listDebts } from '@/storage/debts';
import { createRecurringRule } from '@/storage/recurring';
import { updateSettings } from '@/storage/settings';
import { listTransactions, saveTransaction } from '@/storage/transactions';
import { colors } from '@/theme/colors';
import { toLocalDate } from '@/utils/date';
import { makeTestDb } from './helpers/sqljsDb';

// Chỉ mô phỏng các điểm tiếp xúc native. Màn hình, hook và SQLite chạy thật.
jest.mock('react-native', () => {
  function layoutStyle(style) {
    const resolved = typeof style === 'function' ? style({ pressed: false }) : style;
    const native = Object.assign({}, ...[resolved].flat(Infinity).filter(Boolean));
    return {
      color: native.color,
      width: native.width,
      height: native.height,
      minHeight: native.minHeight,
      flexGrow: native.flex,
      paddingLeft: native.paddingHorizontal,
      paddingRight: native.paddingHorizontal,
    };
  }

  return {
    AppState: { addEventListener: () => ({ remove: () => {} }) },
    StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
    Modal: ({ visible, children }) => (visible ? <div role="dialog">{children}</div> : null),
    View: ({ accessibilityLabel, style, children }) => (
      <div aria-label={accessibilityLabel} style={layoutStyle(style)}>{children}</div>
    ),
    Text: ({ children, style }) => <span style={layoutStyle(style)}>{children}</span>,
    Pressable: ({ accessibilityLabel, accessibilityRole, accessibilityState, children, disabled, onPress, onLongPress, style }) => (
      <button
        type="button"
        aria-label={accessibilityLabel}
        aria-checked={accessibilityState?.checked}
        role={accessibilityRole}
        disabled={disabled || accessibilityState?.disabled}
        onClick={onPress}
        onContextMenu={onLongPress}
        style={layoutStyle(style)}
      >
        {children}
      </button>
    ),
    ScrollView: ({ children }) => <div>{children}</div>,
    TextInput: ({ accessibilityLabel, editable, onChangeText, placeholder, value }) => (
      <input
        aria-label={accessibilityLabel}
        placeholder={placeholder}
        disabled={editable === false}
        value={value}
        onInput={(event) => onChangeText(event.currentTarget.value)}
      />
    ),
  };
});
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.0.0' } } }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  scheduleNotificationAsync: jest.fn(),
  cancelAllScheduledNotificationsAsync: jest.fn(),
}));
jest.mock('@/hooks/useAppBootstrap', () => ({ useAppBootstrap: () => ({ status: 'ready' }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }) => <div>{children}</div> }));

// Route entry points are real. This harness supplies the stack, focus lifecycle and route params.
jest.mock('expo-router', () => {
  const { createContext, useContext, useEffect, useState } = jest.requireActual('react');
  const Params = createContext({});
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  const asRoute = (target) => typeof target === 'string' ? { pathname: target, params: {} } : target;

  function TestRouter({ initial, routes }) {
    const [stack, setStack] = useState([asRoute(initial)]);
    router.push.mockImplementation((target) => setStack((current) => [...current, asRoute(target)]));
    router.back.mockImplementation(() => setStack((current) => current.slice(0, -1)));
    const { pathname, params } = stack.at(-1);
    const Route = routes[pathname];
    return <Params.Provider value={params}><Route key={pathname} /></Params.Provider>;
  }

  return {
    Stack: Object.assign(({ children }) => <>{children}</>, { Screen: () => null }),
    TestRouter,
    useRouter: () => router,
    useLocalSearchParams: () => useContext(Params),
    useFocusEffect: (callback) => useEffect(callback, [callback]),
  };
});

const { TestRouter } = jest.requireMock('expo-router');
const router = useRouter();
const routes = {
  '/settings': SettingsRoute,
  '/debts': DebtListRoute,
  '/debts/form': DebtFormRoute,
  '/debts/[id]': DebtDetailRoute,
};
const today = '2026-11-15';
const month = { from: '2026-11-01', to: '2026-11-30' };
const recordExpenseLabel = 'Ghi nhận phần còn lại vào khoản chi danh mục Khác';
const walletLabel = 'Cập nhật số dư ví';
const paymentLabel = 'Ghi nhận trả tiền';
const deleteRepayment = 'Xoá lần trả 200.000đ ngày 15/11/2026';
const viewportWidth = 360;
const touchMinimum = 48;
let db;
let scheduled;
let dom;
let createRoot;
let container;
let root;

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
  db = await makeTestDb();
  await initStorage(db);
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 10, 15, 8));
  jest.clearAllMocks();
  router.push.mockReset();
  router.back.mockReset();
  scheduled = [];
  Notifications.cancelAllScheduledNotificationsAsync.mockImplementation(async () => { scheduled.length = 0; });
  Notifications.scheduleNotificationAsync.mockImplementation(async (request) => { scheduled.push(request); });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  db.close();
  jest.useRealTimers();
});

const render = (element) => act(async () => root.render(element));
const open = (initial) => render(<TestRouter initial={initial} routes={routes} />);
const openDetail = (debt) => open({ pathname: '/debts/[id]', params: { id: debt.id } });
const buttons = (scope = container) => [...scope.querySelectorAll('button:not([role="switch"])')];
const labelOf = (node) => node.getAttribute('aria-label');
const queryButton = (name) => buttons().find((node) => labelOf(node) === name) ?? null;
const button = (name) => {
  const match = queryButton(name);
  if (!match) throw new Error(`Không tìm thấy nút "${name}"`);
  return match;
};
const switchByName = (name) => [...container.querySelectorAll('[role="switch"]')]
  .find((node) => labelOf(node) === name) ?? null;
const click = (node) => act(async () => node.click());
const press = (name) => click(button(name));
const dialog = () => container.querySelector('[role="dialog"]');
const confirmForgiveness = () => click(buttons(dialog()).find((node) => labelOf(node) === 'Xoá nợ'));
const queryText = (value, scope = container) => [...scope.querySelectorAll('span')]
  .find((node) => node.textContent === value) ?? null;

async function enterAmount(amount) {
  const digits = String(amount);
  const keys = digits.endsWith('000') ? [...digits.slice(0, -3), 'Ba số không'] : [...digits];
  for (const key of keys) await press(key);
}

function expectStat(label, value) {
  const row = queryText(label)?.parentElement;
  expect(row).toBeDefined();
  expect(queryText(value, row)).not.toBeNull();
}

function expectColor(value, color) {
  const sample = document.createElement('span');
  sample.style.color = color;
  expect(queryText(value)?.style.color).toBe(sample.style.color);
}

async function pay(amount) {
  await press(paymentLabel);
  await enterAmount(amount);
  await press('Lưu');
}

const seedDebt = (props = {}) => createDebt({
  direction: 'I_OWE', counterpartyName: 'Nam cùng phòng', principal: 500_000,
  startDate: today, ...props,
});

async function finances() {
  const transactions = await listTransactions(month.from, month.to);
  return {
    ledger: await db.getAllAsync('SELECT * FROM transactions ORDER BY id'),
    allowance: computeDailyAllowance({ budget: await getBudget('2026-11'), transactions, today }),
    report: reportByCategory(transactions, month),
  };
}

async function submitDebtForm(name, amount) {
  const field = container.querySelector('input[placeholder="Ví dụ: Nam cùng phòng"]');
  await act(async () => {
    field.value = name;
    field.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
  await enterAmount(amount);
  await press('Lưu khoản vay');
}

test('M11 Empty: Cài đặt mở danh sách vay mượn trống', async () => {
  await open('/settings');
  const settingsButtons = buttons().map(labelOf);
  expect(settingsButtons.slice(-7)).toEqual([
    'Chia tiền nhóm', 'Vay mượn bạn bè', 'Thông tin dùng thử', 'Quyền riêng tư',
    'Giới thiệu', 'Sao lưu & khôi phục', 'Xoá toàn bộ dữ liệu',
  ]);
  await press('Vay mượn bạn bè');
  expect(router.push).toHaveBeenLastCalledWith('/debts');
  expect(queryText('Không có khoản vay mượn nào')).not.toBeNull();
  expect(queryText('Vay mượn không làm đổi hạn mức chi tiêu hôm nay')).not.toBeNull();
});

test('M11 Create / IOwe / Open: tạo khoản đi vay có hạn trả và mở chi tiết', async () => {
  await open('/debts');
  await press('+ Ghi khoản vay mới');
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/debts/form', params: { direction: 'I_OWE' } });
  expect(queryText('Thêm khoản vay')).not.toBeNull();
  expect(queryText('Mình đi vay')).not.toBeNull();
  expect(queryText('Mình cho vay')).not.toBeNull();
  expect(button('Lưu khoản vay').disabled).toBe(true);
  expect(queryButton('Ngày vay 15/11/2026')).not.toBeNull();
  expect(queryButton('Hạn trả, chưa chọn')).not.toBeNull();
  expect(switchByName(walletLabel).getAttribute('aria-checked')).toBe('false');
  await press('Hạn trả, chưa chọn');
  expect(button('Ngày 14').disabled).toBe(true);
  await press('Ngày 18');
  expect(queryButton('Hạn trả 18/11/2026')).not.toBeNull();
  await submitDebtForm('Nam cùng phòng', 500_000);
  expectColor('Tổng mình đang nợ: 500.000đ', colors.dangerText);
  const [debt] = await listDebts();
  expect(debt).toMatchObject({ principal: 500_000, startDate: today, dueDate: '2026-11-18',
    affectsWallet: false, status: 'OPEN', direction: 'I_OWE' });
  await press('Nam cùng phòng, Đang mở, Còn lại: 500.000đ, Hạn trả: 18/11/2026');
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/debts/[id]', params: { id: debt.id } });
  expect(queryText('Đang mở')).not.toBeNull();
  expect(queryText('Chưa có lần trả nào')).not.toBeNull();
  expectStat('Gốc', '500.000đ');
  await press('Quay lại');
  expect(queryButton('Nam cùng phòng, Đang mở, Còn lại: 500.000đ, Hạn trả: 18/11/2026')).not.toBeNull();
});

test('M11 OwedToMe: tab Nợ mình lọc khoản đi vay và cho thêm khoản cho vay', async () => {
  await seedDebt({ dueDate: '2026-11-18' });
  await open('/debts');
  await press('Nợ mình');
  expectColor('Tổng bạn đang nợ mình: 0đ', colors.successText);
  expect(queryText('Nam cùng phòng')).toBeNull();
  await press('+ Thêm');
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/debts/form', params: { direction: 'OWED_TO_ME' } });
  await submitDebtForm('An', 200_000);
  await press('Nợ mình');
  expect(queryText('Tổng bạn đang nợ mình: 200.000đ')).not.toBeNull();
  expect(queryText('An')).not.toBeNull();
});

test('AC1–3 / BR-70–71 / EC-20: trả 200.000đ, chặn 350.000đ, tất toán 300.000đ, xoá lần đầu', async () => {
  const debt = await seedDebt();
  await openDetail(debt);
  expect(queryText('Đang mở')).not.toBeNull();
  await pay(200_000);
  expect(queryText('Trả một phần')).not.toBeNull();
  expect((await getDebt(debt.id)).status).toBe('PARTIALLY_PAID');
  expectStat('Còn lại', '300.000đ');
  expectStat('Đã trả', '200.000đ');

  await press(paymentLabel);
  expect(queryText('Còn lại: 300.000đ')).not.toBeNull();
  await enterAmount(350_000);
  expect(queryText('Chỉ còn nợ 300.000đ')).not.toBeNull();
  expect(button('Lưu').disabled).toBe(true);
  await press('Lưu');
  const overpay = addDebtPayment({ debtId: debt.id, amount: 350_000, date: today });
  await expect(overpay).rejects.toMatchObject({ code: 'ERR_DEBT_OVERPAY', detail: 'Chỉ còn nợ 300.000đ' });
  expect((await listDebtPayments(debt.id)).map((payment) => payment.amount)).toEqual([200_000]);
  await act(async () => {
    button('Xoá lùi').dispatchEvent(new dom.window.MouseEvent('contextmenu', { bubbles: true }));
  });
  await enterAmount(300_000);
  await press('Lưu');
  expect(queryText('Đã trả hết')).not.toBeNull();
  expect((await getDebt(debt.id)).status).toBe('SETTLED');
  expectStat('Còn lại', '0đ');
  expect(button(paymentLabel).disabled).toBe(true);
  expect(queryButton('Xoá nợ')).toBeNull();

  await press(deleteRepayment);
  expect(queryText('Xoá lần trả này?')).not.toBeNull();
  expect((await listDebtPayments(debt.id)).length).toBe(2);
  await press('Giữ lại');
  expect((await getDebt(debt.id)).status).toBe('SETTLED');
  await press(deleteRepayment);
  await click(buttons(dialog()).find((node) => labelOf(node) === 'Xoá'));
  expect(queryText('Trả một phần')).not.toBeNull();
  expect((await getDebt(debt.id)).status).toBe('PARTIALLY_PAID');
  expectStat('Còn lại', '200.000đ');
  expect(button(paymentLabel).disabled).toBe(false);
  expect((await listDebtPayments(debt.id)).map((payment) => payment.amount)).toEqual([300_000]);
  const deleted = (await listDebtPayments(debt.id, { includeDeleted: true })).find((payment) => payment.amount === 200_000);
  expect(deleted.deletedAt).toEqual(expect.any(String));
});

test('AC4 / BR-72–73 / Q10: tạo và ghi trả hai chiều, kể cả bật ví, giữ nguyên sổ, hạn mức và báo cáo', async () => {
  const timestamp = new Date().toISOString();
  await setBudget({ month: '2026-11', amount: 3_000_000, source: 'MANUAL', createdAt: timestamp, updatedAt: timestamp });
  await saveTransaction({ id: 'chi-ca-nhan', type: 'EXPENSE', amount: 75_000, categoryId: 'an_uong', date: today,
    createdAt: timestamp, updatedAt: timestamp, deletedAt: null });
  const before = await finances();
  expect(before.report.rows).toEqual([expect.objectContaining({ categoryId: 'an_uong', amount: 75_000 })]);

  await open('/debts');
  await press('+ Thêm');
  await click(switchByName(walletLabel));
  await submitDebtForm('Nam', 500_000);
  expect(queryText('Nam')).not.toBeNull();
  expect(await finances()).toEqual(before);
  await press('Nam, Đang mở, Còn lại: 500.000đ');
  expect(queryText('Đang mở')).not.toBeNull();
  await pay(200_000);
  expect(queryText('Trả một phần')).not.toBeNull();
  expect(await finances()).toEqual(before);

  await press('Quay lại');
  await press('+ Thêm');
  await press('Mình cho vay');
  await click(switchByName(walletLabel));
  await submitDebtForm('An', 200_000);
  await press('Nợ mình');
  expect(await finances()).toEqual(before);
  await press('An, Đang mở, Còn lại: 200.000đ');
  expect(queryText('Đang mở')).not.toBeNull();
  await pay(200_000);
  expect(queryText('Đã trả hết')).not.toBeNull();
  expect(await finances()).toEqual(before);
  expect((await listDebts()).map(({ affectsWallet }) => affectsWallet)).toEqual([true, true]);
});

test('AC5 / BR-74: qua nửa đêm, danh sách và chi tiết hiện Quá hạn nhưng SQLite vẫn giữ trạng thái gốc', async () => {
  jest.setSystemTime(new Date(2026, 10, 15, 23, 59, 59, 900));
  const debt = await seedDebt({ dueDate: today });
  await open('/debts');
  expect(queryText('Đang mở')).not.toBeNull();
  await act(() => { jest.advanceTimersByTime(150); });
  expectColor('Quá hạn', colors.dangerText);
  expect((await getDebt(debt.id)).status).toBe('OPEN');
  await press('Nam cùng phòng, Quá hạn, Còn lại: 500.000đ, Hạn trả: 15/11/2026');
  expect(queryText('Quá hạn')).not.toBeNull();
  await pay(200_000);
  expectStat('Còn lại', '300.000đ');
  expect(queryText('Quá hạn')).not.toBeNull();
  expect((await getDebt(debt.id)).status).toBe('PARTIALLY_PAID');
  await pay(300_000);
  expect(queryText('Đã trả hết')).not.toBeNull();
  expect(queryText('Quá hạn')).toBeNull();
  expect((await getDebt(debt.id)).status).toBe('SETTLED');
});

test('AC5 / BR-123, BR-127: lịch từ khoản lưu qua UI, gộp mỗi loại và giới hạn 3 nhắc/ngày', async () => {
  await updateSettings({ reminderEnabled: true });
  await createRecurringRule({ note: 'Tiền phòng', type: 'EXPENSE', amount: 100_000, categoryId: 'khac',
    frequency: 'DAILY', startDate: today, remindDaysBefore: 1 });
  await seedDebt({ counterpartyName: 'An', dueDate: '2026-11-16' });
  await open('/debts');
  await press('+ Thêm');
  await press('Hạn trả, chưa chọn');
  await press('Ngày 16');
  await submitDebtForm('Nam', 500_000);
  const debtSlots = () => scheduled.filter(({ content }) => content.data.target === '/debts');
  expect(debtSlots().map(({ trigger }) => toLocalDate(trigger.date)))
    .toEqual(['2026-11-15', '2026-11-17', '2026-11-20']);
  for (const { trigger, content } of debtSlots()) {
    expect(trigger.channelId).toBe('debt-reminders');
    expect(trigger.date.getHours()).toBe(9);
    expect(trigger.date.getMinutes()).toBe(0);
    expect(content.title).toBe('Nhắc khoản vay mượn');
    expect(content.body).toBe('Bạn có 2 khoản vay mượn cần chú ý.');
  }
  const dayOne = scheduled.filter(({ trigger }) => toLocalDate(trigger.date) === today);
  expect(dayOne.map(({ trigger }) => trigger.channelId).sort())
    .toEqual(['daily-reminder', 'debt-reminders', 'recurring-reminders']);
  const dates = new Set(scheduled.map(({ trigger }) => toLocalDate(trigger.date)));
  for (const date of dates) {
    const channels = scheduled.filter(({ trigger }) => toLocalDate(trigger.date) === date)
      .map(({ trigger }) => trigger.channelId);
    expect(channels.length).toBeLessThanOrEqual(3);
    expect(new Set(channels).size).toBe(channels.length);
  }
  const slotsWithFullDay = buildDebtReminderSlots({ debts: await listDebts(), payments: await listDebtPayments(),
    today, nowMinutes: 480, reservedSlotsPerDate: { [today]: 3 } });
  expect(slotsWithFullDay.map(({ slot }) => slot)).toEqual(['2026-11-17T09:00', '2026-11-20T09:00']);
});

test('AC6 / BR-75: bật ghi chi, rollback khi UPDATE lỗi, thử lại tạo đúng một khoản chi Khác bằng số còn lại', async () => {
  const debt = await seedDebt({ direction: 'OWED_TO_ME', principal: 200_000 });
  await addDebtPayment({ debtId: debt.id, amount: 50_000, date: today });
  await db.execAsync(`CREATE TRIGGER reject_forgiveness BEFORE UPDATE OF status ON debts
    WHEN NEW.status = 'FORGIVEN' BEGIN SELECT RAISE(ABORT, 'QA rollback'); END;`);
  await openDetail(debt);
  expect(queryText('Trả một phần')).not.toBeNull();
  await press('Xoá nợ');
  expect(queryText('Phần còn lại 150.000đ sẽ không còn tính là khoản nợ. Không thể hoàn tác.')).not.toBeNull();
  expect(switchByName(recordExpenseLabel).getAttribute('aria-checked')).toBe('false');
  await click(switchByName(recordExpenseLabel));
  await confirmForgiveness();
  expect(queryText('Chưa lưu được. Thử lại.')).not.toBeNull();
  expect(await listTransactions(month.from, month.to)).toEqual([]);
  expect(await getDebt(debt.id)).toMatchObject({ status: 'PARTIALLY_PAID', forgiveTransactionId: null });
  await db.execAsync('DROP TRIGGER reject_forgiveness');

  await press('Xoá nợ');
  expect(switchByName(recordExpenseLabel).getAttribute('aria-checked')).toBe('false');
  await click(switchByName(recordExpenseLabel));
  expect(switchByName(recordExpenseLabel).getAttribute('aria-checked')).toBe('true');
  await confirmForgiveness();
  expect(queryText('Đã xoá nợ')).not.toBeNull();
  const saved = await getDebt(debt.id);
  expect(saved.status).toBe('FORGIVEN');
  expect(await listTransactions(month.from, month.to)).toEqual([expect.objectContaining({
    id: saved.forgiveTransactionId, type: 'EXPENSE', amount: 150_000, categoryId: 'khac',
    date: today, source: 'DEBT', note: 'Xoá nợ Nam cùng phòng',
  })]);
  expect(queryButton('Xoá nợ')).toBeNull();
});

test.each(['I_OWE', 'OWED_TO_ME'])('BR-75: %s, xoá nợ không chọn ghi chi giữ sổ trống', async (direction) => {
  const debt = await seedDebt({ direction, principal: 150_000 });
  await openDetail(debt);
  expect(queryText('Đang mở')).not.toBeNull();
  await press('Xoá nợ');
  if (direction === 'I_OWE') expect(switchByName(recordExpenseLabel)).toBeNull();
  else expect(switchByName(recordExpenseLabel).getAttribute('aria-checked')).toBe('false');
  await press('Huỷ');
  expect((await getDebt(debt.id)).status).toBe('OPEN');
  await press('Xoá nợ');
  await confirmForgiveness();
  expect(queryText('Đã xoá nợ')).not.toBeNull();
  expect(await getDebt(debt.id)).toMatchObject({ status: 'FORGIVEN', forgiveTransactionId: null });
  expect(await db.getAllAsync('SELECT id FROM transactions')).toEqual([]);
});

test('CalendarSheet tại 360dp: cả hai bộ chọn có hàng 7 ô, bấm được 48 × 48 dp', async () => {
  await open('/debts/form');
  for (const label of ['Ngày vay 15/11/2026', 'Hạn trả, chưa chọn']) {
    await press(label);
    expect(queryText('Tháng 11/2026')).not.toBeNull();
    const days = buttons(dialog()).filter((node) => /^Ngày \d+$/.test(labelOf(node)));
    expect(days).toHaveLength(30);
    const sheetStyle = days[0].parentElement.parentElement.style;
    const innerWidth = viewportWidth - parseFloat(sheetStyle.paddingLeft) - parseFloat(sheetStyle.paddingRight);
    for (const day of days) {
      expect(day.parentElement.children).toHaveLength(7);
      expect(Number(day.style.flexGrow)).toBe(1);
      expect(innerWidth / day.parentElement.children.length).toBeGreaterThanOrEqual(touchMinimum);
      expect(parseFloat(day.style.minHeight)).toBeGreaterThanOrEqual(touchMinimum);
    }
    for (const arrow of ['Tháng trước', 'Tháng sau']) {
      const { width, height } = button(arrow).style;
      expect(parseFloat(width)).toBeGreaterThanOrEqual(touchMinimum);
      expect(parseFloat(height)).toBeGreaterThanOrEqual(touchMinimum);
    }
    await press('Ngày 15');
    expect(queryText('Tháng 11/2026')).toBeNull();
  }
});

test('hồi quy lịch nhắc: chạm thông báo vay mượn mở đích /debts đã ghi trên lịch', async () => {
  await render(<RootLayout />);
  const [[onResponse]] = Notifications.addNotificationResponseReceivedListener.mock.calls;
  await act(() => onResponse({ notification: { request: { identifier: 'debt-reminder-qa',
    content: { data: { target: '/debts' } },
  } } }));
  expect(router.push).toHaveBeenCalledWith('/debts');
});

test('AC2 / ERR_DEBT_OVERPAY: nếu số còn lại đổi khi sheet đang mở, lỗi lưu vẫn khóa nút Lưu', async () => {
  const debt = await seedDebt();
  await openDetail(debt);
  expect(queryText('Đang mở')).not.toBeNull();
  await press(paymentLabel);
  await enterAmount(350_000);
  expect(button('Lưu').disabled).toBe(false);
  await addDebtPayment({ debtId: debt.id, amount: 200_000, date: today });
  await press('Lưu');
  expect(queryText('Chỉ còn nợ 300.000đ')).not.toBeNull();
  expect((await listDebtPayments(debt.id)).map(({ amount }) => amount)).toEqual([200_000]);
  expect(button('Lưu').disabled).toBe(true);
});

test('AC2: phím 0 tại 99.999.999đ giữ khoá sau lỗi trả vượt, xoá lùi mới mở khoá', async () => {
  const onSubmit = jest.fn().mockRejectedValueOnce({
    code: 'ERR_DEBT_OVERPAY',
    detail: 'Chỉ còn nợ 79.999.999đ',
  }).mockResolvedValue(undefined);
  await render(<DebtPaymentSheet visible remainingAmount={99_999_999} onSubmit={onSubmit} onClose={() => {}} />);

  await enterAmount(99_999_999);
  const amountField = () => container.querySelector('[aria-label^="Số tiền "]');
  expect(amountField().textContent).toBe('99.999.999đ');
  await press('Lưu');
  expect(onSubmit).toHaveBeenCalledWith(99_999_999);
  expect(queryText('Chỉ còn nợ 79.999.999đ')).not.toBeNull();
  expect(button('Lưu').disabled).toBe(true);

  await press('0');
  expect(amountField().textContent).toBe('99.999.999đ');
  expect(button('Lưu').disabled).toBe(true);
  await press('Lưu');
  expect(onSubmit).toHaveBeenCalledTimes(1);

  await press('Xoá lùi');
  expect(amountField().textContent).toBe('9.999.999đ');
  expect(button('Lưu').disabled).toBe(false);
  await press('Lưu');
  expect(onSubmit.mock.calls).toEqual([[99_999_999], [9_999_999]]);
});

function payloadFor(data, schemaVersion) {
  const checksum = createHash('sha256').update(serializeBackupData(data)).digest('hex');
  return buildBackupPayload(data, schemaVersion, new Date().toISOString(), checksum);
}

async function backupPayload() {
  const { data, schemaVersion } = await exportSnapshot();
  return payloadFor(data, schemaVersion);
}

test('BR-70–71: gộp bản sao lưu cùng khoản vay không thể làm tổng đã trả vượt gốc', async () => {
  const debt = await seedDebt();
  const original = await backupPayload();
  const otherDb = await makeTestDb();
  let savedOnOtherDevice;
  try {
    await initStorage(otherDb);
    await importSnapshotAtomic(original);
    await addDebtPayment({ debtId: debt.id, amount: 300_000, date: today });
    savedOnOtherDevice = await backupPayload();
  } finally {
    await initStorage(db);
    otherDb.close();
  }

  await addDebtPayment({ debtId: debt.id, amount: 300_000, date: today });
  const paymentsBefore = await listDebtPayments(debt.id);
  await expect(importSnapshotAtomic(savedOnOtherDevice)).rejects.toThrow('ERR_DEBT_OVERPAY');
  expect(await listDebtPayments(debt.id)).toEqual(paymentsBefore);
});

const restoreEditedAt = '2026-11-15T03:00:00.000Z';

test('BR-70–71: nhập bản mới giảm gốc 500.000đ xuống 200.000đ khi đã trả 300.000đ bị rollback toàn bộ', async () => {
  const debt = await seedDebt();
  await addDebtPayment({ debtId: debt.id, amount: 300_000, date: today });
  const before = await exportSnapshot();
  const recordsBefore = await db.getAllAsync('SELECT * FROM backup_records ORDER BY id');
  const incoming = {
    ...before.data,
    debts: [{ ...before.data.debts[0], principal: 200_000, updatedAt: restoreEditedAt }],
    debtPayments: [],
    transactions: [{
      id: 'chi-tu-ban-sao', type: 'EXPENSE', amount: 12_000, categoryId: 'khac', date: today,
      createdAt: restoreEditedAt, updatedAt: restoreEditedAt, deletedAt: null,
    }],
  };

  await expect(importSnapshotAtomic(payloadFor(incoming, before.schemaVersion))).rejects.toThrow('ERR_DEBT_OVERPAY');
  expect((await exportSnapshot()).data).toEqual(before.data);
  expect(await db.getAllAsync('SELECT * FROM backup_records ORDER BY id')).toEqual(recordsBefore);
});

test('EC-20: nhập dấu xoá lần trả 200.000đ chuyển nợ đã tất toán về trả một phần', async () => {
  const debt = await seedDebt();
  const { payment: removed } = await addDebtPayment({ debtId: debt.id, amount: 200_000, date: today });
  const { payment: retained } = await addDebtPayment({ debtId: debt.id, amount: 300_000, date: today });
  expect((await getDebt(debt.id)).status).toBe('SETTLED');
  const before = await exportSnapshot();
  const incoming = {
    ...before.data,
    debtPayments: [{ ...removed, deletedAt: restoreEditedAt }, retained],
  };

  await importSnapshotAtomic(payloadFor(incoming, before.schemaVersion));

  expect((await getDebt(debt.id)).status).toBe('PARTIALLY_PAID');
  expect(await listDebtPayments(debt.id)).toEqual([retained]);
  expect(await listDebtPayments(debt.id, { includeDeleted: true })).toContainEqual({
    ...removed, deletedAt: restoreEditedAt,
  });
  await openDetail(debt);
  expectStat('Đã trả', '300.000đ');
  expectStat('Còn lại', '200.000đ');
});

test('BR-70–71: nhập lần trả thay thế 300.000đ có ngày sớm hơn cùng dấu xoá lần cũ', async () => {
  const debt = await seedDebt();
  const { payment: previous } = await addDebtPayment({ debtId: debt.id, amount: 300_000, date: '2026-11-17' });
  const replacement = { ...previous, id: 'lan-tra-thay-the', date: '2026-11-16', createdAt: restoreEditedAt };
  const before = await exportSnapshot();
  const tombstone = { ...previous, deletedAt: restoreEditedAt };
  const incoming = { ...before.data, debtPayments: [replacement, tombstone] };

  await importSnapshotAtomic(payloadFor(incoming, before.schemaVersion));

  expect(await listDebtPayments(debt.id)).toEqual([replacement]);
  expect(await listDebtPayments(debt.id, { includeDeleted: true })).toContainEqual(tombstone);
  expect(await getDebt(debt.id)).toMatchObject({ principal: 500_000, status: 'PARTIALLY_PAID' });
});
