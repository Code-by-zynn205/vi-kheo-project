# Thiết kế kỹ thuật – US11 Mục tiêu tiết kiệm

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, budget-logic (mục 4.1, 4.2), frontend-ui (mục 4.3) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US11-savings-goals.md`

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Migration SQLite | Tăng `PRAGMA user_version` thêm 1: tạo bảng `savings_goals` (E12) và `goal_contributions` (E13 với khóa ngoại logic `goal_id`, `CHECK (amount > 0)`, `CHECK (direction IN ('DEPOSIT','WITHDRAW'))`) | Đúng chuẩn `technical-design.md` §3 |
| Tích hợp quỹ tháng (BR-63 & 10.2) | Trong `useTodayTransactions` và `computeDailyAllowance`: tổng `netGoalDepositsInMonth` (DEPOSIT − WITHDRAW của tháng) tính vào dòng tiền ra khỏi quỹ (`goalNetOutflow`); `monthlyReserveRemaining` cộng vào `reservedAmount` (đã có từ US09b) | Không làm sai báo cáo danh mục chi (`ReportScreen`), không trừ đúp khi góp mục tiêu |
| Giao dịch nguyên tử | `contributeToGoal`, `withdrawFromGoal`, `cancelGoal` chạy trong `withTransactionAsync`: kiểm tra `savedAmount`, chèn `goal_contributions`, cập nhật `savings_goals.status` & `last_celebrated_at` trong 1 transaction | Đảm bảo EC-13 và BR-61/BR-124 không bao giờ lệch trạng thái |
| Backup payload (US10) | Bổ sung `savingsGoals` và `goalContributions` vào `BackupPayload` (`src/logic/backup.ts`) + bước nâng cấp schema | Bảo toàn dữ liệu tiết kiệm khi sao lưu/khôi phục |

## Giao diện tạo ra cho story sau

- `src/logic/savingsGoal.ts`, `src/storage/goals.ts`
- `src/components/GoalCard.tsx`, `src/components/StatusChip.tsx` (tái sử dụng cho `US12` Vay nợ!)
- Route: `src/app/goals/index.tsx`, `src/app/goals/form.tsx`, `src/app/goals/[id].tsx`
