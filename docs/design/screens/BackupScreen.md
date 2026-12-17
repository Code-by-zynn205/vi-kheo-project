# Màn hình `BackupScreen`

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng, Nguyễn Diên Tiến · **Cập nhật:** 05/12/2026

- **User Story:** US10 (Done, PR #21 – Sao lưu và khôi phục dữ liệu JSON/CSV) · **Mở rộng US27:** chế độ khôi phục khi mở từ `OnboardingScreen` (`/backup?from=onboarding`)
- **Sprint:** 4 (R2.1 – Done, PR #21)
- **Mã nguồn đã triển khai:** `src/screens/BackupScreen.tsx`
- **Figma:** `screen-inventory.md` M15 (`BackupScreen / Default`, `/ Exported`, `/ RestoreConfirm`, `/ NewerSchemaError`) · Prototype luồng `P16` · đối chiếu lần cuối 05/12/2026
- **Mở từ:** mục "Sao lưu & khôi phục" trong danh sách "Khác" của `SettingsScreen` (`/backup`); hoặc nút `"Khôi phục từ file sao lưu"` trên `OnboardingScreen` (`/backup?from=onboarding`, US27)

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục (từ trên xuống)

1. `TopBar` back-title: "Sao lưu & khôi phục".
2. **Thẻ trạng thái gần nhất:** dòng "Lần sao lưu gần nhất: 01/12/2026 · 42 bản ghi" (hoặc "Chưa từng sao lưu trên máy này"), kèm lưu ý "File sao lưu chứa lịch sử chi tiêu. Chỉ lưu ở nơi riêng tư của bạn."
3. **Thẻ Sao lưu:**
   - Nút chính `Button` (primary): "Xuất file sao lưu (JSON)" — tạo `vi-kheo-YYYYMMDD.json` đầy đủ có kiểm tra toàn vẹn SHA-256 để khôi phục lại (`BR-92`, `BR-128`).
   - Nút phụ `Button` (secondary): "Xuất bảng tính (CSV)" — tạo `vi-kheo-YYYYMMDD.csv` chỉ gồm các giao dịch chưa xoá.
4. **Thẻ Khôi phục:**
   - Mô tả ngắn: "Chọn file sao lưu JSON đã xuất trước đó. Khoản trùng sẽ giữ bản mới hơn."
   - Khung lỗi phiên bản mới hơn (`NewerSchemaError` – chỉ hiện khi gặp `ERR_IMPORT_NEWER_SCHEMA`): nền `--color-warning-light`, viền `--color-danger`, icon `warning` + chữ `--color-danger-text` "Hãy cập nhật app để khôi phục file này".
   - Nút `Button` (secondary): "Chọn file để khôi phục".
5. **Hộp thoại xác nhận (`ConfirmDialog` – `RestoreConfirm`):** hiện bản tóm tắt file chọn ("File ngày 01/12/2026 · 42 giao dịch · 2 ngân sách tháng") với nút "Khôi phục" / "Huỷ".

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Mặc định (`Default`) | Mở từ `SettingsScreen` | Thẻ trạng thái + 2 nút xuất + nút chọn file khôi phục |
| Từ Onboarding (`from=onboarding`, US27) | Mở từ `OnboardingScreen` | `TopBar` tiêu đề `"Khôi phục dữ liệu"`, ẩn thẻ Xuất JSON/CSV, giữ lưu ý riêng tư + nút `"Chọn file để khôi phục"` + `ConfirmDialog`; khôi phục xong đánh dấu `onboardingDoneAt` nguyên tử, làm mới giao diện/nhắc nhở và chuyển sang `HomeScreen` (`/?restoredCount=<n>`) |
| Đang xử lý | Đang tạo file hoặc ghi khôi phục | Khoá đồng bộ các nút hành động (chống bấm 2 lần) |
| Đã xuất (`Exported`) | Xuất JSON/CSV thành công | Mở bảng chia sẻ hệ thống; cập nhật dòng lần gần nhất; `Snackbar` "Đã xuất file vi-kheo-YYYYMMDD.json" (hoặc `.csv`) |
| Xác nhận khôi phục (`RestoreConfirm`) | Đã đọc và kiểm tra SHA-256 file JSON hợp lệ | `ConfirmDialog` hiện số giao dịch & ngân sách tháng + "Khôi phục" / "Huỷ" |
| Khôi phục xong | Ghi nguyên tử thành công | Đồng bộ lại lịch nhắc, cập nhật lần gần nhất, `Snackbar` "Đã khôi phục <n> bản ghi" |
| Lỗi phiên bản mới hơn (`NewerSchemaError`) | `file.schemaVersion > currentSchemaVersion` (`EC-23`) | Hộp cảnh báo lỗi `ERR_IMPORT_NEWER_SCHEMA`: "Hãy cập nhật app để khôi phục file này" |
| Lỗi file hỏng / đọc ghi | File không phải JSON Ví Khéo, sai checksum hoặc lỗi xuất/khôi phục | `Snackbar` "File sao lưu không hợp lệ hoặc bị hỏng" · "Chưa xuất được file sao lưu. Thử lại." · "Chưa khôi phục được dữ liệu. Thử lại." |

## 3. Thao tác

| Thao tác | Kết quả |
| :--- | :--- |
| Bấm "Xuất file sao lưu (JSON)" | Sinh `vi-kheo-YYYYMMDD.json`, ghi `BackupRecord`, mở bảng chia sẻ |
| Bấm "Xuất bảng tính (CSV)" | Sinh `vi-kheo-YYYYMMDD.csv` (chỉ giao dịch chưa xoá), ghi `BackupRecord`, mở bảng chia sẻ |
| Bấm "Chọn file để khôi phục" | Mở bộ chọn file hệ thống -> đọc & kiểm tra SHA-256 -> hiện hộp xác nhận hoặc báo lỗi |
| Bấm "Khôi phục" trong hộp xác nhận | Nâng cấp schema nếu cũ hơn, gộp theo `updatedAt` mới hơn trong `withTransactionAsync` (`BR-93`) |

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | "Sao lưu & khôi phục" (hoặc "Khôi phục dữ liệu" khi `from=onboarding`) |
| Lần gần nhất / Chưa sao lưu | "Lần sao lưu gần nhất: <dd/mm/yyyy> · <n> bản ghi" · "Chưa từng sao lưu trên máy này" |
| Lưu ý riêng tư | "File sao lưu chứa lịch sử chi tiêu. Chỉ lưu ở nơi riêng tư của bạn." |
| Nút xuất JSON / CSV | "Xuất file sao lưu (JSON)" · "Xuất bảng tính (CSV)" |
| Nút khôi phục | "Chọn file để khôi phục" |
| Hộp xác nhận | "Khôi phục dữ liệu?" · "Khôi phục" · "Huỷ" |
| Lỗi phiên bản mới hơn | "Hãy cập nhật app để khôi phục file này" |
| Lỗi file hỏng / thao tác | "File sao lưu không hợp lệ hoặc bị hỏng" · "Chưa xuất được file sao lưu. Thử lại." · "Chưa khôi phục được dữ liệu. Thử lại." |

## 5. Ngoài phạm vi

- Tự động sao lưu lên đám mây / Google Drive (thuộc R3 – `US17`).
- Mã hoá bằng mật khẩu riêng (cân nhắc sau R2).
