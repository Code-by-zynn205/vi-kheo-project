# Màn hình `ReportScreen`

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng · **Cập nhật:** 05/12/2026

- **User Story:** US04 (Done, PR #16 – biểu đồ tròn & tỷ trọng chi tiêu theo danh mục) · US25 (Done, PR #20 – mũi tên chọn kỳ quá khứ, dòng kết luận danh mục chi nhiều nhất, thẻ "Thu – Chi kỳ này", chạm hàng mở `ReportCategoryDetailScreen`) · US22a (Done, PR #26 – bỏ qua khoản đánh dấu `excludeFromReport`) · US22b (Done, PR #26 – phân bổ từng phần chia `TransactionSplit` vào đúng danh mục) · US23 (Done, PR #28 – hiển thị danh mục tự tạo và gộp giao dịch danh mục con lên danh mục cha cấp 1 theo `BR-43`) · US14 (Done, PR #28 – nút phụ "Hạn mức danh mục" mở `CategoryBudgetScreen`)
- **Sprint:** 3 (US04) · 5 (US25) · 6 (US22a, US22b) · 7 (US23, US14)
- **Mã nguồn đã triển khai:** `src/screens/ReportScreen.tsx` (chi tiết mở rộng xem thêm `ReportCategoryDetailScreen.md`)
- **Figma:** [trang Demo UI](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=106-220) – `ReportScreen / Month`; trạng thái khác ở hàng `ReportScreen – states` · đối chiếu lần cuối 05/12/2026 (cặp UI/UX đã duyệt & đối chiếu code)
- **Prototype:** [trang Prototype](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=112-2259) (Figma)
- **Mở từ:** tab `Báo cáo`

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục (từ trên xuống)

1. `TopBar` kiểu `title`: "Báo cáo" (20px/600).
2. **Khối chọn kỳ (US04 + US25):**
   - `SegmentedControl` hai nút `Tuần này | Tháng này`, mặc định `Tháng này`.
   - Thanh điều hướng kỳ quá khứ (US25): nút mũi tên trái `chevronLeft` (48 x 48, "Kỳ trước") · nhãn kỳ căn giữa (vd. "Tháng 11/2026" hoặc khoảng ngày tuần) · nút mũi tên phải `chevronRight` (48 x 48, "Kỳ sau", vô hiệu ở kỳ hiện tại; mũi tên trái vô hiệu trước kỳ chứa `firstOpenDate`).
   - Dòng phụ khoảng ngày ở chế độ tháng: "01/11 – 30/11" (12px, `--color-text-secondary`).
3. **Thẻ biểu đồ & danh sách danh mục:**
   - `DonutChart` (`design-system` 4.3), ở tâm: "Tổng chi" (12px) + `1.577.000đ` (16px/600).
   - Câu kết luận nhanh căn giữa ngay dưới biểu đồ (US25): "<Tên danh mục> là danh mục chi nhiều nhất (<x>%)".
   - Danh sách danh mục cấp 1 (đã cộng gộp danh mục con – `BR-43`, US23 và phần chia nhỏ – US22b), nhiều nhất trên cùng; mỗi hàng là một vùng bấm (cao >= 48px) gồm: chấm màu `--color-cat-*` · tên danh mục · phần trăm · số tiền · `ProgressBar` theo % · icon `chevronRight` bên phải -> chạm mở `ReportCategoryDetailScreen` (US25).
4. **Thẻ "Thu – Chi kỳ này"** (US25 – hiện ở chế độ tháng khi kỳ có chi tiêu):
   - 3 cột: "Tổng thu" (`+…đ`, `--color-success-text`) · "Tổng chi" (`−…đ`, `--color-danger-text`) · "Chênh lệch" (`+…đ` / `−…đ`).
   - Dòng so sánh với tháng trước (khi tháng trước có chi > 0): "Tăng <x>% so với tháng trước" / "Giảm <x>% so với tháng trước" / "Bằng tháng trước".
5. **Nút phụ cuối trang (US14):** `Button` secondary "Hạn mức danh mục" -> mở `CategoryBudgetScreen` (`/category-budgets`).

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Có dữ liệu | Có khoản chi (không gắn `excludeFromReport`) trong kỳ đang xem | Như mục 1; danh mục bằng 0 không hiện |
| Trống | Không có khoản chi nào trong kỳ lọc | `EmptyState`: "Chưa có khoản chi nào trong tuần này" (hoặc "tháng này") + nút "+ Ghi khoản chi"; vẫn giữ nút "Hạn mức danh mục" bên dưới |
| Chỉ 1 danh mục | Mọi khoản thuộc cùng 1 danh mục cấp 1 | Vòng tròn một màu, câu kết luận 100%, danh sách 1 hàng 100% |
| Lỗi đọc dữ liệu | Lỗi đọc SQLite | `EmptyState`: "Không tải được báo cáo." + nút "Thử lại" |

## 3. Thao tác

| Thao tác | Kết quả |
| :--- | :--- |
| Đổi `Tuần này | Tháng này` | Đặt lại độ lệch kỳ về `0` (kỳ hiện tại) và tính lại theo `budget-logic` 4.3 (tuần từ thứ Hai – BR-05) |
| Bấm mũi tên `‹` / `›` (US25) | Lùi / tiến 1 tuần hoặc 1 tháng trong phạm vi từ `firstOpenDate` tới hôm nay |
| Chạm một hàng danh mục (US25) | Mở `ReportCategoryDetailScreen` (`/report-category`) với `categoryId` và khoảng ngày `from..to` của kỳ đang xem |
| Bấm "Hạn mức danh mục" (US14) | Mở `CategoryBudgetScreen` (`/category-budgets`) |

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | "Báo cáo" |
| Bộ lọc | "Tuần này" · "Tháng này" |
| Tâm biểu đồ | "Tổng chi" |
| Câu kết luận (US25) | "<Tên danh mục> là danh mục chi nhiều nhất (<x>%)" |
| Thẻ Thu – Chi (US25) | "Thu – Chi kỳ này" · "Tổng thu" · "Tổng chi" · "Chênh lệch" |
| So sánh tháng trước | "Tăng <x>% so với tháng trước" · "Giảm <x>% so với tháng trước" · "Bằng tháng trước" |
| Nút cuối trang (US14) | "Hạn mức danh mục" |
| Trạng thái trống / lỗi | "Chưa có khoản chi nào trong tuần này" · "Chưa có khoản chi nào trong tháng này" · nút "+ Ghi khoản chi" · "Không tải được báo cáo." · "Thử lại" |

Phần trăm làm tròn tới số nguyên gần nhất; tổng các phần trăm có thể lệch 100% +/- 1 do làm tròn – chấp nhận.

## 5. Ngoài phạm vi

- Không xuất báo cáo ra file PDF (xuất CSV giao dịch nằm ở `BackupScreen` – US10).
- Không vẽ biểu đồ đường nhiều năm, không tách biểu đồ tròn riêng cho khoản thu.
