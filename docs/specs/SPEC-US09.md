# SPEC-US09 — US09a (Quy tắc định kỳ & xác nhận phát sinh) + US09b (Dành sẵn khoản cố định — công thức 10.2)

- **Feature branch:** `feature/US09-recurring-reserve` (tách từ `main` @ `71d9472`)
- **Story Points:** 8 SP (`US09a` 5 SP + `US09b` 3 SP — hoàn tất 100% Sprint 5)
- **Nguồn:** `docs/requirements/US09a-recurring-rules.md`, `docs/requirements/US09b-reserve-fixed-costs.md`, `docs/design/screens/RecurringListScreen.md`, `docs/requirements/data-analysis.md` (E01, E02, E10, E11, BR-25, BR-50–BR-55, BR-122, BR-127, EC-14–EC-16, mục 9.2, 9.5, 10.2)

---

## 1. Phân chia Owned Paths (bắt buộc tuân thủ)

| Bot | Nhánh | Owned Paths |
| :--- | :--- | :--- |
| **BE & Ops Builder** | `feat/be-us09` (tách từ `feature/US09-recurring-reserve`) | `src/types.ts`, `src/storage/migrations.ts`, `src/storage/recurring.ts` (mới), `src/storage/transactions.ts`, `src/storage/budgets.ts`, `src/storage/reset.ts`, `src/storage/backup.ts`, `src/logic/recurring.ts` (mới), `src/logic/reservedFixedCosts.ts` (mới), `src/logic/dailyAllowance.ts`, `src/logic/budgetForm.ts`, `src/logic/backup.ts`, `src/reminder/scheduler.ts`, `src/hooks/useAppBootstrap.ts`, `.agents/skills/budget-logic/SKILL.md` (+ chạy `scripts/sync-skills.sh`), `__tests__/recurring-logic-test.ts` (mới), `__tests__/reservedFixedCosts-test.ts` (mới), `__tests__/storage-recurring-test.ts` (mới), `__tests__/dailyAllowance-test.ts`, `__tests__/migrations-test.ts`, `__tests__/scheduler-test.ts`, `__tests__/storage-budgets-test.ts`, `__tests__/storage-reset-test.ts` |
| **FE Builder** | `feat/fe-us09` (tách từ `feat/be-us09`) | `src/components/RecurringItem.tsx` (mới), `src/components/FrequencyPicker.tsx` (mới), `src/components/ConfirmRecurringSheet.tsx` (mới), `src/components/DailyAllowanceCard.tsx`, `src/screens/RecurringListScreen.tsx` (mới), `src/screens/RecurringFormScreen.tsx` (mới), `src/screens/HomeScreen.tsx`, `src/screens/BudgetScreen.tsx`, `src/hooks/useTodayTransactions.ts`, `src/hooks/useBudgetForm.ts`, `src/app/recurring/index.tsx` (mới), `src/app/recurring/form.tsx` (mới), `src/app/_layout.tsx` |
| **QA & Reviewer** | `test/us09` (tách từ `feat/fe-us09`) | `__tests__/us09-screen-qa-test.jsx` (mới), cập nhật test cũ chỉ khi bị đổi theo contract mới (nếu có) |

---

## 2. Hợp đồng dữ liệu & Migration v4 (`src/types.ts`, `src/storage/migrations.ts`)

### 2.1 Kiểu dữ liệu (`src/types.ts`)
- Bổ sung vào `Transaction` (tương thích ngược — field tuỳ chọn):
  - `source?: 'MANUAL' | 'RECURRING'` (mặc định `'MANUAL'`)
  - `recurringOccurrenceId?: string | null` (mặc định `null`)
- Bổ sung vào `MonthlyBudget` (tương thích ngược — field tuỳ chọn):
  - `reserveFixedCosts?: boolean` (mặc định `false`)
