# Thiết kế kỹ thuật – US21 Hoàn thiện biên R1 (Q17, Q18, NewMonth) và dọn xoá mềm 30 ngày

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, budget-logic (mục 4.2, 4.4) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US21-r1-polish-purge.md`

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Q17 (`OUT_OF_BUDGET`) | Trong `computeDailyAllowance`: khi `fundStartOfDay <= 0`, trả `overBy: Math.max(0, -fundStartOfDay + spentToday)`. Trên `DailyAllowanceCard`: nếu `overBy > 0` hiện `"Đã vượt ngân sách tháng <formatMoney(overBy)>"`, nếu `0` giữ `"Đã dùng hết ngân sách tháng"` | Khớp nguyên văn `po-decision-proposals.md` Q17 |
| Q18 (`TC17`) | Khi `fundStartOfDay > 0` và `dayLimit === 0`: nếu `spentToday > 0` → `status: 'OVER'`, `overBy: spentToday`; nếu `spentToday === 0` → `status: 'WARNING'`, `overBy: 0` | Sửa nghịch lý đã tiêu lố khi hạn mức 0 mà vẫn hiện vàng |
| `NewMonth` trên Home | Trong `useTodayTransactions`: khi `budget === null`, đọc thêm `getPreviousBudget(month)` để truyền `previousBudgetAmount` vào `DailyAllowanceCard` | Không thêm truy vấn thừa khi tháng hiện tại đã có ngân sách |
| Dọn xoá mềm 30 ngày | `purgeDeletedTransactions(cutoffIso: string): Promise<number>` trong `src/storage/transactions.ts`; gọi trong `useAppBootstrap` ngay sau `ensureAppMeta` (lỗi dọn ghi log nhẹ, không chặn mở app) | Thực thi BR-91 an toàn |

## Để lại cho người code

Cập nhật skill `.agents/skills/budget-logic/SKILL.md` (Q17, Q18, TC17) và chạy `scripts/sync-skills.sh` để đồng bộ sang `.claude/skills/`.
