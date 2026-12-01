---
name: budget-logic
description: Mô hình dữ liệu, lưu trữ cục bộ và thuật toán của Ví Khéo – công thức "Hôm nay còn được tiêu", trạng thái màu cảnh báo, thống kê theo danh mục – kèm bộ test case có số cụ thể và mẫu task TDD cho plan. Dùng khi viết hoặc sửa code lưu giao dịch, ngân sách, khoản thu, tính hạn mức ngày, báo cáo; khi viết unit test cho các phần đó; hoặc khi viết plan có phần tính tiền.
---

# Skill: Budget Logic & Dữ liệu – Ví Khéo

## 1. Giai đoạn & phụ trách

| Giai đoạn | Sprint | Việc chính | User Story |
| :--- | :--- | :--- | :--- |
| 4 – Vibe Code | Sprint 1 (15/11 – 23/11) | Mô hình dữ liệu, lưu/đọc giao dịch trên máy | US01 |
| 4 – Vibe Code | Sprint 2 (24/11 – 03/12) | Ngân sách tháng, khoản thu, hạn mức ngày, trạng thái màu | US02, US03, US07 |
| 4 – Vibe Code | Sprint 3 (04/12 – 12/12) | Thống kê theo danh mục, sửa/xoá giao dịch | US04, US06 |
| 4 – Vibe Code | Sprint 5 | Khoản định kỳ (quy tắc, lần phát sinh, nhắc 20:00), dành sẵn khoản cố định (công thức 10.2) | US09a, US09b |

- **Phụ trách chính:** Nguyễn Thị Bình Minh, Nguyễn Diên Tiến
- **Review:** Nguyễn Đức Minh Nghĩa (người gọi các hàm này từ giao diện)

## 2. Khi nào dùng / không dùng

**Dùng khi:** viết code lưu/đọc dữ liệu · tính tiền · viết unit test · sửa lỗi sai số tiền · viết plan có task tính tiền.

**Không dùng khi:** chỉnh giao diện, màu sắc (→ `design-system`, `frontend-ui`).

## 3. Đầu vào

- PRD của User Story: `docs/requirements/USxx-*.md` (trạng thái `Đã duyệt`)
- `design-system` mục 4.3 – bảng trạng thái màu (để biết giao diện cần mã trạng thái nào)

## 4. Quy trình và nội dung

Mọi code ở mục này viết theo `superpowers:test-driven-development`: viết test từ bảng 4.4 trước, chạy thấy fail, rồi mới viết hàm.

### 4.1 Mô hình dữ liệu `[Sprint 1]`

```ts
type TransactionType = 'expense' | 'income';

type CategoryId =
  | 'an_uong' | 'di_chuyen' | 'nha_tro' | 'hoc_tap' | 'mua_sam' | 'khac'; // 6 danh mục cố định

interface Transaction {
  id: string;              // uuid
  type: TransactionType;
  amount: number;          // số nguyên VND, > 0, tối đa 99.999.999
  categoryId: CategoryId | null; // null với khoản thu
  note?: string;           // tối đa 100 ký tự
  date: string;            // 'YYYY-MM-DD' theo giờ máy (Asia/Ho_Chi_Minh)
  createdAt: string;       // ISO 8601, dùng để sắp xếp
  updatedAt: string;       // ISO 8601, bằng createdAt khi tạo (data-analysis.md mục 4)
  deletedAt: string | null; // xoá mềm (Q6, ADR-02); null = đang dùng; mọi con số bỏ qua bản ghi đã xoá (BR-91)
}

interface MonthlyBudget {
  month: string;           // 'YYYY-MM'
  amount: number;          // số nguyên VND, > 0
}
```

**Lưu trữ:** cục bộ trên máy (offline, không đăng nhập) bằng SQLite qua `expo-sqlite` (ADR-02). Mọi truy cập đi qua 1 lớp `storage` **bất đồng bộ** để đổi được cách lưu mà không sửa màn hình và logic. Bảng, cột, chỉ mục, migration: `docs/architecture/technical-design.md` mục 3.

