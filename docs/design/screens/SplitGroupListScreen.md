# Màn hình `SplitGroupListScreen` (nhóm Chia tiền nhóm phòng trọ – M12)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng, Nguyễn Tuấn Kiệt · **Cập nhật:** 05/12/2026

- **User Story:** US15 (Done, PR #25 – Chia tiền nhóm phòng trọ / đi chơi & gợi ý thanh toán tối thiểu số lượt chuyển)
- **Sprint:** 8a (R2.3 – Done, PR #25)
- **Mã nguồn đã triển khai (gồm màn hình & component đồng hành):** `src/screens/SplitGroupListScreen.tsx` (`/groups`), **`src/screens/SplitGroupFormScreen.tsx`** (`/groups/form` – màn đồng hành Tạo nhóm mới), **`src/screens/SplitGroupDetailScreen.tsx`** (`/groups/[id]` – màn đồng hành Số dư thành viên & khoản chung), **`src/screens/SettleUpScreen.tsx`** (`/groups/settle` – màn đồng hành Gợi ý thanh toán), `src/components/MemberAvatar.tsx`, `src/components/BalanceRow.tsx`, `src/components/SharedExpenseSheet.tsx`, `src/components/SettlementSheet.tsx`
- **Figma:** `screen-inventory.md` M12 (`SplitGroupListScreen / Default`, `/ Empty`, `SplitGroupFormScreen / Create`, `SplitGroupDetailScreen / Balances`, `SharedExpenseSheet / Equal`, `/ Exact`, `/ Percent`, `/ SumMismatch`, `SettleUpScreen / Suggestions`, `SettlementSheet / Default`) · Prototype luồng `P15` · đối chiếu lần cuối 05/12/2026
- **Mở từ:** hàng `ListRow` `"Chia tiền nhóm"` trong mục `"Tiện ích mở rộng"` của `SettingsScreen` (`/groups`)

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục các màn hình & sheet nhóm M12

### 1.1 `SplitGroupListScreen` (`src/screens/SplitGroupListScreen.tsx`) & `SplitGroupFormScreen` (`src/screens/SplitGroupFormScreen.tsx`)
1. `TopBar` back-title: `"Chia tiền nhóm"` + nút `"+ Tạo nhóm"` bên phải (vùng bấm >= 48 x 48).
2. Danh sách thẻ nhóm (`ACTIVE` ở trên, `ARCHIVED` thu gọn ở dưới): tên nhóm (vd. `"Phòng trọ 302"`), `MemberAvatar` xếp chồng tối đa 2 (lệch `−12px`), dòng số dư của mình (`"Bạn được nhận +120.000đ"` màu `--color-success-text` hoặc `"Bạn cần trả −85.000đ"` màu `--color-danger-text` hoặc `"Đã cân bằng"`).
3. `SplitGroupFormScreen`: `TopBar` `"Tạo nhóm mới"`, nhập tên nhóm (`1`–`40` ký tự) + thêm `2`–`20` thành viên (chỉ tên gọi `displayName` tối đa `30` ký tự, không thu SĐT/email; mặc định tạo sẵn 1 thành viên `"Tôi"` có `isMe = true` không xoá được – `data-analysis.md` E16).

### 1.2 `SplitGroupDetailScreen` (`src/screens/SplitGroupDetailScreen.tsx` – `Balances`)
1. `TopBar` back-title: `<Tên nhóm>` + nút `"Thanh toán"` -> mở `SettleUpScreen`.
2. Thẻ **Số dư thành viên** (`BalanceRow`, cao >= 48px): mỗi thành viên hiện số dư (`đã trả − phần chịu + nhận − trả`, tổng cả nhóm luôn = `0` – `BR-82`).
3. Nút chính `"+ Ghi khoản chung"` -> mở `SharedExpenseSheet` (và nút phụ lưu trữ / mở lại nhóm).
4. Danh sách hoạt động khoản chung & các lượt thanh toán gần đây (mới nhất trước).

### 1.3 `SharedExpenseSheet` (`Equal`, `Exact`, `Percent`, `SumMismatch`)
1. `TopBar` sheet: `"Ghi khoản chung"` + `X`.
2. `AmountInput` + `NumericKeypad`, ghi chú, chọn người trả (`payerMemberId`, mặc định `"Tôi"`).
3. `SegmentedControl` 3 cách chia: `"Chia đều"` (`EQUAL`) · `"Số cụ thể"` (`EXACT`) · `"Phần trăm"` (`PERCENT`):
   - `EQUAL`: chọn danh sách người tham gia -> mỗi người = làm tròn xuống `1.000đ`, phần dư cộng cho **người trả** (ví dụ `100.000đ / 3`: hai người `33.000đ`, người trả `34.000đ` – `BR-80`, `EC-19`, Q11).
   - `EXACT` / `PERCENT`: danh sách `AmountSplitRow` nhập số tiền hoặc `%`; khi tổng phần != số tiền cha (hoặc tổng % ngoài dung sai 100%) hiện lỗi `ERR_SPLIT_SUM_MISMATCH` và khoá nút Lưu (`BR-81`).
4. `ToggleRow` (chỉ bật khi `isMe` có phần chịu): `"Ghi phần của tôi vào chi tiêu cá nhân"` — chỉ ghi đúng **`shareAmount` của mình** vào bảng `transactions` (`source = 'SPLIT'`), tuyệt đối không tính phần trả hộ bạn vào hạn mức ngày (`BR-84`).

### 1.4 `SettleUpScreen` (`src/screens/SettleUpScreen.tsx`) & `SettlementSheet`
1. `SettleUpScreen`: `TopBar` `"Gợi ý thanh toán"`, danh sách gợi ý thanh toán tối thiểu số lượt chuyển (ghép người âm nhiều nhất với người dương nhiều nhất – `BR-83`), mỗi dòng `"Minh trả Hưng 85.000đ"` + nút `"Ghi nhận"` (cao >= 48px) -> mở `SettlementSheet` xác nhận số tiền & ngày -> ghi `Settlement` (`Snackbar` `"Đã ghi nhận thanh toán"`). Khi tất cả số dư = 0 hiện `"Mọi người đã thanh toán xong"`.

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Trống (`Empty`) | Chưa có nhóm nào | `EmptyState`: `"Chưa có nhóm chia tiền nào"` + nút `"+ Tạo nhóm đầu tiên"` |
| Có nhóm (`Default` / `Balances`) | Có >= 1 nhóm | Thẻ nhóm + số dư của mình; chi tiết nhóm hiện `BalanceRow` & hoạt động |
| Đã thanh toán hết | Không còn gợi ý chuyển tiền | Trên `SettleUpScreen`: `"Mọi người đã thanh toán xong"` |
| Lỗi tổng chia (`SumMismatch`) | Chia `EXACT` / `PERCENT` chưa khớp tổng | Báo lỗi và khoá nút lưu trong `SharedExpenseSheet` |
| Lỗi đọc / ghi | Lỗi SQLite | `EmptyState` `"Chưa tải được. Thử lại."` hoặc `Snackbar` `"Chưa lưu được. Thử lại."` |

## 3. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | `"Chia tiền nhóm"` · `"Tạo nhóm mới"` · `"Ghi khoản chung"` · `"Gợi ý thanh toán"` |
| Trống / cân bằng | `"Chưa có nhóm chia tiền nào"` · `"+ Tạo nhóm đầu tiên"` · `"Đã cân bằng"` · `"Mọi người đã thanh toán xong"` |
| Chế độ chia | `"Chia đều"` · `"Số cụ thể"` · `"Phần trăm"` |
| Ghi phần mình | `"Ghi phần của tôi vào chi tiêu cá nhân"` |
| Phản hồi lưu | `"Đã ghi khoản chung"` · `"Đã ghi nhận thanh toán"` |

## 4. Ngoài phạm vi

- Gửi lời mời online / đồng bộ nhiều máy (thuộc `US17c` Sổ chia sẻ ở R3).
