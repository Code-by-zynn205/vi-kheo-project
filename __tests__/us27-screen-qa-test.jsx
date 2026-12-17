import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { act } from 'react';
import { TestRouter, getTestRouter } from 'expo-router';
import RootLayout from '@/app/_layout';
import { buildBackupPayload, serializeBackupData, type BackupData } from '@/logic/backup';
import { ensureAppMeta } from '@/storage/appMeta';
import { recordBackup } from '@/storage/backup';
import { initStorage } from '@/storage/db';
import { CURRENT_SCHEMA_VERSION } from '@/storage/migrations';
import { openAppDb } from '@/storage/openAppDb';
import { getSettings, updateSettings } from '@/storage/settings';
import { saveTransaction } from '@/storage/transactions';
import { darkColors, lightColors } from '@/theme/colors';
import { pickBackupJsonFile, shareBackupFile } from '@/utils/backupFileAdapter';
import { makeTestDb } from './helpers/sqljsDb';

// Giữ toàn bộ RootLayout, OnboardingScreen, BackupScreen, HomeScreen, ThemeProvider và SQLite (sql.js) thật.
jest.mock('react-native', () => {
  const { useSyncExternalStore } = jest.requireActual('react');
  const style = (styles) => {
    const { backgroundColor, borderColor, color, minHeight, minWidth, width } =
      Object.assign({}, ...[styles].flat(Infinity).filter(Boolean));
    return { backgroundColor, borderColor, color, minHeight, minWidth, width };
  };
  const Wrapper = ({ children }) => <div>{children}</div>;
  const listeners = new Set();
  const appStateListeners = new Set();
  let systemScheme = 'light';
  const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    AppState: {
      addEventListener: (_event, cb) => {
        appStateListeners.add(cb);
        return { remove: () => appStateListeners.delete(cb) };
      },
    },
    emitAppState(nextState) {
      appStateListeners.forEach((cb) => cb(nextState));
    },
    Linking: { openSettings: jest.fn() },
    Platform: { OS: 'android' },
    StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
    useColorScheme: () => useSyncExternalStore(subscribe, () => systemScheme),
    setTestSystemScheme(scheme) {
      systemScheme = scheme;
      listeners.forEach((listener) => listener());
    },
    useWindowDimensions: () => ({ width: 360 }),
    StatusBar: ({ barStyle }) => <div data-status-bar={barStyle} />,
    View: ({ children, style: styles, accessibilityRole, accessibilityLabel, accessibilityValue }) => (
      <div role={accessibilityRole} aria-label={accessibilityLabel}
        aria-valuenow={accessibilityValue?.now} style={style(styles)}>{children}</div>
    ),
    Text: ({ children, style: styles, accessibilityRole }) => (
      <span role={accessibilityRole === 'header' ? 'heading' : accessibilityRole}
        style={style(styles)}>{children}</span>
    ),
    Pressable: ({ children, style: styles, accessibilityLabel, accessibilityRole, accessibilityState, disabled, onPress }) => (
      <button aria-label={accessibilityLabel} role={accessibilityRole}
        aria-checked={accessibilityState?.checked} aria-pressed={accessibilityState?.selected}
        disabled={disabled ?? accessibilityState?.disabled} onClick={onPress}
        style={style(typeof styles === 'function' ? styles({ pressed: false }) : styles)}>{children}</button>
    ),
    TextInput: ({ accessibilityLabel, value, onChangeText, editable }) => (
      <input aria-label={accessibilityLabel} value={value} readOnly={!editable}
        onChange={() => {}} onInput={(event) => onChangeText(event.currentTarget.value)} />
    ),
    Modal: ({ visible, children }) => visible ? <div role="dialog">{children}</div> : null,
    ScrollView: Wrapper,
    KeyboardAvoidingView: Wrapper,
    FlatList: ({ data, keyExtractor, ListHeaderComponent, ListFooterComponent, renderItem }) => (
      <div>
        {ListHeaderComponent}
        {data.map((item, index) => <div key={keyExtractor(item, index)}>{renderItem({ item, index })}</div>)}
        {ListFooterComponent}
      </div>
    ),
  };
});

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children, style }) => <div style={{ backgroundColor: style?.backgroundColor }}>{children}</div>,
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.0.0' } } }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove() {} })),
  cancelAllScheduledNotificationsAsync: jest.fn(),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  scheduleNotificationAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
}));
jest.mock('@/storage/openAppDb', () => ({ openAppDb: jest.fn() }));
jest.mock('@/storage/settings', () => {
  const storage = jest.requireActual('@/storage/settings');
  return { ...storage, updateSettings: jest.fn(storage.updateSettings) };
});
jest.mock('@/utils/backupFileAdapter', () => ({
  computeSha256: async (data) => jest.requireActual('node:crypto').createHash('sha256').update(data).digest('hex'),
  pickBackupJsonFile: jest.fn(),
  shareBackupFile: jest.fn(),
}));