- Thêm kiểu mới:
  ```ts
  export type RecurringFrequency = 'DAILY' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'YEARLY';
  export type RecurringPostingMode = 'CONFIRM' | 'AUTO';
  export type RecurringRuleStatus = 'ACTIVE' | 'PAUSED' | 'ENDED';
  export type RecurringOccurrenceStatus = 'PENDING' | 'POSTED' | 'SKIPPED';

  export interface RecurringRule {
    id: string;
    type: TransactionType;
    amount: number; // số nguyên VND 1..99_999_999
    amountIsEstimate: boolean;
    categoryId: CategoryId | null; // EXPENSE phải có CategoryId; INCOME là null
    note?: string; // đã trim, <= 100 ký tự
    frequency: RecurringFrequency;
    interval: number; // >= 1, mặc định 1
    startDate: string; // YYYY-MM-DD
    endDate: string | null; // YYYY-MM-DD | null
    maxOccurrences: number | null; // >= 1 | null
    dayOfMonth: number | null; // 1..31 cho MONTHLY (và tuỳ chọn), null nếu không dùng
    postingMode: RecurringPostingMode; // mặc định 'CONFIRM'
    remindDaysBefore: number; // số nguyên 0..7
    isFixedCost: boolean; // dùng cho US09b
    nextDueDate: string | null; // YYYY-MM-DD | null (null khi ENDED)
    generatedCount: number; // số kỳ đã sinh tới nay
    status: RecurringRuleStatus;
    createdAt: string;
    updatedAt: string;
  }

  export interface RecurringOccurrence {
    id: string;
    ruleId: string;
    dueDate: string; // YYYY-MM-DD
    expectedAmount: number; // số nguyên VND
    status: RecurringOccurrenceStatus;
    transactionId: string | null;
    createdAt: string;
    updatedAt: string;
  }
  ```

### 2.2 SQLite Migration v3 → v4 (`CURRENT_SCHEMA_VERSION = 4`)
Chỉ thêm bảng/cột (không xoá/đổi cột cũ):
```sql
CREATE TABLE IF NOT EXISTS recurring_rules (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('EXPENSE', 'INCOME')),
  amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999),
  amount_is_estimate INTEGER NOT NULL DEFAULT 0,
  category_id TEXT,
  note TEXT CHECK (note IS NULL OR length(note) <= 100),
  frequency TEXT NOT NULL CHECK (frequency IN ('DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY', 'YEARLY')),
  interval INTEGER NOT NULL DEFAULT 1 CHECK (interval >= 1),
  start_date TEXT NOT NULL,
  end_date TEXT,
  max_occurrences INTEGER CHECK (max_occurrences IS NULL OR max_occurrences >= 1),
  day_of_month INTEGER CHECK (day_of_month IS NULL OR day_of_month BETWEEN 1 AND 31),
  posting_mode TEXT NOT NULL DEFAULT 'CONFIRM' CHECK (posting_mode IN ('CONFIRM', 'AUTO')),
  remind_days_before INTEGER NOT NULL DEFAULT 0 CHECK (remind_days_before BETWEEN 0 AND 7),
  is_fixed_cost INTEGER NOT NULL DEFAULT 0,
  next_due_date TEXT,
  generated_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED', 'ENDED')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recurring_occurrences (
  id TEXT PRIMARY KEY,
  rule_id TEXT NOT NULL,
  due_date TEXT NOT NULL,
  expected_amount INTEGER NOT NULL CHECK (expected_amount BETWEEN 1 AND 99999999),
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'POSTED', 'SKIPPED')),
  transaction_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(rule_id, due_date)
);

CREATE INDEX IF NOT EXISTS idx_recurring_occ_status ON recurring_occurrences(status, due_date);
ALTER TABLE transactions ADD COLUMN source TEXT NOT NULL DEFAULT 'MANUAL';
ALTER TABLE transactions ADD COLUMN recurring_occurrence_id TEXT;
ALTER TABLE monthly_budgets ADD COLUMN reserve_fixed_costs INTEGER NOT NULL DEFAULT 0;
PRAGMA user_version = 4;
```
- `src/storage/reset.ts`: `deleteAllData()` xoá thêm `DELETE FROM recurring_occurrences` và `DELETE FROM recurring_rules` trong cùng `withTransactionAsync`.
- `src/logic/backup.ts` & `src/storage/backup.ts`:
  - `BackupData` hỗ trợ tương thích ngược các trường tuỳ chọn `recurringRules?: RecurringRule[]`, `recurringOccurrences?: RecurringOccurrence[]`; `MonthlyBudget` giữ `reserveFixedCosts` nếu có; `Transaction` giữ `source` và `recurringOccurrenceId` nếu có.
  - File backup cũ `schemaVersion <= 3` (không có các trường mới) vẫn `parseBackupJson` & `importSnapshotAtomic` thành công 100% (không làm vỡ bất kỳ test US10 nào!).

