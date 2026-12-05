import { JSDOM } from 'jsdom';
import { act } from 'react';
import { useRouter } from 'expo-router';
import GroupRoute from '@/app/groups/[id]';
import GroupFormRoute from '@/app/groups/form';
import GroupListRoute from '@/app/groups/index';
import SettleRoute from '@/app/groups/settle';
import SettingsRoute from '@/app/settings';
import { useTodayTransactions } from '@/hooks/useTodayTransactions';
import { computePercentShares, validateExactShares } from '@/logic/splitGroup';
import { setBudget } from '@/storage/budgets';
import { initStorage } from '@/storage/db';
import { addSharedExpense, createSplitGroup, getSplitGroupDetail, listSplitGroups } from '@/storage/splitGroups';
import { listTransactions } from '@/storage/transactions';
import { makeTestDb } from './helpers/sqljsDb';

// Thay phần native bằng DOM. Màn hình, hook, migration và các thao tác SQLite đều chạy thật.
jest.mock('react-native', () => {
  const domStyle = (style) => {
    const flat = Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
    const { height, minHeight, width, minWidth, position, top, right, bottom, left, alignSelf, flex } = flat;
    return { height, minHeight, width, minWidth, position, top, right, bottom, left, alignSelf, flex };
  };
  return {
    AppState: { addEventListener: () => ({ remove() {} }) },
    Linking: { openSettings: jest.fn() },
    StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
    View: ({ accessibilityLabel, children, ref, style }) => (
      <div ref={ref} aria-label={accessibilityLabel} style={domStyle(style)}>{children}</div>
    ),
    Text: ({ accessibilityRole, children }) => (
      <span role={accessibilityRole === 'header' ? 'heading' : accessibilityRole}>{children}</span>
    ),
    ScrollView: ({ children }) => <div>{children}</div>,
    TextInput: ({ accessibilityLabel, editable, value, onChangeText, style }) => (
      <input aria-label={accessibilityLabel} disabled={editable === false} value={value} onChange={() => {}}
        onInput={(event) => onChangeText(event.currentTarget.value)} style={domStyle(style)} />
    ),
    Pressable: ({ accessibilityLabel, accessibilityRole, accessibilityState, children, disabled, onPress, style }) => (
      <button aria-label={accessibilityLabel} role={accessibilityRole} disabled={disabled}
        aria-disabled={accessibilityState?.disabled} aria-checked={accessibilityState?.checked}
        aria-selected={accessibilityState?.selected} aria-expanded={accessibilityState?.expanded}
        onClick={onPress} style={domStyle(typeof style === 'function' ? style({ pressed: false }) : style)}>
        {children}
      </button>
    ),
    Modal: ({ visible, children }) => visible ? <div role="dialog">{children}</div> : null,
  };
});
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }) => <div>{children}</div> }));
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: () => null,
  Path: () => null,
  Circle: () => null,
  Line: () => null,
  Rect: () => null,
  Polyline: () => null,
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.0.0' } } }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('@/reminder/scheduler', () => ({ getReminderPermissionStatus: async () => 'undetermined' }));

jest.mock('expo-router', () => {
  const { createContext, useContext, useEffect, useState } = jest.requireActual('react');
  const RouteContext = createContext();
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  const asRoute = (target) => typeof target === 'string' ? { pathname: target, params: {} } : target;

  function TestRouter({ initial, screens }) {
    const [routes, setRoutes] = useState([asRoute(initial)]);
    router.push.mockImplementation((target) => setRoutes((current) => [...current, asRoute(target)]));
    router.replace.mockImplementation((target) => setRoutes((current) => [...current.slice(0, -1), asRoute(target)]));
    router.back.mockImplementation(() => setRoutes((current) => current.slice(0, -1)));
    const { pathname, params } = routes.at(-1);
    const Screen = screens[pathname];
    if (!Screen) throw new Error(`Thiếu màn hình kiểm thử cho ${pathname}`);
    return <RouteContext.Provider value={params}><Screen key={pathname} /></RouteContext.Provider>;
  }
  return {
    TestRouter,
    useRouter: () => router,
    useLocalSearchParams: () => useContext(RouteContext),
    useFocusEffect: (callback) => useEffect(callback, [callback]),
  };
});

