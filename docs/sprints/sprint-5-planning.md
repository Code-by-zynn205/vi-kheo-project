# Sprint 5 Planning – Khoản định kỳ, Dành sẵn tiền trọ & Báo cáo nâng cao (R2.1)

> **Giai đoạn:** 3, 4 · **Skill:** scrum-sprint (mục 4.2) · **Trạng thái:** Đề xuất – sẵn sàng thực thi sau Sprint 4 · **Phụ trách:** Coordinator & PR Lead, Trần Ninh Nhật Tân (SM) · **Cập nhật:** 01/12/2026

**Sprint Goal:** Giải quyết triệt để điểm đau "hụt tiền trọ giữa/cuối tháng" của sinh viên ở trọ bằng hệ thống khoản định kỳ (`US09a`) và chế độ dành sẵn tiền cố định vào hạn mức ngày (`US09b` – công thức 10.2), đồng thời mở rộng báo cáo đa kỳ & xem chi tiết từng danh mục (`US25`).

**Cổng đầu vào:** Sprint 3 (`US04`, `US05`, `US06`) và Sprint 4 (`US08`, `US10`, `US21`) `Done` · Q9 đã chốt theo đề xuất.

## 1. Danh sách User Story trong Sprint 5 (13 SP)

| Thứ tự | Story | SP | Phụ thuộc | Đặc tả màn hình | PRD & Plan | Nhánh |
| :-: | :--- | :-: | :--- | :--- | :--- | :--- |
| 1 | **US09a** Quy tắc giao dịch định kỳ & xác nhận phát sinh | 5 | US01, US05, US06 | `RecurringListScreen.md` | [PRD](../requirements/US09a-recurring-rules.md) · [Plan](../plans/2026-12-01-US09a-recurring-rules.md) | `feature/US09a-recurring-rules` |
| 2 | **US09b** Dành sẵn khoản cố định trong hạn mức ngày (công thức 10.2) | 3 | US02, US03, US09a | `RecurringListScreen.md` §1.4 | [PRD](../requirements/US09b-reserve-fixed-costs.md) · [Plan](../plans/2026-12-01-US09b-reserve-fixed-costs.md) | `feature/US09b-reserve-fixed-costs` |
| 3 | **US25** Báo cáo nâng cao (chi tiết danh mục, chọn kỳ quá khứ & thu–chi) | 5 | US04, US06, US07, US08 | `ReportCategoryDetailScreen.md` | [PRD](../requirements/US25-advanced-reports.md) · [Plan](../plans/2026-12-01-US25-advanced-reports.md) | `feature/US25-advanced-reports` |

## 2. Điểm chú ý kỹ thuật & Kiến trúc

- **Chống trừ đúp ở `US09b` (TC22):** đảm bảo khi sinh viên xác nhận đóng tiền trọ đúng ngày tới hạn (`POSTED`), khoản đó lập tức rời khỏi `reservedFixedCosts` để không bị trừ cả ở `Dành sẵn` lẫn `Đã chi hôm nay`.
- **Mở rộng `US10` Backup Payload:** khi thêm bảng `recurring_rules` và `recurring_occurrences`, bổ sung mảng dữ liệu tương ứng vào `BackupPayload` (`src/logic/backup.ts`) và bước nâng cấp schema trong `upgradeBackupPayload()` để sao lưu vẫn bảo toàn toàn bộ dữ liệu R2.
- **Song song hoá an toàn:** `US25` chỉ phụ thuộc `US04` + `US06` + `US08`, có thể chạy song song hoặc nối tiếp ngay sau `US09a/b` mà không xung đột file.
