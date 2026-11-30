import { JSDOM } from 'jsdom';
import { act } from 'react';
import RootLayout from '@/app/_layout';
import { createTransaction } from '@/logic/createTransaction';
import { AddExpenseScreen } from '@/screens/AddExpenseScreen';
import { HomeScreen } from '@/screens/HomeScreen';
import { ensureAppMeta } from '@/storage/appMeta';
import { getBudget } from '@/storage/budgets';
import { initStorage } from '@/storage/db';
import { openAppDb } from '@/storage/openAppDb';
import { getSettings } from '@/storage/settings';
import { listTransactions, saveTransaction } from '@/storage/transactions';
import { colors } from '@/theme/colors';

// React và các màn hình chạy thực. Mock host views và điều hướng native để kiểm tra logic trong Jest.
jest.mock('react-native', () => ({
  AccessibilityInfo: { setAccessibilityFocus: jest.fn() },
  findNodeHandle: jest.fn(),
  AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
  PanResponder: {
    create: jest.fn(({ onMoveShouldSetPanResponder, onPanResponderRelease }) => ({
      panHandlers: {
        onMoveShouldSetResponder: onMoveShouldSetPanResponder,
        onResponderRelease: onPanResponderRelease,
      },
    })),
  },
  StyleSheet: { create: (styles) => styles },
  View: jest.fn(({
    children, ref, accessible, focusable, accessibilityLabel, accessibilityState,
    onMoveShouldSetResponder, onResponderRelease, style,
  }) => {
    const { borderBottomColor, borderBottomWidth } = Array.isArray(style) ? Object.assign({}, ...style) : (style ?? {});
    return (
      <div
        ref={ref}
        aria-label={accessibilityLabel}
        data-accessible={accessible}
        tabIndex={focusable ? 0 : undefined}
        data-selected={accessibilityState?.selected}
        data-underline-color={borderBottomColor}
        data-underline-width={borderBottomWidth}
        data-swipe-header={onMoveShouldSetResponder && onResponderRelease ? 'true' : undefined}
      >
        {children}
      </div>
    );
  }),
  ScrollView: ({ children }) => <div>{children}</div>,
  Text: ({ children }) => <span>{children}</span>,
  Pressable: ({ onPress, disabled, accessibilityLabel, accessibilityState, children }) => (
    <button onClick={onPress} disabled={disabled} aria-label={accessibilityLabel} aria-pressed={accessibilityState?.selected}>
      {children}
    </button>
  ),
  TextInput: ({ accessibilityLabel, placeholder, value, onChangeText, onFocus, onBlur }) => (
    <input
      aria-label={accessibilityLabel}
      placeholder={placeholder}
      value={value}
      onInput={(event) => onChangeText(event.currentTarget.value)}
      onChange={() => {}}
      onFocus={onFocus}
      onBlur={onBlur}
    />
  ),
  Modal: ({ visible, children }) => visible ? <div role="dialog">{children}</div> : null,
  FlatList: ({ data, renderItem, keyExtractor, ListHeaderComponent }) => (
    <div>
      {ListHeaderComponent}
      {data.map((item) => <div key={keyExtractor(item)}>{renderItem({ item })}</div>)}
    </div>
  ),
}));

jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }) => <div>{children}</div> }));

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  const router = { back: jest.fn(), dismissTo: jest.fn(), push: jest.fn(), setParams: jest.fn() };
  const Stack = () => {
    const { HomeScreen: Home } = jest.requireActual('@/screens/HomeScreen');
    return <Home />;
  };
  Stack.Screen = () => null;
  return {
    Stack,
    useRouter: () => router,
    useLocalSearchParams: jest.fn(() => ({})),
    useFocusEffect: (callback) => useEffect(callback, [callback]),
    usePreventRemove: jest.fn(),
  };
});

