# Màn hình `GoalListScreen` (nhóm Mục tiêu tiết kiệm – M10)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Đề xuất (chuyển hoá chi tiết từ Figma đợt 3 M10) · **Phụ trách:** Nguyễn Thị Thương, Lê Thị Nhật Vy, Coordinator & PR Lead · **Cập nhật:** 01/12/2026

- **User Story:** US11 (Mục tiêu tiết kiệm)
- **Sprint:** 6 (R2.2)
- **Figma:** `screen-inventory.md` M10 (`GoalListScreen / Default`, `/ Empty` · `GoalFormScreen / Create` · `GoalDetailScreen / InProgress`, `/ Achieved`, `/ BehindSchedule` · `ContributeSheet / Deposit`, `/ Withdraw`, `/ OverWithdrawError` · `GoalCancelDialog / Default`) · Prototype luồng `P13`
- **Mở từ:** mục "Mục tiêu tiết kiệm" từ `BudgetScreen` hoặc menu `SettingsScreen`

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục chi tiết 4 màn hình / sheet nhóm M10

### 1.1 `GoalListScreen`
1. `TopBar` back-title: `"Mục tiêu tiết kiệm"` + nút `"+ Thêm"` (vùng bấm ≥ 48 × 48).
2. Thẻ tóm tắt đầu trang: `"Tổng đã tiết kiệm"` + số tiền cỡ Title + `"<n> mục tiêu đang chạy"`.
3. Danh sách `GoalCard` (`design-system` §4.3):
   - Dòng trên: tên mục tiêu (cắt `"…"` sau 1 dòng) + `StatusChip` (`"Đang thực hiện"`, `"Đã đạt"`, `"Chậm tiến độ"`, `"Đã huỷ"` — không dùng màu là tín hiệu duy nhất).
   - `ProgressBar` tỷ lệ `đã góp / mục tiêu` (làm tròn nguyên gần nhất, thanh đầy ở 100%).
   - Dòng dưới: `"1.500.000đ / 3.000.000đ (50%)"` và hạn `"Hạn: 30/06/2027 · Cần 300.000đ/tháng"` (nếu có `targetDate`).
   - Nhãn phụ `"Đang dành sẵn hàng tháng"` nếu `reserveMonthly = true`.
4. Phân nhóm: `"Đang thực hiện"` (`ACTIVE`) ở trên, `"Đã hoàn thành & Đã huỷ"` (`ACHIEVED`, `CANCELLED`) ở dưới.

### 1.2 `GoalFormScreen` (Tạo / Sửa mục tiêu)
1. `TopBar` back-title: `"Tạo mục tiêu mới"` / `"Sửa mục tiêu"`.
2. `TextField` tên mục tiêu (`1`–`40` ký tự, placeholder `"Ví dụ: Quỹ dự phòng ốm đau, mua laptop"`).
3. `AmountInput` + `NumericKeypad` cho số tiền mục tiêu (`10.000đ` ≤ `targetAmount` ≤ `999.999.999đ`).
4. Chọn ngày mục tiêu `targetDate` (tuỳ chọn — mở `CalendarSheet` chọn ngày > hôm nay; có nút `"Bỏ hạn"`).
5. `ToggleRow` `"Tự trừ phần cần góp tháng này khỏi hạn mức ngày"` (`reserveMonthly`, chỉ bật được khi có `targetDate` hoặc người dùng nhập số cần góp; hiện ngay số dự kiến cần góp/tháng tính theo BR-62 làm tròn lên 1.000đ).
6. Nút chính `"Lưu mục tiêu"`.

### 1.3 `GoalDetailScreen`
1. `TopBar` back-title: `<Tên mục tiêu>` + nút `"Sửa"`.
2. Thẻ tiến độ lớn: `StatusChip`, số đã góp / mục tiêu, `%`, `ProgressBar`, dòng gợi ý:
   - `InProgress`: `"Cần góp 300.000đ/tháng để kịp hạn 30/06/2027"`.
   - `BehindSchedule` (tiến độ thực tế thấp hơn tỷ lệ thời gian đã trôi qua hoặc quá hạn `targetDate` mà chưa đủ): khung `--color-warning-light`, chữ `--color-warning-text`: `"Đang chậm tiến độ — cần tăng mức góp lên <số tiền>/tháng"`.
   - `Achieved`: khung chúc mừng (chỉ bung banner chúc mừng 1 lần trong 30 ngày – BR-124): `"Chúc mừng! Bạn đã đạt mục tiêu này"`.
