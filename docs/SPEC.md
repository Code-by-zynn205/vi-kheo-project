# Feature Spec: US03 – Hôm nay còn được tiêu (và Onboarding 3 trang)

> **Giai đoạn:** 4 – Vibe Code · **Skill:** tech-decision, budget-logic, design-system, frontend-ui, writing-plans · **Trạng thái:** Đã duyệt triển khai (chủ dự án duyệt Đợt 3 ngày 01/12/2026; áp dụng công thức nguyên văn `budget-logic` §4.2, Q19 đề xuất cho thanh %, đặc tả `HomeScreen.md` cho `OUT_OF_BUDGET`) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

- **Source PRD:** `docs/requirements/US03-daily-allowance.md`
- **Technical Spec & Plan:** `docs/plans/specs/2026-11-26-US03-daily-allowance-design.md`, `docs/plans/2026-11-26-US03-daily-allowance.md`
- **Screen Specs:** `docs/design/screens/HomeScreen.md` (`DailyAllowanceCard`, `ProgressBar`), `docs/design/screens/OnboardingScreen.md`
- **Target PR Branch:** `feature/US03-daily-allowance` (chỉ `Coordinator & PR Lead` tích hợp và mở PR; không commit/merge trực tiếp vào `main`)
- **Execution Order:** Tuần tự — Phase 1: `BE & Ops Builder` (`feat/be-us03`) → `Coordinator & PR Lead` review chéo → Phase 2: `FE Builder` (`feat/fe-us03` nối trực tiếp trên `feat/be-us03`) → Phase 3: `QA & Reviewer` (`test/us03`) → Phase 4: `Coordinator & PR Lead` mở PR.

---

## 1. Scope & Out of Scope

