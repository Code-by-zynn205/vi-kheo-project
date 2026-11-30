# Sprint 4 Planning – Khép kín R1, Sao lưu dữ liệu & Chuỗi ngày ghi chép (R1.5 + R2.1)

> **Giai đoạn:** 3, 4 · **Skill:** scrum-sprint (mục 4.2) · **Trạng thái:** Đề xuất – sẵn sàng thực thi ngay sau khi Sprint 3 (`US05`, `US06`, `US04`) hoàn tất · **Phụ trách:** Coordinator & PR Lead, Trần Ninh Nhật Tân (SM) · **Cập nhật:** 01/12/2026

**Sprint Goal:** Khép kín 100% lớp dữ liệu & màn hình R1 (quyền riêng tư, giới thiệu, xoá toàn bộ dữ liệu, lịch sử theo ngày, hoàn thiện biên Q17/Q18/BR-91), đồng thời mở đầu R2 bằng sao lưu/khôi phục dữ liệu (chống mất dữ liệu `EC-10`) và thẻ chuỗi ngày ghi chép (`Streak`).

**Cổng đầu vào:** Sprint 3 (`US05`, `US06`, `US04`) `Done` · `ADR-05` được chấp nhận trước khi code `US10`.

## 1. Danh sách User Story trong Sprint 4 (13 SP)

| Thứ tự | Story | SP | Phụ thuộc | Đặc tả màn hình | PRD & Plan | Nhánh |
| :-: | :--- | :-: | :--- | :--- | :--- | :--- |
| 1 | **US20** Quyền riêng tư, giới thiệu & xoá toàn bộ dữ liệu | 2 | US01, US19, US05 | `PrivacyScreen.md`, `AboutScreen.md`, `DeleteAllDataScreen.md` | [PRD](../requirements/US20-privacy-data.md) · [Plan](../plans/2026-12-01-US20-privacy-data.md) | `feature/US20-privacy-data` |
| 2 | **US08** Xem lịch sử giao dịch theo ngày | 2 | US01, US06 | `HistoryScreen.md` | [PRD](../requirements/US08-daily-history.md) · [Plan](../plans/2026-12-01-US08-daily-history.md) | `feature/US08-daily-history` |
| 3 | **US21** Hoàn thiện biên R1 (Q17, Q18/TC17, `NewMonth`) & dọn xoá mềm 30 ngày (`BR-91`) | 2 | US02, US03, US06 | `HomeScreen.md` | [PRD](../requirements/US21-r1-polish-purge.md) · [Plan](../plans/2026-12-01-US21-r1-polish-purge.md) | `feature/US21-r1-polish-purge` |
| 4 | **US16** Chuỗi ngày ghi chép liên tục (Streak) | 2 | US01, US19 | `HomeScreen.md` (`Streak`) | [PRD](../requirements/US16-logging-streak.md) · [Plan](../plans/2026-12-01-US16-logging-streak.md) | `feature/US16-logging-streak` |
| 5 | **US10** Sao lưu & khôi phục dữ liệu (JSON / CSV) | 5 | US01, US02, US19, ADR-05 | `BackupScreen.md` | [PRD](../requirements/US10-backup-restore.md) · [Plan](../plans/2026-12-01-US10-backup-restore.md) | `feature/US10-backup-restore` |

## 2. Quy trình phân phối bot / nhóm thực hiện

Mỗi story đi trọn 4 pha chuẩn trên git worktree tách biệt:
1. **Phase 1 (`BE & Ops Builder`):** logic thuần, migration SQLite (US10 tạo `backup_records`), unit test `sql.js`.
2. **Phase 2 (`FE Builder`):** component chuẩn token (`TextField`, `DateNavigator`, `CalendarSheet`, `StreakCard`) & màn hình.
3. **Phase 3 (`QA & Reviewer`):** cross-review FE/BE & viết bộ QA screen test (`__tests__/usXX-screen-qa-test.jsx`).
4. **Phase 4 (`Coordinator & PR Lead`):** tích hợp nhánh `feature/USxx-*`, kiểm chứng toàn diện (`typecheck`, `jest`, hex audit, `sync-skills`, `expo export`), mở PR chờ chủ dự án duyệt.

## 3. Rủi ro & Biện pháp giảm thiểu

- **Migration SQLite (US10):** mọi thay đổi schema tăng `PRAGMA user_version` và phải có test cài đè từ DB cũ (`sql.js`) bảo toàn 100% dữ liệu.
- **Xoá dữ liệu nhầm (US20):** bắt buộc gõ `XOÁ` hoặc `XOA`, khoá nút đồng bộ bằng `savingRef`, chạy `withTransactionAsync` và rollback nếu lỗi.
- **Đồng bộ skill (US21):** cập nhật Q17/Q18/TC17 trong `.agents/skills/budget-logic/SKILL.md` rồi chạy `scripts/sync-skills.sh`.
