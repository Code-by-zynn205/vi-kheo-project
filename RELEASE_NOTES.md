# Release Notes – Ví Khéo

- **Phiên bản:** `1.0.0` (Android Package: `com.vikheo.app`, `versionCode: 1`)
- **Nền tảng:** Android (Expo SDK 58 · React Native 0.88.1 · SQLite cục bộ `expo-sqlite`)
- **Trạng thái phát hành:** Mã nguồn hoàn chỉnh R1 + R2 trên nhánh `main` (`9aaa8aa`, PR #32 + US27 + UI Redesign Modern Fintech); chờ xuất bản APK cuối cùng qua `eas build -p android --profile preview`

---

## Tổng quan phiên bản 1.0.0 (R1 MVP + R2 Mở rộng Offline)

**Ví Khéo** là ứng dụng quản lý chi tiêu tối giản dành cho sinh viên Việt Nam: ghi khoản chi trong <= 3 thao tác (< 5 giây), luôn hiển thị rõ con số **"Hôm nay còn được tiêu bao nhiêu"**, hoạt động **100% offline trên máy, không quảng cáo, không cần đăng nhập**.

### 1. Tính năng cốt lõi MVP (R1 – Sprint 2 đến Sprint 4)
- **Ghi chi / thu siêu tốc (`US01`, `US07`):** Mở app chạm `+ Ghi khoản chi` là focus sẵn ô số tiền, bàn phím số tích hợp phím `000`, 6 danh mục sinh viên (mặc định `Ăn uống`), định dạng `35.000đ`, chống bấm đúp.
- **Ngân sách tháng & Hạn mức ngày (`US02`, `US03`, `US21`):** Tính tự động số tiền được tiêu hôm nay theo số ngày còn lại trong tháng, 5 trạng thái màu cảnh báo (`SAFE`, `WARNING`, `OVER`, `OUT_OF_BUDGET`, `NO_BUDGET`), gợi ý dùng lại ngân sách tháng trước, tự động dọn bản ghi xoá mềm quá 30 ngày.
- **Báo cáo danh mục & Lịch sử theo ngày (`US04`, `US08`):** Biểu đồ `DonutChart` phân bổ chi tiêu tuần/tháng, xem lịch sử từng ngày với `CalendarSheet` (lịch bắt đầu Thứ Hai).
- **Sửa / Xoá Hoàn tác 8 giây & Nhắc ghi chép 21:00 (`US05`, `US06`):** Sửa nhanh số tiền/danh mục/ghi chú; xoá có `Snackbar` "Hoàn tác" 8 giây; nhắc ghi chép mỗi tối (bỏ qua nếu hôm nay đã ghi).
- **Minh bạch dữ liệu & Hỗ trợ dùng thử (`US19`, `US20`):** Màn hình `Thông tin dùng thử` (đo ngày ghi chép không lộ số tiền), `Quyền riêng tư`, `Giới thiệu`, `Xoá toàn bộ dữ liệu` (nhập `XOÁ` hoặc `XOA`).

### 2. Tính năng mở rộng Offline (R2 – Sprint 4 đến Sprint 8c + Nâng cấp giao diện)
- **Thói quen & An toàn dữ liệu (`US16`, `US10`):** Chuỗi ngày ghi chép liên tục (`StreakCard`); sao lưu JSON toàn bộ (kèm SHA-256 checksum) / CSV giao dịch và khôi phục an toàn đa phiên bản schema.
- **Khoản định kỳ & Dành sẵn cố định (`US09a`, `US09b`):** Khai báo tiền trọ, điện nước, lương làm thêm; xác nhận khi tới hạn và tự trừ sẵn khỏi hạn mức ngày.
- **Báo cáo nâng cao & Mục tiêu tiết kiệm (`US25`, `US11`):** Xem chi tiết giao dịch theo từng danh mục, duyệt tuần/tháng quá khứ, đối chiếu Thu–Chi; lập mục tiêu tiết kiệm và theo dõi góp/rút.
- **Ghi chi nâng cao & Tìm kiếm (`US22a`, `US22b`, `US24`):** Ghi bù giao dịch quá khứ `<= 60 ngày`, loại khỏi báo cáo, gắn thu cuối tháng cho tháng sau, chia một hoá đơn vào nhiều danh mục, gắn `#tag` và lọc/tìm kiếm nhanh.
- **Cá nhân hoá & Giao diện tối (`US23`, `US14`, `US26`):** Danh mục tự tạo tối đa 2 cấp (hỗ trợ danh mục thu, gộp danh mục hoàn tác 24h), hạn mức chi theo từng danh mục, tuỳ chỉnh giờ nhắc, chế độ chỉ xem ngân sách tháng (`MONTHLY_ONLY`) và Dark Mode (`SYSTEM` / `LIGHT` / `DARK`).
- **Tài chính xã hội & Đa ví (`US15`, `US12`, `US13a`, `US13b`):** Chia tiền nhóm phòng trọ (chia đều / số cụ thể / %) kèm gợi ý thanh toán ít lượt chuyển nhất; theo dõi vay mượn bạn bè không làm lệch hạn mức ngày; tách nhiều ví (Tiền mặt, Ngân hàng, Ví điện tử, Tiết kiệm), chuyển tiền giữa ví và đối chiếu số dư thực tế (`ADJUSTMENT`).
- **Khôi phục nhanh & Nhắc sao lưu định kỳ (`US27`):** Nút khôi phục trực tiếp từ file sao lưu ngay trên màn hình chào mừng `OnboardingScreen` và thẻ nhắc sao lưu định kỳ `BackupReminderCard` trên `HomeScreen` (hỗ trợ tạm hoãn nhắc).
- **Nâng cấp giao diện Modern Fintech (`feature/ui-redesign-modern-fintech`):** Bổ sung nền chuyển sắc `GradientBackdrop`, vòng tiến độ `MiniProgressRing`, banner chỉ số báo cáo `ReportKpiBanner`, biểu đồ xu hướng chi tiêu tương tác `SpendingTrendChart`, và thanh phân bổ `AllocationBar`.

### 3. Nâng cấp dữ liệu & Chất lượng kỹ thuật
- **SQLite Migrations `v1 -> v13`:** Đảm bảo giữ nguyên 100% dữ liệu khi cài đè nâng cấp APK cùng chứng chỉ ký EAS.
- **Kiểm thử tự động:** `npm run typecheck` (0 lỗi) và `npm run test` PASS **91/91 suites (1.942/1.942 tests)**.

### 4. Giới hạn đã biết (Ngoài phạm vi R1/R2)
- Chỉ hỗ trợ nền tảng Android; chưa có bản iOS.
- Không liên kết tài khoản ngân hàng, không OCR quét hoá đơn, không đăng nhập/đồng bộ đám mây (các tính năng tài khoản & đồng bộ thuộc lộ trình R3 sau môn học).
- Link file APK bản phát hành cuối cần bổ sung sau khi chạy `eas build -p android --profile preview`.