```ts
saveTransaction(t: Transaction): Promise<void>
updateTransaction(t: Transaction): Promise<void>      // Sprint 3
deleteTransaction(id: string): Promise<void>          // Sprint 3 – xoá mềm: đặt deletedAt
restoreTransaction(id: string): Promise<void>         // Sprint 3 – Hoàn tác (BR-90): xoá deletedAt
listTransactions(fromDate: string, toDate: string): Promise<Transaction[]> // chỉ bản ghi deletedAt = null
getBudget(month: string): Promise<MonthlyBudget | null>
setBudget(b: MonthlyBudget): Promise<void>
```

Hàm tính tiền ở mục 4.2, 4.3 vẫn là **hàm thuần đồng bộ**: nhận danh sách giao dịch đã đọc từ `storage`, không tự gọi `storage`.

### 4.2 Công thức "Hôm nay còn được tiêu" `[Sprint 2 – US03]`

Tại ngày `d` của tháng có `N` ngày:

```
Quỹ còn lại đầu ngày  = Ngân sách tháng + Tổng thu trong tháng − Tổng chi từ ngày 1 đến ngày d−1
Số ngày còn lại       = N − d + 1                       (tính cả hôm nay)
Hạn mức hôm nay       = làm tròn XUỐNG tới 1.000đ ( Quỹ còn lại đầu ngày ÷ Số ngày còn lại )
Hôm nay còn được tiêu = Hạn mức hôm nay − Tổng chi hôm nay
```

- Tính "đầu ngày" rồi mới trừ chi hôm nay để con số giảm đúng bằng số tiền vừa tiêu.
- Làm tròn xuống vì con số dùng để quyết định "có nên mua không", thấp hơn một chút thì an toàn hơn.

**Trạng thái** (giao diện chọn màu theo `design-system` mục 4.3):

```
chưa có ngân sách tháng này              → NO_BUDGET
Quỹ còn lại đầu ngày ≤ 0                 → OUT_OF_BUDGET
tỷ lệ = Tổng chi hôm nay ÷ Hạn mức hôm nay   (Hạn mức = 0 thì tỷ lệ = 1)
tỷ lệ < 0,7                              → SAFE
0,7 ≤ tỷ lệ ≤ 1                          → WARNING
tỷ lệ > 1                                → OVER   (hiển thị "Đã vượt <số tiền>")
```

**Quy tắc bổ sung** *(US21, thêm 01/12/2026)*
- **Q17 — `OUT_OF_BUDGET` có `overBy`:** `overBy = max(0, −Quỹ còn lại đầu ngày + Tổng chi hôm nay)`; `dayLimit = null`, `remainingToday = 0`. Quỹ đúng 0 và chưa chi hôm nay → `overBy = 0`.
- **Q18 — Hạn mức hôm nay = 0 với quỹ > 0:** nếu Tổng chi hôm nay > 0 → `OVER` (`dayLimit = 0`, `remainingToday = −chi hôm nay`, `overBy = chi hôm nay`); nếu chưa chi → `WARNING` (`remainingToday = 0`, `overBy = 0`).

**Dành sẵn khoản cố định — công thức 10.2** *(US09b, thêm 01/12/2026)*

Khi `MonthlyBudget.reserveFixedCosts = true` (mặc định `false`), hạn mức ngày trừ thêm phần `Dành sẵn`:

```
Quỹ khả dụng đầu ngày = Ngân sách tháng + Tổng thu trong tháng − Tổng chi đến hôm qua − Dành sẵn
Hạn mức hôm nay       = làm tròn XUỐNG tới 1.000đ ( Quỹ khả dụng đầu ngày ÷ Số ngày còn lại tính cả hôm nay )
Hôm nay còn được tiêu = Hạn mức hôm nay − Tổng chi hôm nay
```

