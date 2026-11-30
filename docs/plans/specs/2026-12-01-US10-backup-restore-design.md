# Thiết kế kỹ thuật – US10 Sao lưu và khôi phục dữ liệu (JSON / CSV)

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, tech-decision (mục 4.3), frontend-ui (mục 4.3) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US10-backup-restore.md` · **ADR:** `docs/architecture/ADR-05-backup-export.md`

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Bảng `backup_records` | Migration SQLite tăng `PRAGMA user_version` thêm 1: bảng `backup_records(id TEXT PRIMARY KEY, kind TEXT NOT NULL, created_at TEXT NOT NULL, schema_version INTEGER NOT NULL, record_count INTEGER NOT NULL, checksum TEXT)` | Ghi nhận `E19` không lưu nội dung file, đúng quy tắc migration `technical-design.md` §3 |
| Hàm thuần backup/CSV | `src/logic/backup.ts`: `buildBackupFileName(today, ext)`, `serializeCsv(transactions)`, `validateBackupPayload(raw, currentSchemaVersion)`, `upgradeBackupPayload(payload, currentSchemaVersion)` | Kiểm thử toàn diện không cần thiết bị thật |
| Lưu & khôi phục DB | `src/storage/backup.ts`: `exportSnapshot()`, `importSnapshotAtomic(payload)` dùng `withTransactionAsync` gộp theo `updatedAt` mới hơn; `recordBackup()`, `getLastBackupRecord()` | Nguyên tử (EC-13), test trực tiếp với `sql.js` |
| Adapter tệp Android | `src/utils/backupFileAdapter.ts` bọc `expo-file-system`, `expo-sharing`, `expo-document-picker` và `expo-crypto` (`digestStringAsync(SHA256)`) | Dễ mock trong Jest, tuân ADR-05 |

## Giao diện tạo ra cho story sau

- `src/logic/backup.ts`, `src/storage/backup.ts`, `src/utils/backupFileAdapter.ts`
- Route `src/app/backup.tsx`
- Khi Sprint 5+ thêm bảng R2 (`recurring_rules`, `savings_goals`, ...), chỉ cần bổ sung mảng tương ứng vào `BackupPayload.data` và bước nâng cấp trong `upgradeBackupPayload()`.
