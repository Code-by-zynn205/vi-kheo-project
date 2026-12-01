import { JSDOM } from 'jsdom';
import { act } from 'react';
import { HomeScreen } from '@/screens/HomeScreen';
import { useAppBootstrap } from '@/hooks/useAppBootstrap';
import { createMonthlyBudget } from '@/logic/budgetForm';
import { getBudget, getPreviousBudget, setBudget } from '@/storage/budgets';
import { initStorage } from '@/storage/db';
import { openAppDb } from '@/storage/openAppDb';
import * as transactions from '@/storage/transactions';
import { makeTestDb } from './helpers/sqljsDb';

// US21 (AC1-AC5) và US16 (AC1-AC6): màn Home thật + hook thật + storage thật trên sql.js.
// Chỉ thay phần trình bày native bằng DOM; không mock storage/logic.
jest.mock('react-native', () => {
  const { useImperativeHandle } = jest.requireActual('react');
  const scrollToIndex = jest.fn();
  return {
    AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
    StyleSheet: { create: (styles) => styles },
    useWindowDimensions: () => ({ width: 360 }),
    View: ({ children, accessibilityLabel, accessibilityRole }) => (
      <div aria-label={accessibilityLabel} role={accessibilityRole}>{children}</div>
    ),
    Text: ({ children }) => <span>{children}</span>,
    Pressable: ({ onPress, disabled, accessibilityLabel, children }) => (
      <button onClick={onPress} disabled={disabled} aria-label={accessibilityLabel}>{children}</button>
    ),
    ScrollView: ({ children }) => <div>{children}</div>,
    FlatList: ({ ref, data, renderItem, keyExtractor, ListHeaderComponent }) => {
      useImperativeHandle(ref, () => ({ scrollToIndex }), []);
      return (
        <div>
          {ListHeaderComponent}
          {data.map((item, index) => <div key={keyExtractor(item)}>{renderItem({ item, index })}</div>)}
        </div>
      );
    },
  };
});
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }) => <div>{children}</div> }));
jest.mock('@/reminder/scheduler', () => ({
  syncReminders: jest.fn().mockResolvedValue(undefined),
  subscribeReminderTap: jest.fn(() => () => {}),
}));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  return {
    useRouter: () => router,
    useLocalSearchParams: () => ({}),
    useFocusEffect: (callback) => useEffect(callback, [callback]),
  };
});
jest.mock('@/storage/openAppDb', () => ({ openAppDb: jest.fn() }));
jest.mock('@/storage/appMeta', () => ({ ensureAppMeta: jest.fn() }));
jest.mock('@/storage/budgets', () => {
  const actual = jest.requireActual('@/storage/budgets');
  return { ...actual, getPreviousBudget: jest.fn(actual.getPreviousBudget) };
});

const DAY = 24 * 60 * 60 * 1000;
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
  openAppDb.mockReset().mockResolvedValue(db);
  jest.useFakeTimers();
  setNow(2026, 10, 20);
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

function setNow(year, monthIndex, day, hour = 9, minute = 0, second = 0) {
  jest.setSystemTime(new Date(year, monthIndex, day, hour, minute, second));
}

async function writeBudget(date, amount) {
  await setBudget(createMonthlyBudget({ amount, source: 'MANUAL' }, new Date(`${date}T09:00:00+07:00`)));
}

async function writeEntry(id, date, amount, type = 'EXPENSE', deletedAt = null) {
  const timestamp = `${date}T02:00:00.000Z`;
  await transactions.saveTransaction({
    id, date, amount, type, categoryId: type === 'EXPENSE' ? 'an_uong' : null,
    createdAt: timestamp, updatedAt: timestamp, deletedAt,
  });
}

const text = (copy) => [...container.querySelectorAll('span')].find((node) => node.textContent === copy);
const button = (label) => container.querySelector(`button[aria-label="${label}"]`);

async function renderHome() {
  await act(async () => root.render(<HomeScreen />));
}

const streakTitle = (n) => `Chuỗi ${n} ngày ghi chép liên tiếp`;
const loggedCaption = 'Hôm nay đã ghi chép';
const keepCaption = 'Ghi 1 khoản hôm nay để giữ chuỗi';
const streakCopies = () => [...container.querySelectorAll('span')]
  .filter((node) => node.textContent.startsWith('Chuỗi '));

