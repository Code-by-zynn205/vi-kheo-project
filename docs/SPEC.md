# Feature Spec: US02 – Ngân sách tháng

> **Giai đoạn:** 4 – Vibe Code · **Skill:** tech-decision, budget-logic, design-system, frontend-ui, writing-plans · **Trạng thái:** Đã duyệt triển khai (chủ dự án duyệt Đợt 2 ngày 30/11/2026; áp dụng đề xuất Q2, Q3 và `source = MANUAL` khi sửa số gợi ý) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 30/11/2026

- **Source PRD:** `docs/requirements/US02-monthly-budget.md`
- **Technical Spec & Plan:** `docs/plans/specs/2026-11-26-US02-monthly-budget-design.md`, `docs/plans/2026-11-26-US02-monthly-budget.md`
- **Screen Specs:** `docs/design/screens/BudgetScreen.md`, `docs/design/screens/OnboardingBudgetScreen.md`, `docs/design/screens/HomeScreen.md` (trạng thái `NO_BUDGET`)
- **Target PR Branch:** `feature/US02-monthly-budget` (chỉ `Coordinator & PR Lead` tích hợp và mở PR; không commit/merge trực tiếp vào `main`)
- **Execution Order:** Tuần tự — Phase 1: `BE & Ops Builder` (`feat/be-us02`) → `Coordinator & PR Lead` review chéo → Phase 2: `FE Builder` (`feat/fe-us02` nối trực tiếp trên `feat/be-us02`) → Phase 3: `QA & Reviewer` (`test/us02`) → Phase 4: `Coordinator & PR Lead` mở PR.

---

## 1. Scope & Out of Scope

### In Scope (US02 — AC1 đến AC12)
- Hàm thuần `computeDayLimit` (`src/logic/dailyAllowance.ts`, dùng lại ở US03) phủ **TC1, TC3, TC5, TC6, TC7, TC8, TC9, TC11**.
- Lớp lưu trữ `src/storage/budgets.ts`: `getBudget(month)`, `setBudget(b)` (ghi đè cùng tháng — BR-20), `getPreviousBudget(month)` (chỉ tháng liền trước — BR-22).
- Hàm thuần `src/logic/budgetForm.ts`: `budgetSource(saved, suggested, usedSuggestion)` và `budgetPreview({ amount, transactions, today })`.
- `BudgetScreen` (`/budget`, tab `Ngân sách`, bỏ `href: null` của tab `budget`): tiêu đề `"Ngân sách tháng <mm/yyyy>"`, thẻ gợi ý tháng trước (`"Tháng trước bạn đặt <số tiền>"` + nút `"Dùng lại số này"` chỉ điền chưa lưu), khung xem trước, lỗi vượt mức `"Ngân sách tối đa 99.999.999đ"`, cảnh báo không chặn `"Ngân sách thấp hơn số bạn đã chi tháng này (<số tiền>)"`, nút `"Cập nhật ngân sách"`, `Snackbar` `"Đã cập nhật ngân sách"`, nhận param `from=home` → `router.back()` sau khi lưu (mở từ tab thì ở lại).
- `OnboardingBudgetScreen` (`/onboarding-budget`): dựng màn và route theo `OnboardingBudgetScreen.md`; `"Bắt đầu dùng"` lưu ngân sách + `onboardingDoneAt` → Home; `"Để sau"` chỉ lưu `onboardingDoneAt` → Home (`NO_BUDGET`).
- `DailyAllowanceCard` (`src/components/DailyAllowanceCard.tsx`) với **duy nhất trạng thái `NO_BUDGET`** (TC10): hiện trên `HomeScreen` khi tháng hiện tại chưa có ngân sách (`"Đặt ngân sách để biết hôm nay được tiêu bao nhiêu"` + nút `"Đặt ngân sách tháng"` → `/budget?from=home`, ẩn thanh ngân sách).

