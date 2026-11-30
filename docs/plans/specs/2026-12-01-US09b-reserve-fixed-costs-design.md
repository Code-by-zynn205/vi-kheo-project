# Thiết kế kỹ thuật – US09b Dành sẵn khoản cố định trong hạn mức ngày

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, budget-logic (mục 4.2) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US09b-reserve-fixed-costs.md`

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Tính khoản dành sẵn thuần | Hàm thuần `computeReservedFixedCosts({ month, today, rules, occurrences }): { total: number; count: number }` trong `src/logic/reservedFixedCosts.ts` — cộng các kỳ `EXPENSE` (`isFixedCost = true`) trong `month` chưa `POSTED` và chưa `SKIPPED` (bao gồm cả kỳ tương lai trong tháng chưa tới `dueDate`) | Tách bạch hoàn toàn phần dự phóng định kỳ khỏi `computeDailyAllowance` |
| Không trừ 2 lần ngày đóng | Trong `computeDailyAllowance`, bổ sung tham số tuỳ chọn `reservedAmount = 0` (`Quỹ đầu ngày = budget + incomeThisMonth - spentBeforeToday - reservedAmount`). Lưu ý khi kỳ cố định được `POSTED` ngay trong ngày `today`, nó đã rơi khỏi `reservedAmount` và đi vào `spentToday` (hoặc `spentBeforeToday` từ ngày mai) → cần test kỹ cả ngày `today = dueDate` (TC22) để đảm bảo không bị trừ đúp hay nhảy hạn mức sai | Giữ tương thích ngược 100% với toàn bộ `TC1`–`TC17` |
| Cột SQLite `reserve_fixed_costs` | Migration tăng `PRAGMA user_version` thêm 1: `ALTER TABLE monthly_budgets ADD COLUMN reserve_fixed_costs INTEGER NOT NULL DEFAULT 0` | Giá trị mặc định `0` bảo toàn mọi ngân sách cũ |

## Giao diện tạo ra cho story sau

- Tham số `reservedAmount` của `computeDailyAllowance` sẽ tái sử dụng trực tiếp cho `US11` (`SavingsGoal.reserveMonthly` ở Sprint 6) mà không phải đổi lại công thức!
