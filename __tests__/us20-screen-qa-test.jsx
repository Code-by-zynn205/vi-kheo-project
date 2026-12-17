import { JSDOM } from 'jsdom';
import { act, useState } from 'react';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { navigation, router } from 'expo-router';
import RootLayout from '@/app/_layout';
import AboutRoute from '@/app/about';
import DeleteAllDataRoute from '@/app/delete-all-data';
import PrivacyRoute from '@/app/privacy';
import SettingsRoute from '@/app/settings';
import { Button } from '@/components/Button';
import { SNACKBAR_DURATION_MS } from '@/components/Snackbar';
import { TextField } from '@/components/TextField';
import { BootstrapContext } from '@/hooks/BootstrapContext';
import { ensureAppMeta } from '@/storage/appMeta';
import { initStorage } from '@/storage/db';
import { openAppDb } from '@/storage/openAppDb';
import { updateSettings } from '@/storage/settings';
import { colors } from '@/theme/colors';
import { typography } from '@/theme/typography';
import { makeTestDb } from './helpers/sqljsDb';

// Dùng màn hình, bootstrap, scheduler và SQLite thật. Thay điểm tiếp xúc native bằng DOM và adapter thông báo.
jest.mock('react-native', () => {
  function domStyle(style) {
    const native = Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
    return {
      backgroundColor: native.backgroundColor,
      borderColor: native.borderColor,
      borderRadius: native.borderRadius,
      color: native.color,
      fontSize: native.fontSize,
      height: native.height,
      minHeight: native.minHeight,
      minWidth: native.minWidth,
      width: native.width,
    };
  }

  return {
    AppState: { addEventListener: () => ({ remove() {} }) },
    KeyboardAvoidingView: ({ children }) => <div>{children}</div>,
    Linking: { openSettings: jest.fn() },
    Modal: ({ visible, children }) => visible ? <div role="dialog">{children}</div> : null,
    Platform: { OS: 'android' },
    ScrollView: ({ children }) => <div data-scroll>{children}</div>,
    StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
    View: ({ accessibilityRole, children, style }) => (
      <div role={accessibilityRole} style={domStyle(style)}>{children}</div>
    ),
    Text: ({ accessibilityRole, children, style }) => (
      <span role={accessibilityRole === 'header' ? 'heading' : accessibilityRole} style={domStyle(style)}>
        {children}
      </span>
    ),
    Pressable: ({ accessibilityLabel, accessibilityRole, children, disabled, onPress, style }) => (
      <button
        aria-label={accessibilityLabel}
        role={accessibilityRole}
        disabled={disabled}
        onClick={onPress}
        style={domStyle(typeof style === 'function' ? style({ pressed: false }) : style)}
      >
        {children}
      </button>
    ),
    TextInput: ({
      accessibilityLabel, autoCapitalize, autoCorrect, editable, onBlur, onChangeText, onFocus, placeholder,
      placeholderTextColor, style, testID, value,
    }) => (
      <input
        aria-label={accessibilityLabel}
        autoCapitalize={autoCapitalize}
        autoCorrect={autoCorrect === undefined ? undefined : autoCorrect ? 'on' : 'off'}
        data-placeholder-color={placeholderTextColor}
        data-testid={testID}
        onBlur={onBlur}
        onChange={() => {}}
        onFocus={onFocus}
        onInput={(event) => { if (editable) onChangeText(event.currentTarget.value); }}
        placeholder={placeholder}
        readOnly={!editable}
        style={domStyle(style)}
        value={value}
      />
    ),
  };
});

jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }) => <div>{children}</div> }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '2.7.4' } } }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('@/storage/openAppDb', () => ({ openAppDb: jest.fn() }));
jest.mock('expo-notifications', () => ({
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove() {} })),
  cancelAllScheduledNotificationsAsync: jest.fn(),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  scheduleNotificationAsync: jest.fn(),
}));

