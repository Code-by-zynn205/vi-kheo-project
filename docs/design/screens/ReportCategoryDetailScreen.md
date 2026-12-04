# Màn hình `ReportCategoryDetailScreen` (và `ReportScreen` mở rộng – US25)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng, Lê Thị Phát · **Cập nhật:** 05/12/2026

- **User Story:** US25 (Done, PR #20 – Báo cáo nâng cao: chi tiết danh mục, chọn kỳ quá khứ & xu hướng thu–chi) · liên kết US06 (Done, PR #15 – chạm khoản mở `EditTransactionSheet` với `from='report-detail'`), US22b (Done, PR #26 – lọc và cộng đúng phần chia `TransactionSplit`), US23 (Done, PR #28 – xem danh mục cha cấp 1 gồm cả giao dịch của mọi danh mục con theo `BR-43`), US14 (Done, PR #28 – mở từ nút "Xem chi tiết" trên `CategoryBudgetScreen`)
- **Sprint:** 5 (R2.1 – Done, PR #20; tích hợp mở rộng ở PR #26, PR #28)
- **Mã nguồn đã triển khai:** `src/screens/ReportCategoryDetailScreen.tsx` (`/report-category`), `src/screens/ReportScreen.tsx`
- **Figma:** `screen-inventory.md` M14 (`ReportCategoryDetailScreen / Default`) + mở rộng `ReportScreen` (`figma-gap-report.md` D8, mục 4.4) · đối chiếu lần cuối 05/12/2026
- **Mở từ:** bấm một hàng danh mục trên `ReportScreen` hoặc bấm nút `"Xem chi tiết"` trên `CategoryBudgetScreen`

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục

### 1.1 Mở rộng trên `ReportScreen` (`src/screens/ReportScreen.tsx`)
1. Giữ bộ lọc `SegmentedControl` `Tuần này | Tháng này` (US04), thêm thanh điều hướng kỳ `‹  Tháng 11/2026  ›` (hoặc khoảng tuần khi ở chế độ tuần); mũi tên `›` vô hiệu ở kỳ hiện tại, mũi tên `‹` vô hiệu trước kỳ chứa `firstOpenDate`.
2. Dòng kết luận nhanh ngay dưới `DonutChart`: `"<Tên danh mục> là danh mục chi nhiều nhất (<x>%)"` (ý từ `figma-gap-report.md` mục 4.4).
3. Thẻ **Thu – Chi kỳ này** (chế độ tháng): 3 cột gọn "Tổng thu" (`+…đ`, `--color-success-text`), "Tổng chi" (`−…đ`, `--color-danger-text`), "Chênh lệch" (`+…đ` / `−…đ`) kèm so sánh với tháng trước ("Tăng/Giảm <x>% so với tháng trước" hoặc "Bằng tháng trước" nếu tháng trước có chi > 0).
4. Mỗi hàng danh mục trong danh sách là vùng bấm (cao >= 48px, có icon `chevronRight`) -> mở `ReportCategoryDetailScreen`.

### 1.2 `ReportCategoryDetailScreen` (`src/screens/ReportCategoryDetailScreen.tsx`)
1. `TopBar` back-title: `<Tên danh mục>` (ví dụ "Ăn uống"), dòng phụ khoảng ngày (`01/11 – 30/11`).
2. Thẻ tóm tắt danh mục: chấm màu `--color-cat-*` + tên danh mục, tổng chi danh mục (`−757.000đ` kiểu `hero`, `--color-danger-text`), dòng phụ `<x>% tổng chi · <n> khoản`.
3. Danh sách `TransactionItem` của danh mục đó (gồm cả danh mục con nếu là danh mục cấp 1 – `BR-43`, và gộp các phần chia thuộc nhóm đó – US22b), mới nhất trước. Bấm một `TransactionItem` mở `EditTransactionSheet` (`from='report-detail'`) — sửa/xoá xong tự cập nhật lại màn chi tiết khi lấy lại focus.

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Có dữ liệu (`Default`) | Danh mục có >= 1 khoản chi trong kỳ | Thẻ tóm tắt + danh sách `TransactionItem` |
| Trống (vd. sau khi xoá hết) | Danh mục không còn khoản chi nào trong kỳ | `EmptyState`: "Không còn khoản chi nào trong mục này" + nút "Quay lại báo cáo" |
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

- Xuất báo cáo PDF, biểu đồ đường nhiều năm, biểu đồ tròn riêng cho khoản thu.