jest.mock('expo-crypto', () => ({ randomUUID: () => 'test-id' }));
jest.mock('@/storage/appMeta', () => ({ ensureAppMeta: jest.fn() }));
jest.mock('@/storage/budgets', () => ({ getBudget: jest.fn() }));
jest.mock('@/storage/db', () => ({ initStorage: jest.fn() }));
jest.mock('@/storage/openAppDb', () => ({ openAppDb: jest.fn() }));
jest.mock('@/reminder/scheduler', () => ({
  syncReminders: jest.fn().mockResolvedValue(undefined),
  subscribeReminderTap: jest.fn(() => () => {}),
}));
jest.mock('@/storage/settings', () => ({ getSettings: jest.fn() }));
jest.mock('@/storage/transactions', () => ({
  countAllTransactions: jest.fn().mockResolvedValue(0),
  listTransactions: jest.fn(),
  saveTransaction: jest.fn(),
}));

const { AccessibilityInfo, AppState, findNodeHandle, PanResponder, View } = jest.requireMock('react-native');
const { useRouter, useLocalSearchParams, usePreventRemove } = jest.requireMock('expo-router');
const router = useRouter();
const releaseRemoval = jest.fn();
let dom;
let createRoot;
let container;
let root;

beforeAll(() => {
  // Giữ preset native của Jest Expo. React DOM chỉ cần DOM trong suite này.
  dom = new JSDOM();
  globalThis.document = dom.window.document;
  ({ createRoot } = jest.requireActual('react-dom/client'));
});

afterAll(() => {
  dom.window.close();
  delete globalThis.document;
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 10, 20, 9));
  findNodeHandle.mockReset().mockReturnValue(41);
  router.back.mockReset();
  usePreventRemove.mockReturnValue(releaseRemoval);
  useLocalSearchParams.mockReturnValue({});
  getBudget.mockReset().mockResolvedValue(null);
  listTransactions.mockReset().mockResolvedValue([]);
  saveTransaction.mockReset().mockResolvedValue(undefined);
  openAppDb.mockReset().mockResolvedValue({});
  getSettings.mockReset().mockResolvedValue({ onboardingDoneAt: '2026-11-01T02:00:00.000Z' });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  jest.useRealTimers();
});

function button(label) {
  const match = [...container.querySelectorAll('button')].find((element) => element.getAttribute('aria-label') === label);
  if (!match) throw new Error(`Không tìm thấy nút ${label}`);
  return match;
}

async function press(...labels) {
  for (const label of labels) {
    await act(async () => button(label).click());
  }
}

