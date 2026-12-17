# US27 Khôi phục nhanh từ Onboarding & Nhắc sao lưu định kỳ – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, tech-decision (mục 6), budget-logic (mục 4.1, 6), frontend-ui (mục 4.3, 6) · **Trạng thái:** Sẵn sàng thực thi (nhánh `feature/US27-backup-onboarding-reminder`) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 17/12/2026

**Goal:** Giúp sinh viên khôi phục dữ liệu từ file JSON ngay ở `OnboardingScreen` và nhận thẻ nhắc sao lưu định kỳ trên `HomeScreen` (khi qua >= 7 ngày có giao dịch mới hoặc >= 20 giao dịch mới chưa sao lưu, cho phép hoãn 7 ngày), hoàn toàn offline không cần đăng nhập.

**Architecture:** Hàm thuần `src/logic/backupReminder.ts` + migration SQLite `v12 -> v13` (`settings.backup_reminder_snoozed_until`) + `src/storage/backup.ts` (`getBackupReminderMetrics`, `markOnboardingDone`) + `BackupReminderCard` + nối vào `OnboardingScreen`, `BackupScreen`, `HomeScreen`.

**Tech Stack:** Expo SDK 58, React Native 0.88.1, TypeScript 6.0.3, `expo-sqlite`, Jest 30 + `jest-expo` + `sql.js`.

**Spec:** docs/plans/specs/2026-12-17-US27-backup-onboarding-reminder-design.md
**PRD:** docs/requirements/US27-backup-onboarding-reminder.md
**Skill nhóm áp dụng:** tech-decision (mục 6), budget-logic (mục 4.1, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.2, 4.3, 6), product-requirements (mục 6)

## Global Constraints

- Chỉ dùng công nghệ, phiên bản và thư viện có trong `docs/architecture/technical-design.md` mục 1 và mục 6; không thêm máy chủ, đăng nhập, dịch vụ trả phí (`tech-decision` mục 6).
- Đường dẫn file theo `technical-design.md` mục 2; lệnh chạy/test/build theo mục 4 (`tech-decision` mục 6).
- Hàm trong `src/logic/` là hàm thuần, nhận `today` làm tham số, không tự đọc giờ máy (`budget-logic` mục 6).
- 100% token trong `src/theme/` (0 mã hex cứng, 0 `fontWeight` cứng), vùng bấm >= 48 x 48 (`design-system` mục 4.2, 4.3, 6).
- Không xuất `installId` hoặc dữ liệu định danh ra file backup (`BR-128`), giữ nguyên tính tương thích JSON/checksum với các phiên bản v1–v12.

---

### Task 1: Hàm thuần đánh giá nhắc sao lưu (`src/logic/backupReminder.ts`) [budget-logic §6, test-driven-development]

**AC trong PRD:** AC5, AC6, AC7 (`docs/requirements/US27-backup-onboarding-reminder.md`) · **Test case:** BR1–BR8

**Files:**
- Test: `__tests__/backupReminder-test.ts`
- Create: `src/logic/backupReminder.ts`

- [ ] Viết test fail cho `daysBetween`, `nextBackupSnoozeDate`, `evaluateBackupReminder` (BR1–BR8) và `formatBackupReminderSubtitle`.
- [ ] Cài đặt `src/logic/backupReminder.ts` và chạy PASS.

### Task 2: Migration v12 -> v13, `Settings`, `src/storage/backup.ts` [budget-logic §4.1, tech-decision §6]

**AC trong PRD:** AC3, AC6, AC7, AC8

**Files:**
- Modify: `src/types.ts`, `src/storage/migrations.ts`, `src/storage/settings.ts`, `src/logic/backup.ts`, `src/storage/backup.ts`
- Modify tests: `__tests__/migrations-test.ts`, `__tests__/storage-appMeta-test.ts`, `__tests__/storage-reset-test.ts`, `__tests__/us01-storage-qa-test.ts`
- Create test: `__tests__/storage-backup-reminder-test.ts`

- [ ] Nâng `CURRENT_SCHEMA_VERSION = 13` (thêm `settings.backup_reminder_snoozed_until TEXT` idempotent), giữ tương thích checksum backup v1–v12.
- [ ] Bổ sung `getBackupReminderMetrics`, cập nhật `recordBackup` (xoá snooze khi `EXPORT_JSON_FULL`) và `importSnapshotAtomic` (xoá snooze + `options.markOnboardingDone`).
- [ ] Cập nhật test fixture v13 và bổ sung `__tests__/storage-backup-reminder-test.ts`, chạy PASS.

### Task 3: UI `BackupReminderCard`, `OnboardingScreen`, `BackupScreen`, `HomeScreen` & QA [frontend-ui §4.3, design-system §4.2, §4.3, §6]

**AC trong PRD:** AC1 – AC8

**Files:**
- Create: `src/components/BackupReminderCard.tsx`
- Modify: `src/screens/OnboardingScreen.tsx`, `src/screens/BackupScreen.tsx`, `src/hooks/useTodayTransactions.ts`, `src/screens/HomeScreen.tsx`
- Test: `__tests__/us27-screen-qa-test.jsx`

- [ ] Dựng `BackupReminderCard` dùng 100% token theme (hỗ trợ Light & Dark Mode).
- [ ] Cập nhật `OnboardingScreen` (nút `"Khôi phục từ file sao lưu"`), `BackupScreen` (`from=onboarding`), `useTodayTransactions` & `HomeScreen` (`restoredCount` Snackbar + `BackupReminderCard` + snooze 7 ngày).
- [ ] Viết `__tests__/us27-screen-qa-test.jsx` phủ toàn bộ AC1–AC8 và kiểm tra 0 hex/fontWeight cứng.
- [ ] Chạy toàn bộ cổng kiểm chứng (`typecheck`, full `jest`, `sync-skills.sh --check`, `expo export --platform android`), dọn thư mục `dist/` tạm và commit.
