# PRD – US22a: Ghi giao dịch quá khứ (≤ 60 ngày), loại khỏi báo cáo & khoản thu tháng sau

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Đã duyệt (đã triển khai & đối chiếu PR #26) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên, tôi muốn ghi bù khoản chi/thu quên ghi trong 60 ngày gần nhất, đánh dấu khoản không tính vào báo cáo danh mục, hoặc chọn khoản thu nhận cuối tháng để tính vào quỹ tháng sau, mà màn hình nhập nhanh mặc định vẫn chỉ cần ≤ 3 thao tác. |
| Nguồn | F27 · `data-analysis.md` E01 (R2), BR-12, BR-16, Q1 phương án B, Q12 · `ERR_DATE_FUTURE`, `ERR_DATE_TOO_OLD` · Figma M2+ |
| Ưu tiên · Story Point · Sprint | Sprint 6 (R2.2) · 2 SP |
| Màn hình | `docs/design/screens/SplitCategoriesSheet.md` (§1 mở rộng `AddExpenseScreen` M2+) · `EditTransactionSheet.md` |
| Phụ thuộc | US01, US06, US07, US08 (`CalendarSheet`) |
| Dữ liệu | `data-analysis.md` E01 (`date`, `excludeFromReport`, `budgetMonth` đề xuất cho Q1 PA B); BR-04, BR-12, BR-16; `ERR_DATE_FUTURE`, `ERR_DATE_TOO_OLD` |

## 1. Bối cảnh

Sau 1–2 tuần dùng app, tình huống hay gặp nhất là quên ghi một khoản hôm qua hoặc nhận tiền nhà gửi ngày 28/11 để tiêu cho tháng 12 (`po-decision-proposals.md` Q1 phương án B). `US22a` bổ sung các tuỳ chọn này ở hàng chip phụ dưới `NoteInput` để **không tăng số thao tác mặc định** (HMW1 vẫn ≤ 3 thao tác).

## 2. Luồng thao tác chính

1. Mở `AddExpenseScreen`: chip ngày mặc định là `"Hôm nay"` — nếu không chạm thì lưu y hệt US01/US07.
2. Bấm chip `"Hôm nay"` → mở `CalendarSheet` giới hạn chọn từ `today - 60 ngày` đến `today`:
   - Ngày > `today`: vô hiệu, nếu nhập lỗi trả `ERR_DATE_FUTURE` (`"Không ghi khoản cho ngày tương lai"`).
   - Ngày < `today - 60 ngày`: vô hiệu, báo `ERR_DATE_TOO_OLD` (`"Chỉ ghi được trong 60 ngày gần nhất"`).
3. Ở chế độ `Chi`: công tắc gọn `"Không tính vào báo cáo"` (`excludeFromReport = true`) → khoản vẫn trừ vào hạn mức ngày (vì tiền đã tiêu thật – `BR-16`), nhưng bị bỏ qua trong `reportByCategory` (`US04`, `US25`).
4. Ở chế độ `Thu`: công tắc gọn `"Tính vào quỹ tháng sau"` → lưu `budgetMonth = nextMonth(date)` (nếu không bật thì `budgetMonth = null`, dùng `monthOf(date)` như mặc định R1); khi tính `computeDailyAllowance` và `computeMonthUsage`, khoản thu thuộc quỹ của `budgetMonth ?? monthOf(date)`.

## 3. Dữ liệu

| Thực thể | Đọc / Ghi | Trường mới (Migration R2) | Quy tắc |
| :--- | :--- | :--- | :--- |
| E01 `Transaction` | C R U | `exclude_from_report INTEGER NOT NULL DEFAULT 0`, `budget_month TEXT` (nullable `YYYY-MM`, chỉ dùng cho `INCOME`) | BR-12, BR-16, Q1 PA B |

## 4. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Hôm nay `2026-11-20` | Chọn ngày `2026-11-18` rồi lưu khoản chi `40.000đ` | Bản ghi lưu `date = '2026-11-18'`; không nằm trong danh sách hôm nay (`20/11`), nhưng **giảm** hạn mức ngày `20/11` (vì tăng `spentBeforeToday`) và hiện trong `HistoryScreen` ngày `18/11` | Unit test + QA auto | BR-12, BR-04 |
| AC2 | Hôm nay `2026-11-20` | Kiểm tra ngày `2026-11-21` và ngày `2026-09-20` (61 ngày trước) | Trả lỗi `ERR_DATE_FUTURE` (`"Không ghi khoản cho ngày tương lai"`) và `ERR_DATE_TOO_OLD` (`"Chỉ ghi được trong 60 ngày gần nhất"`); ngày đúng 60 ngày trước (`2026-09-21`) hợp lệ | Unit test + QA auto | BR-12, Q12 |
| AC3 | Khoản chi `500.000đ` bật `excludeFromReport = true` | Tính `computeDailyAllowance` và `reportByCategory` | Hạn mức ngày **có trừ** `500.000đ` (`BR-16`), nhưng `reportByCategory` **không cộng** khoản này vào tổng hay danh mục | Unit test + QA auto | BR-16 |
| AC4 | Ngày `2026-11-28`, ghi khoản thu `2.500.000đ` bật `"Tính vào quỹ tháng sau"` | Tính hạn mức ngày `2026-11-29` và `2026-12-01` | Lưu `date = '2026-11-28'`, `budgetMonth = '2026-12'`; **không** làm tăng hạn mức tháng 11, **có** cộng vào quỹ tháng 12 | Unit test + QA auto | Q1 PA B |
| AC5 | Không chạm vào chip phụ nào | Ghi khoản chi như US01 | Đúng 3 thao tác, `date = today`, `excludeFromReport = false`, `budgetMonth = null` | QA auto + điện thoại | HMW1 |

## 5. Test case

| # | Dữ liệu | Kết quả mong đợi | AC |
| :-: | :--- | :--- | :-: |
| PD1 | `validateEntryDate('2026-11-21', '2026-11-20')` | `ERR_DATE_FUTURE` | AC2 |
| PD2 | `validateEntryDate('2026-09-20', '2026-11-20')` vs `'2026-09-21'` | `ERR_DATE_TOO_OLD` vs `OK` | AC2 |
| PD3 | `reportByCategory` có 1 khoản `excludeFromReport = true` | Bỏ qua khoản đó; `computeDailyAllowance` vẫn trừ | AC3 |
| PD4 | Thu ngày `28/11` với `budgetMonth = '2026-12'` | Tháng 11 không đổi, tháng 12 tăng `2.500.000đ` | AC4 |

## 6. Ngoài phạm vi

- Chia một giao dịch thành nhiều danh mục (thuộc `US22b`), chọn ví (`US13a`).

## 7. Skill áp dụng khi code

`tech-decision` (§6), `budget-logic` (§4.1–4.3, §6), `frontend-ui` (§4.3, §6), `design-system` (§4.3, §6), `product-requirements` (§6).

## 8. Câu hỏi mở

Không có (Q12 đã chốt 60 ngày; Q1 PA B chỉ là công tắc tuỳ chọn ở chế độ Thu, mặc định tắt nên giữ nguyên hành vi US07).

## 9. Lịch sử thay đổi

| Ngày | Thay đổi | Người sửa |
| :--- | :--- | :--- |
| 01/12/2026 | Tạo PRD `US22a` từ `data-analysis.md` BR-12/BR-16 & Figma M2+ | Coordinator & PR Lead (Antigravity) |
