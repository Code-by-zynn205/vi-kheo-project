# SPEC — US12: Vay mượn bạn bè & Nhắc đến hạn

> **Nhánh tích hợp:** `feature/US12-friend-debts` · **Sprint:** 8a (R2.3 — hoàn tất 100% Sprint 8a) · **Story Points:** 5 SP · **Figma:** M11 (11 frames · Prototype P14) · **Ngày chốt:** 01/12/2026

## 1. Tài liệu nguồn (bắt buộc đọc trước khi code)
- `docs/requirements/US12-friend-debts.md` (AC1–AC6, BR-70..BR-75, BR-123, BR-127, EC-20, `ERR_DEBT_OVERPAY`, Q10)
- `docs/design/screens/DebtListScreen.md` (M11 — 11 frames)
- `src/reminder/scheduler.ts` (ADR-04: module duy nhất import `expo-notifications`, cap ≤ 3 thông báo/ngày)
- `.agents/skills/design-system/SKILL.md` §4.2, §4.3 (0 hex cứng, 0 emoji, vùng bấm ≥ `48 × 48 dp`)

## 2. Owned Paths (phân tách tuyệt đối BE / FE / QA)
- **BE & Ops Builder (`feat/be-us12`):**
  - `src/types.ts` (thêm `'DEBT'` vào `TransactionSource`, thêm `DebtDirection`, `DebtStatus`, `DebtDisplayStatus`, `Debt`, `DebtPayment`)
  - `src/storage/migrations.ts` (`v8 → v9`, `CURRENT_SCHEMA_VERSION = 9` trên nhánh; Coordinator sẽ bump `v9 → v10` khi merge sau US23+US14)
  - `src/storage/debts.ts` *(mới)*
  - `src/storage/reset.ts` (xoá `debt_payments` và `debts` trong cùng `withTransactionAsync`)
  - `src/logic/debt.ts` *(mới)*
  - `src/reminder/scheduler.ts` (tích hợp kênh `DEBT_REMINDER_CHANNEL_ID = 'debt-reminders'` & lịch nhắc `buildDebtReminderSlots` tôn trọng BR-123 + giới hạn ≤ 3/ngày BR-127)
  - `src/logic/backup.ts` & `src/storage/backup.ts` (hỗ trợ `source = 'DEBT'` và mảng tuỳ chọn `debts?`, `debtPayments?`; bỏ qua khi rỗng để giữ nguyên checksum `<= v8`)
  - Unit tests: `__tests__/debt-logic-test.ts`, `__tests__/storage-debts-test.ts`, cập nhật `__tests__/migrations-test.ts`, `__tests__/scheduler-test.ts`, `__tests__/storage-backup-test.ts`, `__tests__/storage-reset-test.ts`
- **FE Builder (`feat/fe-us12`):**
  - `src/components/DebtCard.tsx` *(mới)*
  - `src/components/DebtPaymentSheet.tsx` *(mới)*
  - `src/components/DebtForgiveDialog.tsx` *(mới)*
  - `src/screens/DebtListScreen.tsx` *(mới)*
  - `src/screens/DebtFormScreen.tsx` *(mới)*
  - `src/screens/DebtDetailScreen.tsx` *(mới)*
  - `src/screens/SettingsScreen.tsx` (thêm `<ListRow label="Vay mượn bạn bè" onPress={() => router.push('/debts')} />` vào nhóm `"Tiện ích mở rộng"` ngay dưới `"Chia tiền nhóm"` — giữ nguyên 100% 5 dòng trong `"Khác"`)
  - `src/app/debts/index.tsx`, `src/app/debts/form.tsx`, `src/app/debts/[id].tsx`, `src/app/_layout.tsx`
  - **KHÔNG ĐỤNG `BudgetScreen.tsx`, `ReportScreen.tsx`, `AddExpenseScreen.tsx`, `EditTransactionSheet.tsx`** (thuộc luồng song song US23+US14 để tránh xung đột).
- **QA & Reviewer (`test/us12`):**
  - `__tests__/us12-screen-qa-test.jsx` *(mới)* — kiểm chứng toàn bộ AC1–AC6, EC-20, BR-70..BR-75 trên `sql.js` thật + `render()`.

