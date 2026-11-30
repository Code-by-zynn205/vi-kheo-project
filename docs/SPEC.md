# Feature Spec: US01 – Ghi khoản chi (kèm dựng khung dự án)

> **Giai đoạn:** 4 – Vibe Code · **Skill:** tech-decision, budget-logic, design-system, frontend-ui, writing-plans · **Trạng thái:** Đã duyệt triển khai (chủ dự án phê duyệt ngày 30/11/2026; chốt `TransactionType = 'EXPENSE' | 'INCOME'` viết hoa) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 30/11/2026

- **Source PRD:** `docs/requirements/US01-add-expense.md`
- **Technical Spec & Plan:** `docs/plans/specs/2026-11-26-US01-add-expense-design.md`, `docs/plans/2026-11-26-US01-add-expense.md`
- **Architecture & Design References:** `docs/architecture/ADR-01-app-platform.md`, `docs/architecture/ADR-02-local-storage.md`, `docs/architecture/technical-design.md`, `docs/design/screens/AddExpenseScreen.md`, `docs/design/screens/HomeScreen.md`, `docs/design/screens/SplashScreen.md`, `docs/requirements/data-analysis.md`
- **Target PR Branch:** `feature/US01-add-expense` (chỉ `Coordinator & PR Lead` được tích hợp và mở PR; không commit/merge trực tiếp vào `main`)
- **Execution Order:** **Tuần tự** — Phase 1: `BE & Ops Builder` hoàn tất trọn bộ Scaffold + Storage + Logic + Unit Tests (`feat/be-us01`) → `Coordinator & PR Lead` review chéo → Phase 2: `FE Builder` nối trực tiếp trên nền `feat/be-us01` (`feat/fe-us01`) → Phase 3: `QA & Reviewer` review chéo FE + bổ sung/chạy test AC (`test/us01`) → Phase 4: `Coordinator & PR Lead` gộp vào `feature/US01-add-expense` và mở PR.

---

## 1. Scope & Out of Scope

### In Scope (US01 — AC1 đến AC18)
- Dựng khung ứng dụng **React Native (Expo SDK 58 / RN 0.88) + TypeScript + Expo Router (`src/app`)** chỉ nhắm **Android** trong MVP, kèm bộ unit test **Jest 30 + `jest-expo`** và `sql.js` (devDependency) để test SQL thật.
- Lớp lưu trữ SQLite cục bộ (`expo-sqlite`), offline hoàn toàn, migration v1 (`PRAGMA user_version = 1`) trong `withTransactionAsync`, xoá mềm (`deleted_at IS NULL`), khởi tạo `AppMeta` (`installId`, `firstOpenDate`) và `Settings` mặc định.
- Hàm thuần `src/utils/` (`formatMoney`, `date`) và `src/logic/` (`amountInput`, `createTransaction`, `categories`, `sums`, `loadTodayData`) phủ `TC12–TC15`, `EC-11`, `EC-13`.
- Design tokens (`src/theme/`), 12 component `design-system` 4.3 (`src/components/`), 3 màn hình (`SplashScreen`, `HomeScreen` khung hôm nay, `AddExpenseScreen` chế độ Chi), hooks (`useToday`, `useTodayTransactions`) và Expo Router routes (`src/app/`).

### Out of Scope (CẤM đưa vào US01)
- **KHÔNG** máy chủ backend, API HTTP, đăng nhập, đồng bộ đám mây, quảng cáo, chọn ví, chụp hoá đơn, nhập giọng nói, chọn ngày khác hôm nay.
- **KHÔNG** `DailyAllowanceCard` hay `ProgressBar` trên `HomeScreen` (US03) và chưa có trạng thái `NO_BUDGET` (US02).
- **KHÔNG** hiển thị công tắc `Chi | Thu` trên `AddExpenseScreen` (ẩn cho tới US07).
- **KHÔNG** `OnboardingScreen` — ở US01, `SplashScreen` đọc xong dữ liệu luôn chuyển sang `HomeScreen`.
- **KHÔNG** hiển thị tab `Ngân sách` (US02), tab `Báo cáo` (US04) — đặt `href: null` trong `(tabs)/_layout.tsx`; **KHÔNG** hiện icon cài đặt (US19), nút sửa/xoá giao dịch (US06), liên kết `"Xem các ngày trước"` (US08).
- **KHÔNG** thêm thư viện UI/state bên ngoài danh sách được phép trong `docs/architecture/technical-design.md` mục 6.

