# Thiết kế kỹ thuật – US12 Vay mượn bạn bè & nhắc đến hạn

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, budget-logic (mục 4.1, 6), frontend-ui (mục 4.3) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US12-friend-debts.md`

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Schema SQLite | Migration tạo `debts` (E14) và `debt_payments` (E15, `CHECK (amount > 0)`), thêm cột `debt_id TEXT` trên `transactions` | Tách sổ nợ khỏi giao dịch chi/thu để bảo đảm tuyệt đối BR-72, BR-73 |
| Trạng thái thuần (`src/logic/debts.ts`) | `computeDebtState(debt, payments, today)` trả `{ paid, remaining, storedStatus, isOverdue }` và `computeDebtReminderDates(debts, today)` (trước hạn 1 ngày; quá hạn nhắc cách 3 ngày – BR-123) | `OVERDUE` luôn tính động, không lưu (mục 9.3) |
| Xoá nợ nguyên tử (`BR-75`) | `forgiveDebtAtomic(debtId, recordAsExpense, now)` chạy trong `withTransactionAsync`: chuyển `FORGIVEN` và nếu `recordAsExpense && direction === 'OWED_TO_ME' && remaining > 0` thì chèn 1 `Transaction` (`khac`, `remaining`, `source = 'DEBT'`) | Đảm bảo EC-13 |