## 3. Data Contract & SQLite Migration (`v8 → v9`)

### 3.1 `src/types.ts`
```ts
export type TransactionSource = 'MANUAL' | 'RECURRING' | 'SPLIT' | 'DEBT'; // US12 (BR-75): 'DEBT' khi xoá nợ ghi vào chi Khác.

export type DebtDirection = 'I_OWE' | 'OWED_TO_ME';
export type DebtStatus = 'OPEN' | 'PARTIALLY_PAID' | 'SETTLED' | 'FORGIVEN';
/** BR-74: OVERDUE chỉ tính động khi hiển thị, KHÔNG lưu vào cột `status`. */
export type DebtDisplayStatus = DebtStatus | 'OVERDUE';

export interface Debt {
  id: string;
  direction: DebtDirection;
  counterpartyName: string; // 1..40 ký tự (chỉ tên gọi, không thu SĐT)
  principal: number; // Số nguyên VND 1..99_999_999
  startDate: string; // YYYY-MM-DD
  dueDate: string | null; // YYYY-MM-DD | null (>= startDate nếu có)
  note?: string; // <= 100 ký tự
  affectsWallet: boolean; // Mặc định false (dành cho đa ví US13a; dù bật/tắt vẫn không đổi hạn mức ngày BR-72/73)
  status: DebtStatus;
  forgiveTransactionId: string | null; // BR-75: id giao dịch chi Khác nếu bật khi xoá nợ OWED_TO_ME
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface DebtPayment {
  id: string;
  debtId: string;
  amount: number; // Số nguyên VND 1..99_999_999
  date: string; // YYYY-MM-DD
  note?: string; // <= 100 ký tự
  createdAt: string;
  deletedAt: string | null;
}
```

### 3.2 Migration `migrateV8ToV9` (`src/storage/migrations.ts`)
- Tạo bảng `debts`:
  - `id TEXT PRIMARY KEY`
  - `direction TEXT NOT NULL CHECK (direction IN ('I_OWE', 'OWED_TO_ME'))`
  - `counterparty_name TEXT NOT NULL CHECK (length(counterparty_name) BETWEEN 1 AND 40)`
  - `principal INTEGER NOT NULL CHECK (principal BETWEEN 1 AND 99999999)`
  - `start_date TEXT NOT NULL`
  - `due_date TEXT`
  - `note TEXT CHECK (note IS NULL OR length(note) <= 100)`
  - `affects_wallet INTEGER NOT NULL DEFAULT 0`
  - `status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'PARTIALLY_PAID', 'SETTLED', 'FORGIVEN'))`
  - `forgive_transaction_id TEXT`
  - `created_at TEXT NOT NULL`
  - `updated_at TEXT NOT NULL`
  - `deleted_at TEXT`
- Tạo bảng `debt_payments`:
  - `id TEXT PRIMARY KEY`
  - `debt_id TEXT NOT NULL`
  - `amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999)`
  - `date TEXT NOT NULL`
  - `note TEXT CHECK (note IS NULL OR length(note) <= 100)`
  - `created_at TEXT NOT NULL`
  - `deleted_at TEXT`
- Chỉ mục:
  - `idx_debts_direction_status ON debts(direction, status)`
  - `idx_debt_payments_debt ON debt_payments(debt_id, date)`
- `PRAGMA user_version = 9;` và `export const CURRENT_SCHEMA_VERSION = 9;`.

## 4. API Contracts & Quy tắc nghiệp vụ

### 4.1 Pure Logic (`src/logic/debt.ts`)
- Hằng số: `MAX_DEBT_NAME_LENGTH = 40`, `MAX_DEBT_AMOUNT = 99_999_999`, `DEBT_REMINDER_TIME = '09:00'`, `MAX_NOTIFICATIONS_PER_DAY = 3`.
- `computeStoredDebtStatus(principal: number, paidAmount: number, currentStatus: DebtStatus): DebtStatus`:
  - Nếu `currentStatus === 'FORGIVEN'` → `'FORGIVEN'`.
  - Nếu `paidAmount <= 0` → `'OPEN'`.
  - Nếu `paidAmount >= principal` → `'SETTLED'`.
  - Ngược lại → `'PARTIALLY_PAID'`.
