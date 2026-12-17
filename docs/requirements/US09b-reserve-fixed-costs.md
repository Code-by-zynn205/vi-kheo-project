# PRD – US09b: Dành sẵn khoản cố định trong hạn mức ngày (công thức 10.2)

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Đã duyệt (đã triển khai & đối chiếu PR #23) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên ở trọ, tôi muốn bật chế độ dành sẵn tiền cho các khoản cố định trong tháng (như tiền trọ, điện nước), để hạn mức mỗi ngày tự trừ sẵn khoản đó và không bị hụt tiền khi tới ngày đóng. |
| Nguồn | F16 · HMW2 · P6 · Q9 · `data-analysis.md` BR-25, mục 10.2 |
| Ưu tiên · Story Point · Sprint | Could → Sprint 5 (R2.1) · 3 SP |
| Màn hình | `docs/design/screens/RecurringListScreen.md` (§1.4 `BudgetScreen / ReserveFixedCosts`) · `HomeScreen.md` (`DailyAllowanceCard`) |
| Phụ thuộc | US02, US03, US09a (`RecurringRule.isFixedCost`, `RecurringOccurrence`) |
| Dữ liệu | `data-analysis.md` E02 (`reserveFixedCosts`), E10 (`isFixedCost`), E11 (`status`); BR-25; công thức 10.2; Q9 |

## 1. Bối cảnh

Ví dụ điển hình của sinh viên ở trọ (`data-analysis.md` mục 10.2): ngân sách tháng `3.000.000đ` (tháng 30 ngày), tiền trọ cố định `1.200.000đ` đóng ngày 05. Nếu không dành sẵn, ngày 01 hạn mức là `100.000đ/ngày` — tiêu theo số đó tới ngày 05 sẽ thiếu tiền trọ. Khi bật `reserveFixedCosts`, hạn mức từ ngày 01 là `(3.000.000 − 1.200.000) ÷ 30 = 60.000đ/ngày`; tới ngày 05 xác nhận đóng tiền trọ thì khoản đó chuyển từ *"dành sẵn"* sang *"đã chi"*, hạn mức ngày **không bị nhảy đột ngột**.

## 2. Luồng thao tác chính

1. Trên `BudgetScreen`, hiện `ToggleRow` `"Dành sẵn cho khoản cố định tháng này"` (`reserveFixedCosts`, mặc định tắt để không làm thay đổi hành vi cũ của người dùng đã đặt ngân sách).
2. Khi bật: tính tổng `reservedFixedCosts` = tổng `expectedAmount` của các khoản chi định kỳ (`type = 'EXPENSE'`, `isFixedCost = true`, `status = 'ACTIVE'`) còn `PENDING` hoặc chưa tới hạn trong tháng hiện tại (chưa `POSTED`, chưa `SKIPPED`).
3. Khung xem trước trên `BudgetScreen` và `DailyAllowanceCard` trên `HomeScreen` áp dụng **công thức 10.2**:
   ```
   Quỹ khả dụng đầu ngày = Ngân sách tháng + Tổng thu trong tháng − Tổng chi đến hôm qua − Dành sẵn
   Hạn mức hôm nay       = làm tròn xuống 1.000đ ( Quỹ khả dụng đầu ngày ÷ Số ngày còn lại tính cả hôm nay )
   Hôm nay còn được tiêu = Hạn mức hôm nay − Tổng chi hôm nay
   ```
4. Khi khoản cố định được xác nhận đóng (`POSTED`) hoặc bỏ qua (`SKIPPED`): khoản đó tự rời khỏi `Dành sẵn` (nếu `POSTED` vào hôm nay thì không bị tính 2 lần trong cùng ngày!).

## 3. Dữ liệu

| Thực thể | Đọc / Ghi | Trường dùng | Theo |
| :--- | :--- | :--- | :--- |
| E02 `MonthlyBudget` | R U | Bổ sung cột R2: `reserve_fixed_costs INTEGER NOT NULL DEFAULT 0` | `data-analysis.md` E02 |
| E10, E11 | R | Đọc quy tắc `EXPENSE` có `isFixedCost = 1` & lần phát sinh trong tháng | US09a · BR-25 |

## 4. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Ngân sách `3.000.000đ`, ngày `01/11` (30 ngày), tiền trọ `1.200.000đ` ngày `05/11` (`isFixedCost = true`), `reserveFixedCosts = true` | Tính hạn mức ngày `01/11` | `reservedFixedCosts = 1.200.000đ`, `dayLimit = 60.000đ`, `status = 'SAFE'` (không tính đúp) | Unit test + QA auto | `data-analysis.md` mục 10.2 |
| AC2 | Đúng ngày `05/11`, sinh viên xác nhận đóng tiền trọ `1.200.000đ` (`POSTED` hôm nay) | Xem hạn mức ngày `05/11` (và sang ngày `06/11`) | Tiền trọ không còn nằm trong `Dành sẵn` (tránh trừ 2 lần — một lần ở `Dành sẵn` và một lần ở `Tổng chi hôm nay`); hạn mức ngày `06/11` vẫn ổn định `60.000đ` (nếu các ngày 01–05 tiêu đúng `60.000đ/ngày`) | Unit test (TC21, TC22) | BR-25 · mục 10.2 |
| AC3 | `reserveFixedCosts = false` (tắt) | Tính hạn mức ngày | Trả kết quả **y hệt 100% công thức R1** (`TC1`–`TC17` không đổi) | Unit test | BR-23 |
| AC4 | Khoản cố định bị người dùng chọn `"Bỏ qua kỳ này"` (`SKIPPED`) | Tính lại hạn mức | Khoản bị bỏ qua không còn trừ vào `Dành sẵn` → hạn mức tăng tương ứng | Unit test | BR-25 |
| AC5 | Tổng `Dành sẵn` ≥ Quỹ còn lại đầu ngày | Tính hạn mức | `Quỹ khả dụng đầu ngày ≤ 0` → trả `OUT_OF_BUDGET`, không ném lỗi | Unit test | BR-25 |
| AC6 | Trên `BudgetScreen`, bật `ToggleRow` `"Dành sẵn cho khoản cố định tháng này"` | Xem màn hình | Hiện dòng tóm tắt `"Đang dành sẵn 1.200.000đ cho 1 khoản cố định chưa chi"` và khung xem trước cập nhật ngay hạn mức mới | QA auto + điện thoại | `RecurringListScreen.md` §1.4 |
| AC7 | Cập nhật công thức 10.2 & TC21–TC22 trong `.agents/skills/budget-logic/SKILL.md` | Chạy `scripts/sync-skills.sh --check` | 30/30 skill đồng bộ | CLI verify | `data-analysis.md` §17 |

## 5. Test case (bổ sung vào `budget-logic` §4.4)

| # | Dữ liệu | Kết quả mong đợi | AC |
| :-: | :--- | :--- | :-: |
| TC21 | `01/11/2026`, ngân sách `3.000.000`, chi 0, tiền trọ `1.200.000` (`05/11`, `isFixedCost`), `reserveFixedCosts = true` | `reserved = 1.200.000`, `dayLimit = 60.000`, `SAFE` | AC1 |
| TC22 | `05/11/2026`, chi trước hôm nay `240.000` (4 ngày × 60k), hôm nay xác nhận tiền trọ `1.200.000` (`POSTED` ngày `05/11`) | `reserved = 0`, không trừ 2 lần; ngày `06/11` `dayLimit = 60.000` (còn `1.500.000 ÷ 25 = 60.000`) | AC2 |
| TC23 | Cùng TC21 nhưng `reserveFixedCosts = false` | `reserved = 0`, `dayLimit = 100.000` (khớp R1) | AC3 |

## 6. Ngoài phạm vi

- Dành sẵn cho mục tiêu tiết kiệm `SavingsGoal.reserveMonthly` (sẽ nối vào đúng tham số `reservedAmount` này khi làm `US11` ở Sprint 6!).

## 7. Skill áp dụng khi code

| Skill | Mục | Dùng cho |
| :--- | :--- | :--- |
| `budget-logic` | 4.2, 4.4, 6 | Mở rộng `computeDailyAllowance` với `reservedAmount` (mặc định `0`), thêm TC21–TC23, đồng bộ skill |
| `frontend-ui` | 4, 6 | `BudgetScreen` (`ToggleRow` + preview), `useTodayTransactions`, `DailyAllowanceCard` (dòng chú thích nhỏ khi đang dành sẵn) |

## 8. Câu hỏi mở

Không còn (Q9 đã chốt ngày 01/12/2026).

## 9. Lịch sử thay đổi

| Ngày | Thay đổi | Người sửa | Đã báo người code |
| :--- | :--- | :--- | :--- |
| 01/12/2026 | Tạo PRD `US09b` từ `data-analysis.md` BR-25 & mục 10.2 | Coordinator & PR Lead (Antigravity) | — |
