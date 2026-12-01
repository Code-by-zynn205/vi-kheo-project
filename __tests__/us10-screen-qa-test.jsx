import { JSDOM } from 'jsdom';
import { act } from 'react';
import { createHash } from 'node:crypto';
import { router } from 'expo-router';
import BackupRoute from '@/app/backup';
import SettingsRoute from '@/app/settings';
import { SNACKBAR_DURATION_MS } from '@/components/Snackbar';
import { buildBackupPayload, serializeBackupData } from '@/logic/backup';
import { syncReminders } from '@/reminder/scheduler';
import { initStorage } from '@/storage/db';
import { CURRENT_SCHEMA_VERSION } from '@/storage/migrations';
import { openAppDb } from '@/storage/openAppDb';
import { ensureAppMeta } from '@/storage/appMeta';
import { pickBackupJsonFile, shareBackupFile } from '@/utils/backupFileAdapter';
import { makeTestDb } from './helpers/sqljsDb';

// Dùng màn hình, SQLite (sql.js) thật. Mock điểm tiếp xúc native: react-native -> DOM, file/chia sẻ/chọn file, scheduler.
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
jest.mock('@/reminder/scheduler', () => ({
  ...jest.requireActual('@/reminder/scheduler'),
  syncReminders: jest.fn(async () => {}),
}));
jest.mock('@/utils/backupFileAdapter', () => ({
  computeSha256: jest.fn(async (text) => jest.requireActual('node:crypto').createHash('sha256').update(text).digest('hex')),
  shareBackupFile: jest.fn(async () => {}),
  pickBackupJsonFile: jest.fn(),
}));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  const router = { back: jest.fn(), push: jest.fn(), replace: jest.fn(), dismissAll: jest.fn() };
  function Stack({ children }) {
    return <div data-routes={[children].flat().map((screen) => screen.props.name).join(',')} />;
  }
  Stack.Screen = () => null;
  return {
    Stack,
    router,
    useRouter: () => router,
    useLocalSearchParams: () => ({}),
    useFocusEffect: (callback) => useEffect(callback, [callback]),
    usePreventRemove: () => () => {},
  };
});

const T0 = '2026-11-01T10:00:00.000Z';
const OLD = '2026-11-02T10:00:00.000Z';
const NEW = '2026-11-20T10:00:00.000Z';
const NOW = '2026-12-01T05:00:00.000Z'; // 12:00 giờ Việt Nam, 2026-12-01
const CSV_NOTE = 'Ăn trưa, "cơm tấm"\nthêm sườn';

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
  jest.useFakeTimers({ now: new Date(NOW) });
  db = await makeTestDb();
  await initStorage(db);
  openAppDb.mockReset().mockResolvedValue(db);
  await ensureAppMeta('2026-11-10', () => 'may-nay-install-id');
  shareBackupFile.mockReset().mockResolvedValue(undefined);
  pickBackupJsonFile.mockReset();
  syncReminders.mockReset().mockResolvedValue(undefined);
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

async function renderBackup() {
  await act(async () => root.render(<BackupRoute />));
}

function button(label) {
  const match = container.querySelector(`button[aria-label="${label}"]`);
  if (!match) throw new Error(`Không tìm thấy nút "${label}"`);
  return match;
}

const hasButton = (label) => Boolean(container.querySelector(`button[aria-label="${label}"]`));

async function press(label) {
  await act(async () => button(label).click());
}

function spans() {
  return [...container.querySelectorAll('span')].map((element) => element.textContent);
}

function hasText(value) {
  return spans().includes(value);
}

