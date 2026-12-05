# Màn hình `RecurringListScreen` (nhóm Định kỳ & Dành sẵn – M9)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng, Nguyễn Diên Tiến · **Cập nhật:** 05/12/2026

- **User Story:** US09a (Done, PR #23 – Quy tắc định kỳ & xác nhận phát sinh) · US09b (Done, PR #23 – Dành sẵn khoản cố định trong hạn mức ngày)
- **Sprint:** 5 (R2.1 – Done, PR #23)
- **Mã nguồn đã triển khai (gồm màn hình & component đồng hành):** `src/screens/RecurringListScreen.tsx` (`/recurring`), **`src/screens/RecurringFormScreen.tsx`** (`/recurring/form` – màn đồng hành Thêm/Sửa quy tắc định kỳ), `src/components/RecurringItem.tsx`, `src/components/FrequencyPicker.tsx`, `src/components/ConfirmRecurringSheet.tsx` (`PendingRecurringCard`, `ConfirmRecurringSheet`), tích hợp trên `src/screens/HomeScreen.tsx` và `src/screens/BudgetScreen.tsx`
- **Figma:** `screen-inventory.md` M9 (`RecurringListScreen / Default`, `/ Empty`, `/ Paused` · `RecurringFormScreen / Create`, `/ MonthlyDay31`, `/ Edit` · `HomeScreen / PendingRecurring` · `ConfirmRecurringSheet / Default`, `/ EditAmount` · `BudgetScreen / ReserveFixedCosts`) · Prototype luồng `P11` · đối chiếu lần cuối 05/12/2026
- **Mở từ:** hàng `ListRow` `"Khoản định kỳ"` trên `BudgetScreen` (`/recurring`); thẻ nhắc `PendingRecurringCard` trên `HomeScreen`; chạm thông báo nhắc định kỳ 20:00 (`BR-122`)

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục các màn hình trong nhóm M9

### 1.1 `RecurringListScreen` (`src/screens/RecurringListScreen.tsx`)
1. `TopBar` back-title: "Khoản định kỳ" + nút "+ Thêm" bên phải (vùng bấm >= 48 x 48).
2. `PendingRecurringCard` (chỉ hiện khi có >= 1 kỳ `PENDING`): "Có <n> khoản định kỳ cần xác nhận" + nút "Xem" -> mở `ConfirmRecurringSheet`.
3. Mục "Đang chạy" (`ACTIVE`): danh sách `RecurringItem` — tên/ghi chú, chu kỳ ("Hằng tháng · ngày 05"), ngày tới hạn tiếp theo ("Kỳ tới: 05/12"), nhãn "Cố định" (nếu `isFixedCost`), số tiền (`−1.200.000đ` / `+1.200.000đ`).
4. Mục "Tạm dừng" (`PAUSED`) & "Đã kết thúc" (`ENDED`) nằm bên dưới (chỉ hiện khi có bản ghi).

### 1.2 `RecurringFormScreen` (`src/screens/RecurringFormScreen.tsx` – Tạo / Sửa quy tắc)
1. `TopBar` back-title: "Thêm khoản định kỳ" / "Sửa khoản định kỳ".
2. `SegmentedControl` `Chi | Thu`, `AmountInput` + `NumericKeypad`, `QuickCategoryChip` (khi `Chi`), `NoteInput`.
3. `FrequencyPicker`: `Hằng ngày | Hằng tuần | Hai tuần | Hằng tháng | Hằng năm` + chọn ngày trong tháng (`1`–`31`); khi chọn `29`–`31` hiện chú thích `MonthlyDay31`: "Tháng ngắn hơn sẽ tự dùng ngày cuối tháng" (`BR-50`).
4. `ToggleRow` "Khoản cố định (dành sẵn trong ngân sách)" (`isFixedCost`, chỉ hiện cho khoản `Chi`, dùng cho US09b).
5. `SegmentedControl` cách ghi nhận: "Hỏi xác nhận" (`CONFIRM`, mặc định) · "Tự động ghi" (`AUTO`, `BR-53`).
6. Chọn "Nhắc trước hạn (ngày)" `0`–`7` ngày (`remindDaysBefore`, dòng chú thích "Nhắc lúc 20:00; chọn 0 để không nhắc trước" – `BR-122`).
7. Vùng cuối màn: nút chính "Lưu khoản định kỳ" + hàng nút phụ khi ở chế độ Sửa ("Tạm dừng" / "Tiếp tục" và nút `dangerText` "Kết thúc" mở `ConfirmDialog` "Kết thúc khoản định kỳ này?").

### 1.3 `HomeScreen / PendingRecurring` & `ConfirmRecurringSheet`
1. Trên `HomeScreen` (dưới `DailyAllowanceCard` / `StreakCard`): thẻ `PendingRecurringCard` nền `--color-warning-light` khi có >= 1 lần phát sinh `PENDING`: "Có <n> khoản định kỳ cần xác nhận" + nút "Xem".
2. `ConfirmRecurringSheet`: danh sách các lần phát sinh `PENDING` (cả quá hạn vẫn giữ và ghi chú `quá hạn <k> ngày`, `BR-55`), hiển thị tên, hạn ngày, số tiền dự kiến (chạm vào số tiền để mở khung sửa số tiền tạm thời trước khi ghi – `EditAmount`), hai nút "Xác nhận ghi" (`POSTED`) và "Bỏ qua kỳ này" (`SKIPPED`).

### 1.4 `BudgetScreen / ReserveFixedCosts` (US09b)
1. Trên `BudgetScreen`: `ToggleRow` "Dành sẵn cho khoản cố định tháng này" (`reserveFixedCosts`, `BR-25`).
2. Khi bật: hiện dòng tóm tắt "Đang dành sẵn <tổng> cho <n> khoản cố định chưa chi" và khung xem trước hạn mức ngày tính theo công thức 10.2.

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Trống (`Empty`) | Chưa có quy tắc và không có kỳ chờ nào | `EmptyState`: "Chưa có khoản định kỳ nào" + nút "+ Thêm khoản định kỳ" |
| Có quy tắc (`Default` / `Paused`) | Có >= 1 quy tắc | Chia nhóm Đang chạy / Tạm dừng / Đã kết thúc |
| Ngày 31 (`MonthlyDay31`) | Chọn chu kỳ tháng, ngày 29–31 | Dòng chú thích "Tháng ngắn hơn sẽ tự dùng ngày cuối tháng" |
| Có kỳ chờ (`PendingRecurring`) | Có `RecurringOccurrence` trạng thái `PENDING` | Hiện `PendingRecurringCard` trên `HomeScreen` và `RecurringListScreen` |
| Lỗi đọc/ghi | Lỗi SQLite | `EmptyState` / `Snackbar` "Chưa lưu được. Thử lại." |

## 3. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề danh sách / tạo / sửa | "Khoản định kỳ" · "Thêm khoản định kỳ" · "Sửa khoản định kỳ" |
| Trống | "Chưa có khoản định kỳ nào" · "+ Thêm khoản định kỳ" |
| Chú thích ngày 31 | "Tháng ngắn hơn sẽ tự dùng ngày cuối tháng" |
| Khoản cố định | "Khoản cố định (dành sẵn trong ngân sách)" · "Dành sẵn cho khoản cố định tháng này" |
| Nhắc trước hạn | "Nhắc trước hạn (ngày)" · "Nhắc lúc 20:00; chọn 0 để không nhắc trước" |
| Thẻ nhắc & Sheet xác nhận | "Có <n> khoản định kỳ cần xác nhận" · "Xem" · "Xác nhận ghi" · "Bỏ qua kỳ này" |
| Tạm dừng / Kết thúc | "Tạm dừng" · "Tiếp tục" · "Kết thúc" · "Kết thúc khoản định kỳ này?" |

## 4. Ngoài phạm vi

- Nhắc push từ máy chủ; tự động khấu trừ tài khoản ngân hàng.
- Tích hợp nhiều ví (`walletId` của `E10` để trống, gắn khi triển khai `US13a` – Sprint 8b).
