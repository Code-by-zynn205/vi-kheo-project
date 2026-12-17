# Kế hoạch tổng thể – Sprint theo User Story

> **Giai đoạn:** 1 → 5 · **Skill:** scrum-sprint (mục 4.1) · **Trạng thái:** Đã hoàn tất 100% lớp R1 + R2 (28/28 User Story tới PR #32 + US27 & UI Redesign); lớp R3 chặn bởi ADR-06 & Q14 · **Phụ trách:** Trần Ninh Nhật Tân (SM), Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

File này trả lời 3 câu hỏi: **Sprint nào làm User Story nào, mỗi story đang ở bước nào, và ra lệnh cho AI thế nào**. **Đơn vị chia Sprint là User Story** (`scrum-sprint` mục 4.1): mỗi story đi hết chuỗi *Dữ liệu → Đặc tả màn hình → PRD → Spec + plan → Code + PR → Done*. Việc không thuộc story nào (khảo sát, ADR, báo cáo) là **việc hỗ trợ** và phải ghi nó mở khoá story nào.

Ngày, người phụ trách lấy từ `docs/discovery/07-roadmap.md` và `docs/skill-standard.md`. Hạn là đề xuất, SM chốt lại ở Sprint Planning. Story Point lấy từ Backlog `06-journey-features.md` mục 5.

---

## 1. Hiện trạng ngày 23/11/2026 (cuối Sprint 1)

| Giai đoạn | Đã có | Còn thiếu | Chặn User Story nào |
| :--- | :--- | :--- | :--- |
| 1 – Discovery | 8 file `docs/discovery/`, Backlog US01 – US08 | `docs/evidence/survey/` chưa có file trả lời; 2 tỷ lệ "lý do bỏ app" chưa kiểm lại; chưa có biên bản phỏng vấn | Mục "Bối cảnh" của mọi PRD (con số người dùng) |
| 2 – Design | 161 khung Figma, prototype 18 luồng, 14 đặc tả màn hình, `screen-inventory.md`, `prototype/home.html` | Mọi đặc tả ở `Đang làm – chờ UI/UX duyệt`; 8 câu D1 – D8 của `figma-gap-report.md` chưa chốt; test A3 chưa chạy | PRD của mọi story (cần đặc tả `Xong`); PRD US03 (cần A3) |
| 3 – Requirements | `data-analysis.md` (dữ liệu cho US01 – US08, mục 11), `po-decision-proposals.md` | Cột "Quyết định" Q1 – Q16 còn trống; **chưa có PRD nào** | US02 (Q2, Q3), US03 + US07 (Q1), US05 (Q5, Q8, Q16), US06 (Q6, Q7, Q15) |
| 4 – Code | — | Chưa có ADR, chưa có `technical-design.md` | Spec + plan của **mọi** story |

**Kết luận Sprint 1:** US01 đã xong bước Dữ liệu, đang ở bước Đặc tả màn hình; **chưa code được** (rủi ro R1 cũ đã xảy ra). Code US01 thành việc đầu tiên của Sprint 2.

### Cập nhật ngày 26/11/2026

| Việc | Kết quả | File |
| :--- | :--- | :--- |
| Nền tảng, lưu trữ | **React Native (Expo) + TypeScript, chỉ Android** · **SQLite trên máy** (`expo-sqlite`); Firebase / Supabase để R3 | ADR-01, ADR-02 `Đã chấp nhận` |
| Phát hành bản dùng thử | EAS Build ra APK, một khoá ký do EAS giữ | ADR-03 `Đề xuất` |
| Thiết kế kỹ thuật | Bản đầu: ngăn xếp, thư mục, bảng SQLite, lệnh | `technical-design.md` `Đang làm` |
| Rà logic nghiệp vụ R1 | TC11 sai ngày (đã sửa 01/11 → 02/11); 2 câu mới cho PO: **Q17** (`OUT_OF_BUDGET` hiện số nào), **Q18** (hạn mức 0 mà đã chi → `OVER`, thêm TC17) | `budget-logic` 4.4, `po-decision-proposals.md` |
| Story mới (chờ PO duyệt) | **US19** Thông tin dùng thử (đo A4, Sprint 2, 1 SP) · **US20** Quyền riêng tư và xoá dữ liệu (Sprint 3 nếu kịp, 2 SP); gắn 6 màn hình chưa có story | `06-journey-features.md` mục 4.1 |
| Skill | `budget-logic` 4.1 (`storage` trả Promise, xoá mềm), `tech-decision` 4.2 (A1 = Android), `frontend-ui` 4.1 (Đã chốt) | `.agents/skills/` |

**Còn chặn PRD Sprint 2:** PO chốt Q1, Q2, Q3, Q17, Q18, Q19 và duyệt US19 · cặp UI/UX duyệt đặc tả `HomeScreen`, `AddExpenseScreen`, `BudgetScreen`, `OnboardingBudgetScreen`, `SplashScreen`, `OnboardingScreen`, `TrialInfoScreen` · SM hỏi nhanh năng lực Developer (B1 của ADR-01).

---

## 2. Chuỗi việc của một User Story

Mỗi bước có skill và file đầu ra – bảng này cũng là câu trả lời khi được hỏi "bước này dùng skill nào". Bản đầy đủ skill → file → commit: `docs/present/skill-usage-map.md`.

| Bước | Việc | Skill | Đầu ra | Cổng (phải có trước) |
| :-: | :--- | :--- | :--- | :--- |
| 1 | Dữ liệu của story | `product-requirements` (4.1) | Dòng USxx trong `data-analysis.md` mục 11; BR, EC, ERR liên quan | Backlog đã duyệt |
| 2 | Đặc tả màn hình + Figma | `design-system` (4.4, 4.4a) | `docs/design/screens/<ScreenName>.md` `Xong`, frame Figma | Bước 1 |
| 3 | PRD | `product-requirements` (4.3) | `docs/requirements/USxx-<english-slug>.md` `Đã duyệt` | Bước 2 · câu hỏi PO của story đã chốt |
| 4 | Spec + plan | `frontend-ui`, `budget-logic`, `brainstorming`, `writing-plans` | `docs/plans/specs/…-USxx-…-design.md`, `docs/plans/…-USxx-…md` | Bước 3 · ADR-01, ADR-02 `Đã chấp nhận` + `technical-design.md` |
| 5 | Code + Pull Request | `frontend-ui`, `budget-logic`, `test-driven-development`, `requesting-code-review` | Code trong `src/`, PR | Bước 4 |
| 6 | Done | `verification-before-completion`, `scrum-sprint` | Mọi AC Đạt trên điện thoại thật, thẻ Trello Done | DoD `07-roadmap.md` |

## 2a. Hàng đợi code cho AI agent

**Agent code luôn làm theo bảng này, từ trên xuống, mỗi lần một dòng.** Số US là mã cố định, đặt theo lúc tạo story trong Backlog – **không phải thứ tự làm** (US07 tạo ngày 14/11, US19 ngày 26/11). Thứ tự dưới đây theo phụ thuộc dữ liệu (mục 5).

**Quy tắc cho agent:**
1. Lấy **dòng đầu tiên có Trạng thái khác `Done`**. Không nhảy cóc, không làm 2 dòng cùng lúc.
2. Kiểm **mọi cổng** của dòng đó bằng cách mở đúng file ghi trong cột. Thiếu một cổng → **dừng**, báo cổng nào thiếu và ai phụ trách; không code, không tự sửa cổng.
3. Đủ cổng → đọc các file ở cột "Đọc trước", tạo nhánh ở cột "Nhánh". **Story đã có plan** (cột "Plan" trong `docs/requirements/README.md`) → đọc spec + plan, soát lại theo PRD đã duyệt (PRD đổi sau ngày plan thì sửa plan trước), rồi `executing-plans`. Chưa có plan → `brainstorming` → `writing-plans` theo `AGENTS.md` mục 3. Xong → `verify-change` → mở Pull Request.
4. Đổi Trạng thái của dòng: `Đang làm` khi bắt đầu, `Chờ review` khi mở PR, `Done` khi merge và đạt Definition of Done (`07-roadmap.md` mục 3).

**Cổng chung của mọi dòng:** ADR-01, ADR-02 `Đã chấp nhận` · `docs/architecture/technical-design.md` có · dòng trước đó `Done` hoặc ít nhất các story ở cột "Phụ thuộc" đã `Done`.

| # | Story | Phụ thuộc | Cổng riêng (phải đạt) | Đọc trước | Nhánh | Trạng thái |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | US01 Ghi khoản chi – **task đầu: dựng khung dự án** (`technical-design.md` mục 4) | — | PRD `US01-add-expense.md` `Đã duyệt` · `AddExpenseScreen`, `HomeScreen`, `SplashScreen` `Xong` | PRD US01 · 3 đặc tả · `technical-design.md` · `budget-logic` 4.1, 4.4 · `design-system` 4.2, 4.3 | `feature/US01-add-expense` | Done |
| 2 | US02 Ngân sách tháng | US01 | PRD `US02-monthly-budget.md` `Đã duyệt` · `BudgetScreen`, `OnboardingBudgetScreen` `Xong` | PRD US02 · 2 đặc tả · `budget-logic` 4.1, 4.2 | `feature/US02-monthly-budget` | Done |
| 3 | US03 Hôm nay còn được tiêu | US01, US02 | PRD `US03-daily-allowance.md` `Đã duyệt` · `HomeScreen`, `OnboardingScreen` `Xong` · kết quả A3 đã ghi | PRD US03 · 2 đặc tả · `budget-logic` 4.2, 4.4 (TDD) | `feature/US03-daily-allowance` | Done |
| 4 | US19 Thông tin dùng thử | US01 | US19 có trong Backlog (PO duyệt) · PRD `US19-trial-info.md` `Đã duyệt` · `TrialInfoScreen`, `SettingsScreen` (khung) `Xong` | PRD US19 · 2 đặc tả | `feature/US19-trial-info` | Done |
| 5 | US07 Ghi khoản thu – **cắt nếu 01/12 dòng 1 – 3 chưa Done** | US01, US03 | PRD `US07-add-income.md` `Đã duyệt` · `AddExpenseScreen` `Xong` | PRD US07 · đặc tả · `budget-logic` 4.2 (TC7) | `feature/US07-add-income` | Done (PR #11) |
| — | **Bản dùng thử (ADR-03):** cấu hình `eas.json` & `app.json` xong (PR #11); chờ xuất APK bản cuối (sau PR #32) & thử cài đè trên máy thật | Dòng 1 – 5 | ADR-03 `Đã chấp nhận` | ADR-03 · `technical-design.md` mục 4, 5 | — | Chờ xuất APK cuối |
| 6 | **Sprint 3** · US05 Nhắc ghi chép 21:00 | US01, US19 | ADR-04 · PRD US05 · `SettingsScreen` (nhắc nhở) `Xong` | PRD US05 · đặc tả · ADR-04 | `feature/US05-evening-reminder` | Done (PR #14) |
| 7 | **Sprint 3** · US06 Sửa / xoá giao dịch | US01, US03 | PRD US06 · `EditTransactionSheet` `Xong` | PRD US06 · đặc tả · `budget-logic` 4.1, 4.4 (TC16) | `feature/US06-edit-delete-transaction` | Done (PR #15) |
| 8 | **Sprint 3** · US04 Báo cáo theo danh mục | US01 | PRD US04 · `ReportScreen` `Xong` · `DonutChart` | PRD US04 · đặc tả · `budget-logic` 4.3 | `feature/US04-category-report` | Done (PR #16) |
| 9 | **Sprint 4 (R1.5)** · US20 Quyền riêng tư, giới thiệu & xoá toàn bộ dữ liệu | US01, US19, US05 | PRD `US20-privacy-data.md` · `PrivacyScreen`, `AboutScreen`, `DeleteAllDataScreen` | PRD US20 · 3 đặc tả · BR-129 | `feature/US20-privacy-data` | Done (PR #17) |
| 10 | **Sprint 4 (R1.5)** · US08 Xem lịch sử theo ngày | US01, US06 | PRD `US08-daily-history.md` · `HistoryScreen` | PRD US08 · đặc tả · `EditTransactionSheet` | `feature/US08-daily-history` | Done (PR #18) |
| 11 | **Sprint 4 (R1.5)** · US21 Hoàn thiện biên R1 (Q17, Q18/TC17, `NewMonth`) & dọn xoá mềm 30 ngày (`BR-91`) | US02, US03, US06 | PRD `US21-r1-polish-purge.md` · `HomeScreen` | PRD US21 · `po-decision-proposals.md` Q17, Q18 · BR-91 | `feature/US21-US16-r1-polish-streak` | Done (PR #19) |
| 12 | **Sprint 4 (R2.1)** · US16 Chuỗi ngày ghi chép liên tục (Streak) | US01, US19 | PRD `US16-logging-streak.md` · `HomeScreen` (Streak) | PRD US16 · BR-125 · `listEntryDates` | `feature/US21-US16-r1-polish-streak` | Done (PR #19) |
| 13 | **Sprint 4 (R2.1)** · US10 Sao lưu & khôi phục dữ liệu (JSON/CSV) | US01, US02, US19 | ADR-05 · PRD `US10-backup-restore.md` · `BackupScreen` | PRD US10 · ADR-05 · BR-92, BR-93, BR-128, EC-23 | `feature/US10-backup-restore` | Done (PR #21) |
| 14 | **Sprint 5 (R2.1)** · US09a Quy tắc giao dịch định kỳ & xác nhận phát sinh | US01, US05 | PRD `US09a-recurring-rules.md` · `RecurringListScreen` | PRD US09a · E10, E11 · BR-50 – BR-55, BR-122 | `feature/US09-recurring-reserve` | Done (PR #23) |
| 15 | **Sprint 5 (R2.1)** · US09b Dành sẵn khoản cố định trong hạn mức ngày | US02, US03, US09a | PRD `US09b-reserve-fixed-costs.md` · Q9 | PRD US09b · BR-25 · công thức 10.2 | `feature/US09-recurring-reserve` | Done (PR #23) |
| 16 | **Sprint 5 (R2.1)** · US25 Báo cáo nâng cao (chi tiết danh mục, chọn kỳ quá khứ, thu–chi) | US04, US06, US07 | PRD `US25-advanced-reports.md` · `ReportCategoryDetailScreen` | PRD US25 · đặc tả · `ReportScreen` | `feature/US25-advanced-reports` | Done (PR #20) |
| 17 | **Sprint 6 (R2.2)** · US11 Mục tiêu tiết kiệm | US01, US02, US03, US09b | Đặc tả `GoalListScreen.md` · PRD US11 | PRD US11 · E12, E13 · BR-60 – BR-63, BR-124 | `feature/US11-savings-goals` | Done (PR #24) |
| 18 | **Sprint 6 (R2.2)** · US22a Ghi giao dịch quá khứ (≤ 60 ngày) & loại khỏi báo cáo | US01, US06, US07, US08 | Đặc tả `SplitCategoriesSheet.md` · PRD US22a · Q12 | PRD US22a · BR-12, BR-16 | `feature/US22-past-date-splits` | Done (PR #26) |
| 19 | **Sprint 6 (R2.2)** · US22b Chia một giao dịch vào nhiều danh mục | US01, US04, US06, US22a | Đặc tả `SplitCategoriesSheet.md` · PRD US22b | PRD US22b · E07 · BR-14 | `feature/US22-past-date-splits` | Done (PR #26) |
| 20 | **Sprint 6 (R2.2)** · US24 Gắn nhãn (`#tag`), tìm kiếm & lọc giao dịch | US08, US01, US06 | Đặc tả `TagPickerSheet.md` · PRD US24 | PRD US24 · E08 · `HistoryScreen` | `feature/US24-tags-search-filter` | Done (PR #22) |
| 21 | **Sprint 7 (R2.2b)** · US23 Danh mục tự tạo (2 cấp), gộp danh mục & danh mục thu | US01, US04, US07, US22b | Đặc tả `CategoryManageScreen.md` · PRD US23 | PRD US23 · E03 R2 · BR-40 – BR-43, EC-22 | `feature/US23-US14-categories-budgets` | Done (PR #28) |
| 22 | **Sprint 7 (R2.2b)** · US14 Hạn mức chi theo từng danh mục | US02, US04, US23, US25 | Đặc tả `CategoryBudgetScreen.md` · PRD US14 | PRD US14 · E09 · BR-26, BR-27 | `feature/US23-US14-categories-budgets` | Done (PR #28) |
| 23 | **Sprint 7 (R2.2b)** · US26 Tuỳ biến giờ nhắc, chế độ ngân sách tháng & Dark Mode | US05, US03 | Token màu tối trong `design-system` · PRD US26 | PRD US26 · E04 (`reminderTime`, `budgetMode`) | `feature/US26-preferences-dark-mode` | Done (PR #31) |
| 24 | **Sprint 8a (R2.3)** · US15 Chia tiền nhóm phòng trọ & gợi ý thanh toán | US01, US03 | Đặc tả `SplitGroupListScreen.md` · PRD US15 · Q11 | PRD US15 · E16 – E18 · BR-80 – BR-84, EC-19 | `feature/US15-split-group-expenses` | Done (PR #25) |
| 25 | **Sprint 8a (R2.3)** · US12 Vay mượn bạn bè & nhắc đến hạn | US01, US05 | Kiểm chứng PV (N5) · Đặc tả `DebtListScreen.md` · PRD US12 · Q10 | PRD US12 · E14, E15 · BR-70 – BR-75, BR-123 | `feature/US12-friend-debts` | Done (PR #27) |
| 26 | **Sprint 8b (R2.3)** · US13a Đa ví (tiền mặt, ngân hàng, ví điện tử) & số dư | US01, US02, US03 | Kiểm chứng PV · Đặc tả `WalletListScreen.md` · PRD US13a | PRD US13a · E06 · BR-24, BR-34, BR-35, EC-18 | `feature/US13-multi-wallets-transfers` | Done (PR #32) |
| 27 | **Sprint 8b (R2.3)** · US13b Chuyển tiền giữa ví & đối chiếu số dư (`ADJUSTMENT`) | US13a | Đặc tả `WalletListScreen.md` · PRD US13b | PRD US13b · BR-15, BR-30 – BR-33, BR-36, EC-17 | `feature/US13-multi-wallets-transfers` | Done (PR #32) |
| 27a | **Sprint 8c (R2.4)** · US27 Khôi phục nhanh từ Onboarding & Nhắc sao lưu định kỳ | US03, US10 | Đặc tả `OnboardingScreen.md`, `BackupScreen.md`, `HomeScreen.md` · PRD US27 | PRD US27 · ADR-02, ADR-05 · BR-92, BR-93, BR-128 | `feature/US27-backup-onboarding-reminder` | Done (`efaa1b4`) |
| 28 | **Sprint 9 (R3)** · US17a Đăng nhập không mật khẩu, thiết bị & `ConsentRecord` | ADR-06, Q14 | ADR-06 `Đã chấp nhận` · Q14 chốt · Đặc tả M16 · PRD US17a | `data-analysis.md` E20, E21, E31 · BR-105 | `feature/US17a-auth-devices` | Chưa có ADR-06 & PRD |
| 29 | **Sprint 9 (R3)** · US17b Đồng bộ offline-first (`serverVersion`) & xung đột | US17a | ADR-06 · Đặc tả M16 · PRD US17b | `data-analysis.md` E23 · BR-100 – BR-104, EC-24, EC-25 | `feature/US17b-offline-sync` | Chưa có ADR-06 & PRD |
| 30 | **Sprint 10 (R3)** · US17c Sổ chi tiêu chia sẻ (`OWNER/EDITOR/VIEWER`) | US17b | Đặc tả M16 · PRD US17c | `data-analysis.md` E22 · EC-26 | `feature/US17c-shared-books` | Chưa có PRD & Plan |
| 31 | **Sprint 10 (R3)** · US17d Yêu cầu xuất / xoá tài khoản & dữ liệu cá nhân | US17a, Q14 | Q14 chốt pháp lý · Đặc tả M16 · PRD US17d | `data-analysis.md` E32 · BR-116, EC-27 | `feature/US17d-account-deletion` | Chưa có PRD & Plan |
| 32 | **Sprint 10 (R3)** · US18a Web Admin: đăng nhập 2FA, RBAC & `AuditLog` | ADR-06 | ADR-06 · Đặc tả M17 · PRD US18a | `data-analysis.md` E24, E25 · BR-112 | `feature/US18a-admin-auth-audit` | Chưa có PRD & Plan |
| 33 | **Sprint 11 (R3)** · US18b Web Admin: Dashboard chỉ số gộp & Hộp thư góp ý | US18a, US17b | Đặc tả M17 · PRD US18b | `data-analysis.md` E29, E30 · BR-110, BR-115, BR-130 | `feature/US18b-admin-metrics-feedback` | Chưa có PRD & Plan |
| 34 | **Sprint 11 (R3)** · US18c Web Admin: Thông báo, `AppConfig` & Danh mục hệ thống | US18a | Đặc tả M17 · PRD US18c | `data-analysis.md` E26 – E28 · BR-113, BR-114 | `feature/US18c-admin-content-config` | Chưa có PRD & Plan |
| 35 | **Sprint 11 (R3)** · US18d Web Admin: Hỗ trợ tài khoản & xử lý `DataRequest` | US18a, US17d | Đặc tả M17 · PRD US18d | `data-analysis.md` E20, E25, E32 · BR-111, BR-116 | `feature/US18d-admin-support-requests` | Chưa có PRD & Plan |

Hai người có thể chạy song song hai dòng **không phụ thuộc nhau** (ví dụ dòng 2 và dòng 4 cùng chỉ cần US01) – mỗi người một nhánh, ghi tên vào cột Trạng thái.

---

## 3. Sprint 2 (24/11 – 03/12): ghi chi, ngân sách, con số hôm nay – bản dùng thử

**Sprint Goal:** sinh viên cài bản dùng thử trên điện thoại thật, ghi được khoản chi/thu, đặt ngân sách và thấy "Hôm nay còn được tiêu" – trước 03/12.

### 3.1 User Story (việc chính)

| Story | SP | Dữ liệu | Đặc tả màn hình | PRD duyệt | Spec + plan | Code + PR | Người code · review |
| :--- | :-: | :--- | :--- | :--- | :--- | :--- | :--- |
| **US01** Ghi khoản chi (kèm dựng khung dự án, `SplashScreen`) | 3 | Xong | `HomeScreen`, `AddExpenseScreen`, `SplashScreen` – 27/11 | 27/11 | 28/11 | 30/11 | Phát, Nghĩa (giao diện); Bình Minh, Tiến (lưu trữ) · Vy, Hưng |
| **US02** Ngân sách tháng | 2 | Xong | `BudgetScreen`, `OnboardingBudgetScreen` – 27/11 (sau Q2, Q3) | 28/11 | 28/11 | 01/12 | Nghĩa · Phát |
| **US03** Hôm nay còn được tiêu (kèm `OnboardingScreen`) | 3 | Xong | `HomeScreen`, `OnboardingScreen` – 27/11 (sau A3) | 28/11 (sau Q1, Q17, Q18) | 29/11 | 01/12 | Bình Minh, Tiến (công thức, TDD) · Nghĩa |
| **US19** Thông tin dùng thử *(chờ PO duyệt)* | 1 | Cần bổ sung (E05 `firstOpenDate`, BR-126) | `TrialInfoScreen` – 27/11 | 28/11 | 29/11 | 02/12 | Thương, Kiệt (cùng 1 người cặp giao diện) · Hưng |
| **US07** Ghi khoản thu | 1 | Xong | `AddExpenseScreen` chế độ Thu – 27/11 (sau Q1) | 28/11 | 29/11 | 02/12 | Phát · Hưng |

**Story Point cam kết:** 10. Bản dùng thử (B1) đóng gói 03/12.

**Đường cắt (01/12):** bản dùng thử **bắt buộc** có US01, US02, US03, US19 – thiếu ghi chép hoặc thiếu màn đo thì tuần dùng thử không đo được A4. Ngày 01/12 US01 – US03 chưa xong thì **cắt US07** sang đầu Sprint 3, phát kèm bản cập nhật.

**Chuẩn bị cho Sprint 3 (chỉ tài liệu, không code):**

| Story | Đặc tả màn hình | PRD duyệt |
| :--- | :--- | :--- |
| **US04** Báo cáo theo danh mục | `ReportScreen` + `DonutChart` vào `design-system` 4.3 – 01/12 | 03/12 |
| **US06** Sửa/xoá giao dịch | `EditTransactionSheet` – 01/12 (sau Q6, Q7, Q15) | 03/12 |
| **US05** Nhắc 21:00 | `SettingsScreen` – 01/12 (sau Q5, Q8, Q16, ADR-04) | 03/12 |
| **US08** Xem lịch sử (nếu kịp) | `HistoryScreen` – 03/12 | 04/12 |
| **US20** Quyền riêng tư, xoá dữ liệu (nếu kịp, chờ PO duyệt) | `PrivacyScreen`, `AboutScreen`, `DeleteAllDataScreen` – 03/12 | 04/12 |

### 3.2 Việc hỗ trợ (mở khoá User Story)

| Mã | Việc | Skill | Đầu ra | Mở khoá | Phụ trách | Hạn |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| P1 | PO điền cột "Quyết định" Q1 – Q19 (Q6 đã chốt ở ADR-02) và D2, D4, D7, D8; duyệt US19, US20; cập nhật `data-analysis.md` mục 8, 13 | `product-requirements` (4.2), `product-discovery` | `po-decision-proposals.md`, `data-analysis.md`, `06-journey-features.md` | US02, US03, US07, US19 bước 3; US05, US06 bước 2 | Hoan (PO), PA | **27/11** (trễ từ 24/11) |
| S1 | Cặp UI/UX duyệt đặc tả, đặt `Xong` | `design-system` (4.4a) | `docs/design/screens/*.md` | Bước 3 của US01, US02, US03, US07 | Vy, Hưng | 24/11 |
| S3 | Test A3 với 5 SV bằng `home.html` / prototype Figma | `user-research` | `docs/evidence/prototype-tests/A3-<yyyy-mm-dd>.md`, `05-vision.md` (A3) | US03 bước 3 | Thương, Kiệt | 25/11 |
| K1 – K4 | Hỏi năng lực 8 Developer → ADR-01 nền tảng → ADR-02 lưu trữ (tiêu chí từ `data-analysis.md` mục 11) → `technical-design.md` | `tech-decision` | `docs/architecture/ADR-01-app-platform.md`, `ADR-02-local-storage.md`, `technical-design.md` | Bước 4 của **mọi** story | Phát, Nghĩa, Bình Minh, Tiến | ADR-01, ADR-02 **Xong 26/11**; `technical-design.md` bản đầu 26/11, duyệt 27/11; K1 (hỏi nhanh) **chưa làm** |
| D1, D2 | Đưa file khảo sát lên repo, đếm lại 2 tỷ lệ | `user-research` | `docs/evidence/survey/`, `00-research-log.md` | Mục "Bối cảnh" của PRD | Thương, Kiệt | 26/11 |
| K5 | Chọn cách phát hành bản dùng thử | `tech-decision` | `ADR-03-trial-distribution.md` (`Đề xuất` 26/11: EAS Build APK) | B1, D5 | Phát, Nghĩa | Duyệt 27/11; build và thử cài đè trước 01/12 |
| K6 | Chọn cách làm thông báo 21:00 | `tech-decision` | `ADR-04-reminder-notifications.md` (`Đề xuất` 26/11: lịch cuộn 7 ngày) | US05 bước 2 | Phát, Nghĩa | Duyệt trước 01/12; đo giờ nhắc trên 2 máy trước 04/12 |
| D5 | Tuyển 20 SV **dùng Android** (tối thiểu 5), hướng dẫn cài APK 3 bước (`technical-design.md` mục 5) | `user-research` | `docs/evidence/trial/recruitment.md` (không ghi tên, SĐT) | Dùng thử 04/12 | Thương, Kiệt | 01/12 |
| B1 | Đóng gói bản dùng thử | `frontend-ui` | Bản build + mục 5 `technical-design.md` | Dùng thử 04/12 | Phát, Nghĩa | 03/12 |
| T1 | Sprint 1 Review, Sprint 2 Planning | `scrum-sprint` (4.2) | `docs/sprints/sprint-1-review.md`, `sprint-2-planning.md` | — | Tân (SM) | 24/11 |

---

## 4. Sprint 3 (04/12 – 12/12): báo cáo, sửa/xoá, nhắc nhở – dùng thử, demo

**Sprint Goal:** sinh viên xem được tiền đi đâu, sửa được khoản nhập nhầm, được nhắc ghi mỗi tối; nhóm có kết quả dùng thử 7 ngày để demo trước 13/12.

### 4.1 User Story (việc chính)

| Story | SP | Dữ liệu | Đặc tả màn hình | PRD duyệt | Spec + plan | Code + PR | Người code · review |
| :--- | :-: | :--- | :--- | :--- | :--- | :--- | :--- |
| **US05** Nhắc 21:00 | 3 | Xong (chờ Q5, Q8, Q16; ADR-04) | Sprint 2 | Sprint 2 (03/12) | 04/12 | 06/12 | Phát, Nghĩa · Bình Minh |
| **US06** Sửa/xoá giao dịch | 3 | Xong (Q6 đã chốt; chờ Q7, Q15) | Sprint 2 | Sprint 2 (03/12) | 04/12 | 07/12 | Bình Minh, Tiến · Nghĩa |
| **US04** Báo cáo theo danh mục | 5 | Xong | Sprint 2 | Sprint 2 (03/12) | 05/12 | 09/12 | Phát, Nghĩa · Vy, Hưng |
| **US20** Quyền riêng tư, xoá dữ liệu (nếu kịp, chờ PO duyệt) | 2 | Xong (BR-129) | 03/12 | 04/12 | 06/12 | 10/12 | Thương, Kiệt · Vy |
| **US08** Xem lịch sử (nếu kịp) | 2 | Xong | 03/12 | 04/12 | 05/12 | 10/12 | Tiến · Phát |

**Story Point cam kết:** 11 (15 nếu làm US20, US08). **Thứ tự đề xuất 26/11:** US05 trước để nhắc nhở có tác dụng ngay trong tuần dùng thử (`05-vision.md`, A4), rồi US06 (người dùng thử cần sửa khoản nhập nhầm), rồi US04. 11/12 – 12/12 dành cho demo, không nhận story mới.

### 4.2 Việc hỗ trợ

| Mã | Việc | Skill | Đầu ra | Mở khoá | Phụ trách | Hạn |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| D6 | Chạy dùng thử 7 ngày, ghi ngày cập nhật bản build | `user-research` | `docs/evidence/trial/` | A4 | Thương, Kiệt | 04/12 – 10/12 |
| D7 | Tổng hợp kết quả A4 | `user-research` | `00-research-log.md`, `05-vision.md` (A4) | T2 | Thương, Kiệt | 11/12 |
| T2 | Kịch bản demo, báo cáo tổng kết, dàn ý slide, bản đồ skill | `demo-present` | `docs/present/demo-script.md`, `final-report.md`, `skill-usage-map.md` | Demo 13/12 | Tân (SM) + mỗi cặp | 12/12 |
| T3 | Sprint 2 Review, Sprint 3 Planning / Review | `scrum-sprint` (4.2) | `docs/sprints/sprint-2-review.md`, `sprint-3-*.md` | — | Tân (SM) | 04/12, 12/12 |

---

## 4a. Lộ trình Mở rộng sau MVP (Sprint 4 – Sprint 11)

Cập nhật ngày 01/12/2026: phủ toàn bộ 161 khung Figma (`M0`–`M17`) và 32 thực thể dữ liệu (`E01`–`E32`), giữ mỗi Sprint ở mức 8–13 SP (phù hợp tốc độ nhóm) và mỗi User Story ≤ 5 SP.

| Sprint | Lớp | Mục tiêu Sprint (Sprint Goal) | User Story | Tổng SP | Trạng thái tài liệu | Kế hoạch chi tiết |
| :-: | :-: | :--- | :--- | :-: | :--- | :--- |
| **Sprint 4** | R1.5 + R2.1 | Khép kín 100% lớp R1 (riêng tư, xoá dữ liệu, lịch sử, biên Q17/Q18/BR-91), thêm sao lưu chống mất dữ liệu (EC-10) và chuỗi ngày giữ thói quen (Streak) | `US20` (2), `US08` (2), `US21` (2), `US16` (2), `US10` (5) | **13** | Đủ đặc tả, ADR-05, PRD & Plan | [sprint-4-planning.md](../sprints/sprint-4-planning.md) |
| **Sprint 5** | R2.1 | Giải quyết triệt để điểm đau "hụt tiền trọ cuối tháng" bằng khoản định kỳ + dành sẵn (công thức 10.2) và mở rộng báo cáo đa kỳ/chi tiết danh mục | `US09a` (5), `US09b` (3), `US25` (5) | **13** | Đủ đặc tả, PRD & Plan | [sprint-5-planning.md](../sprints/sprint-5-planning.md) |
| **Sprint 6** | R2.2 | Chiều sâu quản lý cá nhân: mục tiêu tiết kiệm (Persona Minh G2), ghi bù quá khứ & chia hoá đơn, gắn nhãn & tìm kiếm giao dịch | `US11` (5), `US22a` (2), `US22b` (3), `US24` (3) | **13** | Đủ đặc tả, PRD & Plan | [sprint-6-planning.md](../sprints/sprint-6-planning.md) |
| **Sprint 7** | R2.2b | Cá nhân hoá hoàn chỉnh: danh mục tự tạo 2 cấp & danh mục thu, hạn mức theo danh mục, đổi giờ nhắc, chế độ `MONTHLY_ONLY` và Dark Mode | `US23` (5), `US14` (5), `US26` (3) | **13** | Đủ đặc tả, PRD & Plan (cần thêm Dark tokens vào skill trước US26) | [sprint-7-planning.md](../sprints/sprint-7-planning.md) |
| **Sprint 8a** | R2.3 | Tài chính xã hội cho sinh viên ở trọ chung: chia tiền nhóm + gợi ý thanh toán, theo dõi vay mượn bạn bè | `US15` (5), `US12` (5) | **10** | Đủ đặc tả, PRD & Plan (xác nhận PV N5 trước US12) | [sprint-8-planning.md](../sprints/sprint-8-planning.md) |
| **Sprint 8b** | R2.3 | Đa ví (tiền mặt, ngân hàng, ví điện tử), chuyển tiền giữa ví và đối chiếu số dư thực tế (`ADJUSTMENT`) | `US13a` (5), `US13b` (3) | **8** | Đủ đặc tả, PRD & Plan (xác nhận PV trước US13a) | [sprint-8-planning.md](../sprints/sprint-8-planning.md) |
| **Sprint 9** | R3 | Tài khoản không mật khẩu, quản lý thiết bị & đồng bộ offline-first (`serverVersion`) | `US17a` (5), `US17b` (5) | **10** | Chặn bởi **ADR-06** (Backend/Sync) & **Q14** (Pháp lý VN) | [sprint-6-to-11-roadmap.md](../sprints/sprint-6-to-11-roadmap.md) |
| **Sprint 10** | R3 | Sổ chia sẻ phân quyền, yêu cầu xoá tài khoản & nền tảng Web Admin (2FA, RBAC, `AuditLog`) | `US17c` (5), `US17d` (3), `US18a` (5) | **13** | Chặn bởi Sprint 9 + **Q14** | [sprint-6-to-11-roadmap.md](../sprints/sprint-6-to-11-roadmap.md) |
| **Sprint 11** | R3 | Vận hành sản phẩm: Dashboard chỉ số gộp (≥ 10 thiết bị), Góp ý, Thông báo/Feature Flag & xử lý `DataRequest` | `US18b` (5), `US18c` (5), `US18d` (5) | **15** | Chặn bởi Sprint 10 | [sprint-6-to-11-roadmap.md](../sprints/sprint-6-to-11-roadmap.md) |

---

## 5. Thứ tự User Story và lý do

| Thứ tự | Story | Sprint | Phụ thuộc | Vì sao đứng ở đây |
| :-: | :--- | :--- | :--- | :--- |
| 1 | US01 Ghi khoản chi | 2 | ADR-01, ADR-02 | Tạo `Transaction` (E01) và lớp lưu trữ mà mọi story sau dùng (`data-analysis.md` mục 11: US01 là story đầu tiên **tạo** E01; US07 tạo E01 loại `INCOME` trên cùng lớp lưu trữ) |
| 2 | US02 Ngân sách tháng | 2 | US01 | Tạo E02; không có ngân sách thì không tính được hạn mức ngày |
| 3 | US03 Hôm nay còn được tiêu | 2 | US01, US02, A3 | Chỉ **đọc** E01 + E02; cách hiển thị phụ thuộc kết quả A3 |
| 3a | US19 Thông tin dùng thử *(đề xuất 26/11)* | 2 | US01 | Đọc E05 `firstOpenDate` và E01; phải có trong bản dùng thử để đo A4 |
| 4 | US07 Ghi khoản thu | 2 | US01, US03 | Dùng lại màn hình nhập của US01, cộng vào công thức của US03 (BR-21) |
| — | Bản dùng thử | 2 (03/12) | US01, US02, US03, US07 | Dùng thử 7 ngày phải bắt đầu 04/12 |
| 5 | US05 Nhắc 21:00 | 3 | ADR-04 | Should; **đổi lên trước 26/11** để nhắc có tác dụng trong tuần dùng thử (A4); ghi E04, chỉ đọc E01 – ít phụ thuộc story khác |
| 6 | US06 Sửa/xoá giao dịch | 3 | US01, US03 (TC16) | Should; người dùng thử cần sửa khoản nhập nhầm; phải có US03 để kiểm hạn mức tính lại (EC-04) |
| 7 | US04 Báo cáo theo danh mục | 3 | US01, `DonutChart` | Must nhưng không ảnh hưởng A4 – làm sau 2 story dùng trong tuần dùng thử |
| 8 | US20 Quyền riêng tư, xoá dữ liệu *(đề xuất 26/11)* | 3 – nếu kịp | US01 | Could; xoá toàn bộ cần transaction (BR-129, ADR-02) |
| 9 | US08 Xem lịch sử | 3 – nếu kịp | US01 | Should, chỉ đọc E01, E03 |

---

## 6. Rủi ro lịch

| Mã | Rủi ro | Dấu hiệu | Cách xử lý (PO/SM quyết) |
| :--- | :--- | :--- | :--- |
| R1 | ADR-01, ADR-02 trễ → không story nào vào được bước 4 | 25/11 chưa có ADR `Đã chấp nhận` | **Đã xảy ra, đã xử lý 26/11**: ADR-01, ADR-02 chấp nhận; còn `technical-design.md` duyệt 27/11 |
| R2 | PO chưa chốt Q1 – Q16 → PRD US02, US03, US07 trễ | 24/11 cột "Quyết định" còn trống | PRD viết trước với phương án đề xuất, ghi vào "Câu hỏi mở"; PO duyệt PRD là duyệt luôn câu trả lời |
| R3 | Không tìm lại được file khảo sát gốc | D1 trễ | Ghi `Cần bổ sung` cạnh 6 con số khảo sát; không dùng 2 tỷ lệ chưa kiểm lại trong PRD và slide |
| R4 | A3 không đạt (< 4/5 hiểu) | Kết quả S3 | Sửa nhãn/cách hiển thị trong `HomeScreen.md` trước khi viết PRD US03 |
| R5 | Bản dùng thử trễ 03/12 | US03 chưa xong ngày 01/12 | Theo đường cắt mục 3.1: giữ US01, US02, US03, US19, cắt US07; ghi ngày cập nhật |
| R6 | Cập nhật bản dùng thử làm mất dữ liệu người dùng thử | Bản build khác khoá ký, hoặc đổi bảng SQLite không có migration | Một tài khoản Expo, một khoá ký (ADR-03); thử cài đè trước mỗi lần phát; mỗi thay đổi bảng có migration (`technical-design.md` mục 3) |

---

## 7. Lệnh cho AI agent theo bước của User Story

Dán vào Codex / Antigravity / Claude Code. Thân commit của kết quả ghi `Skill: <tên>` và `Agent: <tên>` (`CONTRIBUTING.md` mục 2).

**Bước 1 – Cập nhật dữ liệu khi PO chốt quyết định**
```
Dùng skill product-requirements mục 4.1, 4.2. PO đã chốt: <dán các quyết định Qx>.
Cập nhật docs/requirements/po-decision-proposals.md (cột Quyết định), docs/requirements/data-analysis.md
(cột Trạng thái của BR liên quan, mục 13) và AC trong docs/discovery/06-journey-features.md.
Liệt kê chỗ cần sửa trong skill budget-logic (chưa sửa skill – mở Pull Request riêng).
```

**Bước 2 – Đặc tả màn hình**
```
Dùng skill design-system mục 4.4a. Hoàn thiện docs/design/screens/<ScreenName>.md cho US<xx>:
điền mọi chỗ "Cần bổ sung", đủ trạng thái theo docs/design/screen-inventory.md, mỗi EC-xx và ERR_… của US<xx>
trong docs/requirements/data-analysis.md có trạng thái thể hiện. Chữ trên màn hình đúng nguyên văn. Chỉ dùng component mục 4.3.
```

**Bước 3 – PRD**
```
Dùng skill product-requirements mục 4.3. Viết PRD cho US<xx> từ docs/discovery/06-journey-features.md,
docs/requirements/data-analysis.md (dòng US<xx> mục 11, BR mục 8, ERR mục 12, EC mục 14)
và docs/design/screens/<ScreenName>.md. Trạng thái "Chờ duyệt". Thêm dòng vào docs/requirements/README.md.
Điều gì chưa rõ thì ghi vào mục "Câu hỏi mở", không tự đoán.
```

**Bước 4–6 – Code story kế tiếp (dùng lại cho mọi story)**
```
Dùng skill frontend-ui. Mở docs/plans/00-master-plan.md mục 2a, lấy dòng đầu tiên có Trạng thái khác "Done".
Kiểm từng cổng của dòng đó bằng cách mở đúng file; thiếu cổng nào thì DỪNG và báo, không code.
Đủ cổng: tạo nhánh ở cột "Nhánh", đọc các file ở cột "Đọc trước". Đã có plan trong docs/plans/ (cột "Plan" của
docs/requirements/README.md) → soát plan với PRD đã duyệt rồi executing-plans; chưa có → brainstorming → writing-plans
(phần đầu plan và Global Constraints theo AGENTS.md mục 3) → executing-plans. Xong → verify-change, mở Pull Request.
Cập nhật cột Trạng thái của dòng đó và cột "Plan" trong docs/requirements/README.md.
```

**Bước 4 – Spec và plan (chưa code)**
```
Dùng skill frontend-ui. Làm brainstorming rồi writing-plans cho US<xx> theo PRD docs/requirements/US<xx>-<english-slug>.md
và docs/architecture/technical-design.md. Phần đầu plan và Global Constraints theo AGENTS.md mục 3.
Chỉ viết spec và plan, KHÔNG viết code. Cập nhật cột "Plan" trong docs/requirements/README.md.
```

**Việc hỗ trợ – ADR (K2, K3, K5, K6)**
```
Dùng skill tech-decision. Viết docs/architecture/ADR-<xx>-<english-slug>.md cho câu hỏi "<câu hỏi>".
Năng lực nhóm: <dán kết quả hỏi nhanh>. Tiêu chí lưu trữ lấy từ docs/requirements/data-analysis.md mục 11.
Mọi khẳng định kỹ thuật phải có link tài liệu chính thức và ngày đọc; không có thì ghi "Cần kiểm chứng". Trạng thái "Đề xuất".
```

**Việc hỗ trợ – Thiết kế kỹ thuật (K4)**
```
Dùng skill tech-decision. ADR-01 và ADR-02 đã chấp nhận. Viết docs/architecture/technical-design.md
theo mẫu, dẫn tới budget-logic mục 4.1 và docs/requirements/data-analysis.md mục 4 cho dữ liệu, không định nghĩa lại kiểu dữ liệu.
```

**Việc hỗ trợ – Khảo sát (D1, D2)**
```
Dùng skill user-research. Đọc docs/evidence/survey/responses.csv và questions.md.
Tạo docs/evidence/survey/summary.md theo mẫu survey-summary.md, ghi tử số/mẫu số mọi tỷ lệ.
Đối chiếu với bảng "Kết quả khảo sát S1" trong docs/discovery/00-research-log.md và liệt kê chỗ lệch.
Chưa sửa file discovery – chỉ báo cáo chỗ lệch.
```

**Việc hỗ trợ – Báo cáo Sprint (T1, T3)**
```
Dùng skill scrum-sprint mục 4.2. Viết docs/sprints/sprint-<N>-review.md từ git log từ <ngày> đến <ngày>
và danh sách thẻ Trello tôi dán dưới đây. Bảng "Skill đã dùng" lấy từ dòng **Skill:** của các file và git log --grep "Skill:".
Việc không có bằng chứng ghi "Cần bổ sung". Cập nhật trạng thái từng User Story trong docs/plans/00-master-plan.md.
```

---

## 8. Cập nhật file này

- SM cập nhật bảng User Story của Sprint sau mỗi Sprint Planning và Sprint Review; `sprint-N-planning.md` chép bảng đó.
- Bước xong: thay hạn bằng `Xong` và đường dẫn file đầu ra.
- Thêm việc hỗ trợ: chọn mã tiếp theo, bắt buộc ghi cột "Mở khoá".
