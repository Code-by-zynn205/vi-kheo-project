# Sprint 6 Planning – Quản lý cá nhân sâu: Mục tiêu tiết kiệm, Ghi nâng cao & Tìm kiếm (R2.2)

> **Giai đoạn:** 3, 4 · **Skill:** scrum-sprint (mục 4.2) · **Trạng thái:** Sẵn sàng thực thi sau Sprint 5 · **Phụ trách:** Coordinator & PR Lead, Trần Ninh Nhật Tân (SM) · **Cập nhật:** 01/12/2026

**Sprint Goal:** Đáp ứng mục tiêu tiết kiệm của Persona Minh G2 (`US11`), cho phép ghi bù ngày quá khứ / chia hoá đơn nhiều danh mục mà vẫn giữ 3 thao tác ghi nhanh (`US22a`, `US22b`), và tra cứu giao dịch tức thì bằng `#tag` & tìm kiếm (`US24`).

**Cổng đầu vào:** Sprint 5 (`US09a`, `US09b`, `US25`) và Sprint 4 (`US08`, `US10`) `Done`.

## 1. Danh sách User Story trong Sprint 6 (13 SP)

| Thứ tự | Story | SP | Phụ thuộc | Đặc tả màn hình | PRD & Plan | Nhánh |
| :-: | :--- | :-: | :--- | :--- | :--- | :--- |
| 1 | **US11** Mục tiêu tiết kiệm (`SavingsGoal`, `GoalContribution`) | 5 | US01, US02, US03, US09b | `GoalListScreen.md` | [PRD](../requirements/US11-savings-goals.md) · [Plan](../plans/2026-12-01-US11-savings-goals.md) | `feature/US11-savings-goals` |
| 2 | **US22a** Ghi quá khứ ≤ 60 ngày, loại báo cáo & thu tháng sau | 2 | US01, US06, US07, US08 | `SplitCategoriesSheet.md` §1 | [PRD](../requirements/US22a-past-date-entry.md) · [Plan](../plans/2026-12-01-US22a-past-date-entry.md) | `feature/US22a-past-date-entry` |
| 3 | **US22b** Chia một giao dịch vào nhiều danh mục (`TransactionSplit`) | 3 | US04, US06, US22a | `SplitCategoriesSheet.md` §2–3 | [PRD](../requirements/US22b-split-categories.md) · [Plan](../plans/2026-12-01-US22b-split-categories.md) | `feature/US22b-split-categories` |
| 4 | **US24** Gắn nhãn `#tag`, tìm kiếm & lọc giao dịch | 3 | US01, US06, US08 | `TagPickerSheet.md` | [PRD](../requirements/US24-tags-search-filter.md) · [Plan](../plans/2026-12-01-US24-tags-search-filter.md) | `feature/US24-tags-search-filter` |

## 2. Lưu ý tích hợp & Backup

- Mọi story thêm bảng/cột mới đều tăng `PRAGMA user_version` thêm 1 và cập nhật `BackupPayload` + `upgradeBackupPayload()` (US10) để không làm đứt chuỗi sao lưu/khôi phục giữa các phiên bản.
- Giữ nguyên bài test hồi quy 3 thao tác ghi nhanh (`US01` AC8) sau khi thêm hàng chip phụ của `US22a`/`US22b`/`US24` trên `AddExpenseScreen`.
