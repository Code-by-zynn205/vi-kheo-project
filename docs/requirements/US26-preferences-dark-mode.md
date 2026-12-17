# PRD – US26: Tuỳ biến ứng dụng (giờ nhắc, chế độ ngân sách tháng & giao diện tối)

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Đã duyệt (đã triển khai & đối chiếu PR #31) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên, tôi muốn đổi giờ nhắc ghi chép phù hợp lịch học/làm thêm, chọn chế độ chỉ xem ngân sách tháng nếu không thích chia hạn mức từng ngày, và bật giao diện tối (Dark Mode) để đỡ mỏi mắt khi ghi chép buổi tối. |
| Nguồn | F12, F31 · `data-analysis.md` E04 (`reminderTime`, `budgetMode = DAILY_ALLOWANCE \| MONTHLY_ONLY`) · `US05` §6 · `SettingsScreen.md` §5 |
| Ưu tiên · Story Point · Sprint | Sprint 7 (R2.2b) · 3 SP |
| Màn hình | `docs/design/screens/SettingsScreen.md` (mở rộng mục `"Nhắc nhở"` và mục `"Hiển thị & Ngân sách"`) · `HomeScreen.md` (`DailyAllowanceCard`) |
| Phụ thuộc | US03, US05 (`reminderSchedule`, `scheduler`) |
| Dữ liệu | `data-analysis.md` E04 (`reminder_time` đã có, thêm `budget_mode TEXT DEFAULT 'DAILY_ALLOWANCE'`, `theme_mode TEXT DEFAULT 'SYSTEM'`) |

## 1. Bối cảnh

- **Giờ nhắc (`reminderTime`):** một số sinh viên đi làm thêm ca tối tới 22:00 hoặc đi ngủ sớm lúc 21:00 nên muốn chọn giờ nhắc phù hợp (`18:00`–`23:30`, bước 15 phút).
- **Chế độ ngân sách (`budgetMode`):** enum `BudgetMode` (`DAILY_ALLOWANCE`, `MONTHLY_ONLY`) đã được thiết kế sẵn trong `data-analysis.md` §7 cho người muốn nhìn thẳng `"Ngân sách tháng còn lại"` thay vì chia nhỏ từng ngày.
- **Giao diện tối (`themeMode`):** ý tưởng `F12` (`SYSTEM | LIGHT | DARK`) hỗ trợ ghi chép buổi tối lúc nhận thông báo 21:00 mà vẫn bảo đảm tỷ lệ tương phản chữ ≥ 4.5:1 trên nền tối (**bắt buộc bổ sung bộ token tối vào `.agents/skills/design-system/SKILL.md` §4.2 trước khi viết code** theo Quy tắc 7 `AGENTS.md`!).

## 2. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Đang bật nhắc ở `SettingsScreen` | Đổi giờ nhắc từ `21:00` sang `20:30` | Lưu `settings.reminderTime = '20:30'`, mô tả đổi thành `"Khoảng 20:30, chỉ nhắc khi hôm nay bạn chưa ghi khoản nào"`, gọi lại `syncReminders()` hẹn đúng 7 mốc `YYYY-MM-DDT20:30` | Unit test + QA auto | E04 · US05 |
| AC2 | Chọn chế độ ngân sách `"Chỉ xem ngân sách tháng"` (`MONTHLY_ONLY`) | Xem `HomeScreen` | `DailyAllowanceCard` đổi nhãn thành `"Ngân sách tháng còn lại"`, số Hero là `Quỹ tháng − Tổng chi cả tháng` (còn lại cả tháng thay vì hạn mức 1 ngày), vẫn giữ `ProgressBar` và màu trạng thái hợp lệ | Unit test + QA auto | E04 (`BudgetMode`) |
| AC3 | Đổi chế độ giao diện `Theo hệ thống | Sáng | Tối` | Lưu lựa chọn | Toàn bộ màn hình chuyển mượt sang bộ token `lightColors` / `darkColors` từ `ThemeContext` (0 mã hex cứng, tương phản chữ trạng thái ≥ 4.5:1), giữ lựa chọn sau khi tắt mở lại app | QA auto + điện thoại | F12 · `design-system` §4.2 |
| AC4 | Bổ sung bộ token màu tối vào `.agents/skills/design-system/SKILL.md` §4.2 | Chạy `scripts/sync-skills.sh --check` | 30/30 skill đồng bộ trước khi viết code UI | CLI verify | `AGENTS.md` §5 |

## 3. Ngoài phạm vi

- Tự chọn màu chủ đạo tuỳ thích ngoài bảng màu Ví Khéo; đa ngôn ngữ.