- `computeDebtSummary(debt: Debt, payments: readonly DebtPayment[], today: string)`:
  - Chỉ tính các `payments` có `deletedAt === null && p.debtId === debt.id`.
  - `paidAmount = sum(amount)`, `remainingAmount = Math.max(0, debt.principal - paidAmount)`.
  - `storedStatus = computeStoredDebtStatus(debt.principal, paidAmount, debt.status)`.
  - `isOverdue = (storedStatus === 'OPEN' || storedStatus === 'PARTIALLY_PAID') && debt.dueDate !== null && debt.dueDate < today` (**BR-74**).
  - `displayStatus: DebtDisplayStatus = isOverdue ? 'OVERDUE' : storedStatus`.
  - Trả `{ debt, paidAmount, remainingAmount, storedStatus, displayStatus, isOverdue }`.
- `validateDebtPayment(amount: number, remainingAmount: number)`:
  - Nếu `!Number.isInteger(amount) || amount < 1` → `{ ok: false, code: 'ERR_INVALID_AMOUNT' }`.
  - Nếu `amount > remainingAmount` → `{ ok: false, code: 'ERR_DEBT_OVERPAY', message: \`Chỉ còn nợ ${formatMoney(remainingAmount)}\` }` (**BR-71**, AC2).
  - Hợp lệ → `{ ok: true }`.
- `validateDebtDates(startDate: string, dueDate: string | null)`:
  - `dueDate !== null && dueDate < startDate` → không hợp lệ (`ERR_DEBT_DUE_BEFORE_START`).
- `summarizeDebtsByDirection(debts: readonly Debt[], payments: readonly DebtPayment[], today: string)`:
  - Trả `{ iOweTotal: number; owedToMeTotal: number; iOweCount: number; owedToMeCount: number }` (chỉ cộng `remainingAmount` của các khoản chưa xoá mềm có `storedStatus === 'OPEN' || storedStatus === 'PARTIALLY_PAID'`).
- `buildDebtReminderSlots({ debts, payments, today, nowMinutes, reservedSlotsPerDate, windowDays = 7 })`:
  - Chỉ xét khoản chưa xoá mềm, có `dueDate !== null`, `storedStatus === 'OPEN' || storedStatus === 'PARTIALLY_PAID'`.
  - Trong cửa sổ 7 ngày (`d = today .. today + 6`):
    - **Trước hạn 1 ngày** (`d === addDays(dueDate, -1)`): đủ điều kiện nhắc (`kind: 'DUE_SOON'`).
    - **Quá hạn** (`d > dueDate`): tính `daysOverdue = diffDays(dueDate, d) >= 1`; chỉ nhắc khi `(daysOverdue - 1) % 3 === 0` (ngày +1, +4, +7… → tối đa 1 lần / 3 ngày, **BR-123**).
  - Giờ nhắc: `09:00` (`540` phút); nếu `d === today && nowMinutes >= 540` thì bỏ qua hôm nay.
  - Gộp tối đa **1 thông báo vay mượn / ngày** (nếu cùng ngày có ≥ 2 khoản thì tiêu đề `"Nhắc khoản vay mượn"` và nội dung nêu số khoản); tôn trọng **BR-127**: nếu `(reservedSlotsPerDate[d] ?? 0) >= 3` thì bỏ qua ngày `d`.

