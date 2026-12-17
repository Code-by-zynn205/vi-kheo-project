# PRD – US24: Gắn nhãn (`#tag`), tìm kiếm & lọc giao dịch

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Đã duyệt (đã triển khai & đối chiếu PR #22) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên, tôi muốn gắn nhãn (`#tag`) cho các khoản chi/thu (như `#do-an`, `#cuoi-tuan`) và tìm kiếm/lọc nhanh trên Lịch sử theo từ khoá, danh mục, nhãn hoặc khoảng ngày, để tra cứu lại dễ dàng khi dữ liệu nhiều dần. |
| Nguồn | F29 · `data-analysis.md` E08 (`Tag`, `TransactionTag`) · `ERR_NAME_DUPLICATE` · Figma M15 (`TagPickerSheet`) · `HistoryScreen.md` §5 |
| Ưu tiên · Story Point · Sprint | Sprint 6 (R2.2) · 3 SP |
| Màn hình | `docs/design/screens/TagPickerSheet.md` · `HistoryScreen.md` (mở rộng thanh tìm kiếm/lọc) · `AddExpenseScreen.md` |
| Phụ thuộc | US01, US06, US08 (`HistoryScreen`) |
| Dữ liệu | `data-analysis.md` E01, E08 (`Tag`, `TransactionTag`); `ERR_NAME_DUPLICATE`; BR-91 |

## 1. Bối cảnh

Sau 1–2 tháng ghi chép, duyệt từng ngày bằng `‹`/`›` để tìm lại một khoản cụ thể (ví dụ "đóng quỹ lớp" hoặc "các khoản đi Đà Lạt") trở nên chậm. `US24` thêm hệ thống nhãn gọn nhẹ (tối đa 5 nhãn/khoản – `E08`) và thanh tìm kiếm + bộ lọc ngay trên `HistoryScreen`.

## 2. Luồng thao tác chính

1. Trên `AddExpenseScreen` hoặc `EditTransactionSheet`, chạm chip `"Gắn nhãn"` → mở `TagPickerSheet`: tìm hoặc tạo nhanh nhãn mới (`1`–`20` ký tự, tự bỏ dấu `#` đầu), chạm `TagChip` để bật/tắt (tối đa 5 nhãn/khoản).
2. Trên `HistoryScreen`, gõ từ khoá vào `"Tìm theo ghi chú, nhãn..."` (hỗ trợ khớp không phân biệt hoa/thường và không dấu tiếng Việt, ví dụ gõ `"com"` vẫn khớp `"Cơm trưa"`) hoặc mở bộ lọc chọn `Loại` / `Danh mục` / `Nhãn` / `Khoảng ngày`.
3. Hiển thị số lượng khớp, tổng chi, tổng thu của kết quả lọc và danh sách `TransactionItem` kèm `TagChip` nhỏ; bấm `"Xoá bộ lọc"` quay lại chế độ `DateNavigator` theo từng ngày như `US08`.

## 3. Dữ liệu

| Thực thể | Đọc / Ghi | Trường chính | Quy tắc |
| :--- | :--- | :--- | :--- |
| E08 `Tag` | C R U D | `tags(id TEXT PRIMARY KEY, name TEXT NOT NULL, normalized_name TEXT NOT NULL UNIQUE, color TEXT NOT NULL, created_at TEXT NOT NULL)` | `1`–`20` ký tự, duy nhất không phân biệt hoa/thường (`ERR_NAME_DUPLICATE`) |
| E08 `TransactionTag` | C R D | `transaction_tags(transaction_id TEXT NOT NULL, tag_id TEXT NOT NULL, PRIMARY KEY (transaction_id, tag_id))` | Tối đa 5 nhãn / giao dịch |

## 4. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Ở `TagPickerSheet` | Gõ `"#cuoi-tuan  "` rồi bấm tạo | Tự bỏ `#` đầu và trim → lưu nhãn `name = "cuoi-tuan"`; nếu tạo lại `"CUOI-TUAN"` báo lỗi `ERR_NAME_DUPLICATE` (`"Tên này đã có"`) | Unit test + QA auto | E08 · §12 |
| AC2 | Đã chọn 5 nhãn cho 1 giao dịch | Cố chọn nhãn thứ 6 | Bị chặn, hiện `"Tối đa 5 nhãn mỗi khoản"` | Unit test + QA auto | E08 |
| AC3 | Có khoản chi `"Cơm trưa"` gắn nhãn `#can-tin` và khoản `"Cà phê"` | Gõ `"com"` hoặc lọc nhãn `#can-tin` trên `HistoryScreen` | Chỉ hiện khoản `"Cơm trưa"`, dòng tóm tắt cộng đúng tổng chi/thu của tập kết quả; giao dịch đã xoá mềm (`deletedAt != null`) không bao giờ hiện | Unit test + QA auto | BR-91 · `TagPickerSheet.md` |
| AC4 | Kết hợp nhiều bộ lọc (ví dụ Loại = `Chi` + Danh mục = `Ăn uống` + từ khoá) không khớp khoản nào | Xem kết quả | Hiện `EmptyState` `"Không tìm thấy khoản nào phù hợp"` + nút `"Xoá bộ lọc"` → bấm quay về chế độ duyệt từng ngày | QA auto | `TagPickerSheet.md` §3 |
| AC5 | Đang mở bộ lọc trên `HistoryScreen`, bấm một khoản để sửa/xoá qua `US06` | Lưu / xoá xong | Danh sách lọc và tổng chi/thu tự làm mới theo dữ liệu mới nhất | QA auto | US06 + US08 |

## 5. Test case

| # | Kịch bản | Kết quả mong đợi | AC |
| :-: | :--- | :--- | :-: |
| TG1 | `normalizeTagName('#  Đồ Án  ')` | `name: 'Đồ Án'`, `normalized: 'do an'` | AC1 |
| TG2 | Tạo 2 nhãn `'do-an'` và `'DO-AN'` | Lần 2 trả `ERR_NAME_DUPLICATE` | AC1 |
| TG3 | `filterTransactions` với từ khoá không dấu `"com trua"`, lọc nhãn `#can-tin`, loại `EXPENSE` | Khớp đúng bản ghi, bỏ bản đã xoá mềm | AC3 |

## 6. Ngoài phạm vi

- Báo cáo biểu đồ riêng theo nhãn, quản lý đổi màu nhãn tự do.

## 7. Skill áp dụng khi code

`tech-decision` (§6), `budget-logic` (§4.1, §6), `frontend-ui` (§4.3, §6), `design-system` (§4.3, §6), `product-requirements` (§6).

## 8. Câu hỏi mở

Không có.

## 9. Lịch sử thay đổi

| Ngày | Thay đổi | Người sửa |
| :--- | :--- | :--- |
| 01/12/2026 | Tạo PRD `US24` từ `data-analysis.md` E08, Figma M15 & `HistoryScreen.md` §5 | Coordinator & PR Lead (Antigravity) |
