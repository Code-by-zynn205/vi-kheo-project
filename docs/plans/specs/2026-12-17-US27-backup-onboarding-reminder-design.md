# Thiết kế kỹ thuật – US27 Khôi phục nhanh từ Onboarding & Nhắc sao lưu định kỳ

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, tech-decision (mục 4.3), frontend-ui (mục 4.3) · **Trạng thái:** Đã chốt · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 17/12/2026

**PRD:** `docs/requirements/US27-backup-onboarding-reminder.md` · **ADR:** `docs/architecture/ADR-02-local-storage.md`, `docs/architecture/ADR-05-backup-export.md`

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Khôi phục từ Onboarding | Nút `"Khôi phục từ file sao lưu"` trên `OnboardingScreen` điều hướng `/backup?from=onboarding` thay vì nhúng `ConfirmDialog` trực tiếp vào `OnboardingScreen` | Dùng lại toàn bộ logic xác thực SHA-256, `upgradeBackupPayload`, `importSnapshotAtomic` của `BackupScreen`; tránh xung đột mock `Modal` trong suite `us03-screen-qa-test.jsx` |
| Đánh dấu xong Onboarding nguyên tử | `importSnapshotAtomic(..., options?: { markOnboardingDone?: boolean })` ghi `onboarding_done_at = COALESCE(onboarding_done_at, ?)` trong cùng `withTransactionAsync` | Bảo đảm khi khôi phục từ file sao lưu cũ có `onboardingDoneAt = null`, người dùng vẫn vào thẳng `HomeScreen` chứ không bị vòng lặp Onboarding |
| Nhắc sao lưu thuần | `src/logic/backupReminder.ts`: hàm thuần nhận `today`, `firstOpenDate`, `lastBackupDate`, `newTransactionsSinceBackup`, `totalActiveTransactions`, `snoozedUntil` | Kiểm thử đơn vị hoàn chỉnh không phụ thuộc đồng hồ máy hay DB |
| Lưu trạng thái hoãn (migration v13) | Thêm cột `settings.backup_reminder_snoozed_until TEXT` (`PRAGMA user_version = 13`); không xuất trường này trong `pickSettings()` của JSON backup | Giữ tương thích 100% SHA-256 checksum cho mọi file sao lưu v1–v12; an toàn nâng cấp cài đè APK |
| Đọc nhắc sao lưu ở Home | `useTodayTransactions.ts` gọi `getBackupReminderMetrics(today)` kiểu best-effort (`try/catch`, fallback `HIDDEN_BACKUP_REMINDER`) | Không làm hỏng màn `HomeScreen` hay các test mock cũ chỉ stub `transactions`/`budgets` |
