# Màn hình `DebtListScreen` (nhóm Vay mượn bạn bè – M11)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng, Nguyễn Tuấn Kiệt · **Cập nhật:** 05/12/2026

- **User Story:** US12 (Done, PR #27 – Vay mượn bạn bè & nhắc đến hạn)
- **Sprint:** 8a (R2.3 – Done, PR #27)
- **Mã nguồn đã triển khai (gồm màn hình & component đồng hành):** `src/screens/DebtListScreen.tsx` (`/debts`), **`src/screens/DebtFormScreen.tsx`** (`/debts/form` – màn đồng hành Thêm/Sửa khoản vay), **`src/screens/DebtDetailScreen.tsx`** (`/debts/[id]` – màn đồng hành Chi tiết khoản vay & lịch sử trả), `src/components/DebtCard.tsx`, `src/components/DebtPaymentSheet.tsx`, `src/components/DebtForgiveDialog.tsx`
- **Figma:** `screen-inventory.md` M11 (`DebtListScreen / IOwe`, `/ OwedToMe`, `/ Empty`, `DebtFormScreen / Create`, `DebtDetailScreen / Open`, `/ PartiallyPaid`, `/ Overdue`, `/ Settled`, `DebtPaymentSheet / Default`, `/ OverpayError`, `DebtForgiveDialog / Default`) · Prototype luồng `P14` · đối chiếu lần cuối 05/12/2026
- **Mở từ:** hàng `ListRow` `"Vay mượn bạn bè"` trong mục `"Tiện ích mở rộng"` của `SettingsScreen` (`/debts`); hoặc khi chạm thông báo nhắc đến hạn vay mượn (`BR-123`)

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục các màn hình & sheet nhóm M11

### 1.1 `DebtListScreen` (`src/screens/DebtListScreen.tsx`)
1. `TopBar` back-title: `"Vay mượn bạn bè"` + nút `"+ Thêm"` bên phải (vùng bấm >= 48 x 48).
2. `SegmentedControl` 2 chiều rõ ràng: `"Mình nợ"` (`I_OWE`) · `"Nợ mình"` (`OWED_TO_ME`).
3. Thẻ tổng đầu trang: `"Tổng mình đang nợ: 450.000đ"` (màu `--color-danger-text`) hoặc `"Tổng bạn đang nợ mình: 300.000đ"` (màu `--color-success-text`), kèm chú thích cố định: `"Vay mượn không làm đổi hạn mức chi tiêu hôm nay"` (`BR-72`, `BR-73`, Q10).
4. Danh sách `DebtCard` (`design-system` mục 4.3, xếp các khoản đang mở / trả một phần lên trước): tên gọi bạn (`1`–`40` ký tự, không SĐT), `DebtStatusChip` (`"Đang mở"`, `"Trả một phần"`, `"Quá hạn"`, `"Đã trả hết"`, `"Đã xoá nợ"`), số tiền còn lại (`principal − tổng đã trả`), hạn trả `dueDate` (nếu có).

### 1.2 `DebtFormScreen` (`src/screens/DebtFormScreen.tsx` – Tạo / Sửa khoản vay)
1. `TopBar` back-title: `"Thêm khoản vay"` / `"Sửa khoản vay"`.
2. `SegmentedControl` `"Mình đi vay"` (`I_OWE`) · `"Mình cho vay"` (`OWED_TO_ME`).
3. `TextField` tên bạn (`1`–`40` ký tự, placeholder `"Ví dụ: Nam cùng phòng"` — không thu SĐT).
4. `AmountInput` + `NumericKeypad` cho số tiền gốc `principal > 0` (tối đa `999.999.999đ`).
5. Chọn ngày vay `startDate` (mặc định hôm nay) và hạn trả `dueDate` (tuỳ chọn qua `CalendarSheet`, kiểm tra `dueDate >= startDate`).
6. `ToggleRow` `"Cập nhật số dư ví"` (`affectsWallet`, mặc định tắt cho tới khi triển khai đa ví `US13a`; dù bật hay tắt vẫn tuyệt đối không đổi hạn mức ngày – `BR-72`, `BR-73`).
7. Nút chính `"Lưu khoản vay"`.

### 1.3 `DebtDetailScreen` (`src/screens/DebtDetailScreen.tsx`), `DebtPaymentSheet` & `DebtForgiveDialog`
1. `DebtDetailScreen`: thông tin số tiền gốc, đã trả, còn lại, `DebtStatusChip` (tự hiện `"Quá hạn"` màu `--color-danger-text` khi `dueDate < today` và còn nợ – `BR-74`), nút sửa khoản vay, lịch sử `DebtPayment` (cho phép xoá một lần trả qua `ConfirmDialog` -> trạng thái tự tính lại `SETTLED -> PARTIALLY_PAID`, `EC-20`).
2. Nút chính `"Ghi nhận trả tiền"` -> mở `DebtPaymentSheet`: hiện `"Còn lại: 300.000đ"`; nếu nhập `> 300.000đ` báo `ERR_DEBT_OVERPAY`: `"Chỉ còn nợ 300.000đ"` và khoá nút Lưu (`BR-71`).
3. Nút phụ `"Xoá nợ"` -> mở `DebtForgiveDialog`: xác nhận chuyển `FORGIVEN`; với chiều `OWED_TO_ME`, có `ToggleRow` `"Ghi nhận phần còn lại vào khoản chi danh mục Khác"` (`BR-75`).

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Trống (`Empty`) | Chưa có khoản vay nào ở chiều đang chọn | `EmptyState`: `"Không có khoản vay mượn nào"` + nút `"+ Ghi khoản vay mới"` |
| Đang nợ / Quá hạn (`IOwe`, `OwedToMe`, `Overdue`) | Có >= 1 khoản vay mượn | Thẻ tổng + danh sách `DebtCard` (tự động gắn chip `"Quá hạn"` khi qua `dueDate`) |
| Lỗi trả vượt số nợ (`OverpayError`) | Nhập số tiền trả > số còn lại (`ERR_DEBT_OVERPAY`) | Dòng lỗi `"Chỉ còn nợ <số tiền>"`, khoá nút lưu trong `DebtPaymentSheet` |
| Lỗi đọc / ghi | Lỗi SQLite | `EmptyState`: `"Không tải được dữ liệu. Thử lại."` hoặc `Snackbar`: `"Chưa lưu được. Thử lại."` |

## 3. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | `"Vay mượn bạn bè"` · `"Thêm khoản vay"` · `"Sửa khoản vay"` · `"Ghi nhận trả tiền"` |
| Chiều nợ | `"Mình nợ"` · `"Nợ mình"` (trên form: `"Mình đi vay"` · `"Mình cho vay"`) |
| Chú thích cố định | `"Vay mượn không làm đổi hạn mức chi tiêu hôm nay"` |
| Trống | `"Không có khoản vay mượn nào"` · `"+ Ghi khoản vay mới"` |
| Lỗi trả vượt / ngày hạn | `"Chỉ còn nợ <số tiền>"` · `"Hạn trả không được trước ngày vay"` |
| Xoá nợ | `"Xoá nợ"` · `"Ghi nhận phần còn lại vào khoản chi danh mục Khác"` |

## 4. Ngoài phạm vi

- Tính lãi suất, vay ngân hàng/thẻ tín dụng (`F15`), gửi tin nhắn đòi nợ tự động.
