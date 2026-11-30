# Màn hình `SplitCategoriesSheet` và mở rộng `AddExpenseScreen` (nhóm Ghi chi nâng cao – M2+)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Đề xuất (chuyển hoá chi tiết từ Figma đợt 2 M2+) · **Phụ trách:** Phạm Viết Hưng, Lê Thị Nhật Vy, Coordinator & PR Lead · **Cập nhật:** 01/12/2026

- **User Story:** US22a (Ghi giao dịch quá khứ ≤ 60 ngày, loại khỏi báo cáo, khoản thu tháng sau) · US22b (Chia một giao dịch vào nhiều danh mục)
- **Sprint:** 6 (R2.2)
- **Figma:** `screen-inventory.md` M2+ (`AddExpenseScreen / PastDate`, `/ DateTooOld`, `SplitCategoriesSheet / Default`, `/ SumMismatch`)
- **Mở từ:** hàng tuỳ chọn mở rộng gọn ("Tuỳ chọn thêm") ngay dưới `NoteInput` trên `AddExpenseScreen` và `EditTransactionSheet`

> **Nguyên tắc sống còn (HMW1):** luồng ghi nhanh mặc định KHÔNG ĐỔI — mở `AddExpenseScreen` vẫn gõ số tiền → bấm Lưu trong **≤ 3 thao tác (< 5 giây)**. Mọi tuỳ chọn nâng cao của M2+ nằm gọn dưới 1 hàng chip phụ không chiếm chỗ và không bắt buộc bấm.

## 1. Bố cục mở rộng trên `AddExpenseScreen` (US22a)

1. Ngay dưới `NoteInput`, hiện 1 hàng tuỳ chọn nhỏ gọn (cuộn ngang hoặc 2–3 chip cao 48px):
   - Chip ngày: mặc định `"Hôm nay"` → bấm mở `CalendarSheet` chọn ngày trong khoảng `[today - 60 ngày, today]` (`BR-12`, `Q12`).
   - Khi chọn ngày quá khứ (`PastDate`): chip đổi nhãn thành `"18/11/2026"` màu `--color-primary`; dòng chú thích phụ `"Khoản này sẽ tính vào ngày 18/11"`.
   - Khi cố chọn ngày > hôm nay (`ERR_DATE_FUTURE`): báo `"Không ghi khoản cho ngày tương lai"`; ngày < `today - 60 ngày` (`DateTooOld` / `ERR_DATE_TOO_OLD`): báo `"Chỉ ghi được trong 60 ngày gần nhất"`.
   - Chip `"Chia danh mục"` (chỉ ở chế độ `Chi`, `amount > 0` – US22b): bấm mở `SplitCategoriesSheet`.
   - Công tắc gọn `"Không tính vào báo cáo"` (`excludeFromReport`, `BR-16`, chỉ ở chế độ `Chi`): chú thích `"Vẫn trừ vào hạn mức ngày, chỉ ẩn khỏi biểu đồ báo cáo"`.
   - Công tắc gọn `"Tính vào quỹ tháng sau"` (chỉ ở chế độ `Thu`, `Q1` phương án B): khi bật, đặt `budgetMonth` (hoặc lưu `date` ghi chú rõ quy tắc áp dụng tháng kế tiếp theo PRD US22a).

## 2. Bố cục `SplitCategoriesSheet` (US22b)

1. `TopBar` sheet: `"Chia nhiều danh mục"` + nút `X`.
2. Thanh tóm tắt tổng cố định trên cùng:
   - `"Tổng khoản chi: 250.000đ"`
   - `"Đã chia: 200.000đ · Còn lại: 50.000đ"` (khi còn lại = 0 hiện màu `--color-success-text`: `"Đã khớp tổng 250.000đ"`; khi vượt tổng hiện `--color-danger-text`: `"Vượt tổng 20.000đ"`).
3. Danh sách `AmountSplitRow` (`design-system` §4.3 — tối thiểu 2 phần, tối đa 6 phần):
   - Mỗi hàng gồm: chip chọn danh mục (`6 danh mục` chi), ô số tiền (chạm để nhập bằng `NumericKeypad`), ghi chú nhỏ tuỳ chọn (`≤ 100` ký tự), nút xoá hàng (khi có > 2 hàng).
4. Nút phụ `"+ Thêm danh mục"` (ẩn khi đủ 6 phần).
5. Nút chính `"Xác nhận chia"` — chỉ bật khi có ≥ 2 phần, mọi phần có `amount > 0`, danh mục không rỗng, và **tổng các phần === số tiền giao dịch cha** (`BR-14`). Khi chưa khớp hiện dòng lỗi `ERR_SPLIT_SUM_MISMATCH`: `"Tổng các phần phải bằng <số tiền>"`.

## 3. Hành vi khi đổi số tiền cha sau khi đã chia (`BR-14`)

- Trên `AddExpenseScreen` hoặc `EditTransactionSheet`: nếu người dùng đã chia nhỏ rồi sửa số tiền cha khiến tổng các phần không còn khớp → hiện cảnh báo `"Số tiền đã đổi, cần chia lại danh mục"` và khoá nút Lưu cho tới khi mở `SplitCategoriesSheet` khớp lại tổng (hoặc bấm `"Bỏ chia nhỏ"` để quay về 1 danh mục).

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Chip ngày mặc định | `"Hôm nay"` |
| Lỗi ngày tương lai | `"Không ghi khoản cho ngày tương lai"` |
| Lỗi quá 60 ngày | `"Chỉ ghi được trong 60 ngày gần nhất"` |
| Tiêu đề sheet chia | `"Chia nhiều danh mục"` |
| Lỗi tổng không khớp | `"Tổng các phần phải bằng <số tiền>"` |
| Loại khỏi báo cáo | `"Không tính vào báo cáo"` |
| Thu cho tháng sau | `"Tính vào quỹ tháng sau"` |

## 5. Ngoài phạm vi

- Chọn ví (`WalletPicker` của M2+ sẽ gắn ở `US13a` – Sprint 8b).
- Chia tiền cho nhiều người trong phòng trọ (`SharedExpenseSheet` của `US15` – Sprint 8a).
