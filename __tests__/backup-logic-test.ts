import { createHash } from 'node:crypto';
import {
  BACKUP_APP_ID,
  buildBackupFileName,
  buildBackupPayload,
  parseBackupJson,
  serializeBackupData,
  serializeTransactionsToCsv,
  upgradeBackupPayload,
  type BackupData,
  type BackupPayload,
} from '@/logic/backup';
import type { Transaction } from '@/types';

const stamp = '2026-11-30T10:00:00.000Z';

function tx(id: string, patch: Partial<Transaction> = {}): Transaction {
  return {
    id,
    type: 'EXPENSE',
    amount: 35_000,
    categoryId: 'an_uong',
    date: '2026-11-30',
    createdAt: stamp,
    updatedAt: stamp,
    deletedAt: null,
    ...patch,
  };
}

function makeData(): BackupData {
  return {
    transactions: [
      tx('t1', { note: 'phở' }),
      tx('t2', { type: 'INCOME', categoryId: null, amount: 2_000_000 }),
      tx('t3', { deletedAt: stamp }),
    ],
    monthlyBudgets: [{ month: '2026-11', amount: 3_000_000, source: 'MANUAL', createdAt: stamp, updatedAt: stamp }],
    settings: {
      reminderEnabled: true,
      reminderTime: '20:30',
      weekStartsOn: 'MONDAY',
      onboardingDoneAt: stamp,
      reminderInviteShownAt: stamp,
    },
    appMeta: { firstOpenDate: '2026-11-01' },
  };
}

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
const verify = (dataJson: string, expected: string) => sha256(dataJson) === expected;

function makeFile(data: BackupData = makeData(), schemaVersion = 3): string {
  return JSON.stringify(buildBackupPayload(data, schemaVersion, stamp, sha256(serializeBackupData(data))));
}

function withData(data: unknown): string {
  return JSON.stringify({ ...JSON.parse(makeFile()), data });
}

const INVALID = { ok: false, code: 'ERR_IMPORT_INVALID_FILE' };

describe('buildBackupFileName', () => {
  test('tên file theo ngày, nhận cả YYYYMMDD lẫn YYYY-MM-DD', () => {
    expect(buildBackupFileName('20261201', 'json')).toBe('vi-kheo-20261201.json');
    expect(buildBackupFileName('2026-12-01', 'csv')).toBe('vi-kheo-20261201.csv');
  });
});

describe('serializeTransactionsToCsv (B2)', () => {
  test('có BOM UTF-8, header đúng, bỏ giao dịch xoá mềm, không có installId', () => {
    const csv = serializeTransactionsToCsv(makeData().transactions);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1).split('\r\n')).toEqual([
      'date,type,categoryId,amount,note,createdAt',
      `2026-11-30,EXPENSE,an_uong,35000,phở,${stamp}`,
      `2026-11-30,INCOME,,2000000,,${stamp}`,
      '',
    ]);
    expect(csv).not.toMatch(/installId/i);
  });

  test('B2: escape dấu phẩy, nháy kép và xuống dòng theo RFC 4180, bỏ bản ghi đã xoá', () => {
    const note = 'Cơm, "ngon"\nxuống dòng';
    const csv = serializeTransactionsToCsv([
      tx('a', { note }),
      tx('b', { note: 'a\rb' }),
      tx('del', { deletedAt: stamp, note: 'đã xoá' }),
    ]);
    expect(csv).toContain(`,35000,"Cơm, ""ngon""\nxuống dòng",${stamp}\r\n`);
    expect(csv).toContain(',"a\rb",');
    expect(csv).not.toContain('đã xoá');
  });

  test('danh sách rỗng chỉ có BOM và header', () => {
    expect(serializeTransactionsToCsv([])).toBe('\uFEFFdate,type,categoryId,amount,note,createdAt\r\n');
  });
});

describe('buildBackupPayload & serializeBackupData (BR-128)', () => {
  test('không lọt installId dù đầu vào có trường lạ', () => {
    const dirty = {
      ...makeData(),
      appMeta: { firstOpenDate: '2026-11-01', installId: 'secret-install' },
    } as unknown as BackupData;
    const payload = buildBackupPayload(dirty, 3, stamp, 'abc');
    expect(JSON.stringify(payload)).not.toContain('secret-install');
    expect(JSON.stringify(payload)).not.toMatch(/installId/);
    expect(payload).toMatchObject({ app: BACKUP_APP_ID, schemaVersion: 3, exportedAt: stamp, checksum: 'abc' });
    expect(payload.data.appMeta).toEqual({ firstOpenDate: '2026-11-01' });
  });

  test('serialize ổn định: không phụ thuộc thứ tự khoá và vòng JSON giữ nguyên chuỗi', () => {
    const data = makeData();
    const shuffled: BackupData = {
      appMeta: data.appMeta,
      settings: data.settings,
      monthlyBudgets: data.monthlyBudgets,
      transactions: data.transactions.map((t) => Object.fromEntries(Object.entries(t).reverse()) as unknown as Transaction),
    };
    expect(serializeBackupData(shuffled)).toBe(serializeBackupData(data));
    const roundTrip = JSON.parse(JSON.stringify(data)) as BackupData;
    expect(serializeBackupData(roundTrip)).toBe(serializeBackupData(data));
  });
});

