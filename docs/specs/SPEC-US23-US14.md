# SPEC — US23 + US14: Danh mục tự tạo (2 cấp), Gộp danh mục 24h & Hạn mức từng danh mục

> **Nhánh tích hợp:** `feature/US23-US14-categories-budgets` · **Sprint:** 7 (R2.2b) · **Story Points:** 10 SP (US23: 5 SP + US14: 5 SP) · **Figma:** M13 (5 frames) + M14 (4 frames) = 9 frames · **Ngày chốt:** 01/12/2026

## 1. Tài liệu nguồn (bắt buộc đọc trước khi code)
- `docs/requirements/US23-custom-categories.md` (AC1–AC7, BR-40..BR-43, EC-22, `ERR_NAME_DUPLICATE`)
- `docs/requirements/US14-category-budgets.md` (AC1–AC6, BR-26, BR-27, BR-43, EC-22)
- `docs/design/screens/CategoryManageScreen.md` (M13)
- `docs/design/screens/CategoryBudgetScreen.md` (M14)
- `.agents/skills/design-system/SKILL.md` §4.2, §4.3 (0 hex cứng, 0 emoji, vùng bấm ≥ `48 × 48 dp`)

## 2. Owned Paths (phân tách tuyệt đối BE / FE / QA)
- **BE & Ops Builder (`feat/be-us23-us14`):**
  - `src/types.ts`
  - `src/storage/migrations.ts` (`v8 → v9`, `CURRENT_SCHEMA_VERSION = 9` trên nhánh)
  - `src/storage/categories.ts` *(mới)*
  - `src/storage/categoryBudgets.ts` *(mới)*
  - `src/storage/transactions.ts` (giữ `categoryId` tuỳ chọn trên `INCOME` cho AC7; không phá hành vi cũ khi `categoryId = null`)
  - `src/storage/reset.ts` (xoá `category_budgets`, `category_merges`, `categories` rồi seed lại 7 danh mục hệ thống trong cùng `withTransactionAsync`)
  - `src/logic/categories.ts` (giữ nguyên `CATEGORIES` & `DEFAULT_EXPENSE_CATEGORY`, bổ sung helpers danh mục 2 cấp + thu nhập)
  - `src/logic/reportByCategory.ts` (bổ sung tham số tuỳ chọn `categories?: readonly Category[]` cộng dồn danh mục con BR-43 & giữ danh mục ẩn AC4; 100% tương thích ngược khi bỏ qua tham số)
  - `src/logic/categoryBudget.ts` *(mới)*
  - `src/logic/backup.ts` & `src/storage/backup.ts` (xuất/nhập `categories` tùy biến & `categoryBudgets`, giữ nguyên `categoryId` trên `INCOME`, bảo toàn checksum `<= v8` khi không có dữ liệu mới)
  - Unit tests: `__tests__/categories-logic-test.ts`, `__tests__/categoryBudget-test.ts`, `__tests__/storage-categories-test.ts`, `__tests__/storage-categoryBudgets-test.ts`, cập nhật `__tests__/migrations-test.ts`, `__tests__/reportByCategory-test.ts`, `__tests__/storage-backup-test.ts`, `__tests__/storage-reset-test.ts`