const { TestRouter } = jest.requireMock('expo-router');
const router = useRouter();
const today = '2026-11-20';
const mine = 'Ghi phần của tôi vào chi tiêu cá nhân';
const mismatch = 'ERR_SPLIT_SUM_MISMATCH';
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
  db = await makeTestDb();
  await initStorage(db);
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 10, 20, 12));
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  jest.useRealTimers();
  db.close();
});

function AllowanceProbe() {
  const state = useTodayTransactions(today);
  return <output>{state.status === 'ok' ? JSON.stringify({
    remainingToday: state.allowance.remainingToday,
    totalExpense: state.totalExpense,
  }) : state.status}</output>;
}

const screens = {
  '/settings': SettingsRoute,
  '/groups': GroupListRoute,
  '/groups/form': GroupFormRoute,
  '/groups/[id]': GroupRoute,
  '/groups/settle': SettleRoute,
  '/allowance': AllowanceProbe,
};
const detailRoute = (id) => ({ pathname: '/groups/[id]', params: { id } });
const mount = (initial) => act(async () => root.render(<TestRouter key={typeof initial === 'string' ? initial : initial.pathname}
  initial={initial} screens={screens} />));
const labelOf = (node) => node.getAttribute('aria-label') ?? node.textContent;
const control = (label) => [...container.querySelectorAll('button')].find((node) => labelOf(node) === label);
const field = (label) => [...container.querySelectorAll('input')].find((node) => labelOf(node) === label);
const text = (value) => [...container.querySelectorAll('span')].find((node) => node.textContent === value);
const alert = () => container.querySelector('[role="alert"]')?.textContent;
const dialog = () => container.querySelector('[role="dialog"]');
const personal = () => listTransactions(today, today);
const remaining = () => JSON.parse(container.querySelector('output').textContent);
const total = (values) => values.reduce((sum, value) => sum + value, 0);

async function press(...labels) {
  for (const label of labels) {
    const node = control(label);
    expect(node?.disabled).toBe(false);
    await act(async () => node.click());
  }
}

async function pressTwice(label) {
  const node = control(label);
  expect(node?.disabled).toBe(false);
  await act(async () => {
    node.click();
    // Gửi lần thứ hai trước khi React kịp render trạng thái disabled.
    expect(node.disabled).toBe(false);
    node.click();
  });
}