describe('parseBackupJson', () => {
  test('file hợp lệ, checksum đúng → ok', () => {
    const result = parseBackupJson(makeFile(), 3, verify);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.data.transactions).toHaveLength(3);
      expect(result.payload.schemaVersion).toBe(3);
    }
  });

  test('chấp nhận file có BOM đầu và không truyền verifyChecksum', () => {
    expect(parseBackupJson(`\uFEFF${makeFile()}`, 3).ok).toBe(true);
  });

  test('B3: schemaVersion = 999 → ERR_IMPORT_NEWER_SCHEMA (kể cả khi phần data khác cấu trúc hiện tại)', () => {
    const raw = JSON.stringify({ app: 'vi-kheo', schemaVersion: 999, exportedAt: stamp, checksum: 'x', data: { future: true } });
    expect(parseBackupJson(raw, 3, verify)).toEqual({ ok: false, code: 'ERR_IMPORT_NEWER_SCHEMA' });
    expect(parseBackupJson(makeFile(makeData(), 4), 3, verify)).toEqual({ ok: false, code: 'ERR_IMPORT_NEWER_SCHEMA' });
  });

  test('checksum sai (dữ liệu bị sửa) → ERR_IMPORT_INVALID_FILE', () => {
    const payload = JSON.parse(makeFile()) as BackupPayload;
    payload.data.transactions[0].amount = 1;
    expect(parseBackupJson(JSON.stringify(payload), 3, verify)).toEqual(INVALID);
  });

  test.each([
    ['không phải JSON', '{"app": "vi-kheo", '],
    ['rỗng', ''],
    ['mảng', '[]'],
    ['sai app', JSON.stringify({ ...JSON.parse(makeFile()), app: 'khac' })],
    ['schemaVersion bằng 0', JSON.stringify({ ...JSON.parse(makeFile()), schemaVersion: 0 })],
    ['schemaVersion là chuỗi', JSON.stringify({ ...JSON.parse(makeFile()), schemaVersion: '3' })],
    ['thiếu data', JSON.stringify({ app: 'vi-kheo', schemaVersion: 3, exportedAt: stamp, checksum: 'x' })],
    ['thiếu checksum', JSON.stringify({ ...JSON.parse(makeFile()), checksum: undefined })],
    ['transactions không phải mảng', withData({ ...makeData(), transactions: {} })],
    ['thiếu monthlyBudgets', withData({ ...makeData(), monthlyBudgets: undefined })],
    ['thiếu settings', withData({ ...makeData(), settings: undefined })],
    ['thiếu appMeta.firstOpenDate', withData({ ...makeData(), appMeta: {} })],
    ['giao dịch có số tiền ngoài khoảng', withData({ ...makeData(), transactions: [tx('x', { amount: 0 })] })],
    ['giao dịch sai loại', withData({ ...makeData(), transactions: [tx('x', { type: 'expense' as 'EXPENSE' })] })],
  ])('file hỏng (%s) → ERR_IMPORT_INVALID_FILE', (_name, raw) => {
    expect(parseBackupJson(raw, 3, verify)).toEqual(INVALID);
  });
});

describe('upgradeBackupPayload (B5)', () => {
  function v1Payload(): BackupPayload {
    const data = makeData();
    // v1: settings chưa có reminderInviteShownAt.
    const { reminderInviteShownAt: _omit, ...v1Settings } = data.settings;
    return {
      app: 'vi-kheo',
      schemaVersion: 1,
      exportedAt: stamp,
      checksum: 'chk',
      data: { ...data, settings: v1Settings as BackupData['settings'] },
    };
  }

  test('v1 → v3: thêm reminderInviteShownAt = null, weekStartsOn = MONDAY, giữ nguyên mọi trường khác', () => {
    const v1 = v1Payload();
    const upgraded = upgradeBackupPayload(v1, 3);
    expect(upgraded.schemaVersion).toBe(3);
    expect(upgraded.data.settings).toEqual({ ...makeData().settings, reminderInviteShownAt: null });
    expect(upgraded.data.transactions).toEqual(v1.data.transactions);
    expect(upgraded.data.monthlyBudgets).toEqual(v1.data.monthlyBudgets);
    expect(upgraded.data.appMeta).toEqual(v1.data.appMeta);
    expect(upgraded.checksum).toBe('chk');
    expect(v1.schemaVersion).toBe(1); // không đổi đầu vào
    expect('reminderInviteShownAt' in v1.data.settings).toBe(false);
  });

  test('payload đã ở phiên bản đích giữ nguyên dữ liệu và không hạ schemaVersion', () => {
    const payload = JSON.parse(makeFile()) as BackupPayload;
    expect(upgradeBackupPayload(payload, 3)).toEqual(payload);
    expect(upgradeBackupPayload(payload, 2).schemaVersion).toBe(3);
  });

  test('file v1 thiếu reminderInviteShownAt vẫn qua parseBackupJson rồi nâng cấp được', () => {
    const v1 = v1Payload();
    const raw = JSON.stringify({ ...v1, checksum: sha256(serializeBackupData(v1.data)) });
    const parsed = parseBackupJson(raw, 3, verify);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(upgradeBackupPayload(parsed.payload, 3).data.settings.reminderInviteShownAt).toBeNull();
  });
});