- **FE Builder (`feat/fe-us23-us14`):**
  - `src/theme/colors.ts` (thêm `resolveCategoryColor(colorKeyOrId)` — giữ nguyên `colors` & `categoryColors`)
  - `src/components/QuickCategoryChip.tsx` (hỗ trợ danh sách `categories` động cho Chi/Thu + nút `"Tuỳ chỉnh"`)
  - `src/components/CategoryBudgetRow.tsx` *(mới)*
  - `src/components/CategoryBudgetSheet.tsx` *(mới)*
  - `src/components/CategoryHideDialog.tsx` *(mới)*
  - `src/components/CategoryMergeDialog.tsx` *(mới)*
  - `src/screens/CategoryManageScreen.tsx` *(mới)*
  - `src/screens/CategoryFormScreen.tsx` *(mới)*
  - `src/screens/CategoryBudgetScreen.tsx` *(mới)*
  - `src/screens/AddExpenseScreen.tsx` (đọc danh mục hoạt động, nút `"Tuỳ chỉnh"` → `/categories`, chip chọn danh mục thu ở tab `"Thu"` mặc định `thu_nhap` hoặc bỏ trống — AC7)
  - `src/screens/EditTransactionSheet.tsx` (đọc danh mục hoạt động + giữ hiển thị danh mục đang gắn kể cả khi đã ẩn)
  - `src/screens/BudgetScreen.tsx` (thêm lối vào `"Hạn mức theo danh mục"` → `/category-budgets` và `"Quản lý danh mục"` → `/categories`)
  - `src/screens/ReportScreen.tsx` (truyền `categories` vào `reportByCategory` để cộng dồn con BR-43 + hiện tên/màu tùy biến + nút `"Hạn mức danh mục"` → `/category-budgets`)
  - `src/screens/ReportCategoryDetailScreen.tsx` (hiện tên/màu danh mục tùy biến + gộp giao dịch của danh mục cha và mọi danh mục con khi xem chi tiết cha — AC5)
  - `src/app/categories/index.tsx`, `src/app/categories/form.tsx`, `src/app/category-budgets/index.tsx`, `src/app/_layout.tsx`
  - **KHÔNG ĐỤNG `src/screens/SettingsScreen.tsx`** (thuộc luồng song song US12 để tránh xung đột).
- **QA & Reviewer (`test/us23-us14`):**
  - `__tests__/us23-us14-screen-qa-test.jsx` *(mới)* — kiểm chứng toàn bộ AC1–AC7 (US23) & AC1–AC6 (US14) bằng `sql.js` thật + `render()`.

## 3. Data Contract & SQLite Migration (`v8 → v9`)

### 3.1 `src/types.ts`
```ts
export type BuiltinCategoryId =
  | 'an_uong'
  | 'di_chuyen'
  | 'nha_tro'
  | 'hoc_tap'
  | 'mua_sam'
  | 'khac';

export type BuiltinIncomeCategoryId = 'thu_nhap';

/** Cho phép 6 mã chi hệ thống, `thu_nhap` và UUID danh mục tự tạo (US23) mà không vỡ code cũ. */
export type CategoryId = BuiltinCategoryId | BuiltinIncomeCategoryId | (string & {});

export type CategoryKind = 'EXPENSE' | 'INCOME';
export type CategoryColorKey =
  | 'an_uong'
  | 'di_chuyen'
  | 'nha_tro'
  | 'hoc_tap'
  | 'mua_sam'
  | 'khac'
  | 'primary'
  | 'success';
export type CategoryIconKey =
  | 'an_uong'
  | 'di_chuyen'
  | 'nha_tro'
  | 'hoc_tap'
  | 'mua_sam'
  | 'khac'
  | 'wallet'
  | 'bolt'
  | 'target';

export interface Category {
  id: CategoryId;
  kind: CategoryKind;
  name: string; // 1..30 ký tự (đã trim)
  normalizedName: string; // chữ thường chuẩn hoá để chống trùng cùng kind + parentId
  iconKey: CategoryIconKey;
  colorKey: CategoryColorKey;
  parentId: CategoryId | null; // null = cấp 1; non-null = cấp 2 (tối đa 2 cấp)
  sortOrder: number;
  isSystem: boolean; // BR-40: 6 danh mục chi + thu_nhap có isSystem = true, không xoá được
  hidden: boolean; // Ẩn khỏi màn nhập, vẫn hiện trong Báo cáo & Lịch sử
  createdAt: string;
  updatedAt: string;
}

export interface CategoryMergeRecord {
  id: string;
  sourceCategoryId: CategoryId;
  targetCategoryId: CategoryId;
  kind: CategoryKind;
  mergedAt: string; // ISO 8601
  expiresAt: string; // mergedAt + 24 giờ (BR-42)
  undoneAt: string | null;
}

export type CategoryRolloverPolicy = 'NONE' | 'CARRY_LEFTOVER';
export type CategoryBudgetStatus = 'SAFE' | 'WARNING' | 'OVER';

export interface CategoryBudget {
  id: string;
  month: string; // YYYY-MM
  categoryId: CategoryId; // Danh mục chi cấp 1
  amount: number; // Số nguyên VND 1_000..99_999_999
  rolloverPolicy: CategoryRolloverPolicy; // Mặc định 'NONE'
  alertAtPercent: number; // Số nguyên 50..100, mặc định 70
  createdAt: string;
  updatedAt: string;
}
```

