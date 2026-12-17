# ADR-05: Sao lưu và khôi phục dữ liệu offline trên Android làm bằng cách nào?

> **Giai đoạn:** 4 – Vibe Code (chuẩn bị R2) · **Skill:** tech-decision (mục 4.1) · **Trạng thái:** Đã chấp nhận (đã triển khai ở US10 PR #21 & đồng bộ v12 ở PR #32) · **Phụ trách:** Coordinator & PR Lead, Nguyễn Thị Bình Minh, Nguyễn Diên Tiến · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| Câu hỏi | Xuất file sao lưu JSON/CSV và nhập khôi phục dữ liệu SQLite trên Android (không có máy chủ) bằng thư viện và định dạng nào để an toàn, không ghi đè hỏng dữ liệu? |
| Ảnh hưởng tới | US10 (`BackupScreen`), `src/storage/`, `technical-design.md` mục 6 |
| Thay thế | Không |
| Hạn quyết định | Trước khi bắt đầu code US10 (Sprint 4) |

## 1. Bối cảnh

ADR-02 lưu toàn bộ dữ liệu trên máy bằng `expo-sqlite`, không có máy chủ cho đến R3. Nếu người dùng đổi điện thoại hoặc lỡ gỡ app, toàn bộ lịch sử chi tiêu bị mất (`EC-10`). `US10` cần xuất được:
- **JSON đầy đủ** (`vi-kheo-YYYYMMDD.json`) kèm `schemaVersion`, `exportedAt`, `checksum` (SHA-256 từ `expo-crypto`) để khôi phục nguyên vẹn (`BR-92`, `BR-93`, `BR-128`, `EC-23`).
- **CSV bảng giao dịch** (`vi-kheo-YYYYMMDD.csv`, UTF-8 có BOM để mở đẹp trên Excel, chỉ gồm giao dịch `deletedAt IS NULL`, không chứa thông tin định danh – `BR-92`, `BR-128`).

## 2. Phương án

| # | Phương án | Mô tả ngắn |
| :-: | :--- | :--- |
| 1 | `expo-file-system` + `expo-sharing` + `expo-document-picker` | Xuất file tạm trong cache rồi mở bảng chia sẻ hệ thống (lưu vào Files/Drive/Zalo); nhập file bằng `expo-document-picker`, đọc JSON, kiểm `schemaVersion` & `checksum`, ghi gộp nguyên tử trong `withTransactionAsync` |
| 2 | Lưu trực tiếp bằng Android Storage Access Framework (SAF) thuần | Chỉ lưu vào thư mục người dùng chọn; trải nghiệm gửi qua Drive/Zalo kém hơn và cần xử lý URI phân mảnh nhiều hơn |
| 3 | Sao lưu lên Google Drive API | Cần đăng nhập Google OAuth + quản lý token + chính sách Google – trái nguyên tắc không đăng nhập của R1/R2 |

## 3. Lọc tiêu chí bắt buộc (nhóm A)

| Tiêu chí | PA 1 (Expo FileSystem + Sharing + DocumentPicker) | PA 2 (SAF thuần) | PA 3 (Google Drive API) |
| :--- | :-: | :-: | :-: |
| A1 – Chạy trên Android thật (Expo SDK 58) | Đạt | Đạt | Đạt |
| A2 – Offline, không đăng nhập, không máy chủ | Đạt | Đạt | **Không đạt** |
| A3 – Tương thích Expo managed workflow | Đạt (module chính chủ Expo) | Đạt | Cần cấu hình OAuth phức tạp |
| A4 – Miễn phí | Đạt | Đạt | Đạt |

## 4. Quyết định

**Đề xuất chọn:** PA 1 — dùng 3 gói chính chủ Expo: `expo-file-system`, `expo-sharing`, `expo-document-picker` (cài bằng `npx expo install` khi triển khai US10 và ghi vào `technical-design.md` mục 6).

### Định dạng JSON sao lưu (v1)
```json
{
  "app": "vi-kheo",
  "schemaVersion": 2,
  "exportedAt": "2026-12-01T09:00:00.000Z",
  "checksum": "<sha256-hex-of-data-json>",
  "data": {
    "transactions": [],
    "monthlyBudgets": [],
    "settings": {},
    "appMeta": { "firstOpenDate": "2026-12-01" }
  }
}
```
- Không xuất `installId` hay bất kỳ dữ liệu định danh nào (`BR-128`).
- **Quy tắc khôi phục (`BR-93`, `EC-23`):**
  1. Kiểm JSON hợp lệ + khớp `checksum` (nếu có) → sai báo lỗi không chạm DB.
  2. `file.schemaVersion > currentSchemaVersion` → từ chối với mã `ERR_IMPORT_NEWER_SCHEMA` ("Hãy cập nhật app để khôi phục file này").
  3. `file.schemaVersion < currentSchemaVersion` → chạy bộ hàm thuần `upgradeBackupPayload()` nâng lên phiên bản hiện tại trước khi ghi.
  4. Ghi trong một `withTransactionAsync` duy nhất: trùng `id` (hoặc `month` với ngân sách) thì **giữ bản có `updatedAt` mới hơn**; lỗi bất kỳ thì rollback toàn bộ.
  5. Ghi 1 dòng nhật ký vào bảng `backup_records` (`E19`: `kind`, `createdAt`, `schemaVersion`, `recordCount`, `checksum`).

## 5. Hệ quả & Rủi ro

| Loại | Nội dung |
| :--- | :--- |
| Được | An toàn tuyệt đối (nguyên tử, chống file hỏng/bản mới hơn), chạy hoàn toàn offline, không đăng nhập, lưu được ở bất kỳ nơi nào sinh viên quen (Files, Google Drive, Zalo Cloud cá nhân) |
| Rủi ro | File sao lưu không mã hoá nếu người dùng gửi nhầm nhóm chat → hiển thị cảnh báo ngắn trên `BackupScreen` ("Chỉ lưu ở nơi riêng tư của bạn") |
| Kiểm thử | Toàn bộ logic serialise/parse/validate/upgrade/merge viết thành hàm thuần `src/logic/backup.ts` + test SQLite thật bằng `sql.js`; phần picker/share bọc sau adapter để mock trong Jest |
