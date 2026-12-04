# Màn hình `TagPickerSheet` và Tìm kiếm / Lọc giao dịch trên `HistoryScreen` (nhóm M15)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng, Nguyễn Diên Tiến · **Cập nhật:** 05/12/2026

- **User Story:** US24 (Done, PR #22 – Gắn nhãn `#tag`, tìm kiếm & lọc giao dịch)
- **Sprint:** 6 (R2.2 – Done, PR #22)
- **Mã nguồn đã triển khai:** `src/components/TagPickerSheet.tsx` (`TagPickerSheet`, `TagPickerButton`), `src/components/TagChip.tsx`, tích hợp trên `src/screens/HistoryScreen.tsx`, `src/screens/AddExpenseScreen.tsx` và `src/screens/EditTransactionSheet.tsx`
- **Figma:** `screen-inventory.md` M15 (`TagPickerSheet / Default`) + thanh tìm kiếm/lọc trên `HistoryScreen` · đối chiếu lần cuối 05/12/2026
- **Mở từ:** nút `TagPickerButton` (`"Gắn nhãn"` / `"Nhãn (<k>)"`) trên `AddExpenseScreen` & `EditTransactionSheet`; thanh tìm kiếm & nút `"Lọc"` đầu trang `HistoryScreen`

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục `TagPickerSheet` (`src/components/TagPickerSheet.tsx`)

1. `TopBar` sheet: `"Gắn nhãn"` + nút `X`.
2. Ô nhập `"Tìm hoặc tạo nhãn mới"` (tối đa `20` ký tự, tự bỏ dấu `#` đầu và chuẩn hoá khoảng trắng; khi gõ tên hợp lệ chưa có hiện nút `"+ Tạo nhãn #<tên>"`).
3. Dòng đếm `"Đã chọn <k>/5 nhãn"` (tối đa 5 nhãn/giao dịch theo `data-analysis.md` E08; đủ 5 nhãn thì khoá chọn thêm và hiện gợi ý `"Tối đa 5 nhãn mỗi khoản"`).
4. Khu vực `TagChip` (`design-system` mục 4.3 — mỗi chip dạng `#<tên>`, vùng bấm >= 48px, trạng thái chọn nổi màu `--color-primary-light` viền `--color-primary`, chạm để bật/tắt).
5. Khi tạo nhãn trùng tên (không phân biệt hoa/thường và dấu): hiện lỗi `ERR_NAME_DUPLICATE`: `"Tên này đã có"`.
6. Nút chính `"Xong"` (lưu danh sách nhãn nháp về khoản đang nhập/sửa).

## 2. Bố cục Tìm kiếm & Lọc trên `HistoryScreen` (`src/screens/HistoryScreen.tsx`)

1. Ngay dưới `TopBar` `"Lịch sử"`, thanh tìm kiếm một dòng (`"Tìm theo ghi chú, nhãn..."`, nút xoá nhanh `X` 48 x 48 khi có chữ) + nút bộ lọc `"Lọc"` (hiện badge số bộ lọc đang bật).
2. Khi không gõ tìm kiếm và không bật bộ lọc nào -> giữ nguyên chế độ duyệt từng ngày bằng `DateNavigator` của `US08` (các khoản có nhãn vẫn hiện hàng `TagChip` nhỏ dưới dòng giờ).
3. Khi đang tìm kiếm hoặc bật ít nhất 1 bộ lọc (loại `Tất cả | Chi | Thu`, danh mục, nhãn `#tag`, khoảng ngày `Tất cả | 7 ngày | 30 ngày | Tháng này`):
   - Ẩn tạm `DateNavigator`, hiển thị thanh chip các bộ lọc đang áp dụng + nút `"Xoá bộ lọc"`.
   - Hiển thị dòng tóm tắt kết quả: `"<n> khoản · Chi −<tổng chi> · Thu +<tổng thu>"`.
   - Danh sách `TransactionItem` khớp điều kiện (mới nhất trên cùng, hiện ngày `DD/MM` cạnh giờ và các `TagChip` nhỏ dưới ghi chú); bấm một khoản vẫn mở `EditTransactionSheet` (`from='history'`, US06).

## 3. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Chưa có nhãn nào | Chưa từng tạo `Tag` | Gợi ý `"Chưa có nhãn nào. Nhập tên để tạo nhãn đầu tiên, ví dụ #cuoi-tuan, #do-an"` |
| Trùng tên / quá dài | Tạo nhãn trùng tên (`ERR_NAME_DUPLICATE`) hoặc > 20 ký tự | Dòng lỗi `"Tên này đã có"` hoặc `"Tên nhãn tối đa 20 ký tự"` dưới ô nhập |
| Đủ 5 nhãn | Đã chọn 5 nhãn cho 1 giao dịch | Các chip chưa chọn vô hiệu, hiện `"Tối đa 5 nhãn mỗi khoản"` |
| Tìm không thấy kết quả | Bộ lọc / từ khoá không khớp giao dịch nào | `EmptyState`: `"Không tìm thấy khoản nào phù hợp"` + nút `"Xoá bộ lọc"` |
| Lỗi tải nhãn | Lỗi SQLite | `"Không tải được nhãn. Thử lại."` + nút `"Thử lại"` |

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề sheet & nút mở | `"Gắn nhãn"` · `"Nhãn (<k>)"` · `"Xong"` |
| Placeholder tìm nhãn | `"Tìm hoặc tạo nhãn mới"` |
| Lỗi nhãn | `"Tên này đã có"` · `"Tên nhãn tối đa 20 ký tự"` · `"Tối đa 5 nhãn mỗi khoản"` |
| Placeholder tìm lịch sử | `"Tìm theo ghi chú, nhãn..."` |
| Trống kết quả tìm | `"Không tìm thấy khoản nào phù hợp"` · `"Xoá bộ lọc"` |

## 5. Ngoài phạm vi

- Gắn màu tuỳ chỉnh tự do ngoài bảng token màu `design-system` mục 4.2.
- Tìm kiếm toàn văn nâng cao (FTS5) — dùng lọc chuẩn hoá tiếng Việt bỏ dấu trong bộ nhớ kết hợp chỉ mục SQLite là đủ nhanh cho dữ liệu cá nhân.
