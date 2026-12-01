# SPEC-US24 — US24: Gắn nhãn (`#tag`), tìm kiếm & lọc giao dịch

- **Feature branch:** `feature/US24-tags-search-filter` (tách từ `main` @ `71d9472`)
- **Story Points:** 3 SP (Sprint 6 — R2.2, chạy song song độc lập với `US09`)
- **Nguồn:** `docs/requirements/US24-tags-search-filter.md`, `docs/design/screens/TagPickerSheet.md`, `docs/plans/2026-12-01-US24-tags-search-filter.md`, `docs/requirements/data-analysis.md` (E08, BR-91, `ERR_NAME_DUPLICATE`)

---

## 1. Phân chia Owned Paths (bắt buộc tuân thủ — 0 xung đột file UI/logic với `US09`)

| Bot | Nhánh | Owned Paths |
| :--- | :--- | :--- |
| **BE & Ops Builder** | `feat/be-us24` (tách từ `feature/US24-tags-search-filter`) | `src/types.ts`, `src/storage/migrations.ts`, `src/storage/tags.ts` (mới), `src/storage/reset.ts`, `src/storage/backup.ts`, `src/logic/tagSearch.ts` (mới), `src/logic/backup.ts`, `__tests__/tagSearch-test.ts` (mới), `__tests__/storage-tags-test.ts` (mới), `__tests__/migrations-test.ts`, `__tests__/storage-reset-test.ts`, `__tests__/storage-backup-test.ts` |
| **FE Builder** | `feat/fe-us24` (tách từ `feat/be-us24`) | `src/components/TagChip.tsx` (mới), `src/components/TagPickerSheet.tsx` (mới), `src/components/TransactionItem.tsx`, `src/screens/AddExpenseScreen.tsx`, `src/screens/EditTransactionSheet.tsx`, `src/screens/HistoryScreen.tsx` |
| **QA & Reviewer** | `test/us24` (tách từ `feat/fe-us24`) | `__tests__/us24-screen-qa-test.jsx` (mới), cập nhật test cũ nếu cần (không làm gãy `us01`, `us06`, `us08`) |

> **Lưu ý song song:** `US24` KHÔNG đụng `HomeScreen`, `BudgetScreen`, `SettingsScreen`, `DailyAllowanceCard`, `dailyAllowance.ts`, `budgets.ts`, `useAppBootstrap.ts`, `useTodayTransactions.ts`, `reminder/`, hay `src/app/_layout.tsx`.

---

## 2. Hợp đồng dữ liệu & Migration v4 trên nhánh US24 (`src/types.ts`, `src/storage/migrations.ts`)

### 2.1 Kiểu dữ liệu (`src/types.ts`)
```ts
export type TagColorKey = 'primary' | 'an_uong' | 'di_chuyen' | 'nha_tro' | 'hoc_tap' | 'mua_sam' | 'khac';

export interface Tag {
  id: string;
  name: string; // 1..20 ký tự, đã bỏ dấu `#` đầu và trim
  normalizedName: string; // chữ thường không dấu (để chặn trùng hoa/thường & dấu)
  color: TagColorKey; // chỉ dùng khóa màu hợp lệ trong bảng token design-system, không lưu hex cứng tùy ý
  createdAt: string; // ISO 8601
}

