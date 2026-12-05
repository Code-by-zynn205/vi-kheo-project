# SPEC-US13 — Quản lý đa ví, chuyển tiền giữa ví & đối chiếu số dư (US13a + US13b)

> **Giai đoạn:** 4 – Triển khai & Kiểm thử · **Skill:** budget-logic, frontend-ui, design-system, verify-change · **Trạng thái:** Đang làm · **PRD:** `docs/requirements/US13a-multi-wallets.md`, `docs/requirements/US13b-wallet-transfers.md` · **Đặc tả màn hình:** `docs/design/screens/WalletListScreen.md` · **Cập nhật:** 05/12/2026

## 1. Mục tiêu & Nguyên tắc kiến trúc

- **Schema SQLite:** Nâng cấp `CURRENT_SCHEMA_VERSION` từ `11` → `12` (`migrateV11ToV12`, nối sau `US26` `v11`).
- **Nguyên tắc HMW1:** Tự động seed ví mặc định `'wallet_default'` (`"Ví chính"`, `CASH`, `includeInBudget = true`) và đặt `settings.default_wallet_id = 'wallet_default'`. Màn `AddExpenseScreen` tự chọn sẵn ví mặc định để ghi nhanh vẫn ≤ 3 thao tác.
- **Một nguồn chân lý cho số dư ví (Zero Double-Counting — BR-06, BR-34):**
  - Khi `createWallet` tạo ví với `openingBalance > 0`, lưu `opening_balance = openingBalance` làm siêu dữ liệu **và** ghi nguyên tử đúng **1 bản ghi `ADJUSTMENT` ban đầu** (`signedDelta = +openingBalance`, `amount = openingBalance`, `note = 'Số dư ban đầu'`) trong cùng `withTransactionAsync`.
  - Do đó `computeWalletBalance(walletId, transactions)` **chỉ cộng toàn bộ giao dịch chưa xoá của `walletId`**:
    - `INCOME` → `+t.amount`
    - `TRANSFER_IN` → `+t.amount`
    - `EXPENSE` → `-t.amount`
    - `TRANSFER_OUT` → `-t.amount`
    - `ADJUSTMENT` → `+(t.signedDelta ?? t.amount)`
  - Số dư **có thể âm** (`BR-34`), không bao giờ lưu cứng cột `balance` trong bảng `wallets`.
- **Nhánh:** `feat/be-us13` (`BE & Ops Builder`) → `feat/fe-us13` (`FE Builder`, kế thừa `ThemeContext` từ `US26` để hỗ trợ Dark Mode từ ngày đầu!) → `test/us13` (`QA & Reviewer`) → PR `feature/US13-multi-wallets-transfers`.

---

## 2. Hợp đồng BE & Logic (`BE & Ops Builder` — nhánh `feat/be-us13`)

### Owned Paths
`src/types.ts`, `src/storage/migrations.ts`, `src/storage/settings.ts`, `src/storage/transactions.ts`, `src/storage/wallets.ts` *(mới)*, `src/storage/transfers.ts` *(mới)*, `src/storage/backup.ts`, `src/storage/reset.ts`, `src/logic/wallets.ts` *(mới)*, `src/logic/transfers.ts` *(mới)*, `src/logic/dailyAllowance.ts`, `src/logic/reportByCategory.ts`, `src/logic/backup.ts`, và unit tests BE tương ứng trong `__tests__/` (`wallets-logic-test.ts`, `transfers-logic-test.ts`, `storage-wallets-test.ts`, `storage-transfers-test.ts`, `migrations-test.ts`, `dailyAllowance-test.ts`, `reportByCategory-test.ts`, `backup-logic-test.ts`, `storage-backup-test.ts`, `storage-reset-test.ts`, cộng cập nhật fixture tối thiểu nếu cần cho `defaultWalletId` tương tự `US26` trong commit riêng rõ ràng).
**KHÔNG sửa** `src/theme/`, `src/components/`, `src/screens/`, `src/app/`, `src/hooks/`.

