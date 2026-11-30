# Thiết kế kỹ thuật – US26 Tuỳ biến giờ nhắc, chế độ ngân sách tháng & Dark Mode

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, design-system (mục 4.2), frontend-ui (mục 4.3) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US26-preferences-dark-mode.md`

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Token màu tối | **Bước bắt buộc đầu tiên:** thêm bảng `darkColors` (nền trang `#111827`, nền thẻ `#1F2937`, chữ chính `#F9FAFB`, chữ phụ `#9CA3AF`, viền `#374151`, `*-text` tương phản ≥ 4.5:1 trên nền `#1F2937`) vào `.agents/skills/design-system/SKILL.md` §4.2 + chạy `scripts/sync-skills.sh` | Tuân tuyệt đối Quy tắc 7 `AGENTS.md` |
| `ThemeContext` | Tạo `src/theme/ThemeContext.tsx` đọc `settings.themeMode` + `useColorScheme()` của React Native; cung cấp `useThemeColors()` | Không phải truyền prop màu thủ công qua nhiều tầng |
| Giờ nhắc linh hoạt | Mở rộng `computeReminderSlots` nhận `reminderTime = '21:00'` (parse `HH:mm` thành `targetMinutes`) | Giữ tương thích ngược 100% với R1–R5 của US05 |
| Migration SQLite | Thêm `budget_mode TEXT NOT NULL DEFAULT 'DAILY_ALLOWANCE'` và `theme_mode TEXT NOT NULL DEFAULT 'SYSTEM'` vào bảng `settings` | Mặc định giữ nguyên hành vi cũ |
