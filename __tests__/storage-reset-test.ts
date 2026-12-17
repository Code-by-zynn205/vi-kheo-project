import { ensureAppMeta } from '@/storage/appMeta';
import { createCategory, listCategories, mergeCategories, setCategoryHidden, updateCategory } from '@/storage/categories';
import { upsertCategoryBudget } from '@/storage/categoryBudgets';
import { initStorage } from '@/storage/db';
import { deleteAllData } from '@/storage/reset';
import { getSettings, updateSettings } from '@/storage/settings';
import { createTransferAtomic, reconcileWalletBalance } from '@/storage/transfers';
import { createWallet, listWallets, updateWallet } from '@/storage/wallets';
import { SEED_DEFAULT_WALLET } from '@/logic/wallets';
import { makeTestDb } from './helpers/sqljsDb';

let db: Awaited<ReturnType<typeof makeTestDb>>;

const stamp = '2026-11-30T10:00:00.000Z';

async function seed(): Promise<void> {
  const rows: [string, string, number, string | null][] = [
    ['t1', 'EXPENSE', 50000, null],
    ['t2', 'EXPENSE', 30000, null],
    ['t3', 'INCOME', 2000000, null],
    ['t4', 'EXPENSE', 20000, null],
    ['t5', 'EXPENSE', 10000, stamp],
  ];
  for (const [id, type, amount, deletedAt] of rows) {
    await db.runAsync(
      `INSERT INTO transactions (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, NULL, NULL, '2026-11-30', ?, ?, ?)`,
      [id, type, amount, stamp, stamp, deletedAt],
    );
  }
  for (const month of ['2026-10', '2026-11']) {
    await db.runAsync(
      `INSERT INTO monthly_budgets (month, amount, source, created_at, updated_at)
       VALUES (?, 3000000, 'MANUAL', ?, ?)`,
      [month, stamp, stamp],
    );
  }
  await updateSettings({ reminderEnabled: true, reminderTime: '20:30', onboardingDoneAt: stamp, reminderInviteShownAt: stamp });
  await ensureAppMeta('2026-11-01', () => 'install-old');
  await db.runAsync("INSERT INTO tags VALUES ('g1', 'do-an', 'do-an', 'primary', ?)", [stamp]);
  await db.runAsync("INSERT INTO transaction_tags VALUES ('t1', 'g1')");
}

async function count(table: string): Promise<number> {
  const row = await db.getFirstAsync<{ count: number }>(`SELECT COUNT(*) AS count FROM ${table}`);
  return row?.count ?? -1;
}

beforeEach(async () => {
  db = await makeTestDb();
  await initStorage(db);
  await seed();
});

afterEach(() => db.close());

test('D3 (AC6): xoá sạch giao dịch (kể cả xoá mềm), ngân sách, đặt lại cài đặt và app_meta', async () => {
  expect(await count('transactions')).toBe(5);
  await deleteAllData();

  expect(await count('transactions')).toBe(0);
  expect(await count('monthly_budgets')).toBe(0);
  expect(await count('app_meta')).toBe(0);
  expect(await count('tags')).toBe(0);
  expect(await count('transaction_tags')).toBe(0);
  expect(await getSettings()).toEqual({
    reminderEnabled: false,
    reminderTime: '21:00',
    weekStartsOn: 'MONDAY', // mặc định thực tế của schema (SPEC ghi 'MON', xem báo cáo)
    onboardingDoneAt: null,
    reminderInviteShownAt: null,
    budgetMode: 'DAILY_ALLOWANCE',
    themeMode: 'SYSTEM',
    defaultWalletId: 'wallet_default',
    backupReminderSnoozedUntil: null,
  });

  const fresh = await ensureAppMeta('2026-12-01', () => 'install-new');
  expect(fresh.installId).toBe('install-new');
  expect(fresh.installId).not.toBe('install-old');
  expect(fresh.firstOpenDate).toBe('2026-12-01');
});

