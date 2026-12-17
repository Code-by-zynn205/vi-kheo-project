# PRD – US27: Khôi phục nhanh từ Onboarding & Nhắc sao lưu định kỳ

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Đã duyệt · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên cài lại ứng dụng hoặc dùng app lâu dài, tôi muốn khôi phục nhanh dữ liệu từ file sao lưu ngay ở màn hình chào mừng và nhận nhắc sao lưu nhẹ khi đã lâu chưa sao lưu, để tránh mất dữ liệu chi tiêu mà không cần đăng nhập. |
| Nguồn | F32 · F17 · EC-10 · BR-92, BR-93, BR-128 – `docs/discovery/06-journey-features.md` |
| Ưu tiên · Story Point · Sprint | Should · 3 · Sprint 8c (R2.4) |
| Màn hình | `docs/design/screens/OnboardingScreen.md` · `BackupScreen.md` · `HomeScreen.md` (`BackupReminderCard`) |
| Phụ thuộc | US03, US10, **ADR-02**, **ADR-05** |
| Dữ liệu | `data-analysis.md` E01, E04 (`Settings.backupReminderSnoozedUntil`), E05, E19 (`BackupRecord`); BR-92, BR-93, BR-128, EC-10, EC-13, EC-23 |

## 1. Bối cảnh

Ví Khéo lưu 100% trên máy (ADR-02), không đăng nhập và không đồng bộ máy chủ trong phạm vi R1/R2. Dù đã có `US10` (xuất/nhập JSON), người dùng vẫn gặp hai trở ngại thực tế:
1. Khi cài lại app hoặc chuyển sang máy mới, người dùng phải đi qua hết luồng Onboarding rồi mới tự tìm vào `Cài đặt -> Sao lưu & khôi phục`.
2. Người dùng thường quên xuất file sao lưu định kỳ trước khi sự cố xảy ra (`EC-10`).

`US27` giải quyết cả hai điểm bằng lối tắt khôi phục ngay trên `OnboardingScreen` và thẻ nhắc sao lưu nhẹ trên `HomeScreen` (chỉ hiện khi thật sự cần, cho phép hoãn 7 ngày, và không đụng tới bất kỳ dữ liệu cá nhân hay máy chủ ngoài).

## 2. Luồng thao tác chính

1. **Khôi phục ngay từ Onboarding:**
   - Trên `OnboardingScreen`, dưới nút chính `"Tiếp tục"` / `"Bắt đầu"` luôn có nút chữ `"Khôi phục từ file sao lưu"`.
   - Bấm nút này -> mở `/backup?from=onboarding`: tiêu đề `TopBar` là `"Khôi phục dữ liệu"`, ẩn thẻ Xuất JSON/CSV, giữ lưu ý riêng tư và nút `"Chọn file để khôi phục"`.
   - Chọn file JSON hợp lệ -> hiện `ConfirmDialog` xác nhận -> bấm `"Khôi phục"` -> gộp dữ liệu nguyên tử trong SQLite, đánh dấu `onboarding_done_at` (kể cả khi file sao lưu trước đó chưa có), làm mới giao diện & lịch nhắc, chuyển thẳng sang `HomeScreen` (`/?restoredCount=<n>`) và hiện `Snackbar` `"Đã khôi phục <n> bản ghi"`.
2. **Thẻ nhắc sao lưu định kỳ trên `HomeScreen` (`BackupReminderCard`):**
   - Chỉ xét khi có ít nhất 1 giao dịch còn hiệu lực (`totalActiveTransactions > 0`) và không bị hoãn (`snoozedUntil === null || today >= snoozedUntil`).
   - Hiện thẻ khi:
     - `newTransactionsSinceBackup >= 20` (lý do `TX_THRESHOLD`), **HOẶC**
     - Đã qua `>= 7` ngày từ lần `EXPORT_JSON_FULL` / `IMPORT_JSON` gần nhất (hoặc `firstOpenDate` nếu chưa từng sao lưu JSON) **và** có ít nhất 1 giao dịch mới/cập nhật kể từ mốc đó (`newTransactionsSinceBackup > 0`, lý do `TIME_ELAPSED`).
   - `EXPORT_CSV` không thay thế cho sao lưu đầy đủ và không đặt lại bộ đếm nhắc.
   - Bấm `"Sao lưu ngay"` -> mở `/backup`. Sau khi xuất JSON thành công (`EXPORT_JSON_FULL`) hoặc khôi phục (`IMPORT_JSON`), xoá `backupReminderSnoozedUntil` và ẩn thẻ.
   - Bấm `"Để sau"` -> lưu `backupReminderSnoozedUntil = today + 7 ngày` vào SQLite và ẩn thẻ trong 7 ngày tới.

## 3. Dữ liệu

| Thực thể | Đọc / Ghi | Trường dùng | Theo |
| :--- | :--- | :--- | :--- |
| E04 `Settings` | R U | `onboarding_done_at`, `backup_reminder_snoozed_until` (`TEXT`, migration v13) | BR-120, `ADR-02` |
| E19 `BackupRecord` | R | Lần gần nhất có `kind IN ('EXPORT_JSON_FULL', 'IMPORT_JSON')` | BR-92, US10 |
| E01 `Transaction` | R | Đếm giao dịch `deleted_at IS NULL` và số giao dịch có `updated_at > lastBackup.createdAt` | BR-91 |

*Ghi chú tương thích:* `backupReminderSnoozedUntil` là trạng thái UI cục bộ trên từng máy, **không** đưa vào payload/checksum JSON xuất ra để giữ nguyên 100% tính tương thích checksum với các phiên bản v1–v12.