jest.mock('expo-router', () => {
  const { useEffect, useLayoutEffect } = jest.requireActual('react');
  const navigation = {
    history: [],
    operations: [],
    onBlockedRemove: null,
    systemBack() {
      return remove(() => {
        if (navigation.history.length > 1) navigation.history.pop();
      });
    },
  };

  function remove(apply) {
    if (navigation.onBlockedRemove) {
      navigation.onBlockedRemove({ repeat: apply });
      return false;
    }
    apply();
    return true;
  }

  const router = {
    back: jest.fn(() => navigation.systemBack()),
    push: jest.fn((path) => navigation.history.push(path)),
    dismissAll: jest.fn(() => {
      navigation.operations.push(['dismissAll', Boolean(navigation.onBlockedRemove)]);
      remove(() => { navigation.history = navigation.history.slice(0, 1); });
    }),
    replace: jest.fn((path) => {
      navigation.operations.push(['replace', path, Boolean(navigation.onBlockedRemove)]);
      remove(() => { navigation.history = [...navigation.history.slice(0, -1), path]; });
    }),
  };

  function Stack({ children }) {
    const { useBootstrap } = jest.requireActual('@/hooks/BootstrapContext');
    const { retry } = useBootstrap();
    const routes = children.map((screen) => screen.props.name);
    return (
      <div data-routes={routes.join(',')}>
        <button aria-label="Khởi tạo lại trong kiểm thử" onClick={retry} />
      </div>
    );
  }
  Stack.Screen = () => null;

  return {
    Stack,
    navigation,
    router,
    useRouter: () => router,
    useLocalSearchParams: () => ({}),
    useFocusEffect: (callback) => useEffect(callback, [callback]),
    usePreventRemove: (enabled, callback) => {
      useLayoutEffect(() => {
        navigation.onBlockedRemove = enabled ? callback : null;
        return () => { navigation.onBlockedRemove = null; };
      }, [enabled, callback]);

      return () => {
        navigation.onBlockedRemove = null;
        navigation.operations.push(['disablePrevention']);
      };
    },
  };
});

const deleteTitle = 'Xoá toàn bộ dữ liệu';
const inputLabel = 'Gõ XOÁ để xác nhận';
const errorMessage = 'Chưa xoá được dữ liệu. Thử lại.';
const stamp = '2026-11-30T10:00:00.000Z';
const resetSettings = [{
  id: 1,
  reminder_enabled: 0,
  reminder_time: '21:00',
  week_starts_on: 'MONDAY',
  onboarding_done_at: null,
  reminder_invite_shown_at: null,
  budget_mode: 'DAILY_ALLOWANCE',
  theme_mode: 'SYSTEM',
  default_wallet_id: 'wallet_default',
  backup_reminder_snoozed_until: null,
}];

let dom;
let createRoot;
let container;
let root;
let db;
let retry;
let scheduled;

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
  Constants.expoConfig = { version: '2.7.4' };
  db = await makeTestDb();
  await initStorage(db);
  openAppDb.mockReset().mockResolvedValue(db);
  navigation.history = ['/', '/settings'];
  navigation.operations = [];
  retry = jest.fn(() => navigation.operations.push(['retry']));
  scheduled = ['nhac-cu-1', 'nhac-cu-2'];
  Notifications.cancelAllScheduledNotificationsAsync.mockReset().mockImplementation(async () => {
    scheduled.length = 0;
  });
  container = document.createElement('div');
  container.style.width = '360px';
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

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

async function render(element) {
  await act(async () => root.render(element));
}

async function renderDelete() {
  navigation.history.push('/delete-all-data');
  await render(
    <BootstrapContext.Provider value={{ status: 'ready', retry }}>
      <DeleteAllDataRoute />
    </BootstrapContext.Provider>,
  );
}

function button(label) {
  const match = container.querySelector(`button[aria-label="${label}"]`);
  if (!match) throw new Error(`Không tìm thấy nút "${label}"`);
  return match;
}

async function press(label) {
  await act(async () => button(label).click());
}

function text(label, scope = container) {
  return [...scope.querySelectorAll('span')].find((element) => element.textContent === label);
}

function input() {
  return container.querySelector('[data-testid="delete-confirm-input"]');
}

