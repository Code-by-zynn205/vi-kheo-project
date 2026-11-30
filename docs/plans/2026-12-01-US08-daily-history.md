# US08 Xem lịch sử giao dịch theo ngày – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, frontend-ui (mục 4.3), design-system (mục 4.3, 6) · **Trạng thái:** Nháp – **thực thi ở Sprint 4 khi US01, US06 `Done`** (hàng đợi mục 2a, dòng 10) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Từ `HomeScreen` bấm "Xem các ngày trước" để duyệt giao dịch theo từng ngày (`DateNavigator` + `CalendarSheet`) và sửa/xoá ngay từ danh sách lịch sử.

**Architecture:** Hàm thuần `src/logic/historyDay.ts` + hook `useHistoryDay` (chống stale A→B→A) + `DateNavigator` + `CalendarSheet` + `HistoryScreen` nối với `EditTransactionSheet`.

**Tech Stack:** Expo SDK 58 + TypeScript, Expo Router, `expo-sqlite`, Jest 30 + `jest-expo` (`technical-design.md` mục 1).

**Spec:** docs/plans/specs/2026-12-01-US08-daily-history-design.md
**PRD:** docs/requirements/US08-daily-history.md
**Skill nhóm áp dụng:** tech-decision (mục 6), frontend-ui (mục 4.3, 6), design-system (mục 4.2, 4.3, 6), budget-logic (mục 4.1, 6), product-requirements (mục 6)

## Global Constraints

**Ràng buộc chung của dự án** (`AGENTS.md` mục 4, `CONTRIBUTING.md`):
- Tên file, thư mục, nhánh bằng tiếng Anh; chữ trên giao diện tiếng Việt có dấu, không emoji.
- Tiền là số nguyên VND, hiển thị qua `formatMoney`.
- Không commit thẳng vào `main`; nhánh `feature/US08-daily-history`; commit `<loại>(<phạm vi>): <mô tả>`, thân commit có `Skill:` và `Agent:`.
- Không thêm thư viện lịch bên thứ ba ngoài `docs/architecture/technical-design.md` mục 6.

#### `tech-decision` mục 6 – chép nguyên văn
- Chỉ dùng công nghệ, phiên bản và thư viện có trong `docs/architecture/technical-design.md` mục 1 và mục 6; thư viện lớn mới phải có ADR được chấp nhận trước.
- Đường dẫn file theo `technical-design.md` mục 2; lệnh chạy/test/build theo mục 4.
- Không thêm máy chủ, đăng nhập, dịch vụ trả phí.

#### `frontend-ui` mục 6 – chép nguyên văn
- Chỉ làm AC trong PRD; mục "Ngoài phạm vi" của PRD là cấm.
- Màn hình nằm trong `src/screens/`, chỉ gọi `src/logic/` và `src/storage/`, không tự tính tiền.

#### `design-system` mục 6 – chép nguyên văn
- Chỉ dùng token trong `src/theme/`; không viết cứng mã màu, `px` cỡ chữ, font trong `src/screens/` và `src/components/`.
- Chỉ dùng component ở `design-system` mục 4.3; vùng bấm ≥ 48 × 48 px; màn hình rộng 360px không vỡ.

#### `budget-logic` mục 6 – chép nguyên văn
- Hàm thuần nhận `today` và `firstOpenDate` làm tham số; không tự đọc giờ hệ thống bên trong `src/logic/`.

#### `product-requirements` mục 6 – chép nguyên văn
- Mỗi AC trong PRD có ít nhất 1 task kiểm tra; kiểm bảng AC trên điện thoại thật trước khi merge.

## Review Focus

1. Bấm `‹` / `›` nhanh (A → B → A) không hiển thị nhầm giao dịch cũ của ngày A – Task 2.
2. Không bao giờ cho chọn ngày > `today` hoặc < `firstOpenDate` cả trên `DateNavigator` lẫn `CalendarSheet` – Task 1 & 2.
3. Khi `firstOpenDate === today`, mở `HistoryScreen` không bị lùi sang hôm qua – Task 1.
4. Sửa/xoá khoản từ `HistoryScreen` (kể cả bấm Hoàn tác) cập nhật đúng tổng ngày và danh sách – Task 2.

---

### Task 1: Logic điều hướng ngày và lưới lịch tháng [budget-logic §6]

**AC trong PRD:** AC1 – AC5 (`docs/requirements/US08-daily-history.md`)
**Test case:** H1 – H4

**Files:**
- Create: `src/logic/historyDay.ts`
- Test: `__tests__/historyDay-test.ts`

**Interfaces:**
- Produces: `initialHistoryDate(today, firstOpenDate)`, `stepHistoryDate(current, delta, minDate, maxDate)`, `monthCalendarGrid(month, minDate, maxDate)` (tuần bắt đầu thứ Hai – BR-05)

- [ ] **Step 1:** Viết test fail H1–H4 + test lưới tháng 28/29/30/31 ngày bắt đầu thứ Hai (BR-05).
- [ ] **Step 2:** Viết `src/logic/historyDay.ts`; chạy `npm run test -- historyDay` → PASS.
- [ ] **Step 3:** Commit `feat(US08): add history day navigation and calendar grid logic`.

### Task 2: `DateNavigator`, `CalendarSheet`, `HistoryScreen` và liên kết Home [frontend-ui §4.3, design-system §4.3, §6]

**AC trong PRD:** AC1 – AC8
**Đặc tả:** `HistoryScreen.md`, `HomeScreen.md` mục 1.4

**Files:**
- Create: `src/components/DateNavigator.tsx`, `src/components/CalendarSheet.tsx`, `src/hooks/useHistoryDay.ts`, `src/screens/HistoryScreen.tsx`, `src/app/history.tsx`
- Modify: `src/screens/HomeScreen.tsx` (hiện liên kết "Xem các ngày trước" → `/history`), `src/app/_layout.tsx`

- [ ] **Step 1:** Tạo `DateNavigator` và `CalendarSheet` 100% token `src/theme/`.
- [ ] **Step 2:** Tạo `useHistoryDay` (chống stale race A→B→A) và `HistoryScreen` nối với `EditTransactionSheet`.
- [ ] **Step 3:** Hiện liên kết "Xem các ngày trước" (cao ≥ 48px) trên `HomeScreen`.
- [ ] **Step 4:** Chạy `npm run typecheck`, `npm run test`, grep hex → sạch; commit `feat(US08): add HistoryScreen with DateNavigator and CalendarSheet`.

### Task 3: QA tự động, kiểm máy thật & mở PR [product-requirements §6]

- [ ] **Step 1:** Viết `__tests__/us08-screen-qa-test.jsx` phủ AC1–AC8 và Review Focus 1–4.
- [ ] **Step 2:** Kiểm AC trên Android thật, mở PR `feature/US08-daily-history`.