test('D4 (AC7): lỗi ở bước cuối làm rollback toàn bộ, dữ liệu cũ còn nguyên', async () => {
  await db.execAsync(`
    CREATE TRIGGER fail_app_meta_delete BEFORE DELETE ON app_meta
    BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
  `);
  const before = {
    transactions: await db.getAllAsync('SELECT * FROM transactions ORDER BY id'),
    budgets: await db.getAllAsync('SELECT * FROM monthly_budgets ORDER BY month'),
    settings: await db.getAllAsync('SELECT * FROM settings'),
    appMeta: await db.getAllAsync('SELECT * FROM app_meta'),
    tags: await db.getAllAsync('SELECT * FROM tags'),
    links: await db.getAllAsync('SELECT * FROM transaction_tags'),
  };

  await expect(deleteAllData()).rejects.toThrow('simulated failure');

  expect(await db.getAllAsync('SELECT * FROM transactions ORDER BY id')).toEqual(before.transactions);
  expect(await db.getAllAsync('SELECT * FROM monthly_budgets ORDER BY month')).toEqual(before.budgets);
  expect(await db.getAllAsync('SELECT * FROM settings')).toEqual(before.settings);
  expect(await db.getAllAsync('SELECT * FROM app_meta')).toEqual(before.appMeta);
  expect(await db.getAllAsync('SELECT * FROM tags')).toEqual(before.tags);
  expect(await db.getAllAsync('SELECT * FROM transaction_tags')).toEqual(before.links);
  expect(before.tags).toHaveLength(1);
  expect(before.transactions).toHaveLength(5);
  expect(before.budgets).toHaveLength(2);
  expect(await getSettings()).toMatchObject({ reminderEnabled: true, reminderTime: '20:30', onboardingDoneAt: stamp });
  expect((await ensureAppMeta('2026-12-01', () => 'x')).installId).toBe('install-old');
});

async function seedRecurring(): Promise<void> {
  await db.runAsync(
    `INSERT INTO recurring_rules (id, type, amount, category_id, frequency, start_date, is_fixed_cost, next_due_date, created_at, updated_at)
     VALUES ('rule-1', 'EXPENSE', 1200000, 'nha_tro', 'MONTHLY', '2026-11-05', 1, '2026-12-05', ?, ?)`,
    [stamp, stamp],
  );
  await db.runAsync(
    `INSERT INTO recurring_occurrences (id, rule_id, due_date, expected_amount, status, created_at, updated_at)
     VALUES ('occ-1', 'rule-1', '2026-11-05', 1200000, 'PENDING', ?, ?)`,
    [stamp, stamp],
  );
  await db.runAsync(
    `INSERT INTO transactions (id, type, amount, category_id, note, date, created_at, updated_at, deleted_at, source, recurring_occurrence_id)
     VALUES ('t-rec', 'EXPENSE', 1200000, 'nha_tro', NULL, '2026-11-05', ?, ?, NULL, 'RECURRING', 'occ-1')`,
    [stamp, stamp],
  );
}

test('US09a: xoá toàn bộ dữ liệu cũng xoá quy tắc định kỳ và các lần phát sinh', async () => {
  await seedRecurring();
  expect(await count('recurring_rules')).toBe(1);
  expect(await count('recurring_occurrences')).toBe(1);

  await deleteAllData();

  expect(await count('recurring_rules')).toBe(0);
  expect(await count('recurring_occurrences')).toBe(0);
  expect(await count('transactions')).toBe(0);
});

test('US09a: lỗi giữa chừng rollback cả bảng định kỳ (cùng một withTransactionAsync)', async () => {
  await seedRecurring();
  await db.execAsync(`
    CREATE TRIGGER fail_rules_delete BEFORE DELETE ON recurring_rules
    BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
  `);

  await expect(deleteAllData()).rejects.toThrow('simulated failure');

  expect(await count('recurring_rules')).toBe(1);
  expect(await count('recurring_occurrences')).toBe(1);
  expect(await count('transactions')).toBe(6);
  expect(await count('monthly_budgets')).toBe(2);
});

async function seedSplit(): Promise<void> {
  await db.runAsync("INSERT INTO split_groups (id, name, created_at, updated_at) VALUES ('g1', 'Phòng 302', ?, ?)", [stamp, stamp]);
  await db.runAsync("INSERT INTO split_members (id, group_id, display_name, is_me, created_at) VALUES ('m1', 'g1', 'Tôi', 1, ?)", [stamp]);
  await db.runAsync("INSERT INTO split_members (id, group_id, display_name, is_me, created_at) VALUES ('m2', 'g1', 'An', 0, ?)", [stamp]);
  await db.runAsync(
    `INSERT INTO split_expenses (id, group_id, payer_member_id, amount, split_method, date, my_transaction_id, created_at)
     VALUES ('e1', 'g1', 'm1', 100000, 'EQUAL', '2026-11-30', 't-split', ?)`,
    [stamp],
  );
  await db.runAsync("INSERT INTO split_shares (id, expense_id, member_id, share_amount) VALUES ('s1', 'e1', 'm1', 50000)");
  await db.runAsync("INSERT INTO split_shares (id, expense_id, member_id, share_amount) VALUES ('s2', 'e1', 'm2', 50000)");
  await db.runAsync(
    `INSERT INTO settlements (id, group_id, from_member_id, to_member_id, amount, date, created_at)
     VALUES ('st1', 'g1', 'm2', 'm1', 50000, '2026-12-01', ?)`,
    [stamp],
  );
}