### 2.1 Types (`src/types.ts`)
```ts
export type TransactionType = 'EXPENSE' | 'INCOME' | 'TRANSFER_OUT' | 'TRANSFER_IN' | 'ADJUSTMENT';

export type WalletType = 'CASH' | 'BANK' | 'EWALLET' | 'SAVINGS' | 'OTHER';
export type WalletStatus = 'ACTIVE' | 'ARCHIVED';

export interface Wallet {
  id: string;
  name: string; // 1..30 ký tự (đã trim)
  normalizedName: string; // trim().toLowerCase() duy nhất (ERR_NAME_DUPLICATE)
  type: WalletType;
  openingBalance: number; // Số nguyên VND >= 0 (0..999_999_999)
  includeInBudget: boolean; // Mặc định true cho CASH/BANK/EWALLET/OTHER, false cho SAVINGS
  status: WalletStatus; // 'ACTIVE' | 'ARCHIVED'
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}
```
Trên `Transaction`:
```ts
  // US13a/US13b (tương thích ngược: vắng mặt = 'wallet_default' / null)
  walletId?: string;
  transferPeerId?: string | null;
  signedDelta?: number | null; // Dùng cho ADJUSTMENT (âm hoặc dương)
```
Trên `Settings`:
```ts
  defaultWalletId?: string; // Mặc định 'wallet_default'
```

### 2.2 Migration `v11 → v12` (`src/storage/migrations.ts`)
- `CURRENT_SCHEMA_VERSION = 12`
- Xuất hằng `DEFAULT_WALLET_ID = 'wallet_default'` và `SEED_DEFAULT_WALLET_SQL`:
  ```sql
  INSERT OR IGNORE INTO wallets
    (id, name, normalized_name, type, opening_balance, include_in_budget, status, sort_order, created_at, updated_at)
  VALUES
    ('wallet_default', 'Ví chính', 'ví chính', 'CASH', 0, 1, 'ACTIVE', 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
  ```
- `runMigrateV11ToV12(db)` chạy nguyên tử, idempotent (kiểm `PRAGMA table_info` trước khi `ALTER` / rebuild):
  1. Tạo bảng `wallets` (`id`, `name`, `normalized_name UNIQUE`, `type CHECK`, `opening_balance CHECK (0..999999999)`, `include_in_budget CHECK (0,1)`, `status CHECK ('ACTIVE','ARCHIVED')`, `sort_order`, `created_at`, `updated_at`) và index `idx_wallets_status_sort`.
  2. Chạy `SEED_DEFAULT_WALLET_SQL`.
  3. Nếu `settings` chưa có cột `default_wallet_id`: `ALTER TABLE settings ADD COLUMN default_wallet_id TEXT NOT NULL DEFAULT 'wallet_default';`.
  4. **Rebuild bảng `transactions` chuẩn SQLite** (nếu `transactions` chưa có cột `wallet_id` hoặc `transfer_peer_id` hoặc `signed_delta`):
     - Tắt tạm `PRAGMA foreign_keys = OFF` trong lúc rebuild (bật lại sau nếu trước đó đang bật).
     - Tạo `transactions_v12` với đầy đủ mọi cột v1–v11 + `wallet_id TEXT NOT NULL DEFAULT 'wallet_default'`, `transfer_peer_id TEXT`, `signed_delta INTEGER`, nới `type CHECK (type IN ('EXPENSE', 'INCOME', 'TRANSFER_OUT', 'TRANSFER_IN', 'ADJUSTMENT'))` và `amount CHECK (amount BETWEEN 1 AND 999999999)`.
     - `INSERT INTO transactions_v12 (...) SELECT ..., 'wallet_default', NULL, NULL FROM transactions;` — bảo toàn **100%** mọi giao dịch cũ, mọi cột v1–v11!
     - `DROP TABLE transactions; ALTER TABLE transactions_v12 RENAME TO transactions;`
     - Tạo lại đủ toàn bộ chỉ mục (`idx_transactions_date`, `idx_transactions_occurrence`, `idx_transactions_wallet`, `idx_transactions_transfer_peer`).
  5. `PRAGMA user_version = 12;`

