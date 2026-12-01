import { JSDOM } from 'jsdom';
import { act } from 'react';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { router, useLocalSearchParams } from 'expo-router';
import { AppState } from 'react-native';
import GoalsRoute from '@/app/goals/index';
import GoalFormRoute from '@/app/goals/form';
import GoalDetailRoute from '@/app/goals/[id]';
import { BudgetScreen } from '@/screens/BudgetScreen';
import { HomeScreen } from '@/screens/HomeScreen';
import { createMonthlyBudget } from '@/logic/budgetForm';
import { setBudget } from '@/storage/budgets';
import { initStorage } from '@/storage/db';
import { makeTestDb } from './helpers/sqljsDb';

// Dùng màn hình, hook, migration và storage thật với SQLite trong SQL.js.
// Giả lập các điểm tiếp xúc native và điều hướng, dùng DOM để bấm nút và đọc nội dung.
jest.mock('react-native', () => {
  function layoutStyle(style) {
    const resolved = typeof style === 'function' ? style({ pressed: false }) : style;
    const native = Object.assign({}, ...[resolved].flat(Infinity).filter(Boolean));
    return {
      width: native.width,
      height: native.height,
      minHeight: native.minHeight,
      minWidth: native.minWidth,
      flexGrow: native.flex,
      flexDirection: native.flexDirection,
      paddingLeft: native.paddingHorizontal,
      paddingRight: native.paddingHorizontal,
      columnGap: native.gap,
    };
  }
  const listeners = new Set();
  return {
    AppState: {
      addEventListener: (_event, listener) => {
        listeners.add(listener);
        return { remove: () => listeners.delete(listener) };
      },
      emit: (state) => listeners.forEach((listener) => listener(state)),
    },
    Platform: { OS: 'android' },
    StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
    Modal: ({ visible, children }) => (visible ? <div role="dialog">{children}</div> : null),
    View: ({ accessibilityLabel, accessibilityRole, style, children }) => (
      <div aria-label={accessibilityLabel} role={accessibilityRole} style={layoutStyle(style)}>{children}</div>
    ),
    Text: ({ accessibilityRole, children }) => (
      <span role={accessibilityRole === 'header' ? 'heading' : accessibilityRole}>{children}</span>
    ),
    Pressable: ({ accessibilityLabel, accessibilityRole, accessibilityState, children, disabled, onPress, style }) => (
      <button
        aria-label={accessibilityLabel}
        aria-checked={accessibilityState?.checked}
        role={accessibilityRole}
        disabled={disabled}
        onClick={onPress}
        style={layoutStyle(style)}
      >
        {children}
      </button>
    ),
    ScrollView: ({ contentContainerStyle, children }) => <div style={layoutStyle(contentContainerStyle)}>{children}</div>,
    TextInput: ({ accessibilityLabel, editable, onChangeText, placeholder, style, value }) => (
      <input
        aria-label={accessibilityLabel}
        placeholder={placeholder}
        disabled={editable === false}
        value={value}
        onInput={(e) => onChangeText(e.currentTarget.value)}
        style={layoutStyle(style)}
      />
    ),
  };
});
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }) => <div>{children}</div> }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('@/reminder/scheduler', () => ({ syncReminders: jest.fn(async () => {}) }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  const router = { back: jest.fn(), push: jest.fn(), navigate: jest.fn(), setParams: jest.fn() };
  return {
    router,
    useRouter: () => router,
    useLocalSearchParams: jest.fn(),
    useFocusEffect: (callback) => useEffect(callback, [callback]),
  };
});

const CELEBRATION = 'Chúc mừng! Bạn đã đạt mục tiêu này';
const RESERVE_SWITCH = 'Tự trừ phần cần góp tháng này khỏi hạn mức ngày';
const SELECT_DATE = 'Hạn mục tiêu, chưa chọn';
const SAVE_GOAL = 'Lưu mục tiêu';
const GOAL_NAME = 'Tên mục tiêu';
const GOALS_ENTRY = 'Mục tiêu tiết kiệm';
const CANCEL = 'Huỷ mục tiêu';
const SCREEN_WIDTH = 360;
const ACTIVE_GROUP = 'Đang thực hiện';
const FINISHED_GROUP = 'Đã hoàn thành & Đã huỷ';