jest.mock('expo-router', () => {
  const { createContext, useContext, useEffect, useMemo, useState } = jest.requireActual('react');
  const RouterContext = createContext(null);
  const ParamsContext = createContext({});
  const IsFocused = createContext(false);
  const routes = {
    '/': () => jest.requireActual('@/app/(tabs)/_layout').default,
    '/onboarding': () => jest.requireActual('@/app/onboarding').default,
    '/onboarding-budget': () => jest.requireActual('@/app/onboarding-budget').default,
    '/backup': () => jest.requireActual('@/app/backup').default,
    '/settings': () => jest.requireActual('@/app/settings').default,
  };
  let activeRouter;

  const toEntry = (target) => (typeof target === 'string'
    ? { pathname: target, params: {} }
    : { pathname: target.pathname, params: target.params ?? {} });

  function TestRouter({ children, initialPath = '/' }) {
    const [entries, setEntries] = useState([toEntry(initialPath)]);
    const router = useMemo(() => ({
      push: (target) => setEntries((current) => [...current, toEntry(target)]),
      back: () => setEntries((current) => (current.length > 1 ? current.slice(0, -1) : current)),
      replace: (target) => setEntries((current) => [...current.slice(0, -1), toEntry(target)]),
      dismissAll: () => setEntries((current) => current.slice(0, 1)),
      setParams: (patch) => setEntries((current) => {
        const last = current.at(-1);
        if (!last) return current;
        const nextParams = { ...last.params };
        for (const [k, v] of Object.entries(patch)) {
          if (v === undefined) delete nextParams[k];
          else nextParams[k] = v;
        }
        return [...current.slice(0, -1), { ...last, params: nextParams }];
      }),
    }), []);
    activeRouter = router;
    return <RouterContext.Provider value={{ entries, router }}>{children}</RouterContext.Provider>;
  }

  function Stack({ children }) {
    const { entries } = useContext(RouterContext);
    return <div data-stack>
      {entries.map((entry, index) => {
        const name = entry.pathname === '/' ? '(tabs)' : entry.pathname.slice(1);
        if (!children.some((screen) => screen.props.name === name)) throw new Error(`Chưa đăng ký ${entry.pathname}`);
        const Screen = routes[entry.pathname]();
        const focused = index === entries.length - 1;
        return (
          <section data-path={entry.pathname} hidden={!focused} key={`${index}-${entry.pathname}`}>
            <ParamsContext.Provider value={entry.params}>
              <IsFocused.Provider value={focused}><Screen /></IsFocused.Provider>
            </ParamsContext.Provider>
          </section>
        );
      })}
    </div>;
  }

  function Tabs() {
    const HomeRoute = jest.requireActual('@/app/(tabs)/index').default;
    return <HomeRoute />;
  }

  Stack.Screen = Tabs.Screen = () => null;
  return {
    TestRouter, Stack, Tabs,
    getTestRouter: () => activeRouter,
    useRouter: () => useContext(RouterContext).router,
    useLocalSearchParams: () => useContext(ParamsContext),
    usePreventRemove: () => () => {},
    useFocusEffect(callback) {
      const focused = useContext(IsFocused);
      useEffect(() => (focused ? callback() : undefined), [callback, focused]);
    },
  };
});

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

function makeBackupFile(data, schemaVersion = CURRENT_SCHEMA_VERSION, exportedAt = '2026-12-10T09:00:00.000Z') {
  const payload = buildBackupPayload(data, schemaVersion, exportedAt, sha256(serializeBackupData(data)));
  return { name: 'vi-kheo-20261210.json', content: JSON.stringify(payload) };
}

function makeTx(id, date, updatedAt, note = 'Cà phê sáng', amount = 25_000) {
  return {
    id,
    type: 'EXPENSE',
    amount,
    categoryId: 'an_uong',
    note,
    date,
    createdAt: updatedAt,
    updatedAt,
    deletedAt: null,
  };
}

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
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 17, 10, 0));
  jest.requireMock('react-native').setTestSystemScheme('light');
  db = await makeTestDb();
  await initStorage(db);
  openAppDb.mockResolvedValue(db);
  shareBackupFile.mockResolvedValue(undefined);
  container = document.createElement('div');
  container.style.width = '360px';
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  db.close();
  jest.useRealTimers();
});

const flush = async () => {
  await act(async () => {});
  await act(async () => {});
};

