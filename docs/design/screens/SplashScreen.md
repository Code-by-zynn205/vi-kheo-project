# Màn hình `SplashScreen`

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng · **Cập nhật:** 05/12/2026

- **User Story:** US01 (Done, PR #7 – dựng màn khởi động đọc dữ liệu SQLite) · US03 (Done, PR #10 – điều hướng sang `OnboardingScreen` khi `onboardingDoneAt` rỗng)
- **Sprint:** 2 (Done, PR #7, PR #10)
- **Mã nguồn đã triển khai:** `src/screens/SplashScreen.tsx`, `src/app/_layout.tsx`
- **Figma:** [trang Demo UI](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=116-1383) – `SplashScreen / Default` ở hàng `Onboarding – states` · đối chiếu lần cuối 05/12/2026 (cặp UI/UX đã duyệt & đối chiếu code)
- **Prototype:** [trang Prototype](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=112-2259) (Figma, luồng P1)
- **Mở từ:** mở app (`bootstrap.status === 'loading'`)

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục (từ trên xuống)

1. Nền toàn màn `--color-primary`.
2. Ở giữa: khối logo 96 x 96, bo 28 (`radius.logo`), nền `--color-bg-card`, `Icon` `wallet` 48px màu `--color-primary`.
3. Chữ "Ví Khéo" kiểu `hero`, màu `--color-on-primary`.
4. Câu phụ kiểu `body`, màu `--color-primary-light`.

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Mặc định | Từ lúc mở app tới khi khởi tạo xong cơ sở dữ liệu trên máy | Logo + tên + câu phụ; không có nút |

## 3. Thao tác

| Thao tác | Kết quả |
| :--- | :--- |
| Khởi tạo xong, `onboardingDoneAt` rỗng | Điều hướng (`router.replace`) sang `OnboardingScreen` (`/onboarding`, BR-120) |
| Khởi tạo xong, đã có `onboardingDoneAt` | Vào thẳng `HomeScreen` (`/(tabs)`) |
| Khởi tạo gặp lỗi SQLite | Vào `HomeScreen` ở trạng thái lỗi kèm nút "Thử lại" |

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tên app | "Ví Khéo" |
| Câu phụ | "Biết hôm nay còn được tiêu bao nhiêu" |

## 5. Ngoài phạm vi

- Không có hiệu ứng động trễ nhân tạo, không quảng cáo, không nút bấm.
- Không giữ màn lại cho đẹp: chỉ hiện đúng trong thời gian khởi tạo dữ liệu.