### Out of Scope (CẤM đưa vào US02)
- **KHÔNG** triển khai các trạng thái `SAFE`, `WARNING`, `OVER`, `OUT_OF_BUDGET` hay `ProgressBar` trên `DailyAllowanceCard` (US03).
- **KHÔNG** làm `OnboardingScreen` 3 trang hay nối luồng Splash → Onboarding (US03).
- **KHÔNG** hiện tab `Báo cáo` (giữ `href: null`), **KHÔNG** hiện icon cài đặt (US19 làm ở nhánh riêng), **KHÔNG** hiện `"Xem các ngày trước"` (US08), **KHÔNG** thêm công tắc `Chi | Thu` (US07).
- **KHÔNG** phân bổ ngân sách theo danh mục, không đặt ngân sách cho tháng tương lai hoặc quá khứ.

---

## 2. Owned Paths (Chống Merge Conflict)

| Bot | Nhánh | Owned Paths |
| :--- | :--- | :--- |
| **BE & Ops Builder** (`codex`) | `feat/be-us02` (từ `feature/US02-monthly-budget`) | `src/logic/dailyAllowance.ts`, `src/logic/budgetForm.ts`, `src/storage/budgets.ts`, `src/utils/date.ts` (nếu thêm helper `previousMonth` / `formatMonthYear` thuần), và TDD unit tests: `__tests__/dailyAllowance-dayLimit-test.ts`, `__tests__/storage-budgets-test.ts`, `__tests__/budgetForm-test.ts` |
| **FE Builder** (`claude`) | `feat/fe-us02` (từ commit đã duyệt của `feat/be-us02`) | `src/components/DailyAllowanceCard.tsx`, `src/screens/BudgetScreen.tsx`, `src/screens/OnboardingBudgetScreen.tsx`, `src/screens/HomeScreen.tsx`, `src/hooks/useTodayTransactions.ts`, `src/hooks/useBudgetForm.ts` (nếu tách hook), `src/app/(tabs)/_layout.tsx`, `src/app/(tabs)/budget.tsx`, `src/app/onboarding-budget.tsx`, `src/app/_layout.tsx` (đăng ký route `onboarding-budget`) |
| **QA & Reviewer** (`codex`) | `test/us02` (từ commit đã duyệt của `feat/fe-us02`) | `__tests__/**` (chỉ thêm/sửa test QA; **CẤM** sửa bất kỳ file nào trong `src/**` hay `package.json`) |

---

## 3. Data, Storage & Logic Contracts (Source of Truth)

### 3.1 `src/logic/dailyAllowance.ts` (US02 viết, US03 dùng lại)

```ts
export interface DayLimitInput {
  budget: number; // integer VND >= 0
  incomeThisMonth: number; // integer VND >= 0
  spentBeforeToday: number; // integer VND >= 0 (chi từ ngày 1 đến d-1)
  today: string; // 'YYYY-MM-DD'
}

export interface DayLimitResult {
  fundAtStartOfDay: number; // budget + incomeThisMonth - spentBeforeToday (có thể âm)
  daysLeft: number; // daysInMonth(monthOf(today)) - day + 1 (>= 1)
  dayLimit: number; // max(0, Math.floor(fundAtStartOfDay / daysLeft / 1000) * 1000)
}

export function computeDayLimit(input: DayLimitInput): DayLimitResult;
```

- Công thức đúng `budget-logic` §4.2:
  - `fundAtStartOfDay = budget + incomeThisMonth - spentBeforeToday`
  - `daysLeft = daysInMonth(monthOf(today)) - Number(today.slice(8, 10)) + 1`
  - Nếu `fundAtStartOfDay <= 0` → `dayLimit = 0`; ngược lại `dayLimit = Math.floor(Math.floor(fundAtStartOfDay / daysLeft) / 1000) * 1000` (luôn số nguyên VND, không âm, không làm tròn lên).
- Phải pass đầy đủ **TC1, TC3, TC5, TC6, TC7, TC8, TC9, TC11** (mã `TC<số>` ghi trong tên test).

### 3.2 `src/storage/budgets.ts`

```ts
import type { MonthlyBudget } from '@/types';

export function getBudget(month: string): Promise<MonthlyBudget | null>;
export function setBudget(budget: MonthlyBudget): Promise<void>;
export function saveOnboardingBudget(budget: MonthlyBudget, onboardingDoneAt: string): Promise<void>;
export function getPreviousBudget(month: string): Promise<MonthlyBudget | null>;
```

