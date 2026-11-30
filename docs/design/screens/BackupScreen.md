# Màn hình `BackupScreen`

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Đề xuất (từ Figma đợt 3 M15) · **Phụ trách:** Nguyễn Diên Tiến, Lê Thị Nhật Vy · **Cập nhật:** 01/12/2026

- **User Story:** US10 (Sao lưu và khôi phục dữ liệu)
- **Sprint:** 4 (R2.1)
- **Figma:** `screen-inventory.md` M15 (`BackupScreen / Default`, `/ Exported`, `/ RestoreConfirm`, `/ NewerSchemaError`) · Prototype luồng `P16`
- **Mở từ:** mục "Sao lưu & khôi phục" trong danh sách "Khác" của `SettingsScreen`

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục (từ trên xuống)

1. `TopBar` back-title: "Sao lưu & khôi phục".
2. **Thẻ trạng thái gần nhất:** dòng "Lần sao lưu gần nhất: 01/12/2026 · 42 giao dịch" (hoặc "Chưa từng sao lưu trên máy này"), kèm lưu ý "File sao lưu chứa lịch sử chi tiêu. Chỉ lưu ở nơi riêng tư của bạn."
3. **Thẻ Sao lưu:**
   - Nút chính `Button` (primary): "Xuất file sao lưu (JSON)" — tạo `vi-kheo-YYYYMMDD.json` đầy đủ để khôi phục lại (`BR-92`, `BR-128`).
   - Nút phụ `Button` (secondary): "Xuất bảng tính (CSV)" — tạo `vi-kheo-YYYYMMDD.csv` chỉ gồm giao dịch chưa xoá.
4. **Thẻ Khôi phục:**
   - Mô tả ngắn: "Chọn file sao lưu JSON đã xuất trước đó. Khoản trùng sẽ giữ bản mới hơn."
   - Nút `Button` (secondary): "Chọn file để khôi phục".
5. **Hộp thoại xác nhận (`ConfirmDialog` – `RestoreConfirm`):** hiện bản tóm tắt file chọn ("File ngày 01/12/2026 · 42 giao dịch · 2 ngân sách tháng") với nút "Khôi phục" / "Huỷ".

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Mặc định (`Default`) | Chưa xuất / đã có lịch sử sao lưu | Thẻ trạng thái + 2 nút xuất + nút chọn file khôi phục |
| Đang xử lý | Đang tạo file hoặc ghi khôi phục | Nút tương ứng vô hiệu (chống bấm 2 lần) |
| Đã xuất (`Exported`) | Xuất JSON/CSV thành công | Mở bảng chia sẻ hệ thống; cập nhật dòng lần gần nhất; `Snackbar` "Đã xuất file vi-kheo-YYYYMMDD.json" (hoặc `.csv`) |
| Xác nhận khôi phục (`RestoreConfirm`) | Đã đọc file JSON hợp lệ | `ConfirmDialog` hiện số bản ghi sẽ gộp + "Khôi phục" / "Huỷ" |
| Khôi phục xong | Ghi nguyên tử thành công | `Snackbar` "Đã khôi phục <n> bản ghi" |
| Lỗi phiên bản mới hơn (`NewerSchemaError`) | `file.schemaVersion > currentSchemaVersion` (`EC-23`) | Hộp cảnh báo lỗi `ERR_IMPORT_NEWER_SCHEMA`: "Hãy cập nhật app để khôi phục file này" |
| Lỗi file hỏng / đọc ghi | File không phải JSON Ví Khéo hoặc sai checksum | `Snackbar` "File sao lưu không hợp lệ hoặc bị hỏng" |

## 3. Thao tác

| Thao tác | Kết quả |
| :--- | :--- |
| Bấm "Xuất file sao lưu (JSON)" | Sinh `vi-kheo-YYYYMMDD.json`, ghi `BackupRecord`, mở bảng chia sẻ |
| Bấm "Xuất bảng tính (CSV)" | Sinh `vi-kheo-YYYYMMDD.csv` (chỉ giao dịch chưa xoá), ghi `BackupRecord`, mở bảng chia sẻ |
| Bấm "Chọn file để khôi phục" | Mở bộ chọn file hệ thống → đọc & kiểm tra → hiện hộp xác nhận hoặc báo lỗi |
| Bấm "Khôi phục" trong hộp xác nhận | Nâng cấp schema nếu cũ hơn, gộp theo `updatedAt` mới hơn trong `withTransactionAsync` (`BR-93`) |

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | "Sao lưu & khôi phục" |
| Chưa sao lưu | "Chưa từng sao lưu trên máy này" |
| Lưu ý riêng tư | "File sao lưu chứa lịch sử chi tiêu. Chỉ lưu ở nơi riêng tư của bạn." |
| Nút xuất JSON | "Xuất file sao lưu (JSON)" |
| Nút xuất CSV | "Xuất bảng tính (CSV)" |
| Nút khôi phục | "Chọn file để khôi phục" |
| Hộp xác nhận | "Khôi phục dữ liệu?" · "Khôi phục" · "Huỷ" |
| Lỗi phiên bản mới hơn | "Hãy cập nhật app để khôi phục file này" |
| Lỗi file hỏng | "File sao lưu không hợp lệ hoặc bị hỏng" |

## 5. Ngoài phạm vi

- Tự động sao lưu lên đám mây / Google Drive (thuộc R3 – `US17`).
- Mã hoá bằng mật khẩu riêng (cân nhắc sau R2).
