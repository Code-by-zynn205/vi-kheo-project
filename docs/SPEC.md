# SPEC – US05: Nhắc ghi chép mỗi tối 21:00 (Sprint 3 · ADR-04)

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, tech-decision (mục 6), frontend-ui (mục 4.3, 6), design-system (mục 4.2, 4.3, 6), budget-logic (mục 6), product-requirements (mục 6) · **Trạng thái:** Chính thức (chủ dự án duyệt triển khai Sprint 3 ngày 01/12/2026) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**Tham chiếu bắt buộc:**
- PRD: `docs/requirements/US05-evening-reminder.md` (AC1 – AC11, Test R1 – R5, Ngoài phạm vi §6)
- ADR: `docs/architecture/ADR-04-reminder-notifications.md` (lịch cuộn 7 ngày với `expo-notifications`, trigger `DATE`, không xin `SCHEDULE_EXACT_ALARM`)
- Thiết kế & Kế hoạch: `docs/plans/specs/2026-11-26-US05-evening-reminder-design.md`, `docs/plans/2026-11-26-US05-evening-reminder.md`
- Đặc tả màn hình: `docs/design/screens/SettingsScreen.md` (mục 1.2–1.4, 2–4), `docs/design/figma-gap-report.md` (A5: nút `"Bật nhắc"` / `"Để sau"`)

---

## 1. Phạm vi (In Scope) & Ngoài phạm vi (Out of Scope)

### In Scope
1. **Logic thuần (`src/logic/reminderSchedule.ts`):**
   - `REMINDER_MINUTES = 21 * 60` (`1260`).
   - `computeReminderSlots(input: { enabled: boolean; today: string; nowMinutes: number; hasEntryToday: boolean }): string[]` trả về `0` hoặc `7` chuỗi `YYYY-MM-DDT21:00` (qua đủ test R1–R5).
   - `shouldInviteReminder(input: { totalCreated: number; reminderEnabled: boolean; inviteShownAt: string | null }): boolean` (trả `true` khi `totalCreated >= 3 && !reminderEnabled && inviteShownAt === null`).
2. **Migration SQLite v2 & Lớp lưu trữ (`src/types.ts`, `src/storage/`):**
   - `Settings` thêm `reminderInviteShownAt: string | null`.
   - `migrations.ts`: nâng `PRAGMA user_version` từ `1` → `2` bằng `ALTER TABLE settings ADD COLUMN reminder_invite_shown_at TEXT` (bảo toàn 100% dữ liệu DB v1; cài mới chạy v1 → v2 lên thẳng `user_version = 2`).
   - `settings.ts`: đọc & cập nhật `reminderInviteShownAt` (`reminder_invite_shown_at`).
   - `transactions.ts`: thêm `countAllTransactions(): Promise<number>` (đếm tổng số khoản đã tạo kể cả bản ghi đã xoá mềm để kiểm mốc khoản thứ 3 – Q5).
