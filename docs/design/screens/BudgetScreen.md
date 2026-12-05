# Màn hình `BudgetScreen`

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng · **Cập nhật:** 05/12/2026

- **User Story:** US02 (Done, PR #9 – đặt/sửa ngân sách tháng, gợi ý tháng trước) · US09b (Done, PR #23 – công tắc "Dành sẵn cho khoản cố định tháng này" `reserveFixedCosts`) · US11 (Done, PR #24 – trừ tác động mục tiêu tiết kiệm vào xem trước hạn mức ngày + lối vào `GoalListScreen`) · lối vào `ListRow` cho US09a (Done, PR #23 – `RecurringListScreen`), US14 (Done, PR #28 – `CategoryBudgetScreen`), US23 (Done, PR #28 – `CategoryManageScreen`)
- **Sprint:** 2 (US02) · 5 (US09a, US09b) · 6 (US11) · 7 (US14, US23)
- **Mã nguồn đã triển khai:** `src/screens/BudgetScreen.tsx`
- **Figma:** [trang Demo UI](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=106-187) – `BudgetScreen / NewMonthSuggestion`; trạng thái khác ở hàng `BudgetScreen – states` và `BudgetScreen / ReserveFixedCosts` · đối chiếu lần cuối 05/12/2026 (cặp UI/UX đã duyệt & đối chiếu code)
- **Prototype:** [trang Prototype](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=112-2259) (Figma)
- **Mở từ:** tab `Ngân sách`; nút "Đặt ngân sách tháng" trên `HomeScreen` (`from=home`)

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục (từ trên xuống)

1. `TopBar` kiểu `title`: "Ngân sách tháng 11/2026" (20px/600).
2. **Thẻ gợi ý** (chỉ hiện khi tháng này chưa có ngân sách và tháng trước có – Q2): "Tháng trước bạn đặt 3.000.000đ" + nút phụ `Button` secondary "Dùng lại số này".
3. Ô số tiền ngân sách `AmountInput` (cỡ Hero, hiển thị `0đ` khi chưa nhập, `3.000.000đ` khi đã nhập).
4. **Khung xem trước** (chỉ hiện khi `amount > 0`, nền `--color-primary-light`): "Từ hôm nay đến hết tháng, mỗi ngày bạn được tiêu khoảng **100.000đ**." Dòng phụ: "Đã chi tháng này: 0đ · Còn 30 ngày" (tính theo công thức `budget-logic`, có trừ phần dành sẵn khoản cố định US09b và tác động mục tiêu tiết kiệm US11).
5. Dòng cảnh báo (chỉ khi `0 < amount < đã chi tháng này`, mục 2).
6. **Khối dành sẵn khoản cố định (US09b):**
   - `ToggleRow`: "Dành sẵn cho khoản cố định tháng này" (`reserveFixedCosts`, `BR-25`).
   - Khi đang bật: dòng phụ Caption `--color-text-secondary`: "Đang dành sẵn <số tiền> cho <n> khoản cố định chưa chi".
7. **4 lối vào `ListRow` quản lý mở rộng (cao >= 48px):**
   - "Khoản định kỳ" -> `RecurringListScreen` (`/recurring`, US09a)
   - "Mục tiêu tiết kiệm" -> `GoalListScreen` (`/goals`, US11)
   - "Hạn mức theo danh mục" -> `CategoryBudgetScreen` (`/category-budgets`, US14)
   - "Quản lý danh mục" -> `CategoryManageScreen` (`/categories`, US23)
8. Vùng cố định cuối màn (`footer`): nút chính `Button` "Cập nhật ngân sách" rộng 100% + `NumericKeypad`.

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Chưa đặt, có tháng trước | Tháng mới chưa lưu ngân sách | Thẻ gợi ý; ô số tiền `0đ`; ẩn khung xem trước; nút cập nhật vô hiệu |
| Chưa đặt, không có tháng trước | Lần đầu dùng app | Không có thẻ gợi ý; ô số tiền `0đ`; ẩn khung xem trước |
| Đã đặt | Có ngân sách tháng này | Ô hiện số hiện tại; sửa được; khung xem trước hiện sẵn; nút "Cập nhật ngân sách" bật |
| Bật dành sẵn (`ReserveFixedCosts` – US09b) | `reserveFixedCosts = true` | Hiện dòng "Đang dành sẵn <số tiền> cho <n> khoản cố định chưa chi", hạn mức ngày trong khung xem trước tự tính lại theo công thức 10.2 |
| Không hợp lệ | Số tiền = 0 | Nút "Cập nhật ngân sách" vô hiệu |
| Vượt mức | Gõ làm vượt 99.999.999 | Không nhận phím; dòng lỗi "Số tiền tối đa 99.999.999đ" trong 3 giây (Q3) |
| Thấp hơn số đã chi | `0 < ngân sách < đã chi tháng này` | Không chặn lưu; dòng cảnh báo `--color-warning-text`: "Ngân sách thấp hơn số bạn đã chi tháng này (1.577.000đ)" |
| Đã lưu | Bấm cập nhật thành công | Về `HomeScreen` kèm `Snackbar` "Đã cập nhật ngân sách" nếu mở từ nút ở Home (`from=home`), hoặc ở lại màn và hiện `Snackbar` ở đầu màn nếu mở từ tab |
| Lỗi đọc / ghi | Lỗi SQLite | Khi lỗi đọc: `EmptyState` "Không tải được dữ liệu. Thử mở lại app." + "Thử lại"; khi lỗi lưu: `Snackbar` "Chưa lưu được. Thử lại." |

## 3. Thao tác

| Thao tác | Kết quả |
| :--- | :--- |
| Bấm "Dùng lại số này" | Điền số tháng trước vào ô; **chưa lưu** cho tới khi bấm "Cập nhật ngân sách" (BR-22) |
| Gõ số tiền / bật tắt "Dành sẵn cho khoản cố định tháng này" | Khung xem trước tính lại ngay theo `budget-logic` |
| Bấm 1 trong 4 `ListRow` mở rộng | Điều hướng tới màn hình quản lý tương ứng (`US09a`, `US11`, `US14`, `US23`) |
| Bấm "Cập nhật ngân sách" | Lưu ngân sách tháng hiện tại (ghi đè nếu đã có – BR-20) kèm trạng thái `reserveFixedCosts` |

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | "Ngân sách tháng <mm/yyyy>" |
| Thẻ gợi ý | "Tháng trước bạn đặt <số tiền>" · nút "Dùng lại số này" |
| Xem trước | "Từ hôm nay đến hết tháng, mỗi ngày bạn được tiêu khoảng <số tiền>." |
| Dòng phụ xem trước | "Đã chi tháng này: <số tiền> · Còn <n> ngày" |
| Cảnh báo thấp hơn đã chi | "Ngân sách thấp hơn số bạn đã chi tháng này (<số tiền>)" |
| Dành sẵn (US09b) | "Dành sẵn cho khoản cố định tháng này" · "Đang dành sẵn <số tiền> cho <n> khoản cố định chưa chi" |
| 4 hàng lối vào | "Khoản định kỳ" · "Mục tiêu tiết kiệm" · "Hạn mức theo danh mục" · "Quản lý danh mục" |
| Nút chính | "Cập nhật ngân sách" |
| Phản hồi lưu / lỗi | "Đã cập nhật ngân sách" · "Chưa lưu được. Thử lại." |

## 5. Ngoài phạm vi

- Không đặt ngân sách tổng cho tháng tương lai hay tháng quá khứ.
- Thiết lập hạn mức riêng cho từng danh mục được tách sang màn chuyên biệt `CategoryBudgetScreen` (mở qua hàng "Hạn mức theo danh mục" – US14), không nhồi vào màn này.
