# Báo cáo thực thi kiểm thử – Ví Khéo (Test Execution Report)

> **Giai đoạn:** 5 – Verify & Release · **Skill:** verify-change (mục 1, 3) · **Trạng thái:** Đạt kiểm thử tự động 100% (chờ bổ sung kết quả chạy trên Android thật bản cuối sau PR #32 + US27 + UI Redesign) · **Phụ trách:** QA & Reviewer, Lê Thị Phát, Nguyễn Thị Bình Minh, Nguyễn Diên Tiến · **Cập nhật:** 17/12/2026

## 1. Phạm vi & Môi trường kiểm thử

- **Phiên bản mã nguồn:** Nhánh `main` tại `9aaa8aa` (hoàn tất 28/28 User Story R1 + R2 gồm US27 & UI Redesign Modern Fintech, SQLite schema v13).
- **Môi trường kiểm thử tự động:**
  - TypeScript 6.0.3 (`npm run typecheck`)
  - Jest 30.5.2 + `jest-expo` 58.0.16 (`TZ=Asia/Ho_Chi_Minh`)
  - SQLite thực (`sql.js` 1.17.0) cho toàn bộ lớp lưu trữ & migration v1 -> v13
  - React Native Testing Library / JSDOM cho kiểm thử luồng màn hình (`__tests__/us*-screen-qa-test.jsx`)

## 2. Kết quả kiểm chứng tự động (Đã chạy trực tiếp ngày 17/12/2026)

| Hạng mục | Lệnh thực thi | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| Kiểm kiểu tĩnh TypeScript | `npm run typecheck` (`tsc --noEmit`) | **PASS** (0 lỗi) | Bao phủ toàn bộ `src/` và `__tests__/` |
| Toàn bộ bộ Test tự động | `TZ=Asia/Ho_Chi_Minh npm run test` | **PASS — 91/91 suites, 1.942/1.942 tests** (0 fail, 0 skip) | Chạy trên `main` (`9aaa8aa`) |
| Kiểm tra đồng bộ Skill & Tài liệu | `bash scripts/sync-skills.sh --check` | **PASS** (24/24 skill, 0 lỗi) | Kiểm tra cấu trúc, templates, truy vết `**Skill:**`, tên file ASCII |
| Kiểm màu hex cứng (audit) | Quét `src/screens/`, `src/components/` | **PASS** (xác nhận ở PR #30 `SPEC-UI-BUGS-PRE-DEMO` & `ui-redesign-qa-test.ts`) | Dùng 100% token `colors.*` và `typography.*` |

## 3. Phân bổ 91 Test Suites theo lớp chức năng

| Lớp kiểm thử | Số suite | Phạm vi bao phủ | File tiêu biểu |
| :--- | :-: | :--- | :--- |
| **Logic thuần & công thức `budget-logic`** | 30 | Công thức hạn mức ngày (TC1–TC17), chia danh mục, làm tròn tiền VND, định kỳ, tiết kiệm, vay nợ, chia nhóm, chuyển tiền đa ví, sao lưu & nhắc sao lưu (`backupReminder`), phân tích xu hướng (`reportInsights`) | `dailyAllowance-test.ts`, `tc16-test.ts`, `splitGroup-test.ts`, `wallets-logic-test.ts`, `transfers-logic-test.ts`, `backupReminder-test.ts`, `report-insights-test.ts` |
| **Lưu trữ SQLite & Migration (`sql.js`)** | 26 | Khởi tạo schema v1 -> v13 (idempotent, giữ dữ liệu cũ), CRUD atomic `withTransactionAsync`, xoá mềm & dọn sau 30 ngày, khôi phục backup đa phiên bản, lịch nhắc sao lưu | `migrations-test.ts`, `storage-transactions-test.ts`, `storage-wallets-test.ts`, `storage-transfers-test.ts`, `storage-backup-test.ts`, `storage-backup-reminder-test.ts` |
| **QA màn hình & Tương tác người dùng (JSDOM / Design)** | 28 | Toàn bộ màn hình & sheet của `US01`–`US27` (28 User Story), bộ hồi quy 9 lỗi UI (`UI-BUG-01..09`) và bộ kiểm thử `UI Redesign` | `us01-screen-qa-test.jsx` .. `us27-screen-qa-test.jsx`, `ui-bugs-pre-demo-qa-test.jsx`, `ui-redesign-qa-test.ts` |
| **Tiện ích, Định tuyến, Cấu hình & Thông báo** | 7 | Định dạng tiền `35.000đ`, lịch tuần/tháng, bộ lập lịch thông báo 7 ngày, cấu hình `eas.json`, route khởi động, smoke test | `formatMoney-test.ts`, `date-test.ts`, `reminderSchedule-test.ts`, `scheduler-test.ts`, `easConfig-test.ts`, `startRoute-test.ts`, `smoke-test.ts` |

## 4. Kiểm thử phi chức năng & Trên thiết bị Android thật

| Tiêu chí phi chức năng | Kết quả hiện tại | Bằng chứng / Trạng thái |
| :--- | :--- | :--- |
| Tương thích màn hình Android nhỏ (360 x 800 px) | **Đạt (kiểm tĩnh + JSDOM)** | Soát toàn app ở `docs/design/ui-review-full-app.md`; sửa 9 lỗi tràn/chữ cứng ở PR #30 |
| Hoạt động 100% Offline, không đăng nhập | **Đạt** | Toàn bộ dữ liệu qua `expo-sqlite`; không phụ thuộc API mạng |
| Thời gian ghi 1 khoản chi < 5 giây, <= 3 thao tác | **Đạt (luồng thiết kế); Cần bổ sung (đo bấm giờ trên APK cuối)** | Đã xác nhận luồng 3 chạm (`Fab` -> `NumericKeypad` -> `Lưu`); cần ghi số đo trên máy thật ở UAT |
| Chế độ tối (Dark Mode) & tương phản WCAG AA | **Đạt (test tự động)** | Phủ test `us26-screen-qa-test.jsx`; cần chụp màn hình trên máy Android thật |
| Kiểm chứng cài APK thực tế & nâng cấp giữ dữ liệu | **Sprint 2: Đạt (01/12/2026) · Bản cuối sau PR #32 + US27 + UI Redesign: Cần bổ sung** | Cần chạy `eas build -p android --profile preview` bản cuối và điền bảng UAT (`docs/evidence/trial/uat-report-template.md`) |