### 3.2 Migration `migrateV8ToV9` (`src/storage/migrations.ts`)
- Tạo bảng `categories`:
  - `id TEXT PRIMARY KEY`
  - `kind TEXT NOT NULL CHECK (kind IN ('EXPENSE', 'INCOME'))`
  - `name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 30)`
  - `normalized_name TEXT NOT NULL`
  - `icon_key TEXT NOT NULL`
  - `color_key TEXT NOT NULL`
  - `parent_id TEXT`
  - `sort_order INTEGER NOT NULL DEFAULT 0`
  - `is_system INTEGER NOT NULL DEFAULT 0`
  - `hidden INTEGER NOT NULL DEFAULT 0`
  - `created_at TEXT NOT NULL`
  - `updated_at TEXT NOT NULL`
- Seed 7 danh mục hệ thống (`INSERT OR IGNORE INTO categories ...`, `created_at = '2026-01-01T00:00:00.000Z'`, `updated_at = '2026-01-01T00:00:00.000Z'`):
  - `an_uong` (`EXPENSE`, `'Ăn uống'`, `'ăn uống'`, `'an_uong'`, `'an_uong'`, `NULL`, `1`, `1`, `0`)
  - `di_chuyen` (`EXPENSE`, `'Di chuyển'`, `'di chuyển'`, `'di_chuyen'`, `'di_chuyen'`, `NULL`, `2`, `1`, `0`)
  - `nha_tro` (`EXPENSE`, `'Nhà trọ & Điện nước'`, `'nhà trọ & điện nước'`, `'nha_tro'`, `'nha_tro'`, `NULL`, `3`, `1`, `0`)
  - `hoc_tap` (`EXPENSE`, `'Học tập & Tài liệu'`, `'học tập & tài liệu'`, `'hoc_tap'`, `'hoc_tap'`, `NULL`, `4`, `1`, `0`)
  - `mua_sam` (`EXPENSE`, `'Mua sắm & Sinh hoạt'`, `'mua sắm & sinh hoạt'`, `'mua_sam'`, `'mua_sam'`, `NULL`, `5`, `1`, `0`)
  - `khac` (`EXPENSE`, `'Khác'`, `'khác'`, `'khac'`, `'khac'`, `NULL`, `6`, `1`, `0`)
  - `thu_nhap` (`INCOME`, `'Thu nhập'`, `'thu nhập'`, `'wallet'`, `'success'`, `NULL`, `1`, `1`, `0`)
- Tạo bảng `category_merges`:
  - `id TEXT PRIMARY KEY`
  - `source_category_id TEXT NOT NULL`
  - `target_category_id TEXT NOT NULL`
  - `kind TEXT NOT NULL CHECK (kind IN ('EXPENSE', 'INCOME'))`
  - `snapshot_json TEXT NOT NULL`
  - `merged_at TEXT NOT NULL`
  - `expires_at TEXT NOT NULL`
  - `undone_at TEXT`
- Tạo bảng `category_budgets`:
  - `id TEXT PRIMARY KEY`
  - `month TEXT NOT NULL`
  - `category_id TEXT NOT NULL`
  - `amount INTEGER NOT NULL CHECK (amount BETWEEN 1000 AND 99999999)`
  - `rollover_policy TEXT NOT NULL DEFAULT 'NONE' CHECK (rollover_policy IN ('NONE', 'CARRY_LEFTOVER'))`
  - `alert_at_percent INTEGER NOT NULL DEFAULT 70 CHECK (alert_at_percent BETWEEN 50 AND 100)`
  - `created_at TEXT NOT NULL`
  - `updated_at TEXT NOT NULL`
  - `UNIQUE(month, category_id)`
- Chỉ mục: `idx_categories_kind_sort ON categories(kind, sort_order)`, `idx_categories_parent ON categories(parent_id)`, `idx_category_budgets_month ON category_budgets(month)`, `idx_category_merges_expires ON category_merges(expires_at)`.
- `PRAGMA user_version = 9;` và `export const CURRENT_SCHEMA_VERSION = 9;`.

## 4. API Contracts & Quy tắc nghiệp vụ

