# Màn hình `DeleteAllDataScreen`

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng · **Cập nhật:** 05/12/2026

- **User Story:** US20 (Done, PR #17 – Quyền riêng tư, giới thiệu & xoá toàn bộ dữ liệu; quy tắc BR-129, Q20)
- **Sprint:** 4 (R1.5 – Done, PR #17)
- **Mã nguồn đã triển khai:** `src/screens/DeleteAllDataScreen.tsx`
- **Figma:** [trang Demo UI](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=111-1476) – `DeleteAllDataScreen / TypeToConfirm` ở hàng `SettingsScreen – states` · đối chiếu lần cuối 05/12/2026 (cặp UI/UX đã duyệt & đối chiếu code)
- **Prototype:** [trang Prototype](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=112-2259) (Figma)
- **Mở từ:** mục "Xoá toàn bộ dữ liệu" (`ListRow` tone `danger`) trong danh sách "Khác" của `SettingsScreen`

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục (từ trên xuống)

1. `TopBar` back-title: "Xoá toàn bộ dữ liệu".
2. Khung cảnh báo: nền `--color-warning-light`, viền 1px `--color-danger`; `Icon` `warning` màu `--color-danger-text` + câu tiêu đề đậm màu `--color-danger-text`; mô tả kiểu `body`.
3. `TextField` nhãn "Gõ XOÁ để xác nhận", gợi ý "Gõ chính xác, có dấu" (`autoCapitalize="characters"`).
4. `Button` biến thể `danger` "Xoá toàn bộ dữ liệu": vô hiệu cho tới khi gõ đúng từ khoá xác nhận.
5. Bàn phím hệ thống.

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Chưa gõ đúng (`TypeToConfirm`) | Ô trống hoặc khác `XOÁ` / `XOA` | Nút xoá vô hiệu |
| Gõ đúng | Ô bằng `XOÁ` hoặc `XOA` không dấu (chữ hoa, bỏ khoảng trắng đầu/cuối – chốt Q20 ngày 01/12/2026) | Nút xoá bật (BR-129) |
| Đang xoá | Vừa bấm nút xoá | Khoá ô nhập, khoá nút xoá và chặn nút Back hệ thống (`usePreventRemove`) |
| Đã xoá | Xoá nguyên tử xong (`deleteAllData`) | Xoá toàn bộ dữ liệu trên máy (mọi giao dịch, ngân sách, danh mục tự tạo, định kỳ, mục tiêu, vay mượn, chia nhóm, nhãn, cài đặt, `onboardingDoneAt`), huỷ lịch nhắc, khởi tạo lại về `OnboardingScreen` |
| Lỗi xoá | Lỗi ghi SQLite | Giữ màn hình, mở khoá để thử lại, hiện `Snackbar` ở đầu màn: "Chưa xoá được dữ liệu. Thử lại." |

## 3. Thao tác

| Thao tác | Kết quả |
| :--- | :--- |
| Gõ vào ô xác nhận | Kiểm tra qua `isDeleteConfirmValid` sau mỗi ký tự (`XOÁ` hoặc `XOA`) |
| Bấm "Xoá toàn bộ dữ liệu" | Xoá hẳn trong transaction SQLite, **không hoàn tác**, không có `Snackbar` "Hoàn tác", đưa app về `OnboardingScreen` |
| Bấm nút quay lại | Về `SettingsScreen`, không xoá gì |

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | "Xoá toàn bộ dữ liệu" |
| Cảnh báo | "Thao tác này không hoàn tác được" |
| Mô tả | "Mọi khoản chi, khoản thu, ngân sách và cài đặt sẽ bị xoá khỏi điện thoại này." |
| Nhãn ô | "Gõ XOÁ để xác nhận" |
| Gợi ý ô | "Gõ chính xác, có dấu" *(mã nguồn hiện tại; lưu ý Q20 đã nhận cả `XOÁ` và `XOA` không dấu)* |
| Nút chính | "Xoá toàn bộ dữ liệu" |
| Lỗi xoá | "Chưa xoá được dữ liệu. Thử lại." |

## 5. Ngoài phạm vi

- Không xoá một phần (theo tháng, theo danh mục).
- Không tự động xuất file sao lưu trước khi xoá (người dùng muốn giữ bản sao có thể chủ động xuất JSON/CSV trước ở màn `BackupScreen` – US10, PR #21).