---

## 3. Hợp đồng Logic thuần & Storage (BE & Ops Builder)

### 3.1 `src/logic/recurring.ts` (100% hàm thuần, không đọc đồng hồ hệ thống)
- `export const MAX_CATCHUP_OCCURRENCES = 31;` (BR-51, EC-15)
- `export const RECURRING_REMINDER_TIME = '20:00';` (BR-122)
- `computeMonthClampedDate(year: number, month1To12: number, dayOfMonth: number): string`
  - **BR-50 / EC-14:** Kẹp vào ngày cuối tháng thực tế (`2026-02-28`, năm nhuận `2028-02-29`, `2026-04-30`).
- `stepRecurringDate(currentDate: string, rule: Pick<RecurringRule, 'frequency' | 'interval' | 'dayOfMonth' | 'startDate'>): string`
  - `DAILY`: `+ interval` ngày
  - `WEEKLY`: `+ 7 * interval` ngày
  - `BIWEEKLY`: `+ 14 * interval` ngày
  - `MONTHLY`: tiến `interval` tháng, dùng `rule.dayOfMonth ?? day(rule.startDate)` kẹp cuối tháng (EC-14)
  - `YEARLY`: tiến `interval` năm, dùng tháng của `rule.startDate` và ngày `rule.dayOfMonth ?? day(rule.startDate)` kẹp cuối tháng (29/02 → 28/02 năm thường)
- `generateDueDates(rule: RecurringRule, today: string): { dueDates: string[]; nextDueDate: string | null; ended: boolean; totalAdvanced: number }`
  - Chỉ chạy khi `rule.status === 'ACTIVE'` và `rule.nextDueDate !== null` và `rule.nextDueDate <= today`.
  - Liệt kê tất cả ngày tới hạn từ `rule.nextDueDate` cho tới `<= today` (dừng sớm nếu vượt `rule.endDate` hoặc chạm `rule.maxOccurrences - rule.generatedCount`).
  - **BR-51 / EC-15:** Nếu tổng số ngày quá hạn > `31`, **chỉ giữ 31 ngày gần nhất** (`slice(-31)`), các kỳ cũ hơn bỏ qua; `nextDueDate` vẫn tiến tới kỳ kế tiếp sau `today` (hoặc `null` + `ended: true` nếu đã chạm `endDate` / `maxOccurrences`).
- `listRuleDatesInMonth(rule: RecurringRule, month: string): string[]`
  - Trả các `dueDate` (`YYYY-MM-DD`) thuộc `month` (`YYYY-MM`) của quy tắc `ACTIVE` (tôn trọng `startDate`, `endDate`, `maxOccurrences`, `dayOfMonth` kẹp cuối tháng). Dùng cho `US09b` tính các kỳ cố định tương lai trong tháng.
- `export interface RecurringReminderSlot { slot: string; ruleId: string; dueDate: string; title: string; body: string; }`
- `buildRecurringReminderSlots(input: { rules: readonly RecurringRule[]; today: string; nowMinutes: number; horizonDays?: number; reservedSlotsPerDate?: Readonly<Record<string, number>> }): RecurringReminderSlot[]`
  - **BR-122:** Hẹn lúc `20:00` (`YYYY-MM-DDT20:00`) vào ngày `dueDate - rule.remindDaysBefore` (chỉ các quy tắc `ACTIVE` có `remindDaysBefore > 0`, trong cửa sổ 7 ngày tính từ `today`; nếu ngày nhắc là `today` thì chỉ lấy khi `nowMinutes < 20 * 60`).
  - **BR-127:** Mỗi ngày tối đa 1 thông báo loại định kỳ (gộp hoặc chọn kỳ gần nhất cùng ngày nhắc), và tổng thông báo ngày đó (cộng `reservedSlotsPerDate[date]`, ví dụ `1` nếu có nhắc 21:00 US05) không vượt quá `3`.