### 4.1 Pure Logic (`src/logic/categories.ts`, `src/logic/reportByCategory.ts`, `src/logic/categoryBudget.ts`)
- `src/logic/categories.ts`:
  - Giữ nguyên `CATEGORIES`, `DEFAULT_EXPENSE_CATEGORY`.
  - Xuất thêm `DEFAULT_INCOME_CATEGORY = 'thu_nhap'`, `MAX_CATEGORY_NAME_LENGTH = 30`, `CATEGORY_ICON_KEYS`, `CATEGORY_COLOR_KEYS`, `SYSTEM_CATEGORIES`.
  - `normalizeCategoryName(name: string): string`: `name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi-VN')`.
  - `validateCategoryName(name: string): { ok: true; trimmed: string; normalized: string } | { ok: false; error: 'EMPTY' | 'TOO_LONG' }`.
  - `buildCategoryTree(categories: readonly Category[], kind: CategoryKind, options?: { includeHidden?: boolean })`: trả mảng `{ parent: Category; children: Category[] }` sắp theo `sortOrder ASC`, `createdAt ASC`.
  - `rollupCategoryIdToParent(categoryId: CategoryId, categories: readonly Category[]): CategoryId`: nếu là con → trả `parentId`, ngược lại trả chính nó.
  - `matchesCategoryOrChildren(txCategoryId: CategoryId | null, targetCategoryId: CategoryId, categories: readonly Category[]): boolean`: dùng cho `ReportCategoryDetailScreen` (AC5).
  - `resolveCategoryMeta(categoryId: CategoryId | null, categories?: readonly Category[])`: trả `{ id, name, iconKey, colorKey, parentId, isSystem, hidden }` với fallback an toàn về `CATEGORIES` / `khac`.
- `src/logic/reportByCategory.ts`:
  - `reportByCategory(transactions, range, splitsByTxId?, categories?)`:
    - Không truyền `categories`: hành vi **giữ nguyên 100%**.
    - Có truyền `categories`: ánh xạ mỗi `categoryId` qua `rollupCategoryIdToParent` (`BR-43`), gom tất cả danh mục chi cấp 1 (gồm cả danh mục đã ẩn `hidden = true` — AC4 và danh mục tùy biến), bỏ 0đ, sắp tiền giảm dần rồi `sortOrder ASC`.
- `src/logic/categoryBudget.ts`:
  - `MIN_CATEGORY_BUDGET = 1_000`, `MAX_CATEGORY_BUDGET = 99_999_999`, `DEFAULT_ALERT_AT_PERCENT = 70`.
  - `validateCategoryBudgetAmount(amount: number): boolean` (số nguyên `1_000..99_999_999`).
  - `computeEffectiveCategoryLimit(currentBudget: CategoryBudget, prevMonthBudget: CategoryBudget | null, prevMonthSpent: number)`:
    - Nếu `prevMonthBudget && prevMonthBudget.rolloverPolicy === 'CARRY_LEFTOVER'`: `carryOver = Math.max(0, prevMonthBudget.amount - prevMonthSpent)` (**chỉ chuyển phần dư dương — BR-27**; chi lố không trừ sang tháng sau!).
    - Ngược lại `carryOver = 0`.
    - `effectiveLimit = currentBudget.amount + carryOver`.
  - `computeCategoryBudgetProgress({ budget, spent, prevMonthBudget, prevMonthSpent })`:
    - Tính `effectiveLimit`, `carryOver`, `percent = Math.round((spent * 100) / effectiveLimit)`, `remaining = effectiveLimit - spent`, `overAmount = Math.max(0, spent - effectiveLimit)`.
    - Trạng thái: `spent > effectiveLimit` → `'OVER'`; else `spent * 100 >= effectiveLimit * budget.alertAtPercent` → `'WARNING'`; else `'SAFE'`.
  - `checkCategoryBudgetsExceedMonthly(budgets: readonly CategoryBudget[], monthlyBudgetAmount: number | null)`:
    - Trả `{ totalCategoryBudgets, exceeds: monthlyBudgetAmount !== null && totalCategoryBudgets > monthlyBudgetAmount }` (`BR-26` — cảnh báo, không chặn).
  - `computeCategoryBudgetRows({ month, categories, currentBudgets, prevBudgets, currentMonthTransactions, currentMonthSplits, prevMonthTransactions, prevMonthSplits })`:
    - Dùng `reportByCategory` có `categories` để tính `spent` cộng dồn danh mục con (`BR-43`) cho cả tháng hiện tại và tháng trước.
    - Trả `{ budgetedRows, unbudgetedCategories, totalCategoryBudgets }` cho danh mục chi cấp 1 (hiển thị danh mục đang hiện, cộng thêm danh mục ẩn nếu tháng đó đang có hạn mức).

