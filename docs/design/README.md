# Thiết kế (giai đoạn 2 – Design System & Prototype)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4 – 4.6) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt đủ 25 đặc tả & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng · **Cập nhật:** 05/12/2026

Thiết kế làm trên **Figma**; repo giữ token và đặc tả để AI agent đọc (`AGENTS.md` quy tắc 6, `design-system` mục 4.4 – 4.6).

**File Figma của nhóm:** [Ví Khéo](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o) – file key `r3QiOYkP7orX9dNyDEDmvl`. Link frame từng màn hình ghi ở dòng "Figma" trong đặc tả.

**Danh mục màn hình – 161 khung, phủ cả 3 lớp dữ liệu:** [screen-inventory.md](screen-inventory.md) – 4 đợt, 18 luồng prototype, phân công 10 thành viên. **Đợt 1 – 4 xong (161/161 khung), prototype đủ 18 luồng** – đợt 1: hàng `Onboarding – states` và 5 màn mới ở hàng `SettingsScreen – states`; đợt 2 (R2, nhãn "Sau MVP"): hàng `R2 · M8 Ví & chuyển tiền`, `R2 · M2+ Ghi chi nâng cao`, `R2 · M9 Định kỳ & dành sẵn`, `R2 · M14 Hạn mức danh mục`; đợt 3: `R2 · M10 Mục tiêu tiết kiệm`, `R2 · M11 Vay mượn bạn bè`, `R2 · M12 Chia tiền nhóm`, `R2 · M13 Danh mục tự tạo`, `R2 · M15 Nhãn, chuỗi ngày, sao lưu`; đợt 4 (R3, nhãn "R3 · Sau MVP"): `R3 · M16 Tài khoản & đồng bộ` (10 khung app), `R3 · M17 Trang quản trị (web)` (16 khung 1440 x 900).

**Trang trong file:** `00 Cover` (bảng trạng thái) · `Demo UI` · `Prototype` · `_Archive / …` (bản demo cũ).

