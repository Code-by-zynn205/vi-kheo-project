import { JSDOM } from 'jsdom';
import { act } from 'react';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { router } from 'expo-router';
import { HomeScreen } from '@/screens/HomeScreen';
import { BudgetScreen } from '@/screens/BudgetScreen';
import { RecurringListScreen } from '@/screens/RecurringListScreen';
import { RecurringFormScreen } from '@/screens/RecurringFormScreen';
import { syncReminders } from '@/reminder/scheduler';
import { createMonthlyBudget } from '@/logic/budgetForm';
import { setBudget } from '@/storage/budgets';
import { updateSettings } from '@/storage/settings';
import { initStorage } from '@/storage/db';
import { openAppDb } from '@/storage/openAppDb';
import {
  createRecurringRule,
  listPendingOccurrences,
  listRecurringRules,
  materializeDueOccurrences,
  setRecurringRuleStatus,
} from '@/storage/recurring';
import { deleteTransaction, restoreTransaction, saveTransaction } from '@/storage/transactions';
import { makeTestDb } from './helpers/sqljsDb';

// US09a + US09b (Phase 3 QA): màn hình thật + hook thật + storage thật trên sql.js.
// Chỉ thay phần trình bày native bằng DOM và các điểm tiếp xúc native (router, thông báo, scheduler).
jest.mock('react-native', () => {
  const { useImperativeHandle } = jest.requireActual('react');
  function domStyle(style) {
    const native = Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
    return { minHeight: native.minHeight, minWidth: native.minWidth, height: native.height, width: native.width };
  }
  return {
    AppState: { addEventListener: jest.fn(() => ({ remove() {} })) },
    Platform: { OS: 'android' },
    StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
    useWindowDimensions: () => ({ width: 360 }),
    Modal: ({ visible, children }) => (visible ? <div role="dialog">{children}</div> : null),
    View: ({ accessibilityLabel, accessibilityRole, children }) => (
      <div aria-label={accessibilityLabel} role={accessibilityRole}>{children}</div>
    ),
    Text: ({ accessibilityRole, children }) => (
      <span role={accessibilityRole === 'header' ? 'heading' : accessibilityRole}>{children}</span>
    ),
    Pressable: ({ accessibilityLabel, accessibilityRole, accessibilityState, children, disabled, onPress, style }) => (
      <button
        aria-label={accessibilityLabel}
        role={accessibilityRole}
        aria-checked={accessibilityState?.checked === undefined ? undefined : String(accessibilityState.checked)}
        disabled={disabled}
        onClick={onPress}
        style={domStyle(typeof style === 'function' ? style({ pressed: false }) : style)}
      >
        {children}
      </button>
    ),
    ScrollView: ({ children }) => <div>{children}</div>,
    FlatList: ({ ref, data, renderItem, keyExtractor, ListHeaderComponent, ListEmptyComponent }) => {
      useImperativeHandle(ref, () => ({ scrollToIndex: jest.fn() }), []);
      return (
        <div>
          {ListHeaderComponent}
          {data.length === 0 ? ListEmptyComponent : null}
          {data.map((item, index) => <div key={keyExtractor(item)}>{renderItem({ item, index })}</div>)}
        </div>
      );
    },
    TextInput: ({ accessibilityLabel, onChangeText, placeholder, value }) => (
      <input aria-label={accessibilityLabel} placeholder={placeholder} value={value} onChange={(e) => onChangeText(e.target.value)} />
    ),
  };
});
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }) => <div>{children}</div> }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('@/storage/openAppDb', () => ({ openAppDb: jest.fn() }));
jest.mock('@/storage/appMeta', () => ({ ensureAppMeta: jest.fn() }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  cancelAllScheduledNotificationsAsync: jest.fn(async () => {}),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  setNotificationChannelAsync: jest.fn(async () => {}),
}));
jest.mock('@/reminder/scheduler', () => ({
  ...jest.requireActual('@/reminder/scheduler'),
  syncReminders: jest.fn(async () => {}),
  subscribeReminderTap: jest.fn(() => () => {}),
}));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  const router = { back: jest.fn(), push: jest.fn(), replace: jest.fn(), navigate: jest.fn() };
  return {
    router,
    useRouter: () => router,
    useLocalSearchParams: jest.fn(() => ({})),
    useFocusEffect: (callback) => useEffect(callback, [callback]),
    usePreventRemove: () => () => {},
  };
});

