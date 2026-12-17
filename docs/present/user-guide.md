# Hướng dẫn sử dụng ứng dụng Ví Khéo (Product Usage Guide)

> **Giai đoạn:** 5 – Verify & Release · **Skill:** demo-present (mục 4) · **Trạng thái:** Hoàn thành cho bản R1 + R2 · **Phụ trách:** Trần Ninh Nhật Tân (SM), Lê Thị Phát · **Cập nhật:** 17/12/2026

## 1. Cài đặt và khởi động lần đầu

1. **Cài đặt trên Android:** Tải file `.apk` từ link EAS Build của nhóm (`Cần bổ sung link`), mở file và cho phép cài đặt ứng dụng từ nguồn này (không gỡ app khi cập nhật bản mới để giữ nguyên dữ liệu trên máy).
2. **Giới thiệu nhanh (3 bước) & Khôi phục nhanh (`US27`):** Lần đầu mở app, bạn xem qua 3 màn hình giới thiệu (*Ghi nhanh < 5 giây*, *Một con số mỗi ngày*, *Dữ liệu chỉ ở trên máy*) hoặc bấm **Bỏ qua**. Nếu chuyển từ máy cũ sang, bạn có thể chọn nút **Khôi phục từ file sao lưu** ngay tại màn hình chào mừng để nhập lại file `.json`.
3. **Đặt ngân sách ban đầu:** Nhập số tiền bạn có để chi tiêu trong tháng (vd: `3.000.000đ`), xem hạn mức ngày dự kiến rồi bấm **Bắt đầu dùng** (hoặc **Để sau** nếu muốn đặt sau).

## 2. Ghi khoản chi hoặc khoản thu (< 5 giây)

1. Tại tab **Trang chủ**, chạm nút nổi **+ Ghi khoản chi** ở cạnh dưới màn hình.
2. Gõ số tiền ngay trên bàn phím số có sẵn (có phím **000** cho số chẵn nghìn).
3. Danh mục mặc định là **Ăn uống** — chạm chip khác nếu cần đổi, hoặc thêm ghi chú ngắn (`<= 100` ký tự).
4. Bấm **Lưu khoản chi**. Để ghi tiền lương làm thêm hoặc tiền gia đình gửi, chuyển công tắc đầu màn hình từ **Chi** sang **Thu** rồi bấm **Lưu khoản thu**.
5. **Tuỳ chọn mở rộng (dưới ô ghi chú):**
   - Chọn **ngày quá khứ** (`<= 60 ngày`), đánh dấu **Loại khỏi báo cáo**, hoặc đánh dấu khoản thu cuối tháng dùng cho **tháng sau**.
   - **Chia danh mục:** Tách một hoá đơn (vd: đi siêu thị) vào nhiều danh mục khác nhau.
   - **Gắn nhãn (`#tag`):** Gắn tối đa 5 nhãn để dễ tìm lại sau này.
   - **Chọn ví:** Mặc định ghi vào `"Ví chính"`, có thể đổi sang ví khác nếu bạn dùng đa ví.

## 3. Theo dõi "Hôm nay còn được tiêu" & Sửa/Xoá nhanh

- **Thẻ chính trên Trang chủ:** Hiển thị 1 con số duy nhất **Hôm nay còn được tiêu** kèm 5 trạng thái màu:
  - *Xanh lá (`SAFE`):* Đang trong hạn mức an toàn.
  - *Vàng (`WARNING`):* Sắp chạm hạn mức hôm nay.
  - *Đỏ (`OVER` / `OUT_OF_BUDGET`):* Đã vượt hạn mức ngày hoặc hết ngân sách tháng.
  - *Chưa đặt ngân sách (`NO_BUDGET`):* Có nút **Đặt ngân sách tháng** ngay trên thẻ.
