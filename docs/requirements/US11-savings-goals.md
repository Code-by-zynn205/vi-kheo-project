# PRD – US11: Mục tiêu tiết kiệm (Savings Goals)

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Đã duyệt (đã triển khai & đối chiếu PR #24) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên, tôi muốn đặt mục tiêu tiết kiệm (số tiền, hạn, góp/rút) và theo dõi tiến độ, để để dành được 300.000–500.000đ mỗi tháng phòng ốm đau hoặc mua đồ cần thiết. |
| Nguồn | F18 · Persona Minh **G2** (`03-personas.md`) · `data-analysis.md` E12, E13 · BR-60 – BR-63, BR-124 · EC-21 · `ERR_GOAL_OVERWITHDRAW` |
| Ưu tiên · Story Point · Sprint | Sprint 6 (R2.2) · 5 SP |
| Màn hình | `docs/design/screens/GoalListScreen.md` (nhóm Figma M10 — 10 khung, luồng `P13`) |
| Phụ thuộc | US01 (SQLite), US02, US03, US09b (tái sử dụng tham số `reservedAmount` của `computeDailyAllowance`) |
| Dữ liệu | `data-analysis.md` E01 (`goalId`, `source = 'GOAL'`), E12 (`SavingsGoal`), E13 (`GoalContribution`); BR-60 – BR-63, BR-124; EC-21; `ERR_GOAL_OVERWITHDRAW` |

## 1. Bối cảnh

Persona Minh (`03-personas.md`) có mục tiêu G2: *"Để dành 300.000 – 500.000đ/tháng phòng ốm đau, hư xe"*. Khi có mục tiêu rõ ràng kèm số tiền cần góp hàng tháng (làm tròn **lên** tới 1.000đ để không trễ hạn – `BR-62`) và tuỳ chọn dành sẵn vào hạn mức ngày (`reserveMonthly`), sinh viên giữ được kỷ luật tiết kiệm mà không cần mở thêm app ngoài.

## 2. Luồng thao tác chính

1. Mở `GoalListScreen` → bấm `"+ Thêm"` → `GoalFormScreen`: nhập tên (`1`–`40` ký tự), số tiền mục tiêu (`10.000`–`999.999.999đ`), chọn `targetDate` (> hôm nay, tuỳ chọn), bật/tắt `reserveMonthly` → `"Lưu mục tiêu"`.
2. Mở `GoalDetailScreen` của một mục tiêu `ACTIVE`:
   - Bấm `"Góp thêm"` → `ContributeSheet (Deposit)` → nhập số tiền > 0 → tạo `GoalContribution (DEPOSIT)` (và trừ ra khỏi quỹ chi tiêu theo `BR-63`). Nếu tổng đã góp đạt ≥ `targetAmount` → tự chuyển trạng thái `ACHIEVED` (`BR-61`) và chúc mừng 1 lần (ghi `lastCelebratedAt` để không chúc mừng lặp lại trong 30 ngày nếu rút ra rồi đạt lại – `BR-124`).
   - Bấm `"Rút bớt"` → `ContributeSheet (Withdraw)` → nhập số tiền: nếu vượt số đã góp thì báo lỗi `ERR_GOAL_OVERWITHDRAW` (`"Mục tiêu chỉ có <số tiền>"`) và chặn; nếu hợp lệ tạo `GoalContribution (WITHDRAW)` và trả tiền lại vào quỹ; nếu mục tiêu đang `ACHIEVED` mà rút xuống dưới `targetAmount` thì tự chuyển lại `ACTIVE` (`EC-21`, `BR-61`).
   - Bấm `"Huỷ mục tiêu"` → `GoalCancelDialog` → xác nhận → chuyển `CANCELLED`, ghi 1 lần rút trả toàn bộ số đã góp (nếu > 0) về quỹ.

## 3. Dữ liệu & Công thức

| Thực thể | Đọc / Ghi | Trường chính | Quy tắc |
| :--- | :--- | :--- | :--- |
| E12 `SavingsGoal` | C R U | `id`, `name` (1–40), `targetAmount` (10.000..999.999.999), `targetDate` (> hôm nay khi tạo, nullable), `reserveMonthly` (0/1), `status` (`ACTIVE`/`ACHIEVED`/`CANCELLED`), `lastCelebratedAt`, `createdAt`, `updatedAt`, `deletedAt` | BR-61, BR-124 |
| E13 `GoalContribution` | C R | `id`, `goalId`, `amount` (> 0), `date`, `direction` (`DEPOSIT`/`WITHDRAW`), `note`, `createdAt`, `deletedAt` | BR-60, BR-63 |

**Công thức thuần (`src/logic/savingsGoal.ts`):**
- `savedAmount = sum(DEPOSIT) - sum(WITHDRAW)` (luôn ≥ 0 – `BR-60`).
- `remaining = Math.max(0, targetAmount - savedAmount)`.
- `monthsRemaining(today, targetDate)` = số tháng còn lại từ tháng của `today` tới tháng của `targetDate` tính cả tháng này (tối thiểu `1`).
- `requiredMonthly(remaining, monthsRemaining)` = `Math.ceil(remaining / monthsRemaining / 1000) * 1000` (làm tròn **lên** tới 1.000đ để không trễ hạn – `BR-62`).
- `monthlyReserveRemaining(goal, contributions, month, today)` (cho `US09b` `reservedAmount`): nếu `goal.status === 'ACTIVE' && goal.reserveMonthly && goal.targetDate`: lấy `Math.max(0, requiredMonthlyAtMonthStart - netDepositedInMonth)`.
- `isBehindSchedule`: `targetDate != null && status === 'ACTIVE' && (today > targetDate || savedAmount < expectedByElapsedMonths)`.

## 4. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Ở `GoalFormScreen` | Tên rỗng / > 40 ký tự, `targetAmount < 10.000` hoặc `> 999.999.999`, hoặc `targetDate <= today` | Nút Lưu vô hiệu / báo lỗi hợp lệ; dữ liệu đúng lưu thành công với `status = 'ACTIVE'` | Unit test + QA auto | E12 |
| AC2 | Mục tiêu `3.000.000đ`, hiện đã góp `1.000.000đ`, còn 3 tháng (tính cả tháng này) | Tính `requiredMonthly` | `2.000.000 ÷ 3 = 666.666đ` → làm tròn **lên** `667.000đ/tháng` | Unit test | BR-62 |
| AC3 | Mục tiêu `1.000.000đ`, đã góp `700.000đ` | Góp thêm `300.000đ` | `savedAmount = 1.000.000đ`, `status` chuyển `ACHIEVED`, hiện banner chúc mừng và ghi `lastCelebratedAt`; quỹ chi tiêu tháng giảm `300.000đ` | Unit test + QA auto | BR-60, BR-61, BR-63, BR-124 |
| AC4 | Mục tiêu đang `ACHIEVED` (`1.000.000đ`) | Rút `200.000đ` (trong vòng 30 ngày) rồi góp lại `200.000đ` | Sau khi rút: `status` về `ACTIVE` (`EC-21`), quỹ tăng `200.000đ`; sau khi góp lại đạt `1.000.000đ`: về `ACHIEVED` nhưng **KHÔNG** hiện banner chúc mừng lại (trong 30 ngày – `BR-124`) | Unit test + QA auto | EC-21, BR-124 |
| AC5 | Mục tiêu hiện có `500.000đ` | Nhập rút `600.000đ` | Báo lỗi `"Mục tiêu chỉ có 500.000đ"` (`ERR_GOAL_OVERWITHDRAW`), khoá nút xác nhận | Unit test + QA auto | E13 · §12 |
| AC6 | Mục tiêu `ACTIVE` có `reserveMonthly = true`, cần góp tháng này `400.000đ`, đã góp trong tháng `150.000đ` | Tính `computeDailyAllowance` | Phần còn thiếu `250.000đ` được cộng vào `reservedAmount` (trừ khỏi quỹ đầu ngày); khi góp thêm `250.000đ` thì phần còn thiếu về `0`, hạn mức không bị trừ đúp | Unit test | BR-63 · mục 10.2 |
| AC7 | Mục tiêu `ACTIVE` đã góp `500.000đ` | Bấm `"Huỷ mục tiêu"` → xác nhận | Chuyển `CANCELLED` nguyên tử trong `withTransactionAsync`, tạo bản ghi hoàn trả `500.000đ`, không còn trừ vào `reservedAmount` | Unit test (`sql.js`) + QA auto | mục 9.4 · EC-13 |

## 5. Test case

| # | Kịch bản | Kết quả mong đợi | AC |
| :-: | :--- | :--- | :-: |
| G1 | `requiredMonthly(2_000_000, 3)` | `667_000` (làm tròn lên 1.000đ) | AC2 |
| G2 | Góp đạt → rút 100k → góp lại sau 10 ngày vs sau 31 ngày | Sau 10 ngày `shouldCelebrate = false`; sau 31 ngày `shouldCelebrate = true` | AC4 |
| G3 | Rút `600_000` khi `savedAmount = 500_000` | Từ chối với `ERR_GOAL_OVERWITHDRAW` | AC5 |
| G4 | `reserveMonthly` + góp từng phần trong tháng | Không trừ 2 lần vào hạn mức ngày | AC6 |

## 6. Ngoài phạm vi

- Tính lãi suất, mục tiêu nhóm nhiều người, tự động trừ ngân hàng.

## 7. Skill áp dụng khi code

`tech-decision` (§6), `budget-logic` (§4.1, §4.2, §6), `frontend-ui` (§4.3, §6), `design-system` (§4.2, §4.3, §6), `product-requirements` (§6).

## 8. Câu hỏi mở

Không có.

## 9. Lịch sử thay đổi

| Ngày | Thay đổi | Người sửa |
| :--- | :--- | :--- |
| 01/12/2026 | Tạo PRD chi tiết `US11` từ Persona Minh G2, `data-analysis.md` E12/E13 & Figma M10 | Coordinator & PR Lead (Antigravity) |
