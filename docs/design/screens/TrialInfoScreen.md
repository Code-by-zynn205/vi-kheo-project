# Màn hình `TrialInfoScreen`

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng · **Cập nhật:** 05/12/2026

- **User Story:** US19 (Done, PR #8 – Thông tin dùng thử, công cụ đo giả định A4 theo Q4, BR-126)
- **Sprint:** 2 (Done, PR #8 – có mặt trong bản dùng thử 03/12/2026)
- **Mã nguồn đã triển khai:** `src/screens/TrialInfoScreen.tsx`
- **Figma:** [trang Demo UI](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=111-1476) – `TrialInfoScreen / Default` ở hàng `SettingsScreen – states` · đối chiếu lần cuối 05/12/2026 (cặp UI/UX đã duyệt & đối chiếu code)
- **Prototype:** [trang Prototype](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=112-2259) (Figma)
- **Mở từ:** mục "Thông tin dùng thử" trong danh sách "Khác" của `SettingsScreen`

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục (từ trên xuống)

1. `TopBar` back-title: "Thông tin dùng thử".
2. Thẻ nền `--color-primary-light`: câu dẫn (Body) + "<x>/<n> ngày" kiểu Hero `--color-primary` (`adjustsFontSizeToFit`) + "có ghi ít nhất 1 khoản" (Caption).
3. Hàng 7 chấm tròn 32px cho 7 ngày gần nhất: có ghi `--color-success`, không ghi `--color-border`; nhãn thứ (`T2` … `CN`) bên dưới.
4. Thẻ hàng nhãn – giá trị (cao >= 48px mỗi hàng): Ngày bắt đầu, Ngày thứ 7, Ngày thứ 7 có ghi.
5. Ghi chú kiểu Caption `--color-text-secondary`.

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Mặc định | Đọc dữ liệu thành công | `firstOpenDate` và số ngày có ghi chép / số ngày đã dùng; **tuyệt đối không hiện số tiền** (BR-126) |
| Chưa tới ngày thứ 7 (`Before7`) | Dùng < 7 ngày | Dòng "Ngày thứ 7 có ghi": "Chưa tới"; chấm của ngày trước `firstOpenDate` màu `--color-border` như ngày không ghi |
| Lỗi đọc dữ liệu | Lỗi SQLite | `EmptyState`: "Không tải được dữ liệu. Thử mở lại app." + nút "Thử lại" |

## 3. Thao tác

| Thao tác | Kết quả |
| :--- | :--- |
| Bấm nút quay lại | Về `SettingsScreen` |
| Người dùng chụp màn hình | Gửi cho nhóm để đo A4 (Q4); app không tự gửi bất kỳ dữ liệu nào ra ngoài |

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | "Thông tin dùng thử" |
| Câu dẫn | "Bạn đã dùng Ví Khéo <n> ngày" |
| Số chính | "<x>/<n> ngày" |
| Dưới số | "có ghi ít nhất 1 khoản" |
| Nhãn | "Ngày bắt đầu" · "Ngày thứ 7" · "Ngày thứ 7 có ghi" |
| Giá trị "Ngày thứ 7 có ghi" | "Có" · "Không" · "Chưa tới" |
| Ghi chú | "Màn này không hiện số tiền. Khi nhóm hỏi, bạn chỉ cần chụp màn hình này gửi lại." |

Ví dụ trên Figma (5/7 ngày, bắt đầu 04/12/2026) là minh hoạ.

## 5. Ngoài phạm vi

- Không hiện số tiền, danh mục, ghi chú (BR-126).
- Không gửi dữ liệu ra ngoài, không có nút "Gửi cho nhóm".
