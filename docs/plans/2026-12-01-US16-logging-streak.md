# US16 Chuỗi ngày ghi chép liên tục (Streak) – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, frontend-ui (mục 4.3), design-system (mục 4.3, 6) · **Trạng thái:** Nháp – **thực thi ở Sprint 4 khi US01, US19 `Done`** (hàng đợi mục 2a, dòng 12) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hiển thị `StreakCard` gọn gàng trên `HomeScreen` khi sinh viên có chuỗi ≥ 1 ngày ghi chép liên tiếp theo BR-125.

**Architecture:** `computeLoggingStreak` (`src/logic/streak.ts`) + đọc `listEntryDates` trong `useTodayTransactions` + `StreakCard` (`src/components/StreakCard.tsx`).

**Tech Stack:** Expo SDK 58 + TypeScript, `expo-sqlite`, Jest 30 + `jest-expo`.

**Spec:** docs/plans/specs/2026-12-01-US16-logging-streak-design.md
**PRD:** docs/requirements/US16-logging-streak.md
**Skill nhóm áp dụng:** tech-decision (mục 6), budget-logic (mục 6), frontend-ui (mục 4.3, 6), design-system (mục 4.2, 4.3, 6), product-requirements (mục 6)

## Global Constraints

- Theo chuẩn `AGENTS.md` mục 4, `CONTRIBUTING.md` và mục 6 các skill nhóm: hàm thuần nhận `today`, 0 mã hex cứng, không emoji, tiếng Việt có dấu, nhánh `feature/US16-logging-streak`.

## Review Focus

1. Hôm nay chưa ghi nhưng hôm qua có ghi → giữ nguyên chuỗi, không tụt về 0 trước 00:00 (BR-125) – Task 1.
2. Ngày có bản ghi trùng lặp hoặc vượt `today` (do đổi giờ máy) không làm sai đếm – Task 1.
3. Khi đổi ngày qua 00:00 trên `HomeScreen`, `StreakCard` cập nhật đồng bộ với `useToday` – Task 2.

---

### Task 1: `computeLoggingStreak` [budget-logic §6]

**AC trong PRD:** AC1 – AC5 (`docs/requirements/US16-logging-streak.md`)
**Test case:** S1 – S4

**Files:**
- Create: `src/logic/streak.ts`
- Test: `__tests__/streak-test.ts`

- [ ] **Step 1:** Viết test fail S1–S4 + test ngày trùng, ngày > `today`, mảng rỗng.
- [ ] **Step 2:** Viết `src/logic/streak.ts`; chạy `npm run test -- streak` → PASS.
- [ ] **Step 3:** Commit `feat(US16): add logging streak pure logic (BR-125)`.

### Task 2: `StreakCard` & tích hợp `HomeScreen` + QA [frontend-ui §4.3, design-system §4.3, §6]

**AC trong PRD:** AC1 – AC6

**Files:**
- Create: `src/components/StreakCard.tsx`
- Modify: `src/hooks/useTodayTransactions.ts`, `src/screens/HomeScreen.tsx`
- Test: `__tests__/us16-screen-qa-test.jsx`

- [ ] **Step 1:** Tạo `StreakCard` dùng token `src/theme/` và `Icon` `bolt` (0 emoji).
- [ ] **Step 2:** Đọc `listEntryDates` song song trong `useTodayTransactions`, tính `streak`, hiện `StreakCard` trên `HomeScreen` khi `currentStreak >= 1`.
- [ ] **Step 3:** Viết `__tests__/us16-screen-qa-test.jsx`, chạy toàn bộ bộ kiểm tra và mở PR `feature/US16-logging-streak`.