### 3.2 `src/logic/reservedFixedCosts.ts` (100% hàm thuần — US09b)
- `export interface ReservedFixedCostsResult { total: number; count: number; postedTodayFixedTxIds: ReadonlySet<string>; }`
- `computeReservedFixedCosts(input: { month: string; rules: readonly RecurringRule[]; occurrences: readonly RecurringOccurrence[] }): ReservedFixedCostsResult`
  - Chỉ xét quy tắc có `type === 'EXPENSE' && isFixedCost === true && status === 'ACTIVE'`.
  - Hợp nhất các kỳ của quy tắc đó trong `month`:
    1. Các `RecurringOccurrence` đã tồn tại trong `month` (`dueDate.startsWith(month + '-')`):
       - Nếu `status === 'PENDING'`: cộng `occ.expectedAmount` vào `total`, `count += 1`.
       - Nếu `status === 'POSTED'` và `occ.transactionId`: **KHÔNG** cộng vào `total`; thêm `occ.transactionId` vào `postedTodayFixedTxIds` (để `computeDailyAllowance` chỉ áp dụng cho giao dịch có `date === today`, tránh trừ 2 lần và tránh nhảy hạn mức trong ngày đóng tiền trọ – TC22).
       - Nếu `status === 'SKIPPED'`: **KHÔNG** cộng vào `total` (AC4).
    2. Các ngày tương lai trong `month` từ `listRuleDatesInMonth(rule, month)` chưa có `occurrence` nào với cùng `(ruleId, dueDate)`: cộng `rule.amount` vào `total`, `count += 1`.
  - Quy tắc `INCOME`, `PAUSED`, `ENDED`, hoặc `isFixedCost === false`: không bao giờ cộng vào `total`.

### 3.3 Mở rộng `src/logic/dailyAllowance.ts`, `src/logic/budgetForm.ts` & đồng bộ `budget-logic` skill
- `DayLimitInput`: thêm tuỳ chọn `reservedAmount?: number` (mặc định `0`).
  - `fundAtStartOfDay = budget + incomeThisMonth - spentBeforeToday - (reservedAmount ?? 0)`.
- `DailyAllowanceInput`: thêm tuỳ chọn:
  - `reservedAmount?: number` (mặc định `0` — khi `budget.reserveFixedCosts` bật thì truyền `reserved.total`; khi tắt thì `0`).
  - `reservedTodayTransactionIds?: ReadonlySet<string>` (tuỳ chọn — khi `budget.reserveFixedCosts` bật, các giao dịch `EXPENSE` hôm nay có `id` nằm trong tập này được tính vào phần đã ra quỹ của `fundAtStartOfDay` thay vì `spentToday` tự do, bảo đảm **TC22**: đúng ngày 05/11 xác nhận đóng tiền trọ 1.200.000đ thì không bị trừ 2 lần, hạn mức 60.000đ không nhảy đột ngột, và ngày 06/11 vẫn ổn định 60.000đ!).
- `budgetPreview`: thêm tuỳ chọn `reservedAmount?: number` (mặc định `0`) truyền thẳng vào `computeDayLimit`.
- `createMonthlyBudget`: thêm tuỳ chọn `reserveFixedCosts?: boolean` (mặc định `false`).
- Cập nhật `.agents/skills/budget-logic/SKILL.md` (công thức 10.2 + bảng test TC21–TC23) và chạy `& 'C:\Program Files\Git\bin\bash.exe' scripts/sync-skills.sh` để 30/30 skill khớp!

