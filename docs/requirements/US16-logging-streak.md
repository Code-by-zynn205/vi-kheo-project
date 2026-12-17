# PRD – US16: Chuỗi ngày ghi chép liên tục (Streak)

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Đã duyệt (đã triển khai & đối chiếu PR #19) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên, tôi muốn thấy số ngày ghi chép liên tục (streak), để có động lực duy trì thói quen. |
| Nguồn | F11 · HMW3 · P2 · BR-125 – `docs/discovery/06-journey-features.md` |
| Ưu tiên · Story Point · Sprint | Could → Sprint 4 (R2.1) · 2 SP |
| Màn hình | `docs/design/screens/HomeScreen.md` (trạng thái `Streak` · `StreakCard` trong `design-system` 4.3) |
| Phụ thuộc | US01, US19 (`listEntryDates`) |
| Dữ liệu | `data-analysis.md` E01, mục 10.3, BR-91, BR-125 |

## 1. Bối cảnh

Khảo sát S1 cho thấy 76% sinh viên chưa duy trì được thói quen ghi chép hằng ngày. Sau khi có nhắc 21:00 (US05), hiển thị số ngày ghi liên tục (streak) theo quy tắc không làm mất chuỗi trước 00:00 (BR-125) giúp tạo động lực nhẹ nhàng, không làm rối màn hình chính.

## 2. Luồng thao tác chính

1. Trên `HomeScreen`, khi chuỗi ngày hiện tại ≥ 1, hiển thị thẻ gọn `StreakCard` ngay dưới `DailyAllowanceCard`: `"Chuỗi <n> ngày ghi chép liên tiếp"` (nếu hôm nay chưa ghi nhưng hôm qua có ghi, hiện thêm dòng phụ `"Ghi 1 khoản hôm nay để giữ chuỗi"`).
2. Khi chuỗi = 0 (mới dùng hoặc bỏ ghi từ hôm qua trở về trước): ẩn `StreakCard` để giữ `HomeScreen` tối giản.
3. Khi người dùng ghi khoản đầu tiên trong ngày → chuỗi tự tăng thêm 1 (nếu hôm qua đã ghi) hoặc thành 1, dòng phụ đổi thành `"Hôm nay đã ghi chép"`.

## 3. Dữ liệu

| Thực thể | Đọc / Ghi | Trường dùng | Theo |
| :--- | :--- | :--- | :--- |
| E01 `Transaction` | R | `SELECT DISTINCT date FROM transactions WHERE deleted_at IS NULL AND date <= today ORDER BY date DESC` | `listEntryDates` (US19) · BR-91, BR-125 |

**Công thức `computeLoggingStreak(entryDates: string[], today: string)` (`BR-125`):**
- Nếu `today` có trong `entryDates`: đếm ngược liên tiếp từ `today` (`today`, `today - 1`, ...); `loggedToday = true`.
- Nếu `today` chưa có trong `entryDates`, kiểm `yesterday = addDays(today, -1)`: nếu `yesterday` có trong `entryDates` thì đếm ngược liên tiếp từ `yesterday`; `loggedToday = false` (không mất chuỗi trước 00:00).
- Nếu cả `today` và `yesterday` đều không có: `currentStreak = 0`, `loggedToday = false`.
- `bestStreak`: chuỗi ngày liên tiếp dài nhất trong toàn bộ `entryDates`.

## 4. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Hôm nay `2026-11-20`, có giao dịch liên tiếp ngày `18, 19, 20/11` | Tính streak & mở `HomeScreen` | `currentStreak = 3`, `loggedToday = true`; hiện `StreakCard` `"Chuỗi 3 ngày ghi chép liên tiếp"` + `"Hôm nay đã ghi chép"` | Unit test + QA auto | BR-125 |
| AC2 | Hôm nay `2026-11-20` chưa ghi, nhưng ngày `18, 19/11` có ghi | Tính streak & mở `HomeScreen` | `currentStreak = 2`, `loggedToday = false`; hiện `"Chuỗi 2 ngày ghi chép liên tiếp"` + `"Ghi 1 khoản hôm nay để giữ chuỗi"` (không mất chuỗi trước 00:00) | Unit test + QA auto | BR-125 |
| AC3 | Hôm nay `2026-11-20` và hôm qua `19/11` đều không có khoản nào (chỉ có ngày `18/11`) | Tính streak & mở `HomeScreen` | `currentStreak = 0`; ẩn `StreakCard` khỏi `HomeScreen` | Unit test + QA auto | BR-125 |
| AC4 | Ngày `19/11` chỉ có 1 khoản và khoản đó đã xoá mềm (`deletedAt != null`) | Tính streak | Ngày `19/11` không được tính vào chuỗi | Unit test | BR-91 |
| AC5 | Chuỗi qua tháng (vd. `29/11, 30/11, 01/12, 02/12`) | Tính streak ngày `02/12` | `currentStreak = 4`, `bestStreak = 4` | Unit test | BR-03, BR-125 |
| AC6 | `StreakCard` hiển thị trên màn 360px | Xem giao diện | Chỉ dùng token `src/theme/`, không emoji, không cuộn ngang | QA auto + điện thoại | `design-system` §4.1, §4.3 |

## 5. Test case

| # | `today` | `entryDates` | Kết quả | AC |
| :-: | :--- | :--- | :--- | :-: |
| S1 | `2026-11-20` | `['2026-11-18', '2026-11-19', '2026-11-20']` | `currentStreak: 3, bestStreak: 3, loggedToday: true` | AC1 |
| S2 | `2026-11-20` | `['2026-11-18', '2026-11-19']` | `currentStreak: 2, bestStreak: 2, loggedToday: false` | AC2 |
| S3 | `2026-11-20` | `['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-18']` | `currentStreak: 0, bestStreak: 3, loggedToday: false` | AC3 |
| S4 | `2026-12-02` | `['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']` | `currentStreak: 4, bestStreak: 4, loggedToday: true` | AC5 |

## 6. Ngoài phạm vi

- Huy hiệu / bảng xếp hạng / chia sẻ mạng xã hội / bảo vệ chuỗi bằng tiền.

## 7. Skill áp dụng khi code

| Skill | Mục | Dùng cho |
| :--- | :--- | :--- |
| `budget-logic` | 6 | Hàm thuần `computeLoggingStreak` nhận `today` |
| `frontend-ui` | 4, 6 | Tích hợp `StreakCard` vào `HomeScreen` |
| `design-system` | 4.2, 4.3, 6 | Component `StreakCard` không emoji, dùng token chuẩn |

## 8. Câu hỏi mở

Không có.

## 9. Lịch sử thay đổi

| Ngày | Thay đổi | Người sửa | Đã báo người code |
| :--- | :--- | :--- | :--- |
| 01/12/2026 | Tạo PRD từ `06-journey-features.md` F11 & `data-analysis.md` BR-125 | Coordinator & PR Lead (Antigravity) | — |
