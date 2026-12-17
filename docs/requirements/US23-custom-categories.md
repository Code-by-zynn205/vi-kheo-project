# PRD – US23: Quản lý danh mục tự tạo (2 cấp), gộp danh mục & danh mục khoản thu

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Đã duyệt (đã triển khai & đối chiếu PR #28) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên, tôi muốn tự tạo danh mục chi/thu riêng (tối đa 2 cấp), ẩn hoặc gộp các danh mục trùng lặp (có hoàn tác 24 giờ), để báo cáo phản ánh đúng thói quen chi tiêu cá nhân. |
| Nguồn | F28 · `data-analysis.md` E03 (R2), BR-40 – BR-43, EC-22, `ERR_NAME_DUPLICATE` · `US07` §6 · Figma M13 |
| Ưu tiên · Story Point · Sprint | Sprint 7 (R2.2b) · 5 SP |
| Màn hình | `docs/design/screens/CategoryManageScreen.md` (M13 — 5 khung) · `AddExpenseScreen.md` · `ReportScreen.md` |
| Phụ thuộc | US01, US04 (`reportByCategory`), US07 (`INCOME`) |
| Dữ liệu | `data-analysis.md` E03 (`categories` SQLite, `parentId`, `hidden`, `isSystem`, `kind`); bảng log gộp `category_merges` (hoàn tác 24h – BR-42); BR-40 – BR-43; EC-22 |

## 1. Bối cảnh

6 danh mục cố định giúp sinh viên mới bắt đầu ngay trong 5 giây (US01). Khi dùng dài hạn, sinh viên muốn tách sâu hơn (ví dụ "Cà phê" là danh mục con của "Ăn uống", hoặc "Học bổng", "Làm thêm", "Gia đình" cho khoản thu). `US23` chuyển danh mục từ hằng số sang bảng SQLite `categories` (seed sẵn 6 mục chi + mục thu mặc định `thu_nhap`, giữ bất biến mã `id` hệ thống – `BR-40`).

## 2. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Nâng cấp từ R1 lên `US23` | Chạy migration SQLite | Tạo bảng `categories` và seed sẵn 6 danh mục chi (`an_uong`..`khac`, `isSystem = 1`) + 1 danh mục thu mặc định (`thu_nhap`, `isSystem = 1`); mọi giao dịch cũ vẫn khớp 100% `categoryId`, mã hệ thống không đổi | Unit test (`sql.js`) | BR-40 |
| AC2 | Ở `CategoryFormScreen` | Tạo danh mục `"Cà phê"` (`EXPENSE`, cha = `an_uong`) | Lưu thành công với UUID; không cho phép chọn `"Cà phê"` làm cha của danh mục thứ 3 (tối đa 2 cấp); tạo trùng `"cà phê"` cùng cha/cùng `kind` báo `ERR_NAME_DUPLICATE` (`"Tên này đã có"`) | Unit test + QA auto | E03 · §12 |
| AC3 | Danh mục tự tạo A chưa có giao dịch vs danh mục B đã có 3 giao dịch vs danh mục hệ thống `an_uong` | Bấm `"Xoá danh mục"` | A xoá được; B bị chặn xoá, hiện `CategoryHideDialog` gợi ý `"Ẩn danh mục"`; `an_uong` (`isSystem`) không có nút xoá, chỉ cho ẩn/sửa tên hiển thị | Unit test + QA auto | BR-40, BR-41 |
| AC4 | Danh mục A bị ẩn (`hidden = 1`) | Mở `AddExpenseScreen` và `ReportScreen` | A ẩn khỏi lưới chọn trên `AddExpenseScreen`, nhưng các giao dịch lịch sử của A **vẫn hiển thị đầy đủ** trong `ReportScreen` và `HistoryScreen` | QA auto | E03 (`hidden`) |
| AC5 | Có `"Cà phê"` là con của `"Ăn uống"` (`50.000đ` ở Cà phê + `100.000đ` ở Ăn uống) | Xem `ReportScreen` | Báo cáo theo danh mục cha `"Ăn uống"` cộng dồn = **`150.000đ`** (`BR-43`); bấm chi tiết thấy cả giao dịch cha và con | Unit test + QA auto | BR-43 |
| AC6 | Gộp danh mục A vào danh mục B (cùng `kind`, A có giao dịch & hạn mức) | Xác nhận trên `CategoryMergeDialog` | Trong `withTransactionAsync`: chuyển toàn bộ `transactions`, `transaction_splits`, `recurring_rules` của A sang B, cộng dồn `category_budgets` (EC-22), ẩn A, lưu snapshot hoàn tác trong `category_merges` (hiệu lực 24h); bấm `"Hoàn tác"` trong 24h khôi phục chính xác trạng thái trước khi gộp | Unit test (`sql.js`) + QA auto | BR-42, EC-22 |
| AC7 | Tạo thêm 2 danh mục thu `"Gia đình"`, `"Làm thêm"` | Chuyển sang chế độ `"Thu"` trên `AddExpenseScreen` | Hiện chip chọn danh mục thu (mặc định `thu_nhap` hoặc không bắt buộc), giữ tương thích ngược với khoản thu cũ có `categoryId = null` | QA auto | US07 §6 · E03 |

## 3. Ngoài phạm vi

- Danh mục 3 cấp trở lên; đồng bộ danh mục hệ thống từ server (`SystemCategory` thuộc R3 – `US18c`).
