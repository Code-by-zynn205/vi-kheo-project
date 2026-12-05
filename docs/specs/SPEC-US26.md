# SPEC-US26 — Tuỳ biến giờ nhắc, chế độ ngân sách tháng (`MONTHLY_ONLY`) & Giao diện tối (Dark Mode)

> **Giai đoạn:** 4 – Triển khai & Kiểm thử · **Skill:** design-system, budget-logic, frontend-ui, verify-change · **Trạng thái:** Đang làm · **PRD:** `docs/requirements/US26-preferences-dark-mode.md` · **Plan:** `docs/plans/2026-12-01-US26-preferences-dark-mode.md` · **Cập nhật:** 05/12/2026

## 1. Mục tiêu & Ràng buộc tổng thể

- **Schema SQLite:** Nâng cấp `CURRENT_SCHEMA_VERSION` từ `10` → `11` (`migrateV10ToV11`), thêm 2 cột `budget_mode` và `theme_mode` vào bảng `settings`. Giữ 100% tương thích ngược dữ liệu cũ và file sao lưu `v1–v10`.
- **Dark Mode tokens:** Đã có đủ 21 token màu tối được duyệt trong `.agents/skills/design-system/SKILL.md:104-130` (đồng bộ 24/24 skill). Tuyệt đối **0** mã màu hex cứng ngoài `src/theme/`, **0** `fontWeight:` viết cứng ngoài `src/theme/`, **0** emoji.
- **Nhánh:** `feat/be-us26` (`BE & Ops Builder`) → `feat/fe-us26` (`FE Builder`) → `test/us26` (`QA & Reviewer`) → PR `feature/US26-preferences-dark-mode`.

---

## 2. Hợp đồng BE & Logic (`BE & Ops Builder` — nhánh `feat/be-us26`)

### Owned Paths
`src/types.ts`, `src/storage/migrations.ts`, `src/storage/settings.ts`, `src/logic/reminderSchedule.ts`, `src/reminder/scheduler.ts`, `src/logic/dailyAllowance.ts`, `src/logic/backup.ts`, `src/storage/backup.ts`, và unit tests tương ứng trong `__tests__/` (`reminderSchedule-test.ts`, `scheduler-test.ts`, `migrations-test.ts`, `dailyAllowance-test.ts`, `backup-logic-test.ts`, `storage-backup-test.ts`, `storage-reset-test.ts`).
**KHÔNG sửa** `src/theme/`, `src/components/`, `src/screens/`, `src/app/`, `src/hooks/`.

### 2.1 Types (`src/types.ts`)
```ts
export type BudgetMode = 'DAILY_ALLOWANCE' | 'MONTHLY_ONLY';
export type ThemeMode = 'SYSTEM' | 'LIGHT' | 'DARK';
```
Trên `Settings`:
```ts
export interface Settings {
  reminderEnabled: boolean;
  reminderTime: string; // 'HH:mm', mặc định '21:00'
  weekStartsOn: WeekStartsOn;
  onboardingDoneAt: string | null;
  reminderInviteShownAt: string | null;
  // US26 (tương thích ngược: vắng mặt trong dữ liệu cũ = 'DAILY_ALLOWANCE' / 'SYSTEM')
  budgetMode?: BudgetMode;
  themeMode?: ThemeMode;
}
```

### 2.2 Migration `v10 → v11` (`src/storage/migrations.ts`)
- `CURRENT_SCHEMA_VERSION = 11`
- `migrateV10ToV11`:
  ```sql
  ALTER TABLE settings ADD COLUMN budget_mode TEXT NOT NULL DEFAULT 'DAILY_ALLOWANCE' CHECK (budget_mode IN ('DAILY_ALLOWANCE', 'MONTHLY_ONLY'));
  ALTER TABLE settings ADD COLUMN theme_mode TEXT NOT NULL DEFAULT 'SYSTEM' CHECK (theme_mode IN ('SYSTEM', 'LIGHT', 'DARK'));
  PRAGMA user_version = 11;
  ```
- Chạy `if (current === 10) await db.execAsync(migrateV10ToV11);` trong `runMigrations`.
- `deleteAllData()` trong `src/storage/reset.ts` đã `DELETE FROM settings; INSERT INTO settings (id) VALUES (1);` nên tự reset `budget_mode = 'DAILY_ALLOWANCE'`, `theme_mode = 'SYSTEM'`, `reminder_time = '21:00'` (viết test kiểm chứng!).