export interface TransactionTagLink {
  transactionId: string;
  tagId: string;
}
```

### 2.2 SQLite Migration v3 → v4 (`CURRENT_SCHEMA_VERSION = 4` trên nhánh `US24`; Coordinator sẽ nâng v4 → v5 khi gộp sau `US09`)
```sql
CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 20),
  normalized_name TEXT NOT NULL UNIQUE,
  color TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transaction_tags (
  transaction_id TEXT NOT NULL,
  tag_id TEXT NOT NULL,
  PRIMARY KEY (transaction_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_transaction_tags_tag ON transaction_tags(tag_id);
PRAGMA user_version = 4;
```
- `src/storage/reset.ts`: `deleteAllData()` xoá thêm `DELETE FROM transaction_tags` và `DELETE FROM tags` trong cùng `withTransactionAsync`.
- `src/logic/backup.ts` & `src/storage/backup.ts`:
  - `BackupData` hỗ trợ tuỳ chọn `tags?: Tag[]` và `transactionTags?: TransactionTagLink[]` (tương thích ngược 100% với file backup `schemaVersion <= 3` không có 2 mảng này — mọi test US10 hiện có phải giữ nguyên PASS!).
  - `exportSnapshot` đọc thêm `tags` và `transactionTags` (khi có dữ liệu hoặc mảng rỗng chuẩn hoá nhất quán); `importSnapshotAtomic` khôi phục `tags` & `transactionTags` nguyên tử nếu payload có.

---

## 3. Hợp đồng Logic thuần & Storage (BE & Ops Builder)

### 3.1 `src/logic/tagSearch.ts` (100% hàm thuần, không đọc DB / giờ máy)
- `export const MAX_TAG_LENGTH = 20;`
- `export const MAX_TAGS_PER_TRANSACTION = 5;`
- `export type TagErrorCode = 'ERR_TAG_EMPTY' | 'ERR_TAG_TOO_LONG' | 'ERR_NAME_DUPLICATE' | 'ERR_TAG_LIMIT';`
- `stripVietnameseDiacritics(input: string): string`
  - Chuẩn hoá NFD, bỏ dấu kết hợp `[\u0300-\u036f]`, thay `đ → d`, `Đ → D`, đưa về chữ thường (`toLowerCase()`), gộp nhiều khoảng trắng liên tiếp thành 1 dấu cách và `trim()`.
  - Review Focus #1: `stripVietnameseDiacritics('Đồ Án') === 'do an'`, `stripVietnameseDiacritics('Cơm trưa') === 'com trua'`.
- `normalizeTagName(raw: string): { ok: true; name: string; normalizedName: string } | { ok: false; code: 'ERR_TAG_EMPTY' | 'ERR_TAG_TOO_LONG' }`
  - Cắt khoảng trắng đầu/cuối, bỏ mọi dấu `#` ở đầu (`raw.trim().replace(/^#+/, '').trim()`), gộp khoảng trắng thừa ở giữa thành 1 dấu cách.
  - Nếu rỗng → `ERR_TAG_EMPTY`; nếu `name.length > 20` → `ERR_TAG_TOO_LONG`.
  - `normalizedName = stripVietnameseDiacritics(name)`.
  - Ví dụ TG1: `normalizeTagName('#  Đồ Án  ')` → `{ ok: true, name: 'Đồ Án', normalizedName: 'do an' }`; `normalizeTagName('#cuoi-tuan  ')` → `{ ok: true, name: 'cuoi-tuan', normalizedName: 'cuoi-tuan' }`.
- `export type HistoryDatePreset = 'ALL' | 'LAST_7_DAYS' | 'LAST_30_DAYS' | 'THIS_MONTH';`
- `export interface TransactionSearchFilter { keyword?: string; type?: TransactionType | 'ALL'; categoryId?: CategoryId | 'ALL'; tagIds?: readonly string[]; datePreset?: HistoryDatePreset; today?: string; }`
- `hasActiveFilter(filter: TransactionSearchFilter): boolean`
  - `true` khi `keyword.trim().length > 0`, hoặc `type` khác `'ALL'`/undefined, hoặc `categoryId` khác `'ALL'`/undefined, hoặc `(tagIds?.length ?? 0) > 0`, hoặc `datePreset` khác `'ALL'`/undefined.
- `filterTransactions(transactions: readonly Transaction[], tagsByTxId: Readonly<Record<string, readonly Tag[]>>, filter: TransactionSearchFilter): { items: Transaction[]; count: number; totalExpense: number; totalIncome: number }`
  - Luôn loại bỏ `t.deletedAt !== null` (**BR-91**).
  - Lọc `type` (`EXPENSE` / `INCOME`), `categoryId`, `tagIds` (giao dịch phải có đủ các tag đang chọn — hoặc ít nhất 1? Dùng giao dịch khớp **tất cả** `tagIds` đã chọn khi chọn nhiều nhãn, và khớp chính xác khi chọn 1 nhãn), `datePreset` (`LAST_7_DAYS`: `[today-6, today]`, `LAST_30_DAYS`: `[today-29, today]`, `THIS_MONTH`: `[YYYY-MM-01, today]`, `ALL`: mọi ngày).
  - Lọc `keyword`: tách chuẩn hoá `q = stripVietnameseDiacritics(keyword.replace(/^#+/, ''))`; khớp nếu `stripVietnameseDiacritics(t.note ?? '').includes(q)` HOẶC bất kỳ tag nào của `t` có `tag.normalizedName.includes(q)` HOẶC tên danh mục chuẩn hoá khớp `q`.
  - Sắp xếp mới nhất lên trên (`date DESC`, sau đó `createdAt DESC`).
  - Tính `count = items.length`, `totalExpense`, `totalIncome`.

### 3.2 `src/storage/tags.ts`
- `export class TagStorageError extends Error { constructor(public readonly code: TagErrorCode, message?: string) ... }`
- `createTag(rawName: string, options?: { color?: TagColorKey; now?: Date; newId?: () => string }): Promise<Tag>`
  - Gọi `normalizeTagName(rawName)` (ném `TagStorageError` nếu rỗng/quá dài).
  - Chọn `color` mặc định xoay vòng an toàn từ bảng `TagColorKey` nếu không truyền.
  - Chèn vào `tags`; nếu trùng `normalized_name` (kiểm trước hoặc bắt lỗi SQLite `UNIQUE`) → ném `TagStorageError('ERR_NAME_DUPLICATE', 'Tên này đã có')` (**AC1, TG2**).
- `listTags(): Promise<Tag[]>` — sắp xếp theo `created_at DESC, name ASC`.
- `deleteTag(id: string): Promise<void>` — trong `withTransactionAsync`, xoá `transaction_tags WHERE tag_id = ?` và `tags WHERE id = ?`.
- `setTransactionTags(transactionId: string, tagIds: readonly string[]): Promise<void>`
  - Khử trùng `tagIds`; nếu `uniqueIds.length > 5` → ném `TagStorageError('ERR_TAG_LIMIT', 'Tối đa 5 nhãn mỗi khoản')` (**AC2**).
  - Trong `withTransactionAsync`: `DELETE FROM transaction_tags WHERE transaction_id = ?` rồi chèn từng `(transactionId, tagId)`.
- `getTransactionTags(transactionId: string): Promise<Tag[]>`
- `listTagsByTransactions(transactionIds: readonly string[]): Promise<Record<string, Tag[]>>` — trả map `txId -> Tag[]` (mảng rỗng nếu input rỗng, không sinh SQL `IN ()` lỗi).
- `listAllActiveTransactions(): Promise<Transaction[]>` (hoặc dùng `listTransactions('0000-01-01', '9999-12-31')` — dùng `listTransactions` sẵn có để không phải chạm `src/storage/transactions.ts`!).

---

## 4. Hợp đồng Giao diện (FE Builder) — bám nguyên văn `TagPickerSheet.md`

- **Component mới:**
  - `src/components/TagChip.tsx`: chip `#<name>` dùng token `colors.primaryLight` / `colors.primary` khi chọn, `colors.bgCard` / `colors.border` khi chưa chọn; 2 kích cỡ: `size?: 'md' | 'sm'` (`md` chạm được với vùng bấm ≥ 48px trong `TagPickerSheet` & thanh lọc; `sm` chỉ hiển thị gọn dưới ghi chú của `TransactionItem`).
  - `src/components/TagPickerSheet.tsx`: `Modal` bám sát `TagPickerSheet.md`:
    - `TopBar` sheet `"Gắn nhãn"` + nút `X`.
    - Ô nhập `"Tìm hoặc tạo nhãn mới"` (tối đa 20 ký tự sau chuẩn hoá); khi gõ tên hợp lệ chưa có trong danh sách hiện nút `"+ Tạo nhãn #<name>"`.
    - Nếu tạo trùng (`ERR_NAME_DUPLICATE`) hiện dòng lỗi nguyên văn: `"Tên này đã có"`.
    - Dòng đếm `"Đã chọn ${selectedIds.length}/5 nhãn"`; khi đủ 5 nhãn khoá các chip chưa chọn và hiện gợi ý `"Tối đa 5 nhãn mỗi khoản"`.
    - Danh sách `TagChip` chạm để bật/tắt; nếu chưa có nhãn nào hiện gợi ý tạo nhãn đầu tiên (`#cuoi-tuan`, `#do-an`).
    - Nút chính `"Xong"`.
- **Mở rộng component / màn hình hiện có:**
  - `src/components/TransactionItem.tsx`: thêm 2 prop tuỳ chọn (mặc định không đổi hành vi cũ):
    - `tags?: readonly Tag[]` — khi có, hiển thị hàng `TagChip` `size="sm"` dưới dòng thời gian.
    - `showDate?: boolean` — khi `true` (chế độ kết quả tìm kiếm/lọc trên `HistoryScreen`), hiện thêm `DD/MM` cạnh giờ.
  - `src/screens/AddExpenseScreen.tsx`:
    - Dưới `NoteInput`, thêm 1 nút chip gọn `"Gắn nhãn"` (hoặc `"Gắn nhãn (${selectedTagIds.length})"` khi đã chọn) mở `TagPickerSheet`. Không tăng số thao tác mặc định khi không chạm (US01/US07 vẫn 100% nguyên vẹn!).
    - Khi `onSave` lưu xong `saveTransaction(transaction)`: nếu `selectedTagIds.length > 0`, gọi `setTransactionTags(transaction.id, selectedTagIds)` (best-effort sau khi giao dịch đã lưu hoặc ngay trước khi đóng).
  - `src/screens/EditTransactionSheet.tsx`:
    - Đọc `getTransactionTags(tx.id)` lúc mở (best-effort); thêm chip `"Gắn nhãn"` mở `TagPickerSheet`.
    - Coi `dirty = isEdited(...) || tagsChanged` để bấm `"Lưu thay đổi"` khi chỉ sửa nhãn cũng hoạt động!
    - Khi `onSave`, gọi `updateTransaction(...)` (nếu đổi nội dung hoặc luôn an toàn) và `setTransactionTags(tx.id, selectedTagIds)` (nếu nhãn thay đổi).
  - `src/screens/HistoryScreen.tsx`:
    - Ngay dưới `TopBar` `"Lịch sử"`, thêm thanh tìm kiếm một dòng (placeholder `"Tìm theo ghi chú, nhãn..."`, nút xoá nhanh `X` khi có chữ) + nút `"Lọc"` (hiện badge số bộ lọc đang bật) mở vùng chọn bộ lọc (Loại: `Tất cả | Chi | Thu`, Danh mục, Nhãn `#tag`, Khoảng ngày: `Tất cả | 7 ngày | 30 ngày | Tháng này`).
    - Khi `hasActiveFilter(filter) === false`: giữ **100% nguyên trạng** chế độ `DateNavigator` theo từng ngày của `US08` (đảm bảo toàn bộ test US08 cũ vẫn pass, và khi bấm `"Xoá bộ lọc"` quay lại đúng ngày đang xem — Review Focus #3!). Trong chế độ từng ngày cũng hiển thị `tags` của từng `TransactionItem` nếu có.
    - Khi `hasActiveFilter(filter) === true`:
      - Ẩn tạm `DateNavigator`, hiện thanh chip bộ lọc đang áp dụng + nút `"Xoá bộ lọc"`.
      - Hiện dòng tóm tắt: `"${count} khoản · Chi ${formatMoney(totalExpense, 'minus')} · Thu ${formatMoney(totalIncome, 'plus')}"` (khi 0 khoản vẫn hiện `EmptyState` `"Không tìm thấy khoản nào phù hợp"` + nút `"Xoá bộ lọc"`).
      - Danh sách `TransactionItem` có `showDate` và `tags`; chạm mở `EditTransactionSheet` (`from: 'history'`); khi quay về sau sửa/xoá tự động làm mới kết quả lọc (**AC5**).
- **Ràng buộc UI:** 0 mã hex cứng, 0 emoji, mọi vùng bấm ≥ 48×48, nguyên văn chữ tiếng Việt từ `TagPickerSheet.md`.

---

## 5. Tiêu chí kiểm chứng (QA & Reviewer)
- Phủ đầy đủ AC1–AC5 & TG1–TG3 (`US24`), Review Focus #1–#3.
- Giữ xanh 100% test cũ (`us01`, `us06`, `us07`, `us08`, `us10`).
- `npm run typecheck` = 0 lỗi, `TZ=Asia/Ho_Chi_Minh npm run test` = 100% PASS, 0 hex cứng trong `src/screens` & `src/components`, `EXPO_OFFLINE=1 npx expo export --platform android` PASS.