3. Cặp nút hành động ngang (cao ≥ 48px): `Button` primary `"Góp thêm"` · `Button` secondary `"Rút bớt"` (vô hiệu khi đã góp = 0).
4. Lịch sử `GoalContribution` (mới nhất trên cùng): `"+300.000đ · Góp vào"` (`--color-success-text`) hoặc `"−100.000đ · Rút ra"` (`--color-danger-text`) + ngày.
5. Cuối trang: nút `dangerText` `"Huỷ mục tiêu"` → mở `GoalCancelDialog`.

### 1.4 `ContributeSheet` (`Deposit` / `Withdraw`) & `GoalCancelDialog`
1. `ContributeSheet`: tiêu đề `"Góp vào mục tiêu"` hoặc `"Rút từ mục tiêu"`, dòng phụ `"Hiện có: 1.500.000đ"`, `AmountInput` + `NumericKeypad`, ghi chú tuỳ chọn.
   - Khi rút vượt số đã góp (`OverWithdrawError`): dòng lỗi `--color-danger-text` `"Mục tiêu chỉ có 1.500.000đ"` (`ERR_GOAL_OVERWITHDRAW`), khoá nút xác nhận.
2. `GoalCancelDialog`: `ConfirmDialog` `"Huỷ mục tiêu này?"`, mô tả `"Số tiền đã góp (1.500.000đ) sẽ được tính trả lại vào quỹ chi tiêu."`, nút `"Huỷ mục tiêu"` (dangerText) / `"Giữ lại"`.

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Trống (`Empty`) | Chưa có mục tiêu nào | `EmptyState`: `"Chưa có mục tiêu tiết kiệm nào"` + nút `"+ Tạo mục tiêu đầu tiên"` |
| Đang góp (`InProgress`) | `ACTIVE`, đúng tiến độ | Thẻ tiến độ xanh, nút Góp/Rút bật |
| Chậm tiến độ (`BehindSchedule`) | `ACTIVE`, quá hạn hoặc dưới nhịp | `StatusChip` cảnh báo + gợi ý mức góp mới |
| Đạt mục tiêu (`Achieved`) | Đã góp ≥ `targetAmount` (BR-61) | `StatusChip` `"Đã đạt"`, chúc mừng 1 lần/30 ngày (BR-124) |
| Lỗi rút quá số dư (`OverWithdrawError`) | Rút > đã góp (`ERR_GOAL_OVERWITHDRAW`) | Dòng lỗi `"Mục tiêu chỉ có <số tiền>"`, nút Rút vô hiệu |
| Rút xuống dưới mục tiêu (`EC-21`) | Đang `ACHIEVED`, rút bớt | Trạng thái tự quay về `ACTIVE` |

## 3. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề danh sách | `"Mục tiêu tiết kiệm"` |
| Trống | `"Chưa có mục tiêu tiết kiệm nào"` · `"+ Tạo mục tiêu đầu tiên"` |
| Nút góp / rút / huỷ | `"Góp thêm"` · `"Rút bớt"` · `"Huỷ mục tiêu"` |
| Lỗi rút quá mức | `"Mục tiêu chỉ có <số tiền>"` |
| Chúc mừng đạt | `"Chúc mừng! Bạn đã đạt mục tiêu này"` |

## 4. Ngoài phạm vi

- Tính lãi suất tiết kiệm ngân hàng, tự động trích tiền từ tài khoản ngân hàng.
- Chọn ví đích khi huỷ mục tiêu (mặc định trả về quỹ chung ở Sprint 6; chọn ví cụ thể nối vào ở `US13a` – Sprint 8b).
