# Màn hình `OnboardingScreen`

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng · **Cập nhật:** 05/12/2026

- **User Story:** US03 (Done, PR #10 – 3 trang giới thiệu nguyên tắc Ví Khéo & nối luồng sang `OnboardingBudgetScreen` / `HomeScreen`) · **Mở rộng US27:** thêm nút phụ `"Khôi phục từ file sao lưu"` mở `/backup?from=onboarding`
- **Sprint:** 2 (Done, PR #10)
- **Mã nguồn đã triển khai:** `src/screens/OnboardingScreen.tsx`, `src/components/ProgressDots.tsx`
- **Figma:** [trang Demo UI](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=116-1383) – `OnboardingScreen / FastEntry`, `/ DailyNumber`, `/ PrivacyOnDevice` ở hàng `Onboarding – states` · đối chiếu lần cuối 05/12/2026 (cặp UI/UX đã duyệt & đối chiếu code)
- **Prototype:** [trang Prototype](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=112-2259) (Figma, luồng P1)
- **Mở từ:** `SplashScreen` khi `onboardingDoneAt` rỗng (BR-120); hoặc sau khi "Xoá toàn bộ dữ liệu" ở `DeleteAllDataScreen` (US20)

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục (từ trên xuống)

1. Nút chữ "Bỏ qua" góc trên phải, màu `--color-text-secondary`, vùng bấm >= 48 x 48.
2. Hình minh hoạ căn giữa: vòng tròn 180px nền `--color-primary-light`, `Icon` 80px màu `--color-primary` (trang 1 `bolt`, trang 2 `target`, trang 3 `lock`).
3. Tiêu đề kiểu `screenTitle`, `--color-text-primary`, căn giữa.
4. Mô tả kiểu `body`, `--color-text-secondary`, căn giữa.
5. `ProgressDots` 3 chấm, chấm của trang hiện tại màu `--color-primary`.
6. `Button` primary rộng 100% ở đáy.
7. Nút chữ `Button` (variant `text`) dưới nút chính: `"Khôi phục từ file sao lưu"` (`US27`).

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| `FastEntry` | Trang 1 | Icon `bolt` (tia chớp); chấm 1; nút "Tiếp tục" |
| `DailyNumber` | Trang 2 | Icon `target` (mục tiêu); chấm 2; nút "Tiếp tục" |
| `PrivacyOnDevice` | Trang 3 | Icon `lock` (ổ khoá); chấm 3; nút "Bắt đầu" |
| Lỗi ghi cài đặt | Bấm "Bỏ qua" gặp lỗi SQLite | Giữ màn hình, hiện `Snackbar` ở đầu màn "Chưa lưu được. Thử lại." |

## 3. Thao tác

| Thao tác | Kết quả |
| :--- | :--- |
| Bấm "Tiếp tục" hoặc vuốt trái | Sang trang kế |
| Vuốt phải | Về trang trước |
| Bấm "Bắt đầu" (trang 3) | Thay màn hình (`router.replace`) sang `OnboardingBudgetScreen` |
| Bấm "Bỏ qua" ở bất kỳ trang nào | Ghi `onboardingDoneAt`; thay màn hình sang `HomeScreen` trạng thái `NO_BUDGET` (BR-120, BR-121) |
| Bấm "Khôi phục từ file sao lưu" (US27) | Mở `BackupScreen` ở chế độ khôi phục từ onboarding (`/backup?from=onboarding`) |

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Trang 1 – tiêu đề | "Ghi một khoản chi trong 5 giây" |
| Trang 1 – mô tả | "Mở app, gõ số tiền, bấm Lưu. Danh mục Ăn uống được chọn sẵn." |
| Trang 2 – tiêu đề | "Luôn biết hôm nay còn được tiêu bao nhiêu" |
| Trang 2 – mô tả | "Ví Khéo chia ngân sách tháng thành hạn mức mỗi ngày và tự tính lại sau mỗi khoản chi." |
| Trang 3 – tiêu đề | "Dữ liệu chỉ nằm trên điện thoại của bạn" |
| Trang 3 – mô tả | "Không đăng nhập, không quảng cáo. Gỡ app sẽ mất dữ liệu." |
| Nút | "Tiếp tục" · "Bắt đầu" · "Bỏ qua" · "Khôi phục từ file sao lưu" |
| Lỗi lưu | "Chưa lưu được. Thử lại." |

## 5. Ngoài phạm vi

- Không xin quyền thông báo ở đây (xin đúng ngữ cảnh ở `SettingsScreen` – US05).
- Không có trang thứ 4, không có video hướng dẫn.
- Câu "Danh mục Ăn uống được chọn sẵn" gắn với danh mục mặc định ở `AddExpenseScreen`; đổi ở đó thì sửa cả ở đây.
