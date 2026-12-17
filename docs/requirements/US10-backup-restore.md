# PRD – US10: Sao lưu và khôi phục dữ liệu (JSON / CSV)

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Đã duyệt (đã triển khai & đối chiếu PR #21) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên, tôi muốn sao lưu dữ liệu ra file JSON/CSV và khôi phục lại, để không mất dữ liệu khi đổi hoặc cài lại điện thoại. |
| Nguồn | F17 · EC-10 · BR-92, BR-93, BR-128 · EC-23 · ADR-05 – `docs/discovery/06-journey-features.md` |
| Ưu tiên · Story Point · Sprint | Could → Sprint 4 (R2.1) · 5 SP |
| Màn hình | `docs/design/screens/BackupScreen.md` · `SettingsScreen.md` (thêm dòng "Sao lưu & khôi phục" trong mục "Khác") |
| Phụ thuộc | US01, US02, US19, **ADR-05** (`docs/architecture/ADR-05-backup-export.md`) |
| Dữ liệu | `data-analysis.md` E01, E02, E04, E05, E19 (`BackupRecord`); BR-92, BR-93, BR-128; EC-10, EC-13, EC-23; `ERR_IMPORT_NEWER_SCHEMA` |

## 1. Bối cảnh

Ở R1/R2 dữ liệu chỉ nằm trên máy (ADR-02). Mất điện thoại, đổi máy hoặc lỡ gỡ app sẽ mất sạch dữ liệu chi tiêu (`EC-10`). `US10` cho phép xuất file sao lưu toàn vẹn (`vi-kheo-YYYYMMDD.json`) để khôi phục an toàn và xuất bảng tính (`vi-kheo-YYYYMMDD.csv`) để tự đối chiếu trên Excel/Sheets.

## 2. Luồng thao tác chính

1. Mở `SettingsScreen` → mục "Khác" → bấm "Sao lưu & khôi phục" → `BackupScreen`.
2. Bấm **"Xuất file sao lưu (JSON)"**: sinh file `vi-kheo-YYYYMMDD.json` (kèm `schemaVersion`, `exportedAt`, `checksum` SHA-256, không chứa `installId` hay dữ liệu định danh – `BR-128`), ghi 1 bản ghi `BackupRecord`, mở bảng chia sẻ hệ thống.
3. Bấm **"Xuất bảng tính (CSV)"**: sinh file `vi-kheo-YYYYMMDD.csv` (UTF-8 BOM, chỉ gồm giao dịch `deletedAt IS NULL` – `BR-92`), ghi `BackupRecord`, mở bảng chia sẻ.
4. Bấm **"Chọn file để khôi phục"**: chọn file JSON → kiểm tra định dạng, checksum và `schemaVersion`:
   - Nếu `file.schemaVersion > currentSchemaVersion` → từ chối với thông báo `"Hãy cập nhật app để khôi phục file này"` (`ERR_IMPORT_NEWER_SCHEMA`, `EC-23`).
   - Nếu hợp lệ → hiện `ConfirmDialog` tóm tắt số giao dịch & ngân sách → người dùng bấm `"Khôi phục"` → nâng cấp payload nếu `schemaVersion` cũ hơn, gộp vào SQLite trong một `withTransactionAsync` duy nhất (trùng `id` / `month` giữ bản có `updatedAt` mới hơn – `BR-93`), ghi `BackupRecord`.

## 3. Dữ liệu

| Thực thể | Đọc / Ghi | Trường dùng | Theo |
| :--- | :--- | :--- | :--- |
| E01 `Transaction` | R C U | Xuất đầy đủ (JSON) / chưa xoá (CSV); khôi phục gộp theo `id` & `updatedAt` mới hơn | BR-92, BR-93 |
| E02 `MonthlyBudget` | R C U | Xuất (JSON); khôi phục gộp theo `month` & `updatedAt` mới hơn | BR-92, BR-93 |
| E04 `Settings`, E05 `AppMeta` | R U | Xuất `settings` & `firstOpenDate` (không xuất `installId` – BR-128); khôi phục giữ `firstOpenDate` sớm hơn | BR-128 |
| E19 `BackupRecord` | C R | Bảng SQLite mới (migration v2/v3): `id`, `kind`, `created_at`, `schema_version`, `record_count`, `checksum` | `data-analysis.md` E19 |

## 4. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Có giao dịch đang hoạt động, giao dịch đã xoá mềm và ngân sách tháng | Bấm "Xuất file sao lưu (JSON)" | Sinh `vi-kheo-YYYYMMDD.json` chứa đủ dữ liệu + `schemaVersion` + `checksum`, không chứa `installId`; ghi `BackupRecord (EXPORT_JSON_FULL)`; mở bảng chia sẻ | Unit test + QA auto + điện thoại | BR-92, BR-128, ADR-05 |
| AC2 | Có 2 giao dịch hoạt động (1 chi có ghi chú chứa dấu phẩy/nháy kép, 1 thu) và 1 giao dịch đã xoá mềm | Bấm "Xuất bảng tính (CSV)" | Sinh `vi-kheo-YYYYMMDD.csv` (UTF-8 BOM) chỉ gồm 2 giao dịch chưa xoá, escape CSV đúng chuẩn, không chứa dữ liệu định danh; ghi `BackupRecord (EXPORT_CSV)` | Unit test + QA auto | BR-92, BR-128 |
| AC3 | File JSON có `schemaVersion > currentSchemaVersion` | Chọn file để khôi phục | Từ chối ngay, hiện lỗi `"Hãy cập nhật app để khôi phục file này"` (`ERR_IMPORT_NEWER_SCHEMA`), không sửa DB | Unit test + QA auto | BR-93, EC-23 |
| AC4 | File JSON hỏng cú pháp hoặc sai `checksum` | Chọn file để khôi phục | Báo `"File sao lưu không hợp lệ hoặc bị hỏng"`, không sửa DB | Unit test + QA auto | ADR-05 |
| AC5 | DB hiện có giao dịch `id=tx1` (`updatedAt = 10:00`) và file JSON có `id=tx1` (`updatedAt = 12:00`) + `id=tx2` mới | Xác nhận khôi phục | `tx1` cập nhật theo bản `12:00` mới hơn; `tx2` được thêm mới; nếu file cũ hơn (`08:00`) thì giữ nguyên bản trên máy (`10:00`); chạy nguyên tử trong `withTransactionAsync` | Unit test (`sql.js`) + QA auto | BR-93, EC-13 |
| AC6 | File JSON có `schemaVersion` cũ hơn bản app hiện tại | Xác nhận khôi phục | Tự nâng cấp payload qua `upgradeBackupPayload()` trước khi ghi gộp thành công | Unit test | BR-93 |
| AC7 | Lỗi SQLite xảy ra giữa quá trình khôi phục | Khôi phục thất bại | Rollback toàn bộ giao dịch (không khôi phục nửa vời), hiện Snackbar báo lỗi | Unit test (`sql.js`) | EC-13 |

## 5. Test case

| # | Tình huống | Kết quả mong đợi | AC |
| :-: | :--- | :--- | :-: |
| B1 | Xuất JSON rồi khôi phục lên DB trống hoàn toàn | Mọi giao dịch, ngân sách, `firstOpenDate` khớp 100% | AC1, AC5 |
| B2 | Xuất CSV có ghi chú `"Cơm, \"ngon\"\nxuống dòng"` và 1 bản ghi `deletedAt != null` | Escape CSV hợp lệ theo RFC 4180, bỏ bản ghi đã xoá | AC2 |
| B3 | Nhập JSON `schemaVersion = 999` | Trả mã `ERR_IMPORT_NEWER_SCHEMA`, DB không đổi | AC3 |
| B4 | Gộp xung đột `id`: bản file mới hơn thắng, bản file cũ hơn thua | Đúng theo `updatedAt` ở cả `transactions` và `monthly_budgets` | AC5 |
| B5 | Nâng cấp payload `schemaVersion = 1` lên `schemaVersion = current` | Khôi phục sạch không mất trường | AC6 |

## 6. Ngoài phạm vi

- Tự động sao lưu lên Google Drive / máy chủ (thuộc R3 – `US17`).
- Mã hoá file bằng mật khẩu người dùng tự đặt.

## 7. Skill áp dụng khi code

| Skill | Mục | Dùng cho |
| :--- | :--- | :--- |
| `tech-decision` | 6 | Tuân ADR-05 (`expo-file-system`, `expo-sharing`, `expo-document-picker`), cập nhật `technical-design.md` §6 |
| `budget-logic` | 4.1, 6 | Hàm thuần `src/logic/backup.ts` + migration bảng `backup_records` + `src/storage/backup.ts` |
| `frontend-ui` | 4, 6 | `BackupScreen`, nối từ `SettingsScreen` |
| `design-system` | 4.2, 4.3, 6 | `TopBar`, `Button`, `ConfirmDialog`, `Snackbar` |

## 8. Câu hỏi mở

Không còn (ADR-05 đã đề xuất rõ phương án kỹ thuật).

## 9. Lịch sử thay đổi

| Ngày | Thay đổi | Người sửa | Đã báo người code |
| :--- | :--- | :--- | :--- |
| 01/12/2026 | Tạo PRD từ `data-analysis.md` E19, BR-92/93/128, `BackupScreen.md` & ADR-05 | Coordinator & PR Lead (Antigravity) | — |