- **Sửa / Xoá giao dịch:** Chạm vào bất kỳ dòng nào trong danh sách **Chi tiêu hôm nay** để chỉnh sửa số tiền/danh mục/ghi chú hoặc bấm **Xoá khoản này** (có thanh **Hoàn tác** trong 8 giây nếu bấm nhầm).
- **Lịch sử & Tìm kiếm:** Chạm **Xem các ngày trước** để mở màn hình **Lịch sử**, duyệt từng ngày qua thanh ngày/lịch hoặc tìm kiếm theo từ khoá, danh mục, nhãn và khoảng ngày.
- **Nhắc sao lưu định kỳ (`US27`):** Khi dữ liệu tích luỹ lâu chưa sao lưu, thẻ nhắc sao lưu (`BackupReminderCard`) sẽ xuất hiện nhẹ nhàng trên **Trang chủ** để bạn sao lưu ngay hoặc tạm hoãn nhắc.

## 4. Đặt ngân sách, Khoản định kỳ, Mục tiêu & Danh mục

Tại tab **Ngân sách**:
- Chỉnh **Ngân sách tháng** hiện tại (sang tháng mới có thẻ gợi ý **Dùng lại số này** từ tháng trước).
- Bật **Dành sẵn cho khoản cố định** để app tự trừ sẵn tiền trọ/điện nước trước khi chia hạn mức ngày.
- Truy cập nhanh 4 công cụ quản lý:
  - **Khoản định kỳ:** Khai báo tiền trọ, điện nước, lương định kỳ và xác nhận khi tới hạn.
  - **Mục tiêu tiết kiệm:** Tạo hũ tiết kiệm (vd: Quỹ dự phòng 500.000đ), góp/rút và theo dõi tiến độ.
  - **Hạn mức theo danh mục:** Đặt trần chi cho riêng từng nhóm như *Ăn uống*, *Mua sắm*.
  - **Quản lý danh mục:** Tự tạo danh mục chi/thu tối đa 2 cấp, ẩn hoặc gộp danh mục (hoàn tác trong 24h).

## 5. Báo cáo chi tiêu

Tại tab **Báo cáo**:
- Chuyển giữa **Tuần này** và **Tháng này**, dùng mũi tên `‹ ›` để xem lại các kỳ trước.
- Xem banner KPI tổng quan (`ReportKpiBanner`), biểu đồ xu hướng chi tiêu tương tác (`SpendingTrendChart`), biểu đồ tròn **DonutChart**, thanh phân bổ (`AllocationBar`), danh sách xếp hạng danh mục chi nhiều nhất và bảng tổng hợp **Thu – Chi kỳ này**.
- Chạm vào một danh mục bất kỳ để xem toàn bộ giao dịch chi tiết của danh mục đó.

## 6. Cài đặt, Tiện ích mở rộng & An toàn dữ liệu

Chạm biểu tượng bánh răng ở góc trên bên phải màn hình **Trang chủ** để mở **Cài đặt**:
- **Nhắc nhở:** Bật/tắt **Nhắc ghi chép mỗi tối**, đổi **Giờ nhắc** (18:00–23:30).
- **Hiển thị & Ngân sách:** Chuyển **Chế độ ngân sách** (`MONTHLY_ONLY` / theo ngày) và chọn **Giao diện** (Theo máy / Sáng / Tối).
- **Tiện ích mở rộng:**
  - **Ví của tôi:** Tách ví tiền mặt, ngân hàng, ví điện tử; chuyển tiền giữa ví và đối chiếu số dư thực tế.
  - **Chia tiền nhóm:** Ghi khoản chi chung phòng trọ/đi chơi và xem gợi ý thanh toán ít lượt chuyển nhất.
  - **Vay mượn bạn bè:** Ghi khoản đi vay / cho mượn, trả từng phần mà không làm sai lệch hạn mức tiêu hằng ngày.
- **Khác:**
  - **Thông tin dùng thử:** Xem số ngày đã ghi chép (không hiển thị số tiền).
  - **Quyền riêng tư & Giới thiệu:** Xem cam kết lưu trữ 100% trên máy và thông tin nhóm phát triển.
  - **Sao lưu & khôi phục:** Xuất file JSON (để khôi phục đầy đủ khi đổi máy) hoặc CSV (để mở trên Excel).
  - **Xoá toàn bộ dữ liệu:** Xoá trắng toàn bộ dữ liệu trên máy (nhập `XOÁ` hoặc `XOA` để xác nhận).
