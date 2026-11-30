# Thiết kế kỹ thuật – US09a Quy tắc giao dịch định kỳ và xác nhận phát sinh

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, budget-logic (mục 4.1), frontend-ui (mục 4.3) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US09a-recurring-rules.md`

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Schema SQLite | Migration tăng `PRAGMA user_version` thêm 1: tạo bảng `recurring_rules` (E10), `recurring_occurrences` (E11 với `UNIQUE(rule_id, due_date)`), và `ALTER TABLE transactions ADD COLUMN source TEXT DEFAULT 'MANUAL'`, `ADD COLUMN recurring_occurrence_id TEXT` | Đúng nguyên tắc chỉ thêm bảng/cột của `technical-design.md` §3 |
| Engine sinh kỳ thuần | `src/logic/recurring.ts`: `nextOccurrenceDate(rule, afterDate)`, `generateDueOccurrences(rule, today)` (tối đa 31 lần – BR-51), `buildRecurringReminderSchedule(rules, today)` (20:00, BR-122) | Hàm thuần nhận `today`, test 100% không phụ thuộc giờ máy |
| Storage nguyên tử | `src/storage/recurring.ts`: `materializeDueOccurrences(today)` (chạy trong `withTransactionAsync`, `INSERT OR IGNORE`), `confirmOccurrence(id, actualAmount, now)`, `skipOccurrence(id)`. Cập nhật `deleteTransaction` / `restoreTransaction` (US06) để đồng bộ trạng thái `POSTED ↔ PENDING` (EC-16) | Chống trùng lặp (BR-52), bảo toàn nguyên tử (EC-13) |
| Tách thông báo 20:00 | Tích hợp vào `src/reminder/` dùng kênh riêng (`recurring-reminders`) ở mốc 20:00, tôn trọng trần ≤ 3 thông báo/ngày (BR-127) | Tách bạch nhắc ghi chép 21:00 của US05 |

## Giao diện tạo ra cho story sau

- `src/storage/recurring.ts` → `listActiveFixedRules()`, `listOccurrencesInMonth(month)` (tiêu thụ trực tiếp bởi `US09b`)
- `src/components/RecurringItem.tsx`, `src/components/FrequencyPicker.tsx`
- Route `src/app/recurring/index.tsx`, `src/app/recurring/form.tsx`
