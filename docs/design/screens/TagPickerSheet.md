# Màn hình `TagPickerSheet` và Tìm kiếm / Lọc giao dịch trên `HistoryScreen` (nhóm M15)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Đề xuất (chuyển hoá từ Figma đợt 3 M15 `TagPickerSheet` & mở rộng `HistoryScreen.md` §5) · **Phụ trách:** Nguyễn Diên Tiến, Lê Thị Phát, Coordinator & PR Lead · **Cập nhật:** 01/12/2026

- **User Story:** US24 (Gắn nhãn `#tag`, tìm kiếm & lọc giao dịch)
- **Sprint:** 6 (R2.2)
- **Figma:** `screen-inventory.md` M15 (`TagPickerSheet / Default`) + thanh tìm kiếm/lọc trên `HistoryScreen`
- **Mở từ:** chip `"Gắn nhãn"` trên `AddExpenseScreen` / `EditTransactionSheet`; thanh tìm kiếm & bộ lọc đầu trang `HistoryScreen`

## 1. Bố cục `TagPickerSheet`

1. `TopBar` sheet: `"Gắn nhãn"` + nút `X`.
2. Ô nhập `"Tìm hoặc tạo nhãn mới"` (`TextField`, tối đa `20` ký tự, tự bỏ dấu `#` đầu và khoảng trắng thừa; khi gõ tên chưa có hiện nút `"+ Tạo nhãn #<tên>"`).
3. Dòng đếm `"Đã chọn <k>/5 nhãn"` (tối đa 5 nhãn/giao dịch theo `data-analysis.md` E08; đủ 5 nhãn thì khoá chọn thêm và hiện gợi ý `"Tối đa 5 nhãn mỗi khoản"`).
4. Khu vực `TagChip` (`design-system` §4.3 — mỗi chip dạng `#<tên>`, vùng bấm ≥ 48px, trạng thái chọn nổi màu `--color-primary-light` viền `--color-primary`, chạm để bật/tắt).
5. Khi tạo nhãn trùng tên (không phân biệt hoa/thường): hiện lỗi `ERR_NAME_DUPLICATE`: `"Tên này đã có"`.
6. Nút chính `"Xong"`.

## 2. Bố cục Tìm kiếm & Lọc trên `HistoryScreen`

1. Ngay dưới `TopBar` `"Lịch sử"`, thêm thanh tìm kiếm một dòng (`"Tìm theo ghi chú, nhãn..."`, nút xoá nhanh `X` khi có chữ) + nút bộ lọc `"Lọc"` (hiện badge số bộ lọc đang bật).
2. Khi không gõ tìm kiếm và không bật bộ lọc nào → giữ nguyên chế độ duyệt từng ngày bằng `DateNavigator` của `US08`.
3. Khi đang tìm kiếm hoặc bật ít nhất 1 bộ lọc (loại `Tất cả | Chi | Thu`, danh mục, nhãn `#tag`, khoảng ngày `7 ngày | 30 ngày | Tháng này | Tất cả`):
   - Ẩn tạm `DateNavigator`, hiển thị thanh chip các bộ lọc đang áp dụng + nút `"Xoá bộ lọc"`.
   - Hiển thị dòng tóm tắt kết quả: `"<n> khoản · Chi −<tổng chi> · Thu +<tổng thu>"`.
   - Danh sách `TransactionItem` khớp điều kiện (mới nhất trên cùng, hiện ngày cạnh giờ và các `TagChip` nhỏ dưới ghi chú); bấm một khoản vẫn mở `EditTransactionSheet` (US06).

## 3. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Chưa có nhãn nào | Chưa từng tạo `Tag` | Gợi ý nhập tên để tạo nhãn đầu tiên (ví dụ `#cuoi-tuan`, `#do-an`) |
| Trùng tên nhãn | Tạo nhãn trùng tên đã có (`ERR_NAME_DUPLICATE`) | Dòng lỗi `"Tên này đã có"` dưới ô nhập |
| Đủ 5 nhãn | Đã chọn 5 nhãn cho 1 giao dịch | Các chip chưa chọn vô hiệu, hiện `"Tối đa 5 nhãn mỗi khoản"` |
| Tìm không thấy kết quả | Bộ lọc / từ khoá không khớp giao dịch nào | `EmptyState`: `"Không tìm thấy khoản nào phù hợp"` + nút `"Xoá bộ lọc"` |

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề sheet | `"Gắn nhãn"` |
| Placeholder tìm nhãn | `"Tìm hoặc tạo nhãn mới"` |
| Lỗi trùng tên | `"Tên này đã có"` |
| Placeholder tìm lịch sử | `"Tìm theo ghi chú, nhãn..."` |
| Trống kết quả tìm | `"Không tìm thấy khoản nào phù hợp"` · `"Xoá bộ lọc"` |

## 5. Ngoài phạm vi

- Gắn màu tuỳ chỉnh tự do cho từng nhãn ngoài bảng token màu `design-system` §4.2.
- Tìm kiếm toàn văn nâng cao (FTS5) — dùng lọc chuẩn hoá tiếng Việt + SQL `LIKE` là đủ nhanh cho dữ liệu cá nhân.
