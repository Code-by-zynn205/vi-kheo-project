# Thiết kế kỹ thuật – US13a Quản lý đa ví & số dư

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, budget-logic (mục 4.1, 4.2), frontend-ui (mục 4.3) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US13a-multi-wallets.md`

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Migration SQLite | Tạo bảng `wallets(id, name, normalized_name UNIQUE, type, opening_balance, include_in_budget, status, sort_order, created_at, updated_at)`; `ALTER TABLE transactions ADD COLUMN wallet_id TEXT DEFAULT 'wallet_default'`; `ALTER TABLE settings ADD COLUMN default_wallet_id TEXT DEFAULT 'wallet_default'`; seed `'wallet_default'` | Nâng cấp mượt mà 100% dữ liệu cũ không gãy bất kỳ query nào |
| Tính số dư thuần | `src/logic/wallets.ts`: `computeWalletBalance(wallet, transactions)` (tính từ `openingBalance` + vào − ra, không lưu số dư – BR-06, BR-34) | Luôn chính xác sau mọi sửa/xoá giao dịch |
| Lọc theo `includeInBudget` (BR-24) | Trong `useTodayTransactions` / `computeDailyAllowance`: lọc giao dịch thuộc các ví `includeInBudget === true` | Khớp công thức 10.2 `data-analysis.md` |
