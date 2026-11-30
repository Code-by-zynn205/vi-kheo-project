# US25 Báo cáo nâng cao (chi tiết danh mục, chọn kỳ quá khứ & thu–chi) – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, budget-logic (mục 4.3, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.3, 6) · **Trạng thái:** Nháp – **thực thi ở Sprint 5 khi US04, US06, US07 `Done`** (hàng đợi mục 2a, dòng 16) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mở rộng `ReportScreen` cho phép lùi xem các kỳ quá khứ, xem tóm tắt Thu–Chi + so sánh tháng trước, và chạm vào từng danh mục để xem/sửa danh sách giao dịch chi tiết.

**Architecture:** `src/logic/reportPeriods.ts` + hook chống stale race + mở rộng `ReportScreen` + `ReportCategoryDetailScreen` nối với `EditTransactionSheet`.

**Tech Stack:** Expo SDK 58 + TypeScript, Expo Router, `expo-sqlite`, `react-native-svg`, Jest 30 + `jest-expo`.

**Spec:** docs/plans/specs/2026-12-01-US25-advanced-reports-design.md
**PRD:** docs/requirements/US25-advanced-reports.md
**Skill nhóm áp dụng:** tech-decision (mục 6), budget-logic (mục 4.3, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.2, 4.3, 6), product-requirements (mục 6)

## Global Constraints

- Theo chuẩn `AGENTS.md` mục 4, `CONTRIBUTING.md`, mục 6 các skill nhóm: tiền số nguyên VND, phần trăm làm tròn gần nhất (khớp US04/Q19), không chia cho 0, 0 mã hex cứng, tiếng Việt có dấu không emoji, nhánh `feature/US25-advanced-reports`.

## Review Focus

1. Chia cho 0 khi tháng trước tổng chi = 0 → ẩn dòng so sánh %, không hiện `NaN`/`Infinity` – Task 1.
2. Đổi kỳ `‹`/`›` nhanh không hiển thị nhầm dữ liệu kỳ cũ (race condition A → B → A) – Task 2.
3. Xoá hết khoản của danh mục từ `ReportCategoryDetailScreen` hiện đúng `EmptyState` và khi quay lại `ReportScreen`, danh mục đó tự biến mất – Task 2.

---

### Task 1: `reportPeriods.ts` & `computeCashflowSummary` [budget-logic §4.3, §6]

**AC trong PRD:** AC1, AC3, AC4
**Test case:** AR1 – AR4

**Files:**
- Create: `src/logic/reportPeriods.ts`
- Test: `__tests__/reportPeriods-test.ts`

- [ ] **Step 1:** Viết test fail AR1–AR4 (gồm tuần giao năm `2026-12-28 – 2027-01-03`, tháng trước chi = 0, chênh lệch âm/dương/bằng 0).
- [ ] **Step 2:** Viết `src/logic/reportPeriods.ts`; chạy PASS; commit `feat(US25): add report period stepping and cashflow summary logic`.

### Task 2: Mở rộng `ReportScreen` & dựng `ReportCategoryDetailScreen` + QA [frontend-ui §4.3, design-system §4.3, §6]

**AC trong PRD:** AC1 – AC6
**Đặc tả:** `ReportCategoryDetailScreen.md`

**Files:**
- Create: `src/screens/ReportCategoryDetailScreen.tsx`, `src/app/report-category.tsx`
- Modify: `src/screens/ReportScreen.tsx`, `src/app/_layout.tsx`
- Test: `__tests__/us25-screen-qa-test.jsx`

- [ ] **Step 1:** Thêm điều hướng kỳ, dòng kết luận danh mục nhiều nhất, thẻ Thu–Chi + so sánh tháng trước, và bấm hàng danh mục trên `ReportScreen`.
- [ ] **Step 2:** Dựng `ReportCategoryDetailScreen` nối `EditTransactionSheet` (reload theo `useFocusEffect`).
- [ ] **Step 3:** Viết `__tests__/us25-screen-qa-test.jsx` phủ AC1–AC6 và Review Focus 1–3; chạy bộ kiểm tra và mở PR `feature/US25-advanced-reports`.