### 4.2 Storage (`src/storage/categories.ts`, `src/storage/categoryBudgets.ts`)
- Dùng lazy `require('expo-crypto')` cho `randomUUID` (giống `src/storage/goals.ts` / `splitGroups.ts`).
- `src/storage/categories.ts`:
  - `listCategories(options?: { kind?: CategoryKind; includeHidden?: boolean }): Promise<Category[]>`
  - `getCategory(id: CategoryId): Promise<Category | null>`
  - `createCategory(input: { kind: CategoryKind; name: string; iconKey: CategoryIconKey; colorKey: CategoryColorKey; parentId?: CategoryId | null }, deps?): Promise<Category>`:
    - Kiểm tra tên hợp lệ (`1..30` ký tự).
    - Nếu có `parentId`: bắt buộc cha tồn tại, cùng `kind`, và cha phải là cấp 1 (`parent.parentId === null`) — chặn cấp 3 (`ERR_CATEGORY_MAX_DEPTH`).
    - Chặn trùng `normalized_name` trong cùng `(kind, parent_id)` → ném `Error('ERR_NAME_DUPLICATE')`.
  - `updateCategory(id, patch: { name?: string; iconKey?: CategoryIconKey; colorKey?: CategoryColorKey; parentId?: CategoryId | null; sortOrder?: number }, deps?): Promise<Category>`:
    - Không đổi `kind` sau khi tạo.
    - Nếu danh mục đang có danh mục con mà đặt `parentId !== null` → ném `Error('ERR_CATEGORY_MAX_DEPTH')`.
    - Kiểm tra `ERR_NAME_DUPLICATE` (loại trừ chính `id`).
  - `reorderCategories(orderedIds: readonly CategoryId[], deps?): Promise<void>`: cập nhật `sort_order` trong 1 `withTransactionAsync`.
  - `setCategoryHidden(id: CategoryId, hidden: boolean, deps?): Promise<Category>`: áp dụng được cho cả `isSystem = true`.
  - `countCategoryUsage(id: CategoryId): Promise<number>`: đếm tổng `transactions` (chưa xoá mềm) + `transaction_splits` + `recurring_rules` đang tham chiếu `id`.
  - `deleteCategory(id: CategoryId): Promise<void>`:
    - Nếu `isSystem` → ném `Error('ERR_CATEGORY_SYSTEM')`.
    - Nếu có danh mục con → ném `Error('ERR_CATEGORY_HAS_CHILDREN')`.
    - Nếu `countCategoryUsage(id) > 0` → ném `Error('ERR_CATEGORY_HAS_TRANSACTIONS')` (BR-41).
    - Nếu 0 giao dịch → xoá cả `category_budgets` liên quan và xoá dòng trong `categories` trong 1 `withTransactionAsync`.
  - `mergeCategories(sourceId: CategoryId, targetId: CategoryId, deps?: { now?: Date; newId?: () => string }): Promise<CategoryMergeRecord>`:
    - Yêu cầu `sourceId !== targetId`, cùng `kind`, `target` chưa ẩn, `source` không có danh mục con (hoặc nếu gộp cha → chặn bằng `ERR_CATEGORY_HAS_CHILDREN` để tránh phá cây 2 cấp).
    - Trong 1 `withTransactionAsync`:
      1. Chụp snapshot: danh sách `transactionIds`, `splitIds`, `recurringRuleIds` của `source`, danh sách toàn bộ `category_budgets` của `source` và của `target` (ở những tháng `source` có hạn mức), và `sourcePreviousHidden`.
      2. `UPDATE transactions SET category_id = ? WHERE category_id = ?`
      3. `UPDATE transaction_splits SET category_id = ? WHERE category_id = ?`
      4. `UPDATE recurring_rules SET category_id = ? WHERE category_id = ?`
      5. **EC-22:** Với mỗi dòng `category_budgets` của `source` ở tháng `m`:
         - Nếu `target` đã có hạn mức ở tháng `m`: cộng dồn `Math.min(99_999_999, target.amount + source.amount)` vào `target`, rồi xoá dòng của `source`.
         - Nếu `target` chưa có hạn mức ở tháng `m`: cập nhật `category_id = targetId` (chuyển sang `target`).
      6. Đặt `categories.hidden = 1` cho `sourceId`.
      7. Lưu bản ghi `category_merges` với `expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString()`.
  - `listUndoableCategoryMerges(now?: Date): Promise<CategoryMergeRecord[]>`: trả các lần gộp có `undone_at IS NULL AND expires_at >= nowIso` (mới nhất lên đầu).
  - `undoCategoryMerge(mergeId: string, now?: Date): Promise<void>`:
    - Nếu không tồn tại / đã hoàn tác / `nowIso > expires_at` → ném `Error('ERR_MERGE_UNDO_EXPIRED')`.
    - Trong 1 `withTransactionAsync`: khôi phục chính xác `transactions`, `transaction_splits`, `recurring_rules`, `category_budgets` (cả bản cũ của `target` & `source`), khôi phục `categories.hidden` của `source`, và cập nhật `undone_at = nowIso`.