function insertTx(id, { type = 'EXPENSE', amount = 10000, categoryId = 'an_uong', note = null, date = '2026-11-15', updatedAt = T0, deletedAt = null } = {}) {
  return db.runAsync(
    `INSERT INTO transactions (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, type, amount, type === 'INCOME' ? null : categoryId, note, date, T0, updatedAt, deletedAt],
  );
}

function insertBudget(month, amount, updatedAt = T0) {
  return db.runAsync(
    "INSERT INTO monthly_budgets (month, amount, source, created_at, updated_at) VALUES (?, ?, 'MANUAL', ?, ?)",
    [month, amount, T0, updatedAt],
  );
}

const tx = (id, over = {}) => ({
  id, type: 'EXPENSE', amount: 10000, categoryId: 'an_uong', note: null, date: '2026-11-15',
  createdAt: T0, updatedAt: T0, deletedAt: null, ...over,
});
const budget = (month, amount, updatedAt = T0) => ({ month, amount, source: 'MANUAL', createdAt: T0, updatedAt });

const baseSettings = {
  reminderEnabled: true,
  reminderTime: '20:30',
  weekStartsOn: 'MONDAY',
  onboardingDoneAt: T0,
  reminderInviteShownAt: T0,
};

/** Dựng file sao lưu hợp lệ (checksum đúng) bằng logic thật. */
function makeFile({ transactions = [], monthlyBudgets = [], settings = baseSettings, firstOpenDate = '2026-11-10', schemaVersion = 3 } = {}) {
  const data = { transactions, monthlyBudgets, settings, appMeta: { firstOpenDate } };
  const checksum = createHash('sha256').update(serializeBackupData(data)).digest('hex');
  return JSON.stringify(buildBackupPayload(data, schemaVersion, '2026-11-25T08:00:00.000Z', checksum));
}

function pick(content) {
  pickBackupJsonFile.mockResolvedValue({ name: 'vi-kheo-20261125.json', content });
}

async function snapshotDb() {
  return {
    transactions: await db.getAllAsync('SELECT * FROM transactions ORDER BY id'),
    budgets: await db.getAllAsync('SELECT * FROM monthly_budgets ORDER BY month'),
    settings: await db.getAllAsync('SELECT * FROM settings'),
    appMeta: await db.getAllAsync('SELECT * FROM app_meta'),
    records: await db.getAllAsync('SELECT * FROM backup_records'),
  };
}

const dialogOpen = () => Boolean(container.querySelector('[role="dialog"]'));

test('Settings: mục Khác có "Sao lưu & khôi phục" ngay trước "Xoá toàn bộ dữ liệu" và mở /backup', async () => {
  await act(async () => root.render(<SettingsRoute />));
  const card = [...container.querySelectorAll('span')].find((e) => e.textContent === 'Khác').nextElementSibling;
  expect([...card.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
    'Thông tin dùng thử', 'Quyền riêng tư', 'Giới thiệu', 'Sao lưu & khôi phục', 'Xoá toàn bộ dữ liệu',
  ]);
  expect(button('Sao lưu & khôi phục').style.minHeight).toBe('48px');
  await press('Sao lưu & khôi phục');
  expect(router.push).toHaveBeenLastCalledWith('/backup');
});

test('BackupScreen mặc định: chưa sao lưu, lưu ý riêng tư, 3 nút ≥ 48dp, không emoji', async () => {
  await renderBackup();
  expect(spans()).toEqual(expect.arrayContaining([
    'Sao lưu & khôi phục',
    'Chưa từng sao lưu trên máy này',
    'File sao lưu chứa lịch sử chi tiêu. Chỉ lưu ở nơi riêng tư của bạn.',
    'Chọn file sao lưu JSON đã xuất trước đó. Khoản trùng sẽ giữ bản mới hơn.',
  ]));
  for (const label of ['Xuất file sao lưu (JSON)', 'Xuất bảng tính (CSV)', 'Chọn file để khôi phục']) {
    expect(button(label).disabled).toBe(false);
    expect(parseFloat(button(label).style.minHeight)).toBeGreaterThanOrEqual(48);
  }
  expect(hasText('Hãy cập nhật app để khôi phục file này')).toBe(false);
  expect(container.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
  await press('Quay lại');
  expect(router.back).toHaveBeenCalled();
});

test('AC1: xuất JSON, bấm đúp cùng tick chỉ chạy 1 lần, không có installId, ghi BackupRecord', async () => {
  await insertTx('a1', { amount: 35000, note: 'Bữa trưa', updatedAt: NEW });
  await insertTx('inc', { type: 'INCOME', amount: 2000000, date: '2026-11-16' });
  await insertTx('del', { amount: 5000, deletedAt: NEW });
  await insertBudget('2026-11', 3000000);
  await renderBackup();

  await act(async () => {
    button('Xuất file sao lưu (JSON)').click();
    button('Xuất file sao lưu (JSON)').click();
  });

  expect(shareBackupFile).toHaveBeenCalledTimes(1);
  const [fileName, content, mime] = shareBackupFile.mock.calls[0];
  expect(fileName).toBe('vi-kheo-20261201.json');
  expect(mime).toBe('application/json');
  expect(content).not.toMatch(/install/i);
  expect(content).not.toContain('may-nay-install-id');
  const file = JSON.parse(content);
  expect(file.app).toBe('vi-kheo');
  expect(file.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  expect(file.checksum).toMatch(/^[0-9a-f]{64}$/);
  expect(file.checksum).toBe(createHash('sha256').update(serializeBackupData(file.data)).digest('hex'));
  expect(file.data.transactions.map((t) => t.id).sort()).toEqual(['a1', 'del', 'inc']);
  expect(file.data.transactions.find((t) => t.id === 'del').deletedAt).toBe(NEW);
  expect(file.data.monthlyBudgets).toEqual([budget('2026-11', 3000000)]);
  expect(file.data.appMeta).toEqual({ firstOpenDate: '2026-11-10' });

  const records = await db.getAllAsync('SELECT * FROM backup_records');
  expect(records).toHaveLength(1);
  expect(records[0]).toMatchObject({ kind: 'EXPORT_JSON_FULL', schema_version: CURRENT_SCHEMA_VERSION, record_count: 4, checksum: file.checksum });
  expect(hasText('Đã xuất file vi-kheo-20261201.json')).toBe(true);
  expect(hasText('Lần sao lưu gần nhất: 01/12/2026 · 4 bản ghi')).toBe(true);
  expect(hasText('Chưa từng sao lưu trên máy này')).toBe(false);
  expect(button('Xuất file sao lưu (JSON)').disabled).toBe(false);

  // Snackbar tự tắt sau 8 giây.
  await act(async () => { jest.advanceTimersByTime(SNACKBAR_DURATION_MS); });
  expect(hasText('Đã xuất file vi-kheo-20261201.json')).toBe(false);
});

test('AC1: xuất JSON lỗi chia sẻ thì báo lỗi, không ghi BackupRecord, mở khoá nút', async () => {
  await insertTx('a1');
  shareBackupFile.mockRejectedValueOnce(new Error('share fail'));
  await renderBackup();
  await press('Xuất file sao lưu (JSON)');
  expect(hasText('Chưa xuất được file sao lưu. Thử lại.')).toBe(true);
  expect(await db.getAllAsync('SELECT * FROM backup_records')).toHaveLength(0);
  expect(button('Xuất file sao lưu (JSON)').disabled).toBe(false);
});

test('AC2: xuất CSV có BOM, chỉ giao dịch hoạt động, escape RFC 4180, ghi EXPORT_CSV', async () => {
  await insertTx('e1', { amount: 45000, note: CSV_NOTE, date: '2026-11-14' });
  await insertTx('i1', { type: 'INCOME', amount: 2000000, date: '2026-11-15' });
  await insertTx('d1', { amount: 9999, date: '2026-11-13', deletedAt: NEW });
  await renderBackup();

  await act(async () => {
    button('Xuất bảng tính (CSV)').click();
    button('Xuất bảng tính (CSV)').click();
  });

  expect(shareBackupFile).toHaveBeenCalledTimes(1);
  const [fileName, csv, mime] = shareBackupFile.mock.calls[0];
  expect(fileName).toBe('vi-kheo-20261201.csv');
  expect(mime).toBe('text/csv');
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv).toBe(
    '\uFEFFdate,type,categoryId,amount,note,createdAt\r\n' +
    `2026-11-14,EXPENSE,an_uong,45000,"Ăn trưa, ""cơm tấm""\nthêm sườn",${T0}\r\n` +
    `2026-11-15,INCOME,,2000000,,${T0}\r\n`,
  );
  expect(csv).not.toContain('9999');
  expect(csv).not.toMatch(/install/i);
  const records = await db.getAllAsync('SELECT * FROM backup_records');
  expect(records).toHaveLength(1);
  expect(records[0]).toMatchObject({ kind: 'EXPORT_CSV', record_count: 2, checksum: null });
  expect(hasText('Đã xuất file vi-kheo-20261201.csv')).toBe(true);
  expect(hasText('Lần sao lưu gần nhất: 01/12/2026 · 2 bản ghi')).toBe(true);
});

test('AC3 / EC-23: file schemaVersion 999 hiện cảnh báo, không mở hộp thoại, không đụng DB', async () => {
  await insertTx('keep');
  const before = await snapshotDb();
  pick(makeFile({ transactions: [tx('x')], schemaVersion: 999 }));
  await renderBackup();
  await press('Chọn file để khôi phục');
  expect(hasText('Hãy cập nhật app để khôi phục file này')).toBe(true);
  expect(container.querySelector('[role="alert"]')).not.toBeNull();
  expect(dialogOpen()).toBe(false);
  expect(hasText('File sao lưu không hợp lệ hoặc bị hỏng')).toBe(false);
  expect(await snapshotDb()).toEqual(before);
  expect(button('Chọn file để khôi phục').disabled).toBe(false);

  // Chọn lại file hợp lệ thì khung cảnh báo biến mất.
  pick(makeFile({ transactions: [tx('x')] }));
  await press('Chọn file để khôi phục');
  expect(hasText('Hãy cập nhật app để khôi phục file này')).toBe(false);
  expect(dialogOpen()).toBe(true);
});

test.each([
  ['JSON hỏng cú pháp', () => '{"app": "vi-kheo", "schemaVersion": 3, '],
  ['sai checksum (sửa nội dung)', () => {
    const file = JSON.parse(makeFile({ transactions: [tx('x', { amount: 10000 })] }));
    file.data.transactions[0].amount = 99999;
    return JSON.stringify(file);
  }],
  ['sai app / thiếu cấu trúc', () => JSON.stringify({ app: 'khac', schemaVersion: 3 })],
])('AC4: %s hiện Snackbar lỗi, không mở hộp thoại, không đụng DB', async (_name, build) => {
  await insertTx('keep');
  const before = await snapshotDb();
  pick(build());
  await renderBackup();
  await press('Chọn file để khôi phục');
  expect(hasText('File sao lưu không hợp lệ hoặc bị hỏng')).toBe(true);
  expect(hasText('Hãy cập nhật app để khôi phục file này')).toBe(false);
  expect(dialogOpen()).toBe(false);
  expect(await snapshotDb()).toEqual(before);
  expect(button('Chọn file để khôi phục').disabled).toBe(false);
  expect(syncReminders).not.toHaveBeenCalled();
});

test('AC4: người dùng huỷ chọn file thì im lặng và mở khoá nút', async () => {
  pickBackupJsonFile.mockResolvedValue(null);
  await renderBackup();
  await press('Chọn file để khôi phục');
  expect(hasText('File sao lưu không hợp lệ hoặc bị hỏng')).toBe(false);
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(dialogOpen()).toBe(false);
  expect(button('Chọn file để khôi phục').disabled).toBe(false);
  expect(button('Xuất file sao lưu (JSON)').disabled).toBe(false);
});

test('AC4: pickBackupJsonFile ném lỗi đọc file thì báo file không hợp lệ', async () => {
  pickBackupJsonFile.mockRejectedValue(new Error('read fail'));
  await renderBackup();
  await press('Chọn file để khôi phục');
  expect(hasText('File sao lưu không hợp lệ hoặc bị hỏng')).toBe(true);
  expect(button('Chọn file để khôi phục').disabled).toBe(false);
});

test('AC5 / BR-93: xác nhận khôi phục gộp theo updatedAt, giữ install_id, firstOpenDate sớm hơn, syncReminders', async () => {
  await insertTx('newer-local', { amount: 11111, updatedAt: NEW });
  await insertTx('older-local', { amount: 22222, updatedAt: OLD });
  await insertBudget('2026-10', 1000000, NEW);
  await insertBudget('2026-11', 2000000, OLD);
  pick(makeFile({
    transactions: [
      tx('newer-local', { amount: 99999, updatedAt: OLD }), // cũ hơn: thua
      tx('older-local', { amount: 88888, updatedAt: NEW, deletedAt: NEW }), // mới hơn: thắng, kể cả xoá mềm
      tx('brand-new', { amount: 5000, updatedAt: T0 }),
    ],
    monthlyBudgets: [budget('2026-10', 7000000, OLD), budget('2026-11', 4000000, NEW), budget('2026-09', 900000)],
    firstOpenDate: '2026-09-01',
  }));
  await renderBackup();
  await press('Chọn file để khôi phục');

  expect(dialogOpen()).toBe(true);
  expect(spans()).toEqual(expect.arrayContaining([
    'Khôi phục dữ liệu?',
    'File ngày 25/11/2026 · 3 giao dịch · 3 ngân sách tháng',
  ]));
  expect(hasButton('Khôi phục')).toBe(true);
  expect(hasButton('Huỷ')).toBe(true);

  // Huỷ: không sửa DB.
  const before = await snapshotDb();
  await press('Huỷ');
  expect(dialogOpen()).toBe(false);
  expect(await snapshotDb()).toEqual(before);
  expect(syncReminders).not.toHaveBeenCalled();

  // Chọn lại và xác nhận.
  await press('Chọn file để khôi phục');
  await press('Khôi phục');

  const txs = Object.fromEntries((await db.getAllAsync('SELECT * FROM transactions')).map((r) => [r.id, r]));
  expect(txs['newer-local'].amount).toBe(11111);
  expect(txs['older-local']).toMatchObject({ amount: 88888, updated_at: NEW, deleted_at: NEW });
  expect(txs['brand-new'].amount).toBe(5000);
  const budgets = Object.fromEntries((await db.getAllAsync('SELECT * FROM monthly_budgets')).map((r) => [r.month, r]));
  expect(budgets['2026-10'].amount).toBe(1000000);
  expect(budgets['2026-11'].amount).toBe(4000000);
  expect(budgets['2026-09'].amount).toBe(900000);
  const meta = await db.getFirstAsync('SELECT * FROM app_meta WHERE id = 1');
  expect(meta).toMatchObject({ install_id: 'may-nay-install-id', first_open_date: '2026-09-01' });
  const records = await db.getAllAsync('SELECT * FROM backup_records');
  expect(records).toHaveLength(1);
  expect(records[0]).toMatchObject({ kind: 'IMPORT_JSON', record_count: 6, schema_version: CURRENT_SCHEMA_VERSION });

  expect(syncReminders).toHaveBeenCalledTimes(1);
  expect(dialogOpen()).toBe(false);
  expect(hasText('Đã khôi phục 6 bản ghi')).toBe(true);
  expect(hasText('Lần sao lưu gần nhất: 01/12/2026 · 6 bản ghi')).toBe(true);
  expect(button('Chọn file để khôi phục').disabled).toBe(false);
});

test('AC5: firstOpenDate muộn hơn trong file không làm lùi ngày trên máy', async () => {
  pick(makeFile({ transactions: [tx('n1')], firstOpenDate: '2026-11-30' }));
  await renderBackup();
  await press('Chọn file để khôi phục');
  await press('Khôi phục');
  expect((await db.getFirstAsync('SELECT first_open_date FROM app_meta WHERE id = 1')).first_open_date).toBe('2026-11-10');
});

test('AC5: syncReminders reject vẫn hoàn tất khôi phục (best-effort)', async () => {
  syncReminders.mockRejectedValue(new Error('scheduler down'));
  pick(makeFile({ transactions: [tx('n1'), tx('n2')] }));
  await renderBackup();
  await press('Chọn file để khôi phục');
  await press('Khôi phục');
  expect(syncReminders).toHaveBeenCalledTimes(1);
  expect(await db.getAllAsync('SELECT id FROM transactions ORDER BY id')).toEqual([{ id: 'n1' }, { id: 'n2' }]);
  expect(hasText('Đã khôi phục 2 bản ghi')).toBe(true);
  expect(hasText('Chưa khôi phục được dữ liệu. Thử lại.')).toBe(false);
});

test('AC6: file schema v1 (thiếu reminderInviteShownAt) vẫn khôi phục, nâng cấp settings', async () => {
  const { reminderInviteShownAt: _omit, ...v1Settings } = baseSettings;
  const data = {
    transactions: [tx('old1', { amount: 12000 })],
    monthlyBudgets: [budget('2026-08', 1500000)],
    settings: v1Settings,
    appMeta: { firstOpenDate: '2026-08-15' },
  };
  const checksum = createHash('sha256').update(serializeBackupData(data)).digest('hex');
  pick(JSON.stringify({ app: 'vi-kheo', schemaVersion: 1, exportedAt: '2026-08-20T08:00:00.000Z', checksum, data }));
  await renderBackup();
  await press('Chọn file để khôi phục');
  expect(spans()).toContain('File ngày 20/08/2026 · 1 giao dịch · 1 ngân sách tháng');
  await press('Khôi phục');

  expect((await db.getFirstAsync("SELECT amount FROM transactions WHERE id = 'old1'")).amount).toBe(12000);
  expect((await db.getFirstAsync("SELECT amount FROM monthly_budgets WHERE month = '2026-08'")).amount).toBe(1500000);
  const settings = await db.getFirstAsync('SELECT * FROM settings WHERE id = 1');
  expect(settings).toMatchObject({ reminder_enabled: 1, reminder_time: '20:30', week_starts_on: 'MONDAY', reminder_invite_shown_at: null });
  expect((await db.getFirstAsync('SELECT * FROM app_meta WHERE id = 1')).first_open_date).toBe('2026-08-15');
  expect((await db.getFirstAsync("SELECT schema_version FROM backup_records WHERE kind = 'IMPORT_JSON'")).schema_version).toBe(CURRENT_SCHEMA_VERSION);
  expect(hasText('Đã khôi phục 2 bản ghi')).toBe(true);
});

test('AC7 / EC-13: lỗi SQLite giữa chừng rollback toàn bộ, báo lỗi, mở khoá để thử lại', async () => {
  await insertTx('old', { amount: 11111, updatedAt: OLD });
  await insertBudget('2026-11', 2000000, OLD);
  await db.execAsync(`
    CREATE TRIGGER qa_force_fail BEFORE INSERT ON backup_records
    WHEN NEW.kind = 'IMPORT_JSON'
    BEGIN SELECT RAISE(ABORT, 'qa forced failure'); END;
  `);
  const before = await snapshotDb();
  pick(makeFile({
    transactions: [tx('old', { amount: 77777, updatedAt: NEW }), tx('fresh')],
    monthlyBudgets: [budget('2026-11', 5000000, NEW), budget('2026-12', 600000)],
    firstOpenDate: '2026-01-01',
  }));
  await renderBackup();
  await press('Chọn file để khôi phục');
  await press('Khôi phục');

  expect(hasText('Chưa khôi phục được dữ liệu. Thử lại.')).toBe(true);
  expect(hasText('Đã khôi phục 4 bản ghi')).toBe(false);
  expect(await snapshotDb()).toEqual(before);
  expect(syncReminders).not.toHaveBeenCalled();
  expect(dialogOpen()).toBe(false);
  expect(button('Chọn file để khôi phục').disabled).toBe(false);
  expect(button('Xuất file sao lưu (JSON)').disabled).toBe(false);

  // Thử lại sau khi hết lỗi thì thành công.
  await db.execAsync('DROP TRIGGER qa_force_fail');
  await press('Chọn file để khôi phục');
  await press('Khôi phục');
  expect(hasText('Đã khôi phục 4 bản ghi')).toBe(true);
  expect((await db.getFirstAsync("SELECT amount FROM transactions WHERE id = 'old'")).amount).toBe(77777);
});

test('Route: src/app/backup.tsx dùng BackupScreen và _layout.tsx đăng ký "backup"', () => {
  const fs = jest.requireActual('node:fs');
  const path = jest.requireActual('node:path');
  const repo = path.resolve(__dirname, '..');
  const route = fs.readFileSync(path.join(repo, 'src/app/backup.tsx'), 'utf8');
  expect(route).toMatch(/import \{ BackupScreen \} from '@\/screens\/BackupScreen'/);
  expect(route).toMatch(/export default function \w+\(\)/);
  expect(typeof jest.requireActual('@/screens/BackupScreen').BackupScreen).toBe('function');
  expect(fs.readFileSync(path.join(repo, 'src/app/_layout.tsx'), 'utf8')).toContain('<Stack.Screen name="backup" />');
});