---

## 2. Owned Paths (Chống Merge Conflict)

| Bot | Nhánh | Owned Paths | Ghi chú |
| :--- | :--- | :--- | :--- |
| **BE & Ops Builder** (`codex`) | `feat/be-us01` (từ `feature/US01-add-expense`) | `package.json`, `package-lock.json`, `app.json`, `tsconfig.json`, `.gitignore`, `babel.config.js` / `metro.config.js` (nếu Expo tạo), `src/types.ts`, `src/utils/**`, `src/storage/**`, `src/logic/**`, `docs/architecture/technical-design.md` (cập nhật phiên bản/lệnh thực tế ở mục 1, 4, 6), và test TDD cho lớp data/logic: `__tests__/helpers/**`, `__tests__/smoke-test.ts`, `__tests__/sqljs-spike-test.ts`, `__tests__/formatMoney-test.ts`, `__tests__/date-test.ts`, `__tests__/migrations-test.ts`, `__tests__/storage-*-test.ts`, `__tests__/amountInput-test.ts`, `__tests__/createTransaction-test.ts`, `__tests__/sums-test.ts`, `__tests__/loadTodayData-test.ts` | Task 1 tạo khung `src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx`, `src/app/(tabs)/index.tsx` tối giản chạy được; **không** code UI màn hình/component/theme/hooks (`src/screens/**`, `src/components/**`, `src/theme/**`, `src/hooks/**`). |
| **FE Builder** (`claude`) | `feat/fe-us01` (từ commit đã duyệt của `feat/be-us01`) | `src/theme/**`, `src/components/**`, `src/screens/**`, `src/hooks/**`, `src/app/**` | Nối trực tiếp với `src/types.ts`, `src/storage/**`, `src/logic/**`, `src/utils/**` đã có. **Cấm** sửa `src/storage/**`, `src/logic/**`, `src/types.ts`, `src/utils/**`, `package.json`. |
| **QA & Reviewer** (`codex`) | `test/us01` (từ nhánh tích hợp BE+FE) | `__tests__/**` (bổ sung test QA/AC trong `__tests__/*-qa-test.ts` hoặc mở rộng test case mà không sửa code sản phẩm) | Review chéo toàn bộ diff FE. **Cấm** sửa code trong `src/**`. |
| **Coordinator & PR Lead** | `feature/US01-add-expense` | `docs/SPEC.md`, cập nhật `docs/requirements/README.md` và `docs/plans/00-master-plan.md` khi mở PR | Review chéo diff BE, tích hợp 3 nhánh, chạy full check và mở PR bằng `gh pr create`. |

---

## 3. Data, Storage & Module Contracts (Source of Truth)

> MVP là ứng dụng di động offline local-first (ADR-01, ADR-02), không có REST/GraphQL server. Mục này là hợp đồng giao tiếp bắt buộc giữa lớp Data/Logic (`BE & Ops Builder`) và lớp UI (`FE Builder`).

### 3.1 `src/types.ts`

```ts
export type TransactionType = 'EXPENSE' | 'INCOME';

export type CategoryId =
  | 'an_uong'
  | 'di_chuyen'
  | 'nha_tro'
  | 'hoc_tap'
  | 'mua_sam'
  | 'khac';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number; // integer VND, 1..99_999_999
  categoryId: CategoryId | null; // required for EXPENSE, null for INCOME
  note?: string; // trimmed, <= 100 chars; omitted/undefined when empty
  date: string; // 'YYYY-MM-DD' local time
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
  deletedAt: string | null; // soft delete (Q6, ADR-02)
}

export type BudgetSource = 'MANUAL' | 'COPIED_FROM_PREVIOUS';

export interface MonthlyBudget {
  month: string; // 'YYYY-MM'
  amount: number; // integer VND, 1..99_999_999
  source: BudgetSource;
  createdAt: string;
  updatedAt: string;
}

export type WeekStartsOn = 'MONDAY';

export interface Settings {
  reminderEnabled: boolean;
  reminderTime: string; // '21:00'
  weekStartsOn: WeekStartsOn;
  onboardingDoneAt: string | null;
}

export interface AppMeta {
  installId: string;
  firstOpenDate: string; // 'YYYY-MM-DD'
  schemaVersion: number;
}
```

### 3.2 SQLite Schema v1 (`src/storage/migrations.ts`, `technical-design.md` mục 3)

