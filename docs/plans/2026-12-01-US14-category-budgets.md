# US14 Hạn mức chi theo từng danh mục – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, budget-logic (mục 4.1, 4.3, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.3, 6) · **Trạng thái:** Nháp – **thực thi ở Sprint 7 khi US02, US04, US23, US25 `Done`** (hàng đợi mục 2a, dòng 22) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**Goal:** Đặt và theo dõi hạn mức chi theo từng danh mục chi cấp 1 (cộng dồn danh mục con, cảnh báo tổng vượt ngân sách, chuyển phần dư dương `CARRY_LEFTOVER`).

**Architecture:** Migration `category_budgets` + hàm thuần `src/logic/categoryBudget.ts` + `src/storage/categoryBudgets.ts` + `CategoryBudgetRow`, `CategoryBudgetScreen`, `CategoryBudgetSheet`.

**Tech Stack:** Expo SDK 58 + TypeScript, `expo-sqlite`, Jest 30 + `jest-expo`.

**Spec:** docs/plans/specs/2026-12-01-US14-category-budgets-design.md
**PRD:** docs/requirements/US14-category-budgets.md
**Skill nhóm áp dụng:** tech-decision (mục 6), budget-logic (mục 4.1, 4.3, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.2, 4.3, 6), product-requirements (mục 6)

## Global Constraints

- Theo chuẩn `AGENTS.md` mục 4, `CONTRIBUTING.md`, mục 6 các skill nhóm; nhánh `feature/US14-category-budgets`.

## Review Focus

1. `CARRY_LEFTOVER` chỉ chuyển phần dư dương; tháng trước chi lố không trừ sang tháng sau (BR-27) – Task 1.
2. Cảnh báo `SumExceedsBudget` không chặn người dùng lưu (BR-26) – Task 3.
3. Gộp danh mục có hạn mức cộng dồn đúng và hoàn tác được trong 24h (EC-22) – Task 2.

---

### Task 1: `src/logic/categoryBudget.ts` [budget-logic §4.3, §6]
- **Files:** Create `src/logic/categoryBudget.ts`, `__tests__/categoryBudget-test.ts`.
- **Steps:** TDD cho AC2–AC5 (ngưỡng `alertAtPercent`, `CARRY_LEFTOVER` dương/âm, cộng dồn danh mục con & giao dịch chia nhỏ). Commit `feat(US14): add category budget progress and positive rollover logic`.

### Task 2: Migration `category_budgets` & storage + nối `US23` merge & `US10` backup [budget-logic §4.1]
- **Files:** Modify `src/storage/migrations.ts`, `src/storage/categories.ts`, `src/logic/backup.ts`; Create `src/storage/categoryBudgets.ts`, `__tests__/storage-categoryBudgets-test.ts`.
- **Steps:** Migration, CRUD theo `(month, category_id)`, nối EC-22 vào `mergeCategoriesAtomic`. Commit `feat(US14): add category_budgets SQLite schema and merge integration`.

### Task 3: `CategoryBudgetRow`, `CategoryBudgetScreen`, `CategoryBudgetSheet` & QA [frontend-ui §4.3, design-system §6]
- **Files:** Create `src/components/CategoryBudgetRow.tsx`, `src/components/CategoryBudgetSheet.tsx`, `src/screens/CategoryBudgetScreen.tsx`, `src/app/category-budgets.tsx`; Modify `src/screens/BudgetScreen.tsx`, `src/app/_layout.tsx`; Test `__tests__/us14-screen-qa-test.jsx`.
- **Steps:** Dựng UI theo `CategoryBudgetScreen.md`, nối sang `ReportCategoryDetailScreen`, viết QA tests phủ AC1–AC6 và mở PR `feature/US14-category-budgets`.
