# Team Retrospective Tổng kết Dự án – Ví Khéo

> **Giai đoạn:** 6 – Validate & Showcase · **Skill:** scrum-sprint (mục 4.2) · **Trạng thái:** Đang hoàn thiện (đã có phần đúc kết chung từ lịch sử dự án; chờ 10 thành viên điền ghi nhận cá nhân sau buổi họp Retro cuối kỳ) · **Phụ trách:** Trần Ninh Nhật Tân (SM) · **Cập nhật:** 17/12/2026

## 1. Nhìn lại toàn dự án (Sprint 0 – Sprint 8c)

| Giữ (Keep) | Bỏ / Ngừng làm (Stop) | Bắt đầu làm (Start) |
| :--- | :--- | :--- |
| Quy trình AI SDLC theo cổng rõ ràng (`Đặc tả -> PRD -> SPEC -> BE TDD -> FE -> QA -> PR`), giữ cho 1.942 tests luôn xanh qua mọi đợt tích hợp | Không đẩy toàn bộ code qua một tài khoản GitHub duy nhất khi làm việc nhóm 10 người | Phân quyền nhánh & yêu cầu mỗi thành viên tự mở/review PR trên tài khoản cá nhân ngay từ Sprint 1 |
| Chia nhỏ R2/R3 thành các story `<= 5 SP`, tránh PR phình to và dễ chạy song song nhiều luồng | Không để tài liệu `README.md`, `technical-design.md`, trạng thái PRD/ADR trễ nhịp so với code | Gắn kiểm tra cập nhật tài liệu kiến trúc/PRD vào checklist bắt buộc của PR cuối mỗi Sprint |
| Kiểm thử SQLite thật bằng `sql.js` + test màn hình JSDOM ngay trong Jest | Không dồn việc thu thập bằng chứng người dùng thật (phỏng vấn `PV-xx`, test A3, dùng thử 7 ngày A4) tới sát ngày demo | Chạy bài test người dùng nhỏ theo từng tuần song song với lập trình để kiểm chứng giá trị sớm |

## 2. Đúc kết theo 4 cặp & 2 vai trò Scrum

| Vai trò / Cặp | Thành viên | Điều làm tốt | Khó khăn & Bài học cải tiến | Xác nhận cá nhân |
| :--- | :--- | :--- | :--- | :---: |
| **Product Owner** | Dương Văn Hoan | Giữ phạm vi MVP chặt (cắt Won't-have hợp lý), phân tầng R1/R2/R3 rõ ràng | Cần chốt sớm các câu hỏi Q1–Q16 trên repo để tránh chặn PRD đầu Sprint | `Cần bổ sung` |
| **Scrum Master** | Trần Ninh Nhật Tân | Điều phối lộ trình 8 Sprint mạch lạc, xây hệ thống truy vết `skill-usage-map.md` | Cần theo sát việc đóng bằng chứng Sprint Review từng Sprint và cân bằng lịch sử Git nhóm | `Cần bổ sung` |
| **Cặp Nghiên cứu** | Nguyễn Thị Thương, Nguyễn Tuấn Kiệt | Thu thập đủ khảo sát `n = 50` và nghiên cứu thứ cấp có DOI ngay Sprint 0 | Cần xuất file gốc ẩn danh, biên bản `PV-xx` và kết quả dùng thử A3/A4 lên `docs/evidence/` đúng hạn | `Cần bổ sung` |
| **Cặp UI/UX** | Lê Thị Nhật Vy, Phạm Viết Hưng | Dựng đủ 161 khung Figma, 18 luồng Prototype, 25 đặc tả và rà soát 9 lỗi UI trước demo | Cần đồng bộ token sáng/tối và đặc tả R2 ngay khi thiết kế xong trên Figma | `Cần bổ sung` |
| **Cặp Giao diện (FE)** | Lê Thị Phát, Nguyễn Đức Minh Nghĩa | Tuân thủ 100% token thiết kế (0 mã hex cứng), hoàn thành 34 màn hình (55 component) hỗ trợ Dark Mode & Modern Fintech | Cần tích hợp kiểm tra thực tế trên máy Android cấu hình thấp sớm hơn mỗi Sprint | `Cần bổ sung` |
| **Cặp Dữ liệu (BE)** | Nguyễn Thị Bình Minh, Nguyễn Diên Tiến | Thiết kế schema SQLite v1–v13 an toàn, công thức `budget-logic` sạch và 1.942 tests pass | Cần giữ tài liệu `technical-design.md` luôn khớp ngay khi tăng `PRAGMA user_version` | `Cần bổ sung` |

## 3. Kế hoạch hành động trước buổi bảo vệ

| # | Hành động cụ thể | Người phụ trách | Trạng thái |
| :-: | :--- | :--- | :---: |
| 1 | Chạy `eas build -p android --profile preview` bản cuối (sau PR #32) và kiểm thử cài đè trên điện thoại thật | Phát, Tiến | Chưa xong |
| 2 | Thực hiện test A3 (5 SV) & UAT/dùng thử (`uat-report-template.md`), lưu bằng chứng ẩn danh vào `docs/evidence/trial/` | Thương, Kiệt | Chưa xong |
| 3 | Hoàn tất file khảo sát `.csv` (đã xoá thông tin cá nhân) và ảnh chụp thị trường vào `docs/evidence/` | Thương, Kiệt | Chưa xong |
| 4 | Diễn tập demo >= 2 lần theo `demo-script.md` và quay video dự phòng 1 ngày trước buổi báo cáo | Tân, Hoan + cả nhóm | Chưa xong |
