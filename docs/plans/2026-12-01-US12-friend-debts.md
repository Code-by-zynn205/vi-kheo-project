# US12 Vay mượn bạn bè & nhắc đến hạn – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, budget-logic (mục 4.1, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.3, 6) · **Trạng thái:** Nháp – **thực thi ở Sprint 8a sau khi xác nhận giả thuyết N5** (hàng đợi mục 2a, dòng 25) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**Goal:** Quản lý khoản vay/cho bạn bè mượn, trả nhiều lần, cảnh báo quá hạn, nhắc trước hạn 1 ngày và xoá nợ mà không làm lệch hạn mức ngày.

**Architecture:** Migration `debts` + `debt_payments` + hàm thuần `src/logic/debts.ts` + `src/storage/debts.ts` + `DebtCard`, `DebtListScreen`, `DebtFormScreen`, `DebtDetailScreen`, `DebtPaymentSheet`.

**Tech Stack:** Expo SDK 58 + TypeScript, `expo-sqlite`, `expo-notifications`, Jest 30 + `jest-expo`.

**Spec:** docs/plans/specs/2026-12-01-US12-friend-debts-design.md
**PRD:** docs/requirements/US12-friend-debts.md
**Skill nhóm áp dụng:** tech-decision (mục 6), budget-logic (mục 4.1, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.2, 4.3, 6), product-requirements (mục 6)

## Global Constraints

- Theo chuẩn `AGENTS.md` mục 4, `CONTRIBUTING.md`, mục 6 các skill nhóm; nhánh `feature/US12-friend-debts`.

## Review Focus

1. Chặn trả vượt số còn lại (`ERR_DEBT_OVERPAY`, BR-71) ở cả UI và `withTransactionAsync` – Task 1 & 2.
2. Xoá 1 lần trả khi đã `SETTLED` tự hạ trạng thái về `PARTIALLY_PAID` (EC-20) – Task 1 & 2.
3. Vay/cho vay/trả nợ KHÔNG làm đổi `computeDailyAllowance` và `reportByCategory` (BR-72, BR-73) – Task 2.

---

### Task 1: `src/logic/debts.ts` (trạng thái, `OVERDUE`, lịch nhắc BR-123) [budget-logic §6]
- **Files:** Create `src/logic/debts.ts`, `__tests__/debts-logic-test.ts`.
- **Steps:** TDD cho AC1–AC5, EC-20, lịch nhắc trước 1 ngày & quá hạn mỗi 3 ngày; commit `feat(US12): add friend debt state machine and due reminder schedule`.

### Task 2: Migration `debts` + `debt_payments` & `src/storage/debts.ts` + backup [budget-logic §4.1]
- **Files:** Modify `src/storage/migrations.ts`, `src/logic/backup.ts`, `src/reminder/`; Create `src/storage/debts.ts`, `__tests__/storage-debts-test.ts`.
- **Steps:** Migration + CRUD + `addDebtPayment` (`ERR_DEBT_OVERPAY`) + `deleteDebtPayment` (EC-20) + `forgiveDebtAtomic` (BR-75); commit `feat(US12): add debt SQLite storage and atomic forgive flow`.

### Task 3: UI nhóm M11 (`DebtCard`, 4 màn/sheet) & QA [frontend-ui §4.3, design-system §4.3, §6]
- **Files:** Create `src/components/DebtCard.tsx`, `src/components/DebtPaymentSheet.tsx`, `src/screens/DebtListScreen.tsx`, `src/screens/DebtFormScreen.tsx`, `src/screens/DebtDetailScreen.tsx`, `src/app/debts/*.tsx`; Test `__tests__/us12-screen-qa-test.jsx`.
- **Steps:** Dựng đủ 11 trạng thái M11, viết QA tests phủ AC1–AC6 và mở PR `feature/US12-friend-debts`.