describe('US26: budgetMode / themeMode trong sao lưu (tương thích ngược)', () => {
  test('mặc định (vắng hoặc DAILY_ALLOWANCE / SYSTEM) → JSON và checksum giữ nguyên như v1–v10', () => {
    const legacy = makeData();
    const withDefaults: BackupData = {
      ...legacy,
      settings: { ...legacy.settings, budgetMode: 'DAILY_ALLOWANCE', themeMode: 'SYSTEM' },
    };
    expect(serializeBackupData(withDefaults)).toBe(serializeBackupData(legacy));
    expect(serializeBackupData(legacy)).not.toContain('budgetMode');
    expect(serializeBackupData(legacy)).not.toContain('themeMode');
  });

  test('khác mặc định → được ghi vào JSON, đọc lại đúng', () => {
    const base = makeData();
    const data: BackupData = { ...base, settings: { ...base.settings, budgetMode: 'MONTHLY_ONLY', themeMode: 'DARK' } };
    const json = serializeBackupData(data);
    expect(JSON.parse(json).settings).toMatchObject({ budgetMode: 'MONTHLY_ONLY', themeMode: 'DARK' });
    const result = parseBackupJson(makeFile(data, 11), 11, verify);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.payload.data.settings).toMatchObject({ budgetMode: 'MONTHLY_ONLY', themeMode: 'DARK' });
  });

  test('chỉ ghi trường khác mặc định', () => {
    const base = makeData();
    const onlyTheme = serializeBackupData({ ...base, settings: { ...base.settings, themeMode: 'LIGHT' } });
    expect(JSON.parse(onlyTheme).settings.themeMode).toBe('LIGHT');
    expect(onlyTheme).not.toContain('budgetMode');
  });

  test('budgetMode / themeMode lạ → file không hợp lệ', () => {
    const base = makeData();
    for (const settings of [
      { ...base.settings, budgetMode: 'WEEKLY' },
      { ...base.settings, themeMode: 'BLUE' },
      { ...base.settings, themeMode: null },
    ]) {
      const raw = withData({ ...base, settings });
      const result = parseBackupJson(raw, 11, () => true);
      expect(result).toMatchObject({ ok: false });
    }
  });
});

