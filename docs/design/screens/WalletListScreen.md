# Màn hình `WalletListScreen` (nhóm Ví & Chuyển tiền – M8)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong đặc tả – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt, chờ triển khai US13a/US13b · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng, Nguyễn Thị Bình Minh · **Cập nhật:** 05/12/2026

- **User Story:** US13a (Quản lý đa ví & số dư – chờ triển khai) · US13b (Chuyển tiền giữa ví & đối chiếu số dư – chờ triển khai)
- **Sprint:** 8b (R2.3 – đã đủ đặc tả, PRD `US13a-multi-wallets.md`, `US13b-wallet-transfers.md` & Plan, chờ triển khai sau khi xác nhận phỏng vấn)
- **Màn hình & component dự kiến khi triển khai:** `WalletListScreen`, `WalletFormScreen`, `WalletDetailScreen`, `TransferSheet`, `ReconcileSheet`, `WalletArchiveDialog`, `WalletCard`, `WalletIcon`, `WalletTypeChip`
- **Figma:** `screen-inventory.md` M8 (`WalletListScreen / Default`, `/ Empty`, `/ NegativeBalance`, `WalletFormScreen / Create`, `/ Edit`, `/ NameDuplicate`, `WalletDetailScreen / Default`, `TransferSheet / Default`, `/ SameWalletError`, `/ Success`, `ReconcileSheet / Default`, `WalletArchiveDialog / HasBalance`) + M2+ (`AddExpenseScreen / WalletPicker`) · Prototype luồng `P10` · đối chiếu lần cuối 05/12/2026
- **Mở từ:** mục `"Ví của tôi"` từ `BudgetScreen` / `SettingsScreen`, chip chọn ví phụ trên `AddExpenseScreen`

> **Nguyên tắc sống còn (HMW1):** Khi nâng cấp lên đa ví, tự động tạo ví mặc định `"Ví chính"` (`CASH`, `includeInBudget = true`) và gắn vào `Settings.defaultWalletId`. Màn `AddExpenseScreen` chọn sẵn `defaultWalletId` nên sinh viên vẫn ghi chi trong **<= 3 thao tác** không phải chọn lại ví mỗi lần.

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục các màn hình & sheet nhóm M8

### 1.1 `WalletListScreen`
1. `TopBar` back-title: `"Ví của tôi"` + nút `"+ Thêm ví"` (vùng bấm >= 48 x 48).
2. Thẻ tổng số dư: `"Tổng tài sản tính ngân sách"` + số tiền + nút nhanh `"Chuyển tiền"` (mở `TransferSheet` – US13b).
3. Danh sách `WalletCard` (`design-system` mục 4.3): `WalletIcon`, tên ví, loại (`Tiền mặt`, `Ngân hàng`, `Ví điện tử`, `Tiết kiệm`, `Khác`), nhãn `"Mặc định"` hoặc `"Ngoài ngân sách"` (nếu `!includeInBudget`), số dư tính từ `openingBalance + vào − ra` (`BR-34`; nếu < 0 hiện màu `--color-danger-text` kèm cảnh báo `"Số dư đang âm"` – `NegativeBalance`).
4. Mục `"Ví đã lưu trữ"` (`ARCHIVED`) thu gọn ở dưới.

### 1.2 `WalletFormScreen` & `WalletArchiveDialog`
1. `TextField` tên ví (`1`–`30` ký tự, trùng tên báo `ERR_NAME_DUPLICATE`: `"Tên này đã có"`).
2. `WalletTypeChip`: `Tiền mặt` (`CASH`), `Ngân hàng` (`BANK`), `Ví điện tử` (`EWALLET`), `Tiết kiệm` (`SAVINGS`), `Khác` (`OTHER`).
3. `AmountInput` số dư ban đầu (`openingBalance >= 0` khi tạo mới — ghi thành 1 giao dịch `ADJUSTMENT` đầu tiên).
4. `ToggleRow` `"Tính vào ngân sách & hạn mức ngày"` (`includeInBudget`: mặc định bật cho `CASH/BANK/EWALLET`, tắt cho `SAVINGS` – `E06`).
5. `ToggleRow` `"Đặt làm ví mặc định khi ghi chi"`.
6. Lưu trữ ví (`BR-35`): không xoá ví đã có giao dịch; nếu ví đang còn số dư != 0, hiện `WalletArchiveDialog (HasBalance)`: `"Ví còn số dư <số tiền>. Chuyển số dư sang ví khác trước khi lưu trữ?"` (`EC-18`).

### 1.3 `WalletDetailScreen`, `TransferSheet` & `ReconcileSheet` (US13b)
1. `WalletDetailScreen`: số dư hiện tại, 2 nút `"Chuyển tiền"` & `"Đối chiếu số dư"`, danh sách giao dịch của riêng ví đó (chuyển tiền hiển thị mũi tên `"Tiền mặt -> Ngân hàng"`, không dấu `+/−` – `BR-02`).
2. `TransferSheet`: chọn `"Từ ví"`, `"Đến ví"`, `AmountInput`, ngày & ghi chú. Nếu chọn 2 ví giống nhau hiện lỗi `ERR_TRANSFER_SAME_WALLET`: `"Chọn hai ví khác nhau"` (`BR-31`). Hiện chú thích tự động khi chuyển giữa ví `includeInBudget = true` và `false`: `"Chuyển sang ví ngoài ngân sách sẽ trừ khỏi quỹ tháng này"` (`BR-33`).
3. `ReconcileSheet`: hiện `"Số dư trên app: 420.000đ"`, ô nhập `"Số dư thực tế hiện có"` -> tự tính chênh lệch (`+30.000đ` hoặc `−30.000đ`) và ghi 1 giao dịch `ADJUSTMENT` (không vào báo cáo danh mục, không vào hạn mức ngày – `BR-15`, `BR-36`).

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Mặc định (`Default`) | Có >= 1 ví đang hoạt động | Thẻ tổng số dư + danh sách `WalletCard` |
| Trống (`Empty`) | Chưa có ví nào ngoài ví khởi tạo | Gợi ý thêm ví ngân hàng / ví điện tử |
| Số dư âm (`NegativeBalance`) | Số dư ví < 0 | Số tiền màu `--color-danger-text` kèm dòng `"Số dư đang âm"` |
| Lỗi trùng tên / trùng ví | Tạo ví trùng tên hoặc chuyển tiền cùng 1 ví | `"Tên này đã có"` · `"Chọn hai ví khác nhau"` |
| Lỗi đọc / ghi | Lỗi SQLite | `EmptyState` `"Không tải được dữ liệu. Thử lại."` + `"Thử lại"` |

## 3. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | `"Ví của tôi"` · `"Thêm ví"` · `"Chuyển tiền"` · `"Đối chiếu số dư"` |
| Lỗi trùng tên / trùng ví | `"Tên này đã có"` · `"Chọn hai ví khác nhau"` |
| Cảnh báo số dư âm | `"Số dư đang âm"` |
| Lưu trữ còn tiền | `"Ví còn số dư <số tiền>. Chuyển số dư sang ví khác trước khi lưu trữ?"` |

## 4. Ngoài phạm vi

- Liên kết ngân hàng tự động (`F13`), đa ngoại tệ ngoài VND.
