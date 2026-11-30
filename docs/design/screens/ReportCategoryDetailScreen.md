# Màn hình `ReportCategoryDetailScreen` (và `ReportScreen` mở rộng – US25)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Đề xuất (từ Figma đợt 2 M14 & `figma-gap-report.md` D8) · **Phụ trách:** Lê Thị Phát, Lê Thị Nhật Vy · **Cập nhật:** 01/12/2026

- **User Story:** US25 (Báo cáo nâng cao: chi tiết danh mục, chọn kỳ quá khứ & xu hướng thu–chi)
- **Sprint:** 5 (R2.1)
- **Figma:** `screen-inventory.md` M14 (`ReportCategoryDetailScreen / Default`) + mở rộng `ReportScreen` (`figma-gap-report.md` D8, mục 4.4)
- **Mở từ:** bấm một hàng danh mục trên `ReportScreen`

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục

### 1.1 Mở rộng trên `ReportScreen`
1. Giữ bộ lọc `SegmentedControl` `Tuần này | Tháng này` (US04), thêm thanh điều hướng kỳ `‹  Tháng 11/2026  ›` (hoặc `‹  16/11 – 22/11  ›` khi ở chế độ tuần); mũi tên `›` vô hiệu ở kỳ hiện tại, mũi tên `‹` vô hiệu trước kỳ chứa `firstOpenDate` (hoặc giao dịch cũ nhất).
2. Dòng kết luận nhanh ngay dưới `DonutChart`: `"<Tên danh mục> là danh mục chi nhiều nhất (<x>%)"` (ý từ `figma-gap-report.md` mục 4.4).
3. Thẻ **Tóm tắt Thu – Chi kỳ này** (chế độ tháng): 3 cột gọn "Tổng thu" (`+…đ`, `--color-success-text`), "Tổng chi" (`−…đ`, `--color-danger-text`), "Chênh lệch" (`+…đ` / `−…đ`) kèm so sánh với tháng trước ("Tăng/Giảm <x>% so với tháng trước" nếu tháng trước có chi > 0).
4. Mỗi hàng danh mục trong danh sách trở thành vùng bấm (≥ 48px, có icon `chevronRight`) → mở `ReportCategoryDetailScreen`.

### 1.2 `ReportCategoryDetailScreen`
1. `TopBar` back-title: `<Tên danh mục>` (ví dụ "Ăn uống"), dòng phụ khoảng ngày (`01/11 – 30/11`).
2. Thẻ tóm tắt danh mục: chấm màu `--color-cat-*`, tổng chi danh mục (`−757.000đ`), tỷ trọng (`48% tổng chi kỳ này`), số lượng giao dịch (`18 khoản`).
3. Danh sách `TransactionItem` của riêng danh mục đó trong kỳ (nhóm theo ngày hoặc hiện ngày cạnh giờ, mới nhất trước). Bấm một `TransactionItem` mở `EditTransactionSheet` (US06) — sửa/xoá xong tự cập nhật lại cả màn chi tiết và `ReportScreen`.

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Có dữ liệu (`Default`) | Danh mục có ≥ 1 khoản chi trong kỳ | Thẻ tóm tắt + danh sách `TransactionItem` |
| Trống sau khi xoá hết | Người dùng xoá hết các khoản trong danh mục từ màn chi tiết | `EmptyState`: "Không còn khoản chi nào trong mục này" + nút "Quay lại báo cáo" |
| Lỗi đọc dữ liệu | Lỗi SQLite | `EmptyState`: "Không tải được dữ liệu. Thử mở lại app." + nút "Thử lại" |

## 3. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Kết luận nhanh | "<Tên danh mục> là danh mục chi nhiều nhất (<x>%)" |
| Thẻ Thu – Chi | "Thu – Chi kỳ này" · "Tổng thu" · "Tổng chi" · "Chênh lệch" |
| So sánh tháng trước | "Tăng <x>% so với tháng trước" · "Giảm <x>% so với tháng trước" · "Bằng tháng trước" |
| Tóm tắt chi tiết | "<x>% tổng chi · <n> khoản" |
| Trống chi tiết | "Không còn khoản chi nào trong mục này" · "Quay lại báo cáo" |

## 4. Ngoài phạm vi

- Xuất báo cáo PDF, biểu đồ đường nhiều năm, báo cáo theo danh mục khoản thu (danh mục thu thuộc US23 – Sprint 7).