describe('US13: ví, chuyển tiền, điều chỉnh số dư trong sao lưu (tương thích ngược)', () => {
  const wallet = {
    id: 'bank', name: 'Vietcombank', normalizedName: 'vietcombank', type: 'BANK' as const, openingBalance: 500_000,
    includeInBudget: true, status: 'ACTIVE' as const, sortOrder: 2, createdAt: stamp, updatedAt: stamp,
  };

  test('giá trị mặc định (walletId = wallet_default, peer/delta null, defaultWalletId mặc định, không có wallets) → JSON & checksum như v1–v11', () => {
    const legacy = makeData();
    const withDefaults: BackupData = {
      ...legacy,
      transactions: legacy.transactions.map((t) => ({ ...t, walletId: 'wallet_default', transferPeerId: null, signedDelta: null })),
      settings: { ...legacy.settings, defaultWalletId: 'wallet_default' },
    };
    const json = serializeBackupData(withDefaults);
    expect(json).toBe(serializeBackupData(legacy));
    expect(sha256(json)).toBe(sha256(serializeBackupData(legacy)));
    for (const key of ['walletId', 'transferPeerId', 'signedDelta', 'defaultWalletId', 'wallets']) expect(json).not.toContain(key);
    expect(serializeBackupData({ ...legacy, wallets: [] })).toBe(serializeBackupData(legacy));
  });

  test('khác mặc định → ghi đủ walletId / transferPeerId / signedDelta / defaultWalletId / wallets và đọc lại đúng', () => {
    const base = makeData();
    const data: BackupData = {
      ...base,
      transactions: [
        tx('o1', { type: 'TRANSFER_OUT', categoryId: null, amount: 300_000, transferPeerId: 'i1' }),
        tx('i1', { type: 'TRANSFER_IN', categoryId: null, amount: 300_000, walletId: 'bank', transferPeerId: 'o1' }),
        tx('a1', { type: 'ADJUSTMENT', categoryId: null, amount: 500_000_000, walletId: 'bank', signedDelta: 500_000_000 }),
        tx('a2', { type: 'ADJUSTMENT', categoryId: null, amount: 15_000, signedDelta: -15_000 }),
      ],
      settings: { ...base.settings, defaultWalletId: 'bank' },
      wallets: [wallet],
    };
    const parsed = JSON.parse(serializeBackupData(data));
    expect(parsed.transactions[0]).toMatchObject({ type: 'TRANSFER_OUT', transferPeerId: 'i1' });
    expect(parsed.transactions[0]).not.toHaveProperty('walletId');
    expect(parsed.transactions[1]).toMatchObject({ walletId: 'bank', transferPeerId: 'o1' });
    expect(parsed.transactions[3]).toMatchObject({ signedDelta: -15_000 });
    expect(parsed.settings.defaultWalletId).toBe('bank');
    expect(parsed.wallets).toEqual([wallet]);

    const result = parseBackupJson(makeFile(data, 12), 12, verify);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.data.wallets).toEqual([wallet]);
      expect(result.payload.data.transactions.map((t) => t.type)).toEqual(['TRANSFER_OUT', 'TRANSFER_IN', 'ADJUSTMENT', 'ADJUSTMENT']);
    }
  });

  test.each([
    ['loại giao dịch lạ', { transactions: [tx('x', { type: 'REFUND' as never })] }],
    ['khoản chi > 99.999.999', { transactions: [tx('x', { amount: 100_000_000 })] }],
    ['điều chỉnh > 999.999.999', { transactions: [tx('x', { type: 'ADJUSTMENT', amount: 1_000_000_000 })] }],
    ['walletId rỗng', { transactions: [tx('x', { walletId: '' })] }],
    ['signedDelta = 0', { transactions: [tx('x', { type: 'ADJUSTMENT', signedDelta: 0 })] }],
    ['signedDelta lẻ', { transactions: [tx('x', { type: 'ADJUSTMENT', signedDelta: 1.5 })] }],
    ['defaultWalletId rỗng', { settings: { ...makeData().settings, defaultWalletId: '' } }],
    ['ví loại lạ', { wallets: [{ ...wallet, type: 'CRYPTO' as never }] }],
    ['ví tên 31 ký tự', { wallets: [{ ...wallet, name: 'a'.repeat(31) }] }],
    ['ví số dư ban đầu âm', { wallets: [{ ...wallet, openingBalance: -1 }] }],
    ['ví trạng thái lạ', { wallets: [{ ...wallet, status: 'DELETED' as never }] }],
  ])('%s → ERR_IMPORT_INVALID_FILE', (_label, patch) => {
    const raw = withData({ ...makeData(), ...patch } as BackupData);
    expect(parseBackupJson(raw, 12, () => true)).toEqual({ ok: false, code: 'ERR_IMPORT_INVALID_FILE' });
  });

  test('quy tắc định kỳ vẫn chỉ nhận EXPENSE / INCOME', () => {
    const base = makeData();
    const rule = {
      id: 'r1', type: 'TRANSFER_OUT', amount: 1_000, amountIsEstimate: false, categoryId: null, note: null,
      frequency: 'MONTHLY', interval: 1, startDate: '2026-11-01', endDate: null, maxOccurrences: null, dayOfMonth: 1,
      postingMode: 'CONFIRM', remindDaysBefore: 0, isFixedCost: false, nextDueDate: '2026-12-01', generatedCount: 1,
      status: 'ACTIVE', createdAt: stamp, updatedAt: stamp,
    };
    expect(parseBackupJson(withData({ ...base, recurringRules: [rule] } as never), 12, () => true)).toMatchObject({ ok: false });
  });

  test('CSV ghi đúng loại chuyển tiền / điều chỉnh', () => {
    const csv = serializeTransactionsToCsv([
      tx('o1', { type: 'TRANSFER_OUT', categoryId: null, amount: 300_000, transferPeerId: 'i1' }),
      tx('a1', { type: 'ADJUSTMENT', categoryId: null, amount: 15_000, signedDelta: -15_000 }),
    ]);
    expect(csv).toContain('2026-11-30,TRANSFER_OUT,,300000,,');
    expect(csv).toContain('2026-11-30,ADJUSTMENT,,15000,,');
  });
});
