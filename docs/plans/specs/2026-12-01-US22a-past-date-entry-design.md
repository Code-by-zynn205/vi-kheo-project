# Thiết kế kỹ thuật – US22a Ghi giao dịch quá khứ, loại khỏi báo cáo & khoản thu tháng sau

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, budget-logic (mục 4.1, 4.3), frontend-ui (mục 4.3) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US22a-past-date-entry.md`

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Kiểm tra ngày thuần | `validateEntryDate(date: string, today: string): 'OK' \| 'ERR_DATE_FUTURE' \| 'ERR_DATE_TOO_OLD'` trong `src/logic/entryDate.ts` (`MAX_PAST_DAYS = 60`) | Dùng chung cho cả UI và storage guard |
| Migration SQLite | Thêm cột `exclude_from_report INTEGER NOT NULL DEFAULT 0` và `budget_month TEXT` vào bảng `transactions` (tăng `PRAGMA user_version` thêm 1) | Tương thích ngược 100% với bản ghi cũ |
| Truy vấn quỹ tháng | Cập nhật `listTransactionsForBudgetMonth(month)` để lấy khoản chi theo `date LIKE 'YYYY-MM-%'` và khoản thu theo `COALESCE(budget_month, substr(date, 1, 7)) = month` | Hỗ trợ trọn vẹn Q1 PA B mà không làm sai `HistoryScreen` (vẫn hiện theo `date` thật) |
| Báo cáo (`BR-16`) | Trong `reportByCategory`: bỏ qua giao dịch có `excludeFromReport === true` | Đúng quy tắc BR-16 (vẫn trừ hạn mức ngày) |
