# Sprint 7 Planning – Cá nhân hoá hoàn chỉnh: Danh mục tự tạo, Hạn mức danh mục & Dark Mode (R2.2b)

> **Giai đoạn:** 3, 4 · **Skill:** scrum-sprint (mục 4.2) · **Trạng thái:** Sẵn sàng thực thi sau Sprint 6 · **Phụ trách:** Coordinator & PR Lead, Trần Ninh Nhật Tân (SM) · **Cập nhật:** 01/12/2026

**Sprint Goal:** Cho phép sinh viên tự tuỳ biến danh mục chi/thu 2 cấp (và gộp danh mục an toàn), kiểm soát chi tiêu theo hạn mức từng danh mục (`CARRY_LEFTOVER`), và tuỳ chỉnh giờ nhắc / chế độ ngân sách / giao diện tối.

**Cổng đầu vào:** Sprint 6 (`US22b`, `US24`) và Sprint 5 (`US25`) `Done`.

## 1. Danh sách User Story trong Sprint 7 (13 SP)

| Thứ tự | Story | SP | Phụ thuộc | Đặc tả màn hình | PRD & Plan | Nhánh |
| :-: | :--- | :-: | :--- | :--- | :--- | :--- |
| 1 | **US23** Danh mục tự tạo 2 cấp, ẩn/gộp (hoàn tác 24h) & danh mục thu | 5 | US01, US04, US07, US22b | `CategoryManageScreen.md` | [PRD](../requirements/US23-custom-categories.md) · [Plan](../plans/2026-12-01-US23-custom-categories.md) | `feature/US23-custom-categories` |
| 2 | **US14** Hạn mức chi theo từng danh mục (`CARRY_LEFTOVER`) | 5 | US02, US04, US23, US25 | `CategoryBudgetScreen.md` | [PRD](../requirements/US14-category-budgets.md) · [Plan](../plans/2026-12-01-US14-category-budgets.md) | `feature/US14-category-budgets` |
| 3 | **US26** Đổi giờ nhắc, chế độ `MONTHLY_ONLY` & Dark Mode | 3 | US03, US05 | `SettingsScreen.md`, `HomeScreen.md` | [PRD](../requirements/US26-preferences-dark-mode.md) · [Plan](../plans/2026-12-01-US26-preferences-dark-mode.md) | `feature/US26-preferences-dark-mode` |

## 2. Lưu ý kiến trúc

- `US23` phải hoàn thành **trước** `US14` để `category_budgets` kế thừa bảng `categories` SQLite và cơ chế gộp danh mục `EC-22`.
- `US26` bắt buộc cập nhật bộ token màu tối vào `.agents/skills/design-system/SKILL.md` §4.2 và đồng bộ `scripts/sync-skills.sh` trước khi triển khai UI.