- `src/storage/categoryBudgets.ts`:
  - `listCategoryBudgets(month: string): Promise<CategoryBudget[]>`
  - `getCategoryBudget(month: string, categoryId: CategoryId): Promise<CategoryBudget | null>`
  - `upsertCategoryBudget(input: { month: string; categoryId: CategoryId; amount: number; rolloverPolicy?: CategoryRolloverPolicy; alertAtPercent?: number }, deps?): Promise<CategoryBudget>` (validate `1_000..99_999_999`, `50..100`, `ON CONFLICT(month, category_id) DO UPDATE`)
  - `deleteCategoryBudget(month: string, categoryId: CategoryId): Promise<void>`

### 4.3 Backup/Restore tương thích ngược (`src/logic/backup.ts`, `src/storage/backup.ts`)
- `BackupData` thêm tuỳ chọn: `categories?: Category[];`, `categoryBudgets?: CategoryBudget[];`.
- Chỉ xuất `categories` khi có ít nhất 1 danh mục không thuộc 7 bản seed mặc định nguyên bản (tức có danh mục tự tạo, hoặc danh mục hệ thống đã đổi tên/icon/màu/ẩn/thứ tự); chỉ xuất `categoryBudgets` khi có ít nhất 1 dòng. Nhờ vậy dữ liệu cũ chưa dùng US23/US14 giữ nguyên 100% checksum `<= v8`.
- `importSnapshotAtomic`: nhập `categories` (ghi đè theo `updatedAt` mới hơn; giữ nguyên `is_system` cho 7 mã hệ thống) và `categoryBudgets` (ghi đè theo `(month, category_id)` khi `updatedAt` mới hơn). Với `transactions` loại `INCOME`: giữ `t.categoryId ?? null` thay vì xoá mất danh mục thu.

## 5. UI Contract & Chữ trên màn hình (khớp verbatim M13 & M14)
- **Routes:**
  - `/categories` → `CategoryManageScreen`
  - `/categories/form` (params: `id?`, `kind?`) → `CategoryFormScreen`
  - `/category-budgets` (params: `month?`) → `CategoryBudgetScreen`
- **`CategoryManageScreen` (M13):**
  - `TopBar` back-title `"Quản lý danh mục"` + nút `"+ Thêm"` (vùng bấm ≥ 48×48).
  - `SegmentedControl` `"Danh mục chi"` | `"Danh mục thu"`.
  - Nếu có merge hoàn tác được trong 24h: hiện thẻ `"Đã gộp <A> vào <B>"` + nút `"Hoàn tác"` (≥ 48dp).
  - Danh sách danh mục cha kèm nút lên/xuống sắp xếp `sortOrder` (≥ 48×48), danh mục con thụt lề bên dưới; nhãn `"Hệ thống"` nếu `isSystem`.
  - Mục thu gọn cuối trang `"Đã ẩn (<n>)"` để mở/hiện lại.
