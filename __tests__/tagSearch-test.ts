import {
  MAX_TAG_LENGTH,
  MAX_TAGS_PER_TRANSACTION,
  filterTransactions,
  hasActiveFilter,
  normalizeTagName,
  stripVietnameseDiacritics,
} from '@/logic/tagSearch';
import type { Tag, Transaction } from '@/types';

const STAMP = '2026-12-01T01:00:00.000Z';

function tag(id: string, name: string): Tag {
  return { id, name, normalizedName: stripVietnameseDiacritics(name), color: 'primary', createdAt: STAMP };
}

function tx(id: string, patch: Partial<Transaction> = {}): Transaction {
  return {
    id,
    type: 'EXPENSE',
    amount: 10_000,
    categoryId: 'an_uong',
    date: '2026-12-01',
    createdAt: STAMP,
    updatedAt: STAMP,
    deletedAt: null,
    ...patch,
  };
}

describe('hằng số', () => {
  test('giới hạn độ dài và số nhãn', () => {
    expect(MAX_TAG_LENGTH).toBe(20);
    expect(MAX_TAGS_PER_TRANSACTION).toBe(5);
  });
});

describe('stripVietnameseDiacritics (Review Focus #1)', () => {
  test.each([
    ['Đồ Án', 'do an'],
    ['Cơm trưa', 'com trua'],
    ['đ', 'd'],
    ['Đ', 'd'],
    ['ĐÔNG ĐÚC', 'dong duc'],
    ['  Cà   phê \t sữa  ', 'ca phe sua'],
    ['Nguyễn Thị Hồng', 'nguyen thi hong'],
    ['cuoi-tuan', 'cuoi-tuan'],
    ['', ''],
  ])('%j → %j', (input, expected) => {
    expect(stripVietnameseDiacritics(input)).toBe(expected);
  });

  test('dấu kết hợp (NFD) cho kết quả giống dạng dựng sẵn (NFC)', () => {
    const nfd = 'Cơm trưa'.normalize('NFD');
    expect(nfd).not.toBe('Cơm trưa'.normalize('NFC'));
    expect(stripVietnameseDiacritics(nfd)).toBe('com trua');
  });
});

describe('normalizeTagName (TG1)', () => {
  test('TG1: "#  Đồ Án  " → name "Đồ Án", normalizedName "do an"', () => {
    expect(normalizeTagName('#  Đồ Án  ')).toEqual({ ok: true, name: 'Đồ Án', normalizedName: 'do an' });
  });

  test('AC1: "#cuoi-tuan  " → "cuoi-tuan"; "CUOI-TUAN" có cùng normalizedName', () => {
    expect(normalizeTagName('#cuoi-tuan  ')).toEqual({ ok: true, name: 'cuoi-tuan', normalizedName: 'cuoi-tuan' });
    expect(normalizeTagName('CUOI-TUAN')).toMatchObject({ ok: true, normalizedName: 'cuoi-tuan' });
  });

  test('bỏ mọi dấu # ở đầu và gộp khoảng trắng giữa', () => {
    expect(normalizeTagName('##  Cà    phê  ')).toEqual({ ok: true, name: 'Cà phê', normalizedName: 'ca phe' });
    expect(normalizeTagName('a#b')).toMatchObject({ ok: true, name: 'a#b' });
  });

  test.each(['', '   ', '#', '##   '])('%j → ERR_TAG_EMPTY', (raw) => {
    expect(normalizeTagName(raw)).toEqual({ ok: false, code: 'ERR_TAG_EMPTY' });
  });

  test('đúng 20 ký tự hợp lệ, 21 ký tự → ERR_TAG_TOO_LONG', () => {
    expect(normalizeTagName('#' + 'a'.repeat(20))).toMatchObject({ ok: true });
    expect(normalizeTagName('#' + 'a'.repeat(21))).toEqual({ ok: false, code: 'ERR_TAG_TOO_LONG' });
  });
});