- `PRAGMA user_version` nâng từ `0` → `1` bên trong `db.withTransactionAsync(...)`; chạy lại `migrate(db)` phải idempotent (không lỗi, không ghi đè dữ liệu).
- **Bảng `transactions`:**
  - `id TEXT PRIMARY KEY`
  - `type TEXT NOT NULL CHECK (type IN ('EXPENSE', 'INCOME'))`
  - `amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999)`
  - `category_id TEXT`
  - `note TEXT CHECK (note IS NULL OR length(note) <= 100)`
  - `date TEXT NOT NULL`
  - `created_at TEXT NOT NULL`
  - `updated_at TEXT NOT NULL`
  - `deleted_at TEXT`
  - Chỉ mục: `CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date)`
- **Bảng `monthly_budgets`:**
  - `month TEXT PRIMARY KEY`
  - `amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999)`
  - `source TEXT NOT NULL`
  - `created_at TEXT NOT NULL`
  - `updated_at TEXT NOT NULL`
- **Bảng `settings`:** (một dòng `id = 1 CHECK (id = 1)`)
  - `id INTEGER PRIMARY KEY CHECK (id = 1)`
  - `reminder_enabled INTEGER NOT NULL DEFAULT 0`
  - `reminder_time TEXT NOT NULL DEFAULT '21:00'`
  - `week_starts_on TEXT NOT NULL DEFAULT 'MONDAY'`
  - `onboarding_done_at TEXT`
- **Bảng `app_meta`:** (một dòng `id = 1 CHECK (id = 1)`)
  - `id INTEGER PRIMARY KEY CHECK (id = 1)`
  - `install_id TEXT NOT NULL`
  - `first_open_date TEXT NOT NULL`
- Mọi ánh xạ `snake_case` (DB) ↔ `camelCase` (TS) nằm trong `src/storage/`. Mọi truy vấn đọc giao dịch bắt buộc có `deleted_at IS NULL`.

### 3.3 Storage Interfaces (`src/storage/`)

- `src/storage/db.ts`:
  ```ts
  export type SqlBindParams = ReadonlyArray<string | number | null>;
  export interface SqlDb {
    execAsync(source: string): Promise<void>;
    runAsync(source: string, params?: SqlBindParams): Promise<{ changes: number }>;
    getAllAsync<T>(source: string, params?: SqlBindParams): Promise<T[]>;
    getFirstAsync<T>(source: string, params?: SqlBindParams): Promise<T | null>;
    withTransactionAsync(task: () => Promise<void>): Promise<void>;
  }
  export function initStorage(db: SqlDb): Promise<void>;
  export function getDb(): SqlDb;
  ```
- `src/storage/openAppDb.ts`:
  - `export function openAppDb(): Promise<SqlDb>` (mở `SQLite.openDatabaseAsync('vi-kheo.db')` và bọc khớp `SqlDb`)
- `src/storage/migrations.ts`:
  - `export function migrate(db: SqlDb): Promise<void>`
- `src/storage/transactions.ts`:
  - `export function saveTransaction(t: Transaction): Promise<void>`
  - `export function listTransactions(fromDate: string, toDate: string): Promise<Transaction[]>` (lọc `deleted_at IS NULL`, `date BETWEEN ? AND ?`, sắp xếp `created_at DESC, rowid DESC`)
- `src/storage/appMeta.ts`:
  - `export function ensureAppMeta(today: string, newId?: () => string): Promise<AppMeta>` (mặc định dùng `Crypto.randomUUID()`; lần đầu tạo mới với `firstOpenDate = today`, lần sau trả bản ghi cũ kèm `schemaVersion` từ `PRAGMA user_version`)
- `src/storage/settings.ts`:
  - `export function getSettings(): Promise<Settings>` (lần đầu khởi tạo/trả `{ reminderEnabled: false, reminderTime: '21:00', weekStartsOn: 'MONDAY', onboardingDoneAt: null }`)
  - `export function updateSettings(patch: Partial<Settings>): Promise<void>`

### 3.4 Utility & Pure Logic Interfaces (`src/utils/`, `src/logic/`)

- `src/utils/formatMoney.ts`:
  - `export function formatMoney(amount: number, sign?: 'minus' | 'plus'): string`
  - Tự nhóm 3 chữ số bằng dấu `.`, **không** dùng `Intl`; dấu trừ dùng ký tự **U+2212 `−`** (`formatMoney(35000, 'minus') === '−35.000đ'`, `formatMoney(1200000, 'plus') === '+1.200.000đ'`, `formatMoney(0) === '0đ'`).