const SPLIT_TABLES = ['split_groups', 'split_members', 'split_expenses', 'split_shares', 'settlements'] as const;

test('US15: xoá toàn bộ dữ liệu cũng xoá nhóm, thành viên, khoản chung, phần chia và thanh toán', async () => {
  await seedSplit();
  expect(await count('split_groups')).toBe(1);
  expect(await count('split_members')).toBe(2);
  expect(await count('split_expenses')).toBe(1);
  expect(await count('split_shares')).toBe(2);
  expect(await count('settlements')).toBe(1);

  await deleteAllData();

  for (const table of SPLIT_TABLES) expect(await count(table)).toBe(0);
  expect(await count('transactions')).toBe(0);
});

test('US15: lỗi khi xoá bảng chia tiền nhóm rollback toàn bộ, kể cả giao dịch và ngân sách', async () => {
  await seedSplit();
  await db.execAsync(`
    CREATE TRIGGER fail_split_groups_delete BEFORE DELETE ON split_groups
    BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
  `);

  await expect(deleteAllData()).rejects.toThrow('simulated failure');

  expect(await count('split_groups')).toBe(1);
  expect(await count('split_members')).toBe(2);
  expect(await count('split_expenses')).toBe(1);
  expect(await count('split_shares')).toBe(2);
  expect(await count('settlements')).toBe(1);
  expect(await count('transactions')).toBe(5);
  expect(await count('monthly_budgets')).toBe(2);
});

async function seedSplits(): Promise<void> {
  await db.runAsync("UPDATE transactions SET has_splits = 1, exclude_from_report = 1 WHERE id = 't1'");
  await db.runAsync("INSERT INTO transaction_splits VALUES ('s1', 't1', 'an_uong', 30000, NULL)");
  await db.runAsync("INSERT INTO transaction_splits VALUES ('s2', 't1', 'khac', 20000, 'ghi chú')");
}

test('US22b: deleteAllData xoá cả transaction_splits', async () => {
  await seedSplits();
  expect(await count('transaction_splits')).toBe(2);

  await deleteAllData();

  expect(await count('transaction_splits')).toBe(0);
  expect(await count('transactions')).toBe(0);
});

test('US22b: lỗi giữa chừng rollback cả transaction_splits (cùng một withTransactionAsync)', async () => {
  await seedSplits();
  await db.execAsync(`
    CREATE TRIGGER fail_budgets_delete BEFORE DELETE ON monthly_budgets
    BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
  `);

  await expect(deleteAllData()).rejects.toThrow('simulated failure');

  expect(await count('transaction_splits')).toBe(2);
  expect(await count('transactions')).toBe(5);
});

async function seedGoals(): Promise<void> {
  await db.runAsync(
    `INSERT INTO savings_goals (id, name, target_amount, target_date, reserve_monthly, status, created_at, updated_at)
     VALUES ('goal-1', 'Mua laptop', 1000000, '2027-03-31', 1, 'ACTIVE', ?, ?)`,
    [stamp, stamp],
  );
  await db.runAsync(
    `INSERT INTO goal_contributions (id, goal_id, amount, date, direction, created_at)
     VALUES ('gc-1', 'goal-1', 300000, '2026-11-30', 'DEPOSIT', ?)`,
    [stamp],
  );
}

test('US11: xoá toàn bộ dữ liệu cũng xoá mục tiêu tiết kiệm và các lần góp/rút', async () => {
  await seedGoals();
  expect(await count('savings_goals')).toBe(1);
  expect(await count('goal_contributions')).toBe(1);

  await deleteAllData();

  expect(await count('savings_goals')).toBe(0);
  expect(await count('goal_contributions')).toBe(0);
  expect(await count('transactions')).toBe(0);
});

