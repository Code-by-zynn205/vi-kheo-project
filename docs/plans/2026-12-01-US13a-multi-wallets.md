# US13a Quản lý đa ví & số dư – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, budget-logic (mục 4.1, 4.2, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.3, 6) · **Trạng thái:** Nháp – **thực thi ở Sprint 8b** (hàng đợi mục 2a, dòng 26) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**Goal:** Cho phép quản lý nhiều ví (tiền mặt, ngân hàng, ví điện tử, tiết kiệm), tính số dư động (cảnh báo số dư âm), lọc ví tính ngân sách (`BR-24`) và giữ ví mặc định trên `AddExpenseScreen`.

**Architecture:** Migration `wallets` + seed `'wallet_default'` + `src/logic/wallets.ts` + `src/storage/wallets.ts` + `WalletIcon`, `WalletCard`, `WalletTypeChip`, `WalletListScreen`, `WalletFormScreen`, `WalletPicker`.

**Tech Stack:** Expo SDK 58 + TypeScript, `expo-sqlite`, Jest 30 + `jest-expo`.

**Spec:** docs/plans/specs/2026-12-01-US13a-multi-wallets-design.md
**PRD:** docs/requirements/US13a-multi-wallets.md
**Skill nhóm áp dụng:** tech-decision (mục 6), budget-logic (mục 4.1, 4.2, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.2, 4.3, 6), product-requirements (mục 6)

## Global Constraints

- Theo chuẩn `AGENTS.md` mục 4, `CONTRIBUTING.md`, mục 6 các skill nhóm; giữ nguyên luồng ghi nhanh ≤ 3 thao tác; nhánh `feature/US13a-multi-wallets`.

## Review Focus

1. Migration nâng cấp từ DB cũ tự gán mọi giao dịch cũ về `'wallet_default'` mà không đổi bất kỳ con số hạn mức nào – Task 2.
2. Giao dịch ở ví `includeInBudget = false` không tính vào hạn mức ngày (BR-24) – Task 1 & 2.
3. Không xoá ví đã có giao dịch; lưu trữ ví còn số dư hiện hộp hỏi chuyển số dư (BR-35, EC-18) – Task 2 & 3.

---

### Task 1: `src/logic/wallets.ts` (số dư ví, lọc `includeInBudget`) [budget-logic §6]
- **Files:** Create `src/logic/wallets.ts`, `__tests__/wallets-logic-test.ts`.
- **Steps:** TDD cho BR-24, BR-34 (gồm số dư âm), `ERR_NAME_DUPLICATE`. Commit `feat(US13a): add wallet balance and budget inclusion logic`.

### Task 2: Migration `wallets` + seed `'wallet_default'` & `src/storage/wallets.ts` + backup [budget-logic §4.1]
- **Files:** Modify `src/storage/migrations.ts`, `src/storage/transactions.ts`, `src/storage/settings.ts`, `src/logic/backup.ts`, `src/types.ts`; Create `src/storage/wallets.ts`, `__tests__/storage-wallets-test.ts`.
- **Steps:** Migration nâng cấp an toàn, CRUD ví, chặn xoá ví có giao dịch (BR-35); commit `feat(US13a): add wallets SQLite schema, default seed, and storage`.

### Task 3: `WalletIcon`, `WalletCard`, `WalletTypeChip`, `WalletListScreen`, `WalletFormScreen`, `WalletPicker` & QA [frontend-ui §4.3, design-system §4.3, §6]
- **Files:** Create `src/components/WalletIcon.tsx`, `src/components/WalletCard.tsx`, `src/components/WalletTypeChip.tsx`, `src/screens/WalletListScreen.tsx`, `src/screens/WalletFormScreen.tsx`, `src/app/wallets/*.tsx`; Modify `src/screens/AddExpenseScreen.tsx`, `src/hooks/useTodayTransactions.ts`; Test `__tests__/us13a-screen-qa-test.jsx`.
- **Steps:** Dựng UI theo `WalletListScreen.md` §1.1–1.2, viết QA tests phủ AC1–AC6 và mở PR `feature/US13a-multi-wallets`.
