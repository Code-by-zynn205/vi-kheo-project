# Thiết kế kỹ thuật – US16 Chuỗi ngày ghi chép liên tục (Streak)

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, frontend-ui (mục 4.3) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US16-logging-streak.md`

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Tính streak | Hàm thuần `src/logic/streak.ts` → `computeLoggingStreak(entryDates: string[], today: string): StreakStats` | Tách logic khỏi UI, test không phụ thuộc giờ máy |
| Đọc ngày có ghi | Tái sử dụng `listEntryDates('1970-01-01', today)` (từ US19, `SELECT DISTINCT date WHERE deleted_at IS NULL`) trong `useTodayTransactions` | Không thêm bảng SQLite mới, không đọc số tiền |
| Giao diện `StreakCard` | Component `src/components/StreakCard.tsx` (`design-system` 4.3): thẻ 1 hàng gọn với `Icon` `bolt` màu `colors.primary` / `colors.warningText`, ẩn hoàn toàn khi `currentStreak === 0` | Giữ `HomeScreen` gọn, không dùng emoji |

## Giao diện tạo ra cho story sau

- `computeLoggingStreak(entryDates: string[], today: string): { currentStreak: number; bestStreak: number; loggedToday: boolean }`
- `src/components/StreakCard.tsx`
