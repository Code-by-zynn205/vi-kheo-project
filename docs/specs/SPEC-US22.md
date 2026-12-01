# SPEC-US22 — US22a (Ghi quá khứ ≤ 60 ngày, loại báo cáo, thu tháng sau) + US22b (Chia nhiều danh mục — M2+)

- **Feature branch:** `feature/US22-past-date-splits` (tách từ `main` @ `ebb5feb`)
- **Story Points:** 5 SP (`US22a` 2 SP + `US22b` 3 SP — khép kín Sprint 6 khi gộp cùng `US11`)
- **Nguồn:** `docs/requirements/US22a-past-date-entry.md`, `docs/requirements/US22b-split-categories.md`, `docs/design/screens/SplitCategoriesSheet.md`, `docs/requirements/data-analysis.md` (E01 R2, E07, BR-12, BR-14, BR-16, Q1 PA B, Q12, `ERR_DATE_FUTURE`, `ERR_DATE_TOO_OLD`, `ERR_SPLIT_SUM_MISMATCH`)

---

## 1. Phân chia Owned Paths (bắt buộc tuân thủ — 0 xung đột file UI với `US11` & `US15`)

| Bot | Nhánh | Owned Paths |
| :--- | :--- | :--- |
| **BE & Ops Builder** | `feat/be-us22` (tách từ `feature/US22-past-date-splits`) | `src/types.ts`, `src/storage/migrations.ts`, `src/storage/transactions.ts`, `src/storage/splits.ts` (mới), `src/storage/reset.ts`, `src/storage/backup.ts`, `src/logic/entryOptions.ts` (mới), `src/logic/createTransaction.ts`, `src/logic/dailyAllowance.ts`, `src/logic/budgetForm.ts`, `src/logic/reportByCategory.ts`, `src/logic/reportPeriods.ts`, `src/logic/backup.ts`, `__tests__/entryOptions-test.ts` (mới), `__tests__/storage-splits-test.ts` (mới), `__tests__/reportByCategory-test.ts`, `__tests__/dailyAllowance-test.ts`, `__tests__/migrations-test.ts`, `__tests__/storage-reset-test.ts`, `__tests__/storage-backup-test.ts` |
| **FE Builder** | `feat/fe-us22` (tách từ `feat/be-us22`) | `src/components/SplitCategoriesSheet.tsx` (mới), `src/components/TransactionItem.tsx`, `src/screens/AddExpenseScreen.tsx`, `src/screens/EditTransactionSheet.tsx`, `src/screens/ReportScreen.tsx`, `src/screens/ReportCategoryDetailScreen.tsx`, `src/hooks/useTodayTransactions.ts`, `src/hooks/useBudgetForm.ts` |
| **QA & Reviewer** | `test/us22` (tách từ `feat/fe-us22`) | `__tests__/us22-screen-qa-test.jsx` (mới), cập nhật test cũ chỉ khi bị đổi theo contract mới (nếu có) |

> **Lưu ý song song:** `US22` KHÔNG đụng `BudgetScreen.tsx`, `HomeScreen.tsx`, `SettingsScreen.tsx`, `HistoryScreen.tsx`, `src/app/_layout.tsx` (không thêm route mới — `SplitCategoriesSheet` là `Modal`!).

---

## 2. Hợp đồng dữ liệu & Migration v6 (`src/types.ts`, `src/storage/migrations.ts`)

### 2.1 Kiểu dữ liệu (`src/types.ts`)
- Bổ sung vào `Transaction` (tương thích ngược — chỉ có mặt hoặc mặc định `false`/`null` để không phá `toStrictEqual` của test cũ như `us01-storage-qa-test`!):
  - `excludeFromReport?: boolean` (mặc định vắng mặt = `false`)
  - `budgetMonth?: string | null` (`YYYY-MM`, chỉ có mặt khi thu tính vào tháng sau; mặc định vắng mặt = `null`)
  - `hasSplits?: boolean` (mặc định vắng mặt = `false`; khi `true` thì `categoryId = null`)
- Thêm kiểu mới:
  ```ts
  export interface TransactionSplit {
    id: string;
    transactionId: string;
    categoryId: CategoryId;
    amount: number; // số nguyên VND > 0
    note?: string; // đã trim, <= 100 ký tự
  }

  export interface TransactionSplitInput {
    categoryId: CategoryId;
    amount: number;
    note?: string;
  }
  ```