- `Dành sẵn` = tổng `expectedAmount` của kỳ `PENDING` + `amount` của các kỳ tương lai trong tháng chưa phát sinh, của quy tắc `EXPENSE` · `isFixedCost` · `ACTIVE` (`computeReservedFixedCosts`, hàm thuần ở `src/logic/reservedFixedCosts.ts`). Kỳ `POSTED` và `SKIPPED` không cộng vào `Dành sẵn` (AC4).
- Tham số mới đều tuỳ chọn, mặc định tương thích ngược: `computeDayLimit({ reservedAmount?: number })`, `computeDailyAllowance({ reservedAmount?: number; reservedTodayTransactionIds?: ReadonlySet<string> })`, `budgetPreview({ reservedAmount?: number })`, `createMonthlyBudget({ reserveFixedCosts?: boolean })`. Tắt dành sẵn thì truyền `0` / không truyền → kết quả y hệt công thức R1 (TC1–TC17 không đổi).
- **Không trừ 2 lần trong ngày đóng tiền (TC22):** khoản cố định `POSTED` có `date = hôm nay` (id nằm trong `reservedTodayTransactionIds`) được tính vào phần đã ra quỹ đầu ngày chứ không vào "chi hôm nay" → hạn mức ngày đóng tiền không nhảy; từ hôm sau khoản đó là chi thực nằm trong "chi đến hôm qua".
- Quỹ khả dụng đầu ngày ≤ 0 (kể cả do dành sẵn ≥ quỹ) → `OUT_OF_BUDGET`, không ném lỗi.

**Quy tắc đi kèm**
- Khoản thu (US07) cộng vào quỹ của tháng nó được ghi. *(Chờ PO chốt.)*
- Sang tháng mới chưa đặt ngân sách → `NO_BUDGET`; `BudgetScreen` gợi ý số tiền tháng trước. *(Chờ PO chốt.)*
- **Không lưu số dư.** Mọi con số tính lại từ danh sách giao dịch.

### 4.2b Khoản định kỳ `[Sprint 5 – US09a]`

Engine thuần `src/logic/recurring.ts` (không đọc đồng hồ, nhận `today` làm tham số) và lớp lưu `src/storage/recurring.ts`:

- `RecurringRule` (E10) + `RecurringOccurrence` (E11, khoá duy nhất `(ruleId, dueDate)` — BR-52). `Transaction` thêm `source?: 'MANUAL' | 'RECURRING'`, `recurringOccurrenceId?: string | null`.
- `stepRecurringDate` / `computeMonthClampedDate`: ngày trong tháng luôn kẹp cuối tháng (BR-50, EC-14: `2026-02-28`, `2028-02-29`, `2026-04-30`), không trôi ngày.
- `generateDueDates(rule, today)`: chạy bù mọi kỳ tới hạn từ `nextDueDate` đến hôm nay, chỉ giữ **31** kỳ gần nhất (BR-51, EC-15), dừng ở `endDate` / `maxOccurrences`.
- `materializeDueOccurrences(today)` (gọi khi mở app): `INSERT OR IGNORE` chống trùng; `AUTO` ghi luôn giao dịch + `POSTED` nguyên tử, `CONFIRM` tạo `PENDING` (giữ cả kỳ quá hạn 7+ ngày — BR-55).
- `confirmOccurrence(id, actualAmount?)` tạo giao dịch `date = dueDate` và `POSTED` nguyên tử; `skipOccurrence` → `SKIPPED`. Sửa quy tắc (`updateRecurringRule`) không bao giờ đổi giao dịch / kỳ đã sinh (BR-54).
- **EC-16:** xoá mềm giao dịch có `recurringOccurrenceId` đưa kỳ `POSTED → PENDING`; Hoàn tác (`restoreTransaction`) đưa lại `POSTED`, cùng một `withTransactionAsync`.
- Nhắc trước hạn: `buildRecurringReminderSlots` hẹn 20:00 ngày `dueDate − remindDaysBefore` (BR-122), tối đa 1 thông báo định kỳ/ngày và tổng ≤ 3/ngày (BR-127). `scheduler.ts` vẫn là module duy nhất import `expo-notifications` (kênh `recurring-reminders`).
- Migration v4 (`CURRENT_SCHEMA_VERSION = 4`): bảng `recurring_rules`, `recurring_occurrences`; cột `transactions.source`, `transactions.recurring_occurrence_id`, `monthly_budgets.reserve_fixed_costs`.

### 4.3 Thống kê theo danh mục `[Sprint 3 – US04]`

- Chỉ tính `expense`. Lọc `Tuần này` (thứ Hai → Chủ nhật) hoặc `Tháng này`.
- Trả về tổng chi và mỗi danh mục `{categoryId, tổng tiền, phần trăm làm tròn số nguyên}`, giảm dần, bỏ danh mục bằng 0.
- Phần trăm làm tròn **tới số nguyên gần nhất** (0,5 làm tròn lên); tổng các phần trăm được lệch 100% ±1. Quy tắc làm tròn xuống (BR-01) chỉ áp cho **tiền**.
- Bỏ khoản thu và khoản đã xoá (`deletedAt` có giá trị).