### 3.4 Storage (`src/storage/recurring.ts`, `transactions.ts`, `budgets.ts`) & Reminder (`src/reminder/scheduler.ts`) & Bootstrap (`src/hooks/useAppBootstrap.ts`)
- `src/storage/recurring.ts`:
  - `createRecurringRule(input, now?, newId?)`: tạo quy tắc `ACTIVE` (tính `nextDueDate` hợp lệ theo `startDate` & `dayOfMonth`), validate số tiền nguyên `1..99_999_999`, `remindDaysBefore` `0..7`, `categoryId` bắt buộc khi `EXPENSE` và `null` khi `INCOME`.
  - `updateRecurringRule(id, patch, now?)`: **BR-54** chỉ cập nhật quy tắc cho các kỳ chưa sinh (tính lại `nextDueDate` nếu đổi lịch/chu kỳ; không bao giờ sửa các `Transaction` hoặc `RecurringOccurrence` đã `POSTED`).
  - `setRecurringRuleStatus(id, status, now?)`: chuyển `ACTIVE ↔ PAUSED` hoặc `→ ENDED`.
  - `getRecurringRule(id)`, `listRecurringRules()`.
  - `listPendingOccurrences()`: trả danh sách `{ occurrence: RecurringOccurrence; rule: RecurringRule }[]` có `status = 'PENDING'` sắp xếp `due_date ASC` (BR-55: giữ cả kỳ quá hạn 7+ ngày).
  - `listOccurrencesInMonth(month: string): Promise<RecurringOccurrence[]>`: đọc mọi `occurrence` có `due_date` trong `month`.
  - `materializeDueOccurrences(today: string, now?: Date, newId?: () => string): Promise<{ createdPending: number; createdAuto: number }>`:
    - Chạy trong `withTransactionAsync`.
    - Với mỗi quy tắc `ACTIVE` có `next_due_date <= today`: gọi `generateDueDates(rule, today)`.
    - Chèn bằng `INSERT OR IGNORE INTO recurring_occurrences ...` (**BR-52** chống trùng tuyệt đối).
    - Nếu `postingMode === 'AUTO'` và thực sự vừa chèn mới: tạo `Transaction` (`source = 'RECURRING'`, `recurring_occurrence_id = occ.id`, `date = dueDate`) và đặt `occurrence.status = 'POSTED'`, `transaction_id = tx.id` trong cùng transaction (**AC5**).
    - Cập nhật `next_due_date`, `generated_count`, `status` (`ENDED` nếu hết hạn).
  - `confirmOccurrence(occurrenceId: string, actualAmount?: number, now?: Date, newId?: () => string): Promise<Transaction>`:
    - Trong `withTransactionAsync`: kiểm `occurrence.status === 'PENDING'`, lấy `amount = actualAmount ?? occurrence.expectedAmount` (phải là số nguyên `1..99_999_999`), tạo `Transaction` (`source = 'RECURRING'`, `recurring_occurrence_id = occurrenceId`, `date = occurrence.dueDate`, `categoryId = rule.type === 'INCOME' ? null : rule.categoryId`, `note = rule.note`), cập nhật `occurrence` sang `POSTED`, `expected_amount = amount`, `transaction_id = tx.id` (**AC4**).
  - `skipOccurrence(occurrenceId: string, now?: Date): Promise<void>`: chuyển `PENDING → SKIPPED`.
- `src/storage/transactions.ts`:
  - `saveTransaction` / `listTransactions` / `getTransaction`: đọc/ghi `source` và `recurring_occurrence_id`.
  - **EC-16 (AC8):**
    - `deleteTransaction(id, now)`: trong `withTransactionAsync`, xoá mềm giao dịch; nếu giao dịch đó có `recurring_occurrence_id` không null → cập nhật `recurring_occurrences SET status = 'PENDING', transaction_id = NULL, updated_at = ? WHERE id = ? AND status = 'POSTED'`.
    - `restoreTransaction(id, now)`: trong `withTransactionAsync`, khôi phục `deleted_at = NULL`; nếu giao dịch có `recurring_occurrence_id` không null → cập nhật `recurring_occurrences SET status = 'POSTED', transaction_id = ?, updated_at = ? WHERE id = ? AND status = 'PENDING'`.
- `src/storage/budgets.ts`:
  - `getBudget` / `setBudget` / `saveOnboardingBudget`: đọc/ghi `reserve_fixed_costs` (`Boolean(row.reserve_fixed_costs)`). Mặc định `false` để tương thích 100% caller cũ.