const visibleSection = () => [...container.querySelectorAll('section')].find((node) => !node.hidden);
const currentPath = () => visibleSection()?.dataset.path;
const cssColor = (token) => {
  const node = document.createElement('span');
  node.style.color = token;
  return node.style.color;
};
const textInVisible = (copy) =>
  [...(visibleSection()?.querySelectorAll('span') ?? [])].find((node) => node.textContent === copy);
const buttonInVisible = (label) => visibleSection()?.querySelector(`button[aria-label="${label}"]`);
const dialogButton = (label) => container.querySelector(`[role="dialog"] button[aria-label="${label}"]`);

async function pressVisible(label) {
  const control = buttonInVisible(label);
  expect(control).not.toBeNull();
  await act(async () => control.click());
  await flush();
}

async function renderApp(initialPath = '/') {
  await act(async () => root.render(<TestRouter initialPath={initialPath}><RootLayout /></TestRouter>));
  await flush();
}

describe('US27 – Khôi phục nhanh từ Onboarding & Nhắc sao lưu định kỳ', () => {
  test('AC1–AC3: Từ Onboarding bấm Khôi phục -> chế độ from=onboarding ẩn Xuất, khôi phục xong vào Home & hiện Snackbar', async () => {
    await renderApp('/');
    expect(currentPath()).toBe('/onboarding');

    const restoreBtn = buttonInVisible('Khôi phục từ file sao lưu');
    expect(restoreBtn).not.toBeNull();
    expect(parseInt(restoreBtn.style.minHeight, 10)).toBeGreaterThanOrEqual(48);

    await pressVisible('Khôi phục từ file sao lưu');
    expect(currentPath()).toBe('/backup');
    expect(textInVisible('Khôi phục dữ liệu')).toBeDefined();
    expect(buttonInVisible('Xuất file sao lưu (JSON)')).toBeNull();
    expect(buttonInVisible('Xuất bảng tính (CSV)')).toBeNull();

    // File backup xuất lúc người dùng chưa ghi onboardingDoneAt (null) vẫn phải hoàn thành onboarding.
    const backupData: BackupData = {
      transactions: [makeTx('tx-restored', '2026-12-17', '2026-12-17T02:00:00.000Z', 'Bún bò restored', 45_000)],
      monthlyBudgets: [{ month: '2026-12', amount: 3_000_000, source: 'MANUAL', createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' }],
      settings: {
        reminderEnabled: false,
        reminderTime: '21:00',
        weekStartsOn: 'MONDAY',
        onboardingDoneAt: null,
        reminderInviteShownAt: null,
        themeMode: 'DARK',
      },
      appMeta: { firstOpenDate: '2026-12-01' },
    };
    pickBackupJsonFile.mockResolvedValue(makeBackupFile(backupData));

    await pressVisible('Chọn file để khôi phục');
    const confirmBtn = dialogButton('Khôi phục');
    expect(confirmBtn).not.toBeNull();
    await act(async () => confirmBtn.click());
    await flush();

    expect(currentPath()).toBe('/');
    expect((await getSettings()).onboardingDoneAt).not.toBeNull();
    expect(textInVisible('Đã khôi phục 2 bản ghi')).toBeDefined();
    expect(textInVisible('Bún bò restored')).toBeDefined();
    // Giao diện DARK từ file sao lưu được áp dụng ngay.
    expect(visibleSection().querySelector('div')?.style.backgroundColor).toBe(cssColor(darkColors.bgPage));
  });

  test('AC4: Từ Onboarding chọn file hỏng hoặc schema mới hơn -> báo lỗi, giữ nguyên màn khôi phục và chưa hoàn tất onboarding', async () => {
    await renderApp('/');
    await pressVisible('Khôi phục từ file sao lưu');

    pickBackupJsonFile.mockResolvedValue({ name: 'bad.json', content: '{not-valid' });
    await pressVisible('Chọn file để khôi phục');
    expect(currentPath()).toBe('/backup');
    expect(textInVisible('File sao lưu không hợp lệ hoặc bị hỏng')).toBeDefined();
    expect((await getSettings()).onboardingDoneAt).toBeNull();

    const newer = makeBackupFile(
      {
        transactions: [],
        monthlyBudgets: [],
        settings: {
          reminderEnabled: false,
          reminderTime: '21:00',
          weekStartsOn: 'MONDAY',
          onboardingDoneAt: null,
          reminderInviteShownAt: null,
        },
        appMeta: { firstOpenDate: '2026-12-01' },
      },
      CURRENT_SCHEMA_VERSION + 1,
    );
    pickBackupJsonFile.mockResolvedValue(newer);
    await pressVisible('Chọn file để khôi phục');
    expect(currentPath()).toBe('/backup');
    expect(textInVisible('Hãy cập nhật app để khôi phục file này')).toBeDefined();
    expect((await getSettings()).onboardingDoneAt).toBeNull();
  });

  test('AC5: 0 giao dịch hoạt động -> không hiện thẻ nhắc sao lưu dù đã dùng 30 ngày', async () => {
    await updateSettings({ onboardingDoneAt: '2026-11-17T08:00:00.000Z' });
    await ensureAppMeta('2026-11-17', () => 'install-1');

    await renderApp('/');
    expect(currentPath()).toBe('/');
    expect(textInVisible('Sao lưu dữ liệu định kỳ')).toBeUndefined();
  });

  test('AC6 & AC7: Sau >= 7 ngày có giao dịch (chỉ CSV không tính) -> hiện thẻ, bấm Để sau hoãn 7 ngày, lỗi DB báo Thử lại', async () => {
    await updateSettings({ onboardingDoneAt: '2026-12-01T08:00:00.000Z' });
    await ensureAppMeta('2026-12-01', () => 'install-1');
    await saveTransaction(makeTx('tx-1', '2026-12-17', '2026-12-17T01:00:00.000Z', 'Phở bò', 40_000));
    await recordBackup({
      kind: 'EXPORT_CSV',
      createdAt: '2026-12-16T08:00:00.000Z',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      recordCount: 1,
      checksum: null,
    });

    await renderApp('/');
    expect(textInVisible('Sao lưu dữ liệu định kỳ')).toBeDefined();
    expect(textInVisible('Bạn chưa từng sao lưu dữ liệu trên máy này.')).toBeDefined();

    // Giả lập lỗi lưu snooze -> hiện Snackbar lỗi và mở khoá nút.
    const actualUpdate = jest.requireActual('@/storage/settings').updateSettings;
    jest.requireMock('@/storage/settings').updateSettings.mockRejectedValueOnce(new Error('disk full'));
    await pressVisible('Để sau');
    expect(textInVisible('Chưa lưu được. Thử lại.')).toBeDefined();
    expect(textInVisible('Sao lưu dữ liệu định kỳ')).toBeDefined();
    jest.requireMock('@/storage/settings').updateSettings.mockImplementation(actualUpdate);

    // Bấm Để sau thành công -> lưu ngày 2026-12-24 và ẩn thẻ.
    await pressVisible('Để sau');
    expect((await getSettings()).backupReminderSnoozedUntil).toBe('2026-12-24');
    expect(textInVisible('Sao lưu dữ liệu định kỳ')).toBeUndefined();

    // Ngày 23/12 vẫn ẩn; sang đúng 24/12 thẻ hiện lại.
    jest.setSystemTime(new Date(2026, 11, 23, 10, 0));
    await act(async () => jest.requireMock('react-native').emitAppState('active'));
    await flush();
    expect(textInVisible('Sao lưu dữ liệu định kỳ')).toBeUndefined();

    jest.setSystemTime(new Date(2026, 11, 24, 10, 0));
    await act(async () => jest.requireMock('react-native').emitAppState('active'));
    await flush();
    expect(textInVisible('Sao lưu dữ liệu định kỳ')).toBeDefined();
  });

  test('AC8: Bấm Sao lưu ngay -> sang BackupScreen và xuất JSON thành công -> quay lại Home thẻ ẩn', async () => {
    await updateSettings({ onboardingDoneAt: '2026-12-01T08:00:00.000Z' });
    await ensureAppMeta('2026-12-01', () => 'install-1');
    await saveTransaction(makeTx('tx-1', '2026-12-17', '2026-12-17T01:00:00.000Z'));

    await renderApp('/');
    expect(textInVisible('Sao lưu dữ liệu định kỳ')).toBeDefined();

    await pressVisible('Sao lưu ngay');
    expect(currentPath()).toBe('/backup');
    expect(buttonInVisible('Xuất file sao lưu (JSON)')).not.toBeNull();

    await pressVisible('Xuất file sao lưu (JSON)');
    expect(shareBackupFile).toHaveBeenCalledTimes(1);

    await act(async () => getTestRouter().back());
    await flush();
    expect(currentPath()).toBe('/');
    expect(textInVisible('Sao lưu dữ liệu định kỳ')).toBeUndefined();
  });

  test('Design system: các file giao diện mới/sửa không chứa mã hex hay fontWeight viết cứng', () => {
    const uiFiles = [
      'src/components/BackupReminderCard.tsx',
      'src/screens/OnboardingScreen.tsx',
      'src/screens/BackupScreen.tsx',
      'src/screens/HomeScreen.tsx',
    ];
    for (const rel of uiFiles) {
      const src = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
      expect(src).not.toMatch(/#[0-9A-Fa-f]{3,8}/);
      expect(src).not.toMatch(/fontWeight\s*:/);
    }
    expect(lightColors.bgPage).not.toBe(darkColors.bgPage);
  });
});
