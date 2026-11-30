# US09a Quy tắc giao dịch định kỳ & xác nhận phát sinh – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, budget-logic (mục 4.1, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.3, 6) · **Trạng thái:** Nháp – **thực thi ở Sprint 5 khi US01, US05, US06 `Done`** (hàng đợi mục 2a, dòng 14) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cho phép sinh viên tạo/quản lý khoản định kỳ (tiền trọ, điện nước, lương làm thêm), tự sinh lần phát sinh khi mở app (tối đa 31 lần, không trùng), xác nhận/sửa số tiền/bỏ qua trên Home và nhắc lúc 20:00.

**Architecture:** Migration SQLite (`recurring_rules`, `recurring_occurrences`, 2 cột mở rộng trên `transactions`) + engine thuần `src/logic/recurring.ts` + `src/storage/recurring.ts` + `RecurringListScreen` / `RecurringFormScreen` / `ConfirmRecurringSheet`.

**Tech Stack:** Expo SDK 58 + TypeScript, Expo Router, `expo-sqlite`, `expo-notifications`, Jest 30 + `jest-expo`.

**Spec:** docs/plans/specs/2026-12-01-US09a-recurring-rules-design.md
**PRD:** docs/requirements/US09a-recurring-rules.md
**Skill nhóm áp dụng:** tech-decision (mục 6), budget-logic (mục 4.1, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.2, 4.3, 6), product-requirements (mục 6)

## Global Constraints

- Theo chuẩn `AGENTS.md` mục 4, `CONTRIBUTING.md`, mục 6 các skill nhóm: số nguyên VND, hàm thuần nhận `today`, chỉ thêm bảng/cột trong migration (không xoá/đổi tên cột cũ), 0 mã hex cứng, tiếng Việt có dấu không emoji, nhánh `feature/US09a-recurring-rules`.

## Review Focus

1. `dayOfMonth = 31` trong tháng 28/29/30 ngày không nhảy sang tháng sau (BR-50, EC-14) – Task 1.
2. Nghỉ mở app 60 ngày với quy tắc `DAILY` chỉ sinh tối đa 31 lần; chạy lặp lại cùng ngày không tạo trùng (BR-51, BR-52, EC-15) – Task 1 & 2.
3. Xoá giao dịch sinh từ định kỳ đưa `RecurringOccurrence` về `PENDING`; Hoàn tác đưa lại `POSTED` (EC-16) – Task 2.
4. Sửa quy tắc chỉ đổi các kỳ chưa sinh, không sửa ngược giao dịch đã ghi (BR-54) – Task 2.

---

### Task 1: Engine thuần định kỳ & lịch nhắc 20:00 [budget-logic §6]

**AC trong PRD:** AC1, AC2, AC9
**Test case:** REC1, REC2

**Files:**
- Create: `src/logic/recurring.ts`
- Test: `__tests__/recurring-logic-test.ts`

- [ ] **Step 1:** Viết test fail cho REC1, REC2, `PAUSED`/`ENDED`, `endDate`/`maxOccurrences`, nhắc 20:00 trước `remindDaysBefore` ngày (BR-122).
- [ ] **Step 2:** Viết `src/logic/recurring.ts`; chạy PASS; commit `feat(US09a): add pure recurring schedule and 20:00 reminder logic`.

### Task 2: Migration SQLite & `src/storage/recurring.ts` + liên kết xoá/hoàn tác [budget-logic §4.1]

**AC trong PRD:** AC3 – AC8
**Test case:** REC3, REC4

**Files:**
- Modify: `src/storage/migrations.ts`, `src/storage/transactions.ts`, `src/hooks/useAppBootstrap.ts`, `src/reminder/`
- Create: `src/storage/recurring.ts`
- Test: `__tests__/storage-recurring-test.ts`

- [ ] **Step 1:** Thêm migration tạo `recurring_rules`, `recurring_occurrences` (`UNIQUE(rule_id, due_date)`), và cột `source`, `recurring_occurrence_id` trên `transactions`.
- [ ] **Step 2:** Viết test fail (`sql.js`) cho `materializeDueOccurrences` (idempotent, `AUTO` & `CONFIRM`), `confirmOccurrence` (sửa số tiền), `skipOccurrence`, và REC4 (`deleteTransaction` ↔ `restoreTransaction` đồng bộ `POSTED ↔ PENDING`).
- [ ] **Step 3:** Viết code, chạy PASS; nối chạy `materializeDueOccurrences` trong `useAppBootstrap`; commit `feat(US09a): add recurring SQLite schema and atomic occurrence lifecycle`.

### Task 3: UI nhóm M9 (`RecurringListScreen`, `RecurringFormScreen`, `ConfirmRecurringSheet`, thẻ Home) + QA [frontend-ui §4.3, design-system §4.3, §6]

**AC trong PRD:** AC1 – AC9
**Đặc tả:** `RecurringListScreen.md`

**Files:**
- Create: `src/components/RecurringItem.tsx`, `src/components/FrequencyPicker.tsx`, `src/components/ConfirmRecurringSheet.tsx`, `src/screens/RecurringListScreen.tsx`, `src/screens/RecurringFormScreen.tsx`, `src/app/recurring/index.tsx`, `src/app/recurring/form.tsx`
- Modify: `src/screens/HomeScreen.tsx` (thẻ `PendingRecurring`), `src/screens/BudgetScreen.tsx` (lối vào "Khoản định kỳ"), `src/app/_layout.tsx`
- Test: `__tests__/us09a-screen-qa-test.jsx`

- [ ] **Step 1:** Dựng đủ 3 màn hình/sheet + 2 component dùng token `src/theme/`.
- [ ] **Step 2:** Viết `__tests__/us09a-screen-qa-test.jsx` phủ AC1–AC9 và Review Focus 1–4.
- [ ] **Step 3:** Chạy toàn bộ bộ kiểm tra, kiểm trên Android thật và mở PR `feature/US09a-recurring-rules`.
