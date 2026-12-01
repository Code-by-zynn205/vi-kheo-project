# SPEC-US11 — US11: Mục tiêu tiết kiệm (Savings Goals — M10)

- **Feature branch:** `feature/US11-savings-goals` (tách từ `main` @ `ebb5feb`)
- **Story Points:** 5 SP (Sprint 6 — R2.2 · Luồng song song 1/3 Đợt #3)
- **Nguồn:** `docs/requirements/US11-savings-goals.md`, `docs/design/screens/GoalListScreen.md`, `docs/requirements/data-analysis.md` (E12, E13, BR-60–BR-63, BR-124, EC-21, `ERR_GOAL_OVERWITHDRAW`, mục 9.4, 10.2)

---

## 1. Phân chia Owned Paths (bắt buộc tuân thủ — 0 xung đột file UI với `US22` & `US15`)

| Bot | Nhánh | Owned Paths |
| :--- | :--- | :--- |
| **BE & Ops Builder** | `feat/be-us11` (tách từ `feature/US11-savings-goals`) | `src/types.ts`, `src/storage/migrations.ts`, `src/storage/goals.ts` (mới), `src/storage/reset.ts`, `src/storage/backup.ts`, `src/logic/savingsGoal.ts` (mới), `src/logic/backup.ts`, `__tests__/savingsGoal-test.ts` (mới), `__tests__/storage-goals-test.ts` (mới), `__tests__/migrations-test.ts`, `__tests__/storage-reset-test.ts`, `__tests__/storage-backup-test.ts` |
| **FE Builder** | `feat/fe-us11` (tách từ `feat/be-us11`) | `src/components/StatusChip.tsx` (mới), `src/components/GoalCard.tsx` (mới), `src/components/ContributeSheet.tsx` (mới), `src/screens/GoalListScreen.tsx` (mới), `src/screens/GoalFormScreen.tsx` (mới), `src/screens/GoalDetailScreen.tsx` (mới), `src/screens/BudgetScreen.tsx`, `src/hooks/useTodayTransactions.ts`, `src/hooks/useBudgetForm.ts`, `src/app/goals/index.tsx` (mới), `src/app/goals/form.tsx` (mới), `src/app/goals/[id].tsx` (mới), `src/app/_layout.tsx` |
| **QA & Reviewer** | `test/us11` (tách từ `feat/fe-us11`) | `__tests__/us11-screen-qa-test.jsx` (mới), cập nhật test cũ chỉ khi cần thiết (không làm vỡ `us01`–`us25`) |

> **Lưu ý song song:** `US11` KHÔNG đụng `AddExpenseScreen`, `EditTransactionSheet`, `ReportScreen`, `ReportCategoryDetailScreen`, `SettingsScreen`, `HistoryScreen`, `TransactionItem`. Lối vào `"Mục tiêu tiết kiệm"` đặt trên `BudgetScreen.tsx` (ngay cạnh `"Khoản định kỳ"`).

---

## 2. Hợp đồng dữ liệu & Migration v6 (`src/types.ts`, `src/storage/migrations.ts`)

### 2.1 Kiểu dữ liệu (`src/types.ts`)
```ts
export type SavingsGoalStatus = 'ACTIVE' | 'ACHIEVED' | 'CANCELLED';
export type GoalContributionDirection = 'DEPOSIT' | 'WITHDRAW';

export interface SavingsGoal {
  id: string;
  name: string; // 1..40 ký tự (đã trim)
  targetAmount: number; // số nguyên VND 10_000..999_999_999
  targetDate: string | null; // YYYY-MM-DD | null (> today khi tạo)
  reserveMonthly: boolean; // trừ phần cần góp tháng này khỏi hạn mức ngày (BR-63, mục 10.2)
  status: SavingsGoalStatus;
  lastCelebratedAt: string | null; // ISO 8601 (BR-124: chống chúc mừng lại trong 30 ngày)
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface GoalContribution {
  id: string;
  goalId: string;
  amount: number; // số nguyên VND > 0
  date: string; // YYYY-MM-DD
  direction: GoalContributionDirection;
  note?: string; // <= 100 ký tự
  createdAt: string;
  deletedAt: string | null;
}
```

### 2.2 SQLite Migration v5 → v6 (`CURRENT_SCHEMA_VERSION = 6` trên nhánh `US11`)
```sql
CREATE TABLE IF NOT EXISTS savings_goals (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  target_amount INTEGER NOT NULL CHECK (target_amount BETWEEN 10000 AND 999999999),
  target_date TEXT,
  reserve_monthly INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ACHIEVED', 'CANCELLED')),
  last_celebrated_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS goal_contributions (
  id TEXT PRIMARY KEY,
  goal_id TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 999999999),
  date TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('DEPOSIT', 'WITHDRAW')),
  note TEXT CHECK (note IS NULL OR length(note) <= 100),
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_goal_contributions_goal ON goal_contributions(goal_id, date);
PRAGMA user_version = 6;
```
- `src/storage/reset.ts`: `deleteAllData()` xoá thêm `DELETE FROM goal_contributions` và `DELETE FROM savings_goals` trong cùng `withTransactionAsync`.
- `src/logic/backup.ts` & `src/storage/backup.ts`:
  - `BackupData` hỗ trợ tuỳ chọn `savingsGoals?: SavingsGoal[]`, `goalContributions?: GoalContribution[]` (chỉ xuất khi mảng > 0 để checksum/file cũ `<= v5` không đổi; mọi test `us10`/`storage-backup` phải giữ 100% PASS).

---

## 3. Hợp đồng Logic thuần & Storage (BE & Ops Builder)

### 3.1 `src/logic/savingsGoal.ts` (100% hàm thuần, không đọc DB / giờ máy)
- Hằng số: `MIN_GOAL_AMOUNT = 10_000`, `MAX_GOAL_AMOUNT = 999_999_999`, `MAX_GOAL_NAME_LENGTH = 40`, `CELEBRATION_COOLDOWN_DAYS = 30`.
- `computeSavedAmount(contributions: readonly GoalContribution[]): number`
  - Chỉ tính bản ghi `deletedAt === null`; `sum(DEPOSIT) - sum(WITHDRAW)`, kẹp `Math.max(0, ...)` (**BR-60**).
- `monthsRemaining(today: string, targetDate: string): number`
  - Số tháng từ `monthOf(today)` tới `monthOf(targetDate)` **tính cả tháng hiện tại**: `(y2 - y1) * 12 + (m2 - m1) + 1`, tối thiểu `1`.
- `computeRequiredMonthly(remaining: number, monthsLeft: number): number`
  - Nếu `remaining <= 0` trả `0`; ngược lại `Math.ceil(remaining / Math.max(1, monthsLeft) / 1000) * 1000` (làm tròn **lên** 1.000đ – **BR-62**, G1: `2_000_000 / 3` → `667_000`).
- `shouldCelebrateAchievement(lastCelebratedAt: string | null, nowIso: string): boolean`
  - **BR-124 (G2):** `true` nếu `lastCelebratedAt === null`, hoặc khoảng cách `Date.parse(nowIso) - Date.parse(lastCelebratedAt) >= 30 * 24 * 60 * 60 * 1000`.
- `export interface GoalProgress { savedAmount: number; remaining: number; percent: number; monthsLeft: number | null; requiredMonthly: number | null; isBehindSchedule: boolean; }`
- `computeGoalProgress(goal: SavingsGoal, contributions: readonly GoalContribution[], today: string): GoalProgress`
  - `percent = goal.targetAmount <= 0 ? 0 : Math.min(100, Math.round((savedAmount * 100) / goal.targetAmount))` (hoặc giữ tỷ lệ nguyên khi vượt 100%, thanh tiến độ kẹp 100%).
  - `isBehindSchedule`: `goal.status === 'ACTIVE' && goal.targetDate !== null` và (`today > goal.targetDate` (quá hạn mà chưa đạt) HOẶC tiến độ thực tế thấp hơn tỷ lệ thời gian đã trôi qua từ `createdAt.slice(0, 10)` đến `targetDate` khi đã trôi qua ít nhất 1 tháng và `savedAmount < expectedByElapsed`).
- `computeMonthlyGoalReserveRemaining(goal: SavingsGoal, contributions: readonly GoalContribution[], month: string, today: string): number`
  - Nếu `goal.status !== 'ACTIVE' || !goal.reserveMonthly || goal.targetDate === null` trả `0`.
  - Tính `savedBeforeMonth = computeSavedAmount(contributions có date < month + '-01')`, `remainingAtMonthStart = Math.max(0, goal.targetAmount - savedBeforeMonth)`.
  - `requiredAtMonthStart = computeRequiredMonthly(remainingAtMonthStart, monthsRemaining(today, goal.targetDate))`.
  - `netDepositedInMonth = sum(DEPOSIT in month) - sum(WITHDRAW in month)`.
  - Trả `Math.max(0, requiredAtMonthStart - Math.max(0, netDepositedInMonth))` (**AC6 / G4**).
- `computeGoalsFundImpact(goals: readonly SavingsGoal[], contributions: readonly GoalContribution[], month: string, today: string): { netContributionInMonth: number; reserveRemaining: number; totalFundImpact: number; reservedGoalCount: number }`
  - `netContributionInMonth`: tổng `(DEPOSIT - WITHDRAW)` của các `contributions` (`deletedAt === null`) có `date` trong `month` (có thể âm khi rút số tiền đã góp từ tháng trước hoặc khi huỷ mục tiêu — giúp hoàn trả vào quỹ chi tiêu tháng **AC4, AC7**!).
  - `reserveRemaining`: tổng `computeMonthlyGoalReserveRemaining(...)` trên mọi mục tiêu `ACTIVE` có `reserveMonthly = true` & `targetDate !== null`.
  - `totalFundImpact = netContributionInMonth + reserveRemaining` — truyền cộng vào tham số `reservedAmount` của `computeDailyAllowance` & `budgetPreview` → **không bao giờ trừ đúp** khi góp dần trong tháng (**G4 / AC6**), góp không `reserveMonthly` vẫn trừ quỹ (`BR-63` / **AC3**), rút/huỷ trả tiền lại vào quỹ (**AC4, AC7**)!

### 3.2 `src/storage/goals.ts`
- `export class GoalStorageError extends Error { constructor(public readonly code: 'ERR_GOAL_INVALID' | 'ERR_GOAL_NOT_FOUND' | 'ERR_GOAL_OVERWITHDRAW' | 'ERR_GOAL_CANCELLED', message?: string) ... }`
- Dùng lazy `require('expo-crypto')` (giống `src/storage/recurring.ts`) để không kéo native module vào các test màn hình cũ không mock `expo-crypto`!
- `createGoal(input, today, now?, newId?)`: validate `name` (1–40 sau trim), `targetAmount` (`10_000..999_999_999`), `targetDate` (nếu có phải là `YYYY-MM-DD` hợp lệ và `> today` – **AC1**). `reserveMonthly` chỉ bật khi có `targetDate` (nếu `targetDate === null` ép `false`).
- `updateGoal(id, patch, today, now?)`: không cho sửa mục tiêu `CANCELLED`; nếu đổi `targetAmount` kiểm lại trạng thái `ACTIVE ↔ ACHIEVED` (không chúc mừng lại nếu trong 30 ngày).
- `getGoal(id)`, `listGoals()` (lọc `deleted_at IS NULL`), `listGoalContributions(goalId?)` (lọc `deleted_at IS NULL`, sắp xếp `date DESC, created_at DESC`).
- `contributeToGoal(input: { goalId: string; amount: number; direction: GoalContributionDirection; date: string; note?: string }, now?, newId?): Promise<{ goal: SavingsGoal; contribution: GoalContribution; celebrated: boolean }>`:
  - Chạy nguyên tử trong `withTransactionAsync`.
  - Kiểm `goal` tồn tại và `status !== 'CANCELLED'`, `amount` là số nguyên `1..999_999_999`.
  - Nếu `direction === 'WITHDRAW'` và `amount > currentSaved`: ném `GoalStorageError('ERR_GOAL_OVERWITHDRAW', 'Mục tiêu chỉ có ' + formatMoney(currentSaved))` (**AC5, G3**).
  - Chèn `GoalContribution`.
  - Tính `nextSaved`:
    - Nếu `nextSaved >= goal.targetAmount`: chuyển `status = 'ACHIEVED'`; kiểm `shouldCelebrateAchievement(goal.lastCelebratedAt, nowIso)` → nếu `true`, cập nhật `lastCelebratedAt = nowIso` và trả `celebrated: true`, ngược lại `celebrated: false` (**AC3, AC4, BR-124**).
    - Nếu `nextSaved < goal.targetAmount` và `goal.status === 'ACHIEVED'`: tự chuyển về `status = 'ACTIVE'` (**EC-21, AC4**).
- `cancelGoal(id: string, today: string, now?, newId?): Promise<{ goal: SavingsGoal; refundAmount: number }>`:
  - Nguyên tử trong `withTransactionAsync` (**AC7**): nếu `currentSaved > 0` chèn 1 `GoalContribution (WITHDRAW, amount = currentSaved, date = today, note = 'Hoàn trả khi huỷ mục tiêu')`, cập nhật `status = 'CANCELLED'`, `reserve_monthly = 0`.

---

## 4. Hợp đồng Giao diện (FE Builder) — bám nguyên văn `GoalListScreen.md`

- **Routes:**
  - `src/app/goals/index.tsx` → `GoalListScreen`
  - `src/app/goals/form.tsx` → `GoalFormScreen` (nhận `params.id?`)
  - `src/app/goals/[id].tsx` → `GoalDetailScreen`
  - `src/app/_layout.tsx`: thêm `<Stack.Screen name="goals/index" />`, `<Stack.Screen name="goals/form" />`, `<Stack.Screen name="goals/[id]" />`.
- **Component mới:**
  - `src/components/StatusChip.tsx`: chip trạng thái có chữ + màu token (`"Đang thực hiện"`, `"Đã đạt"`, `"Chậm tiến độ"`, `"Đã huỷ"` — không dùng màu là tín hiệu duy nhất).
  - `src/components/GoalCard.tsx`: tên mục tiêu (`numberOfLines={1}`), `StatusChip`, `ProgressBar`, `"<đã góp> / <mục tiêu> (<percent>%)"`, `"Hạn: DD/MM/YYYY · Cần <x>/tháng"` (nếu có hạn), nhãn `"Đang dành sẵn hàng tháng"` nếu `reserveMonthly`.
  - `src/components/ContributeSheet.tsx`: `Modal` tiêu đề `"Góp vào mục tiêu"` / `"Rút từ mục tiêu"`, `"Hiện có: <số tiền>"`, `AmountInput` + `NumericKeypad`, `NoteInput` tuỳ chọn, khi rút > hiện có hiển thị lỗi `"Mục tiêu chỉ có <số tiền>"` và khoá nút xác nhận; khoá `busyRef` chống bấm đúp cùng tick.
- **Màn hình mới:**
  - `src/screens/GoalListScreen.tsx`: `TopBar` `"Mục tiêu tiết kiệm"` + `"+ Thêm"` (≥ 48×48). Trống: `EmptyState` `"Chưa có mục tiêu tiết kiệm nào"` + `"+ Tạo mục tiêu đầu tiên"`. Có mục tiêu: thẻ `"Tổng đã tiết kiệm"` + `"<n> mục tiêu đang chạy"`, chia nhóm `"Đang thực hiện"` và `"Đã hoàn thành & Đã huỷ"`.
  - `src/screens/GoalFormScreen.tsx`: `"Tạo mục tiêu mới"` / `"Sửa mục tiêu"`, tên (1–40), `AmountInput` + `NumericKeypad` (10k..999.999.999đ), chọn `targetDate` (> hôm nay qua `CalendarSheet` + nút `"Bỏ hạn"`), `ToggleRow` `"Tự trừ phần cần góp tháng này khỏi hạn mức ngày"` (hiện dự kiến cần góp/tháng BR-62), nút `"Lưu mục tiêu"`.
  - `src/screens/GoalDetailScreen.tsx`: `TopBar` tên mục tiêu + `"Sửa"`, thẻ tiến độ + trạng thái `InProgress` / `BehindSchedule` / `Achieved` (banner `"Chúc mừng! Bạn đã đạt mục tiêu này"` chỉ hiện khi `celebrated === true` sau góp!), nút `"Góp thêm"` & `"Rút bớt"` (vô hiệu khi đã góp = 0), lịch sử đóng góp, nút `"Huỷ mục tiêu"` → `ConfirmDialog` (`"Huỷ mục tiêu này?"` / `"Giữ lại"`).
- **Mở rộng màn hình hiện có (giữ 100% test cũ xanh!):**
  - `src/screens/BudgetScreen.tsx`: thêm `ListRow` `"Mục tiêu tiết kiệm"` → `router.push('/goals')` (ngay cạnh `"Khoản định kỳ"`).
  - `src/hooks/useTodayTransactions.ts` & `src/hooks/useBudgetForm.ts`: đọc best-effort (`try/catch` riêng) `listGoals()` + `listGoalContributions()` → gọi `computeGoalsFundImpact(...)`, cộng `goalImpact.totalFundImpact` vào `reservedAmount` truyền cho `computeDailyAllowance` & `budgetPreview` (khi chưa có mục tiêu/đóng góp, `totalFundImpact === 0` nên hành vi cũ giữ nguyên 100%!).
- **Ràng buộc UI:** 0 mã hex cứng, 0 emoji, mọi vùng bấm ≥ 48×48, nguyên văn chữ tiếng Việt từ `GoalListScreen.md`.

---

## 5. Tiêu chí kiểm chứng (QA & Reviewer)
- Phủ toàn bộ AC1–AC7 & G1–G4 (`US11`), `BR-60–BR-63`, `BR-124`, `EC-21`.
- `npm run typecheck` = 0 lỗi, `TZ=Asia/Ho_Chi_Minh npm run test` = 100% PASS, 0 hex/emoji, `EXPO_OFFLINE=1 npx expo export --platform android` PASS.
