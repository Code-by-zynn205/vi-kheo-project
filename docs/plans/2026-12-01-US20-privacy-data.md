# US20 Quyền riêng tư, giới thiệu & xoá toàn bộ dữ liệu – Implementation Plan

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, frontend-ui (mục 4.3), design-system (mục 4.3, 6) · **Trạng thái:** Nháp – **thực thi ở Sprint 4 khi US01, US19, US05 `Done`** (hàng đợi mục 2a, dòng 9) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hoàn thiện mục "Khác" của `SettingsScreen` với 3 màn hình Quyền riêng tư, Giới thiệu, và Xoá toàn bộ dữ liệu an toàn theo quy tắc gõ `XOÁ`/`XOA` (BR-129).

**Architecture:** `isDeleteConfirmValid` (hàm thuần) + `deleteAllData` (`withTransactionAsync` trong `src/storage/reset.ts`) + huỷ thông báo cục bộ + 3 route Stack mới (`privacy`, `about`, `delete-all-data`).

**Tech Stack:** Expo SDK 58 + TypeScript, Expo Router, `expo-sqlite`, `expo-constants`, Jest 30 + `jest-expo` (`technical-design.md` mục 1).

**Spec:** docs/plans/specs/2026-12-01-US20-privacy-data-design.md
**PRD:** docs/requirements/US20-privacy-data.md
**Skill nhóm áp dụng:** tech-decision (mục 6), frontend-ui (mục 4.3, 6), design-system (mục 4.2, 4.3, 6), budget-logic (mục 4.1, 6), product-requirements (mục 6)

## Global Constraints

**Ràng buộc chung của dự án** (`AGENTS.md` mục 4, `CONTRIBUTING.md`):
- Tên file, thư mục, nhánh bằng tiếng Anh; chữ trên giao diện tiếng Việt có dấu, không emoji (quy tắc 4).
- Tiền là số nguyên VND, hiển thị `35.000đ` (quy tắc 5).
- Không commit thẳng vào `main`; nhánh `feature/US20-privacy-data`; commit `<loại>(<phạm vi>): <mô tả>`, thân commit có `Skill:` và `Agent:`.
- Không commit khoá API, khoá ký, `credentials.json`, file build, `node_modules`.
- Lệnh: `npm run test`, `npm run typecheck`, `grep -rnE "#[0-9A-Fa-f]{6}" src/screens src/components`, `EXPO_OFFLINE=1 npx expo export --platform android --output-dir dist`.

#### `tech-decision` mục 6 – chép nguyên văn
- Chỉ dùng công nghệ, phiên bản và thư viện có trong `docs/architecture/technical-design.md` mục 1 và mục 6; thư viện lớn mới phải có ADR được chấp nhận trước.
- Đường dẫn file theo `technical-design.md` mục 2; lệnh chạy/test/build theo mục 4.
- Không thêm máy chủ, đăng nhập, dịch vụ trả phí (ADR tiêu chí A2, A4).

#### `frontend-ui` mục 6 – chép nguyên văn
- Chỉ làm AC trong PRD; mục "Ngoài phạm vi" của PRD là cấm.
- Màn hình nằm trong `src/screens/`, chỉ gọi `src/logic/` và `src/storage/`, không tự tính tiền.
- Không thêm thư viện UI lớn (bộ component, framework CSS) khi chưa thống nhất ở Sprint Planning.
- Không commit khoá API, file build, `node_modules`.

#### `design-system` mục 6 – chép nguyên văn
- Chỉ dùng token trong `src/theme/`; không viết cứng mã màu, `px` cỡ chữ, font trong `src/screens/` và `src/components/`.
- Chỉ dùng component ở `design-system` mục 4.3; vùng bấm ≥ 48 × 48 px; màn hình rộng 360px không vỡ, không cuộn ngang.
- Mọi chữ trên giao diện bằng tiếng Việt có dấu, không emoji.

