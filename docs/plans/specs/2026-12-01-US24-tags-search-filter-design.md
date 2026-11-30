# Thiết kế kỹ thuật – US24 Gắn nhãn (`#tag`), tìm kiếm & lọc giao dịch

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, budget-logic (mục 4.1), frontend-ui (mục 4.3) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US24-tags-search-filter.md`

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Schema SQLite | Migration thêm bảng `tags(id, name, normalized_name UNIQUE, color, created_at)` và `transaction_tags(transaction_id, tag_id, PRIMARY KEY(transaction_id, tag_id))` | Tách rõ `normalized_name` để chặn trùng hoa/thường & dấu trên SQLite |
| Hàm thuần tìm kiếm tiếng Việt | `src/logic/tagSearch.ts`: `stripVietnameseDiacritics(s)` (NFD + thay `đ/Đ`), `normalizeTagName(raw)`, `filterTransactions(items, tagsByTxId, query)` | Tìm nhanh không dấu `"com"` → `"Cơm trưa"`, không cần extension SQLite native |
| Giới hạn 5 nhãn | Kiểm tra ở cả `TagPickerSheet` và `setTransactionTags(txId, tagIds)` (tối đa 5 phần tử, lưu nguyên tử trong `withTransactionAsync`) | Bám sát E08 |
| Backup payload | Thêm `tags` & `transactionTags` vào `BackupPayload` (`src/logic/backup.ts`) | Không mất nhãn khi sao lưu/khôi phục |
