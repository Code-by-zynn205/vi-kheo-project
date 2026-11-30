# US09b Dành sẵn khoản cố định trong hạn mức ngày – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, budget-logic (mục 4.2, 4.4), frontend-ui (mục 4.3) · **Trạng thái:** Nháp – **thực thi ở Sprint 5 khi US02, US03, US09a `Done`** (hàng đợi mục 2a, dòng 15) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cho phép bật chế độ dành sẵn tiền cho các khoản cố định (tiền trọ, điện nước) trên `BudgetScreen` để hạn mức mỗi ngày tính theo công thức 10.2 mà không bị hụt cuối tháng.

**Architecture:** Migration thêm `reserve_fixed_costs` trên `monthly_budgets` + hàm thuần `computeReservedFixedCosts` + tham số `reservedAmount = 0` trong `computeDailyAllowance` + `ToggleRow` trên `BudgetScreen`.

**Tech Stack:** Expo SDK 58 + TypeScript, `expo-sqlite`, Jest 30 + `jest-expo`.

**Spec:** docs/plans/specs/2026-12-01-US09b-reserve-fixed-costs-design.md
**PRD:** docs/requirements/US09b-reserve-fixed-costs.md
**Skill nhóm áp dụng:** tech-decision (mục 6), budget-logic (mục 4.2, 4.4, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.3, 6), product-requirements (mục 6)

## Global Constraints

- Theo chuẩn `AGENTS.md` mục 4, `CONTRIBUTING.md`, mục 6 các skill nhóm: cập nhật `.agents/skills/budget-logic/SKILL.md` và chạy `scripts/sync-skills.sh`, giữ nguyên 100% `TC1`–`TC17`, nhánh `feature/US09b-reserve-fixed-costs`.

## Review Focus

1. Kiểm chứng kỹ kịch bản **TC22** (đúng ngày 05/11 xác nhận đóng tiền trọ): không bị trừ 2 lần và hạn mức ngày 06/11 giữ ổn định – Task 1.
2. Khi `reserveFixedCosts = false` kết quả giống hệt R1 (`TC23`) – Task 1.
3. Quy tắc `INCOME` hoặc `PAUSED`/`ENDED` hoặc kỳ `SKIPPED` không bao giờ bị trừ vào `Dành sẵn` – Task 1.

---

### Task 1: `computeReservedFixedCosts` + mở rộng `computeDailyAllowance` (TC21–TC23) & đồng bộ skill [budget-logic §4.2, §4.4]

**AC trong PRD:** AC1 – AC5, AC7

**Files:**
- Create: `src/logic/reservedFixedCosts.ts`
- Modify: `src/logic/dailyAllowance.ts`, `.agents/skills/budget-logic/SKILL.md` (chạy `scripts/sync-skills.sh`)
- Test: `__tests__/reservedFixedCosts-test.ts`, `__tests__/dailyAllowance-test.ts`

- [ ] **Step 1:** Viết test fail TC21, TC22, TC23, kỳ `SKIPPED`, `INCOME`, `PAUSED`, và trường hợp tổng dành sẵn > quỹ còn lại (`OUT_OF_BUDGET`).
- [ ] **Step 2:** Viết `computeReservedFixedCosts` và thêm `reservedAmount = 0` vào `computeDailyAllowance`; cập nhật skill và sync.
- [ ] **Step 3:** Chạy `npm run test` & `scripts/sync-skills.sh --check` → PASS; commit `feat(US09b): support reserved fixed costs in daily allowance (TC21-TC23)`.

### Task 2: Migration `reserve_fixed_costs` + UI `BudgetScreen` & `HomeScreen` + QA [frontend-ui §4.3, design-system §6]

**AC trong PRD:** AC1 – AC6
**Đặc tả:** `RecurringListScreen.md` §1.4

**Files:**
- Modify: `src/storage/migrations.ts`, `src/storage/budgets.ts`, `src/types.ts`, `src/screens/BudgetScreen.tsx`, `src/hooks/useTodayTransactions.ts`, `src/components/DailyAllowanceCard.tsx`
- Test: `__tests__/us09b-screen-qa-test.jsx`

- [ ] **Step 1:** Migration thêm cột `reserve_fixed_costs` trên `monthly_budgets` và đọc/ghi trong `src/storage/budgets.ts`.
- [ ] **Step 2:** Thêm `ToggleRow` `"Dành sẵn cho khoản cố định tháng này"` + dòng tóm tắt trên `BudgetScreen` và cập nhật tính toán trong `useTodayTransactions` / `DailyAllowanceCard`.
- [ ] **Step 3:** Viết `__tests__/us09b-screen-qa-test.jsx`, chạy toàn bộ bộ kiểm tra và mở PR `feature/US09b-reserve-fixed-costs`.
