# US24 Gắn nhãn (`#tag`), tìm kiếm & lọc giao dịch – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, budget-logic (mục 4.1, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.3, 6) · **Trạng thái:** Nháp – **thực thi ở Sprint 6 khi US08 `Done`** (hàng đợi mục 2a, dòng 20) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**Goal:** Thêm hệ thống nhãn `#tag` (tối đa 5 nhãn/giao dịch) cùng tìm kiếm tiếng Việt không dấu và bộ lọc nhiều tiêu chí trên `HistoryScreen`.

**Architecture:** Migration `tags` + `transaction_tags` + hàm thuần `src/logic/tagSearch.ts` + `src/storage/tags.ts` + `TagChip` + `TagPickerSheet` + thanh tìm kiếm/lọc trên `HistoryScreen`.

**Tech Stack:** Expo SDK 58 + TypeScript, `expo-sqlite`, Jest 30 + `jest-expo`.

**Spec:** docs/plans/specs/2026-12-01-US24-tags-search-filter-design.md
**PRD:** docs/requirements/US24-tags-search-filter.md
**Skill nhóm áp dụng:** tech-decision (mục 6), budget-logic (mục 4.1, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.2, 4.3, 6), product-requirements (mục 6)

## Global Constraints

- Theo chuẩn `AGENTS.md` mục 4, `CONTRIBUTING.md`, mục 6 các skill nhóm; nhánh `feature/US24-tags-search-filter`.

## Review Focus

1. Chuẩn hoá chữ `đ`/`Đ` của tiếng Việt (`stripVietnameseDiacritics('Đồ ăn') === 'do an'`) – Task 1.
2. Chặn trùng tên nhãn không phân biệt hoa/thường (`ERR_NAME_DUPLICATE`) và chặn vượt 5 nhãn/khoản – Task 1 & 2.
3. Khi xoá hết bộ lọc & từ khoá trên `HistoryScreen`, quay lại đúng ngày đang xem ở chế độ `DateNavigator` – Task 3.

---

### Task 1: `tagSearch.ts` (chuẩn hoá nhãn & lọc tiếng Việt không dấu) [budget-logic §6]
- **Files:** Create `src/logic/tagSearch.ts`, `__tests__/tagSearch-test.ts`.
- **Steps:** TDD TG1–TG3 (gồm `đ/Đ`, khoảng trắng, `#` đầu, kết hợp nhiều tiêu chí lọc); commit `feat(US24): add tag normalization and diacritic-insensitive search`.

### Task 2: Migration `tags`, `transaction_tags` & `src/storage/tags.ts` + backup [budget-logic §4.1]
- **Files:** Modify `src/storage/migrations.ts`, `src/logic/backup.ts`, `src/types.ts`; Create `src/storage/tags.ts`, `__tests__/storage-tags-test.ts`.
- **Steps:** Migration + `createTag` (bắt `UNIQUE` → `ERR_NAME_DUPLICATE`), `listTags`, `setTransactionTags` (≤ 5, nguyên tử), `listTagsByTransactions`; commit `feat(US24): add tags SQLite storage and backup integration`.

### Task 3: `TagChip`, `TagPickerSheet`, mở rộng `AddExpenseScreen` & `HistoryScreen` + QA [frontend-ui §4.3, design-system §4.3, §6]
- **Files:** Create `src/components/TagChip.tsx`, `src/components/TagPickerSheet.tsx`; Modify `src/screens/AddExpenseScreen.tsx`, `src/screens/EditTransactionSheet.tsx`, `src/screens/HistoryScreen.tsx`, `src/components/TransactionItem.tsx`; Test `__tests__/us24-screen-qa-test.jsx`.
- **Steps:** Dựng UI theo `TagPickerSheet.md`, viết QA tests phủ AC1–AC5, kiểm tra sạch và mở PR `feature/US24-tags-search-filter`.