### 2.3 Settings Storage (`src/storage/settings.ts`)
- `getSettings()` luôn đọc và trả đủ `budgetMode` (mặc định `'DAILY_ALLOWANCE'`) và `themeMode` (mặc định `'SYSTEM'`).
- `updateSettings(patch)`:
  - Nếu có `reminderTime`: kiểm hợp lệ dạng `HH:mm` (`00:00`..`23:59`, nếu sai ném `RangeError`).
  - Nếu có `budgetMode`: kiểm thuộc `['DAILY_ALLOWANCE', 'MONTHLY_ONLY']` (sai ném `RangeError`).
  - Nếu có `themeMode`: kiểm thuộc `['SYSTEM', 'LIGHT', 'DARK']` (sai ném `RangeError`).
  - Cập nhật `budget_mode = COALESCE(?, budget_mode)` và `theme_mode = COALESCE(?, theme_mode)`.

### 2.4 Giờ nhắc linh hoạt (`src/logic/reminderSchedule.ts` & `src/reminder/scheduler.ts`)
- Xuất hằng `DEFAULT_REMINDER_TIME = '21:00'` và danh sách chọn chuẩn `REMINDER_TIME_OPTIONS` gồm 23 mốc từ `'18:00'` đến `'23:30'` bước 15 phút (`'18:00'`, `'18:15'`, ..., `'23:30'`).
- Xuất hàm thuần:
  ```ts
  export function isValidReminderTime(value: string): boolean;
  export function parseReminderTime(value?: string): { hour: number; minute: number; minutes: number; normalized: string };
  ```
  `parseReminderTime` nhận `HH:mm` hợp lệ (`00:00`..`23:59`); thiếu hoặc không hợp lệ rơi về `'21:00'` (`21 * 60`).
- Mở rộng `ReminderScheduleInput` thêm `reminderTime?: string;` (mặc định `'21:00'`).
- `computeReminderSlots(input)`:
  - Tính `target = parseReminderTime(input.reminderTime)`.
  - `startsToday = !input.hasEntryToday && input.nowMinutes < target.minutes`.
  - Trả 7 mốc `${addDays(first, offset)}T${target.normalized}`.
  - **Review Focus #1:** Đổi giờ nhắc `21:00 → 20:30` khi hiện tại là `20:45` (`nowMinutes = 1245 >= 1230`) → `startsToday = false`, mốc đầu tiên là ngày mai `T20:30`, không bắn ngay hôm nay.
- Trong `src/reminder/scheduler.ts`: truyền `reminderTime: settings.reminderTime` vào `computeReminderSlots`.

### 2.5 Chế độ ngân sách tháng (`src/logic/dailyAllowance.ts`)
- Xuất kiểu và hàm thuần:
  ```ts
  export interface MonthlyRemaining {
    status: DailyAllowanceStatus;
    remainingMonth: number | null; // null khi NO_BUDGET; có thể âm khi OVER
    overBy: number; // > 0 khi OVER, ngược lại 0
    monthBase: number | null; // budget + incomeThisMonth - reservedAmount (null khi NO_BUDGET)
    spentThisMonth: number;
  }

  export function computeMonthlyRemaining(input: DailyAllowanceInput): MonthlyRemaining;
  ```
