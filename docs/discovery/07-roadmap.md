# 07. Lộ trình & Definition of Done

> **Giai đoạn:** GĐ1 – Discovery (Sprint 0), cập nhật mỗi Sprint · **Skill:** product-discovery (mục 4) · **Trạng thái:** Đã cập nhật tới R2 (PR #32) – chờ hoàn tất bằng chứng dùng thử A3/A4 · **Phụ trách:** Trần Ninh Nhật Tân (SM), Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

## 1. Lộ trình

| Giai đoạn | Sprint | Thời gian | Sprint Goal | User Story | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- |
| GĐ1 – Discovery | **Sprint 0** | 07/11 – 14/11 | Chốt vấn đề, persona, Backlog, bộ Skill AI | — | Xong |
| GĐ2 – Xây dựng MVP | **Sprint 1** | 15/11 – 23/11 | Thiết kế Figma (161 khung), `data-analysis.md`, `design-system`; US01 chuyển đầu Sprint 2 | US01 *(chuyển)* | Xong (phần thiết kế & dữ liệu) |
| | **Sprint 2** | 24/11 – 01/12 | SV ghi được khoản chi/thu, đặt ngân sách, thấy "Hôm nay còn được tiêu" & màn đo A4 | US01, US02, US03, US19, US07 | **Xong** (PR #7–#11) |
| | **Sprint 3** | 01/12 – 04/12 | Nhắc 21:00, sửa/xoá hoàn tác 8s, báo cáo danh mục | US05, US06, US04 | **Xong** (PR #14–#16) |
| | **Sprint 4–8b (Mở rộng R1.5 & R2)** | 04/12 – 05/12 | Khép kín R1 (`US20`, `US08`, `US21`) và hoàn thiện toàn bộ R2 offline (`US16`, `US10`, `US09a/b`, `US25`, `US11`, `US22a/b`, `US24`, `US23`, `US14`, `US26`, `US15`, `US12`, `US13a/b`) + sửa 9 lỗi UI trước demo | 19 US mở rộng + `UI-BUG-01..09` | **Xong** (PR #17–#32) |
| GĐ3 – Kiểm chứng & Demo | **Hoàn tất & Demo** | Sau 05/12 | Chạy UAT / dùng thử 7 ngày (A3, A4), đóng gói APK bản cuối, tổng kết báo cáo & demo | — | **Đang làm** (còn bằng chứng dùng thử & APK cuối) |

*Sprint 1 dài 9 ngày, Sprint 2 dài 10 ngày, Sprint 3 dài 9 ngày (không đúng 7 ngày) do bám theo lịch báo cáo với giảng viên. Nếu lịch giảng viên thay đổi, SM dời ngày cho khớp.*

### Chi tiết từng Sprint

**Sprint 0 – Discovery (07/11 – 14/11)** – Xong
Khảo sát 50 SV · phỏng vấn (đang tiếp tục) · 8 tài liệu `docs/discovery` · 6 Skill AI · slide báo cáo. Báo cáo: [sprint-0-review.md](../sprints/sprint-0-review.md).

**Sprint 1 – Ghi chi tiêu (15/11 – 23/11)**
- Chốt công nghệ ([frontend-ui](../../.agents/skills/frontend-ui/SKILL.md) mục 4.1), dựng dự án, token màu/chữ.
- US01: `HomeScreen` khung + `AddExpenseScreen` + 6 danh mục + lưu trên máy.
- Test giả định A3 với 5 SV bằng bản HTML `HomeScreen`.
- Hoàn tất phỏng vấn, thay trích dẫn thật vào Persona.

**Sprint 2 – Ngân sách (24/11 – 03/12)**
- US02 `BudgetScreen` · US03 `DailyAllowanceCard` có công thức và màu · US07 khoản thu.
- Unit test đủ bảng test case của `budget-logic`.
- **Trước 03/12:** đóng gói bản build dùng thử (US01, US02, US03, US07), tuyển 20 SV (tối thiểu 5), hướng dẫn cài đặt.

**Sprint 3 – Báo cáo & demo (04/12 – 12/12)**
- **04/12:** phát bản build Sprint 2 cho SV, bắt đầu 7 ngày dùng thử (đến 10/12).
- US04 `ReportScreen` · US05 nhắc 21:00 · US06 sửa/xoá. Xong tính năng nào thì cập nhật cho người dùng thử, ghi lại ngày cập nhật.
- 11/12 – 12/12: tổng hợp kết quả A4, chuẩn bị demo và báo cáo tổng kết.

## 2. Lịch sự kiện Scrum mỗi Sprint

| Sự kiện | Khi nào | Thời lượng |
| :--- | :--- | :--- |
| Sprint Planning | Ngày đầu Sprint | ~1 giờ |
| Daily Scrum | Mỗi ngày | 15 phút |
| Sprint Review (demo cho PO) | Ngày cuối Sprint | ~45 phút |
| Sprint Retrospective | Sau Review | ~30 phút |

## 3. Definition of Done

Một User Story chỉ được coi là **Done** khi đủ cả 5 điều:

1. **Đạt tiêu chí chấp nhận** – mọi AC trong [06-journey-features.md](06-journey-features.md) mục 5 đều qua.
2. **Chạy trên điện thoại thật** – không chỉ trên trình giả lập.
3. **Đúng design system** – màu, chữ, component theo [design-system](../../.agents/skills/design-system/SKILL.md).
4. **Code đã review** – qua Pull Request, ít nhất 1 người ở cặp khác duyệt; phần tính tiền có unit test.
5. **Trello cập nhật** – thẻ đã sang cột Done.

*Slide Canva trang 17 đang ghi 4 điều (thiếu "đúng design system" và unit test) – cần sửa cho khớp.*