- **`CategoryFormScreen` (M13):**
  - `TopBar`: `"Thêm danh mục"` / `"Sửa danh mục"`.
  - `SegmentedControl` `"Chi"` | `"Thu"` (khoá khi sửa).
  - `TextField` tên (`1`–`30` ký tự); lỗi trùng: `"Tên này đã có"`.
  - Chọn danh mục cha (tuỳ chọn; chỉ hiện cấp 1 cùng `kind` chưa ẩn; ẩn/khoá nếu danh mục đang sửa đã có con).
  - Lưới chọn `iconKey` (`Icon.tsx`) và chọn màu (`CATEGORY_COLOR_KEYS` dùng `resolveCategoryColor`, 0 hex cứng!).
  - Chế độ Sửa: `"Ẩn danh mục"` / `"Hiện lại danh mục"`, `"Gộp vào danh mục khác"` (mở `CategoryMergeDialog`), và nút `dangerText` `"Xoá danh mục"` (chỉ hiện khi `!isSystem`; nếu có giao dịch mở `CategoryHideDialog`: `"Danh mục này đã có <n> giao dịch"`, `"Không thể xoá để giữ lịch sử báo cáo. Bạn có thể ẩn khỏi màn nhập."`, nút `"Ẩn danh mục"` / `"Để sau"`).
- **`CategoryMergeDialog` (M13):**
  - Chọn danh mục đích (cùng `kind`, đang hiện, khác nguồn).
  - Mô tả `"Mọi giao dịch và hạn mức của <A> sẽ chuyển sang <B>, sau đó <A> sẽ bị ẩn. Bạn có thể hoàn tác trong 24 giờ."`, nút `"Gộp danh mục"` / `"Huỷ"`.
- **`CategoryBudgetScreen` (M14):**
  - `TopBar`: `"Hạn mức danh mục · Tháng MM/YYYY"`.
  - Khung cảnh báo khi tổng hạn mức > ngân sách tháng (nền `colors.warningLight`, chữ `colors.warningText`): `"Tổng hạn mức danh mục (<tổng>) đang lớn hơn ngân sách tháng (<ngân sách>)"`.
  - Danh sách `CategoryBudgetRow`: chấm màu + tên + `StatusChip` (`"An toàn"` / `"Sắp chạm"` / `"Vượt mức"`), `ProgressBar`, dòng `"Đã chi <spent> / <limit> (Còn <rem>)"` hoặc `"Đã vượt <over>"` (`colors.dangerText`), dòng nhỏ `"+<carry> dư tháng trước"` khi `carryOver > 0`, nút `"Xem chi tiết"` → `/report-category`.
  - Mục `"Chưa đặt hạn mức"` bên dưới — chạm để mở `CategoryBudgetSheet`.
- **`CategoryBudgetSheet` (M14):**
  - Tiêu đề `"Hạn mức · <Tên danh mục>"`, `AmountInput` + `NumericKeypad` (`amount >= 1.000đ`), `ToggleRow` `"Chuyển phần dư sang tháng sau"` (mô tả `"Chỉ chuyển phần dư dương; chi lố không trừ sang tháng sau"`), chọn ngưỡng cảnh báo `alertAtPercent` (`50%`, `70%`, `80%`, `90%`, `100%`, mặc định `70%`), nút `"Lưu hạn mức"` + nút `dangerText` `"Bỏ hạn mức này"` (khi đang sửa).
- **Lối vào không đụng `SettingsScreen`:**
  - `AddExpenseScreen`: nút `"Tuỳ chỉnh"` ở góc/cuối lưới danh mục (mở `/categories`), chip chọn danh mục thu ở tab `"Thu"`.
  - `BudgetScreen`: 2 dòng trong card công cụ: `"Hạn mức theo danh mục"` → `/category-budgets` và `"Quản lý danh mục"` → `/categories`.
  - `ReportScreen`: nút `"Hạn mức danh mục"` → `/category-budgets`.

## 6. Tiêu chí nghiệm thu (Definition of Done)
- `npm run typecheck`: 0 lỗi.
- `TZ=Asia/Ho_Chi_Minh npm run test`: 100% PASS (không vỡ test cũ).
- Quét `src/screens` & `src/components`: 0 mã màu hex cứng, 0 emoji.
- `EXPO_OFFLINE=1 npx expo export --platform android --output-dir dist` thành công (xoá `dist`, không commit).
- Toàn bộ AC1–AC7 (US23) và AC1–AC6 (US14) có test tự động xác minh trên `sql.js`.