### 4.4 Bộ test case bắt buộc

Tháng 11/2026 có 30 ngày, tháng 2/2027 có 28 ngày.

| TC | Ngân sách | Thu trong tháng | Ngày | Chi trước hôm nay | Chi hôm nay | Hạn mức hôm nay | Còn được tiêu | Trạng thái |
| :-: | --: | --: | :-: | --: | --: | --: | --: | :--- |
| 1 | 3.000.000 | 0 | 01/11 | 0 | 0 | 100.000 | 100.000 | SAFE |
| 2 | 3.000.000 | 0 | 01/11 | 0 | 47.000 | 100.000 | 53.000 | SAFE |
| 3 | 3.000.000 | 0 | 16/11 | 1.800.000 | 60.000 | 80.000 | 20.000 | WARNING |
| 4 | 3.000.000 | 0 | 16/11 | 1.800.000 | 95.000 | 80.000 | −15.000 | OVER |
| 5 | 3.000.000 | 0 | 25/11 | 3.100.000 | 0 | — | 0 | OUT_OF_BUDGET, `overBy` = 100.000 *(Q17)* |
| 5+ | 3.000.000 | 0 | 25/11 | 3.100.000 | 30.000 | — | 0 | OUT_OF_BUDGET, `overBy` = 130.000 *(Q17)* |
| 6 | 2.500.000 | 0 | 10/11 | 700.000 | 0 | 85.000 *(85.714 làm tròn xuống)* | 85.000 | SAFE |
| 7 | 2.500.000 | 1.200.000 | 16/11 | 2.000.000 | 0 | 113.000 *(113.333 làm tròn xuống)* | 113.000 | SAFE |
| 8 | 3.000.000 | 0 | 30/11 | 2.950.000 | 0 | 50.000 | 50.000 | SAFE |
| 9 | 2.800.000 | 0 | 01/02/2027 | 0 | 0 | 100.000 | 100.000 | SAFE |
| 10 | *(chưa đặt)* | 0 | 01/12 | 0 | 0 | — | — | NO_BUDGET |
| 11 | 3.000.000 | 0 | 02/11 | 2.990.000 *(chi ngày 01/11, đặt ngân sách muộn)* | 0 | 0 *(10.000 ÷ 29 = 344, làm tròn xuống)* | 0 | WARNING |
| 17 | 3.000.000 | 0 | 02/11 | 2.990.000 | 20.000 | 0 | −20.000 | OVER, `overBy` = 20.000 *(Q18)* |

Test dành sẵn khoản cố định (công thức 10.2, US09b) *(thêm 01/12/2026)*. Tháng 11/2026, ngân sách 3.000.000, tiền trọ 1.200.000 (`isFixedCost`) tới hạn 05/11:

| TC | Dữ liệu | Kết quả mong đợi |
| :-: | :--- | :--- |
| 21 | `01/11/2026`, chi 0, `reserveFixedCosts = true` | `reserved` = 1.200.000, hạn mức 60.000, còn 60.000, SAFE |
| 22 | `05/11/2026`, chi trước hôm nay 240.000 (4 ngày × 60.000), hôm nay xác nhận tiền trọ 1.200.000 (`POSTED` ngày 05/11) | `reserved` = 0, không trừ 2 lần: hạn mức 05/11 vẫn 60.000, còn 60.000; sang `06/11` (ngày 01–05 tiêu đúng 60.000) hạn mức vẫn 60.000 (1.500.000 ÷ 25) |
| 23 | Cùng TC21 nhưng `reserveFixedCosts = false` | `reserved` = 0, hạn mức 100.000, còn 100.000, SAFE (khớp TC1) |

Test nhập liệu và sửa/xoá:

| TC | Đầu vào | Kết quả mong đợi |
| :-: | :--- | :--- |
| 12 | Số tiền = 0 | Không lưu, nút Lưu bị vô hiệu |
| 13 | Số tiền = 100.000.000 | Không lưu, báo "Số tiền tối đa 99.999.999đ" |
| 14 | Không chọn danh mục | Lưu với `an_uong` (mặc định) |
| 15 | Ghi chú 150 ký tự | Chặn ở 100 ký tự |
| 16 | Xoá một khoản chi hôm qua 50.000đ (ngày 16/11, TC3) | Hạn mức hôm nay = làm tròn xuống (1.250.000 ÷ 15) = 83.000 |

