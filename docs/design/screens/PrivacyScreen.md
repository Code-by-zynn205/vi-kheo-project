# Màn hình `PrivacyScreen`

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng · **Cập nhật:** 05/12/2026

- **User Story:** US20 (Done, PR #17 – Quyền riêng tư, giới thiệu & xoá toàn bộ dữ liệu; nội dung bám EC-10, Q4)
- **Sprint:** 4 (R1.5 – Done, PR #17)
- **Mã nguồn đã triển khai:** `src/screens/PrivacyScreen.tsx`
- **Figma:** [trang Demo UI](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=111-1476) – `PrivacyScreen / Default` ở hàng `SettingsScreen – states` · đối chiếu lần cuối 05/12/2026 (cặp UI/UX đã duyệt & đối chiếu code)
- **Prototype:** [trang Prototype](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=112-2259) (Figma)
- **Mở từ:** mục "Quyền riêng tư" trong danh sách "Khác" của `SettingsScreen`

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục (từ trên xuống)

1. `TopBar` back-title: "Quyền riêng tư".
2. 4 thẻ nối tiếp trong `ScrollView`, mỗi thẻ: tiêu đề kiểu `sectionTitle` `--color-text-primary` + nội dung kiểu `body` `--color-text-secondary`.

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Mặc định | Luôn | 4 thẻ nội dung tĩnh giải thích rõ nguyên tắc lưu cục bộ |

## 3. Thao tác

| Thao tác | Kết quả |
| :--- | :--- |
| Bấm nút quay lại | Về `SettingsScreen` |

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | "Quyền riêng tư" |
| Thẻ 1 | "Dữ liệu lưu ở đâu" · "Mọi khoản chi, khoản thu, ngân sách chỉ lưu trên điện thoại này. Ví Khéo không có máy chủ, không gửi dữ liệu đi đâu." |
| Thẻ 2 | "Ví Khéo không thu" · "Họ tên, số điện thoại, email, vị trí, danh bạ. Không có quảng cáo." |
| Thẻ 3 | "Khi bạn tham gia dùng thử" · "Nhóm chỉ hỏi số ngày bạn có ghi chép, xem ở màn Thông tin dùng thử. Không hỏi số tiền hay nội dung khoản chi." |
| Thẻ 4 | "Gỡ app" · "Gỡ app sẽ xoá toàn bộ dữ liệu và không khôi phục được." (EC-10) |

## 5. Ngoài phạm vi

- Đây là lời giải thích minh bạch cho người dùng ở R1/R2 (lưu cục bộ 100%), không phải văn bản điều khoản pháp lý đám mây.
- Khi nâng lên R3 (`US17a–d` – đăng nhập, đồng bộ đám mây), thẻ 1 và 2 bắt buộc phải cập nhật lại theo `ConsentRecord` và quyết định `Q14`.