async function type(label, value) {
  const input = field(label);
  expect(input?.disabled).toBe(false);
  await act(async () => {
    input.value = value;
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
}

async function groupWith(name, names = ['Tôi', 'Minh', 'An']) {
  const { group, members } = await createSplitGroup({
    name,
    members: names.map((displayName, index) => ({ displayName, isMe: index === 0 })),
  });
  return { id: group.id, ids: Object.fromEntries(members.map((m) => [m.displayName, m.id])) };
}

async function openExpense(firstDigit) {
  await press('+ Ghi khoản chung', firstDigit, '0', '0', 'Ba số không');
}

function expectShares(detail, expected) {
  const names = new Map(detail.members.map((m) => [m.id, m.displayName]));
  const [expense] = detail.expenses;
  const shares = detail.shares.filter((s) => s.expenseId === expense.id);
  expect(Object.fromEntries(shares.map((s) => [names.get(s.memberId), s.shareAmount]))).toEqual(expected);
  expect(total(shares.map((s) => s.shareAmount))).toBe(expense.amount);
}

function expectBalances(detail, expected) {
  expect(Object.fromEntries(detail.balances.map((b) => [b.displayName, b.balance]))).toEqual(expected);
  expect(total(detail.balances.map((b) => b.balance))).toBe(0);
}

test('AC1: từ Cài đặt mở nhóm trống, tạo nhóm 2 người, chỉ có một Tôi, chống bấm Lưu đúp', async () => {
  await mount('/settings');
  const headings = [...container.querySelectorAll('[role="heading"]')];
  expect(headings.map((node) => node.textContent)).toEqual([
    'Cài đặt', 'Nhắc nhở', 'Hiển thị & Ngân sách', 'Về dữ liệu', 'Tiện ích mở rộng', 'Khác',
  ]);
  const extensionHeading = headings.find((node) => node.textContent === 'Tiện ích mở rộng');
  expect([...extensionHeading.nextElementSibling.querySelectorAll('button')].map(labelOf)).toEqual(['Ví của tôi', 'Chia tiền nhóm', 'Vay mượn bạn bè']);
  const otherHeading = headings.find((node) => node.textContent === 'Khác');
  expect([...otherHeading.nextElementSibling.querySelectorAll('button')].map(labelOf)).toEqual([
    'Thông tin dùng thử', 'Quyền riêng tư', 'Giới thiệu', 'Sao lưu & khôi phục', 'Xoá toàn bộ dữ liệu',
  ]);
  await press('Chia tiền nhóm');
  expect(router.push).toHaveBeenLastCalledWith('/groups');
  expect(text('Chưa có nhóm chia tiền nào')).toBeDefined();
  await press('+ Tạo nhóm đầu tiên');
  expect(router.push).toHaveBeenLastCalledWith('/groups/form');
  expect(text('Tạo nhóm mới')).toBeDefined();
  expect(text('Tôi (Bạn)')).toBeDefined();
  expect(control('Xoá Tôi')).toBeUndefined();
  await type('Tên nhóm', '  Phòng trọ 302  ');
  expect(control('Lưu nhóm').disabled).toBe(true);
  await type('Tên thành viên', '   ');
  expect(control('+ Thêm thành viên').disabled).toBe(true);
  await type('Tên thành viên', '  Minh  ');
  await press('+ Thêm thành viên', 'Xoá Minh');
  expect(control('Lưu nhóm').disabled).toBe(true);
  await type('Tên thành viên', 'Minh');
  await press('+ Thêm thành viên');
  await type('Tên nhóm', '   ');
  expect(control('Lưu nhóm').disabled).toBe(true);
  expect(await listSplitGroups()).toEqual([]);
  await type('Tên nhóm', 'Phòng trọ 302');
  await pressTwice('Lưu nhóm');

  const groups = await listSplitGroups();
  expect(groups).toHaveLength(1);
  const [{ group, members }] = groups;
  expect(group).toMatchObject({ name: 'Phòng trọ 302', status: 'ACTIVE' });
  expect(router.replace).toHaveBeenCalledTimes(1);
  expect(router.replace).toHaveBeenCalledWith(detailRoute(group.id));
  expect(members.map(({ displayName, isMe }) => ({ displayName, isMe }))).toEqual([
    { displayName: 'Tôi', isMe: true }, { displayName: 'Minh', isMe: false },
  ]);
  expect(text('Số dư thành viên')).toBeDefined();
});

test('AC1: lưu được 20 thành viên, chặn người thứ 21 và dữ liệu thiếu hoặc thừa isMe', async () => {
  await mount('/groups/form');
  await type('Tên nhóm', 'Nhóm đông');
  for (let index = 2; index <= 20; index += 1) {
    await type('Tên thành viên', `Bạn ${index}`);
    await press('+ Thêm thành viên');
  }
  expect(text('Thành viên (20/20)')).toBeDefined();
  expect(control('+ Thêm thành viên').disabled).toBe(true);
  expect(field('Tên thành viên').disabled).toBe(true);
  await press('Lưu nhóm');
  const [saved] = await listSplitGroups();
  expect(saved.members).toHaveLength(20);
  expect(saved.members.filter((member) => member.isMe).map((member) => member.displayName)).toEqual(['Tôi']);

  const guest = { displayName: 'Bạn', isMe: false };
  const me = { displayName: 'Tôi', isMe: true };
  for (const members of [[me], [me, ...Array(20).fill(guest)], [guest, guest], [me, me], [me, { ...guest, displayName: ' ' }]]) {
    await expect(createSplitGroup({ name: 'Nhóm sai', members })).rejects.toMatchObject({ code: 'ERR_GROUP_INVALID' });
  }
  await expect(createSplitGroup({ name: ' ', members: [me, guest] })).rejects.toMatchObject({ code: 'ERR_GROUP_INVALID' });
  expect(await listSplitGroups()).toHaveLength(1);
});

test('AC2 / BR-80 / EC-19: Minh trả 100.000đ, khoản chia đều lưu 34.000đ / 33.000đ / 33.000đ', async () => {
  const { id, ids } = await groupWith('Phòng 302');
  await mount(detailRoute(id));
  await openExpense('1');
  expect(control('Người trả: Tôi').getAttribute('aria-selected')).toBe('true');
  await press('Người trả: Minh');
  expect(control('Chia đều').getAttribute('aria-selected')).toBe('true');
  expect(control('Minh').textContent).toContain('34.000đ');
  expect(control('Tôi').textContent).toContain('33.000đ');
  expect(control('An').textContent).toContain('33.000đ');
  await press('Lưu khoản chung');

  const detail = await getSplitGroupDetail(id);
  expect(detail.expenses).toEqual([expect.objectContaining({
    amount: 100_000, payerMemberId: ids.Minh, splitMethod: 'EQUAL', date: today,
  })]);
  expectShares(detail, { Minh: 34_000, Tôi: 33_000, An: 33_000 });
  expect(text('Minh trả 100.000đ · 20/11/2026')).toBeDefined();
});

test.each([
  ['Số cụ thể', 'Số tiền', ['33000', '33000', '33000'], 'Tổng các phần phải bằng số tiền khoản chung.'],
  ['Phần trăm', 'Phần trăm', ['33', '33', '33'], 'Tổng phần trăm phải bằng 100%.'],
])('AC3 / BR-81: %s lệch tổng báo lỗi và nút Lưu bị vô hiệu', async (method, fieldPrefix, values, message) => {
  const names = ['Tôi', 'Minh', 'An'];
  const { id, ids } = await groupWith('Nhóm chia', names);
  await mount(detailRoute(id));
  await openExpense('1');
  await press(method);
  for (const [index, name] of names.entries()) await type(`${fieldPrefix} của ${name}`, values[index]);
  expect(alert()).toBe(message);
  const save = control('Lưu khoản chung');
  expect(save.disabled).toBe(true);
  await act(async () => save.click());
  expect((await getSplitGroupDetail(id)).expenses).toEqual([]);
  expect(await personal()).toEqual([]);

  const entries = names.map((name, index) => ({
    memberId: ids[name], shareAmount: 33_000, percent: Number(values[index]),
  }));
  const error = method === 'Số cụ thể'
    ? validateExactShares(100_000, entries)
    : computePercentShares(100_000, entries, ids.Minh);
  expect(error).toEqual({ ok: false, code: mismatch, message });
  await expect(addSharedExpense({
    groupId: id, payerMemberId: ids.Minh, amount: 100_000, date: today,
    splitMethod: method === 'Số cụ thể' ? 'EXACT' : 'PERCENT', shares: entries, recordMyExpense: true,
  })).rejects.toMatchObject({ code: mismatch });

  await type(`${fieldPrefix} của Minh`, method === 'Số cụ thể' ? '34000' : '34');
  expect(alert()).toBeUndefined();
  expect(control('Lưu khoản chung').disabled).toBe(false);
});

test('AC3 / BR-81: chia 33,33 / 33,33 / 33,34%, phần dư làm tròn dồn cho Minh trả tiền', async () => {
  const { id, ids } = await groupWith('Tỷ lệ');
  await mount(detailRoute(id));
  await openExpense('1');
  await press('Người trả: Minh', 'Phần trăm');
  await type('Phần trăm của Tôi', '33,34');
  await type('Phần trăm của Minh', '33,33');
  await type('Phần trăm của An', '33,33');
  expect(text('34.000đ')).toBeDefined();
  await press('Lưu khoản chung');
  const detail = await getSplitGroupDetail(id);
  expect(detail.expenses).toEqual([expect.objectContaining({
    amount: 100_000, splitMethod: 'PERCENT', payerMemberId: ids.Minh,
  })]);
  expectShares(detail, { Tôi: 33_000, Minh: 34_000, An: 33_000 });
  expect(Object.fromEntries(detail.shares.map((s) => [s.memberId, s.percent]))).toEqual({
    [ids.Tôi]: 33.34, [ids.Minh]: 33.33, [ids.An]: 33.33,
  });
});

test('AC3 / BR-81: người trả có 0% vẫn nhận phần dư làm tròn và lưu được khoản chung', async () => {
  const { id, ids } = await groupWith('Tỷ lệ có người trả hộ');
  await mount(detailRoute(id));
  await press('+ Ghi khoản chung', '1', '0', '0', 'Ba số không', '1', 'Người trả: Minh', 'Phần trăm');
  await type('Phần trăm của Tôi', '50');
  await type('Phần trăm của Minh', '0');
  await type('Phần trăm của An', '50');
  expect(computePercentShares(1_000_001, [
    { memberId: ids.Tôi, percent: 50 }, { memberId: ids.Minh, percent: 0 }, { memberId: ids.An, percent: 50 },
  ], ids.Minh)).toMatchObject({ ok: true, shares: [
    { memberId: ids.Tôi, shareAmount: 500_000 }, { memberId: ids.Minh, shareAmount: 1 },
    { memberId: ids.An, shareAmount: 500_000 },
  ] });
  expect(alert()).toBeUndefined();
  await press('Lưu khoản chung');
  const detail = await getSplitGroupDetail(id);
  expect({ alert: alert(), savedExpenses: detail.expenses.length }).toEqual({ alert: undefined, savedExpenses: 1 });
  expectShares(detail, { Tôi: 500_000, Minh: 1, An: 500_000 });
});

test('AC3 / BR-81: tổng 100,009% trong sai số cho phép vẫn lưu các phần không âm', async () => {
  const { id, ids } = await groupWith('Tỷ lệ có sai số');
  await mount(detailRoute(id));
  await press('+ Ghi khoản chung', ...Array(8).fill('9'), 'Người trả: Minh', 'Phần trăm');
  await type('Phần trăm của Tôi', '50,004');
  await type('Phần trăm của Minh', '0,001');
  await type('Phần trăm của An', '50,004');
  expect(alert()).toBeUndefined();
  await press('Lưu khoản chung');

  const detail = await getSplitGroupDetail(id);
  const computed = computePercentShares(99_999_999, [
    { memberId: ids.Tôi, percent: 50.004 }, { memberId: ids.Minh, percent: 0.001 },
    { memberId: ids.An, percent: 50.004 },
  ], ids.Minh);
  expect(computed).toMatchObject({ ok: true, shares: expect.arrayContaining([
    expect.objectContaining({ memberId: ids.Minh, shareAmount: expect.any(Number) }),
  ]) });
  expect({
    alert: alert(),
    savedExpenses: detail.expenses.length,
    negativeShares: computed.shares.filter((share) => share.shareAmount < 0).map((share) => share.shareAmount),
  }).toEqual({ alert: undefined, savedExpenses: 1, negativeShares: [] });
  expect(total(detail.shares.map((s) => s.shareAmount))).toBe(99_999_999);
});

test('AC4 / BR-84: bấm Lưu khoản chung đúp chỉ ghi một phần cá nhân 100.000đ và trừ đúng hạn mức ngày', async () => {
  const { id, ids } = await groupWith('Bữa ăn', ['Minh', 'An', 'Vy']);
  const now = new Date().toISOString();
  await setBudget({ month: '2026-11', amount: 3_300_000, source: 'MANUAL', createdAt: now, updatedAt: now });
  await mount('/allowance');
  expect(remaining()).toEqual({ remainingToday: 300_000, totalExpense: 0 });

  await mount(detailRoute(id));
  await openExpense('3');
  await type('Ghi chú', 'Bữa ăn nhóm');
  expect(control(mine).getAttribute('aria-checked')).toBe('true');
  await pressTwice('Lưu khoản chung');
  expect(dialog()).toBeNull();
  expect(text('Đã ghi khoản chung')).toBeDefined();
  const detail = await getSplitGroupDetail(id);
  expect(detail.expenses).toEqual([expect.objectContaining({
    amount: 300_000, payerMemberId: ids.Minh, splitMethod: 'EQUAL',
  })]);
  expectShares(detail, { Minh: 100_000, An: 100_000, Vy: 100_000 });
  const transactionId = detail.expenses[0].myTransactionId;
  expect(await db.getAllAsync('SELECT id, source, amount FROM transactions')).toEqual([
    { id: transactionId, source: 'SPLIT', amount: 100_000 },
  ]);
  const transactions = await personal();
  expect(transactions).toEqual([expect.objectContaining({
    id: transactionId,
    type: 'EXPENSE', amount: 100_000, categoryId: 'khac', note: 'Bữa ăn nhóm', date: today,
  })]);
  await mount('/allowance');
  expect(remaining()).toEqual({ remainingToday: 200_000, totalExpense: 100_000 });
});

test.each(['tắt công tắc', 'phần của tôi bằng 0'])('AC4 / BR-84: %s vẫn lưu khoản chung và không ghi giao dịch cá nhân', async (mode) => {
  const { id, ids } = await groupWith('Khoản ngoài ngân sách');
  await mount(detailRoute(id));
  await openExpense('3');
  if (mode === 'tắt công tắc') {
    await press(mine);
    expect(control(mine).disabled).toBe(false);
  } else {
    await press('Tôi');
    expect(control(mine).disabled).toBe(true);
  }
  expect(control(mine).getAttribute('aria-checked')).toBe('false');
  await press('Lưu khoản chung');
  const detail = await getSplitGroupDetail(id);
  expect(detail.expenses).toEqual([expect.objectContaining({ amount: 300_000, myTransactionId: null })]);
  const myShare = detail.shares.find((s) => s.memberId === ids.Tôi)?.shareAmount ?? 0;
  expect(myShare).toBe(mode === 'tắt công tắc' ? 100_000 : 0);
  expect(await personal()).toEqual([]);
});

async function saveExactExpense(payer, values, amountKeys) {
  await press('+ Ghi khoản chung', ...amountKeys, `Người trả: ${payer}`, 'Số cụ thể');
  for (const [name, amount] of Object.entries(values)) await type(`Số tiền của ${name}`, String(amount));
  if (control(mine).getAttribute('aria-checked') === 'true') await press(mine);
  await press('Lưu khoản chung');
}

const suggestionLabels = () => [...container.querySelectorAll('button[aria-label^="Ghi nhận: "]')]
  .map((node) => labelOf(node).slice('Ghi nhận: '.length));

test('AC5 / BR-82–83: nhóm 4 người giữ tổng bằng 0, gợi ý ghép khoản lớn nhất và tính lại sau trả một phần', async () => {
  const { id } = await groupWith('Tiền phòng', ['Minh', 'Hưng', 'An', 'Vy']);
  await mount(detailRoute(id));
  await saveExactExpense('Hưng', { Minh: 85_000, An: 55_000, Hưng: 10_000 }, ['1', '5', '0', 'Ba số không']);
  await saveExactExpense('An', { Vy: 60_000 }, ['6', '0', 'Ba số không']);
  const before = await getSplitGroupDetail(id);
  expect(before.expenses).toHaveLength(2);
  expectBalances(before, { Minh: -85_000, Hưng: 140_000, An: 5_000, Vy: -60_000 });
  expect(text('−85.000đ')).toBeDefined();
  await press('Thanh toán');
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/groups/settle', params: { id } });
  expect(text('Gợi ý thanh toán')).toBeDefined();
  expect(suggestionLabels()).toEqual(['Minh trả Hưng 85.000đ', 'Vy trả Hưng 55.000đ', 'Vy trả An 5.000đ']);
  expect(suggestionLabels()).toHaveLength(before.members.length - 1);
  expect(text('Minh trả Hưng 85.000đ')).toBeDefined();

  await press('Ghi nhận: Vy trả Hưng 55.000đ', 'Xoá lùi', 'Xoá lùi', 'Xoá lùi', 'Xoá lùi', 'Ba số không');
  await press('Xác nhận thanh toán');
  const after = await getSplitGroupDetail(id);
  expect(after.settlements).toEqual([expect.objectContaining({ amount: 5_000 })]);
  expectBalances(after, { Minh: -85_000, Hưng: 135_000, An: 5_000, Vy: -55_000 });
  expect(suggestionLabels()).toEqual(['Minh trả Hưng 85.000đ', 'Vy trả Hưng 50.000đ', 'Vy trả An 5.000đ']);
  expect(await personal()).toEqual([]);
});

test('AC6 / BR-82: An trả Minh 100.000đ, khoá bấm đúp, giữ nguyên giao dịch cá nhân tới khi cân bằng', async () => {
  const { id, ids } = await groupWith('Bữa tối', ['Minh', 'An', 'Vy']);
  await mount(detailRoute(id));
  await openExpense('3');
  await press('Lưu khoản chung');
  const before = await personal();
  expect(before).toHaveLength(1);
  expectBalances(await getSplitGroupDetail(id), { Minh: 200_000, An: -100_000, Vy: -100_000 });
  await press('Thanh toán', 'Ghi nhận: An trả Minh 100.000đ');
  expect(text('An trả Minh')).toBeDefined();
  expect(text('Ngày 20/11/2026')).toBeDefined();
  await pressTwice('Xác nhận thanh toán');
  expect(dialog()).toBeNull();
  expect(text('Đã ghi nhận thanh toán')).toBeDefined();
  const after = await getSplitGroupDetail(id);
  expect(after.settlements).toEqual([expect.objectContaining({
    fromMemberId: ids.An, toMemberId: ids.Minh, amount: 100_000, date: today,
  })]);
  expectBalances(after, { Minh: 100_000, An: 0, Vy: -100_000 });
  expect(await personal()).toEqual(before);
  await press('Ghi nhận: Vy trả Minh 100.000đ', 'Xác nhận thanh toán');
  expectBalances(await getSplitGroupDetail(id), { Minh: 0, An: 0, Vy: 0 });
  expect(text('Mọi người đã thanh toán xong')).toBeDefined();
  expect(suggestionLabels()).toEqual([]);
  expect(await personal()).toEqual(before);
  await press('Quay lại');
  expect(text('An trả Minh 100.000đ')).toBeDefined();
  expect(container.querySelector('[aria-label="An: 0đ"]')).not.toBeNull();
});

test('M12: danh sách có đủ ba nhãn số dư, nhóm lưu trữ thu gọn và chi tiết ẩn nút ghi khoản', async () => {
  const { id: credit } = await groupWith('Nhóm được nhận');
  const { id: debt } = await groupWith('Nhóm cần trả');
  const { id: balanced } = await groupWith('Nhóm cân bằng');
  await mount('/groups');
  await press('Nhóm được nhận. Đã cân bằng');
  await openExpense('1');
  await press('Lưu khoản chung', 'Quay lại', 'Nhóm cần trả. Đã cân bằng');
  await openExpense('1');
  await press('Người trả: Minh', 'Lưu khoản chung', 'Quay lại');
  expect(control('Nhóm được nhận. Bạn được nhận +66.000đ')).toBeDefined();
  expect(control('Nhóm cần trả. Bạn cần trả −33.000đ')).toBeDefined();
  expect(control('Nhóm cân bằng. Đã cân bằng')).toBeDefined();
  await press('Nhóm cân bằng. Đã cân bằng', 'Lưu trữ nhóm');
  expect((await getSplitGroupDetail(balanced)).group.status).toBe('ARCHIVED');
  expect(control('+ Ghi khoản chung')).toBeUndefined();
  await press('Quay lại');
  const archive = control('Đã lưu trữ (1)');
  expect(archive.getAttribute('aria-expanded')).toBe('false');
  expectTouchTargets();
  expect(control('Nhóm cân bằng. Đã cân bằng')).toBeUndefined();
  expect([...container.querySelectorAll('button')].map(labelOf)).toEqual([
    'Quay lại', '+ Tạo nhóm', 'Nhóm cần trả. Bạn cần trả −33.000đ',
    'Nhóm được nhận. Bạn được nhận +66.000đ', 'Đã lưu trữ (1)',
  ]);
  await press('Đã lưu trữ (1)', 'Nhóm cân bằng. Đã cân bằng');
  expect(control('+ Ghi khoản chung')).toBeUndefined();
  await press('Mở lại nhóm');
  expect(control('+ Ghi khoản chung')).toBeDefined();
  expect((await getSplitGroupDetail(balanced)).group.status).toBe('ACTIVE');
  expect(router.push).toHaveBeenCalledWith(detailRoute(credit));
  expect(router.push).toHaveBeenCalledWith(detailRoute(debt));
});

function expectTouchTargets(compactLabels = []) {
  const px = (node, prop) => Number.parseFloat(node.style[prop]) || 0;
  const icons = ['Quay lại', 'Đóng'];
  const controls = [...container.querySelectorAll('button, input')];
  expect(controls.length).toBeGreaterThan(0);
  for (const node of controls) {
    if (node.style.position === 'absolute') {
      // Nền modal phủ toàn màn hình.
      expect([node.style.top, node.style.right, node.style.bottom, node.style.left]).toEqual(Array(4).fill('0px'));
    } else {
      const label = labelOf(node);
      const height = Math.max(px(node, 'height'), px(node, 'minHeight'));
      const width = Math.max(px(node, 'width'), px(node, 'minWidth'));
      // Chỉ đo được chiều rộng khai báo; các hàng kéo giãn hoặc chia flex cần kiểm trên máy.
      const mustDeclareWidth = icons.includes(label) || compactLabels.includes(label);
      expect({ label, heightBelow48: height < 48, widthBelow48: (mustDeclareWidth || width > 0) && width < 48 })
        .toEqual({ label, heightBelow48: false, widthBelow48: false });
    }
  }
}

test('M12: kích thước khai báo của vùng bấm 48×48 và hàng số dư cao tối thiểu 48', async () => {
  const { id } = await groupWith('Kiểm tra vùng bấm');
  await mount('/settings');
  expectTouchTargets();
  await press('Chia tiền nhóm');
  expectTouchTargets(['+ Tạo nhóm']);
  await press('+ Tạo nhóm');
  await type('Tên thành viên', 'An');
  await press('+ Thêm thành viên');
  expectTouchTargets(['+ Thêm thành viên', 'Xoá An']);
  await press('Quay lại', 'Kiểm tra vùng bấm. Đã cân bằng');
  expectTouchTargets(['Thanh toán']);
  for (const row of container.querySelectorAll('[aria-label$=": 0đ"]')) expect(row.style.minHeight).toBe('48px');
  expect(container.querySelectorAll('[aria-label$=": 0đ"]')).toHaveLength(3);
  await openExpense('3');
  expectTouchTargets(['Người trả: Tôi', 'Người trả: Minh', 'Người trả: An', 'Lưu khoản chung']);
  await press('Phần trăm');
  expectTouchTargets();
  await press('Chia đều', 'Lưu khoản chung', 'Thanh toán');
  expectTouchTargets(suggestionLabels().map((label) => `Ghi nhận: ${label}`));
  await press(`Ghi nhận: ${suggestionLabels()[0]}`);
  expectTouchTargets(['Xác nhận thanh toán']);
  expect(router.push).toHaveBeenCalledWith({ pathname: '/groups/settle', params: { id } });
  const close = control('Đóng');
  expect([close.style.width, close.style.height]).toEqual(['48px', '48px']);
});