### In Scope (US03 — AC1 đến AC12)
- Mở rộng `src/logic/dailyAllowance.ts`: thêm `computeDailyAllowance` (dùng lại `computeDayLimit` từ US02 và `sumByType` từ US01, phủ **TC1–TC11** + Review Focus #1–#3) và `computeMonthUsage` (phủ Q19 đề xuất + Review Focus #4).
- Hàm thuần `src/logic/startRoute.ts`: `startRoute(settings)` trả `'/onboarding'` khi `onboardingDoneAt === null`, trả `'/(tabs)'` khi đã có giá trị (BR-120).
- Component `src/components/ProgressBar.tsx` (thanh tiến độ % ngân sách tháng) và `src/components/ProgressDots.tsx` (3 chấm bước onboarding).
- Mở rộng `src/components/DailyAllowanceCard.tsx` đủ cả **5 trạng thái**: `NO_BUDGET` (từ US02), `SAFE`, `WARNING`, `OVER`, `OUT_OF_BUDGET` kèm `ProgressBar` và dòng `"Ngân sách tháng đã dùng <x>% (<đã dùng> / <ngân sách>)"`.
- Mở rộng `src/hooks/useTodayTransactions.ts` & `src/screens/HomeScreen.tsx`: đọc giao dịch tháng hiện tại (`monthStart..monthEnd`) + ngân sách tháng để tính `computeDailyAllowance` và `computeMonthUsage`, giữ nguyên danh sách `"Chi tiêu hôm nay"` chỉ lọc ngày `today` và giữ nguyên bảo vệ `date` + `requestId` (B1 US01).
- `OnboardingScreen` (`/onboarding`, 3 trang vuốt bằng `FlatList` ngang `pagingEnabled` + `ProgressDots` + 3 icon vẽ thuần View không emoji) và nối từ `SplashScreen` / `src/app/_layout.tsx` qua `startRoute(settings)`: `"Bỏ qua"` → ghi `onboardingDoneAt` → Home `NO_BUDGET`; `"Bắt đầu"` (trang 3) → `/onboarding-budget` (US02).

### Out of Scope (CẤM đưa vào US03)
- **KHÔNG** bật công tắc `Chi | Thu` trên `AddExpenseScreen` (US07 — sau US03).
- **KHÔNG** thêm tab `Báo cáo` (giữ `href: null`, US04), không thêm `"Xem các ngày trước"` (US08), không thêm sửa/xoá giao dịch (US06), không xin quyền thông báo trên Onboarding (US05).
- **KHÔNG** cài thêm thư viện carousel hay icon ngoài danh sách được phép trong `docs/architecture/technical-design.md` mục 6.
- **KHÔNG** lưu hạn mức ngày hay số dư vào SQLite — luôn tính lại từ giao dịch (BR-06).

---

## 2. Owned Paths (Chống Merge Conflict)

| Bot | Nhánh | Owned Paths |
| :--- | :--- | :--- |
| **BE & Ops Builder** (`codex`/`claude`) | `feat/be-us03` (từ `feature/US03-daily-allowance`) | `src/logic/dailyAllowance.ts`, `src/logic/startRoute.ts`, và TDD tests: `__tests__/dailyAllowance-test.ts`, `__tests__/startRoute-test.ts` |
| **FE Builder** (`claude`) | `feat/fe-us03` (từ commit đã duyệt của `feat/be-us03`) | `src/components/ProgressBar.tsx`, `src/components/ProgressDots.tsx`, `src/components/DailyAllowanceCard.tsx`, `src/components/Icon.tsx`, `src/hooks/useTodayTransactions.ts`, `src/hooks/useAppBootstrap.ts`, `src/hooks/BootstrapContext.ts`, `src/screens/HomeScreen.tsx`, `src/screens/OnboardingScreen.tsx`, `src/app/onboarding.tsx`, `src/app/_layout.tsx` |
| **QA & Reviewer** (`codex`) | `test/us03` (từ commit đã duyệt của `feat/fe-us03`) | `__tests__/**` (cập nhật mock test cũ nếu contract `useAppBootstrap` / `useTodayTransactions` thay đổi + viết bộ test QA US03; **CẤM** sửa bất kỳ file nào trong `src/**` hay `package.json`) |

---

## 3. Data & Pure Logic Contracts (Source of Truth)

### 3.1 `src/logic/dailyAllowance.ts` (giữ nguyên `computeDayLimit` từ US02, bổ sung thêm)

```ts
import type { MonthlyBudget, Transaction } from '@/types';

export type DailyAllowanceStatus =
  | 'SAFE'
  | 'WARNING'
  | 'OVER'
  | 'OUT_OF_BUDGET'
  | 'NO_BUDGET';

export interface DailyAllowanceInput {
  budget: MonthlyBudget | null;
  transactions: readonly Transaction[];
  today: string; // 'YYYY-MM-DD'
}

export interface DailyAllowance {
  status: DailyAllowanceStatus;
  dayLimit: number | null; // null với NO_BUDGET và OUT_OF_BUDGET
  remainingToday: number | null; // null với NO_BUDGET; 0 với OUT_OF_BUDGET; âm với OVER
  overBy: number; // > 0 chỉ khi status === 'OVER', ngược lại 0
}

export interface MonthUsageInput {
  budget: number; // integer VND
  incomeThisMonth: number; // integer VND >= 0
  spentThisMonth: number; // integer VND >= 0
}

export interface MonthUsage {
  percent: number; // Math.round(used * 100 / base); 0 nếu base <= 0 (không chia cho 0)
  used: number; // spentThisMonth
  base: number; // budget + incomeThisMonth
}

export function computeDailyAllowance(input: DailyAllowanceInput): DailyAllowance;
export function computeMonthUsage(input: MonthUsageInput): MonthUsage;
```

- **Quy tắc bắt buộc cho `computeDailyAllowance` (nguyên văn `budget-logic` §4.2):**
  1. `budget === null` → `{ status: 'NO_BUDGET', dayLimit: null, remainingToday: null, overBy: 0 }` (`TC10`).
  2. Lọc giao dịch trong tháng của `today` (`monthStart..monthEnd`, bỏ `deletedAt !== null` qua `sumByType`):
     - `spentBeforeToday = today === monthStart ? 0 : sumByType(transactions, 'EXPENSE', monthStart, addDays(today, -1))`
     - `spentToday = sumByType(transactions, 'EXPENSE', today, today)`
     - `incomeThisMonth = sumByType(transactions, 'INCOME', monthStart, monthEnd)`
  3. Gọi `computeDayLimit({ budget: budget.amount, incomeThisMonth, spentBeforeToday, today })` → `{ fundAtStartOfDay, dayLimit }`.
  4. Nếu `fundAtStartOfDay <= 0` → `{ status: 'OUT_OF_BUDGET', dayLimit: null, remainingToday: 0, overBy: 0 }` (`TC5`).
  5. `remainingToday = dayLimit - spentToday`.
  6. Trạng thái (dùng so sánh số nguyên tránh sai số dấu phẩy động):
     - Khi `dayLimit === 0`: tỷ lệ được quy ước `= 1` (`budget-logic` §4.2, Q18 chưa duyệt) → `status = 'WARNING'`, `overBy = 0` (`TC11`).
     - Khi `dayLimit > 0`:
       - `spentToday * 10 < dayLimit * 7` (`ratio < 0.7`) → `status = 'SAFE'`, `overBy = 0` (`TC1, TC2, TC6, TC7, TC8, TC9`).
       - `spentToday <= dayLimit` (`0.7 <= ratio <= 1`) → `status = 'WARNING'`, `overBy = 0` (`TC3`, Review Focus #1 đúng 0,7 → `WARNING`, Review Focus #2 đúng 1 → `WARNING`).
       - `spentToday > dayLimit` (`ratio > 1`) → `status = 'OVER'`, `overBy = spentToday - dayLimit` (`TC4`: `remainingToday = -15000`, `overBy = 15000`).
- **Quy tắc cho `computeMonthUsage` (Q19 đề xuất + Review Focus #4):**
  - `base = budget + incomeThisMonth`, `used = spentThisMonth`.
  - `percent = base <= 0 ? 0 : Math.round((used * 100) / base)` (trên 100% vẫn giữ đúng số %, vd `120`).

### 3.2 `src/logic/startRoute.ts`

```ts
import type { Settings } from '@/types';

export type StartRoute = '/onboarding' | '/(tabs)';

export function startRoute(settings: Pick<Settings, 'onboardingDoneAt'>): StartRoute;
```

- `settings.onboardingDoneAt === null` → `'/onboarding'`; ngược lại → `'/(tabs)'` (BR-120).

### 3.3 UI & Routes Contracts (`FE Builder`)

- **`ProgressBar` (`src/components/ProgressBar.tsx`):** thanh nền `colors.border`, thanh lấp đầy giới hạn ở `0..100%` (màu `colors.primary` hoặc màu theo trạng thái: `SAFE` → `colors.success`, `WARNING` → `colors.warning`, `OVER`/`OUT_OF_BUDGET` hoặc `percent > 100` → `colors.danger`), có `accessibilityRole="progressbar"`.
- **`DailyAllowanceCard` (`src/components/DailyAllowanceCard.tsx`):** hỗ trợ cả 5 trạng thái đúng `HomeScreen.md` mục 1.2 & 2:
  - `NO_BUDGET`: `"Đặt ngân sách để biết hôm nay được tiêu bao nhiêu"` + nút `"Đặt ngân sách tháng"` (ẩn `ProgressBar`).
  - Các trạng thái còn lại có nhãn `"Hôm nay còn được tiêu"`, số Hero + dòng phụ + `ProgressBar` + `"Ngân sách tháng đã dùng <x>% (<đã dùng> / <ngân sách>)"` (nếu `percent > 100`, chữ dòng ngân sách dùng `colors.dangerText`, thanh đầy 100%):
    - `SAFE`: `formatMoney(remainingToday)` màu `colors.successText`, không dòng phụ.
    - `WARNING`: `formatMoney(remainingToday)` màu `colors.warningText`, dòng phụ `"Sắp chạm hạn mức hôm nay"`.
    - `OVER`: `formatMoney(remainingToday)` (số âm `−15.000đ`) màu `colors.dangerText`, dòng phụ `"Đã vượt " + formatMoney(overBy)`.
    - `OUT_OF_BUDGET`: `"0đ"` màu `colors.dangerText`, dòng phụ `"Đã dùng hết ngân sách tháng"`.
- **`OnboardingScreen` (`src/screens/OnboardingScreen.tsx` & `src/app/onboarding.tsx`):** đúng nguyên văn `OnboardingScreen.md` mục 1–4:
  - 3 trang trong `FlatList` ngang `pagingEnabled`:
    1. `"Ghi một khoản chi trong 5 giây"` / `"Mở app, gõ số tiền, bấm Lưu. Danh mục Ăn uống được chọn sẵn."` / icon `bolt` 80px / nút `"Tiếp tục"`
    2. `"Luôn biết hôm nay còn được tiêu bao nhiêu"` / `"Ví Khéo chia ngân sách tháng thành hạn mức mỗi ngày và tự tính lại sau mỗi khoản chi."` / icon `target` 80px / nút `"Tiếp tục"`
    3. `"Dữ liệu chỉ nằm trên điện thoại của bạn"` / `"Không đăng nhập, không quảng cáo. Gỡ app sẽ mất dữ liệu."` / icon `lock` 80px / nút `"Bắt đầu"` → `router.replace('/onboarding-budget')`
  - Nút `"Bỏ qua"` góc trên phải (`>= 48 x 48`, `colors.textSecondary`): khoá chống bấm đúp → `await updateSettings({ onboardingDoneAt: new Date().toISOString() })` → `router.replace('/')` (Home `NO_BUDGET`); lỗi lưu giữ nguyên màn + `Snackbar` `"Chưa lưu được. Thử lại."`.
  - `ProgressDots` 3 chấm, chấm trang hiện tại `colors.primary`, còn lại `colors.border`.
- **Bootstrap & `_layout.tsx`:** `useAppBootstrap` đọc thêm `getSettings()` và trả `initialRoute = startRoute(settings)`. Khi bootstrap xong và `initialRoute === '/onboarding'`, chuyển sang `/onboarding` một lần duy nhất (không chặn các điều hướng sau đó như `/onboarding-budget` → `/`!). Khi bootstrap lỗi, giữ nguyên hành vi cũ: thoát Splash vào Home hiện `EmptyState` lỗi + `"Thử lại"`.

---

## 4. Acceptance Criteria & Verification Gates

- [ ] **AC1–AC12** (`docs/requirements/US03-daily-allowance.md`) & **TC1–TC11** (`budget-logic` §4.4).
- [ ] **Review Focus #1–#5** trong `docs/plans/2026-11-26-US03-daily-allowance.md`.
- [ ] `npm run typecheck` → 0 lỗi; `TZ=Asia/Ho_Chi_Minh npm run test` → 100% pass (gồm toàn bộ 200 test US01+US02+US19 + test mới US03).
- [ ] `grep -rnE "#[0-9A-Fa-f]{6}" src/screens src/components` → rỗng.
- [ ] `EXPO_OFFLINE=1 npx expo export --platform android --output-dir dist` → pass.
- [ ] Commits đúng Conventional Commits kèm `Skill:` và `Agent:`.
