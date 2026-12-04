# Màn hình `EditTransactionSheet`

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng · **Cập nhật:** 05/12/2026

- **User Story:** US06 (Done, PR #15 – sửa/xoá giao dịch & hoàn tác 8 giây) · US08 (Done, PR #18 – mở sửa từ `HistoryScreen` với `from='history'`) · US25 (Done, PR #20 – mở sửa từ `ReportCategoryDetailScreen` với `from='report-detail'`) · US24 (Done, PR #22 – đọc/sửa nhãn `#tag` qua `TagPickerSheet`) · US22a (Done, PR #26 – bật/tắt `excludeFromReport` hoặc `budgetMonth`; ngày giao dịch giữ không đổi theo `BR-11`) · US22b (Done, PR #26 – xem/sửa hoặc bỏ phần chia nhiều danh mục qua `SplitCategoriesSheet`) · US23 (Done, PR #28 – danh mục tự tạo 2 cấp kể cả giữ hiển thị danh mục đã ẩn đang dùng và danh mục khoản thu)
- **Sprint:** 3 (US06) · 4 (US08) · 5 (US25) · 6 (US22a, US22b, US24) · 7 (US23)
- **Mã nguồn đã triển khai:** `src/screens/EditTransactionSheet.tsx` (dùng kèm `src/components/SplitCategoriesSheet.tsx`, `src/components/TagPickerSheet.tsx`, `src/components/QuickCategoryChip.tsx`)
- **Figma:** [trang Demo UI](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=108-255) – `EditTransactionSheet / Default`; trạng thái khác ở hàng `EditTransactionSheet – states` · đối chiếu lần cuối 05/12/2026 (cặp UI/UX đã duyệt & đối chiếu code)
- **Prototype:** [trang Prototype](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=112-2259) (Figma)
- **Mở từ:** bấm một `TransactionItem` trên `HomeScreen`, `HistoryScreen` hoặc `ReportCategoryDetailScreen`

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục (từ trên xuống)

Dùng lại bố cục `AddExpenseScreen` (`presentation: 'modal'`, có thanh kéo `handle` hỗ trợ vuốt xuống để đóng), khác ở các điểm sau:

1. `TopBar` kiểu `sheet`: tiêu đề "Sửa khoản chi" (hoặc "Sửa khoản thu"); nút `X` đóng bên phải.
2. Dòng thông tin chỉ đọc: "Ghi lúc 12:05, Thứ Sáu 20/11" (12px, `--color-text-secondary`). **Không có** công tắc `Chi | Thu`, **không** cho đổi ngày đã ghi (`BR-11`, Q7).
3. `AmountInput`, khu vực danh mục (`QuickCategoryChip` 2 cấp giữ cả danh mục đã ẩn nếu khoản đang dùng – US23; hoặc `SplitSummary` nếu khoản chi đang chia nhỏ – US22b; hoặc lưới danh mục thu khi có >= 2 danh mục thu – US23), `NoteInput` – điền sẵn giá trị hiện tại.
4. Hàng `OptionChip` mở rộng (US22a, US22b) và `TagPickerButton` (US24):
   - Chip `"Chia danh mục"` (chế độ `Chi` khi chưa chia, bật khi `amount > 0`) -> mở `SplitCategoriesSheet`.
   - Chip công tắc `"Không tính vào báo cáo"` (`excludeFromReport`, khoản chi) hoặc `"Tính vào quỹ tháng sau"` (`budgetMonth`, khoản thu).
   - `TagPickerButton` (`"Gắn nhãn"` / `"Nhãn (<k>)"`) -> mở `TagPickerSheet` (chỉ bật sau khi đọc xong nhãn hiện có để tránh ghi đè rỗng).
5. Nút chính `Button` "Lưu thay đổi"; vô hiệu khi chưa đổi gì (hoặc sửa rồi hoàn về đúng giá trị gốc), số tiền = 0, hoặc số tiền cha lệch tổng các phần chia (`splitStale`).
6. Nút phụ "Xoá khoản này" dạng chữ, màu `--color-danger-text`, cao >= 48px, cách nút chính `spacing.xl` (24px) để khó bấm nhầm.
7. `NumericKeypad` ở đáy màn (ẩn tạm khi đang gõ `NoteInput` bằng bàn phím hệ thống).

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Mới mở | Vừa đọc xong bản ghi | Giá trị hiện tại; "Lưu thay đổi" vô hiệu |
| Đã đổi (`dirty`) | Đổi số tiền, danh mục, ghi chú, phần chia, nhãn `#tag`, hoặc tuỳ chọn báo cáo / quỹ tháng sau | "Lưu thay đổi" bật (khi hợp lệ) |
| Lệch tổng chia nhỏ (`splitStale` – US22b) | Khoản đang chia nhỏ mà số tiền cha khác tổng các phần | Hiện cảnh báo "Số tiền đã đổi, cần chia lại danh mục" (`--color-danger-text`) và khoá nút Lưu |
| Lỗi nhập / lỗi đọc | Số tiền > 99.999.999đ hoặc lỗi đọc giao dịch | Dòng lỗi dưới `AmountInput`; nếu lỗi đọc ban đầu hiện `EmptyState` "Không tải được giao dịch." + "Thử lại" |
| Đã lưu | Bấm "Lưu thay đổi" | Đóng sheet về màn đã mở (`HomeScreen`, `HistoryScreen` kèm `Snackbar` "Đã lưu thay đổi", hoặc quay lại `ReportCategoryDetailScreen`) |
| Đã xoá | Bấm "Xoá khoản này" | Xoá mềm (`deletedAt`, BR-90), đồng bộ lịch nhắc 21:00, đóng sheet; ở `HomeScreen` / `HistoryScreen` hiện `Snackbar` "Đã xoá khoản 30.000đ" + nút "Hoàn tác" trong 8 giây (Q15) |
| Hoàn tác | Bấm "Hoàn tác" ở màn gọi trong 8 giây | Gỡ `deletedAt`, khoản hiện lại đúng vị trí và con số tính lại |

**Xoá không có hộp xác nhận** – dùng Hoàn tác 8 giây thay thế (Q6, Q15).

## 3. Thao tác

| Thao tác | Kết quả |
| :--- | :--- |
| Đã sửa (`dirty`) rồi bấm `X`, Back hoặc vuốt xuống | Mở `ConfirmDialog` "Bỏ thay đổi?" với nút "Bỏ" / "Tiếp tục sửa" |
| Bấm "Lưu thay đổi" | Ghi đè giao dịch (kèm phần chia US22b và nhãn US24 nếu đổi); cập nhật `updatedAt` |
| Bấm "Xoá khoản này" | Xoá mềm (`deletedAt`, BR-90); nếu gặp lỗi hiện `Snackbar` "Chưa xoá được. Thử lại." |
| Bấm "Hoàn tác" trong 8 giây | Khôi phục giao dịch (`restoreTransaction`) và đồng bộ lịch nhắc |

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | "Sửa khoản chi" · "Sửa khoản thu" · khi lỗi đọc: "Sửa khoản" |
| Thông tin thời gian | "Ghi lúc <HH:mm>, <Thứ> <dd/mm>" |
| Tuỳ chọn mở rộng | "Chia danh mục" · "Không tính vào báo cáo" · "Tính vào quỹ tháng sau" · "Gắn nhãn" |
| Cảnh báo chia nhỏ | "Số tiền đã đổi, cần chia lại danh mục" · "Đang tải các phần chia…" · "Không tải được các phần chia" |
| Nút chính / nút xoá | "Lưu thay đổi" · "Xoá khoản này" |
| Snackbar phản hồi / lỗi | "Đã lưu thay đổi" · "Đã xoá khoản <số tiền>" + "Hoàn tác" · "Chưa lưu được. Thử lại." · "Chưa xoá được. Thử lại." |
| Hỏi khi đóng | "Bỏ thay đổi?" · "Bỏ" · "Tiếp tục sửa" |

## 5. Ngoài phạm vi

- Không đổi ngày đã ghi (`BR-11`, Q7) và không đổi loại `Chi` <-> `Thu` (muốn đổi ngày hoặc loại thì xoá rồi ghi lại).
- Không có màn thùng rác "Đã xoá gần đây" riêng (dọn hẳn bản ghi xoá mềm quá 30 ngày chạy ngầm theo `BR-91`, US21).
- Không chọn xoá hàng loạt nhiều khoản cùng lúc.