- `src/utils/date.ts`:
  - `export function toLocalDate(d: Date): string` (`YYYY-MM-DD` theo giờ máy)
  - `export function addDays(date: string, n: number): string`
  - `export function daysInMonth(month: string): number`
  - `export function monthOf(date: string): string`
  - `export function formatDayHeader(date: string): string` (`"Thứ Hai"`..`"Thứ Bảy"`, `"Chủ Nhật"`, vd `"Thứ Sáu, 20/11"`)
  - `export function nextMidnight(now: Date): Date`
- `src/logic/categories.ts`:
  - `export interface CategoryDefinition { id: CategoryId; kind: 'EXPENSE'; name: string; iconKey: string; sortOrder: number }`
  - `export const DEFAULT_EXPENSE_CATEGORY: CategoryId = 'an_uong'`
  - `export const CATEGORIES: readonly CategoryDefinition[]` — đúng 6 mục theo thứ tự `data-analysis.md` E03: `an_uong` ("Ăn uống"), `di_chuyen` ("Di chuyển"), `nha_tro` ("Nhà trọ & Điện nước"), `hoc_tap` ("Học tập & Tài liệu"), `mua_sam` ("Mua sắm & Sinh hoạt"), `khac` ("Khác").
- `src/logic/amountInput.ts`:
  - `export type AmountKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '000' | 'back'`
  - `export const MAX_AMOUNT = 99_999_999`
  - `export function applyAmountKey(current: number, key: AmountKey): { value: number; error?: 'ERR_AMOUNT_MAX' }`
  - `export function canSaveAmount(amount: number): boolean` (`Number.isInteger(amount) && amount >= 1 && amount <= MAX_AMOUNT`)
  - `export function clampNote(text: string): string` (cắt tối đa 100 ký tự)
- `src/logic/createTransaction.ts`:
  - `export interface CreateTransactionInput { type: TransactionType; amount: number; categoryId?: CategoryId | null; note?: string }`
  - `export function createTransaction(input: CreateTransactionInput, now: Date, newId?: () => string): Transaction`
  - Quy tắc: `EXPENSE` mặc định `categoryId = 'an_uong'`; `INCOME` thì `categoryId = null`; `note` trim 2 đầu + clamp 100 ký tự, rỗng thì `undefined`; `date = toLocalDate(now)`; `createdAt = updatedAt = now.toISOString()`; `deletedAt = null`.
- `src/logic/sums.ts`:
  - `export function sumByType(transactions: readonly Transaction[], type: TransactionType, from: string, to: string): number` (bỏ `deletedAt !== null`, lọc `from <= date <= to`).
- `src/logic/loadTodayData.ts`:
  - `export type TodayDataResult = { status: 'ok'; items: Transaction[]; totalExpense: number } | { status: 'error' }`
  - `export function loadTodayData(list: (from: string, to: string) => Promise<Transaction[]>, today: string): Promise<TodayDataResult>` (trả `items` đúng thứ tự mới nhất trước, `totalExpense = sumByType(items, 'EXPENSE', today, today)`; bắt lỗi và trả `{ status: 'error' }`).

### 3.5 Theme & UI Contracts (`src/theme/`, `src/components/`, `src/screens/`, `src/hooks/`, `src/app/`)

