# Màn hình `AboutScreen`

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng · **Cập nhật:** 05/12/2026

- **User Story:** US20 (Done, PR #17 – Quyền riêng tư, giới thiệu & xoá toàn bộ dữ liệu)
- **Sprint:** 4 (R1.5 – Done, PR #17)
- **Mã nguồn đã triển khai:** `src/screens/AboutScreen.tsx`
- **Figma:** [trang Demo UI](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=111-1476) – `AboutScreen / Default` ở hàng `SettingsScreen – states` · đối chiếu lần cuối 05/12/2026 (cặp UI/UX đã duyệt & đối chiếu code)
- **Prototype:** [trang Prototype](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=112-2259) (Figma)
- **Mở từ:** mục "Giới thiệu" trong danh sách "Khác" của `SettingsScreen`

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục (từ trên xuống)

1. `TopBar` back-title: "Giới thiệu".
2. Khối đầu trang căn giữa: Logo 72 x 72 bo góc 16px nền `--color-primary` (`Icon` `wallet` 36px màu `--color-on-primary`) + "Ví Khéo" kiểu `screenTitle` + phiên bản kiểu `caption` `--color-text-secondary`.
3. Thẻ mô tả app (`body`, `--color-text-primary`).
4. Thẻ thông tin dạng hàng nhãn – giá trị (cao >= 48px mỗi hàng): Nhóm, Môn học, Giảng viên.

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Mặc định | Luôn | Nội dung tĩnh; số phiên bản lấy từ cấu hình bản build (`Constants.expoConfig?.version`) |

## 3. Thao tác

| Thao tác | Kết quả |
| :--- | :--- |
| Bấm nút quay lại | Về `SettingsScreen` |

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | "Giới thiệu" |
| Phiên bản | "Phiên bản <số phiên bản>" (mặc định bản build `1.0.0`) |
| Mô tả | "App quản lý chi tiêu tối giản cho sinh viên: ghi một khoản chi trong dưới 5 giây và luôn biết hôm nay còn được tiêu bao nhiêu." |
| Nhóm | "Messi – 10 thành viên" |
| Môn học | "Quản lý dự án Agile/Scrum" |
| Giảng viên | "Nguyễn Thanh Yên Tùng" |

## 5. Ngoài phạm vi

- Không có liên kết mở trình duyệt web, đánh giá app, chia sẻ app.
- Không ghi tên hay thông tin liên hệ của người được khảo sát.