describe('US21 AC1 (Q17): OUT_OF_BUDGET hiện số vượt ngân sách tháng', () => {
  test('TC5+: ngân sách 3.000.000đ, 25/11, chi trước 3.100.000đ, chi hôm nay 30.000đ', async () => {
    setNow(2026, 10, 25);
    await writeBudget('2026-11-01', 3_000_000);
    await writeEntry('truoc', '2026-11-24', 3_100_000);
    await writeEntry('nay', '2026-11-25', 30_000);
    await renderHome();
    expect(text('0đ')).toBeDefined();
    expect(text('Đã vượt ngân sách tháng 130.000đ')).toBeDefined();
    expect(text('Đã dùng hết ngân sách tháng')).toBeUndefined();
  });

  test('quỹ đầu ngày = 0 và chi hôm nay = 0 (overBy = 0) giữ câu "Đã dùng hết ngân sách tháng"', async () => {
    setNow(2026, 10, 25);
    await writeBudget('2026-11-01', 3_000_000);
    await writeEntry('truoc', '2026-11-24', 3_000_000);
    await renderHome();
    expect(text('0đ')).toBeDefined();
    expect(text('Đã dùng hết ngân sách tháng')).toBeDefined();
    expect(container.textContent).not.toContain('Đã vượt ngân sách tháng');
  });

  test('quỹ âm 100.000đ, chưa chi hôm nay: nói rõ số vượt 100.000đ', async () => {
    setNow(2026, 10, 25);
    await writeBudget('2026-11-01', 3_000_000);
    await writeEntry('truoc', '2026-11-24', 3_100_000);
    await renderHome();
    expect(text('Đã vượt ngân sách tháng 100.000đ')).toBeDefined();
  });
});

describe('US21 AC2 (Q18/TC17): dayLimit = 0', () => {
  test('chi trước 2.990.000đ, 02/11, chi hôm nay 20.000đ → OVER', async () => {
    setNow(2026, 10, 2);
    await writeBudget('2026-11-01', 3_000_000);
    await writeEntry('truoc', '2026-11-01', 2_990_000);
    await writeEntry('nay', '2026-11-02', 20_000);
    await renderHome();
    expect(text('−20.000đ')).toBeDefined();
    expect(text('Đã vượt 20.000đ')).toBeDefined();
  });

  test('chưa chi hôm nay → WARNING "Sắp chạm hạn mức hôm nay"', async () => {
    setNow(2026, 10, 2);
    await writeBudget('2026-11-01', 3_000_000);
    await writeEntry('truoc', '2026-11-01', 2_990_000);
    await renderHome();
    expect(text('Sắp chạm hạn mức hôm nay')).toBeDefined();
    expect(container.textContent).not.toContain('Đã vượt');
  });
});

describe('US21 AC3: NewMonth và Review Focus #3', () => {
  test('tháng mới chưa có ngân sách, tháng trước 3.000.000đ → gợi ý + nút đặt ngân sách', async () => {
    setNow(2026, 11, 1);
    await writeBudget('2026-11-05', 3_000_000);
    await renderHome();
    expect(getPreviousBudget).toHaveBeenCalledWith('2026-12');
    expect(text('Đặt ngân sách để biết hôm nay được tiêu bao nhiêu')).toBeDefined();
    expect(text('Tháng trước bạn đặt 3.000.000đ')).toBeDefined();
    expect(button('Đặt ngân sách tháng')).not.toBeNull();
  });

  test('tháng mới chưa có ngân sách và tháng trước cũng không có → không có gợi ý', async () => {
    setNow(2026, 11, 1);
    await renderHome();
    expect(container.textContent).not.toContain('Tháng trước bạn đặt');
    expect(button('Đặt ngân sách tháng')).not.toBeNull();
  });

  test('tháng 12 ĐÃ có ngân sách → getPreviousBudget KHÔNG được gọi', async () => {
    setNow(2026, 11, 1);
    await writeBudget('2026-11-05', 3_000_000);
    await writeBudget('2026-12-01', 2_000_000);
    expect((await getBudget('2026-12')).amount).toBe(2_000_000);
    getPreviousBudget.mockClear();
    await renderHome();
    expect(getPreviousBudget).toHaveBeenCalledTimes(0);
    expect(container.textContent).not.toContain('Tháng trước bạn đặt');
    expect(text('Hôm nay còn được tiêu')).toBeDefined();
  });
});

