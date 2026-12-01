# Sprint 2 Review – Ghi chi, ngân sách, con số hôm nay & bản dùng thử (24/11 – 01/12/2026)

> **Giai đoạn:** 4 – Vibe Code · **Skill:** scrum-sprint (mục 4.2) · **Trạng thái:** Xong (đạt 100% Sprint Goal và đã kiểm chứng trên điện thoại Android thật) · **Phụ trách:** Coordinator & PR Lead, Trần Ninh Nhật Tân (SM) · **Cập nhật:** 01/12/2026

**Sprint Goal:** Trước 03/12, sinh viên dùng Android cài được bản dùng thử, ghi được khoản chi và khoản thu, đặt ngân sách tháng và luôn thấy "Hôm nay còn được tiêu" – kèm màn "Thông tin dùng thử" để nhóm đo A4 trong tuần 04/12 – 10/12.

---

## 1. Kết quả đạt được (10 / 10 Story Point — 100% cam kết)

Toàn bộ 5 User Story của Sprint 2 (không phải cắt US07 dù đường cắt đặt ngày 01/12) + cấu hình EAS Build APK (ADR-03) đã hoàn thành qua đủ 4 pha (BE & Ops → FE → QA & Reviewer → Coordinator PR), vượt qua kiểm thử tự động và được chủ dự án chạy kiểm tra thực tế trên điện thoại Android ngày 01/12/2026:

| Story | SP | Pull Request | Commit merge `main` | Phạm vi đã giao | Trạng thái |
| :--- | :-: | :--- | :---: | :--- | :--- |
| **US01** Ghi khoản chi & dựng khung Expo SDK 58 + SQLite | 3 | PR #7 (`feature/US01-add-expense`) | `1a7810b` | Khung Expo SDK 58 + SQLite (`migrations` v1, `transactions`, `settings`, `appMeta`), `SplashScreen`, `HomeScreen`, `AddExpenseScreen`, 6 chip danh mục, `NumericKeypad`, vuốt đóng, chống double-tap | **Done** |
| **US02** Ngân sách tháng | 2 | PR #9 (`feature/US02-monthly-budget`) | `bbbd4ae` | `computeDayLimit`, `src/storage/budgets.ts` (`saveOnboardingBudget` nguyên tử), `BudgetScreen`, `OnboardingBudgetScreen`, thẻ `NO_BUDGET`, mở tab `Ngân sách` | **Done** |
| **US19** Thông tin dùng thử (đo A4) | 1 | PR #8 (`feature/US19-trial-info`) | `ae674ee` | `computeTrialStats` (T1–T5), `listEntryDates` (chỉ đọc cột `date`, BR-126), khung `SettingsScreen`, `TrialInfoScreen`, icon cài đặt trên Home | **Done** |
| **US03** Hôm nay còn được tiêu & Onboarding 3 trang | 3 | PR #10 (`feature/US03-daily-allowance`) | `dbb7c57` | `computeDailyAllowance` (TC1–TC11), `computeMonthUsage` (Q19), `startRoute`, `DailyAllowanceCard` đủ 5 trạng thái, `ProgressBar`, `OnboardingScreen` 3 trang (`replace` route BR-120) | **Done** |
| **US07** Ghi khoản thu & cấu hình `eas.json` APK | 1 | PR #11 (`feature/US07-add-income`) | `e18c1c5` | `SegmentedControl` (`Chi \| Thu`), chế độ Thu trên `AddExpenseScreen` (xoá lỗi vượt mức khi đổi chế độ), `TransactionItem` thu không icon danh mục, `HomeScreen` hiện `"0đ"` khi chỉ có thu, `eas.json` (`preview` APK) & `app.json` (`com.vikheo.app`, `versionCode: 1`) | **Done** |
| *(Mở rộng kế hoạch)* Backlog Sprint 4–11 & PRD/Plan Sprint 4–5 | — | PR #12 (`docs/expand-backlog-sprints-plans`) | `c6df7aa` | Mở rộng 6 US mới (`US21`–`US26`), tách nhỏ R2/R3 đúng DoR ≤ 5 SP, ADR-05, 3 đặc tả R2.1, trọn bộ PRD + Spec + Plan Sprint 4–5 | **Done** |

---

## 2. Chất lượng kỹ thuật cuối Sprint 2 (tại `main` @ `c6df7aa`)

