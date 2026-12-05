import { CATEGORIES } from '@/logic/categories';
import type { CategoryId, Tag, TagColorKey, Transaction, TransactionType } from '@/types';
import { addDays } from '@/utils/date';

/** US24: hàm thuần cho nhãn và tìm/lọc giao dịch. Không đọc DB, không đọc giờ máy (nhận `today` qua tham số). */

export const MAX_TAG_LENGTH = 20;
export const MAX_TAGS_PER_TRANSACTION = 5;

export type TagErrorCode = 'ERR_TAG_EMPTY' | 'ERR_TAG_TOO_LONG' | 'ERR_NAME_DUPLICATE' | 'ERR_TAG_LIMIT';

/** Khóa màu hợp lệ, cũng là thứ tự xoay vòng khi tạo nhãn không chọn màu. */
export const TAG_COLOR_KEYS: readonly TagColorKey[] = [
  'primary',
  'an_uong',
  'di_chuyen',
  'nha_tro',
  'hoc_tap',
  'mua_sam',
  'khac',
];

export function isTagColorKey(value: unknown): value is TagColorKey {
  return typeof value === 'string' && (TAG_COLOR_KEYS as readonly string[]).includes(value);
}

/**
 * Bỏ dấu tiếng Việt: NFD, bỏ dấu kết hợp, `đ → d`, `Đ → D`, chữ thường,
 * gộp khoảng trắng liên tiếp thành 1 dấu cách rồi trim.
 */
export function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export type NormalizeTagResult =
  | { ok: true; name: string; normalizedName: string }
  | { ok: false; code: 'ERR_TAG_EMPTY' | 'ERR_TAG_TOO_LONG' };

/** Bỏ `#` đầu, trim, gộp khoảng trắng giữa; rỗng → `ERR_TAG_EMPTY`; quá 20 ký tự → `ERR_TAG_TOO_LONG`. */
export function normalizeTagName(raw: string): NormalizeTagResult {
  const name = raw.trim().replace(/^#+/, '').trim().replace(/\s+/g, ' ');
  if (name.length === 0) return { ok: false, code: 'ERR_TAG_EMPTY' };
  if (name.length > MAX_TAG_LENGTH) return { ok: false, code: 'ERR_TAG_TOO_LONG' };
  return { ok: true, name, normalizedName: stripVietnameseDiacritics(name) };
}

export type HistoryDatePreset = 'ALL' | 'LAST_7_DAYS' | 'LAST_30_DAYS' | 'THIS_MONTH';

export interface TransactionSearchFilter {
  keyword?: string;
  type?: TransactionType | 'ALL';
  categoryId?: CategoryId | 'ALL';
  tagIds?: readonly string[];
  datePreset?: HistoryDatePreset;
  /** YYYY-MM-DD theo giờ địa phương; cần khi `datePreset` khác `ALL`. */
  today?: string;
}

export interface FilterResult {
  items: Transaction[];
  count: number;
  totalExpense: number;
  totalIncome: number;
}

export function hasActiveFilter(filter: TransactionSearchFilter): boolean {
  return (
    (filter.keyword ?? '').trim().length > 0 ||
    (filter.type !== undefined && filter.type !== 'ALL') ||
    (filter.categoryId !== undefined && filter.categoryId !== 'ALL') ||
    (filter.tagIds?.length ?? 0) > 0 ||
    (filter.datePreset !== undefined && filter.datePreset !== 'ALL')
  );
}

function dateBounds(preset: HistoryDatePreset | undefined, today: string | undefined): [string, string] | null {
  if (!preset || preset === 'ALL' || !today) return null;
  if (preset === 'LAST_7_DAYS') return [addDays(today, -6), today];
  if (preset === 'LAST_30_DAYS') return [addDays(today, -29), today];
  return [`${today.slice(0, 7)}-01`, today];
}

const NO_TAGS: readonly Tag[] = [];

/**
 * BR-91: luôn bỏ khoản đã xoá mềm. Lọc nhiều nhãn theo kiểu "có đủ tất cả". Từ khoá không dấu, không phân biệt hoa/thường,
 * khớp ghi chú, tên nhãn (đã chuẩn hoá) hoặc tên danh mục. Mới nhất lên trên (`date` rồi `createdAt` giảm dần).
 */
export function filterTransactions(
  transactions: readonly Transaction[],
  tagsByTxId: Readonly<Record<string, readonly Tag[]>>,
  filter: TransactionSearchFilter,
): FilterResult {
  const query = stripVietnameseDiacritics((filter.keyword ?? '').trim().replace(/^#+/, ''));
  const bounds = dateBounds(filter.datePreset, filter.today);
  const wantedTagIds = [...new Set(filter.tagIds ?? [])];
  const categoryNames = new Map<string, string>(
    CATEGORIES.map((c) => [c.id, stripVietnameseDiacritics(c.name)]),
  );

  const items = transactions
    .filter((t) => {
      if (t.deletedAt !== null && t.deletedAt !== undefined) return false;
      if (filter.type && filter.type !== 'ALL' && t.type !== filter.type) return false;
      if (filter.categoryId && filter.categoryId !== 'ALL' && t.categoryId !== filter.categoryId) return false;
      if (bounds && (t.date < bounds[0] || t.date > bounds[1])) return false;

      const tags = tagsByTxId[t.id] ?? NO_TAGS;
      if (wantedTagIds.length > 0) {
        const have = new Set(tags.map((tag) => tag.id));
        if (!wantedTagIds.every((id) => have.has(id))) return false;
      }

      if (query.length > 0) {
        const categoryName = t.categoryId ? (categoryNames.get(t.categoryId) ?? '') : '';
        const matched =
          stripVietnameseDiacritics(t.note ?? '').includes(query) ||
          tags.some((tag) => tag.normalizedName.includes(query)) ||
          categoryName.includes(query);
        if (!matched) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
      return 0;
    });

  let totalExpense = 0;
  let totalIncome = 0;
  for (const t of items) {
    if (t.type === 'EXPENSE') totalExpense += t.amount;
    else if (t.type === 'INCOME') totalIncome += t.amount;
  }
  return { items, count: items.length, totalExpense, totalIncome };
}