### 2.3 Logic thuần (`src/logic/wallets.ts` & `src/logic/transfers.ts`)
- **`src/logic/wallets.ts`:**
  - `DEFAULT_WALLET_ID = 'wallet_default'`, `MAX_WALLET_NAME_LENGTH = 30`, `MAX_WALLET_AMOUNT = 999_999_999`.
  - `normalizeWalletName(name: string): string` (`name.trim().toLowerCase()`).
  - `defaultIncludeInBudget(type: WalletType): boolean` (`type !== 'SAVINGS'`).
  - `computeWalletBalance(walletId: string, transactions: readonly Transaction[]): number` (cộng mọi giao dịch chưa xoá của `walletId`: `INCOME`/`TRANSFER_IN` `+amount`, `EXPENSE`/`TRANSFER_OUT` `-amount`, `ADJUSTMENT` `+(signedDelta ?? amount)`).
  - `computeAllWalletBalances(wallets: readonly Wallet[], transactions: readonly Transaction[]): Record<string, number>`.
  - `computeTotalBudgetAssets(wallets: readonly Wallet[], transactions: readonly Transaction[]): number` (tổng số dư các ví `status === 'ACTIVE' && includeInBudget === true`).
  - `getBudgetWalletIdSet(wallets: readonly Wallet[]): ReadonlySet<string>` (id các ví `includeInBudget === true`, kể cả ví đã lưu trữ để giao dịch quá khứ của ví đó vẫn tính đúng).
- **`src/logic/transfers.ts`:**
  - `TransferErrorCode = 'ERR_TRANSFER_SAME_WALLET' | 'ERR_WALLET_NOT_FOUND' | 'ERR_WALLET_ARCHIVED' | 'ERR_WALLET_HAS_TRANSACTIONS' | 'ERR_WALLET_HAS_BALANCE' | 'ERR_WALLET_LAST_ACTIVE' | 'ERR_NAME_DUPLICATE'`.
  - `isCrossBudgetTransfer(fromWallet: Pick<Wallet, 'includeInBudget'>, toWallet: Pick<Wallet, 'includeInBudget'>): 'OUT_OF_BUDGET' | 'INTO_BUDGET' | 'INTERNAL'`.
  - `computeReconcileDelta(currentBalance: number, actualBalance: number): number` (`actualBalance - currentBalance`).
  - `formatTransferTitle(fromWalletName: string, toWalletName: string): string` → `` `${fromWalletName} → ${toWalletName}` `` (`BR-02`, không dấu `+/−`).
- **`src/logic/dailyAllowance.ts` (mở rộng tương thích ngược):**
  - Thêm tuỳ chọn `budgetWalletIds?: ReadonlySet<string>` vào `DailyAllowanceInput` (khi vắng mặt → coi như mọi ví đều thuộc ngân sách, giữ 100% tương thích ngược mọi test cũ!).
  - Khi `budgetWalletIds` có mặt:
    - `EXPENSE` & `INCOME`: chỉ tính nếu `budgetWalletIds.has(t.walletId ?? DEFAULT_WALLET_ID)` (`BR-24`).
    - `ADJUSTMENT`: luôn bỏ qua (`BR-15`, `BR-36`).
    - `TRANSFER_OUT` / `TRANSFER_IN`: tra bản ghi đối ứng qua `transferPeerId`:
      - `TRANSFER_OUT` từ ví thuộc ngân sách sang ví ngoài ngân sách → tính như **chi** (trừ khỏi quỹ ngày/tháng, `BR-33`).
      - `TRANSFER_IN` từ ví ngoài ngân sách vào ví thuộc ngân sách → tính như **thu** (cộng vào quỹ tháng, `BR-33`).
      - Chuyển cùng phía (`in↔in` hoặc `out↔out`) → bỏ qua (`BR-32`).
    - Áp dụng đồng nhất cho cả `computeDailyAllowance` và `computeMonthlyRemaining`!
- **`src/logic/reportByCategory.ts`:** Đảm bảo `TRANSFER_OUT`, `TRANSFER_IN`, `ADJUSTMENT` không bao giờ lọt vào báo cáo danh mục (viết test xác nhận!).

