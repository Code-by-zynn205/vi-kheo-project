# US21 Hoàn thiện biên R1 (Q17, Q18, NewMonth) & dọn xoá mềm 30 ngày – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, budget-logic (mục 4.2, 4.4), frontend-ui (mục 4.3) · **Trạng thái:** Nháp – **thực thi ở Sprint 4 khi US02, US03, US06 `Done`** (hàng đợi mục 2a, dòng 11) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cập nhật công thức biên Q17/Q18 (`TC5+`, `TC17`), thêm gợi ý `NewMonth` trên `DailyAllowanceCard`, và dọn hẳn bản ghi xoá mềm quá 30 ngày (BR-91).

**Architecture:** Cập nhật `computeDailyAllowance`, thêm `purgeDeletedTransactions` trong `src/storage/transactions.ts`, truyền `previousBudgetAmount` trong `useTodayTransactions` → `DailyAllowanceCard`.

**Tech Stack:** Expo SDK 58 + TypeScript, `expo-sqlite`, Jest 30 + `jest-expo` (`technical-design.md` mục 1).

**Spec:** docs/plans/specs/2026-12-01-US21-r1-polish-purge-design.md
**PRD:** docs/requirements/US21-r1-polish-purge.md
**Skill nhóm áp dụng:** tech-decision (mục 6), budget-logic (mục 4.2, 4.4, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.3, 6), product-requirements (mục 6)

## Global Constraints

- Theo chuẩn `AGENTS.md` mục 4, `CONTRIBUTING.md`, và mục 6 của các skill `tech-decision`, `budget-logic`, `frontend-ui`, `design-system`, `product-requirements`: số nguyên VND, hàm thuần nhận `today`, 0 mã hex cứng, tiếng Việt có dấu không emoji, đồng bộ skill bằng `scripts/sync-skills.sh`, nhánh `feature/US21-r1-polish-purge`.

## Review Focus

1. Đảm bảo TC1–TC11 hiện có không bị phá vỡ khi thêm Q17/Q18 (`TC17`) – Task 1.
2. `purgeDeletedTransactions` tuyệt đối KHÔNG xoá bản ghi `deleted_at IS NULL` hoặc xoá chưa đủ 30 ngày – Task 2.
3. `HomeScreen / NewMonth` không gọi `getPreviousBudget` khi tháng hiện tại đã có ngân sách – Task 3.

---

### Task 1: Cập nhật skill `budget-logic` & `computeDailyAllowance` (Q17, Q18, TC17) [budget-logic §4.2, §4.4]

**AC trong PRD:** AC1, AC2, AC5

**Files:**
- Modify: `.agents/skills/budget-logic/SKILL.md` (và chạy `scripts/sync-skills.sh`), `src/logic/dailyAllowance.ts`, `__tests__/dailyAllowance-test.ts`

- [ ] **Step 1:** Thêm TC5+ (Q17 `overBy: 130_000`) và TC17 (Q18 `dayLimit: 0, spentToday: 20_000 → OVER`) vào `__tests__/dailyAllowance-test.ts` → chạy FAIL.
- [ ] **Step 2:** Sửa `src/logic/dailyAllowance.ts`, cập nhật `.agents/skills/budget-logic/SKILL.md` và chạy `scripts/sync-skills.sh`.
- [ ] **Step 3:** Chạy `npm run test` & `scripts/sync-skills.sh --check` → PASS; commit `feat(US21): apply Q17 OUT_OF_BUDGET excess and Q18 TC17 rules`.

### Task 2: `purgeDeletedTransactions` (BR-91) [budget-logic §4.1]

**AC trong PRD:** AC4

**Files:**
- Modify: `src/storage/transactions.ts`, `src/hooks/useAppBootstrap.ts`
- Test: `__tests__/storage-purge-test.ts`

- [ ] **Step 1:** Viết test fail P1 (`sql.js`) kiểm biên 30 ngày và bảo toàn bản ghi hoạt động.
- [ ] **Step 2:** Viết `purgeDeletedTransactions(cutoffIso: string)` và gọi trong `useAppBootstrap` (bọc `try/catch` không chặn mở app).
- [ ] **Step 3:** Chạy `npm run test` → PASS; commit `feat(US21): purge soft-deleted transactions older than 30 days (BR-91)`.

### Task 3: `DailyAllowanceCard` (`OUT_OF_BUDGET` excess & `NewMonth`) + QA [frontend-ui §4.3, design-system §6]

**AC trong PRD:** AC1 – AC3

**Files:**
- Modify: `src/components/DailyAllowanceCard.tsx`, `src/hooks/useTodayTransactions.ts`, `src/screens/HomeScreen.tsx`
- Test: `__tests__/us21-screen-qa-test.jsx`

- [ ] **Step 1:** Cập nhật `DailyAllowanceCard` hiển thị `"Đã vượt ngân sách tháng <số tiền>"` khi `OUT_OF_BUDGET && overBy > 0` và gợi ý `"Tháng trước bạn đặt <số tiền>"` khi `NO_BUDGET && previousBudgetAmount`.
- [ ] **Step 2:** Viết QA test phủ AC1–AC3, chạy toàn bộ bộ kiểm tra và mở PR `feature/US21-r1-polish-purge`.