Test thống kê theo danh mục (mục 4.3) *(thêm 26/11/2026)*:

| TC | Khoảng lọc | Giao dịch | Kết quả mong đợi |
| :-: | :--- | :--- | :--- |
| 18 | Tháng 11/2026 | Chi: Ăn uống 757.000 · Nhà trọ & Điện nước 505.000 · Di chuyển 142.000 · Học tập & Tài liệu 95.000 · Mua sắm & Sinh hoạt 78.000; thu 1.200.000 | Tổng chi 1.577.000; Ăn uống 48% · Nhà trọ 32% · Di chuyển 9% · Học tập 6% · Mua sắm 5% (4,95% làm tròn gần nhất); không có hàng Khác; khoản thu không tính |
| 19 | Tuần này, hôm nay Thứ Năm 19/11/2026 (tuần 16/11 – 22/11) | Chi 15/11 Ăn uống 50.000 (tuần trước) · 16/11 Ăn uống 30.000 · 17/11 Mua sắm 40.000 **đã xoá** · 18/11 Di chuyển 20.000 · thu 19/11 500.000 | Tổng chi 50.000; Ăn uống 60% · Di chuyển 40% |
| 20 | Tuần này | Chỉ có khoản thu | Không có danh mục nào → trạng thái trống |

## 5. Đầu ra

| File | Mẫu | Duyệt |
| :--- | :--- | :--- |
| Code `src/logic/`, `src/storage/` và test tương ứng | — | Nguyễn Đức Minh Nghĩa |
| Task tính tiền trong plan `docs/plans/…md` | `templates/logic-task.md` | Người viết plan tự kiểm |

## 6. Khi viết plan

**Ràng buộc (chép vào Global Constraints):**
- Tiền là số nguyên VND (`number` nguyên); không dùng số thực, không làm tròn lên. Hạn mức ngày làm tròn xuống tới 1.000đ.
- Công thức và mã trạng thái đúng nguyên văn `budget-logic` mục 4.2; không lưu số dư, luôn tính lại từ giao dịch.
- Code tính tiền nằm trong `src/logic/`, là hàm thuần (không đọc ngày giờ hệ thống bên trong – nhận `today` làm tham số), không gọi giao diện.
- Lưu trữ chỉ qua lớp `src/storage/` (SQLite, `expo-sqlite`, ADR-02), mọi hàm trả `Promise`; chạy offline, không gọi mạng.
- Test case lấy đúng số liệu từ `budget-logic` mục 4.4, ghi mã `TC<số>` trong tên test.

**Task bắt buộc:**
- Mỗi hàm tính tiền là một task theo mẫu `templates/logic-task.md`: test fail trước → code → test pass → commit.
- Task có sửa/xoá giao dịch phải có TC16.
- Task có `reservedAmount` / khoản cố định phải có TC21–TC23 (đủ cả trường hợp tắt dành sẵn).
- Task khoản định kỳ phải có test tháng ngắn (EC-14), chạy bù tối đa 31 kỳ (EC-15), chạy lặp không sinh trùng (BR-52) và xoá / Hoàn tác giao dịch định kỳ (EC-16).

**Lệnh kiểm tra:**
- Lệnh chạy unit test của dự án (`docs/architecture/technical-design.md` mục 4) → mọi `TC` liên quan đều pass.

## 7. Quy tắc bắt buộc

1. Không đổi công thức mục 4.2 khi PO chưa duyệt; đổi thì cập nhật cả bảng 4.4 và báo PA sửa PRD.
2. Không thêm đồng bộ máy chủ, đăng nhập, liên kết ngân hàng.
3. Mọi hàm tính tiền có unit test chạy được với các dòng trong bảng 4.4.
4. Không dùng số thực cho tiền; không làm tròn lên.

## 8. Checklist tự kiểm

- [ ] Các TC liên quan trong mục 4.4 đều pass
- [ ] Đổi ngày sang ngày 1 tháng sau → ra `NO_BUDGET`
- [ ] Sửa/xoá giao dịch cũ → số hôm nay cập nhật đúng
- [ ] Tắt mạng vẫn dùng bình thường
