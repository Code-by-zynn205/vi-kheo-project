# Thiết kế kỹ thuật – Ví Khéo

> **Giai đoạn:** 4 – Vibe Code · **Skill:** tech-decision (mục 4.3) · **Trạng thái:** Đã cập nhật (đồng bộ hoàn chỉnh lớp R1 + R2, SQLite schema v13, PR #32 + US27 + UI Redesign) · **Phụ trách:** Lê Thị Phát, Nguyễn Đức Minh Nghĩa, Nguyễn Thị Bình Minh, Nguyễn Diên Tiến · **Cập nhật:** 17/12/2026

File này là nơi duy nhất ghi công nghệ, cấu trúc thư mục và lệnh của dự án. `writing-plans` lấy mục 1 làm **Tech Stack**, mục 2 làm đường dẫn file, mục 4 làm lệnh kiểm tra.

## 1. Ngăn xếp công nghệ

| Thành phần | Công nghệ | Phiên bản | Quyết định |
| :--- | :--- | :--- | :--- |
| Nền tảng app | React Native qua Expo, TypeScript – chỉ Android trong MVP | Expo SDK 58 (`expo` 58.1.0), React Native 0.88.1, React 19.3.0, TypeScript 6.0.3 | ADR-01 |
| Lưu dữ liệu và sinh UUID | SQLite trên máy qua `expo-sqlite`, UUID v4 qua `expo-crypto` | `expo-sqlite` 58.0.18, `expo-crypto` 58.0.9 | ADR-02, SPEC US01 §3.3 |
| Unit test | Jest với preset `jest-expo`, SQLite thật qua `sql.js` | Jest 30.5.2, `jest-expo` 58.0.16, `sql.js` 1.17.0 | ADR-01 (B5), spec US01 phần A2 |
| Vẽ biểu đồ tròn (US04) | `react-native-svg` – vẽ `DonutChart` bằng SVG, chạy trong Expo Go | `react-native-svg` 15.16.0 (cài bằng `npx expo install react-native-svg`) | Spec US04 §3.1 |
| Thông báo 21:00 (US05) | `expo-notifications` – thông báo cục bộ, lịch cuộn 7 ngày bằng trigger `DATE` | `expo-notifications` 58.1.10 (`~58.1.10`) | ADR-04 (Đề xuất) |
| Sao lưu và khôi phục (US10) | Ghi file vào cache bằng `expo-file-system` (API `File`/`Paths`), mở bảng chia sẻ bằng `expo-sharing`, chọn file khôi phục bằng `expo-document-picker`, băm SHA-256 bằng `expo-crypto` (`digestStringAsync`) | `expo-file-system` 58.0.15 (`~58.0.15`), `expo-sharing` 58.0.24 (`~58.0.24`), `expo-document-picker` 58.0.5 (`~58.0.5`) – cài bằng `npx expo install` | ADR-05, SPEC US10 §3.1 |
| Phát hành bản dùng thử | EAS Build, profile `preview`, file APK | — | ADR-03 (Đề xuất) |
| Điều hướng giữa màn hình | Expo Router, thư mục `src/app` (35 route file) | `expo-router` 58.0.33 | Spec US01 phần A2 (26/11/2026) |
| Giao diện tối (Dark Mode, US26) | `expo-system-ui` + `ThemeContext` (`lightColors` / `darkColors` / `SYSTEM`) | `expo-system-ui` ~58.0.7, `userInterfaceStyle: "automatic"` trong `app.json` | PR #31 |

Khi code: chạy thử trên **Expo Go** (Android) – `expo-sqlite` và thông báo cục bộ đều có sẵn trong Expo Go (ADR-01 n1, n4). Bản cho người dùng thử: APK theo ADR-03.

## 2. Cấu trúc thư mục

App nằm ở **gốc repo** (cạnh `docs/`, `scripts/`). Mã nguồn trong `src/` theo `frontend-ui` mục 4.2:

```
src/
├── app/            35 file route Expo Router – ánh xạ màn hình và tab `(tabs)/`
├── hooks/          11 module hook nối màn hình với storage/logic (useAppBootstrap, useToday, useWallets...)
├── types.ts        kiểu dữ liệu theo budget-logic 4.1, enum theo data-analysis.md mục 7
├── theme/          5 file token sáng/tối từ design-system (colors.ts, typography.ts, spacing.ts, surfaces.ts, ThemeContext.tsx)
├── components/     55 component dùng chung theo design-system (AmountInput, NumericKeypad, DonutChart, BackupReminderCard, AllocationBar, GradientBackdrop, MiniProgressRing, ReportKpiBanner, SpendingTrendChart...)
├── screens/        34 màn hình <ScreenName>.tsx + useHomeBudgetMode.ts
├── logic/          29 module hàm thuần (dailyAllowance.ts, reportByCategory.ts, wallets.ts, transfers.ts, backupReminder.ts, reportInsights.ts...)
├── storage/        20 module lưu trữ SQLite (db.ts, migrations.ts v1->v13, transactions.ts, wallets.ts, backupReminder.ts...)
├── reminder/       hẹn / huỷ thông báo nhắc định kỳ & vay nợ (scheduler.ts, ADR-04)
└── utils/          formatMoney.ts ('35.000đ'), date.ts, backupFileAdapter.ts
__tests__/          91 file test (*-test.ts / *-test.jsx) + helpers/ (tổng 1.942 tests)
```

Quy tắc phụ thuộc: `screens` → `components`, `logic`, `storage`, `utils` · `logic` không phụ thuộc gì ngoài `utils` · `storage` không gọi `screens`, `logic` · hàm trong `logic` nhận `today` làm tham số, không tự đọc giờ máy (`budget-logic` mục 6).

## 3. Dữ liệu và lưu trữ

Kiểu dữ liệu theo `budget-logic` mục 4.1 và `docs/requirements/data-analysis.md` mục 4 – **không định nghĩa lại**. Bảng dưới chỉ ghi cách hiện thực trong SQLite. Tên cột trong DB viết `snake_case`; lớp `storage` đổi sang `camelCase` khi trả về.

| Dữ liệu | Bảng | Cột và ràng buộc | Ghi chú |
| :--- | :--- | :--- | :--- |
| E01 `Transaction` | `transactions` | `id TEXT PRIMARY KEY` · `type TEXT NOT NULL CHECK (type IN ('EXPENSE','INCOME','TRANSFER_OUT','TRANSFER_IN','ADJUSTMENT'))` · `amount INTEGER NOT NULL` (`1..99999999` cho thu/chi; `<= 999999999` cho chuyển/điều chỉnh) · `category_id` · `note` (`<= 100`) · `date` · `source` (`v4`) · `recurring_occurrence_id` (`v4`) · `exclude_from_report` (`v7`) · `budget_month` (`v7`) · `has_splits` (`v7`) · `wallet_id` (`v12`, mặc định `'wallet_default'`) · `transfer_peer_id` (`v12`) · `signed_delta` (`v12`) · `created_at` · `updated_at` · `deleted_at` | Chỉ mục ngày, `budget_month`, `recurring_occurrence_id`, `wallet_id`, `transfer_peer_id`. Mọi truy vấn đọc lọc `deleted_at IS NULL` (BR-91) |
| E02 `MonthlyBudget` | `monthly_budgets` | `month TEXT PRIMARY KEY` · `amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999)` · `source TEXT NOT NULL` · `reserve_fixed_costs INTEGER NOT NULL DEFAULT 0` (`v4`) · `created_at` · `updated_at` | Mỗi tháng tối đa 1 bản ghi (BR-20); `reserve_fixed_costs` phục vụ US09b |
| E03 `Category` | `categories` (`v9`), `category_merges` (`v9`) | `categories`: `id`, `kind` (`EXPENSE`/`INCOME`), `name`, `normalized_name`, `icon_key`, `color_key`, `parent_id` (tối đa 2 cấp), `sort_order`, `is_system`, `hidden` · `category_merges`: hỗ trợ hoàn tác gộp trong 24h | Khởi tạo từ hằng số ở v1–v8; từ v9 seed 6 danh mục chi hệ thống + `'thu_nhap'` |
| `E04` `Settings` | `settings` | Một dòng `id = 1`: `reminder_enabled` · `reminder_time` · `week_starts_on` · `onboarding_done_at` · `reminder_invite_shown_at` (`v2`) · `budget_mode` (`v11`: `DAILY_ALLOWANCE`/`MONTHLY_ONLY`) · `theme_mode` (`v11`: `SYSTEM`/`LIGHT`/`DARK`) · `default_wallet_id` (`v12`, mặc định `'wallet_default'`) · `backup_reminder_snoozed_until` (`v13`, US27) | Mặc định theo `data-analysis.md` E04; `backup_reminder_snoozed_until` không xuất vào JSON sao lưu |
| E05 `AppMeta` | `app_meta` + `PRAGMA user_version` | Một dòng `id = 1`: `install_id TEXT` · `first_open_date TEXT`; `CURRENT_SCHEMA_VERSION = 13` | `first_open_date` dùng cho `TrialInfoScreen` (BR-126) |
| E19 `BackupRecord` | `backup_records` (`v3`) | `id TEXT PRIMARY KEY` · `kind` (`EXPORT_JSON_FULL`/`EXPORT_CSV`/`IMPORT_JSON`) · `created_at` · `schema_version` · `record_count` · `checksum` (SHA-256) | File JSON không chứa `install_id` (BR-128); `deleteAllData()` xoá sạch cả bảng |
| E10–E11 `Recurring` | `recurring_rules`, `recurring_occurrences` (`v4`) | Quy tắc định kỳ (`DAILY`/`WEEKLY`/`BIWEEKLY`/`MONTHLY`/`YEARLY`, `CONFIRM`/`AUTO`, `is_fixed_cost`) và bảng phát sinh (`PENDING`/`POSTED`/`SKIPPED`, `UNIQUE(rule_id, due_date)`) | Triển khai ở US09a/US09b (PR #23) |
| E08 `Tag` | `tags`, `transaction_tags` (`v5`) | `tags`: `id`, `name` (`<= 20`), `normalized_name UNIQUE`, `color` · `transaction_tags`: `PRIMARY KEY (transaction_id, tag_id)` | Tối đa 5 nhãn/giao dịch (US24, PR #22) |
| E12–E13 `Goal` | `savings_goals`, `goal_contributions` (`v6`) | Mục tiêu (`target_amount`, `target_date`, `reserve_monthly`, `status`) và lịch sử góp/rút (`DEPOSIT`/`WITHDRAW`) | Triển khai ở US11 (PR #24) |
| E07 `Split` | `transaction_splits` (`v7`) | `id`, `transaction_id`, `category_id`, `amount`, `note` | Chia một giao dịch vào nhiều danh mục (US22b, PR #26) |
| E16–E18 `SplitGroup` | `split_groups`, `split_members`, `split_expenses`, `split_shares`, `settlements` (`v8`) | Nhóm chia tiền (`EQUAL`/`EXACT`/`PERCENT`), phần từng người và thanh toán tối giản lượt chuyển | Triển khai ở US15 (PR #25) |
| E09 `CategoryBudget` | `category_budgets` (`v9`) | `month`, `category_id`, `amount` (`1000..99999999`), `rollover_policy` (`NONE`/`CARRY_LEFTOVER`), `alert_at_percent` (`50..100`) | Hạn mức chi theo danh mục (US14, PR #28) |
| E14–E15 `Debt` | `debts`, `debt_payments` (`v10`) | Chiều nợ (`I_OWE`/`OWED_TO_ME`), trạng thái (`OPEN`/`PARTIALLY_PAID`/`SETTLED`/`FORGIVEN`), trả từng phần | Vay mượn bạn bè (US12, PR #27) |
| E06 `Wallet` | `wallets` (`v12`) | `id`, `name` (`<= 30`), `normalized_name UNIQUE`, `type` (`CASH`/`BANK`/`EWALLET`/`SAVINGS`/`OTHER`), `opening_balance`, `include_in_budget`, `status` | Seed mặc định `'wallet_default'` ("Ví chính"); số dư tính từ giao dịch + `ADJUSTMENT` (US13a/b, PR #32) |

Ghi nhiều bản ghi (xoá toàn bộ dữ liệu BR-129, khởi tạo DB lần đầu, khôi phục file sao lưu US10) chạy trong `withTransactionAsync` để không có bản ghi dở (EC-13, ADR-02).

**Hai chỗ chưa khớp, cặp dữ liệu thống nhất trước khi viết `src/storage/`:**
1. Giá trị `type`: `budget-logic` 4.1 viết `'expense' | 'income'`, `data-analysis.md` mục 7 viết `EXPENSE`, `INCOME`. Đề xuất: theo `data-analysis.md` (quy tắc của `product-requirements` mục 6), sửa `budget-logic` 4.1.
2. `MonthlyBudget` trong `budget-logic` 4.1 chưa có `source` (`MANUAL` / `COPIED_FROM_PREVIOUS`, BR-22) – thêm khi PO chốt Q2.

**Cách đổi cấu trúc dữ liệu khi đã có người dùng thử:** mỗi thay đổi tăng `PRAGMA user_version` thêm 1 và thêm một hàm migration trong `src/storage/migrations.ts`; chỉ thêm bảng/cột, không đổi tên hay xoá (`data-analysis.md` E05). Trước khi phát bản mới: cài đè lên máy đang có dữ liệu, kiểm dữ liệu cũ còn đủ (ADR-03 mục 8).

## 4. Lệnh

Chạy từ thư mục gốc repo, trên Windows (PowerShell hoặc Git Bash).

| Việc | Lệnh | Kết quả mong đợi | Nguồn |
| :--- | :--- | :--- | :--- |
| Dựng khung (một lần, task đầu plan US01) | `npx --yes create-expo-app@latest ../vi-kheo-scaffold` | `create-expo-app` 5.0.0 chọn `default@sdk-58`. Từ dự án mẫu, giữ cấu hình gốc đã rút gọn và ba route tối thiểu | Đã chạy |
| Cài thư viện theo lockfile | `npm ci` | Cài đúng phiên bản trong `package-lock.json` | — |
| Thêm SQLite và UUID (một lần) | `npx expo install expo-sqlite expo-crypto` | Cài phiên bản tương thích SDK 58 | Đã chạy |
| Thêm sao lưu/khôi phục (một lần, US10) | `npx expo install expo-file-system expo-sharing expo-document-picker` | `~58.0.15`, `~58.0.24`, `~58.0.5`. Lệnh tự thêm plugin `expo-sharing` vào `app.json`; bản này không dùng tính năng nhận chia sẻ nên giữ nguyên `app.json` | Đã chạy |
| Cài bộ test (một lần) | `npx expo install jest-expo jest @types/jest "--" --dev`, rồi `npm install --save-dev sql.js @types/sql.js` | Trên Windows, Expo đưa ba gói Jest vào `dependencies`. Đã chuyển chúng sang `devDependencies` và chạy `npm install` để cập nhật lockfile | n4, đã chạy |
| Chạy app khi code | `npx expo start` rồi quét mã QR bằng Expo Go trên Android | App mở trên điện thoại | Kiểm trên điện thoại khi tích hợp giao diện US01 |
| Kiểm tra bundle Android | `npx expo export --platform android --output-dir dist` | Metro xuất bundle Android vào `dist/` | Đã chạy với `EXPO_OFFLINE=1` |
| Chạy unit test | `npm run test` (script `"test": "jest"`, `"jest": { "preset": "jest-expo" }` trong `package.json`) | Mọi test pass | n4 (tài liệu dùng `jest --watchAll`; bỏ `--watchAll` để chạy một lần rồi dừng) |
| Kiểm kiểu TypeScript | `npm run typecheck` (script `tsc --noEmit`) | Không lỗi | — |
| Build APK | `eas build -p android --profile preview` | Có link tải APK trên trang build của EAS | ADR-03 n2 |
| Phát hành bản dùng thử | Gửi link build EAS cho người dùng thử (nhóm Zalo / mã QR) | Cài được theo mục 5 | ADR-03 |

## 5. Hướng dẫn cài cho người dùng thử (Android)

1. Mở link nhóm gửi trên điện thoại Android, tải file APK.
2. Khi máy hỏi, cho phép cài ứng dụng từ nguồn này.
3. Mở Ví Khéo. **Không gỡ app trong tuần dùng thử** – gỡ app là mất dữ liệu (EC-10); bản cập nhật cài đè lên, dữ liệu vẫn giữ.

## 6. Quy ước code và thư viện

| Mục | Quy ước |
| :--- | :--- |
| Đặt tên file | Màn hình, component: `PascalCase.tsx` · hàm, module: `camelCase.ts` · test: `__tests__/<tên>-test.ts` |
| Format, lint | Cần bổ sung – chốt trong Pull Request dựng khung |
| Ngôn ngữ chữ trên giao diện | Tiếng Việt có dấu, chép từ đặc tả màn hình |
| Tiền | Số nguyên VND, hiển thị `35.000đ` qua `src/utils/formatMoney.ts` (`budget-logic` mục 6) |
| Bí mật | Không commit khoá ký, `credentials.json`, file `.env` (AGENTS.md quy tắc 13) |

**Thư viện được phép:**

| Thư viện | Dùng cho | Quyết định |
| :--- | :--- | :--- |
| `expo`, `react`, `react-native`, `typescript`, `@types/react` | Nền tảng và kiểu React | ADR-01, mẫu SDK 58 |
| `expo-sqlite` 58.0.18 | Lưu dữ liệu | ADR-02 |
| `jest` 30.5.2, `jest-expo` 58.0.16, `@types/jest` 30.0.0 | Unit test, chỉ `devDependencies` | ADR-01 (B5) |
| `expo-notifications` 58.1.10 | Nhắc 21:00 (US05) | ADR-04 (Đề xuất) |
| `expo-router` 58.0.33 | Điều hướng | Spec US01 phần A2 |
| `expo-constants`, `expo-linking`, `react-native-safe-area-context`, `react-native-screens`, `react-dom` 19.3.0 | Phụ thuộc của Router và các gói Router dùng. `react-dom` khớp React để npm giải được cây phụ thuộc của Router | Mẫu SDK 58 |
| `expo-crypto` 58.0.9 | `Crypto.randomUUID()` cho `id`, `installId`; `digestStringAsync` băm SHA-256 file sao lưu (US10) | Spec US01 phần A4, ADR-05 |
| `expo-file-system` 58.0.15 | Ghi file JSON/CSV vào cache, đọc file khôi phục (US10) | ADR-05 |
| `expo-sharing` 58.0.24 | Mở bảng chia sẻ file sao lưu (US10) | ADR-05 |
| `expo-document-picker` 58.0.5 | Chọn file JSON để khôi phục (US10) | ADR-05 |
| `sql.js` 1.17.0, `@types/sql.js` 1.16.1 (chỉ `devDependencies`) | Unit test lớp `storage` với SQLite thật | Spike đã chạy thành công với preset `jest-expo` |
| `react-native-svg` 15.16.0 | Vẽ `DonutChart` (US04) | Spec US04 §3.1 |

## 7. Lịch sử thay đổi

| Ngày | Thay đổi | ADR | Người sửa |
| :--- | :--- | :--- | :--- |
| 26/11/2026 | Tạo bản đầu | ADR-01, ADR-02, ADR-03 | Nguyễn Diên Tiến (AI Claude Code soạn) |
| 01/12/2026 | Ghi `expo-notifications` 58.1.10 (mục 1, 6); thêm cột `reminder_invite_shown_at` (migration v2, `PRAGMA user_version = 2`) | ADR-04 | BE & Ops Builder (AI) |
| 01/12/2026 | Cài `react-native-svg` 15.16.0 (mục 1, 6) cho `DonutChart` US04; thêm hàm thuần `weekRange`, `monthRange`, `formatDateRange` (`src/utils/date.ts`) và `reportByCategory` (`src/logic/`) | Spec US04 | BE & Ops Builder (AI) |
| 01/12/2026 | Cài `expo-file-system` 58.0.15, `expo-sharing` 58.0.24, `expo-document-picker` 58.0.5 (mục 1, 4, 6); thêm bảng `backup_records` (E19, migration v3, `PRAGMA user_version = 3`, `CURRENT_SCHEMA_VERSION = 3`); thêm `src/logic/backup.ts`, `src/storage/backup.ts`, `src/utils/backupFileAdapter.ts` | ADR-05, SPEC US10 | BE & Ops Builder (AI) |
| 02/12 – 05/12/2026 | Mở rộng trọn vẹn lớp R2 (`migrations.ts` v4 -> v12): `recurring_*` (`v4`), `tags` (`v5`), `savings_goals` (`v6`), `transaction_splits` (`v7`), `split_*` (`v8`), `categories`/`category_budgets` (`v9`), `debts` (`v10`), `budget_mode`/`theme_mode` + `expo-system-ui` (`v11`), `wallets` + rebuild `transactions` (`v12`) | ADR-01..05 | BE, FE, QA & Coordinator (PR #17–#32) |
| 17/12/2026 | Bổ sung `backup_reminder_snoozed_until` vào `settings` (migration v13, `CURRENT_SCHEMA_VERSION = 13`), `src/logic/backupReminder.ts` và `src/components/BackupReminderCard.tsx` cho US27 | ADR-02, ADR-05 | Antigravity (US27) |
| 17/12/2026 | Đồng bộ bảng kiến trúc & từ điển schema v1–v13 theo trạng thái code thực tế trên `main` (`9aaa8aa`, PR #32 + US27 + UI Redesign Modern Fintech) | — | Coordinator |

## Nguồn (đọc ngày 26/11/2026)

| Mã | Nguồn | Nội dung dùng |
| :--- | :--- | :--- |
| n1 | [Expo – SDK 58 changelog](https://expo.dev/changelog/sdk-58) | SDK 58 (15/10/2026), React Native 0.88 |
| n2 | [Expo – SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/) | `openDatabaseAsync`, `withTransactionAsync`, `PRAGMA user_version` |
| n3 | [Expo – Build APKs for Android](https://docs.expo.dev/build-reference/apk/) | Profile `preview` ra APK |
| n4 | [Expo – Unit testing with Jest](https://docs.expo.dev/develop/unit-testing/) (02/11/2026) | Lệnh cài trên Windows, preset `jest-expo`, đuôi `-test.ts`, SDK 58 cần Jest 30 |
