# PRD – US09a: Quy tắc giao dịch định kỳ và xác nhận phát sinh

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Đã duyệt (đã triển khai & đối chiếu PR #23) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên ở trọ, tôi muốn khai báo quy tắc khoản định kỳ (tiền trọ, điện nước, gói cước, lương làm thêm) và xác nhận khi tới hạn, để không phải gõ lại mỗi tháng và không quên đóng tiền. |
| Nguồn | F16 · HMW2 · P6 · `data-analysis.md` E10, E11 · BR-50 – BR-55, BR-122 · EC-14 – EC-16 |
| Ưu tiên · Story Point · Sprint | Could → Sprint 5 (R2.1) · 5 SP |
| Màn hình | `docs/design/screens/RecurringListScreen.md` (`RecurringListScreen`, `RecurringFormScreen`, `HomeScreen / PendingRecurring`, `ConfirmRecurringSheet`) |
| Phụ thuộc | US01 (SQLite), US05 (kênh thông báo cục bộ ADR-04 cho nhắc 20:00 – BR-122) |
| Dữ liệu | `data-analysis.md` E01 (`recurringOccurrenceId`, `source`), E10 (`RecurringRule`), E11 (`RecurringOccurrence`); BR-50 – BR-55, BR-122, BR-127; EC-14 – EC-16 |

## 1. Bối cảnh

Sinh viên ở trọ luôn có các khoản lặp lại hằng tháng như tiền phòng, điện nước, tiền mạng, gói 4G, học phí phụ đạo hoặc tiền nhà gửi / lương làm thêm. `US09a` tạo lớp quy tắc định kỳ (`E10`) và lần phát sinh (`E11`) an toàn (chống sinh trùng qua khoá duy nhất `(ruleId, dueDate)`), làm nền cho tính năng dành sẵn tiền trọ vào hạn mức ngày ở `US09b`.

## 2. Luồng thao tác chính

1. Mở `RecurringListScreen` từ `BudgetScreen` hoặc `SettingsScreen` → bấm `"+ Thêm"` → `RecurringFormScreen`.
2. Chọn `Chi | Thu`, nhập số tiền (có tuỳ chọn sửa số khi xác nhận cho tiền điện/nước), danh mục (nếu Chi), ghi chú, chu kỳ (`DAILY`, `WEEKLY`, `BIWEEKLY`, `MONTHLY`, `YEARLY`), ngày trong tháng (`1`–`31`), bật/tắt `isFixedCost`, chọn chế độ ghi (`CONFIRM` mặc định / `AUTO`), chọn nhắc trước hạn `0`–`7` ngày → bấm `"Lưu khoản định kỳ"`.
3. Mỗi khi mở app (`useAppBootstrap`), engine chạy bù mọi lần phát sinh từ `nextDueDate` đến hôm nay (tối đa 31 lần/quy tắc – `BR-51`, `EC-15`), bảo đảm cặp `(ruleId, dueDate)` duy nhất (`BR-52`):
   - `CONFIRM`: tạo `RecurringOccurrence` trạng thái `PENDING`.
   - `AUTO`: tạo `RecurringOccurrence` trạng thái `POSTED` cùng 1 `Transaction` tương ứng trong một giao dịch nguyên tử (`withTransactionAsync`).
4. Khi có ≥ 1 lần phát sinh `PENDING`: `HomeScreen` hiện thẻ `"Có <n> khoản định kỳ cần xác nhận"` → mở `ConfirmRecurringSheet` → người dùng sửa số tiền nếu cần rồi bấm `"Xác nhận ghi"` (`POSTED` + tạo `Transaction`) hoặc `"Bỏ qua kỳ này"` (`SKIPPED`).
5. Nếu người dùng xoá giao dịch đã sinh từ định kỳ (qua `US06`) → lần phát sinh tương ứng tự quay về `PENDING` (`EC-16`, mục 9.2 `data-analysis.md`).

## 3. Dữ liệu

| Thực thể | Đọc / Ghi | Trường dùng | Theo |
| :--- | :--- | :--- | :--- |
| E10 `RecurringRule` | C R U | `id`, `type`, `amount`, `amountIsEstimate`, `categoryId`, `note`, `frequency`, `interval`, `startDate`, `endDate`, `maxOccurrences`, `dayOfMonth`, `postingMode`, `remindDaysBefore`, `isFixedCost`, `nextDueDate`, `status` | `data-analysis.md` E10 |
| E11 `RecurringOccurrence` | C R U | `id`, `ruleId`, `dueDate` (`UNIQUE(rule_id, due_date)`), `expectedAmount`, `status`, `transactionId` | `data-analysis.md` E11 · BR-52 |
| E01 `Transaction` | C R U | Bổ sung cột R2: `source` (mặc định `'MANUAL'`), `recurring_occurrence_id` (nullable) | `data-analysis.md` E01 |

## 4. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Ở `RecurringFormScreen` | Tạo quy tắc `MONTHLY`, `dayOfMonth = 31`, `startDate = 2026-01-31` | Hiện chú thích `"Tháng ngắn hơn sẽ tự dùng ngày cuối tháng"`; sinh các kỳ `2026-01-31`, `2026-02-28`, `2026-03-31`, `2026-04-30` (năm nhuận `2028-02-29`) | Unit test + QA auto | BR-50, EC-14 |
| AC2 | Quy tắc `DAILY` không mở app 60 ngày | Mở app trở lại | Chỉ sinh tối đa **31 lần** gần nhất; các kỳ cũ hơn bị bỏ qua (không làm tràn DB/UI) | Unit test | BR-51, EC-15 |
| AC3 | Mở app nhiều lần trong cùng ngày | Chạy engine sinh định kỳ lặp lại | Không sinh trùng nhờ ràng buộc duy nhất `(ruleId, dueDate)` | Unit test (`sql.js`) | BR-52 |
| AC4 | Quy tắc chế độ `CONFIRM` tới hạn | Mở `HomeScreen` → bấm `"Xem"` → sửa số tiền điện `250.000` → `280.000` → bấm `"Xác nhận ghi"` | Tạo giao dịch `280.000đ` (`source = 'RECURRING'`, `date = dueDate` hoặc hôm nay theo quy tắc) và chuyển occurrence sang `POSTED` trong `withTransactionAsync`; chọn `"Bỏ qua kỳ này"` thì chuyển `SKIPPED` | Unit test + QA auto | BR-53 |
| AC5 | Quy tắc chế độ `AUTO` tới hạn | Mở app | Tự động tạo giao dịch & đánh dấu `POSTED` nguyên tử; không hiện thẻ chờ xác nhận | Unit test (`sql.js`) | BR-53 |
| AC6 | Đã sinh kỳ `05/11`, sửa số tiền quy tắc từ `1.200.000` thành `1.300.000` | Lưu quy tắc | Giao dịch `05/11` đã ghi giữ nguyên `1.200.000`; chỉ kỳ tương lai từ `05/12` dùng `1.300.000` | Unit test | BR-54 |
| AC7 | Kỳ `PENDING` quá hạn 7 ngày | Mở app | Vẫn giữ trạng thái `PENDING` và hiện nhắc trong `ConfirmRecurringSheet`, không tự huỷ | Unit test + QA auto | BR-55 |
| AC8 | Giao dịch sinh từ kỳ định kỳ bị xoá qua `US06` | Xoá giao dịch | `RecurringOccurrence` liên kết quay lại `PENDING` (`transactionId = null`); bấm Hoàn tác 8 giây thì trở lại `POSTED` | Unit test (`sql.js`) | EC-16 · mục 9.2 |
| AC9 | Quy tắc bật `remindDaysBefore = 2` | Hẹn thông báo cục bộ | Hẹn thông báo lúc **20:00** trước hạn 2 ngày (tách kênh 21:00 của US05, tuân giới hạn ≤ 3 thông báo/ngày – BR-127) | Unit test + điện thoại | BR-122, BR-127 |

## 5. Test case

| # | Tình huống | Kết quả mong đợi | AC |
| :-: | :--- | :--- | :-: |
| REC1 | `MONTHLY` `dayOfMonth = 31` qua tháng 2 thường (2026) và tháng 2 nhuận (2028) | `2026-02-28`, `2028-02-29` | AC1 |
| REC2 | `DAILY` trễ 60 ngày | Sinh đúng 31 lần, không trùng khi chạy lần 2 | AC2, AC3 |
| REC3 | `CONFIRM` đổi số tiền khi xác nhận + `SKIPPED` | Lưu đúng số sửa, tạo `Transaction` nguyên tử | AC4 |
| REC4 | Xoá giao dịch sinh từ định kỳ + Hoàn tác | `POSTED → PENDING → POSTED` | AC8 |

## 6. Ngoài phạm vi

- Trừ sẵn khoản cố định vào công thức hạn mức ngày (thuộc `US09b` ngay sau story này).
- Gắn quy tắc định kỳ với nhiều ví (thuộc `US13a` – Sprint 8b).

## 7. Skill áp dụng khi code

| Skill | Mục | Dùng cho |
| :--- | :--- | :--- |
| `budget-logic` | 4.1, 6 | Engine thuần `src/logic/recurring.ts` + migration bảng `recurring_rules`, `recurring_occurrences` |
| `frontend-ui` | 4, 6 | `RecurringListScreen`, `RecurringFormScreen`, `ConfirmRecurringSheet`, thẻ trên `HomeScreen` |
| `design-system` | 4.2, 4.3, 6 | `RecurringItem`, `FrequencyPicker`, `ToggleRow`, `SegmentedControl` |

## 8. Câu hỏi mở

Không có.

## 9. Lịch sử thay đổi

| Ngày | Thay đổi | Người sửa | Đã báo người code |
| :--- | :--- | :--- | :--- |
| 01/12/2026 | Tạo PRD tách `US09a` từ `data-analysis.md` E10/E11 & `RecurringListScreen.md` | Coordinator & PR Lead (Antigravity) | — |
