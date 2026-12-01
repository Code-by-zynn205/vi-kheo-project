# US15 Chia tiền nhóm phòng trọ & gợi ý thanh toán – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, budget-logic (mục 4.1, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.3, 6) · **Trạng thái:** Nháp – **thực thi ở Sprint 8a** (hàng đợi mục 2a, dòng 24) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**Goal:** Tạo nhóm phòng trọ, ghi khoản chung (chia đều / số cụ thể / %), chỉ ghi phần của mình vào chi tiêu cá nhân và gợi ý thanh toán ít lượt chuyển nhất.

**Architecture:** Migration 5 bảng E16–E18 + hàm thuần `src/logic/splitGroup.ts` + `src/storage/splitGroups.ts` + màn hình/sheet nhóm M12 (`MemberAvatar`, `BalanceRow`).

**Tech Stack:** Expo SDK 58 + TypeScript, `expo-sqlite`, Jest 30 + `jest-expo`.

**Spec:** docs/plans/specs/2026-12-01-US15-split-group-expenses-design.md
**PRD:** docs/requirements/US15-split-group-expenses.md
**Skill nhóm áp dụng:** tech-decision (mục 6), budget-logic (mục 4.1, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.2, 4.3, 6), product-requirements (mục 6)

## Global Constraints

- Theo chuẩn `AGENTS.md` mục 4, `CONTRIBUTING.md`, mục 6 các skill nhóm; nhánh `feature/US15-split-group-expenses`.

## Review Focus

1. EC-19 (`100.000đ ÷ 3 → 33.000 / 33.000 / 34.000` cho người trả) và trường hợp người trả KHÔNG nằm trong danh sách chia (phần dư cộng cho người đầu danh sách chia) – Task 1.
2. Bất biến `sum(balances) === 0` sau mọi tổ hợp khoản chung + thanh toán, và áp dụng toàn bộ `suggestSettlements` đưa mọi số dư về đúng `0` – Task 1.
3. Chỉ phần `isMe` ghi vào `transactions`, phần trả hộ bạn không trừ hạn mức ngày (BR-84) – Task 2.

---

### Task 1: `src/logic/splitGroup.ts` (EC-19, BR-80–BR-83) [budget-logic §6]
- **Files:** Create `src/logic/splitGroup.ts`, `__tests__/splitGroup-test.ts`.
- **Steps:** TDD cho EC-19, `EXACT`, `PERCENT`, `computeGroupBalances`, `suggestSettlements`; commit `feat(US15): add group split sharing and minimal settlement algorithm`.

### Task 2: Migration E16–E18 & `src/storage/splitGroups.ts` + backup [budget-logic §4.1]
- **Files:** Modify `src/storage/migrations.ts`, `src/logic/backup.ts`; Create `src/storage/splitGroups.ts`, `__tests__/storage-splitGroups-test.ts`.
- **Steps:** Migration 5 bảng + `saveSharedExpenseAtomic` (BR-84) + `recordSettlement`; commit `feat(US15): add split group SQLite schema and atomic expense persistence`.

### Task 3: UI nhóm M12 (`MemberAvatar`, `BalanceRow`, 5 màn/sheet) & QA [frontend-ui §4.3, design-system §4.3, §6]
- **Files:** Create `src/components/MemberAvatar.tsx`, `src/components/BalanceRow.tsx`, `src/components/SharedExpenseSheet.tsx`, `src/components/SettlementSheet.tsx`, `src/screens/SplitGroupListScreen.tsx`, `src/screens/SplitGroupFormScreen.tsx`, `src/screens/SplitGroupDetailScreen.tsx`, `src/screens/SettleUpScreen.tsx`, `src/app/split-groups/*.tsx`; Test `__tests__/us15-screen-qa-test.jsx`.
- **Steps:** Dựng đủ 10 trạng thái M12, viết QA tests phủ AC1–AC6 và mở PR `feature/US15-split-group-expenses`.
