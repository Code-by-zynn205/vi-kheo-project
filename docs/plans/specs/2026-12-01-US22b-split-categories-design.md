# Thiết kế kỹ thuật – US22b Chia một giao dịch vào nhiều danh mục

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, budget-logic (mục 4.1, 4.3), frontend-ui (mục 4.3) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US22b-split-categories.md`

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Schema SQLite | Migration thêm cột `has_splits INTEGER NOT NULL DEFAULT 0` trên `transactions` và bảng `transaction_splits(id TEXT PRIMARY KEY, transaction_id TEXT NOT NULL, category_id TEXT NOT NULL, amount INTEGER NOT NULL CHECK (amount > 0), note TEXT)` + chỉ mục `idx_splits_tx ON transaction_splits(transaction_id)` | Bám sát E07 `data-analysis.md` |
| Ghi nguyên tử | `saveTransactionWithSplits(tx, splits)` & `updateTransactionWithSplits(tx, splits)` chạy trong `withTransactionAsync`: validate `sum(splits) === tx.amount` trước khi ghi, xoá splits cũ rồi chèn splits mới | Chống lỗi nửa vời (EC-13) và bảo đảm bất biến BR-14 |
| Báo cáo danh mục | Mở rộng `reportByCategory(transactions, range, splitsByTxId?)`: nếu `tx.hasSplits`, duyệt từng phần trong `splitsByTxId[tx.id]` thay vì `tx.categoryId` | Không đếm đúp tổng chi; giữ tương thích ngược khi không truyền `splitsByTxId` |
| Backup payload | Thêm mảng `transactionSplits` vào `BackupPayload` (`src/logic/backup.ts`) | Bảo toàn dữ liệu chia nhỏ khi sao lưu/khôi phục |
