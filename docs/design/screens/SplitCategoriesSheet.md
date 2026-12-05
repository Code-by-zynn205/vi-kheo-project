# Màn hình `SplitCategoriesSheet` và mở rộng `AddExpenseScreen` / `EditTransactionSheet` (nhóm Ghi chi nâng cao – M2+)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng · **Cập nhật:** 05/12/2026

- **User Story:** US22a (Done, PR #26 – Ghi giao dịch quá khứ <= 60 ngày, loại khỏi báo cáo, khoản thu tháng sau) · US22b (Done, PR #26 – Chia một giao dịch vào 2–6 danh mục) · liên kết US23 (Done, PR #28 – chọn danh mục tự tạo 2 cấp trong các phần chia)
- **Sprint:** 6 (R2.2 – Done, PR #26; tích hợp danh mục tự tạo ở PR #28)
- **Mã nguồn đã triển khai:** `src/components/SplitCategoriesSheet.tsx` (`SplitCategoriesSheet`, `SplitSummary`, `OptionChip`), tích hợp trực tiếp trên `src/screens/AddExpenseScreen.tsx` và `src/screens/EditTransactionSheet.tsx` (kèm `src/components/CalendarSheet.tsx`)
- **Figma:** `screen-inventory.md` M2+ (`AddExpenseScreen / PastDate`, `/ DateTooOld`, `SplitCategoriesSheet / Default`, `/ SumMismatch`) · đối chiếu lần cuối 05/12/2026
- **Mở từ:** hàng chip tuỳ chọn nâng cao ngay dưới `NoteInput` trên `AddExpenseScreen` và `EditTransactionSheet`

> **Nguyên tắc sống còn (HMW1):** luồng ghi nhanh mặc định KHÔNG ĐỔI — mở `AddExpenseScreen` vẫn gõ số tiền -> bấm Lưu trong **<= 3 thao tác (< 5 giây)**. Mọi tuỳ chọn nâng cao của M2+ nằm gọn dưới 1 hàng `OptionChip` phụ không bắt buộc bấm.

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục mở rộng trên `AddExpenseScreen` & `EditTransactionSheet` (US22a)

1. Ngay dưới `NoteInput`, hiện hàng `OptionChip` cao >= 48px:
   - **Chip ngày** (chỉ trên `AddExpenseScreen` – sửa giao dịch giữ không đổi ngày theo `BR-11`): mặc định `"Hôm nay"` -> bấm mở `CalendarSheet` chọn ngày trong khoảng `[today - 60 ngày, today]` (`BR-12`, `Q12`).
   - Khi chọn ngày quá khứ (`PastDate`): chip đổi sang trạng thái đang chọn với nhãn `"18/11/2026"`; hiện dòng chú thích phụ `"Khoản này sẽ tính vào ngày 18/11"`.
   - Khi cố chọn ngày > hôm nay (`ERR_DATE_FUTURE`): báo `"Không ghi khoản cho ngày tương lai"`; ngày < `today - 60 ngày` (`DateTooOld` / `ERR_DATE_TOO_OLD`): báo `"Chỉ ghi được trong 60 ngày gần nhất"`.
   - **Chip `"Chia danh mục"`** (trên cả `AddExpenseScreen` và `EditTransactionSheet`, ở chế độ `Chi` khi chưa chia, bật khi `amount > 0` – US22b): bấm mở `SplitCategoriesSheet`. Khi đã chia xong, hiện thẻ `SplitSummary` với nút chỉnh sửa hoặc `"Bỏ chia nhỏ"`.
   - **Chip công tắc `"Không tính vào báo cáo"`** (`excludeFromReport`, `BR-16`, chế độ `Chi`, trên cả tạo mới và sửa): khi bật hiện chú thích `"Vẫn trừ vào hạn mức ngày, chỉ ẩn khỏi biểu đồ báo cáo"`.
   - **Chip công tắc `"Tính vào quỹ tháng sau"`** (`budgetMonth`, chế độ `Thu`, `Q1` phương án B, trên cả tạo mới và sửa): tính khoản thu vào quỹ ngân sách của tháng kế tiếp.

## 2. Bố cục `SplitCategoriesSheet` (`src/components/SplitCategoriesSheet.tsx` – US22b)

1. `TopBar` sheet: `"Chia nhiều danh mục"` + nút `X`.
2. Thanh tóm tắt tổng cố định trên cùng:
   - `"Tổng khoản chi: 250.000đ"`
   - `"Đã chia: 200.000đ · Còn lại: 50.000đ"` (khi còn lại = 0 hiện màu `--color-success-text`: `"Đã khớp tổng 250.000đ"`; khi vượt tổng hiện `--color-danger-text`: `"Vượt tổng 20.000đ"`).
3. Danh sách 2–6 phần chia (khởi tạo mặc định phần 1 nhận toàn bộ số tiền cha để gõ phần 2 thuận tiện):
   - Mỗi hàng gồm: chip chọn danh mục (hỗ trợ cả danh mục tự tạo đang hiện – US23), ô số tiền (chạm để nhập bằng `NumericKeypad`), ghi chú nhỏ tuỳ chọn (`<= 100` ký tự), nút xoá hàng (khi có > 2 hàng).
4. Nút phụ `"+ Thêm danh mục"` (ẩn khi đủ 6 phần).
5. Nút chính `"Xác nhận chia"` — chỉ bật khi có >= 2 phần, mọi phần có `amount > 0`, danh mục hợp lệ, và **tổng các phần === số tiền giao dịch cha** (`BR-14`). Khi chưa khớp hiện dòng lỗi `ERR_SPLIT_SUM_MISMATCH`: `"Tổng các phần phải bằng <số tiền>"`.

## 3. Hành vi khi đổi số tiền cha sau khi đã chia (`BR-14`)

- Trên `AddExpenseScreen` hoặc `EditTransactionSheet`: nếu người dùng đã chia nhỏ rồi sửa số tiền cha khiến tổng các phần không còn khớp -> thẻ `SplitSummary` hiện cảnh báo `"Số tiền đã đổi, cần chia lại danh mục"` và khoá nút Lưu cho tới khi mở `SplitCategoriesSheet` khớp lại tổng (hoặc bấm `"Bỏ chia nhỏ"` để quay về 1 danh mục).

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Chip ngày mặc định | `"Hôm nay"` |
| Lỗi ngày tương lai / quá 60 ngày | `"Không ghi khoản cho ngày tương lai"` · `"Chỉ ghi được trong 60 ngày gần nhất"` |
| Tiêu đề sheet chia | `"Chia nhiều danh mục"` |
| Lỗi tổng không khớp / đổi số tiền cha | `"Tổng các phần phải bằng <số tiền>"` · `"Số tiền đã đổi, cần chia lại danh mục"` |
| Loại khỏi báo cáo | `"Không tính vào báo cáo"` · `"Vẫn trừ vào hạn mức ngày, chỉ ẩn khỏi biểu đồ báo cáo"` |
| Thu cho tháng sau | `"Tính vào quỹ tháng sau"` |

## 5. Ngoài phạm vi

- Chọn ví (`WalletPicker` của M2+ sẽ gắn khi triển khai `US13a` – Sprint 8b).
- Chia tiền cho nhiều người trong phòng trọ (`SharedExpenseSheet` thuộc `SplitGroupListScreen.md` – US15).