- `src/reminder/scheduler.ts`:
  - Thêm `export const RECURRING_REMINDER_CHANNEL_ID = 'recurring-reminders';`.
  - Trong `ensureReminderPermission()`: tạo thêm kênh `RECURRING_REMINDER_CHANNEL_ID` (`name: 'Nhắc khoản định kỳ'`).
  - Trong `runSyncReminders(now)`: sau `cancelAllScheduledNotificationsAsync()`, nếu `settings.reminderEnabled` và có quyền → hẹn nhắc 21:00 như US05 (ghi nhận `reservedSlotsPerDate[date] = 1`). Sau đó, nếu có quyền thông báo → đọc `listRecurringRules()`, gọi `buildRecurringReminderSlots(...)` (tôn trọng BR-122 & BR-127 ≤ 3/ngày) và hẹn các thông báo lúc 20:00 trên `RECURRING_REMINDER_CHANNEL_ID` với `data: { target: '/recurring' }`. Nếu không có quy tắc nào có `remindDaysBefore > 0`, không hẹn thêm thông báo nào (giữ nguyên 100% test US05!).
- `src/hooks/useAppBootstrap.ts`:
  - Sau `purgeDeletedTransactions`, gọi `await materializeDueOccurrences(toLocalDate(new Date()))` trong `try/catch` riêng (best-effort, không chặn `ready`).

---

## 4. Hợp đồng Giao diện (FE Builder) — bám nguyên văn `RecurringListScreen.md`

- **Routes:**
  - `src/app/recurring/index.tsx` → `RecurringListScreen`
  - `src/app/recurring/form.tsx` → `RecurringFormScreen` (nhận `params.id?` để sửa)
  - `src/app/_layout.tsx`: thêm `<Stack.Screen name="recurring/index" />` và `<Stack.Screen name="recurring/form" />`.
- **Component mới:**
  - `src/components/RecurringItem.tsx`: hiển thị tên/ghi chú (fallback tên danh mục hoặc `"Khoản thu"`), chu kỳ (`"Hằng ngày"` / `"Hằng tuần"` / `"Hai tuần"` / `"Hằng tháng · ngày DD"` / `"Hằng năm"`), `"Kỳ tới: DD/MM"` (nếu còn), nhãn `"Cố định"` khi `isFixedCost`, số tiền `−...đ` / `+...đ`. Vùng bấm ≥ 48×48.
  - `src/components/FrequencyPicker.tsx`: chọn `Hằng ngày | Hằng tuần | Hai tuần | Hằng tháng | Hằng năm`; khi `MONTHLY` hiện bộ chọn ngày `1..31`, và khi `dayOfMonth >= 29` hiện dòng chú thích nguyên văn: `"Tháng ngắn hơn sẽ tự dùng ngày cuối tháng"`.
  - `src/components/ConfirmRecurringSheet.tsx`: `Modal` liệt kê các lần phát sinh `PENDING` (cả quá hạn > 7 ngày), hiển thị tên, hạn `DD/MM`, số tiền dự kiến (có nút/ô sửa số tiền cho phép đổi số tiền trước khi bấm `"Xác nhận ghi"` — `EditAmount`), hai nút `"Xác nhận ghi"` và `"Bỏ qua kỳ này"`. Khóa `busyRef` chống bấm đúp cùng tick.
