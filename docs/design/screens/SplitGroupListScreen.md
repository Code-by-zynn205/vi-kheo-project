# Màn hình `SplitGroupListScreen` (nhóm Chia tiền nhóm phòng trọ – M12)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Đề xuất (chuyển hoá chi tiết từ Figma đợt 3 M12) · **Phụ trách:** Nguyễn Tuấn Kiệt, Lê Thị Nhật Vy, Coordinator & PR Lead · **Cập nhật:** 01/12/2026

- **User Story:** US15 (Chia tiền nhóm phòng trọ / đi chơi & gợi ý thanh toán)
- **Sprint:** 8a (R2.3)
- **Figma:** `screen-inventory.md` M12 (`SplitGroupListScreen / Default`, `/ Empty`, `SplitGroupFormScreen / Create`, `SplitGroupDetailScreen / Balances`, `SharedExpenseSheet / Equal`, `/ Exact`, `/ Percent`, `/ SumMismatch`, `SettleUpScreen / Suggestions`, `SettlementSheet / Default`) · Prototype luồng `P15`
- **Mở từ:** mục `"Chia tiền nhóm"` trên `SettingsScreen` hoặc lối tắt trong `HomeScreen` / `BudgetScreen`

## 1. Bố cục các màn hình & sheet nhóm M12

### 1.1 `SplitGroupListScreen` & `SplitGroupFormScreen`
1. `TopBar` back-title: `"Chia tiền nhóm"` + nút `"+ Tạo nhóm"`.
2. Danh sách thẻ nhóm (`ACTIVE` ở trên, `ARCHIVED` thu gọn ở dưới): tên nhóm (vd. `"Phòng trọ 302"`), `MemberAvatar` xếp chồng tối đa 2 (lệch `−12px`), dòng số dư của mình (`"Bạn được nhận +120.000đ"` màu `--color-success-text` hoặc `"Bạn cần trả −85.000đ"` màu `--color-danger-text` hoặc `"Đã cân bằng"`).
3. `SplitGroupFormScreen`: nhập tên nhóm + thêm `2`–`20` thành viên (chỉ tên gọi `displayName`, không thu SĐT/email; mặc định tạo sẵn 1 thành viên `"Tôi"` có `isMe = true`, đúng 1 thành viên `isMe` trong nhóm – `data-analysis.md` E16).

### 1.2 `SplitGroupDetailScreen` (`Balances`)
1. `TopBar` back-title: `<Tên nhóm>` + nút `"Thanh toán"` → mở `SettleUpScreen`.
2. Thẻ **Số dư thành viên** (`BalanceRow`, cao ≥ 48px): mỗi thành viên hiện số dư (`đã trả − phần chịu + nhận − trả`, tổng cả nhóm luôn = `0` – `BR-82`).
3. Nút nổi hoặc nút chính `"+ Ghi khoản chung"` → mở `SharedExpenseSheet`.
4. Danh sách khoản chung & các lượt thanh toán gần đây (mới nhất trước).

### 1.3 `SharedExpenseSheet` (`Equal`, `Exact`, `Percent`, `SumMismatch`)
1. `TopBar` sheet: `"Ghi khoản chung"` + `X`.
2. `AmountInput` + `NumericKeypad`, ghi chú, chọn người trả (`payerMemberId`, mặc định `"Tôi"`).
3. `SegmentedControl` 3 cách chia: `"Chia đều"` (`EQUAL`) · `"Số cụ thể"` (`EXACT`) · `"Phần trăm"` (`PERCENT`):
   - `EQUAL`: chọn danh sách người tham gia → mỗi người = làm tròn xuống `1.000đ`, phần dư cộng cho **người trả** (ví dụ `100.000đ ÷ 3`: hai người `33.000đ`, người trả `34.000đ` – `BR-80`, `EC-19`).
   - `EXACT` / `PERCENT`: danh sách `AmountSplitRow` nhập số tiền hoặc `%`; khi tổng phần ≠ số tiền cha (hoặc tổng % ≠ 100%) hiện lỗi `ERR_SPLIT_SUM_MISMATCH` và khoá nút Lưu (`BR-81`).
4. `ToggleRow` (chỉ bật khi `isMe` là người trả hoặc có phần chịu): `"Ghi phần của tôi vào chi tiêu cá nhân"` — chỉ ghi đúng **`shareAmount` của mình** vào bảng `transactions` (`source = 'SPLIT'`), tuyệt đối không tính phần trả hộ bạn vào hạn mức ngày (`BR-84`).

### 1.4 `SettleUpScreen` (`Suggestions`) & `SettlementSheet`
1. `SettleUpScreen`: danh sách gợi ý thanh toán tối thiểu số lượt chuyển (ghép người âm nhiều nhất với người dương nhiều nhất – `BR-83`), mỗi dòng `"Minh trả Hưng 85.000đ"` + nút `"Ghi nhận"` (cao 48px) → mở `SettlementSheet` xác nhận số tiền & ngày → ghi `Settlement`.

## 2. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | `"Chia tiền nhóm"` · `"Tạo nhóm mới"` · `"Ghi khoản chung"` · `"Gợi ý thanh toán"` |
| Trống | `"Chưa có nhóm chia tiền nào"` · `"+ Tạo nhóm đầu tiên"` |
| Chế độ chia | `"Chia đều"` · `"Số cụ thể"` · `"Phần trăm"` |
| Ghi phần mình | `"Ghi phần của tôi vào chi tiêu cá nhân"` |

## 3. Ngoài phạm vi

- Gửi lời mời online/đồng bộ nhiều máy (thuộc `US17c` Sổ chia sẻ ở R3).