- `setBudget`: kiểm tra `Number.isInteger(budget.amount)` (ném `RangeError` nếu không phải số nguyên), `INSERT INTO monthly_budgets (month, amount, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(month) DO UPDATE SET amount = excluded.amount, source = excluded.source, updated_at = excluded.updated_at` (BR-20: mỗi tháng tối đa 1 dòng; bảng `monthly_budgets` đã có `CHECK (amount BETWEEN 1 AND 99999999)` từ migration v1 — **không cần migration mới**!).
- `getPreviousBudget(month: string)`: tính chính xác tháng liền trước (`'2026-12'` → `'2026-11'`, `'2027-01'` → `'2026-12'`), rồi gọi `getBudget(prevMonth)` — tuyệt đối **không** lùi về tháng trước nữa (Review Focus #3).

### 3.3 `src/logic/budgetForm.ts`

```ts
import type { BudgetSource, MonthlyBudget, Transaction } from '@/types';

export interface BudgetPreviewInput {
  amount: number;
  transactions: readonly Transaction[]; // giao dịch tháng hiện tại (chưa xoá hoặc lẫn đã xoá -> hàm tự bỏ deletedAt !== null)
  today: string; // 'YYYY-MM-DD'
}

export interface BudgetPreviewResult {
  dayLimit: number;
  spentThisMonth: number; // tổng chi toàn tháng tính cả hôm nay
  daysLeft: number;
}

export function budgetSource(
  saved: number,
  suggested: number | null,
  usedSuggestion: boolean,
): BudgetSource;

export function budgetPreview(input: BudgetPreviewInput): BudgetPreviewResult;

export function createMonthlyBudget(
  input: { amount: number; source: BudgetSource },
  now: Date,
): MonthlyBudget;
```

- `budgetSource`: trả `'COPIED_FROM_PREVIOUS'` khi `usedSuggestion && suggested !== null && saved === suggested`; còn lại `'MANUAL'` (Review Focus #4).
- `budgetPreview`: tách chi từ ngày `01` đến hôm qua (`addDays(today, -1)` nếu ngày > 1, còn ngày 1 thì `0`) để truyền vào `computeDayLimit` cùng `incomeThisMonth = sumByType(transactions, 'INCOME', monthStart, monthEnd)`; `spentThisMonth = sumByType(transactions, 'EXPENSE', monthStart, monthEnd)`.
- `createMonthlyBudget`: lấy `month = monthOf(toLocalDate(now))` **tại thời điểm bấm lưu** (Review Focus #2), `createdAt = updatedAt = now.toISOString()`.

### 3.4 UI & Routes Contracts (`FE Builder`)

- **Tab `Ngân sách`:** bỏ `href: null` cho `budget` trong `src/app/(tabs)/_layout.tsx`, giữ `report` với `href: null`. Tạo `src/app/(tabs)/budget.tsx` (nhận param `from?: string`) và `src/app/onboarding-budget.tsx` (đăng ký trong `src/app/_layout.tsx`).
- **`BudgetScreen` (`BudgetScreen.md`):**
  - Tiêu đề: `"Ngân sách tháng <mm/yyyy>"` (tính từ `today` qua `useToday()`).
  - Thẻ gợi ý (chỉ khi tháng này chưa có ngân sách và `previousBudget` tồn tại): `"Tháng trước bạn đặt <số tiền>"` + nút `"Dùng lại số này"` (chỉ điền vào ô, set `usedSuggestion = true`, **KHÔNG lưu**).
  - Ô số tiền (`AmountInput`) + `NumericKeypad` dùng lại `applyAmountKey` (US01): vượt `99.999.999` hiện dòng lỗi `"Ngân sách tối đa 99.999.999đ"` 3 giây; `amount === 0` thì nút `"Cập nhật ngân sách"` vô hiệu.
  - Khung xem trước nền `colors.primaryLight`: `"Từ hôm nay đến hết tháng, mỗi ngày bạn được tiêu khoảng <số tiền>."` + dòng phụ `"Đã chi tháng này: <số tiền> · Còn <n> ngày"`.
  - Cảnh báo khi `amount > 0 && amount < preview.spentThisMonth` (**không chặn lưu**): chữ `colors.warningText`: `"Ngân sách thấp hơn số bạn đã chi tháng này (<số tiền>)"`.
  - Bấm `"Cập nhật ngân sách"`: khoá nút chống bấm 2 lần → `createMonthlyBudget({ amount, source }, new Date())` (lấy `new Date()` lúc bấm, Review Focus #2) → `await setBudget(b)` → nếu `from === 'home'` quay về Home (kèm `budgetSaved=1` để Home hiện `Snackbar` `"Đã cập nhật ngân sách"` hoặc hiện `Snackbar` và quay về sạch); nếu mở từ tab thì ở lại và hiện `Snackbar` `"Đã cập nhật ngân sách"`. Lỗi lưu hiện `Snackbar` `"Chưa lưu được. Thử lại."`.
  - Trạng thái lỗi đọc dữ liệu: `EmptyState` `"Không tải được dữ liệu. Thử mở lại app."` + nút `"Thử lại"`.
- **`OnboardingBudgetScreen` (`OnboardingBudgetScreen.md`):**
  - Câu hỏi: `"Tháng này bạn có bao nhiêu để chi tiêu?"`; câu phụ: `"Gồm tiền nhà gửi và tiền làm thêm. Sửa được bất cứ lúc nào."`; nhãn ô: `"Ngân sách tháng <mm/yyyy>"`.
  - Ô trống (`amount === 0`): ẩn thẻ xem trước, nút `"Bắt đầu dùng"` vô hiệu.
  - `amount > 0`: hiện thẻ xem trước nền `colors.primaryLight` (`"Từ hôm nay, mỗi ngày bạn được tiêu khoảng"` + `formatMoney(preview.dayLimit)` màu `colors.primary`), bật `"Bắt đầu dùng"`.
  - Lỗi vượt mức: `"Ngân sách tối đa 99.999.999đ"` (3 giây).
  - Bấm `"Bắt đầu dùng"` → `setBudget(createMonthlyBudget({ amount, source: 'MANUAL' }, new Date()))` + `updateSettings({ onboardingDoneAt: new Date().toISOString() })` → chuyển sang `/` (`HomeScreen`).
  - Bấm `"Để sau"` → không lưu ngân sách, chỉ `updateSettings({ onboardingDoneAt: new Date().toISOString() })` → chuyển sang `/` (`HomeScreen`, trạng thái `NO_BUDGET`).
- **`DailyAllowanceCard` & `HomeScreen`:**
  - `src/components/DailyAllowanceCard.tsx` dựng trạng thái `NO_BUDGET` (nền `colors.primaryLight`, bo góc 16): câu `"Đặt ngân sách để biết hôm nay được tiêu bao nhiêu"` + nút `"Đặt ngân sách tháng"` → `/budget?from=home`; **ẩn `ProgressBar`**.
  - `useTodayTransactions` đọc thêm `getBudget(monthOf(today))` cùng `date` guard (giữ nguyên sửa lỗi B1 AC15/EC-02 từ US01!); khi `status === 'ok'` và `budget === null`, `HomeScreen` hiện `DailyAllowanceCard` (`NO_BUDGET`); khi `budget !== null`, ở US02 chưa hiện thẻ `SAFE/WARNING/OVER/OUT_OF_BUDGET` (để US03).

---

## 4. Acceptance Criteria & Verification Gates

- [ ] **AC1–AC12** (`docs/requirements/US02-monthly-budget.md`) & **TC1, TC3, TC5, TC6, TC7, TC8, TC9, TC10, TC11**.
- [ ] **Review Focus #1–#5** trong `docs/plans/2026-11-26-US02-monthly-budget.md`.
- [ ] `npm run typecheck` → 0 lỗi; `TZ=Asia/Ho_Chi_Minh npm run test` → 100% pass (không làm hỏng 92 test US01).
- [ ] `grep -rnE "#[0-9A-Fa-f]{6}" src/screens src/components` → rỗng.
- [ ] `EXPO_OFFLINE=1 npx expo export --platform android --output-dir dist` → pass.
- [ ] Commits đúng Conventional Commits kèm `Skill:` và `Agent:`.
