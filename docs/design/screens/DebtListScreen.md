# Màn hình `DebtListScreen` (nhóm Vay mượn bạn bè – M11)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Đề xuất (chuyển hoá chi tiết từ Figma đợt 3 M11) · **Phụ trách:** Nguyễn Tuấn Kiệt, Lê Thị Nhật Vy, Coordinator & PR Lead · **Cập nhật:** 01/12/2026

- **User Story:** US12 (Vay mượn bạn bè & nhắc đến hạn)
- **Sprint:** 8a (R2.3)
- **Figma:** `screen-inventory.md` M11 (`DebtListScreen / IOwe`, `/ OwedToMe`, `/ Empty`, `DebtFormScreen / Create`, `DebtDetailScreen / Open`, `/ PartiallyPaid`, `/ Overdue`, `/ Settled`, `DebtPaymentSheet / Default`, `/ OverpayError`, `DebtForgiveDialog / Default`) · Prototype luồng `P14`
- **Mở từ:** mục `"Vay mượn bạn bè"` trong `SettingsScreen` / `BudgetScreen`

## 1. Bố cục các màn hình & sheet nhóm M11

### 1.1 `DebtListScreen`
1. `TopBar` back-title: `"Vay mượn bạn bè"` + nút `"+ Thêm"`.
2. `SegmentedControl` 2 chiều rõ ràng: `"Mình nợ"` (`I_OWE`) · `"Nợ mình"` (`OWED_TO_ME`).
3. Thẻ tổng đầu trang: `"Tổng mình đang nợ: 450.000đ"` (màu `--color-danger-text`) hoặc `"Tổng bạn đang nợ mình: 300.000đ"` (màu `--color-success-text`), kèm chú thích cố định: `"Vay mượn không làm đổi hạn mức chi tiêu hôm nay"` (`BR-72`, `BR-73`).
4. Danh sách `DebtCard` (`design-system` §4.3): tên gọi bạn (`1`–`40` ký tự, không SĐT), `StatusChip` (`"Đang mở"`, `"Trả một phần"`, `"Quá hạn"`, `"Đã trả hết"`, `"Đã xoá nợ"`), số tiền còn lại (`principal − tổng đã trả`), hạn trả `dueDate` (nếu có).

### 1.2 `DebtFormScreen`
1. `SegmentedControl` `"Mình đi vay"` (`I_OWE`) · `"Mình cho vay"` (`OWED_TO_ME`).
2. `TextField` tên bạn (`1`–`40` ký tự, placeholder `"Ví dụ: Nam cùng phòng"` — không thu SĐT).
3. `AmountInput` + `NumericKeypad` cho số tiền gốc `principal > 0`.
4. Chọn ngày vay `startDate` (mặc định hôm nay) và hạn trả `dueDate` (tuỳ chọn, `dueDate >= startDate`).
5. `ToggleRow` `"Cập nhật số dư ví"` (`affectsWallet`, mặc định tắt cho tới khi có đa ví `US13a`; dù bật hay tắt vẫn KHÔNG đổi hạn mức ngày – `BR-72`, `BR-73`).
6. Nút chính `"Lưu khoản vay"`.

### 1.3 `DebtDetailScreen`, `DebtPaymentSheet` & `DebtForgiveDialog`
1. `DebtDetailScreen`: thông tin gốc, đã trả, còn lại, `StatusChip` (tự hiện `"Quá hạn"` màu `--color-danger-text` khi `dueDate < today` và còn nợ – `BR-74`), lịch sử `DebtPayment` (cho phép xoá một lần trả → trạng thái tự tính lại `SETTLED → PARTIALLY_PAID`, `EC-20`).
2. Nút chính `"Ghi nhận trả tiền"` → `DebtPaymentSheet`: hiện `"Còn lại: 300.000đ"`; nếu nhập `> 300.000đ` báo `ERR_DEBT_OVERPAY`: `"Chỉ còn nợ 300.000đ"` và khoá nút Lưu (`BR-71`).
3. Nút phụ `"Xoá nợ"` → `DebtForgiveDialog`: xác nhận chuyển `FORGIVEN`; với chiều `OWED_TO_ME`, có `ToggleRow` `"Ghi nhận phần còn lại vào khoản chi danh mục Khác"` (`BR-75`).

## 2. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | `"Vay mượn bạn bè"` · `"Thêm khoản vay"` · `"Ghi nhận trả tiền"` |
| Chiều nợ | `"Mình nợ"` · `"Nợ mình"` |
| Trống | `"Không có khoản vay mượn nào"` · `"+ Ghi khoản vay mới"` |
| Lỗi trả vượt | `"Chỉ còn nợ <số tiền>"` |
| Xoá nợ | `"Xoá nợ"` · `"Ghi nhận phần còn lại vào khoản chi danh mục Khác"` |

## 3. Ngoài phạm vi

- Tính lãi suất, vay ngân hàng/thẻ tín dụng (`F15`), gửi tin nhắn đòi nợ tự động.
