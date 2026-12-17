# PRD – US21: Hoàn thiện biên R1 (Q17, Q18, NewMonth) và dọn dữ liệu xoá mềm 30 ngày

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Đã duyệt (đã triển khai & đối chiếu PR #19) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên, tôi muốn thấy rõ số tiền đã vượt khi hết ngân sách tháng, thấy ngay gợi ý ngân sách tháng trước khi sang tháng mới, và các khoản đã xoá quá 30 ngày tự được dọn sạch, để con số luôn chính xác và app gọn nhẹ. |
| Nguồn | F26 · `po-decision-proposals.md` (Q17, Q18/TC17) · `data-analysis.md` (BR-91) · `screen-inventory.md` (`HomeScreen / NewMonth`) · `figma-gap-report.md` (A1, A4) |
| Ưu tiên · Story Point · Sprint | Should · 2 · Sprint 4 (R1.5) |
| Màn hình | `docs/design/screens/HomeScreen.md` (`OUT_OF_BUDGET`, `NewMonth`), `BudgetScreen.md` |
| Phụ thuộc | US02, US03, US06 |
| Dữ liệu | `data-analysis.md` E01, E02; BR-22, BR-91; TC5, TC17; Q17, Q18 |

## 1. Bối cảnh

Sau khi hoàn thành MVP lõi (Sprint 2–3), còn 4 điểm biên đã được chỉ ra trong tài liệu phân tích và thiết kế nhưng chưa khép kín ở R1:
1. **Q17 (`OUT_OF_BUDGET`):** hiện tại chỉ ghi "Đã dùng hết ngân sách tháng", người dùng không biết mình đã vượt tổng ngân sách tháng bao nhiêu tiền (và số tăng thêm ra sao khi tiếp tục chi).
2. **Q18 (`TC17`):** khi hạn mức hôm nay = `0đ` (ví dụ quỹ còn `10.000đ` chia 29 ngày) mà hôm nay đã chi `20.000đ`, quy tắc cũ trả `WARNING` thay vì `OVER` ("Đã vượt 20.000đ").
3. **`HomeScreen / NewMonth`:** khi sang tháng mới chưa đặt ngân sách nhưng tháng trước có ngân sách, thẻ `NO_BUDGET` trên `HomeScreen` nên hiện thêm dòng gợi ý *"Tháng trước bạn đặt <số tiền>"* để nhắc người dùng đặt lại ngay.
4. **Dọn hẳn bản ghi xoá mềm sau 30 ngày (`BR-91`):** đã cắt khỏi `US06` §6 — cần chạy dọn tự động lúc khởi chạy app để bảng `transactions` không phình vô hạn.

## 2. Luồng thao tác chính

1. Khi app khởi động (`useAppBootstrap`), chạy `purgeDeletedTransactions(cutoffIso)` xoá vật lý các bản ghi `deleted_at IS NOT NULL AND deleted_at < (now - 30 ngày)` (`BR-91`).
2. Trên `HomeScreen`, khi trạng thái là `OUT_OF_BUDGET`: số Hero vẫn là `0đ` màu `--color-danger-text`, dòng phụ hiện `"Đã vượt ngân sách tháng <số tiền>"` với `<số tiền> = −(Quỹ còn lại đầu ngày) + Tổng chi hôm nay` (nếu = 0 thì hiện `"Đã dùng hết ngân sách tháng"`).
3. Khi hạn mức hôm nay = `0đ` và `spentToday > 0` → trạng thái là `OVER`, số Hero hiện `−<spentToday>` màu `--color-danger-text`, dòng phụ `"Đã vượt <spentToday>"` (`TC17`).
4. Khi `NO_BUDGET` và tháng trước có ngân sách → `DailyAllowanceCard` hiện thêm dòng gợi ý `"Tháng trước bạn đặt <số tiền>"` bên trên nút `"Đặt ngân sách tháng"`.

## 3. Dữ liệu

| Thực thể | Đọc / Ghi | Trường dùng | Theo |
| :--- | :--- | :--- | :--- |
| E01 `Transaction` | R D | Xoá vật lý các dòng `deleted_at < cutoffIso` (30 ngày) | BR-91 |
| E02 `MonthlyBudget` | R | Đọc ngân sách tháng trước (`getPreviousBudget`) cho trạng thái `NewMonth` trên Home | BR-22 |

## 4. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | **TC5 (Q17):** ngân sách `3.000.000đ`, ngày `25/11`, đã chi trước hôm nay `3.100.000đ`, chi hôm nay `30.000đ` | Tính `computeDailyAllowance` & xem `HomeScreen` | `status: 'OUT_OF_BUDGET'`, `overBy: 130_000`; Hero hiện `0đ`, dòng phụ `"Đã vượt ngân sách tháng 130.000đ"` (nếu `overBy === 0` giữ `"Đã dùng hết ngân sách tháng"`) | Unit test + QA auto | Q17 · TC5 |
| AC2 | **TC17 (Q18):** ngân sách `3.000.000đ`, ngày `02/11`, chi trước hôm nay `2.990.000đ`, chi hôm nay `20.000đ` | Tính `computeDailyAllowance` & xem `HomeScreen` | `dayLimit: 0`, `remainingToday: -20_000`, `status: 'OVER'`, `overBy: 20_000`; Hero `−20.000đ`, dòng phụ `"Đã vượt 20.000đ"`. Khi `spentToday === 0` vẫn là `WARNING` | Unit test + QA auto | Q18 · TC17 |
| AC3 | Tháng `2026-11` có ngân sách `3.000.000đ`, sang `2026-12` chưa có ngân sách | Mở `HomeScreen` | `DailyAllowanceCard` (`NO_BUDGET`) hiện `"Tháng trước bạn đặt 3.000.000đ"` + nút `"Đặt ngân sách tháng"` | QA auto + điện thoại | `HomeScreen / NewMonth` · BR-22 |
| AC4 | Có 2 bản ghi đã xoá mềm: 1 bản xoá 31 ngày trước, 1 bản xoá 5 ngày trước, và 1 bản đang hoạt động | Gọi `purgeDeletedTransactions(now)` lúc khởi động app | Bản xoá 31 ngày trước bị xoá vật lý khỏi SQLite; bản xoá 5 ngày trước và bản hoạt động vẫn còn nguyên | Unit test (`sql.js`) | BR-91 |
| AC5 | Cập nhật quy tắc Q17, Q18, TC17 trong `.agents/skills/budget-logic/SKILL.md` | Chạy `bash scripts/sync-skills.sh --check` | 30/30 skill đồng bộ (cả `.agents/skills/` và `.claude/skills/`) | CLI verify | `AGENTS.md` mục 5 |

## 5. Test case

| # | Dữ liệu | Kết quả mong đợi | AC |
| :-: | :--- | :--- | :-: |
| TC5+ | Ngân sách 3.000.000, ngày 25/11, chi trước 3.100.000, chi hôm nay 30.000 | `OUT_OF_BUDGET`, `overBy = 130_000` | AC1 |
| TC17 | Ngân sách 3.000.000, ngày 02/11, chi trước 2.990.000, chi hôm nay 20.000 | `OVER`, `dayLimit = 0`, `remainingToday = -20_000`, `overBy = 20_000` | AC2 |
| P1 | `deletedAt = now - 30 ngày - 1 giây` vs `now - 29 ngày` | Chỉ xoá bản > 30 ngày | AC4 |

## 6. Ngoài phạm vi

- Thùng rác "Đã xoá gần đây" để khôi phục khoản đã xoá sau 8 giây (`US06` §6).
- Dọn dữ liệu theo cơ chế đồng bộ R3 (sẽ xử lý ở `US17b` – Sprint 9).

## 7. Skill áp dụng khi code

| Skill | Mục | Dùng cho |
| :--- | :--- | :--- |
| `budget-logic` | 4.2, 4.4, 6 | Cập nhật Q17, Q18 + TC17 trong skill & `src/logic/dailyAllowance.ts` |
| `frontend-ui` | 4, 6 | Cập nhật `DailyAllowanceCard` & `useTodayTransactions` (`previousBudget`) |
| `writing-skills` | — | Đồng bộ `.agents/skills/budget-logic` sang `.claude/skills/` |

## 8. Câu hỏi mở

Không còn (Q17, Q18 đã chốt theo đề xuất ngày 01/12/2026).

## 9. Lịch sử thay đổi

| Ngày | Thay đổi | Người sửa | Đã báo người code |
| :--- | :--- | :--- | :--- |
| 01/12/2026 | Tạo PRD đóng toàn bộ lỗ hổng biên R1 | Coordinator & PR Lead (Antigravity) | — |