describe('hasActiveFilter', () => {
  test('bộ lọc rỗng hoặc toàn mặc định → false', () => {
    expect(hasActiveFilter({})).toBe(false);
    expect(
      hasActiveFilter({ keyword: '   ', type: 'ALL', categoryId: 'ALL', tagIds: [], datePreset: 'ALL' }),
    ).toBe(false);
  });

  test.each([
    [{ keyword: 'com' }],
    [{ type: 'EXPENSE' }],
    [{ categoryId: 'an_uong' }],
    [{ tagIds: ['g1'] }],
    [{ datePreset: 'THIS_MONTH' }],
  ] as const)('%j → true', (filter) => {
    expect(hasActiveFilter(filter)).toBe(true);
  });
});

describe('filterTransactions', () => {
  const canTin = tag('g-canteen', 'can-tin');
  const doAn = tag('g-doan', 'Đồ Án');
  const cafe = tag('g-cafe', 'cafe');

  const com = tx('com', { note: 'Cơm trưa', date: '2026-12-01', createdAt: '2026-12-01T05:00:00.000Z' });
  const caPhe = tx('caphe', { note: 'Cà phê', date: '2026-12-01', createdAt: '2026-12-01T03:00:00.000Z' });
  const comXoa = tx('com-xoa', { note: 'Cơm tối', deletedAt: STAMP });
  const luong = tx('luong', {
    type: 'INCOME', categoryId: null, amount: 2_000_000, note: 'Lương gia sư', date: '2026-11-28',
  });
  const xe = tx('xe', { categoryId: 'di_chuyen', amount: 25_000, date: '2026-11-20' });

  const all = [caPhe, comXoa, luong, xe, com];
  const tagsByTxId = {
    com: [canTin],
    'com-xoa': [canTin],
    caphe: [cafe],
    luong: [doAn],
    xe: [canTin, doAn],
  };
  const ids = (result: { items: Transaction[] }) => result.items.map((t) => t.id);

  test('không có bộ lọc: bỏ xoá mềm (BR-91), sắp xếp date rồi createdAt giảm dần, cộng tổng', () => {
    const result = filterTransactions(all, tagsByTxId, {});
    expect(ids(result)).toEqual(['com', 'caphe', 'luong', 'xe']);
    expect(result.count).toBe(4);
    expect(result.totalExpense).toBe(10_000 + 10_000 + 25_000);
    expect(result.totalIncome).toBe(2_000_000);
  });

  test('TG3 / AC3: từ khoá không dấu "com trua" + nhãn #can-tin + loại EXPENSE → chỉ "Cơm trưa"', () => {
    const result = filterTransactions(all, tagsByTxId, {
      keyword: 'com trua',
      tagIds: ['g-canteen'],
      type: 'EXPENSE',
    });
    expect(ids(result)).toEqual(['com']);
    expect(result).toMatchObject({ count: 1, totalExpense: 10_000, totalIncome: 0 });
  });

  test('AC3: "com" khớp "Cơm trưa" nhưng không khớp "Cà phê"; khoản xoá mềm không bao giờ hiện', () => {
    expect(ids(filterTransactions(all, tagsByTxId, { keyword: 'COM' }))).toEqual(['com']);
    expect(ids(filterTransactions(all, tagsByTxId, { tagIds: ['g-canteen'] }))).toEqual(['com', 'xe']);
  });

  test('từ khoá khớp tên nhãn (bỏ # đầu, không dấu) và tên danh mục', () => {
    expect(ids(filterTransactions(all, tagsByTxId, { keyword: '#do an' }))).toEqual(['luong', 'xe']);
    expect(filterTransactions(all, tagsByTxId, { keyword: 'DO AN' }).count).toBe(2);
    expect(ids(filterTransactions(all, tagsByTxId, { keyword: 'di chuyen' }))).toEqual(['xe']);
    expect(ids(filterTransactions(all, tagsByTxId, { keyword: 'an uong' }))).toEqual(['com', 'caphe']);
  });

  test('chọn nhiều nhãn: khoản phải có đủ tất cả nhãn', () => {
    expect(ids(filterTransactions(all, tagsByTxId, { tagIds: ['g-canteen', 'g-doan'] }))).toEqual(['xe']);
    expect(filterTransactions(all, tagsByTxId, { tagIds: ['g-doan', 'g-doan'] }).count).toBe(2);
  });

  test('lọc loại và danh mục; INCOME cộng vào totalIncome', () => {
    expect(filterTransactions(all, tagsByTxId, { type: 'INCOME' })).toMatchObject({
      count: 1, totalExpense: 0, totalIncome: 2_000_000,
    });
    expect(ids(filterTransactions(all, tagsByTxId, { categoryId: 'di_chuyen' }))).toEqual(['xe']);
    expect(filterTransactions(all, tagsByTxId, { type: 'ALL', categoryId: 'ALL' }).count).toBe(4);
  });

  test('AC4: kết hợp bộ lọc không khớp → rỗng, tổng bằng 0', () => {
    expect(
      filterTransactions(all, tagsByTxId, { type: 'EXPENSE', categoryId: 'di_chuyen', keyword: 'com' }),
    ).toEqual({ items: [], count: 0, totalExpense: 0, totalIncome: 0 });
  });

  describe('datePreset (today = 2026-12-01)', () => {
    const today = '2026-12-01';
    const sample = [
      tx('d0', { date: '2026-12-01' }),
      tx('d6', { date: '2026-11-25' }),
      tx('d7', { date: '2026-11-24' }),
      tx('d29', { date: '2026-11-02' }),
      tx('d30', { date: '2026-11-01' }),
      tx('last-month', { date: '2026-10-31' }),
      tx('future', { date: '2026-12-02' }),
    ];
    const run = (datePreset: 'ALL' | 'LAST_7_DAYS' | 'LAST_30_DAYS' | 'THIS_MONTH') =>
      ids(filterTransactions(sample, {}, { datePreset, today })).sort();

    test('LAST_7_DAYS = [today-6, today]', () => expect(run('LAST_7_DAYS')).toEqual(['d0', 'd6']));
    test('LAST_30_DAYS = [today-29, today]', () => expect(run('LAST_30_DAYS')).toEqual(['d0', 'd29', 'd6', 'd7']));
    test('THIS_MONTH = [YYYY-MM-01, today]', () => expect(run('THIS_MONTH')).toEqual(['d0']));
    test('ALL = mọi ngày', () => expect(run('ALL')).toHaveLength(7));
  });

  test('không đổi mảng đầu vào', () => {
    const input = [...all];
    filterTransactions(input, tagsByTxId, { type: 'EXPENSE' });
    expect(input).toEqual(all);
  });
});

test('filterTransactions: tổng thu và chi bỏ qua cả hai phía chuyển ví và điều chỉnh số dư', () => {
  const transactions = [
    tx('thu', { type: 'INCOME', amount: 270_000 }),
    tx('chi', { type: 'EXPENSE', amount: 100_000 }),
    tx('chuyen-di', { type: 'TRANSFER_OUT', amount: 500_000, transferPeerId: 'chuyen-den' }),
    tx('chuyen-den', { type: 'TRANSFER_IN', amount: 500_000, transferPeerId: 'chuyen-di' }),
    tx('doi-chieu-tang', { type: 'ADJUSTMENT', amount: 30_000, signedDelta: 30_000 }),
    tx('doi-chieu-giam', { type: 'ADJUSTMENT', amount: 5_000, signedDelta: -5_000 }),
  ];

  expect(filterTransactions(transactions, {}, {})).toMatchObject({
    count: 6, totalIncome: 270_000, totalExpense: 100_000,
  });
});