- `src/theme/colors.ts`: đầy đủ token `design-system` §4.2 ở dạng camelCase (`primary: '#4F46E5'`, `onPrimary: '#FFFFFF'`, `primaryLight: '#EEF2FF'`, `success: '#10B981'`, `warning: '#F59E0B'`, `danger: '#EF4444'`, `successText: '#047857'`, `warningText: '#B45309'`, `dangerText: '#DC2626'`, `warningLight: '#FFFBEB'`, `scrim: 'rgba(17, 24, 39, 0.45)'`, `bgPage: '#F9FAFB'`, `bgCard: '#FFFFFF'`, `textPrimary: '#111827'`, `textSecondary: '#6B7280'`, `border: '#E5E7EB'`, `catAnUong: '#F97316'`, `catDiChuyen: '#0EA5E9'`, `catNhaTro: '#8B5CF6'`, `catHocTap: '#14B8A6'`, `catMuaSam: '#EC4899'`, `catKhac: '#94A3B8'`).
- `src/theme/typography.ts` (`hero`, `screenTitle`, `sectionTitle`, `body`, `caption`) & `src/theme/spacing.ts` (`spacing`, `radius`, `shadow`).
- 12 component trong `src/components/`: `Button`, `NumericKeypad`, `QuickCategoryChip`, `AmountInput`, `NoteInput`, `TransactionItem`, `EmptyState`, `Snackbar`, `ConfirmDialog`, `TopBar`, `Fab`, `Icon` — chỉ dùng token `src/theme/`, vùng chạm `>= 48 x 48`, không emoji.
- 3 màn hình + hooks + routes theo đúng `AddExpenseScreen.md`, `HomeScreen.md`, `SplashScreen.md` và `2026-11-26-US01-add-expense.md` Task 6–7:
  - `SplashScreen` ("Ví Khéo" / "Biết hôm nay còn được tiêu bao nhiêu") hiện khi `_layout.tsx` đang chạy `openAppDb` → `initStorage` → `ensureAppMeta`; nếu lỗi mở DB → không treo ở Splash, chuyển sang `HomeScreen` với trạng thái lỗi `"Không tải được dữ liệu. Thử mở lại app."` + nút `"Thử lại"`.
  - `AddExpenseScreen` (`/add`, `presentation: 'modal'`): ẩn công tắc `Chi | Thu`; mặc định `0đ`, chip `Ăn uống`, nút `"Lưu khoản chi"` vô hiệu khi `amount === 0`; vượt 99.999.999đ hiện `"Số tiền tối đa 99.999.999đ"` 3 giây; bộ đếm `"x/100"` hiện từ 80 ký tự (100/100 dùng `warningText`); bấm Lưu khoá nút ngay (`EC-11`), gọi `createTransaction(..., new Date())` → `saveTransaction` → thành công `router.back()` với `saved=1` (`Snackbar` `"Đã lưu"` ở Home), thất bại giữ nguyên sheet + số đã nhập + `Snackbar` `"Chưa lưu được. Thử lại."`; bấm `X` khi `amount > 0` hiện `ConfirmDialog` `"Bỏ khoản đang nhập?"` · `"Bỏ"` · `"Tiếp tục nhập"`.
  - `HomeScreen` (`/(tabs)/index`): thanh trên `"Hôm nay"` + `formatDayHeader(today)`, chưa có icon cài đặt, chưa có `DailyAllowanceCard`; danh sách `"Chi tiêu hôm nay"` + tổng `"−47.000đ"` (mới nhất trên cùng), trạng thái trống `"Chưa có khoản chi nào hôm nay"` + `"+ Ghi khoản chi"`, lỗi `"Không tải được dữ liệu. Thử mở lại app."` + `"Thử lại"`; `useToday()` tự cập nhật sau 00:00 (`nextMidnight` + `AppState` `active`); `(tabs)/_layout.tsx` chỉ hiện tab `"Trang chủ"`, ẩn `budget` & `report` bằng `href: null`.

---

## 4. Acceptance Criteria & Verification Gates

- [ ] **AC1–AC18** trong `docs/requirements/US01-add-expense.md` mục 4 được kiểm đầy đủ (unit/integration test cho mọi AC tự động hoá được; bảng kiểm tay trên Android thật ghi vào mô tả PR).
- [ ] **TC12, TC13, TC14, TC15** trong `budget-logic` §4.4 pass, có mã `TC<số>` trong tên test.
- [ ] **Review Focus #1–#5** trong `2026-11-26-US01-add-expense.md`: qua mốc `00:00` lúc bấm Lưu, mở DB lỗi không treo Splash, lỗi ghi giữa chừng không tạo bản ghi dở (`EC-13`), ghi chú trim khoảng trắng, cỡ chữ lớn trên màn 360px.
- [ ] `npm run typecheck` pass (0 lỗi).
- [ ] `npm run test` pass 100% (Jest 30 + `jest-expo` + `sql.js`, hoặc fallback mock theo spec A2 nếu `sql.js` không chạy được trong Jest — phải báo rõ).
- [ ] `grep -rnE "#[0-9A-Fa-f]{6}" src/screens src/components` trả về rỗng.
- [ ] Mọi commit theo Conventional Commits (`chore(US01): ...`, `feat(US01): ...`, `test(US01): ...`), thân commit có dòng `Skill: ...` và `Agent: ...` (`CONTRIBUTING.md` mục 2).
- [ ] `Coordinator & PR Lead` đã review chéo diff BE (`feat/be-us01`) và `QA & Reviewer` trả về `PASS` cho diff FE (`feat/fe-us01`) + bộ test (`test/us01`).