#### `budget-logic` mục 6 – chép nguyên văn
- Hàm thuần trong `src/logic/`; lưu trữ qua `src/storage/` (`expo-sqlite`), mọi hàm trả `Promise`, chạy offline.

#### `product-requirements` mục 6 – chép nguyên văn
- Plan chỉ làm AC trong PRD; kiểm bảng AC trên điện thoại thật trước khi merge.

## Review Focus

1. Rollback nguyên tử khi `deleteAllData()` lỗi giữa chừng (trigger SQLite trong test) – Task 1.
2. Nút xoá khoá đồng bộ (`savingRef`) không cho bấm 2 lần – Task 2.
3. Sau khi xoá xong điều hướng `router.replace('/onboarding')`, bấm Back không quay lại màn cũ và không có Snackbar Hoàn tác – Task 2.
4. Gõ `"xoa"` chữ thường hay `"XÓA"` sai vị trí dấu vẫn khoá nút; chỉ `"XOÁ"` và `"XOA"` bật – Task 1 & 2.

---

### Task 1: `isDeleteConfirmValid` và `deleteAllData` nguyên tử [budget-logic §4.1, §6]

**AC trong PRD:** AC4 – AC7 (`docs/requirements/US20-privacy-data.md`)
**Test case:** D1 – D4

**Files:**
- Create: `src/logic/deleteConfirm.ts`, `src/storage/reset.ts`
- Test: `__tests__/deleteConfirm-test.ts`, `__tests__/storage-reset-test.ts`

**Interfaces:**
- Produces: `isDeleteConfirmValid(value: string): boolean`, `deleteAllData(): Promise<void>`

- [ ] **Step 1:** Viết test fail cho D1–D4 (gồm test trigger SQLite ép rollback để kiểm EC-13).
- [ ] **Step 2:** Viết `isDeleteConfirmValid` và `deleteAllData` trong `withTransactionAsync`.
- [ ] **Step 3:** Chạy `npm run test` → PASS; commit `feat(US20): add delete confirm logic and atomic deleteAllData`.

### Task 2: `TextField`, `Button` danger, 3 màn mới & cập nhật `SettingsScreen` [frontend-ui §4.3, design-system §4.3, §6]

**AC trong PRD:** AC1 – AC7
**Đặc tả:** `SettingsScreen.md`, `PrivacyScreen.md`, `AboutScreen.md`, `DeleteAllDataScreen.md`

**Files:**
- Create: `src/components/TextField.tsx`, `src/screens/PrivacyScreen.tsx`, `src/screens/AboutScreen.tsx`, `src/screens/DeleteAllDataScreen.tsx`, `src/app/privacy.tsx`, `src/app/about.tsx`, `src/app/delete-all-data.tsx`
- Modify: `src/components/Button.tsx` (+ variant `'danger'`), `src/components/ListRow.tsx` (+ tone `'danger'`), `src/screens/SettingsScreen.tsx`, `src/app/_layout.tsx`

- [ ] **Step 1:** Tạo `TextField`, cập nhật `Button` (`danger`) và `ListRow` (`danger`).
- [ ] **Step 2:** Dựng `PrivacyScreen`, `AboutScreen`, `DeleteAllDataScreen` và nối 3 dòng mới trong `SettingsScreen`.
- [ ] **Step 3:** Gọi `deleteAllData()` + huỷ nhắc (US05) + `bootstrap.retry()` / `router.replace('/onboarding')`.
- [ ] **Step 4:** Chạy `npm run typecheck`, `npm run test`, grep hex → sạch; commit `feat(US20): add Privacy, About, and DeleteAllData screens`.

### Task 3: QA tự động, kiểm máy thật & mở PR [product-requirements §6]

- [ ] **Step 1:** Viết `__tests__/us20-screen-qa-test.jsx` phủ AC1–AC7 và Review Focus 1–4.
- [ ] **Step 2:** Kiểm AC trên điện thoại Android thật, mở PR `feature/US20-privacy-data`.
