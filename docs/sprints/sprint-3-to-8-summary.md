# Tổng hợp Sprint Review (Sprint 3 – Sprint 8c · Mở rộng R1 & R2)

> **Giai đoạn:** 4 – Vibe Code · **Skill:** scrum-sprint (mục 4.2) · **Trạng thái:** Đã hoàn thành 100% mã nguồn tới `main` @ `9aaa8aa` (còn mục Cần bổ sung bằng chứng cá nhân trên Trello) · **Phụ trách:** Trần Ninh Nhật Tân (SM), Coordinator & PR Lead · **Cập nhật:** 17/12/2026

*(Sprint 0 xem [sprint-0-review.md](sprint-0-review.md); Sprint 1 tập trung Design & Data cho US01 và chuyển code US01 sang đầu Sprint 2 như ghi nhận ở [00-master-plan.md](../plans/00-master-plan.md) mục 1; Sprint 2 xem [sprint-2-review.md](sprint-2-review.md).)*

## 1. Kết quả theo từng Sprint (Sprint 3 – Sprint 8c)

| Sprint | Lớp | Sprint Goal | User Story đã giao | SP hoàn thành | Pull Requests | Trạng thái |
| :-: | :-: | :--- | :--- | :-: | :--- | :-: |
| **Sprint 3** | R1 Core | Nhắc ghi chép 21:00, sửa/xoá hoàn tác 8s, báo cáo theo danh mục | `US05` (3), `US06` (3), `US04` (5) | **11 / 11** | PR #14, #15, #16 | **Đạt** |
| **Sprint 4** | R1.5 + R2.1 | Khép kín R1 (riêng tư, lịch sử ngày, Q17/Q18, dọn 30 ngày), thêm Streak & Sao lưu | `US20` (2), `US08` (2), `US21` (2), `US16` (2), `US10` (5) | **13 / 13** | PR #17, #18, #19, #21 | **Đạt** |
| **Sprint 5** | R2.1 | Khoản định kỳ, dành sẵn chi phí cố định (công thức 10.2) & báo cáo nâng cao | `US09a` (5), `US09b` (3), `US25` (5) | **13 / 13** | PR #20, #23 | **Đạt** |
| **Sprint 6** | R2.2 | Mục tiêu tiết kiệm, ghi quá khứ `<= 60 ngày`, chia nhiều danh mục, `#tag` & tìm kiếm | `US11` (5), `US22a` (2), `US22b` (3), `US24` (3) | **13 / 13** | PR #22, #24, #26 | **Đạt** |
| **Sprint 7** | R2.2b | Danh mục tự tạo 2 cấp, hạn mức danh mục, tuỳ chỉnh giờ nhắc, `MONTHLY_ONLY` & Dark Mode | `US23` (5), `US14` (5), `US26` (3) | **13 / 13** | PR #28, #31 | **Đạt** |
| **Sprint 8a** | R2.3 | Chia tiền nhóm phòng trọ + gợi ý thanh toán, theo dõi vay mượn bạn bè | `US15` (5), `US12` (5) | **10 / 10** | PR #25, #27 | **Đạt** |
| **Sprint 8b** | R2.3 | Đa ví (tiền mặt/ngân hàng/ví điện tử), chuyển tiền nguyên khối & đối chiếu số dư | `US13a` (5), `US13b` (3) | **8 / 8** | PR #32 | **Đạt** |
| **Sprint 8c** | R2.4 | Khôi phục nhanh từ Onboarding & Thẻ nhắc sao lưu định kỳ trên Trang chủ | `US27` (3) | **3 / 3** | `efaa1b4` | **Đạt** |
| **Đợt Audit & Đồng bộ** | Quality | Soát giao diện 360px toàn app, tinh gọn 24 skill & sửa 9 lỗi UI (`UI-BUG-01..09`) | Đồng bộ Figma/Skill + `SPEC-UI-BUGS-PRE-DEMO` | — | PR #29, #30 | **Đạt** |
| **UI Redesign** | Quality | Nâng cấp giao diện Modern Fintech, biểu đồ tương tác (`SpendingTrendChart`, `ReportKpiBanner`, `AllocationBar`) | Đồng bộ Token & 34 màn hình | — | `dc19b13`, `9aaa8aa` | **Đạt** |

**Tổng kết Sprint 2 – 8c:** **28/28 User Story R1 + R2** hoàn thành (**94/94 Story Point** kế hoạch R1+R2, qua PR #7–#32, `US27` & `UI Redesign`).

## 2. Truy vết Skill & Chất lượng đầu ra

- Mọi đợt phát triển đều tuân thủ chuỗi: `SPEC` (`product-requirements`) -> `BE & Ops` (`budget-logic`, `test-driven-development`) -> `FE` (`frontend-ui`, `design-system`) -> `QA & Reviewer` (`verify-change`, `requesting-code-review`) -> `Coordinator PR` (`finishing-a-development-branch`).
- Số liệu kiểm thử tăng trưởng liên tục: từ 31 suites / 309 tests (cuối Sprint 2) lên **91 suites / 1.942 tests** (trên `main` @ `9aaa8aa`), 0 lỗi TypeScript.

## 3. Việc tồn đọng chuyển sang giai đoạn Hoàn tất & Demo (Tuần 5–6)

1. Xuất bản APK cuối cùng sau PR #32 qua `eas build -p android --profile preview` và cài thử trên Android thật.
2. Thu thập kết quả test A3 (5 SV) & dùng thử UAT/A4 (tối thiểu 5 SV) lưu vào `docs/evidence/trial/`.
3. Hoàn thiện bằng chứng đóng góp trên Trello & xác nhận cá nhân của đủ 10 thành viên trong `docs/present/final-report.md` và `docs/present/team-retrospective.md`.
