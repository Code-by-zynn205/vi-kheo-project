# Màn hình `RecurringListScreen` (nhóm Định kỳ & Dành sẵn – M9)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Đề xuất (từ Figma đợt 2 M9) · **Phụ trách:** Nguyễn Diên Tiến, Lê Thị Nhật Vy · **Cập nhật:** 01/12/2026

- **User Story:** US09a (Quy tắc định kỳ & xác nhận phát sinh) · US09b (Dành sẵn khoản cố định trong hạn mức ngày)
- **Sprint:** 5 (R2.1)
- **Figma:** `screen-inventory.md` M9 (`RecurringListScreen / Default`, `/ Empty`, `/ Paused` · `RecurringFormScreen / Create`, `/ MonthlyDay31`, `/ Edit` · `HomeScreen / PendingRecurring` · `ConfirmRecurringSheet / Default`, `/ EditAmount` · `BudgetScreen / ReserveFixedCosts`) · Prototype luồng `P11`
- **Mở từ:** mục "Khoản định kỳ" trên `BudgetScreen` / `SettingsScreen`; thẻ nhắc "Khoản định kỳ chờ xác nhận" trên `HomeScreen`

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục các màn hình trong nhóm M9

### 1.1 `RecurringListScreen`
1. `TopBar` back-title: "Khoản định kỳ" + nút "+ Thêm" (vùng bấm ≥ 48 × 48).
2. Mục "Đang chạy" (`ACTIVE`): danh sách `RecurringItem` — tên/ghi chú, chu kỳ ("Hằng tháng · ngày 05"), ngày tới hạn tiếp theo ("Kỳ tới: 05/12"), nhãn "Cố định" (nếu `isFixedCost`), số tiền (`−1.200.000đ` / `+1.200.000đ`).
3. Mục "Tạm dừng" (`PAUSED`) & "Đã kết thúc" (`ENDED`) nằm bên dưới (chỉ hiện khi có bản ghi).

### 1.2 `RecurringFormScreen` (Tạo / Sửa quy tắc)
1. `TopBar` back-title: "Thêm khoản định kỳ" / "Sửa khoản định kỳ".
2. `SegmentedControl` `Chi | Thu`, `AmountInput` + `NumericKeypad`, `QuickCategoryChip` (khi `Chi`), `NoteInput`.
3. `FrequencyPicker`: `Hằng ngày | Hằng tuần | Hai tuần | Hằng tháng | Hằng năm` + chọn ngày trong tháng (`1`–`31`); khi chọn `29`–`31` hiện chú thích `MonthlyDay31`: "Tháng ngắn hơn sẽ tự dùng ngày cuối tháng" (`BR-50`).
4. `ToggleRow` "Khoản cố định (dành sẵn trong ngân sách)" (`isFixedCost`, dùng cho US09b).
5. `SegmentedControl` cách ghi nhận: "Hỏi xác nhận" (`CONFIRM`, mặc định) · "Tự động ghi" (`AUTO`, `BR-53`).
6. Chọn nhắc trước hạn `0`–`7` ngày (`remindDaysBefore`, nhắc lúc 20:00 – `BR-122`).
7. Nút chính "Lưu khoản định kỳ" + nút phụ "Tạm dừng" / "Tiếp tục" / "Kết thúc" khi ở chế độ Sửa.

### 1.3 `HomeScreen / PendingRecurring` & `ConfirmRecurringSheet`
1. Trên `HomeScreen` (giữa `DailyAllowanceCard` và "Chi tiêu hôm nay"): thẻ nền `--color-warning-light` khi có ≥ 1 lần phát sinh `PENDING`: "Có <n> khoản định kỳ cần xác nhận" + nút "Xem" (`ConfirmRecurringSheet`).
2. `ConfirmRecurringSheet`: danh sách các lần phát sinh `PENDING` (cả quá hạn 7 ngày vẫn giữ, `BR-55`), hiển thị tên, hạn ngày, số tiền dự kiến (chạm để sửa số tiền nếu là tiền điện/nước thay đổi – `EditAmount`), hai nút "Xác nhận ghi" (`POSTED`) và "Bỏ qua kỳ này" (`SKIPPED`).

### 1.4 `BudgetScreen / ReserveFixedCosts` (US09b)
1. Trên `BudgetScreen`: thêm `ToggleRow` "Dành sẵn cho khoản cố định tháng này" (`reserveFixedCosts`, `BR-25`).
2. Khi bật: hiện dòng tóm tắt "Đang dành sẵn <tổng>đ cho <n> khoản cố định chưa chi" và khung xem trước hạn mức ngày tính theo công thức 10.2.

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Trống (`Empty`) | Chưa có quy tắc nào | `EmptyState`: "Chưa có khoản định kỳ nào" + nút "+ Thêm khoản định kỳ" |
| Có quy tắc (`Default` / `Paused`) | Có ≥ 1 quy tắc | Chia nhóm Đang chạy / Tạm dừng |
| Ngày 31 (`MonthlyDay31`) | Chọn chu kỳ tháng, ngày 29–31 | Dòng chú thích "Tháng ngắn hơn sẽ tự dùng ngày cuối tháng" |
| Có kỳ chờ (`PendingRecurring`) | Có `RecurringOccurrence` trạng thái `PENDING` | Hiện thẻ nhắc trên `HomeScreen` |
| Lỗi đọc/ghi | Lỗi SQLite | `EmptyState` / `Snackbar` "Chưa lưu được. Thử lại." |

## 3. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề danh sách | "Khoản định kỳ" |
| Tiêu đề tạo / sửa | "Thêm khoản định kỳ" · "Sửa khoản định kỳ" |
| Trống | "Chưa có khoản định kỳ nào" · "+ Thêm khoản định kỳ" |
| Chú thích ngày 31 | "Tháng ngắn hơn sẽ tự dùng ngày cuối tháng" |
| Khoản cố định | "Khoản cố định (dành sẵn trong ngân sách)" |
| Dành sẵn ở Budget | "Dành sẵn cho khoản cố định tháng này" |
| Thẻ nhắc trên Home | "Có <n> khoản định kỳ cần xác nhận" · "Xem" |
| Nút xác nhận / bỏ qua | "Xác nhận ghi" · "Bỏ qua kỳ này" |

## 4. Ngoài phạm vi

- Nhắc push từ máy chủ; tự động khấu trừ tài khoản ngân hàng.
- Tích hợp nhiều ví (`walletId` của `E10` để trống ở Sprint 5, gắn ở Sprint 8b – `US13a`).
