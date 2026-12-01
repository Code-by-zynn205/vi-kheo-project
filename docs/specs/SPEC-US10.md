# SPEC — US10: Sao lưu và khôi phục dữ liệu (JSON / CSV)

> **Branch mục tiêu:** `feature/US10-backup-restore` (tách từ `main` @ `afe1139`, chạy song song trong Đợt #1 — KHÔNG sửa `docs/SPEC.md`, `00-master-plan.md`, `requirements/README.md`)  
> **Sprint:** Sprint 4 (R2.1) · **Story Point:** 5 · **Ưu tiên:** Could  
> **Tài liệu nguồn:** `docs/requirements/US10-backup-restore.md`, `docs/architecture/ADR-05-backup-export.md`, `docs/design/screens/BackupScreen.md`, `docs/plans/2026-12-01-US10-backup-restore.md`

---

## 1. Mục tiêu & Phạm vi
Cho phép sinh viên xuất file sao lưu toàn vẹn (`vi-kheo-YYYYMMDD.json`) và bảng tính (`vi-kheo-YYYYMMDD.csv`, UTF-8 BOM, chỉ gồm giao dịch `deletedAt === null`) hoàn toàn offline trên Android qua `expo-file-system` + `expo-sharing`, và khôi phục an toàn qua `expo-document-picker` (kiểm tra cú pháp, SHA-256 checksum, từ chối `schemaVersion > currentSchemaVersion` với mã `ERR_IMPORT_NEWER_SCHEMA`, tự nâng cấp payload cũ hơn qua `upgradeBackupPayload()`, gộp nguyên tử trong `withTransactionAsync` giữ bản có `updatedAt` mới hơn theo BR-93). Không xuất `installId` hay thông tin định danh (BR-128).

### Ngoài phạm vi (CẤM thêm)
- Không sao lưu tự động lên Google Drive / máy chủ (R3 US17).
- Không mã hoá file bằng mật khẩu tự đặt.

---

## 2. Owned Paths (Ranh giới sở hữu file — 0 xung đột với US21+US16 và US25)

| Bot | Nhánh | Owned Paths |
| :--- | :--- | :--- |
| `BE & Ops Builder` | `feat/be-us10` | `package.json`, `package-lock.json`, `docs/architecture/technical-design.md`, `src/types.ts`, `src/storage/migrations.ts`, `src/storage/reset.ts`, `src/logic/backup.ts` (mới), `src/storage/backup.ts` (mới), `src/utils/backupFileAdapter.ts` (mới), `__tests__/backup-logic-test.ts` (mới), `__tests__/storage-backup-test.ts` (mới), `__tests__/migrations-test.ts`, `__tests__/storage-appMeta-test.ts`, `__tests__/us01-storage-qa-test.ts` |
| `FE Builder` | `feat/fe-us10` | `src/screens/BackupScreen.tsx` (mới), `src/app/backup.tsx` (mới), `src/screens/SettingsScreen.tsx`, `src/app/_layout.tsx` |
| `QA & Reviewer` | `test/us10` | `__tests__/us10-screen-qa-test.jsx` (mới), và cập nhật assertion mục "Khác" ở `__tests__/us19-screen-qa-test.jsx` / `__tests__/us20-screen-qa-test.jsx` nếu bị ảnh hưởng bởi dòng `"Sao lưu & khôi phục"` |

---

## 3. Hợp đồng kỹ thuật chi tiết

### 3.1 BE & Ops Contracts (`feat/be-us10`)
1. **Cài 3 gói Expo (ADR-05):** Chạy `npm ci` rồi `npx expo install expo-file-system expo-sharing expo-document-picker` trực tiếp trong worktree `feat-be-us10` (KHÔNG dùng junction). Ghi phiên bản thực tế vào `docs/architecture/technical-design.md` §1, §3 (E19 `backup_records`), §6, §7.
2. **Migration v2 → v3 (`src/storage/migrations.ts`):**
   - Export `export const CURRENT_SCHEMA_VERSION = 3;`
   - Bảng mới `backup_records`:
     ```sql
     CREATE TABLE IF NOT EXISTS backup_records (
       id TEXT PRIMARY KEY,
       kind TEXT NOT NULL CHECK (kind IN ('EXPORT_JSON_FULL', 'EXPORT_CSV', 'IMPORT_JSON')),
       created_at TEXT NOT NULL,
       schema_version INTEGER NOT NULL,
       record_count INTEGER NOT NULL,
       checksum TEXT
     );
     PRAGMA user_version = 3;
     ```
   - Chạy migration nối tiếp v0 → v1 → v2 → v3 không làm mất dữ liệu v1/v2. Cập nhật `src/storage/reset.ts` thêm `DELETE FROM backup_records` bên trong `deleteAllData()`.
3. **Kiểu dữ liệu (`src/types.ts`):**
   - `export type BackupKind = 'EXPORT_JSON_FULL' | 'EXPORT_CSV' | 'IMPORT_JSON';`
   - `export interface BackupRecord { id: string; kind: BackupKind; createdAt: string; schemaVersion: number; recordCount: number; checksum: string | null; }`
4. **Hàm thuần `src/logic/backup.ts` (mới):**
   - `export const BACKUP_APP_ID = 'vi-kheo';`
   - `export type BackupErrorCode = 'ERR_IMPORT_NEWER_SCHEMA' | 'ERR_IMPORT_INVALID_FILE';`
   - `export interface BackupData { transactions: Transaction[]; monthlyBudgets: MonthlyBudget[]; settings: Settings; appMeta: { firstOpenDate: string }; }` (KHÔNG có `installId` — BR-128).
   - `export interface BackupPayload { app: 'vi-kheo'; schemaVersion: number; exportedAt: string; checksum: string; data: BackupData; }`
   - `buildBackupFileName(date: string, ext: 'json' | 'csv'): string` → `'vi-kheo-YYYYMMDD.json'` / `'.csv'`.
   - `serializeBackupData(data: BackupData): string` (ổn định để tính SHA-256).
   - `buildBackupPayload(data: BackupData, schemaVersion: number, exportedAt: string, checksum: string): BackupPayload` — đảm bảo loại bỏ `installId` (BR-128).
   - `serializeTransactionsToCsv(transactions: readonly Transaction[]): string` — UTF-8 BOM (`\uFEFF`), header `date,type,categoryId,amount,note,createdAt`, chỉ gồm `deletedAt === null` (BR-92), escape RFC 4180 (dấu phẩy, nháy kép `""`, xuống dòng `\r`/`\n`), không có `installId`.
   - `parseBackupJson(raw: string, currentSchemaVersion: number, verifyChecksum?: (dataJson: string, expected: string) => boolean): { ok: true; payload: BackupPayload } | { ok: false; code: BackupErrorCode }`:
     - Kiểm tra JSON hợp lệ, `app === 'vi-kheo'`, `schemaVersion` là số nguyên dương, `data` có mảng `transactions` & `monthlyBudgets`, `settings`, `appMeta.firstOpenDate`.
     - Nếu `schemaVersion > currentSchemaVersion` → `{ ok: false, code: 'ERR_IMPORT_NEWER_SCHEMA' }` (EC-23).
     - Nếu `verifyChecksum` trả `false` → `{ ok: false, code: 'ERR_IMPORT_INVALID_FILE' }`.
   - `upgradeBackupPayload(payload: BackupPayload, targetSchemaVersion: number): BackupPayload`:
     - Nâng cấp payload từ v1/v2 lên `targetSchemaVersion` (ví dụ v1 thiếu `settings.reminderInviteShownAt` → gán `null`, đảm bảo `settings.weekStartsOn = 'MONDAY'`, giữ nguyên mọi trường hiện có).
5. **Lưu trữ nguyên tử `src/storage/backup.ts` (mới):**
   - `exportSnapshot(now?: Date): Promise<{ data: BackupData; schemaVersion: number; exportedAt: string }>` — đọc toàn bộ `transactions` (gồm cả xoá mềm cho JSON full), `monthly_budgets`, `settings`, `app_meta.first_open_date` (KHÔNG đọc/xuất `install_id`).
   - `importSnapshotAtomic(payload: BackupPayload, currentSchemaVersion?: number, now?: Date): Promise<{ importedTransactions: number; importedBudgets: number; totalProcessed: number }>`:
     - Chạy trong một `withTransactionAsync` duy nhất (EC-13):
       - Nâng cấp bằng `upgradeBackupPayload` nếu `payload.schemaVersion < currentSchemaVersion`.
       - `transactions`: với mỗi bản ghi, nếu chưa có `id` → `INSERT`; nếu đã có `id` và `incoming.updatedAt > existing.updated_at` → `UPDATE` toàn bộ cột (kể cả `deleted_at`), ngược lại giữ nguyên bản trên máy (BR-93).
       - `monthly_budgets`: với mỗi bản ghi, nếu chưa có `month` → `INSERT`; nếu đã có và `incoming.updatedAt > existing.updated_at` → `UPDATE`, ngược lại giữ nguyên bản trên máy (BR-93).
       - `settings`: cập nhật các trường hợp lệ của `settings (id=1)`.
       - `app_meta`: nếu `app_meta` đã tồn tại và `incoming.firstOpenDate < existing.first_open_date` thì cập nhật `first_open_date` sang ngày sớm hơn (giữ nguyên `install_id` của máy!).
       - Ghi 1 dòng `backup_records` (`kind = 'IMPORT_JSON'`).
   - `recordBackup(input: Omit<BackupRecord, 'id'>, newId?: () => string): Promise<BackupRecord>`
   - `getLastBackupRecord(): Promise<BackupRecord | null>` (lấy dòng mới nhất `ORDER BY created_at DESC, rowid DESC LIMIT 1`).
6. **Adapter file & hash `src/utils/backupFileAdapter.ts` (mới):**
   - `computeSha256(text: string): Promise<string>` (dùng `expo-crypto` `digestStringAsync(CryptoDigestAlgorithm.SHA256, text)`).
   - `shareBackupFile(fileName: string, content: string, mimeType: string): Promise<void>` (ghi ra cache via `expo-file-system`, gọi `expo-sharing`).
   - `pickBackupJsonFile(): Promise<{ name: string; content: string } | null>` (dùng `expo-document-picker`, trả `null` nếu người dùng huỷ).
7. **Test BE bắt buộc:** `__tests__/backup-logic-test.ts` (B2, B3, B5, BR-128, checksum sai/đúng, file hỏng) và `__tests__/storage-backup-test.ts` (B1, B4, `firstOpenDate` sớm hơn, rollback trigger EC-13, migration v1→v2→v3 giữ dữ liệu).

### 3.2 FE Contracts (`feat/fe-us10`)
1. `src/screens/SettingsScreen.tsx`: thêm `ListRow` `"Sao lưu & khôi phục"` → `router.push('/backup')` vào mục **"Khác"** (ngay trước `"Xoá toàn bộ dữ liệu"`).
2. `src/screens/BackupScreen.tsx` & `src/app/backup.tsx` & `src/app/_layout.tsx` (`<Stack.Screen name="backup" />`):
   - `TopBar` back-title `"Sao lưu & khôi phục"`.
   - Thẻ trạng thái gần nhất: `"Lần sao lưu gần nhất: <dd/mm/yyyy> · <n> bản ghi"` (hoặc `"Chưa từng sao lưu trên máy này"`), kèm `"File sao lưu chứa lịch sử chi tiêu. Chỉ lưu ở nơi riêng tư của bạn."`.
   - Thẻ Sao lưu: nút primary `"Xuất file sao lưu (JSON)"` và nút secondary `"Xuất bảng tính (CSV)"` — khoá đồng bộ `busyRef` chống bấm 2 lần (Review Focus #4); thành công ghi `recordBackup`, mở bảng chia sẻ, cập nhật trạng thái gần nhất và hiện Snackbar `"Đã xuất file vi-kheo-YYYYMMDD.json"` (hoặc `.csv`).
   - Thẻ Khôi phục: mô tả `"Chọn file sao lưu JSON đã xuất trước đó. Khoản trùng sẽ giữ bản mới hơn."` + nút secondary `"Chọn file để khôi phục"`:
     - Chọn file → `computeSha256(serializeBackupData(raw.data))` + `parseBackupJson(...)`:
       - `ERR_IMPORT_NEWER_SCHEMA` → hiện khung cảnh báo / lỗi `"Hãy cập nhật app để khôi phục file này"` (`colors.warningLight` + `colors.dangerText`), không đụng DB (AC3).
       - `ERR_IMPORT_INVALID_FILE` → hiện Snackbar `"File sao lưu không hợp lệ hoặc bị hỏng"`, không đụng DB (AC4).
       - Hợp lệ → mở `ConfirmDialog` (`title="Khôi phục dữ liệu?"`, `message="File ngày <dd/mm/yyyy> · <n> giao dịch · <m> ngân sách tháng"`, `confirmLabel="Khôi phục"`, `confirmVariant="primary"`, `cancelLabel="Huỷ"`).
       - Bấm `"Khôi phục"` → `importSnapshotAtomic(...)` → best-effort `syncReminders()` → tải lại trạng thái gần nhất → Snackbar `"Đã khôi phục <n> bản ghi"`. Nếu lỗi DB → Snackbar `"Chưa khôi phục được dữ liệu. Thử lại."`.
   - 0 màu hex cứng, 0 emoji, vùng bấm ≥ 48dp.
