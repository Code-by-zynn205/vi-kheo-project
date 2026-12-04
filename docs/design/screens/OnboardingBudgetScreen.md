# Màn hình `OnboardingBudgetScreen`

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng · **Cập nhật:** 05/12/2026

- **User Story:** US02 (Done, PR #9 – dựng màn đặt ngân sách lần đầu) · US03 (Done, PR #10 – nối lối vào từ nút "Bắt đầu" ở `OnboardingScreen`)
- **Sprint:** 2 (Done, PR #9, PR #10)
- **Mã nguồn đã triển khai:** `src/screens/OnboardingBudgetScreen.tsx`
- **Figma:** [trang Demo UI](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=116-1383) – `OnboardingBudgetScreen / Default` ở hàng `Onboarding – states` · đối chiếu lần cuối 05/12/2026 (cặp UI/UX đã duyệt & đối chiếu code)
- **Prototype:** [trang Prototype](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=112-2259) (Figma, luồng P1)
- **Mở từ:** nút "Bắt đầu" ở `OnboardingScreen / PrivacyOnDevice`

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục (từ trên xuống)

1. Câu hỏi kiểu `screenTitle`, `--color-text-primary`.
2. Câu phụ kiểu `body`, `--color-text-secondary`.
3. Thẻ ô số tiền: viền 2px `--color-primary`, nền `--color-bg-card`; nhãn "Ngân sách tháng <mm/yyyy>" kiểu `caption`; số tiền kiểu Hero (`AmountInput`).
4. Thẻ xem trước nền `--color-primary-light` (chỉ hiện khi `amount > 0`): câu dẫn kiểu `body` + hạn mức ngày kiểu `screenTitle` màu `--color-primary`.
5. `Button` primary "Bắt đầu dùng".
6. Nút chữ "Để sau" (cao >= 48px), căn giữa, `--color-text-secondary`.
7. `NumericKeypad` ở đáy.

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Chưa nhập | Vừa mở (`amount = 0`) | Ô số tiền hiện `0đ`; thẻ xem trước ẩn; "Bắt đầu dùng" vô hiệu |
| Đã nhập | `0 < số tiền <= 99.999.999` | Thẻ xem trước hiện hạn mức ngày tính theo `budget-logic`; "Bắt đầu dùng" bật |
| Lỗi vượt mức | Gõ làm vượt 99.999.999 | Không nhận phím; dòng lỗi "Số tiền tối đa 99.999.999đ" (Q3) |
| Lỗi lưu | Không ghi được dữ liệu SQLite | Giữ màn hình và số đã nhập; `Snackbar` ở đầu màn "Chưa lưu được. Thử lại." |

## 3. Thao tác

| Thao tác | Kết quả |
| :--- | :--- |
| Gõ số trên `NumericKeypad` | Cập nhật ô số tiền và thẻ xem trước ngay |
| Bấm "Bắt đầu dùng" | Lưu ngân sách tháng hiện tại và `onboardingDoneAt` nguyên tử trong một giao dịch (EC-13); thay màn sang `HomeScreen` |
| Bấm "Để sau" | Không lưu ngân sách; ghi `onboardingDoneAt`; thay màn sang `HomeScreen` trạng thái `NO_BUDGET` (BR-121) |

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Câu hỏi | "Tháng này bạn có bao nhiêu để chi tiêu?" |
| Câu phụ | "Gồm tiền nhà gửi và tiền làm thêm. Sửa được bất cứ lúc nào." |
| Nhãn ô | "Ngân sách tháng <mm/yyyy>" |
| Xem trước | "Từ hôm nay, mỗi ngày bạn được tiêu khoảng" + "<số tiền>" |
| Nút | "Bắt đầu dùng" · "Để sau" |
| Lỗi lưu | "Chưa lưu được. Thử lại." |

Ví dụ trên Figma (3.000.000đ -> khoảng 100.000đ/ngày) là minh hoạ. Code tính theo ngày thực tế còn lại trong tháng (`budget-logic`).

## 5. Ngoài phạm vi

- Không nhập khoản thu, không chia ngân sách theo danh mục ở bước làm quen lần đầu.
- Không hỏi số dư hiện có.