describe('US21 AC4: purge khoản xoá mềm quá 30 ngày khi khởi động', () => {
  function Probe() {
    const state = useAppBootstrap();
    return <span>{`status:${state.status}`}</span>;
  }

  async function seedThree() {
    const now = Date.now();
    await writeEntry('cu-31', '2026-10-01', 10_000, 'EXPENSE', new Date(now - 31 * DAY).toISOString());
    await writeEntry('moi-5', '2026-11-10', 20_000, 'EXPENSE', new Date(now - 5 * DAY).toISOString());
    await writeEntry('song', '2026-11-12', 30_000);
  }

  const rowIds = async () =>
    (await db.getAllAsync('SELECT id FROM transactions ORDER BY id')).map((row) => row.id);

  test('chỉ bản xoá mềm 31 ngày bị xoá vật lý; bootstrap vẫn ready', async () => {
    await seedThree();
    await act(async () => root.render(<Probe />));
    expect(text('status:ready')).toBeDefined();
    expect(await rowIds()).toEqual(['moi-5', 'song']);
  });

  test('lỗi purge không chặn bootstrap', async () => {
    await seedThree();
    const spy = jest.spyOn(transactions, 'purgeDeletedTransactions').mockRejectedValue(new Error('disk'));
    await act(async () => root.render(<Probe />));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(text('status:ready')).toBeDefined();
    expect(await rowIds()).toEqual(['cu-31', 'moi-5', 'song']);
    spy.mockRestore();
  });

  test('purgeDeletedTransactions trả số dòng đã xoá theo cutoff 30 ngày', async () => {
    await seedThree();
    const cutoff = new Date(Date.now() - 30 * DAY).toISOString();
    expect(await transactions.purgeDeletedTransactions(cutoff)).toBe(1);
    expect(await transactions.purgeDeletedTransactions(cutoff)).toBe(0);
  });
});

describe('US16 StreakCard trên Home', () => {
  test('AC1: có 18, 19, 20/11 → chuỗi 3 ngày và "Hôm nay đã ghi chép"', async () => {
    for (const d of ['18', '19', '20']) await writeEntry(`e${d}`, `2026-11-${d}`, 10_000);
    await renderHome();
    expect(text(streakTitle(3))).toBeDefined();
    expect(text(loggedCaption)).toBeDefined();
    expect(text(keepCaption)).toBeUndefined();
  });

  test('AC2: hôm nay trống nhưng 18, 19/11 có ghi → vẫn hiện chuỗi 2 ngày + lời nhắc giữ chuỗi', async () => {
    await writeEntry('e18', '2026-11-18', 10_000);
    await writeEntry('e19', '2026-11-19', 10_000);
    await renderHome();
    expect(text(streakTitle(2))).toBeDefined();
    expect(text(keepCaption)).toBeDefined();
    expect(text(loggedCaption)).toBeUndefined();
  });

  test('AC3: chỉ có ngày 18/11 (hôm nay và hôm qua trống) → ẩn StreakCard', async () => {
    await writeEntry('e18', '2026-11-18', 10_000);
    await renderHome();
    expect(streakCopies()).toHaveLength(0);
    expect(text(keepCaption)).toBeUndefined();
    expect(text(loggedCaption)).toBeUndefined();
  });

  test('AC4: khoản ngày 19/11 đã xoá mềm không tính → chuỗi ẩn', async () => {
    await writeEntry('e18', '2026-11-18', 10_000);
    await writeEntry('e19', '2026-11-19', 10_000);
    await transactions.deleteTransaction('e19');
    await renderHome();
    expect(streakCopies()).toHaveLength(0);
  });

  test('AC4: xoá khoản duy nhất của hôm nay → chuỗi tụt về các ngày còn lại', async () => {
    await writeEntry('e18', '2026-11-18', 10_000);
    await writeEntry('e19', '2026-11-19', 10_000);
    await writeEntry('e20', '2026-11-20', 10_000);
    await transactions.deleteTransaction('e20');
    await renderHome();
    expect(text(streakTitle(2))).toBeDefined();
    expect(text(keepCaption)).toBeDefined();
  });

  test('AC6: thu nhập cũng tính là ngày có ghi chép', async () => {
    await writeEntry('e19', '2026-11-19', 10_000);
    await writeEntry('e20', '2026-11-20', 500_000, 'INCOME');
    await renderHome();
    expect(text(streakTitle(2))).toBeDefined();
    expect(text(loggedCaption)).toBeDefined();
  });

  test('ngày tương lai không làm tăng chuỗi', async () => {
    await writeEntry('e19', '2026-11-19', 10_000);
    await writeEntry('e21', '2026-11-21', 10_000);
    await writeEntry('e22', '2026-11-22', 10_000);
    await renderHome();
    expect(text(streakTitle(1))).toBeDefined();
    expect(text(keepCaption)).toBeDefined();
  });

  test('qua 00:00 (20/11 → 21/11): StreakCard đổi từ "đã ghi chép" sang "giữ chuỗi"', async () => {
    setNow(2026, 10, 20, 23, 59, 59);
    for (const d of ['18', '19', '20']) await writeEntry(`e${d}`, `2026-11-${d}`, 10_000);
    await renderHome();
    expect(text(streakTitle(3))).toBeDefined();
    expect(text(loggedCaption)).toBeDefined();
    await act(async () => jest.advanceTimersByTime(1100));
    expect(text('Thứ Bảy, 21/11')).toBeDefined();
    expect(text(streakTitle(3))).toBeDefined();
    expect(text(keepCaption)).toBeDefined();
    expect(text(loggedCaption)).toBeUndefined();
  });
});