3. **Module thông báo cục bộ duy nhất (`src/reminder/scheduler.ts` + cài `expo-notifications`):**
   - Cài `expo-notifications` tương thích Expo SDK 58 (`npx expo install expo-notifications`) và cập nhật phiên bản trong `docs/architecture/technical-design.md` §1, §6.
   - `src/reminder/scheduler.ts` là **module duy nhất** trong `src/` import `expo-notifications`.
   - `REMINDER_CHANNEL_ID = 'daily-reminder'` (tên kênh tiếng Việt `"Nhắc ghi chép"`).
   - `ensureReminderPermission(): Promise<'granted' | 'denied'>`: gọi `setNotificationChannelAsync` **TRƯỚC** `requestPermissionsAsync()` (bắt buộc trên Android 13+, ADR-04 n1).
   - `getReminderPermissionStatus(): Promise<'granted' | 'denied' | 'undetermined'>`: gọi `getPermissionsAsync()`.
   - `syncReminders(now?: Date): Promise<void>`: đọc `getSettings()` + `listEntryDates(today, today)` → tính `computeReminderSlots(...)` → **luôn** gọi `cancelAllScheduledNotificationsAsync()` trước (chống nhân đôi, AC9 & Review Focus #4) → nếu `slots.length > 0` và quyền đã cấp (`granted`), hẹn từng mốc bằng `scheduleNotificationAsync` với trigger `DATE` tại đúng `21:00` giờ địa phương, `channelId: REMINDER_CHANNEL_ID`, nội dung `{ title: 'Ví Khéo', body: 'Hôm nay bạn có khoản chi nào chưa ghi không?', data: { target: '/add' } }`.
   - `subscribeReminderTap(onTap: () => void): () => void`: kiểm tra cold-start `getLastNotificationResponseAsync()` + đăng ký `addNotificationResponseReceivedListener(...)`, khử trùng theo notification identifier, gọi `onTap()` khi người dùng chạm thông báo (AC8, Review Focus #5).
4. **Giao diện (`src/components/ToggleRow.tsx`, `ConfirmDialog.tsx`, `SettingsScreen.tsx`, `AddExpenseScreen.tsx`, `HomeScreen.tsx`, `src/app/_layout.tsx`):**
   - `ToggleRow`: hàng cao ≥ 56px, bấm cả hàng là bật/tắt, nhãn + mô tả + công tắc dựng bằng token `src/theme/` (0 mã hex cứng, 0 emoji).
   - `ConfirmDialog`: mở rộng prop tuỳ chọn `message?: string` và `confirmVariant?: 'dangerText' | 'primary'` (mặc định `'dangerText'` giữ nguyên hành vi cũ).
   - `SettingsScreen`: thêm mục `"Nhắc nhở"` phía trên `"Về dữ liệu"` (`ToggleRow` `"Nhắc ghi chép mỗi tối"`, mô tả `"Khoảng 21:00, chỉ nhắc khi hôm nay bạn chưa ghi khoản nào"`, mặc định tắt – AC1). Bật công tắc lần đầu → hiện `ConfirmDialog` `"Bật nhắc ghi chép?"`, nội dung `"Ví Khéo sẽ gửi 1 thông báo vào buổi tối để bạn nhớ ghi các khoản đã tiêu. Không quảng cáo."`, nút `"Bật nhắc"` / `"Để sau"` → bấm `"Bật nhắc"` gọi `ensureReminderPermission()`: cấp quyền thì lưu `reminderEnabled: true` + `syncReminders()`; từ chối thì giữ tắt + Snackbar `"Bạn có thể bật lại trong cài đặt điện thoại"` (AC3, AC4). Tắt công tắc → lưu `reminderEnabled: false` + `syncReminders()` (AC9). Kiểm quyền lúc lấy focus và khi `AppState` thành `'active'`: nếu `reminderEnabled` bật mà máy đang chặn → hiện khung cảnh báo `"Điện thoại đang chặn thông báo của Ví Khéo"` + nút `"Mở cài đặt điện thoại"` (`Linking.openSettings()`, AC11); nếu người dùng vừa cấp lại quyền ngoài cài đặt máy → tự ẩn cảnh báo và gọi `syncReminders()` (Review Focus #2). Nhận param `askReminder=1` (từ lời mời trên Home) để mở ngay hộp giải thích.
   - `AddExpenseScreen`: sau `saveTransaction()` thành công, gọi `syncReminders()` (best-effort `try/catch`, không bao giờ làm hỏng luồng lưu); kiểm `shouldInviteReminder({ totalCreated, reminderEnabled, inviteShownAt })` — nếu `true`, ghi `updateSettings({ reminderInviteShownAt: new Date().toISOString() })` và điều hướng về Home với `{ pathname: '/', params: { saved: '1', inviteReminder: '1' } }` (AC2).
   - `HomeScreen`: khi có `inviteReminder === '1'`, tiêu thụ cả `saved` và `inviteReminder`, hiện `Snackbar` `"Muốn được nhắc ghi chép mỗi tối?"` với nút `"Bật"` → bấm `"Bật"` mở `/settings?askReminder=1` (luồng P5, AC2).
   - `src/app/_layout.tsx`: khi `bootstrap.status === 'ready'`, gọi `void syncReminders().catch(() => {})` (làm mới lịch cuộn 7 ngày mỗi lần mở app) và gắn `subscribeReminderTap(() => router.push('/add'))` (AC8, Review Focus #5).

### Out of Scope (CẤM làm trong US05)
- Đổi giờ nhắc khác 21:00 (`US26` – Sprint 7).
- Xin quyền `SCHEDULE_EXACT_ALARM` (trái ADR-04 & Q16).
- Nhắc khoản định kỳ 20:00 (`US09a`), nhắc nợ (`US12`), push server (`R3`), 3 dòng mục "Khác" của `US20`.

---

## 2. Phân quyền thư mục (Owned Paths)

| Pha | Bot | Nhánh | Owned Paths | Cấm sửa |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `BE & Ops Builder` | `feat/be-us05` (từ `feature/US05-evening-reminder`) | `package.json`, `package-lock.json`, `app.json` *(chỉ nếu cần plugin)*, `docs/architecture/technical-design.md`, `src/types.ts`, `src/logic/reminderSchedule.ts`, `src/storage/migrations.ts`, `src/storage/settings.ts`, `src/storage/transactions.ts`, `src/reminder/scheduler.ts`, `__tests__/reminderSchedule-test.ts`, `__tests__/scheduler-test.ts`, và cập nhật `__tests__/migrations-test.ts`, `__tests__/storage-appMeta-test.ts`, `__tests__/us01-storage-qa-test.ts`, `__tests__/easConfig-test.ts` *(chỉ cho khớp v2 / plugins)* | `src/screens/**`, `src/components/**`, `src/hooks/**`, `src/app/**`, `src/theme/**` |
| 2 | `FE Builder` | `feat/fe-us05` (từ `feat/be-us05` sau cross-review) | `src/components/ToggleRow.tsx`, `src/components/ConfirmDialog.tsx`, `src/screens/SettingsScreen.tsx`, `src/screens/AddExpenseScreen.tsx`, `src/screens/HomeScreen.tsx`, `src/app/_layout.tsx` | `src/logic/**`, `src/storage/**`, `src/reminder/**`, `src/types.ts`, `__tests__/**`, `package.json` |
| 3 | `QA & Reviewer` | `test/us05` (từ `feat/fe-us05`) | `__tests__/us05-screen-qa-test.jsx` (và cập nhật mock `__tests__/us01-screen-qa-test.jsx` / `us19-screen-qa-test.jsx` nếu hợp đồng thay đổi) | Mọi file trong `src/**`, `package.json`, `app.json` |
| 4 | `Coordinator & PR Lead` | `feature/US05-evening-reminder` | Tích hợp, kiểm chứng toàn bộ, cập nhật `00-master-plan.md` & `requirements/README.md`, mở PR | Không tự viết tính năng lớn; không merge vào `main` |

---

## 3. Lệnh kiểm tra bắt buộc (mọi pha)
1. `npm run typecheck` → 0 lỗi
2. `TZ=Asia/Ho_Chi_Minh npm run test` → 100% PASS (đủ R1–R5, migration v1→v2, scheduler, QA AC1–AC11)
3. `grep -rnE "#[0-9A-Fa-f]{6}" src/screens src/components` → 0 kết quả
4. `scripts/sync-skills.sh --check` (Git Bash) → 30 skill đồng bộ
5. `EXPO_OFFLINE=1 npx expo export --platform android --output-dir dist` → xuất bundle Android thành công