### 2.4 Storage (`src/storage/wallets.ts`, `src/storage/transfers.ts`, `src/storage/transactions.ts`, `src/storage/settings.ts`, `src/storage/backup.ts`, `src/storage/reset.ts`)
- **`src/storage/wallets.ts`:**
  - `listWallets(options?: { includeArchived?: boolean }): Promise<Wallet[]>`
  - `getWallet(id: string): Promise<Wallet | null>`
  - `createWallet(input: { name: string; type: WalletType; openingBalance?: number; includeInBudget?: boolean; setAsDefault?: boolean; date?: string }): Promise<Wallet>`:
    - Kiểm tên `1..30` ký tự, trùng `normalizedName` ném `Error` có `.code = 'ERR_NAME_DUPLICATE'`.
    - Kiểm `openingBalance` nguyên `0..999_999_999`.
    - Trong `runExclusiveTransaction`: insert ví; nếu `openingBalance > 0` insert 1 giao dịch `ADJUSTMENT` (`walletId = wallet.id`, `amount = openingBalance`, `signedDelta = openingBalance`, `note = 'Số dư ban đầu'`, `date = input.date ?? toLocalDate(new Date())`); nếu `setAsDefault` cập nhật `settings.default_wallet_id = wallet.id`.
  - `updateWallet(id: string, patch: { name?: string; type?: WalletType; includeInBudget?: boolean; setAsDefault?: boolean }): Promise<Wallet>` (kiểm trùng tên `ERR_NAME_DUPLICATE`, không đổi `openingBalance` sau khi tạo).
  - `archiveWallet(id: string, options?: { transferToWalletId?: string; date?: string }): Promise<void>`:
    - Kiểm ví tồn tại; không cho lưu trữ ví hoạt động cuối cùng (`ERR_WALLET_LAST_ACTIVE`).
    - Tính `balance` hiện tại của ví trong transaction:
      - Nếu `balance !== 0` và không truyền `transferToWalletId`: ném lỗi `.code = 'ERR_WALLET_HAS_BALANCE'` (`EC-18`).
      - Nếu `balance !== 0` và có `transferToWalletId`: kiểm ví đích tồn tại & `ACTIVE` & khác `id` (`ERR_TRANSFER_SAME_WALLET`), tạo cặp `TRANSFER_OUT`/`TRANSFER_IN` (nếu `balance > 0` chuyển từ `id → target`; nếu `balance < 0` chuyển từ `target → id` để đưa số dư về `0`).
    - Đánh dấu `status = 'ARCHIVED'`. Nếu `settings.default_wallet_id === id`, tự đổi `default_wallet_id` sang ví đích (nếu có) hoặc ví `ACTIVE` đầu tiên còn lại.
  - `deleteWallet(id: string): Promise<void>`:
    - Nếu là ví hoạt động cuối cùng → `ERR_WALLET_LAST_ACTIVE`.
    - Nếu có bất kỳ giao dịch nào (`SELECT 1 FROM transactions WHERE wallet_id = ? LIMIT 1`, kể cả đã xoá mềm) → ném `.code = 'ERR_WALLET_HAS_TRANSACTIONS'` (`BR-35`, hướng dẫn lưu trữ thay vì xoá).
    - Ngược lại xoá ví (nếu đang là `default_wallet_id`, chuyển sang ví `ACTIVE` đầu tiên còn lại).
- **`src/storage/transfers.ts`:**
  - `createTransferAtomic(input: { fromWalletId: string; toWalletId: string; amount: number; date: string; note?: string }): Promise<{ outTx: Transaction; inTx: Transaction }>`:
    - `fromWalletId === toWalletId` → ném lỗi `.code = 'ERR_TRANSFER_SAME_WALLET'` (`BR-31`).
    - Kiểm cả 2 ví tồn tại & `ACTIVE`, `amount` nguyên `1..999_999_999`.
    - Trong `runExclusiveTransaction`: ghi cặp `TRANSFER_OUT` + `TRANSFER_IN` trỏ chéo `transfer_peer_id`.
  - `updateTransferAtomic(txId: string, patch: { amount?: number; note?: string | null; date?: string }): Promise<void>`:
    - Trong `runExclusiveTransaction`: cập nhật đồng thời cả `txId` và `transfer_peer_id` (`EC-17`).
  - `deleteTransferAtomic(txId: string): Promise<void>` & `restoreTransferAtomic(txId: string): Promise<void>`:
    - Xoá mềm / khôi phục đồng thời cả 2 dòng đối ứng trong cùng transaction (`EC-17`).
  - `reconcileWalletBalance(input: { walletId: string; actualBalance: number; date: string; note?: string }): Promise<Transaction | null>`:
    - Trong `runExclusiveTransaction`: tính số dư hiện tại của `walletId`, `delta = actualBalance - currentBalance`. Nếu `delta === 0` trả `null`; ngược lại insert 1 `ADJUSTMENT` với `amount = Math.abs(delta)`, `signedDelta = delta`, `note = trim(note) || 'Đối chiếu số dư'`.