### 2.2 SQLite Migration v5 → v6 (`CURRENT_SCHEMA_VERSION = 6` trên nhánh `US22`)
```sql
ALTER TABLE transactions ADD COLUMN exclude_from_report INTEGER NOT NULL DEFAULT 0;
ALTER TABLE transactions ADD COLUMN budget_month TEXT;
ALTER TABLE transactions ADD COLUMN has_splits INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS transaction_splits (
  id TEXT PRIMARY KEY,
  transaction_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999),
  note TEXT CHECK (note IS NULL OR length(note) <= 100)
);

CREATE INDEX IF NOT EXISTS idx_transaction_splits_tx ON transaction_splits(transaction_id);
CREATE INDEX IF NOT EXISTS idx_transactions_budget_month ON transactions(budget_month);
PRAGMA user_version = 6;
```
- `src/storage/reset.ts`: `deleteAllData()` xoá thêm `DELETE FROM transaction_splits` trong cùng `withTransactionAsync`.
- `src/logic/backup.ts` & `src/storage/backup.ts`:
  - `Transaction` giữ `excludeFromReport`, `budgetMonth`, `hasSplits` khi khác mặc định (`true` / không null); `BackupData` hỗ trợ tuỳ chọn `transactionSplits?: TransactionSplit[]` (chỉ xuất khi mảng > 0 để checksum/file `<= v5` không đổi!).

---

## 3. Hợp đồng Logic thuần & Storage (BE & Ops Builder)

### 3.1 `src/logic/entryOptions.ts` (100% hàm thuần, không đọc đồng hồ)
- `export const MAX_PAST_DAYS = 60;` (BR-12, Q12)
- `export const MIN_SPLIT_ROWS = 2;`
- `export const MAX_SPLIT_ROWS = 6;`
- `export type EntryDateErrorCode = 'ERR_DATE_FUTURE' | 'ERR_DATE_TOO_OLD';`
- `export type SplitErrorCode = 'ERR_SPLIT_MIN_ROWS' | 'ERR_SPLIT_MAX_ROWS' | 'ERR_SPLIT_INVALID_AMOUNT' | 'ERR_SPLIT_SUM_MISMATCH';`
- `validateEntryDate(date: string, today: string): { ok: true } | { ok: false; code: EntryDateErrorCode; message: string }`
  - `date > today` → `{ ok: false, code: 'ERR_DATE_FUTURE', message: 'Không ghi khoản cho ngày tương lai' }` (**PD1, AC2**)
  - `date < addDays(today, -60)` → `{ ok: false, code: 'ERR_DATE_TOO_OLD', message: 'Chỉ ghi được trong 60 ngày gần nhất' }` (**PD2, AC2**; ngày đúng `today - 60` hợp lệ!)
- `nextMonthOf(dateOrMonth: string): string` — `'2026-11-28'` → `'2026-12'`, `'2026-12-28'` → `'2027-01'`.
- `validateSplits(totalAmount: number, splits: readonly TransactionSplitInput[]): { ok: true } | { ok: false; code: SplitErrorCode; message: string }`
  - `< 2` dòng → `ERR_SPLIT_MIN_ROWS` (**SP2**); `> 6` dòng → `ERR_SPLIT_MAX_ROWS`; có dòng không nguyên hoặc `<= 0` → `ERR_SPLIT_INVALID_AMOUNT`; tổng `!== totalAmount` → `{ ok: false, code: 'ERR_SPLIT_SUM_MISMATCH', message: 'Tổng các phần phải bằng ' + formatMoney(totalAmount) }` (**SP1, AC1**).

### 3.2 Mở rộng Logic hiện có (`createTransaction`, `dailyAllowance`, `budgetForm`, `reportByCategory`, `reportPeriods`)
- `src/logic/createTransaction.ts`: `CreateTransactionInput` thêm tuỳ chọn `date?: string`, `excludeFromReport?: boolean`, `budgetMonth?: string | null`, `hasSplits?: boolean`. Nếu không truyền, kết quả **giống hệt 100%** cũ (`toStrictEqual` của `us01`/`createTransaction-test` giữ nguyên!). Khi `hasSplits === true` ép `categoryId = null`.
- `src/logic/dailyAllowance.ts` & `src/logic/budgetForm.ts`:
  - **US22a AC4 (PD4 — Thu cho tháng sau):** khi tính `incomeThisMonth` trong `computeDailyAllowance` và `budgetPreview`, chỉ cộng khoản `INCOME` (`deletedAt === null`) có `(t.budgetMonth ?? monthOf(t.date)) === month`! (Ví dụ: khoản thu `date = '2026-11-28'`, `budgetMonth = '2026-12'` sẽ **không** cộng vào tháng 11, **có** cộng vào tháng 12!).
  - **US22a AC3 (BR-16):** khoản `EXPENSE` có `excludeFromReport === true` **VẪN trừ** vào `spentBeforeToday`/`spentToday`/`spentThisMonth` trong `computeDailyAllowance`, `computeMonthUsage` và `budgetPreview`.