### 4.2 Storage (`src/storage/debts.ts`)
- Dùng lazy `require('expo-crypto')` cho `randomUUID`.
- `listDebts(options?: { direction?: DebtDirection; includeDeleted?: boolean }): Promise<Debt[]>`
- `getDebt(id: string): Promise<Debt | null>`
- `listDebtPayments(debtId?: string, options?: { includeDeleted?: boolean }): Promise<DebtPayment[]>`
- `createDebt(input: { direction: DebtDirection; counterpartyName: string; principal: number; startDate: string; dueDate?: string | null; note?: string; affectsWallet?: boolean }, deps?): Promise<Debt>` (validate tên 1..40, principal nguyên `1..99_999_999`, `dueDate >= startDate`; KHÔNG tạo `Transaction` nào — **BR-72/73 Q10**).
- `updateDebt(id, patch, deps?): Promise<Debt>` (chặn giảm `principal < paidAmount` nếu đã có trả tiền).
- `deleteDebt(id: string, deps?): Promise<void>` (xoá mềm `debts.deleted_at = nowIso` và các `debt_payments` của nó trong 1 `withTransactionAsync`).
- `addDebtPayment(input: { debtId: string; amount: number; date: string; note?: string }, deps?): Promise<{ payment: DebtPayment; debt: Debt }>`:
  - Trong 1 `withTransactionAsync`: đọc live `debt` & tổng `debt_payments` chưa xoá; chặn nếu `debt.status === 'FORGIVEN'` hoặc `amount > remainingAmount` (`Error('ERR_DEBT_OVERPAY')`); chèn `debt_payments`; tính lại `status` (`PARTIALLY_PAID` / `SETTLED`) và cập nhật `debts`. **KHÔNG tạo `Transaction` — BR-72/73**.
- `deleteDebtPayment(paymentId: string, deps?): Promise<Debt>`:
  - **EC-20:** Trong 1 `withTransactionAsync`: xoá mềm `debt_payments` (`deleted_at = nowIso`), tính lại tổng đã trả của `debt_id`, cập nhật `debts.status` (`SETTLED → PARTIALLY_PAID` hoặc `OPEN`) và `updated_at`.
- `forgiveDebt(debtId: string, options: { recordAsExpense?: boolean; date: string }, deps?): Promise<{ debt: Debt; transaction: Transaction | null }>`:
  - **BR-75:** Trong 1 `withTransactionAsync`: đọc live `debt` & `remainingAmount`; nếu `status === 'SETTLED' || status === 'FORGIVEN'` hoặc `remainingAmount === 0` thì không tạo chi.
  - Khi `debt.direction === 'OWED_TO_ME' && options.recordAsExpense === true && remainingAmount > 0`: chèn 1 `Transaction` (`type: 'EXPENSE'`, `amount: remainingAmount`, `categoryId: 'khac'`, `note: 'Xoá nợ ' + debt.counterpartyName` đã clamp 100 ký tự, `date: options.date`, `source: 'DEBT'`) và lưu `forgive_transaction_id = tx.id`.
  - Cập nhật `debts.status = 'FORGIVEN'`, `updated_at = nowIso`.

### 4.3 Scheduler (`src/reminder/scheduler.ts`)
- Thêm `export const DEBT_REMINDER_CHANNEL_ID = 'debt-reminders';`, tạo channel `"Nhắc vay mượn"` trong `ensureReminderPermission()`.
- Trong `runSyncReminders(now)`:
  - Đọc `listDebts()` & `listDebtPayments()` (bọc `try/catch` best-effort để không làm gãy nhắc US05/US09a).
  - Sau khi đã cộng dồn `reservedSlotsPerDate` từ US05 (21:00) và US09a (20:00), gọi `buildDebtReminderSlots(...)` và schedule với `channelId: DEBT_REMINDER_CHANNEL_ID`, `data: { target: '/debts' }`.
  - Lưu ý: nếu `settings.reminderEnabled === false` và `recurringRules.length === 0` nhưng có khoản nợ có `dueDate` đang mở → vẫn chạy kiểm quyền & hẹn nhắc nợ (BR-123).

### 4.4 Backup/Restore tương thích ngược
- `BackupData` thêm tuỳ chọn `debts?: Debt[]`, `debtPayments?: DebtPayment[]`; `TRANSACTION_SOURCES` thêm `'DEBT'`.
- Không xuất `debts`/`debtPayments` khi rỗng (giữ nguyên checksum `<= v8`).
- `importSnapshotAtomic`: nhập `debts` (ghi đè khi `updatedAt` mới hơn), `debtPayments` (chèn mới hoặc nhận `deletedAt` — xoá thắng giống `goalContributions`).

