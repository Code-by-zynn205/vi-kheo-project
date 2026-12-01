# US11 Mục tiêu tiết kiệm – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, budget-logic (mục 4.1, 4.2, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.3, 6) · **Trạng thái:** Nháp – **thực thi ở Sprint 6 khi US09b `Done`** (hàng đợi mục 2a, dòng 17) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**Goal:** Cho phép sinh viên tạo mục tiêu tiết kiệm, góp/rút tiền, xem tiến độ/chậm tiến độ, chúc mừng 1 lần/30 ngày và tuỳ chọn trừ phần cần góp tháng vào hạn mức ngày.

**Architecture:** Migration `savings_goals` + `goal_contributions` + hàm thuần `src/logic/savingsGoal.ts` + `src/storage/goals.ts` + tích hợp `reservedAmount` + `GoalListScreen`/`GoalFormScreen`/`GoalDetailScreen`/`ContributeSheet`.

**Tech Stack:** Expo SDK 58 + TypeScript, Expo Router, `expo-sqlite`, Jest 30 + `jest-expo`.

**Spec:** docs/plans/specs/2026-12-01-US11-savings-goals-design.md
**PRD:** docs/requirements/US11-savings-goals.md
**Skill nhóm áp dụng:** tech-decision (mục 6), budget-logic (mục 4.1, 4.2, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.2, 4.3, 6), product-requirements (mục 6)

## Global Constraints

- Theo chuẩn `AGENTS.md` mục 4, `CONTRIBUTING.md`, mục 6 các skill nhóm: số nguyên VND, hàm thuần nhận `today`, làm tròn lên 1.000đ cho riêng `requiredMonthly` (BR-62), 0 mã hex cứng, tiếng Việt có dấu không emoji, nhánh `feature/US11-savings-goals`.

## Review Focus

1. Rút vượt số đã góp trả `ERR_GOAL_OVERWITHDRAW` ở cả lớp logic lẫn kiểm tra nguyên tử trong SQLite – Task 1 & 2.
2. Đạt mục tiêu → rút → đạt lại trong 30 ngày không chúc mừng lại (BR-124); trạng thái quay về `ACTIVE` khi rút (EC-21) – Task 1 & 2.
3. Góp mục tiêu khi bật `reserveMonthly` không bị trừ 2 lần khỏi hạn mức ngày – Task 1 & 2.
4. Tiền góp mục tiêu không bị tính nhầm vào biểu đồ chi tiêu `ReportScreen` – Task 2.

---

### Task 1: Hàm thuần `src/logic/savingsGoal.ts` [budget-logic §6]
- **Files:** Create `src/logic/savingsGoal.ts`, `__tests__/savingsGoal-test.ts`.
- **Steps:** TDD cho G1–G4 (`computeGoalProgress`, `requiredMonthly` làm tròn lên 1.000đ, `shouldCelebrateGoal` 30 ngày, `computeGoalMonthlyReserve`, `isBehindSchedule`). Commit `feat(US11): add savings goal pure calculations (BR-60..63, BR-124)`.

### Task 2: Migration SQLite & `src/storage/goals.ts` + nối `computeDailyAllowance` & `backup.ts` [budget-logic §4.1]
- **Files:** Modify `src/storage/migrations.ts`, `src/logic/dailyAllowance.ts`, `src/logic/backup.ts`; Create `src/storage/goals.ts`, `__tests__/storage-goals-test.ts`.
- **Steps:** Migration `savings_goals` + `goal_contributions`; viết `createGoal`, `updateGoal`, `contributeToGoal`, `withdrawFromGoal` (chặn `ERR_GOAL_OVERWITHDRAW`), `cancelGoal` (trong `withTransactionAsync`); kiểm rollback trigger & backup round-trip. Commit `feat(US11): add savings_goals SQLite schema and atomic contribution storage`.

### Task 3: UI nhóm M10 (`GoalCard`, `StatusChip`, 3 màn + `ContributeSheet`) & QA [frontend-ui §4.3, design-system §4.3, §6]
- **Files:** Create `src/components/StatusChip.tsx`, `src/components/GoalCard.tsx`, `src/components/ContributeSheet.tsx`, `src/screens/GoalListScreen.tsx`, `src/screens/GoalFormScreen.tsx`, `src/screens/GoalDetailScreen.tsx`, `src/app/goals/*.tsx`; Modify `src/screens/BudgetScreen.tsx`, `src/hooks/useTodayTransactions.ts`, `src/app/_layout.tsx`; Test `__tests__/us11-screen-qa-test.jsx`.
- **Steps:** Dựng đủ 10 trạng thái M10 theo `GoalListScreen.md`, viết QA screen tests phủ AC1–AC7 & Review Focus 1–4, chạy đủ cổng kiểm tra và mở PR `feature/US11-savings-goals`.
