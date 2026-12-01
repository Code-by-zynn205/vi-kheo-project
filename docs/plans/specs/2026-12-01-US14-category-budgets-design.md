# Thiết kế kỹ thuật – US14 Hạn mức chi theo từng danh mục

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, budget-logic (mục 4.1, 4.3), frontend-ui (mục 4.3) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US14-category-budgets.md`

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Schema SQLite | Migration tạo `category_budgets(id TEXT PRIMARY KEY, month TEXT NOT NULL, category_id TEXT NOT NULL, amount INTEGER NOT NULL CHECK (amount BETWEEN 1000 AND 99999999), rollover_policy TEXT NOT NULL DEFAULT 'NONE', alert_at_percent INTEGER NOT NULL DEFAULT 70 CHECK (alert_at_percent BETWEEN 50 AND 100), created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(month, category_id))` | Bám sát E09 `data-analysis.md` |
| Tính carryover thuần | `src/logic/categoryBudget.ts`: `computeCategoryBudgetStatus({ budget, prevMonthBudget, prevMonthSpent, currentMonthSpent })` — chỉ cộng `Math.max(0, prevBudget - prevSpent)` khi `prevMonthBudget.rolloverPolicy === 'CARRY_LEFTOVER'` (BR-27); tự dùng lại `rollupByParentCategory` (BR-43) và `splitsByTxId` (US22b) | Không lưu số dư chuyển kỳ, luôn tính lại từ giao dịch (BR-06) |
| Tích hợp gộp danh mục (EC-22) | Nối hook trong `mergeCategoriesAtomic` (US23) cộng dồn `category_budgets` của source vào target cùng tháng và lưu snapshot hoàn tác | Khép kín EC-22 |
