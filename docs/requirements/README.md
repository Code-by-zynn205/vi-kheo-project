# Danh sách PRD

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 5) · **Phụ trách:** Coordinator & PR Lead, PA · **Cập nhật:** 01/12/2026

**Đọc trước khi viết PRD:** [po-decision-proposals.md](po-decision-proposals.md) – đề xuất và chốt các câu hỏi Q1–Q20; [data-analysis.md](data-analysis.md) – 32 thực thể, ràng buộc, ma trận đọc/ghi, quy tắc nghiệp vụ `BR-01`–`BR-130`, trường hợp biên `EC-01`–`EC-27`.

Mỗi User Story trước khi code phải có PRD (`AGENTS.md` quy tắc 1). Bảng xếp theo **thứ tự hàng đợi code** ([00-master-plan.md](../plans/00-master-plan.md) mục 2a), không theo số mã US.

## 1. Sprint 2 – 3 (MVP lõi – R1)

| # | User Story | PRD | Sprint | Trạng thái | Plan |
| :-: | :--- | :--- | :-: | :--- | :--- |
| 1 | US01 – Ghi khoản chi | [US01-add-expense.md](US01-add-expense.md) | 2 | Done (PR #7) | [Xong](../plans/2026-11-26-US01-add-expense.md) |
| 2 | US02 – Ngân sách tháng | [US02-monthly-budget.md](US02-monthly-budget.md) | 2 | Done (PR #9) | [Xong](../plans/2026-11-26-US02-monthly-budget.md) |
| 3 | US03 – Hôm nay còn được tiêu | [US03-daily-allowance.md](US03-daily-allowance.md) | 2 | Done (PR #10) | [Xong](../plans/2026-11-26-US03-daily-allowance.md) |
| 4 | US19 – Thông tin dùng thử | [US19-trial-info.md](US19-trial-info.md) | 2 | Done (PR #8) | [Xong](../plans/2026-11-26-US19-trial-info.md) |
| 5 | US07 – Ghi khoản thu (+ EAS APK) | [US07-add-income.md](US07-add-income.md) | 2 | Done (PR #11) | [Xong](../plans/2026-11-26-US07-add-income.md) |
| 6 | US05 – Nhắc ghi chép mỗi tối | [US05-evening-reminder.md](US05-evening-reminder.md) | 3 | Chờ review (chủ dự án duyệt Sprint 3 01/12) | [Chờ review](../plans/2026-11-26-US05-evening-reminder.md) |
| 7 | US06 – Sửa / xoá giao dịch | [US06-edit-delete-transaction.md](US06-edit-delete-transaction.md) | 3 | Chờ duyệt (Q7, Q15) | [Nháp](../plans/2026-11-26-US06-edit-delete-transaction.md) |
| 8 | US04 – Báo cáo theo danh mục | [US04-category-report.md](US04-category-report.md) | 3 | Chờ duyệt | [Nháp](../plans/2026-11-26-US04-category-report.md) |

## 2. Sprint 4 – 5 (Hoàn tất R1 & Mở rộng R2.1 – đã có PRD & Plan)

| # | User Story | PRD | Sprint | Trạng thái | Plan |
| :-: | :--- | :--- | :-: | :--- | :--- |
| 9 | US20 – Quyền riêng tư, giới thiệu & xoá toàn bộ dữ liệu | [US20-privacy-data.md](US20-privacy-data.md) | 4 | Chờ duyệt (mới 01/12) | [Nháp](../plans/2026-12-01-US20-privacy-data.md) |
| 10 | US08 – Xem lịch sử theo ngày | [US08-daily-history.md](US08-daily-history.md) | 4 | Chờ duyệt (mới 01/12) | [Nháp](../plans/2026-12-01-US08-daily-history.md) |
| 11 | US21 – Hoàn thiện biên R1 (Q17, Q18, `NewMonth`) & dọn xoá mềm 30 ngày | [US21-r1-polish-purge.md](US21-r1-polish-purge.md) | 4 | Chờ duyệt (mới 01/12) | [Nháp](../plans/2026-12-01-US21-r1-polish-purge.md) |
| 12 | US16 – Chuỗi ngày ghi chép liên tục (Streak) | [US16-logging-streak.md](US16-logging-streak.md) | 4 | Chờ duyệt (mới 01/12) | [Nháp](../plans/2026-12-01-US16-logging-streak.md) |
| 13 | US10 – Sao lưu & khôi phục dữ liệu (JSON/CSV) | [US10-backup-restore.md](US10-backup-restore.md) | 4 | Chờ duyệt (ADR-05) | [Nháp](../plans/2026-12-01-US10-backup-restore.md) |
| 14 | US09a – Quy tắc giao dịch định kỳ & xác nhận phát sinh | [US09a-recurring-rules.md](US09a-recurring-rules.md) | 5 | Chờ duyệt (mới 01/12) | [Nháp](../plans/2026-12-01-US09a-recurring-rules.md) |
| 15 | US09b – Dành sẵn khoản cố định trong hạn mức ngày | [US09b-reserve-fixed-costs.md](US09b-reserve-fixed-costs.md) | 5 | Chờ duyệt (Q9, 10.2) | [Nháp](../plans/2026-12-01-US09b-reserve-fixed-costs.md) |
| 16 | US25 – Báo cáo nâng cao (chi tiết danh mục, chọn kỳ, thu–chi) | [US25-advanced-reports.md](US25-advanced-reports.md) | 5 | Chờ duyệt (mới 01/12) | [Nháp](../plans/2026-12-01-US25-advanced-reports.md) |

## 3. Sprint 6 – 11 (R2.2, R2.3 & R3 – viết đặc tả `.md` + PRD trước từng Sprint)

Chi tiết phạm vi, phụ thuộc, nhóm khung Figma (`M2+`, `M8`, `M10`–`M17`) và điều kiện mở khoá nằm trong [06-journey-features.md](../discovery/06-journey-features.md) mục 4.2, [00-master-plan.md](../plans/00-master-plan.md) mục 2a & 4a và [sprint-6-to-11-roadmap.md](../sprints/sprint-6-to-11-roadmap.md):

- **Sprint 6 (R2.2):** `US11` Mục tiêu tiết kiệm · `US22a` Ghi quá khứ & loại báo cáo · `US22b` Chia nhiều danh mục · `US24` Nhãn & tìm kiếm
- **Sprint 7 (R2.2b):** `US23` Danh mục tự tạo & danh mục thu · `US14` Hạn mức danh mục · `US26` Đổi giờ nhắc, `MONTHLY_ONLY` & Dark Mode
- **Sprint 8a – 8b (R2.3):** `US15` Chia tiền phòng trọ · `US12` Vay mượn bạn bè · `US13a` Đa ví · `US13b` Chuyển tiền & đối chiếu số dư
- **Sprint 9 – 11 (R3 – chặn bởi ADR-06 & Q14):** `US17a–d` (Đăng nhập, Đồng bộ, Sổ chung, Xoá tài khoản) · `US18a–d` (Web Admin 2FA/RBAC, Metrics/Feedback, Content/Config, Support/DataRequest)
