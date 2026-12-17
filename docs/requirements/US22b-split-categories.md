# PRD – US22b: Chia một giao dịch vào nhiều danh mục (Transaction Splits)

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Đã duyệt (đã triển khai & đối chiếu PR #26) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên, tôi muốn chia một hoá đơn (ví dụ đi siêu thị mua cả đồ ăn lẫn đồ dùng học tập) ra nhiều danh mục khác nhau, để báo cáo phân loại chính xác mà không phải tự tách tay thành nhiều khoản rời. |
| Nguồn | F27 · `data-analysis.md` E01 (`hasSplits`), E07 (`TransactionSplit`) · BR-14 · `ERR_SPLIT_SUM_MISMATCH` · Figma M2+ (`SplitCategoriesSheet`) |
| Ưu tiên · Story Point · Sprint | Sprint 6 (R2.2) · 3 SP |
| Màn hình | `docs/design/screens/SplitCategoriesSheet.md` (§2, §3) · `TransactionItem` · `ReportScreen` |
| Phụ thuộc | US01, US04 (`reportByCategory`), US06 (`EditTransactionSheet`), US22a |
| Dữ liệu | `data-analysis.md` E01 (`hasSplits = true`, `categoryId = null`), E07 (`TransactionSplit`); BR-14; EC-13; `ERR_SPLIT_SUM_MISMATCH` |

## 1. Bối cảnh

Đi siêu thị hay mua sắm cùng lúc nhiều loại đồ (ví dụ hoá đơn `250.000đ` gồm `150.000đ` Ăn uống + `100.000đ` Mua sắm & Sinh hoạt) là tình huống rất thường gặp. Theo mô hình của YNAB (`subtransactions`) và Actual Budget (`isParent/isChild`) trong `data-analysis.md` §1, giao dịch cha giữ tổng tiền `amount` (`hasSplits = true`, `categoryId = null`) còn các phần chia lưu ở bảng `transaction_splits` (`E07`), đảm bảo tổng phần chia luôn khớp tuyệt đối tổng tiền cha (`BR-14`).

## 2. Luồng thao tác chính

1. Trên `AddExpenseScreen` (chế độ `Chi`, `amount > 0`), bấm chip `"Chia danh mục"` → mở `SplitCategoriesSheet` (khởi tạo 2 dòng với phần 1 = danh mục hiện tại, số tiền = tổng tiền cha, phần 2 = `0đ`).
2. Nhập số tiền & danh mục cho từng phần (có thể thêm tới 6 phần); thanh tóm tắt cập nhật tức thì `"Đã chia … · Còn lại …"`.
3. Khi tổng các phần === số tiền cha (và mỗi phần > 0, ≥ 2 phần) → bấm `"Xác nhận chia"` → quay lại `AddExpenseScreen` (ẩn lưới 6 chip, thay bằng tóm tắt `"Đã chia 2 danh mục: Ăn uống 150.000đ, Mua sắm 100.000đ"` + nút `"Chỉnh chia"` / `"Bỏ chia nhỏ"`).
4. Bấm `"Lưu khoản chi"` → ghi đồng thời 1 dòng `transactions` (`has_splits = 1, category_id = NULL`) và N dòng `transaction_splits` trong một `withTransactionAsync` duy nhất (`EC-13`).
5. Nếu người dùng sửa số tiền cha sau khi đã chia → cảnh báo `"Số tiền đã đổi, cần chia lại danh mục"` và khoá nút Lưu cho tới khi khớp lại tổng (`BR-14`).
6. Trong `ReportScreen` (`reportByCategory`) và `ReportCategoryDetailScreen` (US25): giao dịch có `hasSplits = true` được phân bổ từng phần đúng vào danh mục tương ứng, **không** bị đếm 2 lần vào tổng chi!

## 3. Dữ liệu

| Thực thể | Đọc / Ghi | Trường chính | Quy tắc |
| :--- | :--- | :--- | :--- |
| E01 `Transaction` | C R U D | Thêm cột `has_splits INTEGER NOT NULL DEFAULT 0`; khi `has_splits = 1` thì `category_id = NULL` | BR-10, BR-14 |
| E07 `TransactionSplit` | C R U D | Bảng `transaction_splits(id TEXT PRIMARY KEY, transaction_id TEXT NOT NULL, category_id TEXT NOT NULL, amount INTEGER NOT NULL CHECK (amount > 0), note TEXT)` | Tổng `amount` = `parent.amount` (BR-14) |

## 4. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Tổng hoá đơn `250.000đ`, chia 2 phần `150.000đ` + `50.000đ` | Kiểm hợp lệ trên `SplitCategoriesSheet` | Báo lỗi `ERR_SPLIT_SUM_MISMATCH`: `"Tổng các phần phải bằng 250.000đ"`, nút `"Xác nhận chia"` vô hiệu | Unit test + QA auto | BR-14 · §12 |
| AC2 | Chia `250.000đ` = `150.000đ` (`an_uong`) + `100.000đ` (`mua_sam`) | Bấm `"Xác nhận chia"` → `"Lưu khoản chi"` | Ghi nguyên tử 1 `Transaction` (`hasSplits: true, categoryId: null, amount: 250_000`) + 2 `TransactionSplit` trong `withTransactionAsync`; lỗi SQLite giữa chừng thì rollback cả 2 bảng | Unit test (`sql.js`) + QA auto | BR-14, EC-13 |
| AC3 | Có khoản chia `250.000đ` (`150k` Ăn uống + `100k` Mua sắm) | Xem `HomeScreen` và `ReportScreen` | `HomeScreen` hiện 1 dòng `−250.000đ` với nhãn `"Nhiều danh mục (2)"` (hoặc ghi chú); `DailyAllowanceCard` trừ đúng `250.000đ`; `ReportScreen` cộng `150.000đ` vào Ăn uống và `100.000đ` vào Mua sắm, tổng tâm biểu đồ vẫn là `250.000đ` (không đếm đúp) | Unit test + QA auto | BR-14 · US04 |
| AC4 | Đã chia `250.000đ`, sau đó đổi số tiền cha thành `300.000đ` | Xem `AddExpenseScreen` / `EditTransactionSheet` | Hiện cảnh báo `"Số tiền đã đổi, cần chia lại danh mục"` và vô hiệu nút Lưu cho tới khi khớp lại tổng hoặc bấm `"Bỏ chia nhỏ"` | QA auto | BR-14 |
| AC5 | Xoá mềm khoản cha qua `US06` (và Hoàn tác trong 8 giây) | Xem `ReportScreen` | Các phần chia của khoản đã xoá mềm tự bị loại khỏi báo cáo; bấm Hoàn tác thì cả khoản cha và phần chia hoạt động lại ngay | Unit test (`sql.js`) | BR-90, BR-91 |

## 5. Test case

| # | Kịch bản | Kết quả mong đợi | AC |
| :-: | :--- | :--- | :-: |
| SP1 | `validateSplits(250_000, [{ an_uong: 150_000 }, { mua_sam: 50_000 }])` | `ERR_SPLIT_SUM_MISMATCH` | AC1 |
| SP2 | `validateSplits(250_000, [{ an_uong: 250_000 }])` (chỉ 1 phần) | Từ chối (cần ≥ 2 phần) | AC1 |
| SP3 | `reportByCategory` với 1 khoản thường `50k` (`an_uong`) + 1 khoản chia `250k` (`150k an_uong` + `100k mua_sam`) | `total = 300_000`; `an_uong = 200_000 (67%)`, `mua_sam = 100_000 (33%)` | AC3 |
| SP4 | Trigger lỗi SQLite khi chèn dòng split thứ 2 | Rollback toàn bộ giao dịch cha & split | AC2 |

## 6. Ngoài phạm vi

- Chia nhỏ cho khoản thu (`INCOME`).
- Chia tiền cho nhiều người (thuộc `US15` – Sprint 8a).

## 7. Skill áp dụng khi code

`tech-decision` (§6), `budget-logic` (§4.1, §4.3, §6), `frontend-ui` (§4.3, §6), `design-system` (§4.3, §6), `product-requirements` (§6).

## 8. Câu hỏi mở

Không có.

## 9. Lịch sử thay đổi

| Ngày | Thay đổi | Người sửa |
| :--- | :--- | :--- |
| 01/12/2026 | Tạo PRD `US22b` từ `data-analysis.md` E07, BR-14 & Figma M2+ | Coordinator & PR Lead (Antigravity) |
