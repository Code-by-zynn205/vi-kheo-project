# Thiết kế kỹ thuật – US15 Chia tiền nhóm phòng trọ & gợi ý thanh toán

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, budget-logic (mục 4.1, 6), frontend-ui (mục 4.3) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US15-split-group-expenses.md`

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Schema SQLite | Migration tạo 5 bảng `split_groups`, `split_members`, `split_expenses`, `split_shares`, `settlements` (E16–E18) | Bám sát hoàn toàn `data-analysis.md` §5 |
| Thuật toán thuần (`src/logic/splitGroup.ts`) | `computeEqualShares(amount, memberIds, payerId)` (BR-80/EC-19), `computePercentShares(...)` (BR-81), `computeGroupBalances(members, expenses, shares, settlements)` (bất biến tổng = 0, BR-82), `suggestSettlements(balances)` (tham lam ghép cặp min/max, BR-83) | 100% hàm thuần, dễ test bất biến toán học |
| Ghi nguyên tử (`BR-84`) | `saveSharedExpenseAtomic`: trong `withTransactionAsync`, ghi `split_expenses` + `split_shares`, và nếu bật `recordMyExpense` thì ghi 1 `Transaction` đúng bằng `myShare.amount` (`source = 'SPLIT'`) nối `my_transaction_id` | Không bao giờ tách rời khoản chung và giao dịch cá nhân |