- **`src/storage/transactions.ts`:**
  - `saveTransaction` / `saveTransactionWithSplits` / `updateTransaction`: hỗ trợ `walletId` (mặc định đọc `'wallet_default'` nếu không truyền).
  - `deleteTransaction(id)` và `restoreTransaction(id)`: nếu giao dịch có `transfer_peer_id !== null`, tự động xoá mềm / khôi phục **cả hai dòng** trong cùng transaction (`EC-17`)!
  - `updateTransaction(tx)`: nếu giao dịch là `TRANSFER_OUT` / `TRANSFER_IN` có `transfer_peer_id`, đồng bộ `amount` & `note` sang dòng đối ứng trong cùng transaction (`EC-17`).
  - Thêm `listTransactionsByWallet(walletId: string): Promise<Transaction[]>` và `listAllActiveTransactions(): Promise<Transaction[]>` (hỗ trợ tính số dư chính xác mọi ví).
- **`src/storage/settings.ts`:** Đọc/ghi `defaultWalletId` (mặc định `'wallet_default'`).
- **`src/logic/backup.ts` & `src/storage/backup.ts`:**
  - `BackupData` thêm tuỳ chọn `wallets?: Wallet[]` (chỉ xuất khi khác bản seed `'wallet_default'` đơn lẻ để giữ nguyên checksum v1–v11).
  - `pickTransaction` chỉ thêm `walletId` khi khác `'wallet_default'`, thêm `transferPeerId`/`signedDelta` khi khác `null`. `TRANSACTION_TYPES` hỗ trợ đủ 5 loại.
  - `pickSettings` chỉ thêm `defaultWalletId` khi khác `'wallet_default'`.
  - `importSnapshotAtomic` khôi phục `wallets` + `wallet_id` + `transfer_peer_id` + `signed_delta` + `default_wallet_id`, vẫn tương thích 100% file backup v1–v11.
- **`src/storage/reset.ts`:** Xoá toàn bộ `wallets`, chạy lại `SEED_DEFAULT_WALLET_SQL`, đặt lại `settings.default_wallet_id = 'wallet_default'` trong cùng transaction.

---

## 3. Hợp đồng FE (`FE Builder` — nhánh `feat/fe-us13`, kế thừa `US26` Dark Mode)

### Owned Paths
`src/components/WalletIcon.tsx` *(mới)*, `src/components/WalletCard.tsx` *(mới)*, `src/components/WalletTypeChip.tsx` *(mới)*, `src/components/TransferSheet.tsx` *(mới)*, `src/components/ReconcileSheet.tsx` *(mới)*, `src/components/WalletArchiveDialog.tsx` *(mới)*, `src/components/TransactionItem.tsx`, `src/screens/WalletListScreen.tsx` *(mới)*, `src/screens/WalletFormScreen.tsx` *(mới)*, `src/screens/WalletDetailScreen.tsx` *(mới)*, `src/screens/AddExpenseScreen.tsx`, `src/screens/EditTransactionSheet.tsx`, `src/screens/BudgetScreen.tsx`, `src/screens/SettingsScreen.tsx`, `src/screens/HomeScreen.tsx`, `src/hooks/useWallets.ts` *(mới)*, `src/hooks/useTodayTransactions.ts`, `src/app/_layout.tsx`, `src/app/wallets/index.tsx` *(mới)*, `src/app/wallets/form.tsx` *(mới)*, `src/app/wallets/[id].tsx` *(mới)*.

### Yêu cầu giao diện (khớp `docs/design/screens/WalletListScreen.md` & hỗ trợ Dark Mode qua `useThemeColors()`)
1. **Điểm vào:** Thêm `ListRow` `"Ví của tôi"` ở `BudgetScreen` (mục quản lý) và `SettingsScreen` (mục `"Tiện ích mở rộng"`), dẫn tới `/wallets`.
2. **`WalletListScreen` (`/wallets`):**
   - `TopBar` `"Ví của tôi"` + nút `"+ Thêm ví"` (>= 48x48).
   - Thẻ tổng số dư `"Tổng tài sản tính ngân sách"` + nút `"Chuyển tiền"` (mở `TransferSheet`).
   - Danh sách `WalletCard`: `WalletIcon`, tên ví, loại (`Tiền mặt`, `Ngân hàng`, `Ví điện tử`, `Tiết kiệm`, `Khác`), badge `"Mặc định"` / `"Ngoài ngân sách"`, số dư động (âm hiện `colors.dangerText` kèm `"Số dư đang âm"`).
   - Nếu chỉ mới có ví khởi tạo, hiển thị gợi ý thêm ví ngân hàng / ví điện tử.
   - Mục `"Ví đã lưu trữ"` thu gọn ở dưới khi có ví `ARCHIVED`.
