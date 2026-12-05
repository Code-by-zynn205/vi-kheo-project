# Màn hình `AddExpenseScreen`

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng · **Cập nhật:** 05/12/2026

- **User Story:** US01 (Done, PR #7 – ghi khoản chi dưới 5 giây) · US07 (Done, PR #11 – ghi khoản thu) · US05 (Done, PR #14 – đồng bộ lịch nhắc 21:00 & kích hoạt lời mời bật nhắc sau khoản thứ 3) · US24 (Done, PR #22 – gắn nhãn `#tag` qua `TagPickerSheet`) · US22a (Done, PR #26 – chọn ngày quá khứ <= 60 ngày, loại khỏi báo cáo, khoản thu tính vào quỹ tháng sau) · US22b (Done, PR #26 – chia một khoản chi vào nhiều danh mục qua `SplitCategoriesSheet`) · US23 (Done, PR #28 – lưới danh mục tự tạo 2 cấp kèm ô "Tuỳ chỉnh" và danh mục khoản thu tuỳ chọn)
- **Sprint:** 2 (US01, US07) · 3 (US05) · 6 (US22a, US22b, US24) · 7 (US23)
- **Mã nguồn đã triển khai:** `src/screens/AddExpenseScreen.tsx` (dùng kèm `src/components/QuickCategoryChip.tsx`, `src/components/CalendarSheet.tsx`, `src/components/SplitCategoriesSheet.tsx`, `src/components/TagPickerSheet.tsx`)
- **Figma:** [trang Demo UI](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=106-88) – `AddExpenseScreen / Default` (đang nhập); trạng thái khác ở hàng `AddExpenseScreen – states` và `R2 · M2+ Ghi chi nâng cao` · đối chiếu lần cuối 05/12/2026 (cặp UI/UX đã duyệt & đối chiếu code)
- **Prototype:** [trang Prototype](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=112-2259) (Figma)
- **Mở từ:** nút `+ Ghi khoản chi` trên `HomeScreen`, `EmptyState` của `HomeScreen` / `ReportScreen`, bấm thông báo nhắc 21:00 (US05)

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục (từ trên xuống)

1. Bottom sheet toàn màn hình (`presentation: 'modal'`, có thanh kéo `handle` hỗ trợ vuốt xuống để đóng); trên cùng: `TopBar` kiểu `sheet` với tiêu đề "Ghi khoản chi" (hoặc "Ghi khoản thu") bên trái, nút `X` đóng bên phải.
2. Công tắc `SegmentedControl`: `Chi | Thu`, mặc định `Chi` (US01, US07).
3. Ô số tiền `AmountInput` căn giữa, cỡ Hero, tự nhận focus lúc mở; hiển thị `0đ` lúc đầu, `35.000đ` khi gõ. Màu chữ: chi `--color-text-primary`, thu `--color-success-text`.
4. Dòng lỗi dưới ô số tiền (chỉ hiện khi lỗi), 12px, `--color-danger-text`.
5. Khu vực chọn danh mục:
   - **Ở chế độ `Chi` khi chưa chia nhỏ:** lưới 3 cột `QuickCategoryChip` (mặc định chọn sẵn `Ăn uống` để giữ luồng <= 3 thao tác), hiển thị 6 danh mục hệ thống + các danh mục tự tạo 2 cấp đang hiện và ô cuối `"Tuỳ chỉnh"` mở `CategoryManageScreen` (US23).
   - **Ở chế độ `Chi` khi đã chia nhỏ (US22b):** thay lưới đơn bằng thẻ `SplitSummary` hiển thị danh sách phần chia, nút chỉnh lại (`SplitCategoriesSheet`) hoặc `"Bỏ chia nhỏ"`.
   - **Ở chế độ `Thu` (US07, US23 AC7):** ẩn lưới danh mục chi; nếu người dùng đã có từ 2 danh mục thu đang hiện trở lên thì hiện nhãn `"Danh mục thu (không bắt buộc)"` và lưới `QuickCategoryChip` của `INCOME` (chạm lại chip đang chọn để bỏ chọn).
6. Ô ghi chú `NoteInput` một dòng, không bắt buộc; bộ đếm "x/100" chỉ hiện khi đã gõ >= 80 ký tự.
7. Hàng tuỳ chọn nâng cao gọn bên dưới `NoteInput` (không bắt buộc bấm – giữ nguyên <= 3 thao tác mặc định):
   - `OptionChip` chọn ngày (US22a): mặc định `"Hôm nay"` -> chạm mở `CalendarSheet` chọn ngày trong khoảng `[today - 60 ngày, today]` (`BR-12`). Khi chọn ngày quá khứ hiện dòng phụ `"Khoản này sẽ tính vào ngày <dd/mm>"`.
   - `OptionChip` `"Chia danh mục"` (US22b – chỉ hiện ở chế độ `Chi` khi chưa chia, bật khi `amount > 0`) -> mở `SplitCategoriesSheet` (xem chi tiết ở `SplitCategoriesSheet.md`).
   - `OptionChip` dạng công tắc `"Không tính vào báo cáo"` (`excludeFromReport`, chế độ `Chi`, US22a – khi bật hiện chú thích `"Vẫn trừ vào hạn mức ngày, chỉ ẩn khỏi biểu đồ báo cáo"`) hoặc `"Tính vào quỹ tháng sau"` (`budgetMonth`, chế độ `Thu`, US22a).
   - `TagPickerButton` (`"Gắn nhãn"` hoặc `"Nhãn (<k>)"`) mở `TagPickerSheet` để gắn tối đa 5 nhãn `#tag` (US24, xem `TagPickerSheet.md`).
8. Nút chính `Button` rộng 100%, ngay trên `NumericKeypad`: "Lưu khoản chi" (hoặc "Lưu khoản thu").
9. `NumericKeypad` ở nửa dưới: 1–9, `000`, 0, xoá lùi (ẩn tạm khi người dùng đang mở bàn phím hệ thống gõ `NoteInput`).

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Mới mở | Vừa mở | `0đ`, nút Lưu vô hiệu, `Ăn uống` được chọn sẵn, ngày `"Hôm nay"` |
| Hợp lệ | 0 < số tiền <= 99.999.999 (và không lệch tổng chia nhỏ) | Nút Lưu bật |
| Lỗi vượt mức | Gõ thêm số làm vượt 99.999.999 | Không nhận phím đó; dòng lỗi "Số tiền tối đa 99.999.999đ" trong 3 giây |
| Lệch tổng chia nhỏ (`splitStale` – US22b) | Đã chia danh mục nhưng sau đó đổi số tiền cha làm lệch tổng các phần | Hiện cảnh báo "Số tiền đã đổi, cần chia lại danh mục" (`--color-danger-text`) và khoá nút Lưu cho tới khi chia lại hoặc bỏ chia nhỏ |
| Lỗi ngày (US22a) | Ngày ngoài khoảng `[today - 60 ngày, today]` | Dòng lỗi "Không ghi khoản cho ngày tương lai" hoặc "Chỉ ghi được trong 60 ngày gần nhất" |
| Ghi chú đầy | Đủ 100 ký tự | Không nhận thêm ký tự; bộ đếm "100/100" màu `--color-warning-text` |
| Đang lưu | Vừa bấm Lưu | Nút Lưu vô hiệu ngay bằng khoá đồng bộ (chống bấm 2 lần – EC-11) |
| Đã lưu | Lưu xong | Đóng sheet, về `HomeScreen`, khoản mới cập nhật danh sách, `Snackbar` "Đã lưu" (hoặc lời mời bật nhắc ở khoản thứ 3 – US05) |
| Lỗi lưu | Không ghi được dữ liệu | Giữ nguyên sheet và số đã nhập; `Snackbar` ở đầu màn "Chưa lưu được. Thử lại." |

## 3. Thao tác

| Thao tác | Kết quả |
| :--- | :--- |
| Gõ phím số / `000` | Cập nhật số tiền, định dạng `35.000đ` |
| Bấm xoá lùi / giữ lâu xoá lùi | Xoá chữ số cuối; giữ lâu xoá hết về `0đ` |
| Bấm chip danh mục / ô "Tuỳ chỉnh" | Chọn danh mục đó (chế độ Thu chạm lại để bỏ chọn); bấm "Tuỳ chỉnh" mở `CategoryManageScreen` (US23) |
| Chuyển `Chi` <-> `Thu` | Đổi tiêu đề, chữ nút, màu số và vùng danh mục/tuỳ chọn tương ứng; giữ nguyên số tiền, ghi chú và danh mục đã chọn |
| Bấm chip ngày / "Chia danh mục" / "Gắn nhãn" | Mở tương ứng `CalendarSheet` (US22a), `SplitCategoriesSheet` (US22b), `TagPickerSheet` (US24) |
| Bấm nút Lưu | Lưu giao dịch (kèm phần chia và nhãn nếu có), đồng bộ lịch nhắc, đóng sheet |
| Bấm `X`, nút Back hệ thống hoặc vuốt xuống | Đóng, không lưu; nếu `amount > 0` -> mở `ConfirmDialog` "Bỏ khoản đang nhập?" với nút "Bỏ" / "Tiếp tục nhập" |

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | "Ghi khoản chi" · "Ghi khoản thu" |
| Công tắc | "Chi" · "Thu" |
| Nút quản lý cuối lưới danh mục | "Tuỳ chỉnh" · nhãn phụ thu: "Danh mục thu (không bắt buộc)" |
| Placeholder ghi chú (chi / thu) | "Ghi chú nhanh (không bắt buộc)…" · "Ví dụ: lương làm thêm, nhà gửi" |
| Hàng tuỳ chọn thêm (US22a/b, US24) | "Hôm nay" · "Chia danh mục" · "Không tính vào báo cáo" · "Tính vào quỹ tháng sau" · "Gắn nhãn" |
| Chú thích loại khỏi báo cáo | "Vẫn trừ vào hạn mức ngày, chỉ ẩn khỏi biểu đồ báo cáo" |
| Nút lưu | "Lưu khoản chi" · "Lưu khoản thu" |
| Lỗi số tiền / lệch chia | "Số tiền tối đa 99.999.999đ" · "Số tiền đã đổi, cần chia lại danh mục" |
| Đã lưu / Lỗi lưu | "Đã lưu" · "Chưa lưu được. Thử lại." |
| Hỏi khi đóng | "Bỏ khoản đang nhập?" · "Bỏ" · "Tiếp tục nhập" |

## 5. Ngoài phạm vi

- Không chọn ngày tương lai hoặc lùi quá 60 ngày trước hôm nay (`BR-12`, US22a).
- Không chụp hoá đơn OCR, không nhập bằng giọng nói.
- Chọn ví khi ghi giao dịch sẽ chỉ gắn vào khi triển khai đa ví (`US13a`, xem `WalletListScreen.md`).