## 5. UI Contract & Chữ trên màn hình (khớp verbatim M11)
- **Routes:** `/debts` → `DebtListScreen`, `/debts/form` → `DebtFormScreen`, `/debts/[id]` → `DebtDetailScreen`.
- **Entry point:** `SettingsScreen.tsx` → trong mục `"Tiện ích mở rộng"` thêm `<ListRow label="Vay mượn bạn bè" onPress={() => router.push('/debts')} />` (ngay dưới `"Chia tiền nhóm"`).
- **`DebtListScreen`:**
  - `TopBar`: `"Vay mượn bạn bè"` + nút `"+ Thêm"` (vùng bấm ≥ 48×48).
  - `SegmentedControl`: `"Mình nợ"` (`I_OWE`) · `"Nợ mình"` (`OWED_TO_ME`).
  - Thẻ tổng đầu trang: `"Tổng mình đang nợ: <số tiền>"` (`colors.dangerText`) hoặc `"Tổng bạn đang nợ mình: <số tiền>"` (`colors.successText`), kèm chú thích cố định `"Vay mượn không làm đổi hạn mức chi tiêu hôm nay"`.
  - Danh sách `DebtCard`: tên bạn, `StatusChip` (`"Đang mở"`, `"Trả một phần"`, `"Quá hạn"` với màu `colors.dangerText`, `"Đã trả hết"`, `"Đã xoá nợ"`), số tiền còn lại, hạn trả (nếu có).
  - Trạng thái trống: `"Không có khoản vay mượn nào"` + nút `"+ Ghi khoản vay mới"`.
- **`DebtFormScreen`:**
  - `TopBar`: `"Thêm khoản vay"` (hoặc `"Sửa khoản vay"`).
  - `SegmentedControl`: `"Mình đi vay"` (`I_OWE`) · `"Mình cho vay"` (`OWED_TO_ME`).
  - `TextField` tên bạn (`1`–`40` ký tự, placeholder `"Ví dụ: Nam cùng phòng"` — không SĐT).
  - `AmountInput` + `NumericKeypad` cho gốc `principal > 0`.
  - Chọn ngày vay `startDate` (mặc định hôm nay) và hạn trả `dueDate` (tuỳ chọn, chọn bằng `CalendarSheet`; kiểm `dueDate >= startDate`).
  - `ToggleRow` `"Cập nhật số dư ví"` (`affectsWallet`, mặc định tắt).
  - Nút chính `"Lưu khoản vay"` (sau khi lưu gọi `syncReminders().catch(() => {})`).
- **`DebtDetailScreen` + `DebtPaymentSheet` + `DebtForgiveDialog`:**
  - `DebtDetailScreen`: thông tin gốc, đã trả, còn lại, `StatusChip` (tự hiện `"Quá hạn"` theo `today` — BR-74), nút chính `"Ghi nhận trả tiền"` (ẩn/vô hiệu khi `SETTLED`/`FORGIVEN`), nút phụ `"Xoá nợ"` (khi còn nợ), lịch sử các lần trả có nút `"Xoá"` từng lần trả (xác nhận trước khi gọi `deleteDebtPayment` — EC-20).
  - `DebtPaymentSheet`: tiêu đề `"Ghi nhận trả tiền"`, dòng `"Còn lại: <số tiền>"`, `AmountInput` + `NumericKeypad`; nhập `> remainingAmount` hiện lỗi `"Chỉ còn nợ <số tiền>"` và khoá nút Lưu (BR-71).
  - `DebtForgiveDialog`: xác nhận chuyển `"Đã xoá nợ"`; riêng chiều `OWED_TO_ME` có `ToggleRow` `"Ghi nhận phần còn lại vào khoản chi danh mục Khác"` (mặc định tắt, BR-75); nút `"Xoá nợ"` / `"Huỷ"`.

## 6. Tiêu chí nghiệm thu (Definition of Done)
- `npm run typecheck`: 0 lỗi.
- `TZ=Asia/Ho_Chi_Minh npm run test`: 100% PASS (không vỡ test cũ, kể cả `us05` & `us19` trên `SettingsScreen`).
- Quét `src/screens` & `src/components`: 0 mã màu hex cứng, 0 emoji.
- `EXPO_OFFLINE=1 npx expo export --platform android --output-dir dist` thành công (xoá `dist`, không commit).
- Toàn bộ AC1–AC6, EC-20, BR-70..BR-75, BR-123, BR-127 có test tự động xác minh trên `sql.js`.