3. **`WalletFormScreen` (`/wallets/form`):**
   - `TextField` tên ví (`1..30` ký tự, hiện `"Tên này đã có"` khi `ERR_NAME_DUPLICATE`).
   - `WalletTypeChip` 5 loại (`Tiền mặt`, `Ngân hàng`, `Ví điện tử`, `Tiết kiệm`, `Khác`); chọn `SAVINGS` khi tạo mới tự tắt `includeInBudget`, loại khác tự bật.
   - `AmountInput` + `NumericKeypad` cho số dư ban đầu (chỉ khi tạo mới).
   - `ToggleRow` `"Tính vào ngân sách & hạn mức ngày"` & `ToggleRow` `"Đặt làm ví mặc định khi ghi chi"`.
   - Khi sửa ví: nút `"Lưu trữ ví"` mở `WalletArchiveDialog` nếu còn số dư (`"Ví còn số dư <số tiền>. Chuyển số dư sang ví khác trước khi lưu trữ?"` + chọn ví nhận + nút xác nhận).
4. **`WalletDetailScreen` (`/wallets/[id]`), `TransferSheet`, `ReconcileSheet`:**
   - Số dư hiện tại (cảnh báo `"Số dư đang âm"` nếu < 0), 2 nút `"Chuyển tiền"` & `"Đối chiếu số dư"`, danh sách giao dịch của ví (dùng `TransactionItem`, với `TRANSFER_OUT`/`TRANSFER_IN` hiển thị `"<Từ ví> → <Đến ví>"` không dấu `+/−` theo `BR-02`, với `ADJUSTMENT` hiển thị `"Đối chiếu số dư"` kèm dấu `+`/`−`).
   - `TransferSheet`: chọn `"Từ ví"`, `"Đến ví"` (chỉ ví `ACTIVE`), `AmountInput`, ngày & ghi chú; chọn 2 ví giống nhau hiện lỗi `"Chọn hai ví khác nhau"` và khoá nút Lưu; hiện chú thích tự động `"Chuyển sang ví ngoài ngân sách sẽ trừ khỏi quỹ tháng này"` khi chuyển từ ví `includeInBudget=true` → `false` (và ngược lại khi chuyển vào quỹ).
   - `ReconcileSheet`: hiện `"Số dư trên app: <số tiền>"`, ô nhập `"Số dư thực tế hiện có"`, xem trước chênh lệch (`+`/`−`), xác nhận gọi `reconcileWalletBalance`.
5. **`AddExpenseScreen` & `HomeScreen`:**
   - `AddExpenseScreen` tự lấy `defaultWalletId` làm ví mặc định (không cần chạm vẫn ghi chi ≤ 3 thao tác — AC6), hiển thị chip phụ chọn ví (chỉ liệt kê ví `ACTIVE`, ẩn ví `ARCHIVED`) cho phép đổi nhanh khi cần.
   - `HomeScreen` / `useTodayTransactions`: truyền `budgetWalletIds` từ danh sách ví vào `computeDailyAllowance` và `computeMonthlyRemaining` để khoản chi ở ví `includeInBudget = false` không trừ hạn mức ngày (`BR-24`) và chuyển tiền qua biên ngân sách tính đúng (`BR-33`).
6. **Dark Mode & Token:** Toàn bộ component/screen mới của `US13` dùng `useThemeColors()`, 0 hex cứng, 0 `fontWeight:` viết cứng, 0 emoji, mọi vùng bấm >= 48x48px.

---

## 4. Tiêu chí kiểm chứng (QA & Reviewer — nhánh `test/us13`)
- Unit tests + JSDOM screen QA suite `__tests__/us13-screen-qa-test.jsx` phủ trọn vẹn AC1–AC6 của `US13a` và AC1–AC5 của `US13b` (gồm migration `v11 → v12` bảo toàn dữ liệu cũ, số dư âm, `BR-24`, `BR-32`, `BR-33`, `BR-35`, `EC-17`, `EC-18`, `ADJUSTMENT`, Dark Mode).
- `npm run typecheck`: 0 lỗi · `TZ=Asia/Ho_Chi_Minh npm run test`: 100% PASS (2 lượt liên tiếp, 0 dependency mới).
- Quét 0 hex cứng / 0 `fontWeight:` ngoài `src/theme/` / 0 emoji · `scripts/sync-skills.sh --check` 24/24 OK · `EXPO_OFFLINE=1 npx expo export --platform android` PASS.
