# US22a Ghi giao dịch quá khứ, loại khỏi báo cáo & khoản thu tháng sau – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, budget-logic (mục 4.1, 4.3, 6), frontend-ui (mục 4.3, 6) · **Trạng thái:** Nháp – **thực thi ở Sprint 6 khi US04, US06, US07, US08 `Done`** (hàng đợi mục 2a, dòng 18) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**Goal:** Cho phép chọn ngày quá khứ ≤ 60 ngày, loại khoản chi khỏi báo cáo danh mục (BR-16) và gắn khoản thu cuối tháng cho quỹ tháng sau trên `AddExpenseScreen` mà giữ nguyên 3 thao tác mặc định.

**Architecture:** `src/logic/entryDate.ts` + migration 2 cột mới trên `transactions` + cập nhật `reportByCategory` & `listTransactionsForBudgetMonth` + hàng chip phụ gọn trên `AddExpenseScreen` dùng lại `CalendarSheet`.

**Tech Stack:** Expo SDK 58 + TypeScript, `expo-sqlite`, Jest 30 + `jest-expo`.

**Spec:** docs/plans/specs/2026-12-01-US22a-past-date-entry-design.md
**PRD:** docs/requirements/US22a-past-date-entry.md
**Skill nhóm áp dụng:** tech-decision (mục 6), budget-logic (mục 4.1–4.3, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.3, 6), product-requirements (mục 6)

## Global Constraints

- Theo chuẩn `AGENTS.md` mục 4, `CONTRIBUTING.md`, mục 6 các skill nhóm; không làm tăng số bước ghi nhanh mặc định (US01 AC8); nhánh `feature/US22a-past-date-entry`.

## Review Focus

1. Đúng biên 60 ngày (ngày thứ 60 hợp lệ, ngày thứ 61 báo `ERR_DATE_TOO_OLD`) và không cho ngày tương lai (`ERR_DATE_FUTURE`) – Task 1.
2. Khoản `excludeFromReport = true` vẫn trừ vào hạn mức ngày nhưng ẩn khỏi `ReportScreen` – Task 1 & 2.
3. Khoản thu bật "Tính vào quỹ tháng sau" không làm tăng hạn mức tháng hiện tại nhưng cộng đúng vào tháng kế tiếp – Task 1 & 2.

---

### Task 1: `validateEntryDate`, cập nhật `createTransaction`, `reportByCategory`, `dailyAllowance` & Migration [budget-logic §4.1–4.3]
- **Files:** Create `src/logic/entryDate.ts`, `__tests__/entryDate-test.ts`; Modify `src/types.ts`, `src/logic/createTransaction.ts`, `src/logic/reportByCategory.ts`, `src/logic/dailyAllowance.ts`, `src/storage/migrations.ts`, `src/storage/transactions.ts`.
- **Steps:** TDD PD1–PD4 + test migration & `listTransactionsForBudgetMonth`. Commit `feat(US22a): add past-date validation, excludeFromReport, and next-month income`.

### Task 2: Hàng tuỳ chọn phụ trên `AddExpenseScreen` & `EditTransactionSheet` + QA [frontend-ui §4.3, design-system §6]
- **Files:** Modify `src/screens/AddExpenseScreen.tsx`, `src/screens/EditTransactionSheet.tsx`, `src/hooks/useTodayTransactions.ts`; Test `__tests__/us22a-screen-qa-test.jsx`.
- **Steps:** Gắn chip chọn ngày (`CalendarSheet` giới hạn 60 ngày), công tắc `excludeFromReport` (Chi) và `"Tính vào quỹ tháng sau"` (Thu), viết QA test phủ AC1–AC5 và mở PR `feature/US22a-past-date-entry`.