test('US11: lỗi giữa chừng rollback cả bảng mục tiêu (cùng một withTransactionAsync)', async () => {
  await seedGoals();
  await db.execAsync(`
    CREATE TRIGGER fail_goals_delete BEFORE DELETE ON savings_goals
    BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
  `);

  await expect(deleteAllData()).rejects.toThrow('simulated failure');

  expect(await count('savings_goals')).toBe(1);
  expect(await count('goal_contributions')).toBe(1);
  expect(await count('transactions')).toBe(5);
  expect(await count('monthly_budgets')).toBe(2);
});

async function seedDebts(): Promise<void> {
  await db.runAsync(
    `INSERT INTO debts (id, direction, counterparty_name, principal, start_date, created_at, updated_at)
     VALUES ('d1', 'I_OWE', 'Nam', 500000, '2026-11-20', ?, ?)`,
    [stamp, stamp],
  );
  await db.runAsync(
    `INSERT INTO debts (id, direction, counterparty_name, principal, start_date, status, created_at, updated_at, deleted_at)
     VALUES ('d2', 'OWED_TO_ME', 'Bình', 200000, '2026-11-21', 'FORGIVEN', ?, ?, ?)`,
    [stamp, stamp, stamp],
  );
  await db.runAsync(
    "INSERT INTO debt_payments (id, debt_id, amount, date, created_at) VALUES ('p1', 'd1', 200000, '2026-11-25', ?)",
    [stamp],
  );
}

test('US12: xoá toàn bộ dữ liệu cũng xoá khoản vay mượn (kể cả xoá mềm) và các lần trả', async () => {
  await seedDebts();
  expect(await count('debts')).toBe(2);
  expect(await count('debt_payments')).toBe(1);

  await deleteAllData();

  expect(await count('debts')).toBe(0);
  expect(await count('debt_payments')).toBe(0);
  expect(await count('transactions')).toBe(0);
});

test('US12: lỗi khi xoá bảng khoản vay rollback toàn bộ, kể cả giao dịch, ngân sách và lần trả', async () => {
  await seedDebts();
  await db.execAsync(`
    CREATE TRIGGER fail_debts_delete BEFORE DELETE ON debts
    BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
  `);

  await expect(deleteAllData()).rejects.toThrow('simulated failure');

  expect(await count('debts')).toBe(2);
  expect(await count('debt_payments')).toBe(1);
  expect(await count('transactions')).toBe(5);
  expect(await count('monthly_budgets')).toBe(2);
});

test('US23 + US14: xoá toàn bộ dữ liệu xoá danh mục tự tạo, lịch sử gộp, hạn mức và seed lại 7 danh mục hệ thống', async () => {
  const ids = ['c-1', 'c-2', 'm-1', 'b-1', 'b-2'];
  const newId = () => ids.shift() as string;
  const now = new Date('2026-11-30T10:00:00.000Z');
  const custom = await createCategory({ kind: 'EXPENSE', name: 'Game', iconKey: 'bolt', colorKey: 'primary' }, { now, newId });
  const other = await createCategory({ kind: 'EXPENSE', name: 'Phim', iconKey: 'target', colorKey: 'success' }, { now, newId });
  await updateCategory('khac', { name: 'Linh tinh' }, { now });
  await setCategoryHidden('an_uong', true, { now });
  await upsertCategoryBudget({ month: '2026-11', categoryId: custom.id, amount: 50_000 }, { now, newId });
  await upsertCategoryBudget({ month: '2026-11', categoryId: 'di_chuyen', amount: 70_000 }, { now, newId });
  await mergeCategories(custom.id, other.id, { now, newId });
  expect(await count('categories')).toBe(9);
  expect(await count('category_merges')).toBe(1);
  expect(await count('category_budgets')).toBe(2);

  await deleteAllData();

  expect(await count('category_merges')).toBe(0);
  expect(await count('category_budgets')).toBe(0);
  const categories = await listCategories({ includeHidden: true });
  expect(categories.map((c) => [c.id, c.name, c.isSystem, c.hidden, c.sortOrder])).toEqual([
    ['an_uong', 'Ăn uống', true, false, 1],
    ['di_chuyen', 'Di chuyển', true, false, 2],
    ['nha_tro', 'Nhà trọ & Điện nước', true, false, 3],
    ['hoc_tap', 'Học tập & Tài liệu', true, false, 4],
    ['mua_sam', 'Mua sắm & Sinh hoạt', true, false, 5],
    ['khac', 'Khác', true, false, 6],
    ['thu_nhap', 'Thu nhập', true, false, 1],
  ]);
});