- `src/logic/reportByCategory.ts` & `src/logic/reportPeriods.ts`:
  - `reportByCategory(transactions, range, splitsByTxId?)`:
    - Bỏ qua giao dịch có `t.excludeFromReport === true` (**AC3, PD3**).
    - Với giao dịch có `t.hasSplits === true` và có danh sách `splits = splitsByTxId?.[t.id]`: cộng từng `split.amount` vào `split.categoryId` thay vì `t.categoryId` (**US22b AC3, SP3** — không đếm đúp vào `total`!).
    - Giữ tương thích ngược 100% khi không truyền `splitsByTxId`!
  - `filterCategoryTransactions(transactions, categoryId, range, splitsByTxId?)`:
    - Bỏ qua `t.excludeFromReport === true`.
    - Nếu `t.hasSplits === true`: khớp khi `splitsByTxId?.[t.id]` có ít nhất 1 phần thuộc `categoryId`; trả đối tượng giao dịch có `amount` phản ánh phần của danh mục đó (hoặc giữ `id` gốc để bấm vào vẫn mở `EditTransactionSheet` sửa được khoản cha!).
  - `computeCashflowSummary`: bỏ qua khoản chi có `excludeFromReport === true`? Lưu ý: `BR-16` chỉ nói *"không tính vào báo cáo danh mục"*, giữ `computeCashflowSummary` nhất quán hoặc bỏ qua `excludeFromReport` cho chi tiêu báo cáo — kiểm tra kỹ để không phá test `reportPeriods-test.ts` cũ (khi `excludeFromReport` vắng mặt thì hành vi không đổi 100%).

### 3.3 Storage (`src/storage/transactions.ts` & `src/storage/splits.ts`)
- `src/storage/transactions.ts`:
  - `saveTransaction` / `listTransactions` / `getTransaction` / `updateTransaction`: đọc/ghi 3 cột mới (`exclude_from_report`, `budget_month`, `has_splits`). Chỉ gắn trường vào object `Transaction` khi khác mặc định (`excludeFromReport: true`, `budgetMonth: '...'`, `hasSplits: true`) để giữ 100% `toStrictEqual` cho mọi test cũ!
  - Thêm `listTransactionsForBudgetMonth(month: string): Promise<Transaction[]>`: đọc giao dịch chưa xoá mềm có `date BETWEEN monthStart AND monthEnd` **HOẶC** `(type = 'INCOME' AND budget_month = month)` — giúp `useTodayTransactions` & `useBudgetForm` tự động nhận khoản thu ghi tháng trước cho tháng này (**AC4**)!
- `src/storage/splits.ts`:
  - Dùng lazy `require('expo-crypto')` để không kéo native module vào test màn hình cũ!
  - `saveTransactionWithSplits(tx: Transaction, splits: readonly TransactionSplitInput[], newId?)`: kiểm `validateSplits(tx.amount, splits)`, chạy nguyên tử trong `withTransactionAsync` ghi 1 dòng `transactions` (`has_splits = 1, category_id = NULL`) + N dòng `transaction_splits` (**AC2, SP4** — lỗi giữa chừng rollback cả 2 bảng!).
  - `updateTransactionWithSplits(tx: Transaction, splits: readonly TransactionSplitInput[] | null, now?, newId?)`: nguyên tử trong `withTransactionAsync` cập nhật `transactions` (cả `exclude_from_report`, `budget_month`, `has_splits`, `category_id`) và thay/xoá `transaction_splits` tương ứng.
  - `getTransactionSplits(transactionId: string): Promise<TransactionSplit[]>`
  - `listSplitsByTransactions(transactionIds: readonly string[]): Promise<Record<string, TransactionSplit[]>>` (an toàn mảng rỗng, chunked `IN` tối đa 500 phần tử).

---

## 4. Hợp đồng Giao diện (FE Builder) — bám nguyên văn `SplitCategoriesSheet.md`