## 4. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Người dùng mở app lần đầu tại `OnboardingScreen` | Nhìn chân màn hình | Có nút `"Khôi phục từ file sao lưu"` (vùng bấm >= 48px), bấm mở `/backup?from=onboarding` mà không ảnh hưởng nút `"Bỏ qua"` / `"Tiếp tục"` / `"Bắt đầu"` | QA screen test | US03, US27 |
| AC2 | Đang ở `/backup?from=onboarding` | Quan sát giao diện | `TopBar` ghi `"Khôi phục dữ liệu"`, ẩn hai nút xuất JSON/CSV, hiện nút `"Chọn file để khôi phục"` | QA screen test | `BackupScreen.md` |
| AC3 | Ở `/backup?from=onboarding`, file JSON hợp lệ (kể cả `onboardingDoneAt = null`) | Chọn file và bấm `"Khôi phục"` trên `ConfirmDialog` | Dữ liệu khôi phục nguyên tử, `onboarding_done_at` được ghi trong cùng transaction, làm mới theme/nhắc nhở, chuyển về `/` và hiện `Snackbar` `"Đã khôi phục <n> bản ghi"` | Storage test + QA screen test | BR-93, EC-13 |
| AC4 | Ở `/backup?from=onboarding`, file hỏng / sai checksum hoặc `schemaVersion > currentSchemaVersion` | Chọn file | Báo lỗi đúng chuẩn US10, giữ nguyên ở màn khôi phục, không ghi `onboarding_done_at` | QA screen test | EC-23, US10 |
| AC5 | DB có 0 giao dịch còn hiệu lực | Mở `HomeScreen` (dù đã dùng >= 30 ngày) | Không hiện `BackupReminderCard` | Unit test + QA screen test | US27 |
| AC6 | Có >= 1 giao dịch và chưa từng sao lưu JSON sau >= 7 ngày (hoặc chỉ từng xuất CSV), hoặc có >= 20 giao dịch mới chưa sao lưu | Mở `HomeScreen` | Hiện `BackupReminderCard` với đúng tiêu đề, mô tả lý do và 2 nút `"Sao lưu ngay"` / `"Để sau"` | Unit test + Storage test + QA | F32 |
| AC7 | `BackupReminderCard` đang hiện | Bấm `"Để sau"` | Lưu `backupReminderSnoozedUntil = today + 7 ngày`, ẩn thẻ ngay; mở lại trước ngày đó vẫn ẩn, đúng ngày thứ 7 hiện lại nếu vẫn đạt điều kiện; lỗi DB hiện `"Chưa lưu được. Thử lại."` | Unit test + QA screen test | EC-13 |
| AC8 | `BackupReminderCard` đang hiện | Bấm `"Sao lưu ngay"` và xuất thành công JSON (`EXPORT_JSON_FULL`) | Chuyển `/backup`; xuất JSON xong xoá `backupReminderSnoozedUntil` và khi quay về Home thẻ ẩn đi | Storage test + QA screen test | BR-92 |

## 5. Test case

| # | Tình huống | Kết quả mong đợi | AC |
| :-: | :--- | :--- | :-: |
| BR1 | 0 giao dịch hoạt động, `firstOpenDate` cách `today` 30 ngày | `visible = false` | AC5 |
| BR2 | Chưa từng sao lưu JSON, mới mở 6 ngày, có 5 giao dịch | `visible = false` | AC6 |
| BR3 | Chưa từng sao lưu JSON, mở 7 ngày trước, có 1 giao dịch | `visible = true`, `reason = 'TIME_ELAPSED'`, `hasBackedUp = false` | AC6 |
| BR4 | Đã xuất JSON ngày 01/12, tới ngày 08/12 có 0 giao dịch mới/sửa | `visible = false` | AC6 |
| BR5 | Đã xuất JSON ngày 01/12, trong ngày 01/12 thêm 20 giao dịch mới | `visible = true`, `reason = 'TX_THRESHOLD'` | AC6 |
| BR6 | Mới xuất CSV (không xuất JSON), sau 7 ngày có 1 giao dịch | Vẫn `visible = true` (CSV không tính là sao lưu khôi phục) | AC6 |
| BR7 | Hoãn ngày `2026-12-10` -> `snoozedUntil = '2026-12-17'`; kiểm ngày `2026-12-16` và `2026-12-17` | Ngày 16 ẩn, ngày 17 hiện lại | AC7 |
| BR8 | Đồng hồ máy lùi (`today < referenceDate`) | `daysSinceBackup = 0`, không lỗi | AC6 |

## 6. Ngoài phạm vi

- Không tự động ghi file sang thư mục ngoài bằng Android SAF hay tự động đẩy lên Google Drive/máy chủ (thuộc R3 – `US17`).
- Không đăng nhập, không mật khẩu mã hoá file.

## 7. Skill áp dụng khi code

| Skill | Mục | Dùng cho |
| :--- | :--- | :--- |
| `tech-decision` | 6 | Migration v12 -> v13 trong `src/storage/migrations.ts`, cập nhật `technical-design.md` |
| `budget-logic` | 4.1, 6 | Hàm thuần `src/logic/backupReminder.ts` (nhận `today` tham số), `src/storage/backup.ts`, `src/storage/settings.ts` |
| `frontend-ui` | 4, 6 | `BackupReminderCard`, `OnboardingScreen`, `BackupScreen`, `HomeScreen`, `useTodayTransactions` |
| `design-system` | 4.2, 4.3, 6 | Token màu sáng/tối & chữ (0 hex cứng, 0 `fontWeight` cứng), `Button`, `Icon`, `Snackbar` |

## 8. Câu hỏi mở

Không còn.