test('US23 + US14: lỗi giữa chừng rollback cả danh mục, hạn mức và lịch sử gộp (cùng một withTransactionAsync)', async () => {
  const now = new Date('2026-11-30T10:00:00.000Z');
  const custom = await createCategory({ kind: 'EXPENSE', name: 'Game', iconKey: 'bolt', colorKey: 'primary' }, { now, newId: () => 'c-1' });
  await upsertCategoryBudget({ month: '2026-11', categoryId: custom.id, amount: 50_000 }, { now, newId: () => 'b-1' });
  await db.execAsync(`
    CREATE TRIGGER fail_categories_delete BEFORE DELETE ON categories
    BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
  `);

  await expect(deleteAllData()).rejects.toThrow('simulated failure');

  expect(await count('categories')).toBe(8);
  expect(await count('category_budgets')).toBe(1);
  expect(await count('transactions')).toBe(5);
});

test('US26: xoá dữ liệu đưa giờ nhắc, chế độ ngân sách và giao diện về mặc định', async () => {
  await initStorage(db);
  await updateSettings({ reminderEnabled: true, reminderTime: '22:15', budgetMode: 'MONTHLY_ONLY', themeMode: 'DARK' });
  expect(await getSettings()).toMatchObject({ reminderTime: '22:15', budgetMode: 'MONTHLY_ONLY', themeMode: 'DARK' });

  await deleteAllData();

  expect(await getSettings()).toMatchObject({
    reminderEnabled: false,
    reminderTime: '21:00',
    budgetMode: 'DAILY_ALLOWANCE',
    themeMode: 'SYSTEM',
  });
  expect(await db.getFirstAsync('SELECT budget_mode, theme_mode, reminder_time FROM settings WHERE id = 1')).toEqual({
    budget_mode: 'DAILY_ALLOWANCE',
    theme_mode: 'SYSTEM',
    reminder_time: '21:00',
  });
});

describe('US13: deleteAllData với đa ví', () => {
  test('xoá mọi ví, giao dịch chuyển tiền / đối chiếu, seed lại đúng ví mặc định và trỏ settings về ví đó', async () => {
    let n = 0;
    const deps = { now: new Date('2026-12-05T03:00:00.000Z'), newId: () => `r-${++n}` };
    const bank = await createWallet({ name: 'Bank', type: 'BANK', openingBalance: 500_000, setAsDefault: true }, deps);
    await createTransferAtomic({ fromWalletId: bank.id, toWalletId: 'wallet_default', amount: 100_000, date: '2026-12-05' }, deps);
    await reconcileWalletBalance({ walletId: 'wallet_default', actualBalance: 90_000, date: '2026-12-05' }, deps);
    await updateWallet('wallet_default', { name: 'Tiền mặt' });
    expect((await getSettings()).defaultWalletId).toBe(bank.id);

    await deleteAllData();

    expect(await listWallets({ includeArchived: true })).toEqual([SEED_DEFAULT_WALLET]);
    expect(await db.getFirstAsync('SELECT COUNT(*) AS c FROM transactions')).toEqual({ c: 0 });
    expect((await getSettings()).defaultWalletId).toBe('wallet_default');
    // Tạo lại ví cùng tên sau khi xoá không bị chặn trùng tên.
    await expect(createWallet({ name: 'Bank', type: 'BANK' }, deps)).resolves.toMatchObject({ name: 'Bank' });
  });

  test('lỗi giữa chừng → rollback, ví và ví mặc định còn nguyên', async () => {
    const bank = await createWallet({ name: 'Bank', type: 'BANK', setAsDefault: true }, { newId: () => 'bank-1' });
    await db.execAsync(`CREATE TRIGGER fail_wallets BEFORE DELETE ON wallets BEGIN SELECT RAISE(ABORT, 'boom'); END;`);
    await expect(deleteAllData()).rejects.toThrow('boom');
    expect((await listWallets()).map((w) => w.id)).toEqual(['wallet_default', bank.id]);
    expect((await getSettings()).defaultWalletId).toBe(bank.id);
  });
});