- Công thức (AC2 & Review Focus #3):
  - Nếu `budget === null` → `{ status: 'NO_BUDGET', remainingMonth: null, overBy: 0, monthBase: null, spentThisMonth: 0 }`.
  - `month = monthOf(today)`, `monthStart = ${month}-01`, `monthEnd = ${month}-${daysInMonth}`.
  - `spentThisMonth = sumByType(transactions, 'EXPENSE', monthStart, monthEnd)`.
  - `incomeThisMonth = sumIncomeForMonth(transactions, month)`.
  - `monthBase = budget.amount + incomeThisMonth - reservedAmount`.
  - `remainingMonth = monthBase - spentThisMonth`.
  - Trạng thái:
    - Nếu `remainingMonth < 0`: `status = 'OVER'`, `overBy = -remainingMonth`.
    - Nếu `remainingMonth === 0 && monthBase <= 0`: `status = 'OUT_OF_BUDGET'`, `overBy = 0`.
    - Nếu `monthBase > 0 && spentThisMonth * 10 < monthBase * 7`: `status = 'SAFE'`, `overBy = 0`.
    - Ngược lại: `status = 'WARNING'`, `overBy = 0`.

### 2.6 Sao lưu & khôi phục (`src/logic/backup.ts` & `src/storage/backup.ts`)
- `pickSettings(s)`: giữ nguyên 100% checksum cho dữ liệu mặc định/cũ — chỉ thêm `budgetMode` khi `s.budgetMode !== undefined && s.budgetMode !== 'DAILY_ALLOWANCE'` và `themeMode` khi `s.themeMode !== undefined && s.themeMode !== 'SYSTEM'`.
- `isValidSettings(v)`: chấp nhận `budgetMode === undefined || ['DAILY_ALLOWANCE', 'MONTHLY_ONLY'].includes(v.budgetMode)` và `themeMode === undefined || ['SYSTEM', 'LIGHT', 'DARK'].includes(v.themeMode)`.
- `importSnapshotAtomic`: khôi phục đúng `budgetMode` & `themeMode` (nếu file backup cũ v1–v10 không có thì gán mặc định `'DAILY_ALLOWANCE'` / `'SYSTEM'`).

---

## 3. Hợp đồng FE & Dark Mode (`FE Builder` — nhánh `feat/fe-us26`)

### Owned Paths
`src/theme/colors.ts`, `src/theme/ThemeContext.tsx` *(mới)*, `src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx`, `src/components/`, `src/screens/`.
**KHÔNG sửa** `src/storage/`, `src/logic/`, `src/reminder/`, `__tests__/`, `package.json`.

### 3.1 Token màu & `ThemeContext`
- **`src/theme/colors.ts`:**
  - Xuất `lightColors` (giữ nguyên 22 khoá hiện có của `colors`), `darkColors` (khớp 100% 21 token + `onPrimary: '#111827'` trong `.agents/skills/design-system/SKILL.md:104-130`), `type ThemeColors`, `getColors(scheme: 'light' | 'dark'): ThemeColors`.
  - Giữ `export const colors = lightColors` để không gãy bất kỳ import hay test nào.
  - `resolveCategoryColor(colorKeyOrId, palette = colors)`: khi `colorKeyOrId === 'primary'` trả `palette.primary`, `'success'` trả `palette.success`, còn lại trả màu danh mục tương ứng.
- **`src/theme/ThemeContext.tsx`:**
  - Xuất `ThemeProvider`, `useTheme()`, `useThemeColors()`.
  - `useTheme()` trả `{ themeMode: ThemeMode, resolvedScheme: 'light' | 'dark', colors: ThemeColors, setThemeMode: (mode: ThemeMode) => void }`.
  - Khi render ngoài `ThemeProvider` (trong unit test độc lập), `useThemeColors()` tự trả về `lightColors` không crash.
  - `ThemeProvider` đọc `getSettings()` lúc khởi động (best-effort) để khôi phục `themeMode` đã lưu, đồng thời nghe `useColorScheme()` của React Native để tự đổi khi `themeMode === 'SYSTEM'`.
- **`src/app/_layout.tsx`:** Bọc toàn bộ ứng dụng trong `<ThemeProvider>` và đặt nền/trạng thái thanh hệ thống tương thích sáng/tối.
- **`src/app/(tabs)/_layout.tsx`:** Dùng `useThemeColors()` cho `tabBarActiveTintColor`, `tabBarInactiveTintColor`, `tabBarStyle`.

### 3.2 Phủ Dark Mode trên thành phần lõi & màn hình chính
- Cập nhật các component nền tảng & màn hình chính dùng `useThemeColors()` (tạo style động theo `colors` bằng `useMemo`, không viết cứng mã hex, không viết cứng `fontWeight:`):
  - **Components lõi:** `TopBar`, `Button`, `Fab`, `DailyAllowanceCard`, `ProgressBar`, `EmptyState`, `ListRow`, `ToggleRow`, `SegmentedControl`, `Snackbar`, `ConfirmDialog`, `TransactionItem`, `AmountInput`, `NoteInput`, `NumericKeypad`, `QuickCategoryChip`, `TextField`, `DateNavigator`, `CalendarSheet`, `StreakCard`, `StatusChip`, `TagChip`, `DonutChart`, `RecurringItem`, `GoalCard`, `DebtCard`, `CategoryBudgetRow`.
  - **Screens chính:** `HomeScreen`, `BudgetScreen`, `ReportScreen`, `SettingsScreen`, `AddExpenseScreen`, `EditTransactionSheet`, `HistoryScreen`, `SplashScreen`, `OnboardingScreen`, `OnboardingBudgetScreen`, `TrialInfoScreen`, `PrivacyScreen`, `AboutScreen`, `DeleteAllDataScreen`, `BackupScreen`, `ReportCategoryDetailScreen`.
- Đảm bảo **Review Focus #2:** mọi chữ trạng thái `SAFE/WARNING/OVER` trên nền thẻ tối `#1F2937` dùng đúng `colors.successText` (`#34D399`), `colors.warningText` (`#FBBF24`), `colors.dangerText` (`#F87171`) — đều đạt ≥ 4.5:1.

### 3.3 `SettingsScreen` — Tuỳ chỉnh giờ nhắc, chế độ ngân sách & giao diện (AC1–AC3)
- **Mục `"Nhắc nhở"`:**
  - Mô tả của `ToggleRow` `"Nhắc ghi chép mỗi tối"` đọc động từ `settings.reminderTime`: `` `Khoảng ${settings.reminderTime}, chỉ nhắc khi hôm nay bạn chưa ghi khoản nào` `` (khi `reminderTime = '21:00'` giữ nguyên từng chữ câu cũ của US05!).
  - Thêm hàng `ListRow` `"Giờ nhắc"` hiển thị giá trị hiện tại (vd. `21:00`) bên phải (khi `reminderEnabled` đang bật, hoặc luôn hiện cho phép chọn trước; khuyến nghị hiện ngay dưới `ToggleRow` khi `reminderEnabled === true` để giữ sạch khi tắt nhắc). Chạm vào mở modal/sheet chọn giờ gồm `REMINDER_TIME_OPTIONS` (`18:00`–`23:30`, bước 15 phút, mỗi ô cao >= 48px, `accessibilityRole="button"`).
  - Chọn giờ mới: lưu `updateSettings({ reminderTime })`, gọi `syncReminders()`, cập nhật state & đóng sheet. Lỗi lưu hiện `Snackbar` `"Chưa lưu được. Thử lại."` và giữ nguyên giờ cũ.
- **Mục mới `"Hiển thị & Ngân sách"`** (đặt sau `"Nhắc nhở"`):
  - Nhãn `"Chế độ ngân sách"` + `SegmentedControl` 2 lựa chọn:
    - `"Hạn mức ngày"` (`DAILY_ALLOWANCE`)
    - `"Chỉ xem ngân sách tháng"` (`MONTHLY_ONLY`)
  - Nhãn `"Giao diện"` + `SegmentedControl` 3 lựa chọn:
    - `"Hệ thống"` (`SYSTEM`)
    - `"Sáng"` (`LIGHT`)
    - `"Tối"` (`DARK`)
  - Lưu vào SQLite qua `updateSettings`; khi đổi giao diện gọi `setThemeMode(next)` cập nhật `ThemeContext` ngay lập tức (hoàn nguyên nếu ghi DB lỗi và hiện `Snackbar` `"Chưa lưu được. Thử lại."`).

### 3.4 `DailyAllowanceCard` & `HomeScreen` — Chế độ `MONTHLY_ONLY` (AC2, Review Focus #3)
- `HomeScreen` đọc `budgetMode` từ `getSettings()` mỗi lần focus (`useFocusEffect`), tính thêm `monthlyRemaining = computeMonthlyRemaining(...)` và truyền `budgetMode` + `monthlyRemaining` vào `DailyAllowanceCard`.
- Trong `DailyAllowanceCard`:
  - `NO_BUDGET` luôn hiển thị lời mời đặt ngân sách như cũ dù ở `DAILY_ALLOWANCE` hay `MONTHLY_ONLY`.
  - Khi `budgetMode === 'MONTHLY_ONLY'` và có ngân sách:
    - Nhãn đổi thành `"Ngân sách tháng còn lại"`.
    - Số Hero hiển thị `formatMoney(monthlyRemaining.remainingMonth ?? 0)` (màu theo `monthlyRemaining.status` từ `useThemeColors()`).
    - Dòng phụ: `WARNING` → `"Sắp chạm ngân sách tháng"`, `OVER` → `"Đã vượt ngân sách tháng <số tiền>"`, `OUT_OF_BUDGET` → `"Đã dùng hết ngân sách tháng"`.
    - Vẫn giữ nguyên `reservedSummary` và `ProgressBar` ngân sách tháng.

---

## 4. Tiêu chí kiểm chứng (QA & Reviewer — nhánh `test/us26`)
- Unit tests + JSDOM screen QA suite `__tests__/us26-screen-qa-test.jsx` phủ AC1–AC4 và Review Focus #1–#3.
- `npm run typecheck`: 0 lỗi · `TZ=Asia/Ho_Chi_Minh npm run test`: 100% PASS (2 lượt liên tiếp, 0 dependency mới).
- Quét 0 hex cứng ngoài `src/theme/`, 0 `fontWeight:` ngoài `src/theme/`, 0 emoji; kiểm đủ 21 token tối khớp `.agents/skills/design-system/SKILL.md:104-130` trong `us01-design-qa-test.ts`.
- `scripts/sync-skills.sh --check`: 24/24 OK · `EXPO_OFFLINE=1 npx expo export --platform android`: PASS.