- **Màn hình mới:**
  - `src/screens/RecurringListScreen.tsx`: `TopBar` `"Khoản định kỳ"` + nút `"+ Thêm"` (≥ 48×48). Trống: `EmptyState` `"Chưa có khoản định kỳ nào"` + `"+ Thêm khoản định kỳ"`. Có quy tắc: chia nhóm `"Đang chạy"` (`ACTIVE`), `"Tạm dừng"` (`PAUSED`), `"Đã kết thúc"` (`ENDED`). Chạm item mở `/recurring/form?id=...`.
  - `src/screens/RecurringFormScreen.tsx`: `TopBar` `"Thêm khoản định kỳ"` / `"Sửa khoản định kỳ"`, `SegmentedControl` `Chi | Thu`, `AmountInput` + `NumericKeypad`, `QuickCategoryChip` (khi Chi), `NoteInput`, `FrequencyPicker`, `ToggleRow` `"Khoản cố định (dành sẵn trong ngân sách)"`, `SegmentedControl` `"Hỏi xác nhận"` / `"Tự động ghi"`, chọn nhắc trước hạn `0`–`7` ngày (`remindDaysBefore`, chú thích nhắc lúc 20:00), nút chính `"Lưu khoản định kỳ"`. Khi Sửa: thêm nút phụ `"Tạm dừng"` / `"Tiếp tục"` và `"Kết thúc"`. Lưu xong gọi `materializeDueOccurrences(today)` + `syncReminders()` (best-effort) rồi `router.back()`.
- **Mở rộng màn hình hiện có:**
  - `src/hooks/useTodayTransactions.ts`: đọc thêm (best-effort) `listPendingOccurrences()`, `listRecurringRules()`, `listOccurrencesInMonth(month)`. Khi `budget?.reserveFixedCosts` bật, tính `reserved = computeReservedFixedCosts({ month, rules, occurrences })` và truyền `reservedAmount: reserved.total`, `reservedTodayTransactionIds: reserved.postedTodayFixedTxIds` vào `computeDailyAllowance`; trả thêm `pendingOccurrences` và `reservedSummary: { total: number; count: number } | null`.
  - `src/components/DailyAllowanceCard.tsx`: prop tuỳ chọn `reservedSummary?: { total: number; count: number } | null` — khi `reservedSummary && reservedSummary.total > 0`, hiện 1 dòng caption nhỏ: `"Đang dành sẵn ${formatMoney(reservedSummary.total)} cho ${reservedSummary.count} khoản cố định"`.
  - `src/screens/HomeScreen.tsx`: giữa `DailyAllowanceCard` (+ `StreakCard`) và `"Chi tiêu hôm nay"`, khi `data.pendingOccurrences.length > 0`, hiện thẻ nền `colors.warningLight`: `"Có ${count} khoản định kỳ cần xác nhận"` + nút `"Xem"` mở `ConfirmRecurringSheet`. Sau khi xác nhận/bỏ qua → reload Home + best-effort `syncReminders()`.
  - `src/hooks/useBudgetForm.ts` & `src/screens/BudgetScreen.tsx`:
    - Đọc thêm `listRecurringRules()` & `listOccurrencesInMonth(month)` (best-effort) để tính `reservedFixed = computeReservedFixedCosts(...)`.
    - Trên `BudgetScreen`: thêm `ToggleRow` `"Dành sẵn cho khoản cố định tháng này"` (đồng bộ với `current?.reserveFixedCosts ?? false`, đánh dấu dirty/lưu cùng `setBudget`). Khi bật, hiện dòng tóm tắt `"Đang dành sẵn ${formatMoney(reservedFixed.total)} cho ${reservedFixed.count} khoản cố định chưa chi"` và khung xem trước `budgetPreview` trừ `reservedAmount: reserveFixedCosts ? reservedFixed.total : 0`.
    - Thêm dòng lối vào `"Khoản định kỳ"` (`ListRow` hoặc nút phụ gọn) điều hướng `router.push('/recurring')`.
- **Ràng buộc UI:** 0 mã hex cứng, 0 emoji, mọi vùng bấm ≥ 48×48, giữ nguyên văn chữ tiếng Việt từ `RecurringListScreen.md`.

---

## 5. Tiêu chí kiểm chứng (QA & Reviewer)
- Toàn bộ AC1–AC9 của `US09a` (REC1–REC4) và AC1–AC7 của `US09b` (TC21–TC23, `TC1`–`TC17` giữ nguyên 100%).
- `npm run typecheck` = 0 lỗi, `TZ=Asia/Ho_Chi_Minh npm run test` = 100% PASS, `scripts/sync-skills.sh --check` = 30/30 skill khớp, 0 hex cứng trong `src/screens` & `src/components`, `EXPO_OFFLINE=1 npx expo export --platform android` PASS.
