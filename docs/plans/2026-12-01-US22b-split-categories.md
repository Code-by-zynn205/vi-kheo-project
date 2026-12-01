# US22b Chia một giao dịch vào nhiều danh mục – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, budget-logic (mục 4.1, 4.3, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.3, 6) · **Trạng thái:** Nháp – **thực thi ở Sprint 6 khi US04, US06, US22a `Done`** (hàng đợi mục 2a, dòng 19) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**Goal:** Cho phép chia một khoản chi thành 2–6 phần danh mục khác nhau (`E07`), lưu nguyên tử và phân bổ đúng từng phần vào báo cáo danh mục.

**Architecture:** Migration `transaction_splits` + `has_splits` + `src/logic/transactionSplits.ts` + cập nhật `reportByCategory` + `SplitCategoriesSheet` & `AmountSplitRow`.

**Tech Stack:** Expo SDK 58 + TypeScript, `expo-sqlite`, Jest 30 + `jest-expo`.

**Spec:** docs/plans/specs/2026-12-01-US22b-split-categories-design.md
**PRD:** docs/requirements/US22b-split-categories.md
**Skill nhóm áp dụng:** tech-decision (mục 6), budget-logic (mục 4.1, 4.3, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.2, 4.3, 6), product-requirements (mục 6)

## Global Constraints

- Theo chuẩn `AGENTS.md` mục 4, `CONTRIBUTING.md`, mục 6 các skill nhóm; nhánh `feature/US22b-split-categories`.

## Review Focus

1. Bất biến BR-14 kiểm tra ở cả UI, hàm thuần và trước khi ghi SQLite – Task 1 & 2.
2. Báo cáo không đếm đúp khoản cha khi đã cộng các phần chia; bỏ qua phần chia của khoản cha đã xoá mềm – Task 1 & 2.
3. Đổi số tiền cha trên `AddExpenseScreen` / `EditTransactionSheet` lập tức cảnh báo và khoá nút Lưu cho tới khi khớp lại tổng – Task 3.

---

### Task 1: `validateSplits` & mở rộng `reportByCategory` [budget-logic §4.3, §6]
- **Files:** Create `src/logic/transactionSplits.ts`, `__tests__/transactionSplits-test.ts`; Modify `src/logic/reportByCategory.ts`, `__tests__/reportByCategory-test.ts`.
- **Steps:** TDD SP1–SP3; commit `feat(US22b): add split validation and split-aware category report`.

### Task 2: Migration `transaction_splits` & storage nguyên tử + backup [budget-logic §4.1]
- **Files:** Modify `src/storage/migrations.ts`, `src/storage/transactions.ts`, `src/logic/backup.ts`, `src/types.ts`; Create `src/storage/splits.ts`, `__tests__/storage-splits-test.ts`.
- **Steps:** Migration + test SP4 (trigger lỗi rollback) + xoá mềm/hoàn tác; commit `feat(US22b): add transaction_splits SQLite schema and atomic persistence`.

### Task 3: `AmountSplitRow`, `SplitCategoriesSheet`, `TransactionItem` & QA [frontend-ui §4.3, design-system §4.3, §6]
- **Files:** Create `src/components/AmountSplitRow.tsx`, `src/components/SplitCategoriesSheet.tsx`; Modify `src/screens/AddExpenseScreen.tsx`, `src/screens/EditTransactionSheet.tsx`, `src/components/TransactionItem.tsx`, `src/screens/ReportScreen.tsx`, `src/screens/ReportCategoryDetailScreen.tsx`; Test `__tests__/us22b-screen-qa-test.jsx`.
- **Steps:** Dựng UI theo `SplitCategoriesSheet.md`, viết QA tests phủ AC1–AC5, kiểm tra sạch và mở PR `feature/US22b-split-categories`.
