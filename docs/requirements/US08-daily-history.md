# PRD – US08: Xem lịch sử giao dịch theo ngày

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Đã duyệt (đã triển khai & đối chiếu PR #18) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên, tôi muốn xem lại các khoản chi/thu của những ngày trước, để đối chiếu khi cần. |
| Nguồn | F9 · P1 · N-a – `docs/discovery/06-journey-features.md` |
| Ưu tiên · Story Point · Sprint | Should · 2 · Sprint 4 (R1.5) |
| Màn hình | `docs/design/screens/HistoryScreen.md` · `HomeScreen.md` (liên kết "Xem các ngày trước") · `EditTransactionSheet.md` (tái sử dụng từ US06) |
| Phụ thuộc | US01 (SQLite), US06 (`EditTransactionSheet` sửa/xoá + Hoàn tác) |
| Dữ liệu | `data-analysis.md` mục 11 dòng US08; E01, E05 (`firstOpenDate`); BR-03, BR-04, BR-91 |

## 1. Bối cảnh

`HomeScreen` chỉ hiển thị giao dịch của riêng hôm nay để giữ màn hình chính tối giản. Khi sinh viên muốn kiểm tra hôm qua hay tuần trước đã tiêu gì (và sửa/xoá khoản ghi nhầm từ hôm trước), họ cần màn `HistoryScreen` chọn theo ngày.

## 2. Luồng thao tác chính

1. Trên `HomeScreen`, bấm liên kết "Xem các ngày trước" → mở `HistoryScreen` mặc định ở **hôm qua** (hoặc hôm nay nếu hôm nay chính là `firstOpenDate`).
2. `DateNavigator` hiện `‹  Thứ Năm, 19/11  ›`; bên dưới hiện dòng tổng "Chi −215.000đ · Thu +0đ" và danh sách `TransactionItem` của ngày đó (mới nhất trên cùng).
3. Bấm `‹` / `›` để lùi / tiến 1 ngày; hoặc bấm vào chữ ngày để mở `CalendarSheet` chọn nhanh một ngày bất kỳ từ `firstOpenDate` đến hôm nay (ngày tương lai hoặc trước `firstOpenDate` bị vô hiệu).
4. Bấm một `TransactionItem` → mở `EditTransactionSheet` (US06) để sửa hoặc xoá (kèm Hoàn tác 8 giây); sau khi sửa/xoá, danh sách ngày đó tự cập nhật.

## 3. Dữ liệu

| Thực thể | Đọc / Ghi | Trường dùng | Theo |
| :--- | :--- | :--- | :--- |
| E01 `Transaction` | R | Tất cả giao dịch chưa xoá theo `date = selectedDate`, sắp `createdAt DESC` | `listTransactions(date, date)` · BR-04, BR-91 |
| E05 `AppMeta` | R | `firstOpenDate` (chặn lùi trước ngày bắt đầu dùng app) | `getAppMeta()` |

## 4. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Ở `HomeScreen`, `firstOpenDate` < hôm nay | Bấm "Xem các ngày trước" | Mở `HistoryScreen` ở **hôm qua**, hiện `DateNavigator` + dòng tổng `"Chi <số tiền> · Thu <số tiền>"` + danh sách mới nhất trên cùng | Điện thoại + QA auto | `HistoryScreen.md` mục 1 |
| AC2 | `firstOpenDate` = hôm nay | Mở `HistoryScreen` | Mặc định ở `"Hôm nay"`, cả hai mũi tên `‹` và `›` đều vô hiệu | Unit test + QA auto | `HistoryScreen.md` mục 2 (`Today`, `FirstDay`) |
| AC3 | Đang ở một ngày giữa `firstOpenDate` và hôm nay | Bấm `‹` / `›` | Lùi / tiến đúng 1 ngày; khi tới hôm nay mũi tên `›` vô hiệu và tiêu đề ngày là `"Hôm nay"`; khi tới `firstOpenDate` mũi tên `‹` vô hiệu | Unit test + QA auto | `HistoryScreen.md` mục 2, 3 |
| AC4 | Đang ở `HistoryScreen` | Bấm vào chữ ngày | Mở `CalendarSheet` chọn ngày; các ngày > hôm nay hoặc < `firstOpenDate` bị mờ/vô hiệu; chọn ngày hợp lệ → đóng lịch và tải dữ liệu ngày đó | Điện thoại + QA auto | `HistoryScreen.md` mục 3 (`DatePickerOpen`) |
| AC5 | Ngày chọn chỉ có khoản chi `215.000đ`, hoặc có cả chi & thu, hoặc chỉ có thu | Xem dòng tổng | Hiện đúng `"Chi −215.000đ · Thu +0đ"` (khi chi = 0 hiện `"Chi 0đ"`, khi thu = 0 hiện `"Thu 0đ"` hoặc `"+0đ"` thống nhất theo đặc tả) | Unit test + QA auto | `HistoryScreen.md` mục 1, 4 (`WithIncome`) |
| AC6 | Ngày chọn không có khoản nào | Xem danh sách | Hiện `EmptyState` `"Ngày này không có khoản nào"` (không có nút hành động) | Điện thoại + QA auto | `HistoryScreen.md` mục 2 |
| AC7 | Ngày chọn có giao dịch | Bấm một `TransactionItem` | Mở `EditTransactionSheet` (US06); sửa hoặc xoá + Hoàn tác xong thì danh sách ngày đó và tổng ngày cập nhật ngay | Điện thoại + QA auto | 06 US08 AC3 · `HistoryScreen.md` mục 3 |
| AC8 | Lỗi đọc SQLite | Tải dữ liệu ngày lỗi | Hiện `EmptyState` lỗi + nút `"Thử lại"` | QA auto | `design-system` mục 6 |

## 5. Test case

### 5.1 Hàm thuần (`src/logic/historyDay.ts`)
| # | Tình huống | Kết quả mong đợi | AC |
| :-: | :--- | :--- | :-: |
| H1 | `initialHistoryDate('2026-11-20', '2026-11-01')` | `'2026-11-19'` (hôm qua) | AC1 |
| H2 | `initialHistoryDate('2026-11-20', '2026-11-20')` | `'2026-11-20'` (không lùi trước `firstOpenDate`) | AC2 |
| H3 | `canStepPrev/Next` tại biên `firstOpenDate` và `today` | `false` tại đúng biên, `true` ở giữa | AC3 |
| H4 | `summarizeDay(items)` gồm chi `215.000đ` + thu `1.200.000đ` | `{ totalExpense: 215_000, totalIncome: 1_200_000 }` | AC5 |

### 5.2 Giao diện (điện thoại thật)
| # | Bước | Kết quả mong đợi | AC |
| :-: | :--- | :--- | :-: |
| 1 | Từ Home bấm "Xem các ngày trước", lùi/tiến vài ngày, mở lịch chọn ngày | Ngày, tổng và danh sách khớp SQLite, không nháy dữ liệu cũ khi đổi ngày nhanh | AC1–AC6 |
| 2 | Bấm một khoản ngày hôm qua → sửa số tiền → quay lại Home | Cả Lịch sử và "Hôm nay còn được tiêu" đều cập nhật đúng | AC7 |

## 6. Ngoài phạm vi

- Tìm kiếm theo chữ, lọc theo danh mục/nhãn (thuộc `US24` – Sprint 6).
- Xem tổng hợp theo tuần/tháng (đã có `ReportScreen` – `US04`, `US25`).

## 7. Skill áp dụng khi code

| Skill | Mục | Dùng cho |
| :--- | :--- | :--- |
| `frontend-ui` | 4, 6 | `HistoryScreen`, cập nhật liên kết ở `HomeScreen` |
| `design-system` | 4.2, 4.3, 6 | `DateNavigator`, `CalendarSheet`, `TransactionItem`, `EmptyState`, `Snackbar` |
| `budget-logic` | 4.1, 6 | Hàm thuần `historyDay.ts`, tái sử dụng `listTransactions`, `sumByType` |

## 8. Câu hỏi mở

Không có.

## 9. Lịch sử thay đổi

| Ngày | Thay đổi | Người sửa | Đã báo người code |
| :--- | :--- | :--- | :--- |
| 01/12/2026 | Tạo PRD từ `HistoryScreen.md` & `06-journey-features.md` | Coordinator & PR Lead (Antigravity) | — |
