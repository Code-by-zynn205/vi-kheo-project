# US26 Tuỳ biến giờ nhắc, chế độ ngân sách tháng & Dark Mode – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, design-system (mục 4.2, 6), frontend-ui (mục 4.3, 6), budget-logic (mục 6) · **Trạng thái:** Nháp – **thực thi ở Sprint 7 khi US03, US05 `Done`** (hàng đợi mục 2a, dòng 23) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**Goal:** Cho phép đổi giờ nhắc (`HH:mm`), chuyển đổi giữa chế độ hạn mức ngày (`DAILY_ALLOWANCE`) và ngân sách tháng (`MONTHLY_ONLY`), và hỗ trợ đầy đủ giao diện tối (`SYSTEM | LIGHT | DARK`).

**Architecture:** Cập nhật token tối trong skill `design-system` + `ThemeContext` + mở rộng `computeReminderSlots(reminderTime)` + migration 2 cột mới trên `settings`.

**Tech Stack:** Expo SDK 58 + TypeScript, `expo-sqlite`, `expo-notifications`, Jest 30 + `jest-expo`.

**Spec:** docs/plans/specs/2026-12-01-US26-preferences-dark-mode-design.md
**PRD:** docs/requirements/US26-preferences-dark-mode.md
**Skill nhóm áp dụng:** tech-decision (mục 6), design-system (mục 4.2, 6), budget-logic (mục 6), frontend-ui (mục 4.3, 6), product-requirements (mục 6)

## Global Constraints

- Bắt buộc cập nhật `.agents/skills/design-system/SKILL.md` §4.2 và đồng bộ `scripts/sync-skills.sh` TRƯỚC khi code màu tối; 0 mã hex viết cứng ngoài `src/theme/`; nhánh `feature/US26-preferences-dark-mode`.

## Review Focus

1. Đổi giờ nhắc từ `21:00` → `20:30` lúc `20:45` hôm nay không bắn ngay thông báo đã qua giờ – Task 1.
2. Kiểm độ tương phản ≥ 4.5:1 cho mọi chữ trạng thái `SAFE/WARNING/OVER` trên nền thẻ tối – Task 2.
3. Chế độ `MONTHLY_ONLY` giữ nguyên `NO_BUDGET` khi chưa đặt ngân sách – Task 3.

---

### Task 1: Mở rộng `reminderSchedule`, `settings` migration & `monthlyBudgetRemaining` [budget-logic §6]
- **Files:** Modify `src/logic/reminderSchedule.ts`, `src/reminder/scheduler.ts`, `src/storage/migrations.ts`, `src/storage/settings.ts`, `src/types.ts`, `__tests__/reminderSchedule-test.ts`, `__tests__/scheduler-test.ts`.
- **Steps:** TDD cho đổi giờ nhắc `20:30`, `22:15`, biên đã qua giờ và migration `budget_mode`/`theme_mode`. Commit `feat(US26): support custom reminder time and budget/theme preference storage`.

### Task 2: Bổ sung Dark Tokens vào `design-system` skill & `ThemeContext` [design-system §4.2]
- **Files:** Modify `.agents/skills/design-system/SKILL.md` (chạy `scripts/sync-skills.sh`), `src/theme/colors.ts`; Create `src/theme/ThemeContext.tsx`.
- **Steps:** Định nghĩa `darkColors`, đồng bộ skill, bọc `ThemeProvider` ở `src/app/_layout.tsx`. Commit `feat(US26): add dark mode design tokens and ThemeContext`.

### Task 3: UI tuỳ chỉnh trên `SettingsScreen`, `DailyAllowanceCard` (`MONTHLY_ONLY`) & QA [frontend-ui §4.3, design-system §6]
- **Files:** Modify `src/screens/SettingsScreen.tsx`, `src/components/DailyAllowanceCard.tsx`, `src/screens/HomeScreen.tsx` (và các màn hình dùng `useThemeColors()`); Test `__tests__/us26-screen-qa-test.jsx`.
- **Steps:** Dựng chọn giờ nhắc, chọn chế độ ngân sách, chọn giao diện `Hệ thống | Sáng | Tối`, viết QA tests phủ AC1–AC4 và mở PR `feature/US26-preferences-dark-mode`.