**UI & Prototype trên Figma:** trang [`Demo UI`](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=102-2) và trang [`Prototype`](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=112-2259) – 90 khung, 88 điểm bấm, **18 luồng P1 – P18** theo `screen-inventory.md` mục 4 (P1 – P9 là R1, P10 – P16 là R2, P17 – P18 là R3). Mở bằng nút Present trong Figma. Số liệu là minh hoạ. Cặp UI/UX đã duyệt và đối chiếu với bản code thực tế (PR #7 – #28).

**Đối chiếu Figma với đặc tả & code thực tế (05/12/2026):** [figma-gap-report.md](figma-gap-report.md) – đã chốt toàn bộ D1 – D8 và A1 – A21.

**Kế hoạch dựng file Figma hoàn chỉnh** (cấu trúc trang, Variables, component, khung trạng thái, prototype, lịch): [figma-plan.md](figma-plan.md).

| Phần | Vị trí | Skill |
| :--- | :--- | :--- |
| Bố cục, hình ảnh, prototype bấm thử | File Figma: trang `00 Cover`, `Demo UI`, `Prototype` | `design-system` |
| Token, component, nguyên tắc | `.agents/skills/design-system/SKILL.md` | `design-system` |
| Đặc tả từng màn hình (25 file) | `screens/<ScreenName>.md` (mẫu `.agents/skills/design-system/templates/screen-spec.md`) | `design-system` |
| Prototype HTML để test với sinh viên | `prototype/<english-name>.html` | `design-system` |

## 1. Màn hình MVP & R1.5 (14 đặc tả – đã triển khai xong 100%)

Các màn hình gốc của R1 cũng đã được cập nhật liên kết chéo với toàn bộ mở rộng R2 đã gộp vào `main` (PR #7 – #28):

| # | Đặc tả màn hình | User Story liên quan | Sprint · PR | Trạng thái |
| :-: | :--- | :--- | :--- | :--- |
| 1 | [SplashScreen](screens/SplashScreen.md) | US01, US03 | Sprint 2 · PR #7, #10 | Xong (05/12) |
| 2 | [OnboardingScreen](screens/OnboardingScreen.md) | US03 | Sprint 2 · PR #10 | Xong (05/12) |
| 3 | [OnboardingBudgetScreen](screens/OnboardingBudgetScreen.md) | US02, US03 | Sprint 2 · PR #9, #10 | Xong (05/12) |
| 4 | [HomeScreen](screens/HomeScreen.md) | US01, US02, US03, US19, US07, US05, US06, US08, US21, US16, US09a, US09b, US22b, US23 *(chờ US26)* | Sprint 2 – 7 · PR #7 – #11, #14, #15, #18, #19, #23, #26, #28 | Xong (05/12) |
| 5 | [AddExpenseScreen](screens/AddExpenseScreen.md) | US01, US07, US05, US24, US22a, US22b, US23 | Sprint 2 – 7 · PR #7, #11, #14, #22, #26, #28 | Xong (05/12) |
| 6 | [BudgetScreen](screens/BudgetScreen.md) | US02, US09b, US11, lối vào US09a, US14, US23 | Sprint 2 – 7 · PR #9, #23, #24, #28 | Xong (05/12) |
| 7 | [TrialInfoScreen](screens/TrialInfoScreen.md) | US19 | Sprint 2 · PR #8 | Xong (05/12) |
| 8 | [SettingsScreen](screens/SettingsScreen.md) | US19, US05, US20, US10, US15, US12 *(chờ US26)* | Sprint 2 – 8a · PR #8, #14, #17, #21, #25, #27 | Xong (05/12) |
| 9 | [EditTransactionSheet](screens/EditTransactionSheet.md) | US06, US08, US25, US24, US22a, US22b, US23 | Sprint 3 – 7 · PR #15, #18, #20, #22, #26, #28 | Xong (05/12) |
| 10 | [ReportScreen](screens/ReportScreen.md) | US04, US25, US22a, US22b, US23, US14 | Sprint 3 – 7 · PR #16, #20, #26, #28 | Xong (05/12) |
| 11 | [HistoryScreen](screens/HistoryScreen.md) | US08, US06, US24, US22a, US23 | Sprint 4 – 7 · PR #18, #22, #26, #28 | Xong (05/12) |
| 12 | [AboutScreen](screens/AboutScreen.md) | US20 | Sprint 4 · PR #17 | Xong (05/12) |
| 13 | [PrivacyScreen](screens/PrivacyScreen.md) | US20 | Sprint 4 · PR #17 | Xong (05/12) |
| 14 | [DeleteAllDataScreen](screens/DeleteAllDataScreen.md) | US20 | Sprint 4 · PR #17 | Xong (05/12) |

## 2. Màn hình Mở rộng R2 (11 đặc tả: 10 đã triển khai + 1 chờ triển khai US13a/US13b)

Mỗi đặc tả nhóm R2 bao phủ cả các màn hình/sheet đồng hành trong `src/screens/` và `src/components/`:

| # | Đặc tả màn hình (kèm màn đồng hành trong `src/`) | User Story | Sprint · PR | Trạng thái |
| :-: | :--- | :--- | :--- | :--- |
| 15 | [BackupScreen](screens/BackupScreen.md) | US10 | Sprint 4 · PR #21 | Xong (05/12) |
| 16 | [RecurringListScreen](screens/RecurringListScreen.md) *(kèm `RecurringFormScreen`, `ConfirmRecurringSheet`)* | US09a, US09b | Sprint 5 · PR #23 | Xong (05/12) |
| 17 | [ReportCategoryDetailScreen](screens/ReportCategoryDetailScreen.md) *(mở rộng cùng `ReportScreen`)* | US25, US06, US22b, US23, US14 | Sprint 5 · PR #20, #26, #28 | Xong (05/12) |
| 18 | [GoalListScreen](screens/GoalListScreen.md) *(kèm `GoalFormScreen`, `GoalDetailScreen`, `ContributeSheet`)* | US11 | Sprint 6 · PR #24 | Xong (05/12) |
| 19 | [SplitCategoriesSheet](screens/SplitCategoriesSheet.md) *(mở rộng `AddExpenseScreen`, `EditTransactionSheet`)* | US22a, US22b, US23 | Sprint 6 · PR #26, #28 | Xong (05/12) |
| 20 | [TagPickerSheet](screens/TagPickerSheet.md) *(kèm tìm kiếm & lọc trên `HistoryScreen`)* | US24 | Sprint 6 · PR #22 | Xong (05/12) |
| 21 | [CategoryManageScreen](screens/CategoryManageScreen.md) *(kèm `CategoryFormScreen`, `CategoryHideDialog`, `CategoryMergeDialog`)* | US23 | Sprint 7 · PR #28 | Xong (05/12) |
| 22 | [CategoryBudgetScreen](screens/CategoryBudgetScreen.md) *(kèm `CategoryBudgetSheet`)* | US14, US23, US25, US22b | Sprint 7 · PR #28 | Xong (05/12) |
| 23 | [SplitGroupListScreen](screens/SplitGroupListScreen.md) *(kèm `SplitGroupFormScreen`, `SplitGroupDetailScreen`, `SettleUpScreen`, `SharedExpenseSheet`, `SettlementSheet`)* | US15 | Sprint 8a · PR #25 | Xong (05/12) |
| 24 | [DebtListScreen](screens/DebtListScreen.md) *(kèm `DebtFormScreen`, `DebtDetailScreen`, `DebtPaymentSheet`, `DebtForgiveDialog`)* | US12 | Sprint 8a · PR #27 | Xong (05/12) |
| 25 | [WalletListScreen](screens/WalletListScreen.md) *(nhóm M8 đa ví, chuyển tiền & đối chiếu số dư)* | US13a, US13b | Sprint 8b · chờ triển khai | Xong đặc tả (05/12) – chờ triển khai US13a/US13b |

## 3. Prototype tĩnh

| Prototype | Dùng để | Trạng thái |
| :--- | :--- | :--- |
| [prototype/home.html](prototype/home.html) | Test giả định A3 – hướng dẫn: [a3-test-guide.md](../evidence/prototype-tests/a3-test-guide.md). Đổi trạng thái bằng `#warning`, `#over`, `#out`, `#nobudget`, `#empty` | Xong prototype |
