# US23 Quản lý danh mục tự tạo, gộp danh mục & danh mục khoản thu – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, budget-logic (mục 4.1, 4.3, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.3, 6) · **Trạng thái:** Nháp – **thực thi ở Sprint 7 khi US04, US07, US22b `Done`** (hàng đợi mục 2a, dòng 21) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**Goal:** Chuyển danh mục sang SQLite (seed sẵn 6 mục chi + `thu_nhap`), cho phép tạo/sửa/ẩn/xoá danh mục 2 cấp, gộp danh mục hoàn tác 24h (BR-42, EC-22) và cộng dồn danh mục con trong báo cáo (BR-43).

**Architecture:** Migration `categories` + `category_merges` + `src/logic/categoryTree.ts` + `src/storage/categories.ts` + `CategoryManageScreen`/`CategoryFormScreen`/`CategoryMergeDialog`.

**Tech Stack:** Expo SDK 58 + TypeScript, `expo-sqlite`, Jest 30 + `jest-expo`.

**Spec:** docs/plans/specs/2026-12-01-US23-custom-categories-design.md
**PRD:** docs/requirements/US23-custom-categories.md
**Skill nhóm áp dụng:** tech-decision (mục 6), budget-logic (mục 4.1, 4.3, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.2, 4.3, 6), product-requirements (mục 6)

## Global Constraints

- Theo chuẩn `AGENTS.md` mục 4, `CONTRIBUTING.md`, mục 6 các skill nhóm; nhánh `feature/US23-custom-categories`.

## Review Focus

1. Không cho tạo danh mục cấp 3 hoặc tự chọn chính mình làm cha – Task 1.
2. Gộp danh mục A → B và bấm Hoàn tác trong 24h khôi phục lại đúng từng `transactionId` và `category_budget` cũ, không làm hỏng giao dịch vốn thuộc B trước đó (lưu `snapshot_json` danh sách ID đã di chuyển!) – Task 2.
3. Báo cáo danh mục cha cộng dồn danh mục con mà không đếm đúp – Task 1 & 3.

---

### Task 1: `categoryTree.ts` & cập nhật `reportByCategory` cộng dồn cha–con [budget-logic §4.3]
- **Files:** Create `src/logic/categoryTree.ts`, `__tests__/categoryTree-test.ts`; Modify `src/logic/reportByCategory.ts`, `src/types.ts`.
- **Steps:** TDD cho phân cấp ≤ 2 cấp, kiểm trùng tên cùng `(kind, parentId)`, `rollupByParentCategory` (BR-43). Commit `feat(US23): add 2-level category hierarchy and parent rollup logic`.

### Task 2: Migration `categories` + `category_merges` & `src/storage/categories.ts` [budget-logic §4.1]
- **Files:** Modify `src/storage/migrations.ts`, `src/logic/backup.ts`; Create `src/storage/categories.ts`, `__tests__/storage-categories-test.ts`.
- **Steps:** Seed 7 danh mục hệ thống, viết CRUD + `deleteOrRequireHide` (BR-41) + `mergeCategoriesAtomic` & `undoCategoryMerge` (24h snapshot, BR-42, EC-22). Commit `feat(US23): add categories SQLite table and 24h-undoable atomic merge`.

### Task 3: UI nhóm M13 & tích hợp `AddExpenseScreen` / `ReportScreen` + QA [frontend-ui §4.3, design-system §6]
- **Files:** Create `src/screens/CategoryManageScreen.tsx`, `src/screens/CategoryFormScreen.tsx`, `src/app/categories/*.tsx`; Modify `src/screens/SettingsScreen.tsx`, `src/screens/AddExpenseScreen.tsx`, `src/components/QuickCategoryChip.tsx`, `src/screens/ReportScreen.tsx`; Test `__tests__/us23-screen-qa-test.jsx`.
- **Steps:** Dựng UI theo `CategoryManageScreen.md`, viết QA tests phủ AC1–AC7 và mở PR `feature/US23-custom-categories`.
