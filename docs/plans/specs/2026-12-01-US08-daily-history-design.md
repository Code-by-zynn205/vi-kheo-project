# Thiết kế kỹ thuật – US08 Xem lịch sử giao dịch theo ngày

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, frontend-ui (mục 4.3) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US08-daily-history.md` · **Nền móng:** `2026-11-26-US01-add-expense-design.md` phần A

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Logic chọn ngày & biên | Hàm thuần `src/logic/historyDay.ts` (`initialHistoryDate`, `clampHistoryDate`, `canStepPrev`, `canStepNext`, `monthCalendarGrid`) nhận `today` và `firstOpenDate` | Tách tính lịch khỏi UI, test không phụ thuộc giờ máy |
| Đọc dữ liệu | Dùng `listTransactions(date, date)` + `sumByType`; dùng `requestId` + reset `loaded = null` khi đổi ngày (tương tự `useTodayTransactions`) | Chống race condition A → B → A khi bấm `‹`/`›` nhanh |
| Chọn ngày bằng lịch | `src/components/CalendarSheet.tsx` (`Modal` dạng bottom sheet, lưới 7 cột T2–CN, tự dựng bằng `View`/`Pressable`, không thêm thư viện lịch ngoài) | Giữ đúng danh sách thư viện `technical-design.md` §6 và tái sử dụng cho `US22a` |
| Sửa/xoá từ lịch sử | Điều hướng mở `EditTransactionSheet` (US06) kèm `id`; dùng chung cơ chế Snackbar Hoàn tác khi quay về `HistoryScreen` | Không lặp code sửa/xoá |

## Giao diện tạo ra cho story sau

- `src/components/DateNavigator.tsx` (tái sử dụng được cho điều hướng kỳ ở `US25`)
- `src/components/CalendarSheet.tsx` (tái sử dụng cho chọn ngày quá khứ ở `US22a`)
- Route `src/app/history.tsx`

## Để lại cho người code

Giữ vùng bấm mũi tên `‹` / `›` và từng ô ngày trong `CalendarSheet` ≥ 48 × 48 (hoặc tối thiểu 44–48px vừa lưới 7 cột 360px theo nguyên tắc `design-system`).
