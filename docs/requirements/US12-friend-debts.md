# PRD – US12: Vay mượn bạn bè & nhắc đến hạn

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Chờ duyệt (xác nhận giả thuyết N5 qua phỏng vấn trước khi vào Sprint 8a) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 01/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên, tôi muốn ghi lại khoản mình vay bạn hoặc bạn mượn mình, theo dõi trả từng phần và được nhắc trước hạn 1 ngày, mà không làm sai lệch hạn mức chi tiêu hằng ngày. |
| Nguồn | F19 · Giả thuyết `N5` · Q10 · `data-analysis.md` E14, E15 (`Debt`, `DebtPayment`) · BR-70 – BR-75, BR-123 · EC-20 · `ERR_DEBT_OVERPAY` · Figma M11 (`P14`) |
| Ưu tiên · Story Point · Sprint | Sprint 8a (R2.3) · 5 SP |
| Màn hình | `docs/design/screens/DebtListScreen.md` (M11 — 11 khung) |
| Phụ thuộc | US01, US05 (thông báo cục bộ cho BR-123) |
| Dữ liệu | `data-analysis.md` E14 (`Debt`), E15 (`DebtPayment`), E01 (`debtId`, `source = 'DEBT'`); BR-70 – BR-75, BR-123, BR-127; EC-20; `ERR_DEBT_OVERPAY` |

## 1. Bối cảnh

Theo giả thuyết N5 (`00-research-log.md`), sinh viên thường mượn bạn bè vài trăm nghìn cuối tháng hoặc cho bạn mượn lặt vặt rồi quên. Quy tắc quan trọng nhất là **BR-72 / BR-73 (Q10)**: tiền đi vay **không phải thu nhập** (không được cộng vào hạn mức ngày để tiêu), và tiền cho vay / trả nợ **không phải khoản chi tiêu** (không vào báo cáo danh mục), trừ khi người dùng chủ động xoá nợ cho bạn và chọn ghi nhận vào mục "Khác" (`BR-75`).

## 2. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Khoản vay gốc `500.000đ` (`OPEN`) | Ghi trả lần 1 `200.000đ` → trả lần 2 `300.000đ` | Sau lần 1: còn lại `300.000đ`, `status = PARTIALLY_PAID`; sau lần 2: còn lại `0đ`, `status = SETTLED` | Unit test + QA auto | BR-70 · mục 9.3 |
| AC2 | Khoản vay còn lại `300.000đ` | Nhập trả `350.000đ` | Báo lỗi `ERR_DEBT_OVERPAY`: `"Chỉ còn nợ 300.000đ"`, khoá nút Lưu | Unit test + QA auto | BR-71 · §12 |
| AC3 | **EC-20:** Khoản đã `SETTLED` (trả 2 lần `200k` + `300k`) | Xoá lần trả thứ nhất (`200k`) | Còn lại tự tính thành `200.000đ` và trạng thái quay về `PARTIALLY_PAID` | Unit test (`sql.js`) | EC-20 · mục 9.3 |
| AC4 | Tạo khoản vay `I_OWE` `500.000đ` và cho vay `OWED_TO_ME` `200.000đ` | Kiểm `computeDailyAllowance` & `reportByCategory` | Cả hạn mức ngày lẫn báo cáo danh mục **KHÔNG ĐỔI** | Unit test | BR-72, BR-73, Q10 |
| AC5 | Khoản `OPEN` có `dueDate = 2026-11-15`, hôm nay `2026-11-16` | Xem `DebtListScreen` / `DebtDetailScreen` | Trạng thái hiển thị tính ra là `OVERDUE` (`"Quá hạn"` — không lưu vào cột `status`); lịch nhắc hẹn trước hạn 1 ngày và tối đa 1 lần / 3 ngày khi quá hạn | Unit test + QA auto | BR-74, BR-123, BR-127 |
| AC6 | Khoản `OWED_TO_ME` còn nợ `150.000đ` | Bấm `"Xoá nợ"` và bật `"Ghi nhận phần còn lại vào khoản chi danh mục Khác"` | Chuyển `FORGIVEN` và tạo 1 `Transaction` chi `150.000đ` danh mục `khac` (`source = 'DEBT'`) trong cùng `withTransactionAsync` | Unit test (`sql.js`) + QA auto | BR-75 |

## 3. Ngoài phạm vi

- Vay ngân hàng có lãi suất, thẻ tín dụng (`F15`), tự gửi SMS nhắc nợ.
