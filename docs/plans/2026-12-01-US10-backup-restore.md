# US10 Sao lưu và khôi phục dữ liệu (JSON / CSV) – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, tech-decision (mục 6), budget-logic (mục 4.1, 6), frontend-ui (mục 4.3, 6) · **Trạng thái:** Nháp – **thực thi ở Sprint 4 khi ADR-05 được duyệt và US01, US02, US19 `Done`** (hàng đợi mục 2a, dòng 13) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cho phép sinh viên xuất file sao lưu `vi-kheo-YYYYMMDD.json` / `.csv` và khôi phục an toàn (kiểm phiên bản, checksum, gộp nguyên tử theo `updatedAt`) hoàn toàn offline trên Android.

**Architecture:** Migration thêm bảng `backup_records` (E19) + hàm thuần `src/logic/backup.ts` + SQLite `src/storage/backup.ts` + adapter `expo-file-system`/`expo-sharing`/`expo-document-picker` + `BackupScreen`.

**Tech Stack:** Expo SDK 58 + TypeScript, `expo-sqlite`, `expo-crypto`, `expo-file-system`, `expo-sharing`, `expo-document-picker` (cài theo ADR-05), Jest 30 + `jest-expo`.

**Spec:** docs/plans/specs/2026-12-01-US10-backup-restore-design.md
**PRD:** docs/requirements/US10-backup-restore.md
**Skill nhóm áp dụng:** tech-decision (mục 6), budget-logic (mục 4.1, 6), frontend-ui (mục 4.3, 6), design-system (mục 4.2, 4.3, 6), product-requirements (mục 6)

## Global Constraints

- Theo chuẩn `AGENTS.md` mục 4, `CONTRIBUTING.md`, và mục 6 các skill nhóm: chỉ thêm 3 gói Expo đã ghi trong ADR-05 và cập nhật `docs/architecture/technical-design.md` mục 6; không xuất dữ liệu định danh (BR-128); 0 mã hex cứng; nhánh `feature/US10-backup-restore`.

## Review Focus

1. File JSON tuyệt đối không chứa `installId` hay dữ liệu nhạy cảm ngoài phạm vi (BR-128) – Task 1.
2. `schemaVersion > currentSchemaVersion` trả đúng `ERR_IMPORT_NEWER_SCHEMA`, không đụng DB (EC-23) – Task 1 & 2.
3. Gộp xung đột `updatedAt` và rollback nguyên tử khi lỗi SQLite (BR-93, EC-13) – Task 2.
4. Escape CSV đúng RFC 4180 (dấu phẩy, nháy kép, xuống dòng, tiếng Việt UTF-8 BOM) và chống bấm xuất/khôi phục 2 lần – Task 1 & 3.

---

### Task 1: Logic thuần sao lưu / CSV / kiểm phiên bản & checksum [budget-logic §6]

**AC trong PRD:** AC1 – AC4, AC6 (`docs/requirements/US10-backup-restore.md`)
**Test case:** B2, B3, B5

**Files:**
- Create: `src/logic/backup.ts`
- Test: `__tests__/backup-logic-test.ts`

- [ ] **Step 1:** Viết test fail cho tên file `vi-kheo-YYYYMMDD.*`, escape CSV (B2), kiểm `ERR_IMPORT_NEWER_SCHEMA` (B3), file hỏng, `upgradeBackupPayload` (B5).
- [ ] **Step 2:** Viết `src/logic/backup.ts`; chạy `npm run test -- backup-logic` → PASS.
- [ ] **Step 3:** Commit `feat(US10): add backup serialization, CSV export, and schema validation logic`.

### Task 2: Migration `backup_records` & `src/storage/backup.ts` + cài gói Expo theo ADR-05 [budget-logic §4.1, tech-decision §6]

**AC trong PRD:** AC1, AC5, AC7
**Test case:** B1, B4

**Files:**
- Modify: `src/storage/migrations.ts`, `docs/architecture/technical-design.md` mục 6
- Create: `src/storage/backup.ts`, `src/utils/backupFileAdapter.ts`
- Test: `__tests__/storage-backup-test.ts`

- [ ] **Step 1:** Cài `npx expo install expo-file-system expo-sharing expo-document-picker` và ghi vào `technical-design.md` mục 6.
- [ ] **Step 2:** Thêm migration bảng `backup_records` (tăng `PRAGMA user_version` thêm 1, đảm bảo cài đè từ DB cũ không mất dữ liệu).
- [ ] **Step 3:** Viết test fail B1, B4 + test trigger lỗi rollback (`sql.js`); viết `exportSnapshot()`, `importSnapshotAtomic()`, `recordBackup()`, `getLastBackupRecord()`; chạy PASS.
- [ ] **Step 4:** Commit `feat(US10): add backup_records migration and atomic SQLite backup/restore`.

### Task 3: `BackupScreen`, nối `SettingsScreen` & QA [frontend-ui §4.3, design-system §4.3, §6]

**AC trong PRD:** AC1 – AC7
**Đặc tả:** `BackupScreen.md`, `SettingsScreen.md`

**Files:**
- Create: `src/screens/BackupScreen.tsx`, `src/app/backup.tsx`
- Modify: `src/screens/SettingsScreen.tsx`, `src/app/_layout.tsx`
- Test: `__tests__/us10-screen-qa-test.jsx`

- [ ] **Step 1:** Dựng `BackupScreen` đủ các trạng thái (`Default`, `Exported`, `RestoreConfirm`, `NewerSchemaError`, lỗi hỏng file) và thêm dòng "Sao lưu & khôi phục" ở `SettingsScreen`.
- [ ] **Step 2:** Viết `__tests__/us10-screen-qa-test.jsx` phủ AC1–AC7 và Review Focus 1–4.
- [ ] **Step 3:** Chạy đủ bộ kiểm tra, kiểm trên Android thật (xuất → gỡ/xoá dữ liệu → khôi phục) và mở PR `feature/US10-backup-restore`.
