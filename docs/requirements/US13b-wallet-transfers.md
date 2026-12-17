# PRD – US13b: Chuyển tiền giữa ví & đối chiếu số dư thực tế (`ADJUSTMENT`)

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Đã duyệt (đã triển khai & đối chiếu PR #32) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên dùng nhiều ví, tôi muốn ghi nhận chuyển tiền giữa các ví (như rút tiền mặt từ ngân hàng hoặc gửi vào ví tiết kiệm) và đối chiếu số dư thực tế khi bị lệch lẻ, mà không làm sai báo cáo chi tiêu theo danh mục. |
| Nguồn | F20 · `data-analysis.md` E01 (`TRANSFER_OUT`, `TRANSFER_IN`, `ADJUSTMENT`, `transferPeerId`) · BR-02, BR-15, BR-30 – BR-33, BR-36 · EC-17 · `ERR_TRANSFER_SAME_WALLET` · Figma M8 (`P10`) |
| Ưu tiên · Story Point · Sprint | Sprint 8b (R2.3) · 3 SP |
| Màn hình | `docs/design/screens/WalletListScreen.md` (§1.3 `WalletDetailScreen`, `TransferSheet`, `ReconcileSheet`) |
| Phụ thuộc | US13a (`wallets`), US04 (`reportByCategory`), US03 (`computeDailyAllowance`) |
| Dữ liệu | `data-analysis.md` E01 (`TRANSFER_OUT`, `TRANSFER_IN`, `ADJUSTMENT`, `transfer_peer_id`); BR-15, BR-30 – BR-33, BR-36; EC-17 |

## 1. Bối cảnh

Rút `500.000đ` tiền mặt từ tài khoản ngân hàng không phải là "chi tiêu" và cũng không phải "thu nhập". Theo mô hình giao dịch đối ứng của YNAB & Actual Budget (`data-analysis.md` §1), một lệnh chuyển tiền là **1 cặp 2 bản ghi `TRANSFER_OUT` + `TRANSFER_IN`** trỏ chéo qua `transferPeerId`, luôn tạo / sửa / xoá nguyên khối (`BR-30`, `EC-17`). Riêng chuyển từ ví tính ngân sách sang ví ngoài ngân sách (`SAVINGS`) được tính là tiền ra khỏi quỹ (`BR-33`), còn đối chiếu số dư sinh `ADJUSTMENT` không vào báo cáo và không vào hạn mức ngày (`BR-15`, `BR-36`).

## 2. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Ở `TransferSheet`, chọn ví nguồn = ví đích | Bấm Lưu | Báo lỗi `ERR_TRANSFER_SAME_WALLET`: `"Chọn hai ví khác nhau"`, khoá nút Lưu | Unit test + QA auto | BR-31 · §12 |
| AC2 | Chuyển `500.000đ` từ `"Ngân hàng"` (`includeInBudget = true`) sang `"Tiền mặt"` (`includeInBudget = true`) | Bấm chuyển tiền | Trong `withTransactionAsync` tạo cặp `TRANSFER_OUT` + `TRANSFER_IN` trỏ chéo `transferPeerId`; số dư Ngân hàng giảm `500k`, Tiền mặt tăng `500k`; **hạn mức ngày và báo cáo danh mục KHÔNG ĐỔI** (`BR-32`); hiển thị dạng `"Ngân hàng → Tiền mặt"` không dấu `+/−` (`BR-02`) | Unit test (`sql.js`) + QA auto | BR-02, BR-30, BR-32 |
| AC3 | Chuyển `500.000đ` từ `"Ngân hàng"` (`includeInBudget = true`) sang `"Tiết kiệm"` (`includeInBudget = false`) | Tính `computeDailyAllowance` | Coi như **tiền ra khỏi quỹ `500.000đ`** (hạn mức ngày giảm tương ứng); chiều ngược lại từ Tiết kiệm → Ngân hàng cộng `+500.000đ` vào quỹ (`BR-33`); cả 2 chiều đều không vào báo cáo danh mục | Unit test | BR-33 |
| AC4 | **EC-17:** Sửa số tiền `TRANSFER_OUT` từ `500.000đ` → `600.000đ` (hoặc xoá mềm / Hoàn tác) | Kiểm bản ghi đối ứng `TRANSFER_IN` | Bản ghi đối ứng tự cập nhật thành `600.000đ` (hoặc xoá mềm / khôi phục cùng lúc trong `withTransactionAsync`) | Unit test (`sql.js`) | BR-30, EC-17 |
| AC5 | Ví `"Tiền mặt"` trên app đang là `420.000đ`, thực tế trong ví có `450.000đ` | Mở `ReconcileSheet`, nhập `450.000đ` và xác nhận | Sinh 1 bản ghi `ADJUSTMENT` chênh lệch `+30.000đ` đưa số dư ví thành `450.000đ`; **không ảnh hưởng báo cáo danh mục và không ảnh hưởng hạn mức ngày** (`BR-15`, `BR-36`) | Unit test + QA auto | BR-15, BR-36 |

## 3. Ngoài phạm vi

- Chuyển tiền khác đơn vị tiền tệ (chỉ VND).