| Cổng kiểm tra | Kết quả |
| :--- | :--- |
| `npm run typecheck` | PASS — 0 lỗi TypeScript |
| `TZ=Asia/Ho_Chi_Minh npm run test` | PASS — **31/31 suites, 309/309 unit & QA tests** (gồm SQLite thật qua `sql.js` và test màn hình React/JSDOM) |
| Kiểm tra màu cứng (`src/screens`, `src/components`) | PASS — **0 mã hex viết cứng** |
| `scripts/sync-skills.sh --check` | PASS — **30/30 skill đồng bộ** |
| `npx expo config --type public --json` | PASS — `android.package=com.vikheo.app`, `versionCode=1` |
| `EXPO_OFFLINE=1 npx expo export --platform android --output-dir dist` | PASS — **1.220 modules**, bundle `.hbc` 2.7MB |
| Kiểm chứng trên điện thoại Android thật | **Đã chạy và duyệt** ngày 01/12/2026 |

---

## 3. Bằng chứng Skill & Agent đã dùng (truy vết `git log --grep "Skill:"`)

| Skill | Phạm vi áp dụng trong Sprint 2 | Commit tiêu biểu |
| :--- | :--- | :--- |
| `budget-logic` | Schema SQLite, `createTransaction`, `computeDayLimit`, `computeDailyAllowance` (TC1–TC11), `computeMonthUsage`, `computeTrialStats`, `income-test` (TC7) | `0f63071`, `fa4138e`, `30884ae`, `3c1fde5`, `33b9784`, `75feb81`, `d78ce4a` |
| `frontend-ui`, `design-system` | Token `src/theme/`, component (`AmountInput`, `NumericKeypad`, `DailyAllowanceCard`, `ProgressBar`, `SegmentedControl`, `ListRow`), toàn bộ màn hình Sprint 2 | `fc50b68`, `e306974`, `133099b`, `6c9d95f`, `3516e53`, `bad9d58`, `b55c496` |
| `cross-review-qa`, `test-driven-development` | Cross-review độc lập và bộ QA test phát hiện sớm lỗi A→B→A stale data, vuốt đóng Android, atomic onboarding budget, Back sau onboarding | `7f875af`, `f761795`, `60d5fad`, `fc48a6c`, `f107425` |
| `tech-decision`, `writing-plans`, `product-requirements`, `scrum-sprint` | Cấu hình `eas.json` APK (ADR-03), SPEC từng story, mở rộng Backlog Sprint 4–11 & ADR-05 | `848b294`, `09d49fd`, `f543cd9`, `5969a73` |

---

## 4. Điểm chưa hoàn tất & Chuyển sang Sprint 3

| Hạng mục | Trạng thái | Kế hoạch xử lý |
| :--- | :--- | :--- |
| Bằng chứng nghiên cứu (`docs/evidence/survey/*.csv`, phỏng vấn `PV-xx`, ảnh Google Play, test A3) | `Cần bổ sung` | Cặp nghiên cứu bổ sung trước ngày demo 13/12 |
| Đóng gói APK bản phát hành trên tài khoản Expo nhóm & thử cài đè `versionCode 1 → 2` (ADR-03 §8) | Sẵn sàng (`eas.json` xong) | Chạy trước mốc phát bản dùng thử 03/12 |
| Sprint 3 (`US05` → `US06` → `US04`, 11 SP) | Bắt đầu 01/12 | Đã khởi chạy `US05` (`feature/US05-evening-reminder`) |

---

## 5. Retrospective (Bài học từ Sprint 2)

- **Giữ:** Quy trình 4 pha tách biệt (`SPEC` → `BE` → `FE` → `QA` → `PR`), chạy SQLite thật bằng `sql.js`, kiểm tra cứng Race Condition A→B→A và 0 mã hex trước khi mở PR. (Đặc biệt `US07` đạt **PASS ngay vòng 1 QA** nhờ rà soát trước `RF1`, `RF2`, `RF4` trong `SPEC.md`).
- **Cải tiến ở Sprint 3:** Luôn ghi rõ hợp đồng tên trường thực tế trong `SPEC.md` (tránh lệch nhỏ như `remainingToday`/`base`/`used` ở US07) và ghi rõ phụ thuộc `node_modules` khi cài gói Expo mới (`expo-notifications`, `react-native-svg`) trên worktree độc lập.