const { useLocalSearchParams } = jest.requireMock('expo-router');
const Notifications = jest.requireMock('expo-notifications');

let dom;
let createRoot;
let container;
let root;
let db;
let renderKey = 0;

beforeAll(() => {
  dom = new JSDOM();
  globalThis.document = dom.window.document;
  ({ createRoot } = jest.requireActual('react-dom/client'));
});

afterAll(() => {
  dom.window.close();
  delete globalThis.document;
});

function setNow(year, monthIndex, day, hour = 9) {
  jest.setSystemTime(new Date(year, monthIndex, day, hour, 0, 0));
}

beforeEach(async () => {
  jest.clearAllMocks();
  db = await makeTestDb();
  await initStorage(db);
  openAppDb.mockReset().mockResolvedValue(db);
  syncReminders.mockReset().mockResolvedValue(undefined);
  useLocalSearchParams.mockReset().mockReturnValue({});
  jest.useFakeTimers();
  setNow(2026, 10, 6);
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

// `key` mới mỗi lần để dựng lại màn hình từ đầu (như mở màn mới).
async function show(element) {
  renderKey += 1;
  await act(async () => root.render(<div key={renderKey}>{element}</div>));
}
const renderHome = () => show(<HomeScreen />);
const renderBudget = () => show(<BudgetScreen />);
const renderList = () => show(<RecurringListScreen />);
const renderForm = () => show(<RecurringFormScreen />);

const spans = () => [...container.querySelectorAll('span')].map((node) => node.textContent);
const hasText = (value) => spans().includes(value);
// Không dùng CSS selector: nhãn có dấu "+" làm selector của jsdom không khớp.
const findButton = (label) => [...container.querySelectorAll('button')].find((node) => node.getAttribute('aria-label') === label);
const button = (label) => {
  const match = findButton(label);
  if (!match) throw new Error(`Không tìm thấy nút "${label}"`);
  return match;
};
const hasButton = (label) => Boolean(findButton(label));
const press = (label) => act(async () => button(label).click());
const typeAmount = async (...keys) => {
  for (const key of keys) await press(key);
};
const clearAmount = async () => {
  for (let i = 0; i < 8; i += 1) await press('Xoá lùi');
};
const rows = (sql, params = []) => db.getAllAsync(sql, params);

const ELECTRIC = {
  type: 'EXPENSE', amount: 250_000, categoryId: 'an_uong', note: 'Tiền điện',
  frequency: 'MONTHLY', dayOfMonth: 5, startDate: '2026-11-05',
};
const RENT = {
  type: 'EXPENSE', amount: 1_200_000, categoryId: 'an_uong', note: 'Tiền trọ',
  frequency: 'MONTHLY', dayOfMonth: 5, startDate: '2026-11-05', isFixedCost: true,
};

async function writeBudget(amount, reserveFixedCosts) {
  await setBudget(createMonthlyBudget(
    { amount, source: 'MANUAL', ...(reserveFixedCosts === undefined ? {} : { reserveFixedCosts }) },
    new Date('2026-11-01T02:00:00.000Z'),
  ));
}

async function writeSpend(id, date, amount) {
  const stamp = `${date}T02:00:00.000Z`;
  await saveTransaction({
    id, date, amount, type: 'EXPENSE', categoryId: 'an_uong', createdAt: stamp, updatedAt: stamp, deletedAt: null,
  });
}

describe('US09a RecurringListScreen', () => {
  test('trạng thái Empty: lời mời thêm khoản định kỳ và nút "+ Thêm" mở form', async () => {
    await renderList();
    expect(hasText('Khoản định kỳ')).toBe(true);
    expect(hasText('Chưa có khoản định kỳ nào')).toBe(true);
    await press('+ Thêm khoản định kỳ');
    expect(router.push).toHaveBeenCalledWith('/recurring/form');
    await press('+ Thêm');
    expect(router.push).toHaveBeenCalledTimes(2);
  });

  test('chia nhóm Đang chạy / Tạm dừng / Đã kết thúc, nhãn "Cố định", chạm mở form sửa', async () => {
    const active = await createRecurringRule(RENT);
    const paused = await createRecurringRule({ ...ELECTRIC, note: 'Tiền nước', amount: 90_000 });
    const ended = await createRecurringRule({ ...ELECTRIC, note: 'Gói học', amount: 50_000 });
    await setRecurringRuleStatus(paused.id, 'PAUSED');
    await setRecurringRuleStatus(ended.id, 'ENDED');
    await renderList();

    const headings = [...container.querySelectorAll('[role="heading"]')].map((node) => node.textContent);
    expect(headings).toEqual(['Khoản định kỳ', 'Đang chạy', 'Tạm dừng', 'Đã kết thúc']);
    expect(hasButton('Tiền trọ, Hằng tháng · ngày 05 · Kỳ tới: 05/11, Cố định, −1.200.000đ')).toBe(true);
    expect(container.querySelector('button[aria-label^="Tiền nước,"]')).not.toBeNull();
    expect(container.querySelector('button[aria-label^="Gói học,"]')).not.toBeNull();

    await act(async () => container.querySelector('button[aria-label^="Tiền trọ,"]').click());
    expect(router.push).toHaveBeenCalledWith({ pathname: '/recurring/form', params: { id: active.id } });
  });

  test('AC4: thẻ "Có <n> khoản định kỳ cần xác nhận" + "Xem" mở sheet ngay trên danh sách', async () => {
    await createRecurringRule(ELECTRIC);
    await materializeDueOccurrences('2026-11-06');
    await renderList();
    expect(hasText('Có 1 khoản định kỳ cần xác nhận')).toBe(true);
    await press('Xem');
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(hasText('Hạn 05/11 · quá hạn 1 ngày')).toBe(true);
    await press('Bỏ qua kỳ này');
    expect(hasText('Có 1 khoản định kỳ cần xác nhận')).toBe(false);
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  test('EC-13: lỗi đọc DB hiện thông báo lỗi có "Thử lại", không crash', async () => {
    await db.execAsync('DROP TABLE recurring_rules');
    await renderList();
    expect(hasText('Không tải được dữ liệu. Thử lại.')).toBe(true);
    expect(hasButton('Thử lại')).toBe(true);
  });
});

describe('US09a RecurringFormScreen', () => {
  test('AC1/EC-14: tạo quy tắc tháng ngày 31 — hiện dòng chú thích, lưu đúng, kỳ tới 30/11', async () => {
    await renderForm();
    expect(hasText('Thêm khoản định kỳ')).toBe(true);
    expect(hasText('Tháng ngắn hơn sẽ tự dùng ngày cuối tháng')).toBe(false);
    expect(button('Lưu khoản định kỳ').disabled).toBe(true);

    await typeAmount('2', '5', '0', 'Ba số không');
    await press('Ngày 31');
    expect(hasText('Tháng ngắn hơn sẽ tự dùng ngày cuối tháng')).toBe(true);
    await press('Ngày 15');
    expect(hasText('Tháng ngắn hơn sẽ tự dùng ngày cuối tháng')).toBe(false);
    await press('Ngày 31');
    await press('Tự động ghi');
    await press('Nhắc trước 3 ngày');
    await press('Lưu khoản định kỳ');

    const [rule] = await listRecurringRules();
    expect(rule).toMatchObject({
      type: 'EXPENSE', amount: 250_000, frequency: 'MONTHLY', dayOfMonth: 31, postingMode: 'AUTO',
      remindDaysBefore: 3, status: 'ACTIVE', isFixedCost: false, startDate: '2026-11-06', nextDueDate: '2026-11-30',
    });
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(syncReminders).toHaveBeenCalled();
  });

  test('bấm Lưu hai lần cùng tick chỉ tạo một quy tắc', async () => {
    await renderForm();
    await typeAmount('9', '0', 'Ba số không');
    await act(async () => {
      const save = button('Lưu khoản định kỳ');
      save.click();
      save.click();
    });
    expect(await listRecurringRules()).toHaveLength(1);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  test('khoản thu: không có danh mục và không có ToggleRow "Khoản cố định"', async () => {
    await renderForm();
    expect(hasButton('Khoản cố định (dành sẵn trong ngân sách)')).toBe(true);
    await press('Thu');
    expect(hasButton('Khoản cố định (dành sẵn trong ngân sách)')).toBe(false);
    await typeAmount('5', 'Ba số không');
    await press('Lưu khoản định kỳ');
    const [rule] = await listRecurringRules();
    expect(rule).toMatchObject({ type: 'INCOME', categoryId: null, amount: 5000, isFixedCost: false });
  });

  test('khoản cố định: bật ToggleRow lưu isFixedCost = true', async () => {
    await renderForm();
    await typeAmount('1', '2', '0', 'Ba số không');
    await press('Khoản cố định (dành sẵn trong ngân sách)');
    await press('Lưu khoản định kỳ');
    expect((await listRecurringRules())[0]).toMatchObject({ amount: 120_000, isFixedCost: true });
  });

  test('Sửa: Tạm dừng → Tiếp tục → Kết thúc (có xác nhận), ENDED khoá nút Lưu', async () => {
    const rule = await createRecurringRule(ELECTRIC);
    useLocalSearchParams.mockReturnValue({ id: rule.id });

    await renderForm();
    expect(hasText('Sửa khoản định kỳ')).toBe(true);
    expect(hasButton('Tạm dừng')).toBe(true);
    expect(hasButton('Tiếp tục')).toBe(false);
    await press('Tạm dừng');
    expect((await listRecurringRules())[0].status).toBe('PAUSED');
    expect(router.back).toHaveBeenCalledTimes(1);

    await renderForm();
    expect(hasButton('Tiếp tục')).toBe(true);
    expect(hasButton('Tạm dừng')).toBe(false);
    await press('Tiếp tục');
    expect((await listRecurringRules())[0].status).toBe('ACTIVE');

    await renderForm();
    await press('Kết thúc');
    expect(hasText('Kết thúc khoản định kỳ này?')).toBe(true);
    await press('Giữ lại');
    expect((await listRecurringRules())[0].status).toBe('ACTIVE');
    await press('Kết thúc');
    await act(async () => container.querySelector('[role="dialog"] button[aria-label="Kết thúc"]').click());
    expect((await listRecurringRules())[0].status).toBe('ENDED');

    await renderForm();
    expect(button('Lưu khoản định kỳ').disabled).toBe(true);
    expect(hasButton('Tạm dừng')).toBe(false);
    expect(hasButton('Kết thúc')).toBe(false);
  });

  test('AC6/BR-54: sửa số tiền quy tắc chỉ áp dụng kỳ sau, giao dịch đã ghi không đổi', async () => {
    const rule = await createRecurringRule(ELECTRIC);
    await materializeDueOccurrences('2026-11-06');
    const [{ occurrence }] = await listPendingOccurrences();
    const { confirmOccurrence } = jest.requireActual('@/storage/recurring');
    const tx = await confirmOccurrence(occurrence.id);

    useLocalSearchParams.mockReturnValue({ id: rule.id });
    await renderForm();
    await clearAmount();
    await typeAmount('3', '0', '0', 'Ba số không');
    await press('Lưu khoản định kỳ');

    expect((await listRecurringRules())[0].amount).toBe(300_000);
    const [saved] = await rows('SELECT amount FROM transactions WHERE id = ?', [tx.id]);
    expect(saved.amount).toBe(250_000);
    const [occ] = await rows('SELECT status, expected_amount FROM recurring_occurrences WHERE id = ?', [occurrence.id]);
    expect(occ).toMatchObject({ status: 'POSTED', expected_amount: 250_000 });
  });
});

describe('US09a HomeScreen + ConfirmRecurringSheet', () => {
  beforeEach(() => setNow(2026, 10, 6));

  test('AC4: sửa 250.000 → 280.000, "Xác nhận ghi" tạo giao dịch nguyên tử + POSTED; bấm đúp chỉ ghi 1 lần', async () => {
    await createRecurringRule(ELECTRIC);
    await materializeDueOccurrences('2026-11-06');
    await renderHome();
    expect(hasText('Có 1 khoản định kỳ cần xác nhận')).toBe(true);

    await press('Xem');
    expect(hasText('Tiền điện')).toBe(true);
    expect(hasText('Hạn 05/11 · quá hạn 1 ngày')).toBe(true);
    await press('Sửa số tiền −250.000đ');
    await clearAmount();
    await typeAmount('2', '8', '0', 'Ba số không');
    await press('Xong');
    expect(hasButton('Sửa số tiền −280.000đ')).toBe(true);

    await act(async () => {
      const confirm = button('Xác nhận ghi');
      confirm.click();
      confirm.click();
    });

    const txs = await rows('SELECT * FROM transactions');
    expect(txs).toHaveLength(1);
    expect(txs[0]).toMatchObject({ amount: 280_000, date: '2026-11-05', source: 'RECURRING', note: 'Tiền điện', deleted_at: null });
    const [occ] = await rows('SELECT * FROM recurring_occurrences');
    expect(occ).toMatchObject({ status: 'POSTED', expected_amount: 280_000, transaction_id: txs[0].id });
    expect(txs[0].recurring_occurrence_id).toBe(occ.id);
    expect(hasText('Có 1 khoản định kỳ cần xác nhận')).toBe(false);
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(syncReminders).toHaveBeenCalled();
  });

  test('AC4: "Bỏ qua kỳ này" → SKIPPED, không tạo giao dịch; bấm đúp không lỗi', async () => {
    await createRecurringRule(ELECTRIC);
    await materializeDueOccurrences('2026-11-06');
    await renderHome();
    await press('Xem');
    await act(async () => {
      const skip = button('Bỏ qua kỳ này');
      skip.click();
      skip.click();
    });
    expect((await rows('SELECT status FROM recurring_occurrences'))[0].status).toBe('SKIPPED');
    expect(await rows('SELECT id FROM transactions')).toHaveLength(0);
    expect(hasText('Có 1 khoản định kỳ cần xác nhận')).toBe(false);
  });

  test('AC5: chế độ AUTO tự tạo giao dịch + POSTED, Home không hiện thẻ chờ', async () => {
    await createRecurringRule({ ...ELECTRIC, postingMode: 'AUTO' });
    await materializeDueOccurrences('2026-11-06');
    await renderHome();
    expect(container.textContent).not.toContain('khoản định kỳ cần xác nhận');
    expect(hasButton('Xem')).toBe(false);
    const [tx] = await rows('SELECT * FROM transactions');
    expect(tx).toMatchObject({ amount: 250_000, source: 'RECURRING', date: '2026-11-05' });
    expect((await rows('SELECT status FROM recurring_occurrences'))[0].status).toBe('POSTED');
  });

  test('AC7/BR-55: kỳ PENDING quá hạn > 7 ngày vẫn giữ và hiện trong sheet', async () => {
    setNow(2026, 10, 20);
    await createRecurringRule(ELECTRIC);
    await materializeDueOccurrences('2026-11-20');
    await renderHome();
    await press('Xem');
    expect(hasText('Hạn 05/11 · quá hạn 15 ngày')).toBe(true);
    expect(hasButton('Xác nhận ghi')).toBe(true);
  });

  test('AC2-AC3/EC-15/BR-52: DAILY quá hạn 60 ngày chỉ sinh 31 kỳ, chạy lại không sinh trùng', async () => {
    setNow(2026, 10, 30);
    await createRecurringRule({ ...ELECTRIC, frequency: 'DAILY', dayOfMonth: null, startDate: '2026-10-01', amount: 20_000 });
    const first = await materializeDueOccurrences('2026-11-30');
    await materializeDueOccurrences('2026-11-30');
    await materializeDueOccurrences('2026-11-30');
    expect(first.createdPending).toBe(31);
    expect(await rows('SELECT id FROM recurring_occurrences')).toHaveLength(31);
    expect((await rows('SELECT MIN(due_date) AS d FROM recurring_occurrences'))[0].d).toBe('2026-10-31');
    await renderHome();
    expect(hasText('Có 31 khoản định kỳ cần xác nhận')).toBe(true);
  });

  test('AC1/EC-14: MONTHLY ngày 31 sinh 28/02, 29/02 năm nhuận, 30/04', async () => {
    await createRecurringRule({ ...ELECTRIC, dayOfMonth: 31, startDate: '2026-01-31', note: 'Phí' });
    await materializeDueOccurrences('2026-04-30');
    const dates = (await rows('SELECT due_date FROM recurring_occurrences ORDER BY due_date')).map((r) => r.due_date);
    expect(dates).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);

    await db.execAsync('DELETE FROM recurring_occurrences; DELETE FROM recurring_rules;');
    await createRecurringRule({ ...ELECTRIC, dayOfMonth: 31, startDate: '2028-01-31', note: 'Phí' });
    await materializeDueOccurrences('2028-03-01');
    const leap = (await rows('SELECT due_date FROM recurring_occurrences ORDER BY due_date')).map((r) => r.due_date);
    expect(leap).toContain('2028-02-29');
  });

  test('AC8/EC-16: xoá giao dịch định kỳ đưa kỳ về PENDING (thẻ hiện lại), Hoàn tác đưa về POSTED', async () => {
    await createRecurringRule(ELECTRIC);
    await materializeDueOccurrences('2026-11-06');
    const { confirmOccurrence } = jest.requireActual('@/storage/recurring');
    const [{ occurrence }] = await listPendingOccurrences();
    const tx = await confirmOccurrence(occurrence.id);
    await renderHome();
    expect(hasText('Có 1 khoản định kỳ cần xác nhận')).toBe(false);

    await deleteTransaction(tx.id);
    await renderHome();
    expect(hasText('Có 1 khoản định kỳ cần xác nhận')).toBe(true);
    expect((await rows('SELECT status, transaction_id FROM recurring_occurrences'))[0]).toMatchObject({ status: 'PENDING', transaction_id: null });

    await restoreTransaction(tx.id);
    await renderHome();
    expect(hasText('Có 1 khoản định kỳ cần xác nhận')).toBe(false);
    expect((await rows('SELECT status, transaction_id FROM recurring_occurrences'))[0]).toMatchObject({ status: 'POSTED', transaction_id: tx.id });
  });
});

describe('US09a AC9 / BR-122 / BR-127: nhắc định kỳ 20:00', () => {
  test('hẹn 20:00 trên kênh recurring-reminders, ≤ 3 thông báo/ngày, nhắc ghi chép 21:00 vẫn còn', async () => {
    const { syncReminders: realSync } = jest.requireActual('@/reminder/scheduler');
    setNow(2026, 10, 7, 12);
    await updateSettings({ reminderEnabled: true });
    await createRecurringRule({ ...RENT, dayOfMonth: 10, startDate: '2026-11-10', remindDaysBefore: 2 });
    await createRecurringRule({ ...ELECTRIC, dayOfMonth: 10, startDate: '2026-11-10', remindDaysBefore: 2 });
    await realSync(new Date());

    const calls = Notifications.scheduleNotificationAsync.mock.calls.map(([arg]) => arg);
    const recurring = calls.filter((arg) => arg.trigger.channelId === 'recurring-reminders');
    expect(recurring).toHaveLength(1); // BR-127: tối đa 1 thông báo định kỳ mỗi ngày
    expect(recurring[0].content.data).toEqual({ target: '/recurring' });
    expect(recurring[0].trigger.date.getDate()).toBe(8);
    expect(recurring[0].trigger.date.getHours()).toBe(20);
    expect(recurring[0].trigger.date.getMinutes()).toBe(0);
    const perDay = {};
    for (const arg of calls) {
      const key = arg.trigger.date.toDateString();
      perDay[key] = (perDay[key] ?? 0) + 1;
    }
    expect(Math.max(...Object.values(perDay))).toBeLessThanOrEqual(3);
    expect(calls.some((arg) => arg.trigger.channelId === 'daily-reminder')).toBe(true);
  });

  test('không quy tắc nào bật nhắc trước: không hẹn thông báo định kỳ nào', async () => {
    const { syncReminders: realSync } = jest.requireActual('@/reminder/scheduler');
    setNow(2026, 10, 7, 12);
    await createRecurringRule(ELECTRIC);
    await realSync(new Date());
    const calls = Notifications.scheduleNotificationAsync.mock.calls.map(([arg]) => arg);
    expect(calls.filter((arg) => arg.trigger.channelId === 'recurring-reminders')).toHaveLength(0);
  });
});

describe('US09b BudgetScreen + DailyAllowanceCard (TC21–TC23)', () => {
  async function setupRent(today = [2026, 10, 1]) {
    setNow(...today);
    await writeBudget(3_000_000);
    await createRecurringRule(RENT);
  }

  test('TC21 / AC1 / AC6: bật ToggleRow hiện tóm tắt và xem trước 60.000đ; lưu rồi Home hiện 60.000đ', async () => {
    await setupRent();
    await renderBudget();
    expect(hasText('Từ hôm nay đến hết tháng, mỗi ngày bạn được tiêu khoảng 100.000đ.')).toBe(true);
    expect(container.textContent).not.toContain('Đang dành sẵn');

    await press('Dành sẵn cho khoản cố định tháng này');
    expect(hasText('Đang dành sẵn 1.200.000đ cho 1 khoản cố định chưa chi')).toBe(true);
    expect(hasText('Từ hôm nay đến hết tháng, mỗi ngày bạn được tiêu khoảng 60.000đ.')).toBe(true);
    await press('Cập nhật ngân sách');
    expect((await rows('SELECT reserve_fixed_costs AS r FROM monthly_budgets'))[0].r).toBe(1);

    await renderHome();
    expect(hasText('60.000đ')).toBe(true);
    expect(hasText('Đang dành sẵn 1.200.000đ cho 1 khoản cố định')).toBe(true);
  });

  test('TC23 / AC3: tắt ToggleRow rồi lưu — Home về đúng 100.000đ, không còn dòng dành sẵn', async () => {
    await setupRent();
    await writeBudget(3_000_000, true);
    await renderHome();
    expect(hasText('60.000đ')).toBe(true);

    await renderBudget();
    expect(hasText('Đang dành sẵn 1.200.000đ cho 1 khoản cố định chưa chi')).toBe(true);
    await press('Dành sẵn cho khoản cố định tháng này');
    expect(container.textContent).not.toContain('Đang dành sẵn');
    await press('Cập nhật ngân sách');
    expect((await rows('SELECT reserve_fixed_costs AS r FROM monthly_budgets'))[0].r).toBe(0);

    await renderHome();
    expect(hasText('100.000đ')).toBe(true);
    expect(container.textContent).not.toContain('Đang dành sẵn');
  });

  test('lưu ngân sách khi không chạm toggle giữ nguyên cờ dành sẵn đã lưu', async () => {
    await setupRent();
    await writeBudget(3_000_000, true);
    await renderBudget();
    await clearAmount();
    await typeAmount('3', 'Ba số không', 'Ba số không');
    await press('Cập nhật ngân sách');
    const [row] = await rows('SELECT amount, reserve_fixed_costs AS r FROM monthly_budgets');
    expect(row).toEqual({ amount: 3_000_000, r: 1 });
  });

  test('TC22 / AC2: ngày 05/11 xác nhận đóng tiền trọ — không trừ 2 lần, không nhảy hạn mức, 06/11 vẫn 60.000đ', async () => {
    await setupRent([2026, 10, 5]);
    await writeBudget(3_000_000, true);
    for (const day of ['01', '02', '03', '04']) await writeSpend(`d${day}`, `2026-11-${day}`, 60_000);
    await materializeDueOccurrences('2026-11-05');

    await renderHome();
    expect(hasText('60.000đ')).toBe(true);
    expect(hasText('Đang dành sẵn 1.200.000đ cho 1 khoản cố định')).toBe(true);
    expect(hasText('Có 1 khoản định kỳ cần xác nhận')).toBe(true);

    await press('Xem');
    await press('Xác nhận ghi');
    const [rentTx] = await rows("SELECT * FROM transactions WHERE source = 'RECURRING'");
    expect(rentTx).toMatchObject({ amount: 1_200_000, date: '2026-11-05' });
    // Sau khi ghi: hạn mức ngày đóng tiền không nhảy và không OVER / OUT_OF_BUDGET.
    expect(hasText('60.000đ')).toBe(true);
    expect(container.textContent).not.toContain('Đã vượt');
    expect(container.textContent).not.toContain('Đã dùng hết');
    expect(container.textContent).not.toContain('Đang dành sẵn');

    // Ngày 05 tiêu đúng 60.000đ, sang 06/11: (3.000.000 − 1.500.000) ÷ 25 = 60.000đ.
    await writeSpend('d05', '2026-11-05', 60_000);
    setNow(2026, 10, 6);
    await renderHome();
    expect(hasText('60.000đ')).toBe(true);
    expect(container.textContent).not.toContain('Đã vượt');
  });

  test('AC4: "Bỏ qua kỳ này" khoản cố định tăng lại hạn mức (60.000đ → 106.000đ)', async () => {
    await setupRent([2026, 10, 5]);
    await writeBudget(3_000_000, true);
    for (const day of ['01', '02', '03', '04']) await writeSpend(`d${day}`, `2026-11-${day}`, 60_000);
    await materializeDueOccurrences('2026-11-05');
    await renderHome();
    expect(hasText('60.000đ')).toBe(true);

    await press('Xem');
    await press('Bỏ qua kỳ này');
    expect(hasText('106.000đ')).toBe(true);
    expect(container.textContent).not.toContain('Đang dành sẵn');
  });

  test('AC5: dành sẵn ≥ quỹ còn lại → OUT_OF_BUDGET, hiện 0đ, không ném lỗi', async () => {
    setNow(2026, 10, 1);
    await writeBudget(1_000_000, true);
    await createRecurringRule(RENT);
    await renderHome();
    expect(hasText('0đ')).toBe(true);
    // Hiện thẻ OUT_OF_BUDGET (không lỗi, không crash); phần vượt = dành sẵn − quỹ = 200.000đ.
    expect(container.textContent).toContain('Đã vượt ngân sách tháng 200.000đ');
    expect(container.textContent).not.toContain('Không tải được');
  });
});

describe('Chất lượng UI & mã nguồn (US09)', () => {
  const FILES = [
    'src/screens/RecurringListScreen.tsx',
    'src/screens/RecurringFormScreen.tsx',
    'src/screens/HomeScreen.tsx',
    'src/screens/BudgetScreen.tsx',
    'src/components/RecurringItem.tsx',
    'src/components/FrequencyPicker.tsx',
    'src/components/ConfirmRecurringSheet.tsx',
    'src/components/DailyAllowanceCard.tsx',
  ];
  const read = (file) => readFileSync(join(process.cwd(), file), 'utf8');
  const allSource = (dir) =>
    readdirSync(join(process.cwd(), dir)).filter((name) => name.endsWith('.tsx')).map((name) => [`${dir}/${name}`, read(`${dir}/${name}`)]);

  test('0 mã hex cứng và 0 emoji trong src/screens & src/components', () => {
    for (const [file, source] of [...allSource('src/screens'), ...allSource('src/components')]) {
      expect({ file, hex: source.match(/#[0-9A-Fa-f]{6}\b/g) }).toEqual({ file, hex: null });
      expect({ file, emoji: source.match(/\p{Extended_Pictographic}/gu) }).toEqual({ file, emoji: null });
    }
  });

  test('vùng bấm các thành phần mới dựa trên spacing.touch (48) hoặc Button', () => {
    expect(jest.requireActual('@/theme/spacing').spacing.touch).toBeGreaterThanOrEqual(48);
    for (const file of FILES.filter((f) => /Recurring|Frequency/.test(f))) {
      expect(read(file)).toMatch(/spacing\.touch|<Button|<RecurringItem|<TopBar|<EmptyState/);
    }
  });

  test('không có phép tính tiền trong src/screens (logic nằm ở src/logic)', () => {
    for (const file of FILES.filter((f) => f.startsWith('src/screens'))) {
      expect(read(file)).not.toMatch(/\bMath\.(floor|round|ceil)\(/);
    }
  });
});