async function type(value) {
  await act(async () => {
    const field = input();
    field.value = value;
    field.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
}

function cssColor(token) {
  const element = document.createElement('span');
  element.style.color = token;
  return element.style.color;
}

function expectBackTarget() {
  expect(button('Quay lại').style.width).toBe('48px');
  expect(button('Quay lại').style.height).toBe('48px');
}

async function seedData() {
  await db.execAsync(`
    INSERT INTO transactions (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at)
    VALUES ('expense', 'EXPENSE', 35000, 'an_uong', 'Bữa trưa', '2026-11-29', '${stamp}', '${stamp}', NULL),
           ('income', 'INCOME', 2000000, NULL, 'Trợ cấp', '2026-11-30', '${stamp}', '${stamp}', NULL),
           ('deleted', 'EXPENSE', 10000, NULL, NULL, '2026-11-30', '${stamp}', '${stamp}', '${stamp}');
    INSERT INTO monthly_budgets (month, amount, source, created_at, updated_at)
    VALUES ('2026-10', 2500000, 'MANUAL', '${stamp}', '${stamp}'),
           ('2026-11', 3000000, 'MANUAL', '${stamp}', '${stamp}');
  `);
  await updateSettings({
    reminderEnabled: true,
    reminderTime: '20:30',
    onboardingDoneAt: stamp,
    reminderInviteShownAt: stamp,
  });
  await ensureAppMeta('2026-11-01', () => 'old-install');
}

async function readData() {
  const [transactions, budgets, settings, appMeta] = await Promise.all([
    db.getAllAsync('SELECT * FROM transactions ORDER BY id'),
    db.getAllAsync('SELECT * FROM monthly_budgets ORDER BY month'),
    db.getAllAsync('SELECT * FROM settings ORDER BY id'),
    db.getAllAsync('SELECT * FROM app_meta ORDER BY id'),
  ]);
  return { transactions, budgets, settings, appMeta };
}

async function expectResetData() {
  expect(await readData()).toEqual({ transactions: [], budgets: [], settings: resetSettings, appMeta: [] });
}

test('AC1: mục Khác có đúng năm dòng theo thứ tự, route và màu dangerText', async () => {
  await render(<SettingsRoute />);
  const rows = [
    ['Thông tin dùng thử', '/trial-info'],
    ['Quyền riêng tư', '/privacy'],
    ['Giới thiệu', '/about'],
    ['Sao lưu & khôi phục', '/backup'],
    [deleteTitle, '/delete-all-data'],
  ];
  const card = text('Khác').nextElementSibling;
  expect([...card.querySelectorAll('button')].map((row) => row.textContent)).toEqual(rows.map(([label]) => label));

  for (const [label, path] of rows) {
    const row = button(label);
    expect(row.style.minHeight).toBe('48px');
    expect(row.firstElementChild.style.color).toBe(cssColor(label === deleteTitle ? colors.dangerText : colors.textPrimary));
    await press(label);
    expect(router.push).toHaveBeenLastCalledWith(path);
  }
  expect(router.push).toHaveBeenCalledTimes(5);
});

test('AC2: route Quyền riêng tư có tiêu đề, đúng bốn thẻ nguyên văn và nút quay lại', async () => {
  navigation.history.push('/privacy');
  await render(<PrivacyRoute />);
  expect(container.querySelector('[role="heading"]').textContent).toBe('Quyền riêng tư');
  const cards = [...container.querySelector('[data-scroll]').children].map((card) => (
    [...card.children].map((element) => element.textContent)
  ));
  expect(cards).toEqual([
    ['Dữ liệu lưu ở đâu', 'Mọi khoản chi, khoản thu, ngân sách chỉ lưu trên điện thoại này. Ví Khéo không có máy chủ, không gửi dữ liệu đi đâu.'],
    ['Ví Khéo không thu', 'Họ tên, số điện thoại, email, vị trí, danh bạ. Không có quảng cáo.'],
    ['Khi bạn tham gia dùng thử', 'Nhóm chỉ hỏi số ngày bạn có ghi chép, xem ở màn Thông tin dùng thử. Không hỏi số tiền hay nội dung khoản chi.'],
    ['Gỡ app', 'Gỡ app sẽ xoá toàn bộ dữ liệu và không khôi phục được.'],
  ]);
  expectBackTarget();
  await press('Quay lại');
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(navigation.history.at(-1)).toBe('/settings');
});

test('AC3: route Giới thiệu hiện logo, phiên bản động, mô tả, thông tin và quay lại', async () => {
  navigation.history.push('/about');
  await render(<AboutRoute />);
  expect(container.querySelector('[role="heading"]').textContent).toBe('Giới thiệu');
  const appName = text('Ví Khéo');
  const logo = appName.previousElementSibling;
  expect(logo.style.width).toBe('72px');
  expect(logo.style.height).toBe('72px');
  expect(logo.style.backgroundColor).toBe(cssColor(colors.primary));
  expect(logo.firstElementChild.style.width).toBe('36px');
  expect(appName.style.fontSize).toBe(`${typography.screenTitle.fontSize}px`);
  expect(text('Phiên bản 2.7.4')).toBeDefined();
  expect(text('App quản lý chi tiêu tối giản cho sinh viên: ghi một khoản chi trong dưới 5 giây và luôn biết hôm nay còn được tiêu bao nhiêu.')).toBeDefined();
  for (const [label, value] of [
    ['Nhóm', 'Messi – 10 thành viên'],
    ['Môn học', 'Quản lý dự án Agile/Scrum'],
    ['Giảng viên', 'Nguyễn Thanh Yên Tùng'],
  ]) {
    expect(text(label).nextElementSibling.textContent).toBe(value);
  }
  Constants.expoConfig = { version: '5.8.3' };
  await render(<AboutRoute />);
  expect(text('Phiên bản 5.8.3')).toBeDefined();
  Constants.expoConfig = null;
  await render(<AboutRoute />);
  expect(text('Phiên bản 1.0.0')).toBeDefined();
  expectBackTarget();
  await press('Quay lại');
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(navigation.history.at(-1)).toBe('/settings');
});

test('AC4–AC5 / Focus 4: chỉ bật nút danger cho chữ hoa hợp lệ sau trim và NFC', async () => {
  await renderDelete();
  expect(container.querySelector('[role="heading"]').textContent).toBe(deleteTitle);
  const warning = container.querySelector('[role="alert"]');
  expect(text('Thao tác này không hoàn tác được', warning).style.color).toBe(cssColor(colors.dangerText));
  expect(text('Mọi khoản chi, khoản thu, ngân sách và cài đặt sẽ bị xoá khỏi điện thoại này.', warning)).toBeDefined();
  expect(warning.style.backgroundColor).toBe(cssColor(colors.warningLight));
  expect(warning.style.borderColor).toBe(cssColor(colors.danger));
  expect(text(inputLabel)).toBeDefined();
  expect(text('Gõ chữ in hoa XOÁ (hoặc XOA không dấu)')).toBeDefined();
  expect(input().getAttribute('aria-label')).toBe(inputLabel);
  expect(input().getAttribute('autocapitalize')).toBe('characters');
  expect(input().getAttribute('autocorrect')).toBe('off');
  expect(input().style.minHeight).toBe('48px');
  expectBackTarget();

  const remove = button(deleteTitle);
  expect(remove.style.minHeight).toBe('48px');
  expect(remove.style.minWidth).toBe('48px');
  for (const value of ['', '   ', 'xoa', 'xoá', 'XO', 'XÓA', 'XOÁ thêm']) {
    await type(value);
    expect(input().value).toBe(value);
    expect(remove.disabled).toBe(true);
    expect(remove.style.backgroundColor).toBe(cssColor(colors.border));
    expect(remove.firstElementChild.style.color).toBe(cssColor(colors.textSecondary));
  }
  for (const value of ['XOÁ', '  XOÁ  ', 'XOA', '  XOA  ', 'XOA\u0301']) {
    await type(value);
    expect(input().value).toBe(value);
    expect(remove.disabled).toBe(false);
    expect(remove.style.backgroundColor).toBe(cssColor(colors.danger));
    expect(remove.firstElementChild.style.color).toBe(cssColor(colors.onPrimary));
  }

  await press('Quay lại');
  expect(navigation.history.at(-1)).toBe('/settings');
  expect(retry).not.toHaveBeenCalled();
});

test.each([
  ['primary', colors.primary, colors.border, '', '', colors.onPrimary],
  ['secondary', colors.bgCard, colors.bgCard, colors.primary, colors.border, colors.primary],
  ['text', '', '', '', '', colors.primary],
  ['dangerText', '', '', '', '', colors.dangerText],
])('Button giữ kiểu cũ %s khi bật và tắt', async (variant, bg, disabledBg, border, disabledBorder, labelColor) => {
  const onPress = jest.fn();
  await render(
    <>
      <Button label="Bật" variant={variant} onPress={onPress} />
      <Button label="Tắt" variant={variant} onPress={onPress} disabled />
    </>,
  );
  const enabled = button('Bật');
  const disabled = button('Tắt');
  expect(enabled.style.backgroundColor).toBe(cssColor(bg));
  expect(enabled.style.borderColor).toBe(cssColor(border));
  expect(enabled.firstElementChild.style.color).toBe(cssColor(labelColor));
  expect(disabled.style.backgroundColor).toBe(cssColor(disabledBg));
  expect(disabled.style.borderColor).toBe(cssColor(disabledBorder));
  expect(disabled.firstElementChild.style.color).toBe(cssColor(colors.textSecondary));
  await press('Bật');
  await press('Tắt');
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('TextField dùng theme cho nhãn, placeholder, helper, viền focus và error ưu tiên', async () => {
  function Example({ error }) {
    const [value, setValue] = useState('');
    return <TextField label="Nhãn" value={value} onChangeText={setValue} placeholder="Ví dụ" helperText="Gợi ý" error={error} />;
  }

  await render(<Example />);
  const field = container.querySelector('input');
  expect(field.style.minHeight).toBe('48px');
  expect(field.style.color).toBe(cssColor(colors.textPrimary));
  expect(field.style.backgroundColor).toBe(cssColor(colors.bgCard));
  expect(field.style.borderColor).toBe(cssColor(colors.border));
  expect(field.placeholder).toBe('Ví dụ');
  expect(field.getAttribute('data-placeholder-color')).toBe(colors.textSecondary);
  expect(text('Nhãn').style.color).toBe(cssColor(colors.textPrimary));
  expect(text('Nhãn').style.fontSize).toBe(`${typography.body.fontSize}px`);
  expect(text('Gợi ý').style.color).toBe(cssColor(colors.textSecondary));
  expect(text('Gợi ý').style.fontSize).toBe(`${typography.caption.fontSize}px`);
  await act(async () => field.dispatchEvent(new dom.window.FocusEvent('focusin', { bubbles: true })));
  expect(field.style.borderColor).toBe(cssColor(colors.primary));

  await render(<Example error="Dữ liệu không hợp lệ" />);
  const error = container.querySelector('[role="alert"]');
  expect(error.textContent).toBe('Dữ liệu không hợp lệ');
  expect(error.style.color).toBe(cssColor(colors.dangerText));
  expect(error.style.fontSize).toBe(`${typography.caption.fontSize}px`);
  expect(text('Gợi ý')).toBeUndefined();
  expect(field.style.borderColor).toBe(cssColor(colors.danger));

  await render(<Example />);
  expect(field.style.borderColor).toBe(cssColor(colors.primary));
  await act(async () => field.dispatchEvent(new dom.window.FocusEvent('focusout', { bubbles: true })));
  expect(field.style.borderColor).toBe(cssColor(colors.border));
});

test.each([false, true])('AC6 / Focus 2–3: xoá một lần và về onboarding khi scheduler lỗi = %s', async (schedulerFails) => {
  await seedData();
  const before = await readData();
  expect(before.transactions).toHaveLength(3);
  expect(before.budgets).toHaveLength(2);
  expect(before.settings[0]).toMatchObject({
    reminder_enabled: 1,
    reminder_time: '20:30',
    onboarding_done_at: stamp,
    reminder_invite_shown_at: stamp,
  });
  expect(before.appMeta[0].install_id).toBe('old-install');

  const deleteGate = deferred();
  const withTransaction = db.withTransactionAsync;
  const transaction = jest.spyOn(db, 'withTransactionAsync').mockImplementation(async (task) => {
    await deleteGate.promise;
    return withTransaction(task);
  });
  const cancelGate = deferred();
  Notifications.cancelAllScheduledNotificationsAsync.mockImplementationOnce(async () => {
    await cancelGate.promise;
    if (schedulerFails) throw new Error('Lỗi huỷ thông báo thử nghiệm');
    scheduled.length = 0;
  });

  await renderDelete();
  await type('XOÁ');
  const remove = button(deleteTitle);
  await act(async () => {
    remove.click();
    expect(remove.disabled).toBe(false);
    remove.click();
  });

  expect(transaction).toHaveBeenCalledTimes(1);
  expect(remove.disabled).toBe(true);
  expect(input().readOnly).toBe(true);
  await press('Quay lại');
  expect(router.back).not.toHaveBeenCalled();
  expect(navigation.systemBack()).toBe(false);
  expect(navigation.history).toEqual(['/', '/settings', '/delete-all-data']);
  expect(navigation.operations).toEqual([]);
  expect(Notifications.cancelAllScheduledNotificationsAsync).not.toHaveBeenCalled();
  expect(await readData()).toEqual(before);

  await act(async () => deleteGate.resolve());
  await expectResetData();
  expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  expect(navigation.operations).toEqual([]);
  expect(navigation.systemBack()).toBe(false);

  await act(async () => cancelGate.resolve());
  expect(scheduled).toHaveLength(schedulerFails ? 2 : 0);
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  expect(navigation.operations).toEqual([
    ['disablePrevention'],
    ['dismissAll', false],
    ['replace', '/onboarding', false],
    ['retry'],
  ]);
  expect(retry).toHaveBeenCalledTimes(1);
  expect(navigation.history).toEqual(['/onboarding']);
  expect(navigation.systemBack()).toBe(true);
  expect(navigation.history).toEqual(['/onboarding']);
  expect(text('Hoàn tác')).toBeUndefined();
  expect(text(errorMessage)).toBeUndefined();
});

test('AC6 / Focus 3: root layout đăng ký cả ba route và điều hướng lại sau ready → loading → ready', async () => {
  const firstOpen = deferred();
  openAppDb.mockReturnValueOnce(firstOpen.promise);
  await render(<RootLayout />);
  expect(text('Biết hôm nay còn được tiêu bao nhiêu')).toBeDefined();
  expect(router.replace).not.toHaveBeenCalled();

  await act(async () => firstOpen.resolve(db));
  expect(container.querySelector('[data-routes]').getAttribute('data-routes').split(','))
    .toEqual(expect.arrayContaining(['privacy', 'about', 'delete-all-data']));
  expect(router.replace.mock.calls).toEqual([['/onboarding']]);

  const secondOpen = deferred();
  openAppDb.mockReturnValueOnce(secondOpen.promise);
  await press('Khởi tạo lại trong kiểm thử');
  expect(text('Biết hôm nay còn được tiêu bao nhiêu')).toBeDefined();
  expect(container.querySelector('[data-routes]')).toBeNull();
  expect(router.replace).toHaveBeenCalledTimes(1);

  await act(async () => secondOpen.resolve(db));
  expect(container.querySelector('[data-routes]')).not.toBeNull();
  expect(router.replace.mock.calls).toEqual([['/onboarding'], ['/onboarding']]);
  await render(<RootLayout />);
  expect(router.replace).toHaveBeenCalledTimes(2);
});

test('AC7 / Focus 1: lỗi trigger rollback mọi bảng, hiện lại Snackbar, rồi thử lại thành công', async () => {
  await seedData();
  const before = await readData();
  await db.execAsync(`
    CREATE TRIGGER fail_app_meta_delete BEFORE DELETE ON app_meta
    BEGIN SELECT RAISE(ABORT, 'Lỗi SQLite thử nghiệm'); END;
  `);
  await renderDelete();
  await type('  XOÁ  ');

  for (let attempt = 0; attempt < 2; attempt++) {
    await press(deleteTitle);
    expect(await readData()).toEqual(before);
    expect(text(errorMessage)?.parentElement.getAttribute('role')).toBe('alert');
    expect(button(deleteTitle).disabled).toBe(false);
    expect(input().readOnly).toBe(false);
    expect(input().value).toBe('  XOÁ  ');
    expect(navigation.onBlockedRemove).toBeNull();
    expect(navigation.operations).toEqual([]);
    expect(Notifications.cancelAllScheduledNotificationsAsync).not.toHaveBeenCalled();
    expect(text('Hoàn tác')).toBeUndefined();
    if (attempt === 0) await act(async () => jest.advanceTimersByTime(SNACKBAR_DURATION_MS - 1000));
  }

  await act(async () => jest.advanceTimersByTime(SNACKBAR_DURATION_MS - 1));
  expect(text(errorMessage)).toBeDefined();
  await act(async () => jest.advanceTimersByTime(1));
  expect(text(errorMessage)).toBeUndefined();

  await db.execAsync('DROP TRIGGER fail_app_meta_delete');
  await press(deleteTitle);
  await expectResetData();
  expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
  expect(retry).toHaveBeenCalledTimes(1);
  expect(navigation.history).toEqual(['/onboarding']);
  expect(text(errorMessage)).toBeUndefined();
  expect(text('Hoàn tác')).toBeUndefined();
});
