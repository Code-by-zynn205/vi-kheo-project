# US13b Chuyển tiền giữa ví & đối chiếu số dư – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, budget-logic (mục 4.1, 4.2, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.3, 6) · **Trạng thái:** Nháp – **thực thi ở Sprint 8b khi US13a `Done`** (hàng đợi mục 2a, dòng 27) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**Goal:** Chuyển tiền nguyên khối giữa các ví (`TRANSFER_OUT`/`TRANSFER_IN` đối ứng, phân biệt biên ngân sách BR-32/BR-33) và đối chiếu số dư (`ADJUSTMENT` BR-15/BR-36).

**Architecture:** Migration nâng cấp bảng `transactions` (hỗ trợ `TRANSFER_OUT`, `TRANSFER_IN`, `ADJUSTMENT`, `transfer_peer_id`, `signed_delta`) + `src/logic/transfers.ts` + `src/storage/transfers.ts` + `WalletDetailScreen`, `TransferSheet`, `ReconcileSheet`.

**Tech Stack:** Expo SDK 58 + TypeScript, `expo-sqlite`, Jest 30 + `jest-expo`.

**Spec:** docs/plans/specs/2026-12-01-US13b-wallet-transfers-design.md
**PRD:** docs/requirements/US13b-wallet-transfers.md
**Skill nhóm áp dụng:** tech-decision (mục 6), budget-logic (mục 4.1, 4.2, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.2, 4.3, 6), product-requirements (mục 6)

## Global Constraints

- Theo chuẩn `AGENTS.md` mục 4, `CONTRIBUTING.md`, mục 6 các skill nhóm; nhánh `feature/US13b-wallet-transfers`.

## Review Focus

1. Migration nâng `CHECK (type IN ...)` của SQLite bảo toàn 100% toàn bộ dữ liệu cũ và chỉ mục `idx_transactions_date` – Task 2.
2. Sửa / xoá mềm / hoàn tác một bên chuyển ví luôn đồng bộ bên còn lại trong cùng transaction (BR-30, EC-17) – Task 2.
3. `TRANSFER` nội bộ và `ADJUSTMENT` không đổi báo cáo danh mục; chỉ `TRANSFER` qua biên `includeInBudget` mới tác động hạn mức ngày (BR-15, BR-32, BR-33) – Task 1.

---

### Task 1: `src/logic/transfers.ts` & cập nhật `computeDailyAllowance` / `reportByCategory` [budget-logic §4.2, §4.3]
- **Files:** Create `src/logic/transfers.ts`, `__tests__/transfers-logic-test.ts`; Modify `src/logic/dailyAllowance.ts`, `src/logic/reportByCategory.ts`, `src/types.ts`.
- **Steps:** TDD cho AC1–AC5 (BR-15, BR-31, BR-32, BR-33, BR-36); commit `feat(US13b): add wallet transfer and reconcile logic with budget boundary rules`.

### Task 2: Migration mở rộng `TransactionType` & `src/storage/transfers.ts` + backup [budget-logic §4.1]
- **Files:** Modify `src/storage/migrations.ts`, `src/storage/transactions.ts`, `src/logic/backup.ts`; Create `src/storage/transfers.ts`, `__tests__/storage-transfers-test.ts`.
- **Steps:** Migration bảng `transactions` (table-rebuild chuẩn SQLite trong `withTransactionAsync`, test bảo toàn toàn bộ dữ liệu cũ!), viết CRUD chuyển ví nguyên khối + EC-17 + `reconcileWalletBalance`; commit `feat(US13b): add atomic paired transfer and balance reconcile storage`.

### Task 3: `WalletDetailScreen`, `TransferSheet`, `ReconcileSheet` & QA [frontend-ui §4.3, design-system §6]
- **Files:** Create `src/screens/WalletDetailScreen.tsx`, `src/components/TransferSheet.tsx`, `src/components/ReconcileSheet.tsx`, `src/app/wallets/[id].tsx`; Modify `src/screens/WalletListScreen.tsx`, `src/components/TransactionItem.tsx` (hiển thị mũi tên `→` cho chuyển ví, BR-02); Test `__tests__/us13b-screen-qa-test.jsx`.
- **Steps:** Dựng UI theo `WalletListScreen.md` §1.3, viết QA tests phủ AC1–AC5 và mở PR `feature/US13b-wallet-transfers`.