- **Nguyên tắc HMW1:** Không chạm chip phụ nào trên `AddExpenseScreen` → vẫn đúng **≤ 3 thao tác** (`date = today`, `excludeFromReport = false`, `budgetMonth = null`, `hasSplits = false`; 100% test `us01`/`us07` giữ xanh!).
- **Component mới:**
  - `src/components/SplitCategoriesSheet.tsx`: `Modal` tiêu đề `"Chia nhiều danh mục"` + `X`; thanh tóm tắt `"Tổng khoản chi: ..."`, `"Đã chia: ... · Còn lại: ..."` / `"Đã khớp tổng ..."` / `"Vượt tổng ..."`; danh sách 2–6 hàng chọn danh mục + nhập số tiền bằng `NumericKeypad` + ghi chú tuỳ chọn + xoá hàng (> 2 hàng); nút `"+ Thêm danh mục"` (ẩn khi đủ 6); nút chính `"Xác nhận chia"` (khi chưa khớp hiện lỗi `"Tổng các phần phải bằng <số tiền>"` và vô hiệu nút).
- **Mở rộng màn hình & component hiện có:**
  - `src/screens/AddExpenseScreen.tsx`:
    - Dưới `NoteInput` (cùng khu vực hàng chip phụ với `"Gắn nhãn"`):
      - Chip ngày mặc định `"Hôm nay"` → mở `CalendarSheet` giới hạn `[addDays(today, -60), today]`; khi chọn ngày quá khứ đổi nhãn thành `"DD/MM/YYYY"` + dòng chú thích `"Khoản này sẽ tính vào ngày DD/MM"`.
      - Ở chế độ `Chi`: chip `"Chia danh mục"` (bật khi `amount > 0`) mở `SplitCategoriesSheet`; khi đã chia, ẩn `QuickCategoryChip`, hiện tóm tắt `"Đã chia <k> danh mục: ..."` + nút `"Chỉnh chia"` & `"Bỏ chia nhỏ"`; nếu người dùng sửa số tiền cha lệch tổng chia → hiện cảnh báo `"Số tiền đã đổi, cần chia lại danh mục"` và khoá nút Lưu (**US22b AC4**). Thêm công tắc/chip gọn `"Không tính vào báo cáo"` (`excludeFromReport`).
      - Ở chế độ `Thu`: công tắc/chip gọn `"Tính vào quỹ tháng sau"` (`budgetMonth = nextMonthOf(selectedDate)`).
    - Khi lưu: nếu `splits` đang bật thì gọi `saveTransactionWithSplits(...)`, ngược lại `saveTransaction(...)` như cũ.
  - `src/screens/EditTransactionSheet.tsx`:
    - Đọc `getTransactionSplits(tx.id)` khi `tx.hasSplits` bật (best-effort); cho phép bật/sửa/bỏ chia danh mục (với cảnh báo `"Số tiền đã đổi, cần chia lại danh mục"` khi đổi số tiền cha), bật/tắt `"Không tính vào báo cáo"` (khi Chi) hoặc `"Tính vào quỹ tháng sau"` (khi Thu); `dirty` tính thêm thay đổi của splits / `excludeFromReport` / `budgetMonth`. Không cho đổi `date` của khoản đã ghi (giữ nguyên BR-11 `US06`).
  - `src/components/TransactionItem.tsx`: prop tuỳ chọn `splitCount?: number` — khi `transaction.hasSplits` (và `transaction.categoryId === null`), hiển thị nhãn `"Nhiều danh mục (${splitCount})"` (hoặc `"Nhiều danh mục"` nếu không truyền `splitCount`) thay vì bỏ trống danh mục (**US22b AC3**).
  - `src/screens/ReportScreen.tsx` & `src/screens/ReportCategoryDetailScreen.tsx`: đọc thêm `listSplitsByTransactions(splitTxIds)` (best-effort, chỉ khi có khoản `hasSplits`) và truyền vào `reportByCategory` / `filterCategoryTransactions` (**US22b AC3**).
  - `src/hooks/useTodayTransactions.ts` & `src/hooks/useBudgetForm.ts`: dùng `listTransactionsForBudgetMonth(month)` thay cho `listTransactions(monthStart, monthEnd)` để nhận đúng khoản thu cho tháng sau (**US22a AC4**), giữ fallback nếu mock cũ không có hàm.
- **Ràng buộc UI:** 0 mã hex cứng, 0 emoji, mọi vùng bấm ≥ 48×48, nguyên văn chữ tiếng Việt từ `SplitCategoriesSheet.md`.

---

## 5. Tiêu chí kiểm chứng (QA & Reviewer)
- Phủ đầy đủ AC1–AC5 (`US22a`, PD1–PD4) và AC1–AC5 (`US22b`, SP1–SP4), giữ xanh 100% test `us01`/`us04`/`us06`/`us07`/`us08`/`us24`/`us25`.
- `npm run typecheck` = 0 lỗi, `TZ=Asia/Ho_Chi_Minh npm run test` = 100% PASS, 0 hex/emoji, `EXPO_OFFLINE=1 npx expo export --platform android` PASS.