async function typeNote(input, text) {
  await act(async () => {
    input.value = text;
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
}

function simulateRouterBack() {
  const closed = jest.fn();
  router.back.mockImplementation(() => {
    const [prevented, onRemove] = usePreventRemove.mock.lastCall;
    if (prevented) onRemove({ repeat: closed });
    else closed();
  });
  return closed;
}

async function dragHeader(move, release = move) {
  const header = container.querySelector('[data-swipe-header=true]');
  expect(header?.contains(button('Đóng'))).toBe(true);
  expect(header.textContent).toContain('Ghi khoản chi');
  const [props] = View.mock.calls.findLast(([viewProps]) => viewProps.onMoveShouldSetResponder);
  const granted = props.onMoveShouldSetResponder({}, move);
  if (granted) await act(async () => props.onResponderRelease({}, release));
  return granted;
}

test('AC1–AC4: mặc định 0đ, sáu chip, phím 000, lỗi trần hiển thị đúng ba giây', async () => {
  await act(async () => root.render(<AddExpenseScreen />));
  expect(container.textContent).toContain('Ghi khoản chi');
  expect(container.textContent).toContain('0đ');
  expect(button('Lưu khoản chi').disabled).toBe(true);
  expect(button('Ăn uống').getAttribute('aria-pressed')).toBe('true');
  for (const category of ['Di chuyển', 'Nhà trọ & Điện nước', 'Học tập & Tài liệu', 'Mua sắm & Sinh hoạt', 'Khác']) {
    expect(button(category).getAttribute('aria-pressed')).toBe('false');
  }
  expect(container.textContent).not.toContain('Số tiền tối đa');

  await press('3', '5', 'Ba số không');
  expect(container.textContent).toContain('35.000đ');
  expect(button('Lưu khoản chi').disabled).toBe(false);
  await press(...Array(5).fill('Xoá lùi'), ...Array(8).fill('9'), '1');
  expect(container.textContent).toContain('Số tiền tối đa 99.999.999đ');
  await act(async () => jest.advanceTimersByTime(2999));
  expect(container.textContent).toContain('Số tiền tối đa 99.999.999đ');
  await act(async () => jest.advanceTimersByTime(1));
  expect(container.textContent).not.toContain('Số tiền tối đa');
  expect(container.textContent).toContain('99.999.999đ');
});

test('AC1/B3: yêu cầu focus truy cập trên đúng ô số tiền và đổi gạch chân khi ghi chú focus/blur', async () => {
  await act(async () => root.render(<AddExpenseScreen />));
  const amount = container.querySelector('[aria-label="Số tiền 0đ"]');
  expect(amount.getAttribute('data-accessible')).toBe('true');
  expect(amount.tabIndex).toBe(0);
  expect(amount.getAttribute('data-selected')).toBe('true');
  expect(Number(amount.getAttribute('data-underline-width'))).toBeGreaterThan(0);
  expect(amount.getAttribute('data-underline-color')).toBe(colors.primary);
  expect(findNodeHandle).toHaveBeenCalledWith(amount);
  expect(AccessibilityInfo.setAccessibilityFocus).toHaveBeenCalledWith(41);
  expect(button('Ba số không')).toBeTruthy();

  const note = container.querySelector('input');
  await act(async () => note.focus());
  expect(amount.getAttribute('data-selected')).toBe('false');
  expect(amount.getAttribute('data-underline-color')).toBe(colors.border);
  expect(container.querySelector('[aria-label="Ba số không"]')).toBeNull();
  await act(async () => note.blur());
  expect(amount.getAttribute('data-selected')).toBe('true');
  expect(amount.getAttribute('data-underline-color')).toBe(colors.primary);
  expect(button('Ba số không')).toBeTruthy();
  expect(AccessibilityInfo.setAccessibilityFocus).toHaveBeenCalledTimes(1);
});

test('AC1/B3: vẫn giữ trạng thái nhập ban đầu khi native không trả handle', async () => {
  findNodeHandle.mockReturnValue(null);
  await act(async () => root.render(<AddExpenseScreen />));
  expect(findNodeHandle).toHaveBeenCalledTimes(1);
  expect(AccessibilityInfo.setAccessibilityFocus).not.toHaveBeenCalled();
  expect(container.querySelector('[aria-label="Số tiền 0đ"]').getAttribute('data-selected')).toBe('true');
});

test('AC5: ghi chú hiện bộ đếm từ 80, dán 150 giữ 100 và tạm ẩn bàn phím số khi focus', async () => {
  await act(async () => root.render(<AddExpenseScreen />));
  const input = container.querySelector('input');
  expect(input.placeholder).toBe('Ghi chú nhanh (không bắt buộc)…');
  await act(async () => input.focus());
  expect(container.textContent).not.toContain('000');
  await typeNote(input, 'ế'.repeat(79));
  expect(container.textContent).not.toContain('/100');
  await typeNote(input, 'ế'.repeat(80));
  expect(container.textContent).toContain('80/100');
  await typeNote(input, 'ế'.repeat(150));
  expect(container.textContent).toContain('100/100');
  expect(input.value).toBe('ế'.repeat(100));
  await act(async () => input.blur());
  expect(button('Ba số không')).toBeTruthy();
});

test('AC6/AC7/Review Focus 1: hai lệnh Lưu cùng lượt chỉ ghi một lần, ngày lấy khi bấm', async () => {
  jest.setSystemTime(new Date(2026, 10, 30, 23, 59, 59));
  let completeSave;
  saveTransaction.mockImplementationOnce(() => new Promise((resolve) => { completeSave = resolve; }));
  await act(async () => root.render(<AddExpenseScreen />));
  await press('3', '5', 'Ba số không');
  const atSave = new Date(2026, 11, 1, 0, 0, 1);
  jest.setSystemTime(atSave);

  const save = button('Lưu khoản chi');
  await act(async () => {
    save.click();
    save.click();
  });
  expect(saveTransaction).toHaveBeenCalledTimes(1);
  expect(saveTransaction).toHaveBeenCalledWith(expect.objectContaining({
    amount: 35_000, type: 'EXPENSE', categoryId: 'an_uong', date: '2026-12-01',
    createdAt: atSave.toISOString(), updatedAt: atSave.toISOString(),
  }));
  expect(save.disabled).toBe(true);
  expect(router.dismissTo).not.toHaveBeenCalled();
  await act(async () => completeSave());
  expect(releaseRemoval).toHaveBeenCalledTimes(1);
  expect(router.dismissTo).toHaveBeenCalledWith({ pathname: '/', params: { saved: '1' } });
  expect(save.disabled).toBe(true);
});

test('AC12: X yêu cầu back, chặn khi có số tiền và chỉ lặp hành động sau khi chọn Bỏ', async () => {
  await act(async () => root.render(<AddExpenseScreen />));
  expect(usePreventRemove.mock.lastCall[0]).toBe(false);
  await press('Đóng');
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(container.querySelector('[role=dialog]')).toBeNull();

  await press('5', 'Đóng');
  const [prevented, onRemove] = usePreventRemove.mock.lastCall;
  expect(prevented).toBe(true);
  expect(router.back).toHaveBeenCalledTimes(2);
  const repeat = jest.fn();
  await act(async () => onRemove({ repeat }));
  expect(container.textContent).toContain('Bỏ khoản đang nhập?');
  await press('Tiếp tục nhập');
  expect(repeat).not.toHaveBeenCalled();
  expect(container.textContent).toContain('5đ');
  await act(async () => onRemove({ repeat }));
  await press('Bỏ');
  expect(repeat).toHaveBeenCalledTimes(1);
  expect(usePreventRemove.mock.lastCall[0]).toBe(false);
});

test('AC12/B2: vuốt trên header đóng khi 0đ; bỏ qua cử chỉ ngắn và cử chỉ theo hướng khác', async () => {
  const closed = simulateRouterBack();
  await act(async () => root.render(<AddExpenseScreen />));
  expect(await dragHeader({ dx: 0, dy: 10 })).toBe(false);
  expect(await dragHeader({ dx: 65, dy: 30 })).toBe(false);
  expect(await dragHeader({ dx: 0, dy: -80 })).toBe(false);
  expect(await dragHeader({ dx: 4, dy: 14 }, { dx: 5, dy: 60 })).toBe(true);
  expect(await dragHeader({ dx: 4, dy: 14 }, { dx: 75, dy: 75 })).toBe(true);
  expect(router.back).not.toHaveBeenCalled();
  expect(closed).not.toHaveBeenCalled();

  expect(await dragHeader({ dx: 4, dy: 14 }, { dx: 5, dy: 61 })).toBe(true);
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(closed).toHaveBeenCalledTimes(1);
  expect(container.querySelector('[role=dialog]')).toBeNull();
});

test('AC12/B2: vuốt sau khi nhập tiền giữ bản nháp khi Tiếp tục và chạy lại back khi Bỏ', async () => {
  const closed = simulateRouterBack();
  const movement = { dx: 3, dy: 15 };
  const release = { dx: 5, dy: 80 };
  await act(async () => root.render(<AddExpenseScreen />));
  await press('5');
  await dragHeader(movement, release);
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(container.textContent).toContain('Bỏ khoản đang nhập?');
  expect(closed).not.toHaveBeenCalled();
  await press('Tiếp tục nhập');
  expect(container.querySelector('[role=dialog]')).toBeNull();
  expect(container.querySelector('[aria-label="Số tiền 5đ"]')).not.toBeNull();
  expect(closed).not.toHaveBeenCalled();

  await dragHeader(movement, release);
  await press('Bỏ');
  expect(router.back).toHaveBeenCalledTimes(2);
  expect(closed).toHaveBeenCalledTimes(1);
  expect(usePreventRemove.mock.lastCall[0]).toBe(false);
  expect(PanResponder.create).toHaveBeenCalledTimes(1);
  expect(saveTransaction).not.toHaveBeenCalled();
});

test('AC12/B2: vuốt khi đang lưu không đóng sheet hoặc hiện xác nhận bỏ', async () => {
  const closed = simulateRouterBack();
  let completeSave;
  saveTransaction.mockImplementationOnce(() => new Promise((resolve) => { completeSave = resolve; }));
  await act(async () => root.render(<AddExpenseScreen />));
  await press('5', 'Lưu khoản chi');
  expect(button('Lưu khoản chi').disabled).toBe(true);
  await dragHeader({ dx: 0, dy: 15 }, { dx: 0, dy: 80 });
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(closed).not.toHaveBeenCalled();
  expect(container.querySelector('[role=dialog]')).toBeNull();
  expect(router.dismissTo).not.toHaveBeenCalled();

  await act(async () => completeSave());
  expect(releaseRemoval).toHaveBeenCalledTimes(1);
  expect(router.dismissTo).toHaveBeenCalledWith({ pathname: '/', params: { saved: '1' } });
});

test('AC13: lỗi ghi giữ nguyên số, hiện Snackbar và mở khoá để thử lại', async () => {
  saveTransaction.mockRejectedValueOnce(new Error('Lỗi thử ghi'));
  await act(async () => root.render(<AddExpenseScreen />));
  await press('1', '2', 'Ba số không', 'Lưu khoản chi');
  expect(container.textContent).toContain('12.000đ');
  expect(container.textContent).toContain('Chưa lưu được. Thử lại.');
  expect(button('Lưu khoản chi').disabled).toBe(false);
  expect(router.dismissTo).not.toHaveBeenCalled();
  await press('Lưu khoản chi');
  expect(saveTransaction).toHaveBeenCalledTimes(2);
  expect(router.dismissTo).toHaveBeenCalledTimes(1);
});

test('AC10/AC16/AC17: DB mở lỗi, rời Splash tới Home lỗi và quay lại Home trống sau Thử lại', async () => {
  let rejectOpen;
  const db = {};
  openAppDb.mockImplementationOnce(() => new Promise((_, reject) => { rejectOpen = reject; }));
  openAppDb.mockResolvedValueOnce(db);
  // Stack mock hiện Home để thử đúng BootstrapContext do RootLayout cung cấp.
  await act(async () => root.render(<RootLayout />));
  expect(container.textContent).toContain('Ví Khéo');
  expect(container.textContent).toContain('Biết hôm nay còn được tiêu bao nhiêu');
  expect(container.querySelector('button')).toBeNull();
  await act(async () => rejectOpen(new Error('Lỗi mở DB')));
  expect(container.textContent).toContain('Không tải được dữ liệu. Thử mở lại app.');
  expect(initStorage).not.toHaveBeenCalled();
  await press('Thử lại');
  expect(openAppDb).toHaveBeenCalledTimes(2);
  expect(initStorage).toHaveBeenCalledWith(db);
  expect(ensureAppMeta).toHaveBeenCalledWith('2026-11-20');
  expect(container.textContent).toContain('Chưa có khoản chi nào hôm nay');
  await press('+ Ghi khoản chi');
  expect(router.push).toHaveBeenCalledWith('/add');
});

test('AC6/AC15/AC17: Home tiêu thụ saved=1, thử đọc lại và làm mới vào nửa đêm/khi active', async () => {
  jest.setSystemTime(new Date(2026, 10, 30, 23, 59, 59));
  listTransactions.mockRejectedValueOnce(new Error('Lỗi đọc DB'));
  useLocalSearchParams.mockReturnValueOnce({ saved: '1' });
  await act(async () => root.render(<HomeScreen />));
  expect(container.textContent).toContain('Không tải được dữ liệu. Thử mở lại app.');
  expect(container.textContent).toContain('Đã lưu');
  expect(router.setParams).toHaveBeenCalledWith({ saved: undefined });
  await press('Thử lại');
  expect(listTransactions).toHaveBeenLastCalledWith('2026-11-01', '2026-11-30');
  expect(container.textContent).toContain('Thứ Hai, 30/11');
  expect(container.textContent).toContain('Chưa có khoản chi nào hôm nay');

  await act(async () => jest.advanceTimersByTime(2000));
  expect(listTransactions).toHaveBeenLastCalledWith('2026-12-01', '2026-12-31');
  expect(container.textContent).toContain('Thứ Ba, 01/12');
  await act(async () => jest.advanceTimersByTime(6000));
  expect(container.textContent).not.toContain('Đã lưu');

  jest.setSystemTime(new Date(2026, 11, 2, 0, 0, 1));
  const [event, onAppStateChange] = AppState.addEventListener.mock.lastCall;
  expect(event).toBe('change');
  await act(async () => onAppStateChange('active'));
  expect(listTransactions).toHaveBeenCalledTimes(4);
  expect(listTransactions).toHaveBeenLastCalledWith('2026-12-01', '2026-12-31');
  expect(container.textContent).toContain('Thứ Tư, 02/12');
});

test('AC15/EC-02: ngày mới trên Home không đi kèm giao dịch ngày cũ khi DB còn đang đọc', async () => {
  const oldDay = new Date(2026, 10, 30, 23, 59, 59);
  const oldExpense = createTransaction({ type: 'EXPENSE', amount: 12_000, note: 'Bữa tối hôm qua' }, oldDay);
  jest.setSystemTime(oldDay);
  let finishRead;
  listTransactions.mockResolvedValueOnce([oldExpense]);
  listTransactions.mockImplementationOnce(() => new Promise((resolve) => { finishRead = resolve; }));
  await act(async () => root.render(<HomeScreen />));
  expect(container.textContent).toContain('Bữa tối hôm qua');

  jest.setSystemTime(new Date(2026, 11, 1, 0, 0, 1));
  const [, onAppStateChange] = AppState.addEventListener.mock.lastCall;
  await act(async () => onAppStateChange('active'));
  expect(listTransactions).toHaveBeenLastCalledWith('2026-12-01', '2026-12-31');
  const whileReading = container.textContent;
  await act(async () => finishRead([]));
  expect(container.textContent).toContain('Chưa có khoản chi nào hôm nay');

  expect(whileReading).toContain('Thứ Ba, 01/12');
  expect(whileReading).not.toContain('Bữa tối hôm qua');
  expect(whileReading).not.toContain('−12.000đ');
});

test('AC15/EC-02: truy vấn muộn của ngày cũ không thay kết quả mới đã hiển thị', async () => {
  const oldDay = new Date(2026, 10, 30, 23, 59, 59);
  const newDay = new Date(2026, 11, 1, 0, 0, 1);
  const oldExpense = createTransaction({ type: 'EXPENSE', amount: 12_000, note: 'Bữa tối hôm qua' }, oldDay);
  const newExpense = createTransaction({ type: 'EXPENSE', amount: 5_000, note: 'Khoản ngày mới' }, newDay);
  let finishOldRead;
  listTransactions.mockImplementationOnce(() => new Promise((resolve) => { finishOldRead = resolve; }));
  listTransactions.mockResolvedValueOnce([newExpense]);
  jest.setSystemTime(oldDay);
  await act(async () => root.render(<HomeScreen />));
  expect(listTransactions).toHaveBeenLastCalledWith('2026-11-01', '2026-11-30');

  jest.setSystemTime(newDay);
  const [, onAppStateChange] = AppState.addEventListener.mock.lastCall;
  await act(async () => onAppStateChange('active'));
  expect(listTransactions).toHaveBeenLastCalledWith('2026-12-01', '2026-12-31');
  expect(container.textContent).toContain('Khoản ngày mới');
  await act(async () => finishOldRead([oldExpense]));
  expect(container.textContent).toContain('Thứ Ba, 01/12');
  expect(container.textContent).toContain('Khoản ngày mới');
  expect(container.textContent).toContain('−5.000đ');
  expect(container.textContent).not.toContain('Bữa tối hôm qua');
  expect(container.textContent).not.toContain('−12.000đ');
});
