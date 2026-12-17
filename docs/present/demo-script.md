# Kịch bản demo – Ví Khéo

> **Giai đoạn:** 5 – Present full product · **Skill:** demo-present (mục 4) · **Trạng thái:** Sẵn sàng diễn tập trên điện thoại Android thật (chờ điền mã APK build cuối & link video dự phòng) · **Phụ trách:** Trần Ninh Nhật Tân (SM), Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

- **Bản demo:** nhánh `main` @ `9aaa8aa` (PR #32 + US27 + UI Redesign Modern Fintech, SQLite schema v13) / bản build `com.vikheo.app` (`Cần bổ sung` link APK EAS) · **Thiết bị:** `Cần bổ sung` (điện thoại Android thật)
- **Người cầm máy:** `Cần bổ sung` · **Người thuyết minh:** `Cần bổ sung`
- **Tổng thời lượng:** 7 phút (5 phút MVP lõi theo hành trình Persona Minh + 2 phút điểm nhấn R2) · **Video dự phòng:** `Cần bổ sung` (quay trước buổi bảo vệ 1 ngày)

## 1. Dữ liệu chuẩn bị sẵn

<!-- Bộ giao dịch mẫu cố định, không phải dữ liệu của người thật. -->

- **Ngân sách tháng:** `3.000.000đ` (nhập ở bước Onboarding hoặc tab Ngân sách).
- **Ví mặc định:** `Ví chính` (Tiền mặt) + ví phụ `Ngân hàng` (số dư ban đầu `1.500.000đ`).
- **Khoản mẫu có sẵn từ các ngày trước (để Báo cáo & Lịch sử có dữ liệu thật):**

| Ngày | Loại | Danh mục | Số tiền | Ghi chú |
| :--- | :--- | :--- | --: | :--- |
| Đầu tháng | Chi | Nhà trọ & Điện nước | 1.200.000đ | Tiền trọ tháng |
| Hôm qua | Chi | Ăn uống | 45.000đ | Cơm trưa + trà đá |
| Hôm qua | Chi | Di chuyển | 20.000đ | Gửi xe + xăng |
| Hôm nay (demo trực tiếp) | Chi | Ăn uống | 35.000đ | Phở sáng (bấm trực tiếp < 5s) |
| Hôm nay (demo trực tiếp) | Thu | Thu nhập | 500.000đ | Làm thêm cuối tuần |

## 2. Các bước

| # | Thao tác trên máy | Thuyết minh (1–2 câu) | User Story · AC | Thời gian |
| :-: | :--- | :--- | :--- | :---: |
| 1 | Mở app lần đầu (bản sạch) -> lướt qua 3 màn Onboarding (chỉ nút khôi phục nhanh từ file JSON nếu đổi máy, `US27`) -> đặt ngân sách `3.000.000đ` -> bấm `Bắt đầu dùng` | Ví Khéo không yêu cầu đăng nhập, 100% lưu trên máy. Đặt ngân sách 1 bước để tính ngay hạn mức mỗi ngày; đổi máy có thể khôi phục ngay tại Onboarding. | US03 (Onboarding) · US02 AC1 · US27 | 40 giây |
| 2 | Chỉ thẻ **Hôm nay còn được tiêu** trên `HomeScreen` | Điểm khác biệt lớn nhất: sinh viên không cần nhìn biểu đồ phức tạp, chỉ cần 1 con số duy nhất để quyết định có nên mua món tiếp theo hay không. | US03 · AC1, AC3 | 30 giây |
| 3 | Chạm `+ Ghi khoản chi` -> bấm `35000` trên bàn phím số -> giữ danh mục mặc định `Ăn uống` -> bấm `Lưu khoản chi` | Đúng mục tiêu HMW1: **3 chạm, dưới 5 giây** — mở lên là gõ số tiền ngay, hạn mức hôm nay tự trừ ngay `35.000đ`. | US01 · AC1, AC2, AC6, AC8 | 20 giây |
| 4 | Chạm `+ Ghi khoản chi` -> chuyển sang `Thu` -> nhập `500000` -> `Lưu khoản thu` | Khi có lương làm thêm hoặc tiền nhà gửi thêm, hạn mức ngày tự động cập nhật tăng tương ứng. | US07 · AC1, AC3 | 25 giây |
| 5 | Chạm vào khoản `35.000đ` vừa ghi -> sửa thành `40.000đ` -> lưu; tiếp tục chạm vào khoản đó bấm `Xoá khoản này` -> bấm `Hoàn tác` trên thanh thông báo 8 giây | Nhập nhầm sửa ngay không bị khoá ngày, xoá nhầm có Hoàn tác trong 8 giây thay cho hộp xác nhận rườm rà. | US06 · AC1, AC4, AC5 | 35 giây |
| 6 | Chạm `Xem các ngày trước` -> lướt lịch ngày -> gõ từ khoá / lọc `#tag` | Sinh viên tra cứu lại chi tiêu bất kỳ ngày nào hoặc tìm theo nhãn rất nhanh. | US08 · US24 | 30 giây |
| 7 | Chuyển tab **Báo cáo** -> xem `ReportKpiBanner`, biểu đồ xu hướng `SpendingTrendChart`, `DonutChart` + `AllocationBar` và chạm 1 danh mục xem chi tiết | Trả lời câu hỏi "Tiền đã đi đâu?": nhìn nhanh KPI, xu hướng chi tiêu, cơ cấu danh mục và bấm xem từng khoản. | US04 · US25 · UI Redesign | 30 giây |
| 8 | Vào **Cài đặt**: bật nhắc ghi chép buổi tối, bật thử **Dark Mode**, mở **Thông tin dùng thử** (`US19`) | Màn Thông tin dùng thử chỉ đếm số ngày có ghi chép, tuyệt đối ẩn số tiền để bảo vệ quyền riêng tư khi thu thập phản hồi A4. | US05 · US19 · US26 | 40 giây |
| 9 | Giới thiệu nhanh các tính năng mở rộng R2 từ tab Ngân sách, Trang chủ & Cài đặt: Khoản định kỳ dành sẵn tiền trọ (`US09`), Chia tiền nhóm phòng trọ (`US15`), Vay mượn (`US12`), Đa ví (`US13`), Sao lưu JSON/CSV & thẻ nhắc sao lưu định kỳ (`US10`, `US27`) | Ngoài MVP lõi, nhóm đã mở rộng trọn bộ R2 chạy offline trên SQLite v13 để giải quyết thực tế sinh viên ở trọ chung và đổi máy không mất dữ liệu. | US09, US10, US12, US13, US15, US27 | 60 giây |
| 10 | Bấm `Sao lưu` xuất thử file JSON và tổng kết slide | Mọi dữ liệu đều nằm trong tay sinh viên, xuất/nhập nguyên vẹn không cần tài khoản đám mây. | US10 · BR-92, BR-93 | 30 giây |

## 3. Câu hỏi có thể gặp

| Câu hỏi của giảng viên / phản biện | Người trả lời | Ý chính |
| :--- | :--- | :--- |
| Vì sao không làm liên kết ngân hàng hay AI quét hoá đơn (OCR)? | PO (Dương Văn Hoan) | Xếp Won't-have (`06-journey-features.md` mục 3): liên kết ngân hàng phức tạp bảo mật không kịp 6 tuần; SV ăn quán bình dân, gửi xe hiếm hoá đơn giấy (N3), và mục tiêu cốt lõi là tập trung tốc độ ghi < 5 giây. |
| Công thức tính "Hôm nay còn được tiêu" xử lý thế nào nếu chi lố hoặc có tiền trọ cố định? | BE Lead (Bình Minh / Tiến) | Tính động từ Quỹ còn lại đầu ngày chia số ngày còn lại (không lưu cứng số dư — BR-06), trừ sẵn khoản cố định nếu bật US09b, có 5 trạng thái màu và qua đủ TC1–TC17 (`budget-logic`). |
| Nhóm ứng dụng AI vào SDLC thế nào để tránh AI viết code sai quy tắc? | SM / Coordinator (Tân) | Nhóm xây bộ **24 AI Skills** (`.agents/skills/`) kèm cổng kiểm tra bắt buộc theo 5 giai đoạn: phải có đặc tả màn hình & PRD trước khi sinh spec/plan, TDD với `sql.js`, và cross-review + JSDOM QA trước khi merge 32 PRs (`skill-usage-map.md`). |
| Việc phân công 10 thành viên thế nào khi lịch sử Git tập trung chủ yếu ở vài tài khoản? | SM (Trần Ninh Nhật Tân) | Trình bày trung thực bảng phân công trong `final-report.md` mục 4 (Trello, nghiên cứu khảo sát, thiết kế 161 khung Figma, đối chiếu QA và tài liệu), đồng thời nêu bài học cần quy chuẩn push Git từ từng nhánh cá nhân sớm hơn. |
