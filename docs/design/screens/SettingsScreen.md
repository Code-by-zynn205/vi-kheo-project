# Màn hình `SettingsScreen`

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng · **Cập nhật:** 05/12/2026

- **User Story:** US19 (Done, PR #8 – khung cài đặt, "Về dữ liệu", "Thông tin dùng thử") · US05 (Done, PR #14 – mục "Nhắc nhở" 21:00 theo ADR-04) · US20 (Done, PR #17 – "Quyền riêng tư", "Giới thiệu", "Xoá toàn bộ dữ liệu") · US10 (Done, PR #21 – "Sao lưu & khôi phục") · US15 (Done, PR #25 – "Chia tiền nhóm") · US12 (Done, PR #27 – "Vay mượn bạn bè") · *Mở rộng chờ triển khai:* US26 (Sprint 7 – đổi giờ nhắc `reminderTime`, chế độ ngân sách `MONTHLY_ONLY` & giao diện tối Dark Mode)
- **Sprint:** 2 (US19) · 3 (US05) · 4 (US20, US10) · 7 (chờ US26) · 8a (US15, US12)
- **Mã nguồn đã triển khai:** `src/screens/SettingsScreen.tsx`
- **Figma:** [trang Demo UI](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=108-322) – `SettingsScreen / ReminderOn`, `SettingsScreen / BlockedByPhone`; trạng thái khác ở hàng `SettingsScreen – states` · đối chiếu lần cuối 05/12/2026 (cặp UI/UX đã duyệt & đối chiếu code)
- **Prototype:** [trang Prototype](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=112-2259) (Figma)
- **Mở từ:** icon cài đặt trên `HomeScreen`; nút "Bật" trong lời mời bật nhắc trên `HomeScreen` sau lần lưu khoản thứ 3 (`askReminder=1`, US05)

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục (từ trên xuống)

1. `TopBar` back-title: nút quay lại + tiêu đề "Cài đặt".
2. Tiêu đề mục "Nhắc nhở" (US05).
3. Thẻ chứa `ToggleRow`: nhãn "Nhắc ghi chép mỗi tối"; mô tả "Khoảng 21:00, chỉ nhắc khi hôm nay bạn chưa ghi khoản nào" (Q8, Q16).
4. Khung cảnh báo nền `--color-warning-light` (chỉ hiện khi quyền thông báo bị từ chối ở máy – mục 2).
5. Tiêu đề mục "Về dữ liệu" + đoạn chữ: "Dữ liệu chỉ lưu trên điện thoại này. Gỡ app sẽ mất toàn bộ dữ liệu." (EC-10, US19).
6. Tiêu đề mục "Tiện ích mở rộng" (Caption, `--color-text-secondary`) + thẻ danh sách `ListRow`:
   - "Chia tiền nhóm" -> `SplitGroupListScreen` (`/groups`, US15)
   - "Vay mượn bạn bè" -> `DebtListScreen` (`/debts`, US12)
7. Tiêu đề mục "Khác" (Caption, `--color-text-secondary`) + thẻ danh sách 5 `ListRow`:
   - "Thông tin dùng thử" -> `TrialInfoScreen` (`/trial-info`, US19)
   - "Quyền riêng tư" -> `PrivacyScreen` (`/privacy`, US20)
   - "Giới thiệu" -> `AboutScreen` (`/about`, US20)
   - "Sao lưu & khôi phục" -> `BackupScreen` (`/backup`, US10)
   - "Xoá toàn bộ dữ liệu" (tone `danger`, chữ `--color-danger-text`) -> `DeleteAllDataScreen` (`/delete-all-data`, US20)
8. Dòng "Phiên bản <version>" căn giữa ở cuối (12px, `--color-text-secondary`).
9. **Mục mở rộng chờ triển khai ở `US26`** (đã có PRD `US26-preferences-dark-mode.md` & Plan): chọn giờ nhắc (`18:00`–`23:30`, bước 15 phút), chọn chế độ hiển thị ngân sách (`Hạn mức mỗi ngày | Chỉ xem ngân sách tháng`) và chọn chế độ giao diện (`Theo hệ thống | Sáng | Tối` – Dark Mode).

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Tắt (mặc định – Q5) | Chưa bật nhắc | Công tắc tắt |
| Giải thích trước khi xin quyền (`PermissionExplain`) | Bấm bật công tắc hoặc vào từ lời mời `askReminder=1` | `ConfirmDialog` tiêu đề "Bật nhắc ghi chép?", nội dung giải thích, nút "Bật nhắc" / "Để sau" |
| Đang bật | Đã bật và máy cấp quyền thông báo | Công tắc bật |
| Bị chặn thông báo (`BlockedByPhone`) | Quyền thông báo bị từ chối ở hệ điều hành (khi đang bật hoặc vừa bị từ chối) | Khung `--color-warning-light`, chữ `--color-warning-text`: "Điện thoại đang chặn thông báo của Ví Khéo" + nút chữ gạch chân "Mở cài đặt điện thoại" |

## 3. Thao tác

| Thao tác | Kết quả |
| :--- | :--- |
| Bật công tắc nhắc nhở | Mở hộp `ConfirmDialog` "Bật nhắc ghi chép?"; bấm "Bật nhắc" mới gọi hộp xin quyền của hệ điều hành |
| Người dùng từ chối quyền | Công tắc về tắt; hiện khung cảnh báo + `Snackbar` "Bạn có thể bật lại trong cài đặt điện thoại" |
| Cấp lại quyền trong cài đặt máy rồi quay lại app | Tự nhận diện qua `AppState`, ẩn khung cảnh báo và đồng bộ lại lịch nhắc 7 ngày (US05 AC11) |
| Tắt công tắc | Huỷ lịch nhắc; không nhận thông báo nữa |
| Bấm "Mở cài đặt điện thoại" | Gọi `Linking.openSettings()` mở trang cài đặt của app trên máy |
| Bấm các hàng `ListRow` | Mở màn hình tương ứng (`US15`, `US12`, `US19`, `US20`, `US10`) |

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | "Cài đặt" |
| Nhắc nhở | "Nhắc nhở" · "Nhắc ghi chép mỗi tối" · "Khoảng 21:00, chỉ nhắc khi hôm nay bạn chưa ghi khoản nào" |
| Hộp giải thích xin quyền | "Bật nhắc ghi chép?" · "Ví Khéo sẽ gửi 1 thông báo vào buổi tối để bạn nhớ ghi các khoản đã tiêu. Không quảng cáo." · "Bật nhắc" · "Để sau" |
| Cảnh báo & từ chối quyền | "Điện thoại đang chặn thông báo của Ví Khéo" · "Mở cài đặt điện thoại" · "Bạn có thể bật lại trong cài đặt điện thoại" |
| Về dữ liệu | "Về dữ liệu" · "Dữ liệu chỉ lưu trên điện thoại này. Gỡ app sẽ mất toàn bộ dữ liệu." |
| Nội dung thông báo hệ điều hành | Tiêu đề "Ví Khéo" · nội dung "Hôm nay bạn có khoản chi nào chưa ghi không?" |
| Tiện ích mở rộng | "Tiện ích mở rộng" · "Chia tiền nhóm" · "Vay mượn bạn bè" |
| Mục "Khác" | "Khác" · "Thông tin dùng thử" · "Quyền riêng tư" · "Giới thiệu" · "Sao lưu & khôi phục" · "Xoá toàn bộ dữ liệu" |
| Cuối trang | "Phiên bản <số phiên bản>" |

Thông báo nhắc trên màn khoá: khung `NotificationMock / Reminder2100` (component `NotificationCard`) ở hàng `SettingsScreen – states` – chỉ để minh hoạ, giao diện thật do hệ điều hành vẽ.

## 5. Ngoài phạm vi

- Không cài đặt đa ngôn ngữ (chỉ tiếng Việt có dấu).
- Không có đăng nhập tài khoản đám mây (thuộc R3 – `US17a`).
- Đổi giờ nhắc, chế độ chỉ xem ngân sách tháng và giao diện tối thuộc `US26` (chờ triển khai sau khi chốt bộ token tối trong `design-system` mục 4.2).
