# Màn hình `HistoryScreen`

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng · **Cập nhật:** 05/12/2026

- **User Story:** US08 (Done, PR #18 – xem lịch sử giao dịch theo ngày) · US06 (Done, PR #15 – chạm khoản để sửa/xoá & hoàn tác 8 giây ngay trên Lịch sử) · US24 (Done, PR #22 – tìm kiếm theo ghi chú/nhãn, lọc theo loại, danh mục, nhãn `#tag`, khoảng ngày) · US22a (Done, PR #26 – tự lùi biên ngày cũ nhất `minDate` tới giao dịch ghi bù sớm nhất trước `firstOpenDate`) · US23 (Done, PR #28 – hiển thị tên/icon/màu danh mục tự tạo kể cả đã ẩn trên `TransactionItem`)
- **Sprint:** 4 (US08, PR #18) · 6 (US24, PR #22; US22a, PR #26) · 7 (US23, PR #28)
- **Mã nguồn đã triển khai:** `src/screens/HistoryScreen.tsx` (dùng kèm `src/components/DateNavigator.tsx`, `src/components/CalendarSheet.tsx`, `src/components/TagChip.tsx`; đặc tả chi tiết phần gắn nhãn & bộ lọc xem thêm `TagPickerSheet.md`)
- **Figma:** [trang Demo UI](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=108-370) – `HistoryScreen / WithData`; trạng thái khác ở hàng `HistoryScreen – states` và `R2 · M15` · đối chiếu lần cuối 05/12/2026 (cặp UI/UX đã duyệt & đối chiếu code)
- **Prototype:** [trang Prototype](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=112-2259) (Figma)
- **Mở từ:** liên kết "Xem các ngày trước" trên `HomeScreen`

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục (từ trên xuống)

1. `TopBar` back-title: nút quay lại (48 x 48) + tiêu đề "Lịch sử".
2. **Thanh tìm kiếm & nút lọc (US24):**
   - Ô tìm kiếm một dòng ("Tìm theo ghi chú, nhãn...", có nút `X` xoá nhanh khi đang gõ).
   - Nút "Lọc" (cao >= 48px, hiện badge số lượng bộ lọc đang bật); khi mở hiện khung chọn Loại (`Tất cả | Chi | Thu`), Danh mục, Nhãn `#tag`, Khoảng ngày (`Tất cả | 7 ngày | 30 ngày | Tháng này`).
3. **Chế độ duyệt từng ngày (mặc định khi không tìm/lọc – US08):**
   - `DateNavigator`: `‹  Thứ Năm, 19/11  ›`; mặc định mở **hôm qua** (hoặc hôm nay nếu vừa mở app ngày đầu tiên và chưa có khoản quá khứ).
   - Dòng tổng của ngày: "Chi −215.000đ · Thu +0đ".
   - Danh sách `TransactionItem` của ngày đó (kèm `TagChip` nhỏ dưới dòng giờ nếu khoản có nhãn – US24), mới nhất trên cùng.
4. **Chế độ kết quả tìm kiếm / lọc (khi có từ khoá hoặc >= 1 bộ lọc – US24):**
   - Ẩn tạm `DateNavigator`; hiện thanh chip các điều kiện đang áp dụng + nút "Xoá bộ lọc" (bấm "Xoá bộ lọc" quay về đúng ngày đang xem trước đó).
   - Dòng tóm tắt kết quả: "<n> khoản · Chi −<tổng chi> · Thu +<tổng thu>".
   - Danh sách `TransactionItem` nhiều ngày (hiện thêm `DD/MM` cạnh giờ và các `TagChip`).

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Có dữ liệu theo ngày | Ngày đang xem có >= 1 giao dịch | `DateNavigator` + dòng tổng ngày + danh sách `TransactionItem` |
| Ngày trống | Ngày đang xem không có giao dịch | Khối chữ căn giữa: "Ngày này không có khoản nào" (không có nút hành động) |
| Hôm nay | Tiến tới hôm nay | Mũi tên `›` vô hiệu; nhãn `DateNavigator` hiện "Hôm nay" |
| Biên ngày cũ nhất (`minDate`) | Lùi tới `min(firstOpenDate, ngày giao dịch ghi bù sớm nhất)` (US08 + US22a) | Mũi tên `‹` vô hiệu |
| Không khớp tìm kiếm / lọc (US24) | Từ khoá / bộ lọc có `0` kết quả | `EmptyState`: "Không tìm thấy khoản nào phù hợp" + nút "Xoá bộ lọc" |
| Lỗi đọc dữ liệu | Lỗi SQLite | `EmptyState`: "Không tải được dữ liệu. Thử lại." + nút "Thử lại" |

## 3. Thao tác

| Thao tác | Kết quả |
| :--- | :--- |
| Bấm `‹` / `›` trên `DateNavigator` | Lùi / tiến 1 ngày trong khoảng `[minDate, hôm nay]` |
| Bấm vào nhãn ngày trên `DateNavigator` | Mở `CalendarSheet` chọn ngày trong khoảng `[minDate, hôm nay]` |
| Gõ từ khoá hoặc chọn bộ lọc (US24) | Chuyển sang danh sách kết quả nhiều ngày (hỗ trợ tìm tiếng Việt bỏ dấu) |
| Bấm "Xoá bộ lọc" (US24) | Xoá từ khoá và mọi bộ lọc, khôi phục chế độ duyệt từng ngày ở đúng ngày đang chọn |
| Bấm một `TransactionItem` | Mở `EditTransactionSheet` (`/edit/[id]` với `from='history'`); sửa/xoá xong quay về `HistoryScreen` kèm `Snackbar` "Đã lưu thay đổi" hoặc "Đã xoá khoản <số tiền>" + "Hoàn tác" (8 giây) |

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | "Lịch sử" |
| Thanh tìm kiếm & lọc (US24) | "Tìm theo ghi chú, nhãn..." · "Lọc" · "Xoá bộ lọc" · "Chưa có nhãn nào" |
| Tổng ngày (US08) | "Chi <số tiền> · Thu <số tiền>" |
| Tóm tắt tìm/lọc (US24) | "<n> khoản · Chi <số tiền> · Thu <số tiền>" |
| Ngày trống / Không thấy kết quả | "Ngày này không có khoản nào" · "Không tìm thấy khoản nào phù hợp" |
| Lỗi đọc / Hoàn tác | "Không tải được dữ liệu. Thử lại." · "Không hoàn tác được. Thử lại." |

## 5. Ngoài phạm vi

- Không vẽ biểu đồ thống kê tuần/tháng trên `HistoryScreen` (đã có `ReportScreen` – US04, US25).
- Không chọn xoá hàng loạt nhiều giao dịch cùng lúc.