let dom;
let createRoot;
let container;
let root;
let db;
let screenKey;

beforeAll(() => {
  dom = new JSDOM();
  globalThis.document = dom.window.document;
  ({ createRoot } = jest.requireActual('react-dom/client'));
});

afterAll(() => {
  dom.window.close();
  delete globalThis.document;
});

function setDate(date) {
  jest.setSystemTime(new Date(`${date}T09:00:00+07:00`));
}

beforeEach(async () => {
  jest.clearAllMocks();
  db = await makeTestDb();
  await initStorage(db);
  jest.useFakeTimers();
  setDate('2026-11-21');
  screenKey = 0;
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

async function show(Screen, params = {}) {
  useLocalSearchParams.mockReturnValue(params);
  router.push.mockClear();
  const key = ++screenKey;
  await act(async () => root.render(<Screen key={key} />));
}

const buttons = (scope = container) => [...scope.querySelectorAll('button')];
function button(label, scope = container) {
  const match = buttons(scope).find((node) => node.getAttribute('aria-label') === label);
  if (!match) throw new Error(`Không tìm thấy nút "${label}"`);
  return match;
}
const dialog = () => container.querySelector('[role="dialog"]');
const press = (label, scope) => act(async () => button(label, scope).click());
const findText = (text, scope = container) => [...scope.querySelectorAll('span')].find((node) => node.textContent === text);
const hasStatus = (label, scope = container) => scope.querySelector(`[aria-label="Trạng thái: ${label}"]`) !== null;
const goals = () => db.getAllAsync('SELECT * FROM savings_goals ORDER BY rowid');
const contributions = () => db.getAllAsync('SELECT * FROM goal_contributions ORDER BY rowid');
const input = (label, scope = container) => scope.querySelector(`input[aria-label="${label}"]`);

async function typeText(label, value, scope) {
  const field = input(label, scope);
  await act(async () => {
    field.value = value;
    field.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
}

async function typeAmount(keys, scope) {
  for (const key of keys) await press(key, scope);
}

async function chooseDate(day, monthsAhead = 0) {
  await press(SELECT_DATE);
  for (let i = 0; i < monthsAhead; i += 1) await press('Tháng sau', dialog());
  await press(`Ngày ${day}`, dialog());
}

async function openCreate(entry = '+ Thêm') {
  await show(GoalsRoute);
  await press(entry);
  expect(router.push).toHaveBeenLastCalledWith('/goals/form');
  await show(GoalFormRoute);
}

async function createGoal(name, keys, { day, monthsAhead, reserve = false } = {}) {
  await openCreate();
  await typeText(GOAL_NAME, name);
  await typeAmount(keys);
  if (day !== undefined) await chooseDate(day, monthsAhead);
  if (reserve) await press(RESERVE_SWITCH);
  await press(SAVE_GOAL);
  const goal = (await goals()).find((row) => row.name === name);
  expect(goal).toBeDefined();
  return goal;
}

function card(name, scope = container) {
  const match = buttons(scope).find((node) => node.getAttribute('aria-label')?.startsWith(`${name}, `));
  if (!match) throw new Error(`Không tìm thấy thẻ "${name}"`);
  return match;
}

async function openGoal(goal) {
  await show(GoalsRoute);
  await act(async () => card(goal.name).click());
  const route = { pathname: '/goals/[id]', params: { id: goal.id } };
  expect(router.push).toHaveBeenLastCalledWith(route);
  await show(GoalDetailRoute, route.params);
}

async function openContribution(action, keys) {
  await press(action);
  await typeAmount(keys, dialog());
}

async function contribute(action, keys) {
  await openContribution(action, keys);
  await press('Xác nhận', dialog());
  expect(dialog()).toBeNull();
}

async function writeBudget() {
  await setBudget(createMonthlyBudget({ amount: 3_000_000, source: 'MANUAL' }, new Date()));
}

async function expectAllowance(amount) {
  await show(HomeScreen);
  expect(findText('Hôm nay còn được tiêu')?.nextElementSibling?.textContent).toBe(amount);
  await show(BudgetScreen);
  expect(findText(`Từ hôm nay đến hết tháng, mỗi ngày bạn được tiêu khoảng ${amount}.`)).toBeDefined();
}

async function openCancel() {
  await press(CANCEL);
  expect(findText('Huỷ mục tiêu này?', dialog())).toBeDefined();
}

test('Ngân sách mở danh sách trống, hai nút thêm đều mở form', async () => {
  await show(BudgetScreen);
  const labels = buttons().map((node) => node.getAttribute('aria-label'));
  expect(labels[labels.indexOf('Khoản định kỳ') + 1]).toBe(GOALS_ENTRY);
  await press(GOALS_ENTRY);
  expect(router.push).toHaveBeenLastCalledWith('/goals');
  await show(GoalsRoute);
  expect(findText(GOALS_ENTRY)).toBeDefined();
  expect(findText('Chưa có mục tiêu tiết kiệm nào')).toBeDefined();
  expect(findText('Tổng đã tiết kiệm')).toBeUndefined();
  await press('+ Tạo mục tiêu đầu tiên');
  await press('+ Thêm');
  expect(router.push.mock.calls).toEqual([['/goals/form'], ['/goals/form']]);
});

test('AC1: tên sau trim dài 1–40, số tiền tối thiểu 10.000đ, chưa có hạn thì không dành sẵn', async () => {
  await openCreate();
  expect(findText('Tạo mục tiêu mới')).toBeDefined();
  expect(button(SAVE_GOAL).disabled).toBe(true);
  await typeText(GOAL_NAME, ' A ');
  await typeAmount(['9', '9', '9', '9']);
  expect(findText('Số tiền tối thiểu 10.000đ')).toBeDefined();
  expect(button(SAVE_GOAL).disabled).toBe(true);
  await typeAmount(['Xoá lùi', 'Xoá lùi', 'Xoá lùi', 'Xoá lùi', '1', '0', 'Ba số không']);
  expect(button(SAVE_GOAL).disabled).toBe(false);
  await typeText(GOAL_NAME, '   ');
  expect(button(SAVE_GOAL).disabled).toBe(true);
  await typeText(GOAL_NAME, 'Á'.repeat(41));
  expect(findText('Tên mục tiêu tối đa 40 ký tự')).toBeDefined();
  expect(button(SAVE_GOAL).disabled).toBe(true);
  await press(SAVE_GOAL);
  expect(await goals()).toEqual([]);
  await typeText(GOAL_NAME, ' A ');
  expect(button(RESERVE_SWITCH).disabled).toBe(true);
  expect(button(RESERVE_SWITCH).getAttribute('aria-checked')).toBe('false');
  await press(SAVE_GOAL);
  expect(await goals()).toEqual([expect.objectContaining({
    name: 'A', target_amount: 10_000, status: 'ACTIVE', target_date: null, reserve_monthly: 0,
  })]);
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('AC1: gõ từ 99.999.999đ lên 999.999.999đ, chặn phím vượt trần, lưu tên 40 ký tự', async () => {
  await openCreate();
  const name = 'Á'.repeat(40);
  await typeText(GOAL_NAME, name);
  await typeAmount(Array(8).fill('9'));
  expect(findText('99.999.999đ')).toBeDefined();
  await press('9');
  expect(findText('999.999.999đ')).toBeDefined();
  expect(findText('Số tiền tối đa 999.999.999đ')).toBeUndefined();
  await press('9');
  expect(findText('Số tiền tối đa 999.999.999đ')).toBeDefined();
  expect(findText('999.999.999đ')).toBeDefined();
  expect(await goals()).toEqual([]);
  await press(SAVE_GOAL);
  expect(await goals()).toEqual([expect.objectContaining({ name, target_amount: 999_999_999, status: 'ACTIVE' })]);
});

test('AC1: hôm qua và hôm nay bị khoá, ngày mai bật dành sẵn, bỏ hạn tắt công tắc', async () => {
  await openCreate();
  await typeText(GOAL_NAME, 'Quỹ dự phòng');
  await typeAmount(['2', '0', 'Ba số không']);
  await press(SELECT_DATE);
  expect(button('Ngày 20', dialog()).disabled).toBe(true);
  expect(button('Ngày 21', dialog()).disabled).toBe(true);
  await press('Ngày 21', dialog());
  expect(dialog()).not.toBeNull();
  expect(button('Ngày 22', dialog()).disabled).toBe(false);
  await press('Ngày 22', dialog());
  expect(button('Hạn mục tiêu 22/11/2026')).toBeDefined();
  await press(RESERVE_SWITCH);
  expect(button(RESERVE_SWITCH).getAttribute('aria-checked')).toBe('true');
  await press('Bỏ hạn');
  expect(button(RESERVE_SWITCH).disabled).toBe(true);
  expect(button(RESERVE_SWITCH).getAttribute('aria-checked')).toBe('false');
  await chooseDate(23);
  expect(button(RESERVE_SWITCH).getAttribute('aria-checked')).toBe('false');
  await press(RESERVE_SWITCH);
  await press(SAVE_GOAL);
  expect(await goals()).toEqual([expect.objectContaining({
    target_amount: 20_000, target_date: '2026-11-23', reserve_monthly: 1, status: 'ACTIVE',
  })]);
});

test('Hồi quy AC1: hạn đã chọn trở thành hôm nay khi form mở qua nửa đêm', async () => {
  await openCreate();
  await typeText(GOAL_NAME, 'Hạn ngày mai');
  await typeAmount(['1', '0', 'Ba số không']);
  await chooseDate(22);
  expect(button(SAVE_GOAL).disabled).toBe(false);

  setDate('2026-11-22');
  await act(async () => AppState.emit('active'));
  await press(SAVE_GOAL);
  expect(await goals()).toEqual([]);
  const hasDateError = [...container.querySelectorAll('span')].some((node) => /sau hôm nay|ngày trong tương lai/i.test(node.textContent));
  expect({ saveDisabled: button(SAVE_GOAL).disabled, hasDateError }).not.toEqual({
    saveDisabled: false, hasDateError: false,
  });
});

test('AC2 / G1: còn 2.000.000đ trong 3 tháng, chi tiết hiện 667.000đ/tháng', async () => {
  const goal = await createGoal('Máy tính', ['3', 'Ba số không', 'Ba số không'], { day: 25, monthsAhead: 2 });
  await openGoal(goal);
  expect(hasStatus('Đang thực hiện')).toBe(true);
  expect(button('Rút bớt').disabled).toBe(true);
  await contribute('Góp thêm', ['1', 'Ba số không', 'Ba số không']);
  expect(findText('Cần góp 667.000đ/tháng để kịp hạn 25/01/2027')).toBeDefined();
  expect(findText('/ 3.000.000đ (33%)')).toBeDefined();
  expect(button('Rút bớt').disabled).toBe(false);
});

test('AC3: góp 300.000đ vừa đạt đích, lưu mốc chúc mừng và giảm hạn mức trên hai màn hình', async () => {
  await writeBudget();
  const goal = await createGoal('Laptop', ['1', 'Ba số không', 'Ba số không']);
  await openGoal(goal);
  await contribute('Góp thêm', ['7', '0', '0', 'Ba số không']);
  await expectAllowance('230.000đ');
  await openGoal(goal);
  await openContribution('Góp thêm', ['3', '0', '0', 'Ba số không']);
  expect(findText('Góp vào mục tiêu', dialog())).toBeDefined();
  expect(findText('Hiện có: 700.000đ', dialog())).toBeDefined();
  await typeText('Ghi chú', '  Tiền làm thêm  ', dialog());
  await press('Xác nhận', dialog());
  expect(findText(CELEBRATION)).toBeDefined();
  expect(hasStatus('Đã đạt')).toBe(true);
  expect(findText('/ 1.000.000đ (100%)')).toBeDefined();
  const newest = findText('+300.000đ · Góp vào');
  const older = findText('+700.000đ · Góp vào');
  expect(older).toBeDefined();
  expect(newest.compareDocumentPosition(older)).toBe(dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
  expect(findText('Tiền làm thêm')).toBeDefined();
  expect((await goals())[0]).toMatchObject({ status: 'ACHIEVED', last_celebrated_at: new Date().toISOString() });
  expect(await contributions()).toEqual([
    expect.objectContaining({ amount: 700_000, goal_id: goal.id, direction: 'DEPOSIT' }),
    expect.objectContaining({ amount: 300_000, goal_id: goal.id, direction: 'DEPOSIT', note: 'Tiền làm thêm' }),
  ]);
  await expectAllowance('200.000đ');
});

test('AC4 / G2: rút 200.000đ khôi phục quỹ, đạt lại sau 10 ngày không chúc mừng, sau 31 ngày có', async () => {
  await writeBudget();
  const goal = await createGoal('Xe đạp', ['1', 'Ba số không', 'Ba số không']);
  await openGoal(goal);
  await contribute('Góp thêm', ['1', 'Ba số không', 'Ba số không']);
  expect(findText(CELEBRATION)).toBeDefined();
  const celebratedAt = (await goals())[0].last_celebrated_at;
  await expectAllowance('200.000đ');

  await openGoal(goal);
  await contribute('Rút bớt', ['2', '0', '0', 'Ba số không']);
  expect(hasStatus('Đang thực hiện')).toBe(true);
  expect(findText('−200.000đ · Rút ra')).toBeDefined();
  expect(findText(CELEBRATION)).toBeUndefined();
  expect((await goals())[0]).toMatchObject({ status: 'ACTIVE', last_celebrated_at: celebratedAt });
  await expectAllowance('220.000đ');

  setDate('2026-12-01');
  await openGoal(goal);
  await contribute('Góp thêm', ['2', '0', '0', 'Ba số không']);
  expect(hasStatus('Đã đạt')).toBe(true);
  expect(findText(CELEBRATION)).toBeUndefined();
  expect((await goals())[0]).toMatchObject({ status: 'ACHIEVED', last_celebrated_at: celebratedAt });
  await contribute('Rút bớt', ['1', '0', '0', 'Ba số không']);

  setDate('2026-12-22');
  await openGoal(goal);
  await contribute('Góp thêm', ['1', '0', '0', 'Ba số không']);
  expect(hasStatus('Đã đạt')).toBe(true);
  expect(findText(CELEBRATION)).toBeDefined();
  expect((await goals())[0].last_celebrated_at).toBe(new Date().toISOString());
});

test('AC5 / G3: rút quá 500.000đ báo đúng lỗi, rút hợp lệ bấm xác nhận hai lần chỉ ghi một lần', async () => {
  const goal = await createGoal('Quỹ y tế', ['1', 'Ba số không', 'Ba số không']);
  await openGoal(goal);
  await contribute('Góp thêm', ['5', '0', '0', 'Ba số không']);
  await openContribution('Rút bớt', ['6', '0', '0', 'Ba số không']);
  expect(findText('Rút từ mục tiêu', dialog())).toBeDefined();
  expect(findText('Mục tiêu chỉ có 500.000đ', dialog())).toBeDefined();
  expect(button('Xác nhận', dialog()).disabled).toBe(true);
  await press('Xác nhận', dialog());
  expect(await contributions()).toHaveLength(1);

  // 600.000 → 60.000, đủ dư cho cả hai lần bấm nếu khoá không hoạt động.
  await press('Xoá lùi', dialog());
  expect(findText('Mục tiêu chỉ có 500.000đ', dialog())).toBeUndefined();
  expect(button('Xác nhận', dialog()).disabled).toBe(false);
  await act(async () => {
    const confirm = button('Xác nhận', dialog());
    confirm.click();
    confirm.click();
  });
  expect(await contributions()).toEqual([
    expect.objectContaining({ direction: 'DEPOSIT', amount: 500_000 }),
    expect.objectContaining({ direction: 'WITHDRAW', amount: 60_000 }),
  ]);
  expect(findText('/ 1.000.000đ (44%)')).toBeDefined();
});

test('AC6 / G4: dành sẵn 400.000đ, góp 150.000đ rồi 250.000đ không giảm hạn mức lần nữa', async () => {
  await writeBudget();
  await expectAllowance('300.000đ');
  const goal = await createGoal('Học phí', ['8', '0', '0', 'Ba số không'], {
    day: 25, monthsAhead: 1, reserve: true,
  });
  await expectAllowance('260.000đ');
  await openGoal(goal);
  await contribute('Góp thêm', ['1', '5', '0', 'Ba số không']);
  expect(findText('/ 800.000đ (19%)')).toBeDefined();
  // Quỹ giảm 400.000đ = đã góp 150.000đ + phần dành sẵn còn 250.000đ.
  await expectAllowance('260.000đ');
  await openGoal(goal);
  await contribute('Góp thêm', ['2', '5', '0', 'Ba số không']);
  expect(findText('/ 800.000đ (50%)')).toBeDefined();
  expect((await goals())[0]).toMatchObject({ status: 'ACTIVE', reserve_monthly: 1 });
  expect((await contributions()).map((row) => row.amount)).toEqual([150_000, 250_000]);
  await expectAllowance('260.000đ');
});

test('AC7: hủy bị lỗi thì rollback, xác nhận lại hoàn 500.000đ và bỏ dành sẵn trên cả hai màn hình', async () => {
  await writeBudget();
  const goal = await createGoal('Tiền nhà', ['1', '2', 'Ba số không', '0', '0'], {
    day: 25, monthsAhead: 1, reserve: true,
  });
  await openGoal(goal);
  await contribute('Góp thêm', ['5', '0', '0', 'Ba số không']);
  await expectAllowance('240.000đ');
  await openGoal(goal);
  await openCancel();
  expect(findText('Số tiền đã góp (500.000đ) sẽ được tính trả lại vào quỹ chi tiêu.', dialog())).toBeDefined();
  await press('Giữ lại', dialog());
  expect((await goals())[0].status).toBe('ACTIVE');
  expect(await contributions()).toHaveLength(1);

  // Ép bước cập nhật trạng thái thất bại sau khi đã chèn tiền hoàn trong cùng giao dịch.
  await db.execAsync(`
    CREATE TRIGGER qa_fail_cancel BEFORE UPDATE OF status ON savings_goals
    WHEN NEW.status = 'CANCELLED'
    BEGIN SELECT RAISE(ABORT, 'qa_fail_cancel'); END;
  `);
  await openCancel();
  await press(CANCEL, dialog());
  expect(findText('Chưa lưu được. Thử lại.')).toBeDefined();
  expect((await goals())[0]).toMatchObject({ status: 'ACTIVE', reserve_monthly: 1 });
  expect(await contributions()).toHaveLength(1);

  await db.execAsync('DROP TRIGGER qa_fail_cancel');
  await openCancel();
  await press(CANCEL, dialog());
  expect((await goals())[0]).toMatchObject({ status: 'CANCELLED', reserve_monthly: 0 });
  expect(await contributions()).toEqual([
    expect.objectContaining({ direction: 'DEPOSIT', amount: 500_000 }),
    expect.objectContaining({
      direction: 'WITHDRAW', amount: 500_000, goal_id: goal.id, date: '2026-11-21', note: 'Hoàn trả khi huỷ mục tiêu',
    }),
  ]);
  expect(hasStatus('Đã huỷ')).toBe(true);
  expect(button('Góp thêm').disabled).toBe(true);
  expect(button('Rút bớt').disabled).toBe(true);
  expect(buttons().some((node) => node.getAttribute('aria-label') === CANCEL)).toBe(false);
  await expectAllowance('300.000đ');
});

test('AC7: tiền góp tháng trước được hoàn vào quỹ tháng huỷ trên cả hai màn hình', async () => {
  const goal = await createGoal('Tiền dự phòng', ['1', 'Ba số không', 'Ba số không']);
  await openGoal(goal);
  await contribute('Góp thêm', ['5', '0', '0', 'Ba số không']);
  setDate('2026-12-22');
  await writeBudget();
  await expectAllowance('300.000đ');
  await openGoal(goal);
  await openCancel();
  await press(CANCEL, dialog());
  expect((await goals())[0].status).toBe('CANCELLED');
  expect((await contributions())[1]).toMatchObject({ direction: 'WITHDRAW', amount: 500_000, date: '2026-12-22' });
  await expectAllowance('350.000đ');
});

test('Hồi quy AC7: huỷ được mục tiêu có tổng hai lần góp vượt trần của một giao dịch', async () => {
  const goal = await createGoal('Tiền tích luỹ', Array(9).fill('9'));
  await openGoal(goal);
  await contribute('Góp thêm', Array(9).fill('9'));
  await contribute('Góp thêm', ['1']);
  expect(await contributions()).toEqual([
    expect.objectContaining({ direction: 'DEPOSIT', amount: 999_999_999 }),
    expect.objectContaining({ direction: 'DEPOSIT', amount: 1 }),
  ]);
  await openCancel();
  expect(findText('Số tiền đã góp (1.000.000.000đ) sẽ được tính trả lại vào quỹ chi tiêu.', dialog())).toBeDefined();
  await press(CANCEL, dialog());
  const refunded = (await contributions()).filter((row) => row.direction === 'WITHDRAW');
  expect({
    status: (await goals())[0].status,
    refund: refunded.reduce((total, row) => total + row.amount, 0),
  }).toEqual({ status: 'CANCELLED', refund: 1_000_000_000 });
});

test('Danh sách nhóm đúng bốn chip, chi tiết mục tiêu quá hạn có lời nhắc', async () => {
  const achieved = await createGoal('Đã đủ tiền', ['1', '0', 'Ba số không']);
  await openGoal(achieved);
  await contribute('Góp thêm', ['1', '0', 'Ba số không']);
  const cancelled = await createGoal('Đã bỏ', ['2', '0', 'Ba số không']);
  await openGoal(cancelled);
  await openCancel();
  await press(CANCEL, dialog());
  await createGoal('Đang góp', ['3', '0', 'Ba số không']);
  const late = await createGoal('Quá hạn', ['4', '0', 'Ba số không'], { day: 22 });
  setDate('2026-11-23');
  await show(GoalsRoute);
  const headings = [...container.querySelectorAll('[role="heading"]')];
  expect(headings.map((node) => node.textContent)).toEqual([GOALS_ENTRY, ACTIVE_GROUP, FINISHED_GROUP]);
  expect(hasStatus('Đang thực hiện', card('Đang góp', headings[1].parentElement))).toBe(true);
  expect(hasStatus('Chậm tiến độ', card('Quá hạn', headings[1].parentElement))).toBe(true);
  expect(hasStatus('Đã đạt', card('Đã đủ tiền', headings[2].parentElement))).toBe(true);
  expect(hasStatus('Đã huỷ', card('Đã bỏ', headings[2].parentElement))).toBe(true);
  expect(findText('Tổng đã tiết kiệm').nextElementSibling.textContent).toBe('10.000đ');
  expect(findText('2 mục tiêu đang chạy')).toBeDefined();
  await openGoal(late);
  expect(hasStatus('Chậm tiến độ')).toBe(true);
  expect(findText('Đang chậm tiến độ — cần tăng mức góp lên 40.000đ/tháng')).toBeDefined();
});

test('Chi tiết chậm tiến độ khi chưa quá hạn nhưng đã góp dưới nhịp', async () => {
  const goal = await createGoal('Quỹ học tập', ['3', 'Ba số không', 'Ba số không'], { day: 25, monthsAhead: 2 });
  await openGoal(goal);
  await contribute('Góp thêm', ['1', '0', '0', 'Ba số không']);
  setDate('2026-12-26');
  await openGoal(goal);
  expect(hasStatus('Chậm tiến độ')).toBe(true);
  expect(findText('Đang chậm tiến độ — cần tăng mức góp lên 1.450.000đ/tháng')).toBeDefined();
});

function minHeight(node) {
  return Math.max(parseFloat(node.style.height) || 0, parseFloat(node.style.minHeight) || 0);
}

// JSDOM không đo native layout. Dùng style thực tế của component và chiều rộng 360 dp
// trong đặc tả để tính hàng flex, hoặc đọc trực tiếp kích thước tối thiểu.
test('Vùng chạm thêm, sửa, đóng, nhập tiền và xác nhận đạt tối thiểu 48 × 48 dp', async () => {
  await show(GoalsRoute);
  const add = button('+ Thêm');
  expect(minHeight(add)).toBeGreaterThanOrEqual(48);
  expect(parseFloat(add.style.minWidth)).toBeGreaterThanOrEqual(48);
  expect(minHeight(button('Quay lại'))).toBeGreaterThanOrEqual(48);
  expect(parseFloat(button('Quay lại').style.width)).toBeGreaterThanOrEqual(48);

  await show(BudgetScreen);
  expect(minHeight(button(GOALS_ENTRY))).toBeGreaterThanOrEqual(48);
  await openCreate();
  expect(minHeight(input(GOAL_NAME))).toBeGreaterThanOrEqual(48);
  expect(minHeight(button(SELECT_DATE))).toBeGreaterThanOrEqual(48);
  expect(minHeight(button(RESERVE_SWITCH))).toBeGreaterThanOrEqual(48);
  expect(minHeight(button(SAVE_GOAL))).toBeGreaterThanOrEqual(48);
  expect(parseFloat(button(SAVE_GOAL).style.minWidth)).toBeGreaterThanOrEqual(48);

  const goal = await createGoal('Xe máy', ['1', '0', 'Ba số không']);
  await show(GoalsRoute);
  expect(minHeight(card(goal.name))).toBeGreaterThanOrEqual(48);
  await openGoal(goal);
  for (const label of ['Sửa', 'Góp thêm', 'Rút bớt', CANCEL]) {
    const control = button(label);
    expect(minHeight(control)).toBeGreaterThanOrEqual(48);
    expect(parseFloat(control.style.minWidth)).toBeGreaterThanOrEqual(48);
  }
  await press('Góp thêm');
  const keypadKey = button('1', dialog());
  const keypadRow = keypadKey.parentElement;
  const usableWidth = SCREEN_WIDTH - 2 * parseFloat(keypadRow.parentElement.parentElement.style.paddingLeft);
  expect(minHeight(keypadKey)).toBeGreaterThanOrEqual(48);
  expect((usableWidth - 2 * parseFloat(keypadRow.style.columnGap)) / 3).toBeGreaterThanOrEqual(48);
  expect(minHeight(input('Ghi chú', dialog()))).toBeGreaterThanOrEqual(48);
  expect(minHeight(button('Xác nhận', dialog()))).toBeGreaterThanOrEqual(48);
  expect(parseFloat(button('Xác nhận', dialog()).style.minWidth)).toBeGreaterThanOrEqual(48);
  const close = buttons(dialog()).find((node) => node.getAttribute('aria-label') === 'Đóng' && node.style.width);
  expect(minHeight(close)).toBeGreaterThanOrEqual(48);
  expect(parseFloat(close.style.width)).toBeGreaterThanOrEqual(48);
});

test('Hồi quy M10: mở lịch chọn hạn trên màn 360 dp, từng ngày phải có vùng chạm 48 × 48 dp', async () => {
  await openCreate();
  await press(SELECT_DATE);
  const day = button('Ngày 22', dialog());
  const week = day.parentElement;
  const sheet = week.parentElement;
  const columns = week.children.length;
  const usableWidth = SCREEN_WIDTH - parseFloat(sheet.style.paddingLeft) - parseFloat(sheet.style.paddingRight);
  const flexWidth = day.style.flexGrow === '1' && week.style.flexDirection === 'row' ? usableWidth / columns : 0;
  const dimensions = {
    width: Math.floor(Math.max(flexWidth, parseFloat(day.style.width) || 0, parseFloat(day.style.minWidth) || 0)),
    height: minHeight(day),
  };
  const undersized = Object.entries(dimensions).filter(([, value]) => !(value >= 48));
  expect(undersized).toEqual([]);
});

test('Không có mã màu hex viết cứng hoặc emoji trong src/screens và src/components', () => {
  const violations = [];
  const literalPattern = /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})\b|\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3/iu;
  for (const dir of ['src/screens', 'src/components']) {
    const folder = join(process.cwd(), dir);
    for (const file of readdirSync(folder, { recursive: true }).filter((name) => /\.[jt]sx?$/.test(name))) {
      const lines = readFileSync(join(folder, file), 'utf8').split(/\r?\n/);
      lines.forEach((line, index) => {
        if (literalPattern.test(line)) violations.push(`${dir}/${file}:${index + 1}: ${line.trim()}`);
      });
    }
  }
  expect(violations).toEqual([]);
});
