# SPEC — US20: Quyền riêng tư, giới thiệu và xoá toàn bộ dữ liệu

> **Branch mục tiêu:** `feature/US20-privacy-data` (tách từ `main` @ `a63edc5`)  
> **Sprint:** Sprint 4 (R1.5) · **Story Point:** 2 · **Ưu tiên:** Should  
> **Phụ trách:** `Coordinator & PR Lead` (SPEC & PR) · `BE & Ops Builder` (`isDeleteConfirmValid`, `deleteAllData` nguyên tử) · `FE Builder` (`TextField`, `Button` danger, `Icon` warning, `PrivacyScreen`, `AboutScreen`, `DeleteAllDataScreen`, `SettingsScreen` & `_layout` reset) · `QA & Reviewer` (Cross-review & Automated QA)  
> **Tài liệu nguồn:**
> - `docs/requirements/US20-privacy-data.md` (AC1–AC7, BR-120, BR-129, EC-10, EC-13, Q20)
> - `docs/design/screens/SettingsScreen.md`, `PrivacyScreen.md`, `AboutScreen.md`, `DeleteAllDataScreen.md`
> - `docs/plans/2026-12-01-US20-privacy-data.md` & `docs/plans/specs/2026-12-01-US20-privacy-data-design.md`
> - `docs/discovery/01-project-intake.md` (Giảng viên: `Nguyễn Thanh Yên Tùng`, Nhóm: `Messi – 10 thành viên`)

---

## 1. Mục tiêu & Phạm vi

Hoàn thiện mục **"Khác"** trên `SettingsScreen` với đầy đủ 4 dòng (`"Thông tin dùng thử"`, `"Quyền riêng tư"`, `"Giới thiệu"`, `"Xoá toàn bộ dữ liệu"` tone danger) và dựng 3 màn hình còn lại của nhóm Cài đặt:
1. **`PrivacyScreen` (`/privacy`):** 4 thẻ tĩnh giải thích dữ liệu chỉ lưu trên máy, không thu dữ liệu cá nhân, quy tắc dùng thử và gỡ app.
2. **`AboutScreen` (`/about`):** Logo 72×72, tên `"Ví Khéo"`, phiên bản động từ `expo-constants` (`"Phiên bản <version>"`), thẻ mô tả app và thẻ thông tin nhóm / môn học / giảng viên.
3. **`DeleteAllDataScreen` (`/delete-all-data`):** Khung cảnh báo, ô nhập `TextField` yêu cầu gõ chính xác `"XOÁ"` hoặc `"XOA"` chữ hoa (bỏ khoảng trắng đầu/cuối — Q20, BR-129), nút `Button` variant `'danger'` xoá nguyên tử toàn bộ dữ liệu SQLite (`withTransactionAsync`, EC-13), huỷ toàn bộ lịch thông báo (`syncReminders()`, US05), không có Snackbar Hoàn tác, đặt lại bootstrap & điều hướng về luồng mở app lần đầu (`SplashScreen` → `OnboardingScreen`, BR-120) sao cho bấm Back Android không quay lại màn cũ.

### Ngoài phạm vi (CẤM thêm)
- Không xoá một phần theo tháng hay danh mục.
- Không tự sao lưu trước khi xoá (sao lưu thuộc US10 Sprint 4).
- Không thêm link web, đánh giá app hay chia sẻ app trên `AboutScreen`.
- Không thêm văn bản pháp lý R3.

---

## 2. Owned Paths (Ranh giới sở hữu file)

| Bot | Nhánh | Owned Paths |
| :--- | :--- | :--- |
| `BE & Ops Builder` | `feat/be-us20` | `src/logic/deleteConfirm.ts` (mới), `src/storage/reset.ts` (mới), `__tests__/deleteConfirm-test.ts` (mới), `__tests__/storage-reset-test.ts` (mới) |
| `FE Builder` | `feat/fe-us20` | `src/components/TextField.tsx` (mới), `src/components/Button.tsx`, `src/components/Icon.tsx`, `src/screens/PrivacyScreen.tsx` (mới), `src/screens/AboutScreen.tsx` (mới), `src/screens/DeleteAllDataScreen.tsx` (mới), `src/screens/SettingsScreen.tsx`, `src/app/privacy.tsx` (mới), `src/app/about.tsx` (mới), `src/app/delete-all-data.tsx` (mới), `src/app/_layout.tsx` |
| `QA & Reviewer` | `test/us20` | `__tests__/us20-screen-qa-test.jsx` (mới), và cập nhật mock ở các file `__tests__/*.jsx` cũ nếu cần |

**Cấm:** Không chỉnh sửa `package.json`, `app.json`, `src/theme/**`, `src/storage/migrations.ts`, `src/reminder/**`. Không thêm thư viện mới.

---

## 3. Hợp đồng kỹ thuật chi tiết

### 3.1 BE & Ops Contracts (`feat/be-us20`)

#### A. `src/logic/deleteConfirm.ts` (mới)
```ts
/**
 * BR-129 & Q20: chỉ hợp lệ khi chuỗi sau khi bỏ khoảng trắng đầu/cuối
 * bằng đúng 'XOÁ' (chữ hoa, có dấu ở Á) hoặc 'XOA' (chữ hoa, không dấu).
 * Không nhận chữ thường ('xoa', 'xoá') hoặc đặt dấu sai vị trí ('XÓA').
 */
export function isDeleteConfirmValid(input: string): boolean;
```
- Chuẩn hoá NFC (`input.trim().normalize('NFC')`) trước khi so sánh `=== 'XOÁ' || === 'XOA'` để bàn phím tiếng Việt dùng tổ hợp dấu NFD (`XOA\u0301`) vẫn khớp chính xác `'XOÁ'`, trong khi `'XÓA'` (dấu ở O), `'xoa'`, `'xoá'`, `'XO'`, `''` đều trả `false`!

#### B. `src/storage/reset.ts` (mới)
```ts
/**
 * BR-129 & EC-13: xoá toàn bộ dữ liệu người dùng nguyên tử trong `withTransactionAsync`.
 * Nếu bất kỳ bước nào lỗi, SQLite rollback toàn bộ và dữ liệu cũ còn nguyên vẹn.
 */
export async function deleteAllData(): Promise<void>;
```
Các thao tác bên trong `await getDb().withTransactionAsync(async () => { ... })`:
1. `DELETE FROM transactions`
2. `DELETE FROM monthly_budgets`
3. `DELETE FROM settings` và `INSERT INTO settings (id) VALUES (1)` (đặt lại toàn bộ cột về mặc định của schema: `reminder_enabled = 0`, `reminder_time = '21:00'`, `week_starts_on = 'MONDAY'`, `onboarding_done_at = NULL`, `reminder_invite_shown_at = NULL`)
4. `DELETE FROM app_meta` (để lần khởi chạy / `ensureAppMeta` kế tiếp sinh `installId` mới và `firstOpenDate` mới theo BR-129).

#### C. Bộ test BE bắt buộc (TDD)
1. `__tests__/deleteConfirm-test.ts`:
   - **D1 (AC4):** `''`, `'   '`, `'xoa'`, `'xoá'`, `'XO'`, `'XÓA'`, `'XOÁ thêm'` → `false`.
   - **D2 (AC5):** `'XOÁ'`, `'  XOÁ  '`, `'XOA'`, `'  XOA  '`, và dạng NFD `'XOA\u0301'` → `true`.
2. `__tests__/storage-reset-test.ts` (dùng SQLite thật `sql.js`):
   - **D3 (AC6):** Seed 5 giao dịch (gồm cả thu, chi, xoá mềm), 2 ngân sách tháng, `settings` đã bật nhắc + `onboardingDoneAt` khác null + `reminderInviteShownAt` khác null, và `app_meta` có `installId`/`firstOpenDate`. Gọi `deleteAllData()` → bảng `transactions` và `monthly_budgets` có 0 dòng; `getSettings()` trả về mặc định (`reminderEnabled === false`, `onboardingDoneAt === null`, `reminderInviteShownAt === null`, `reminderTime === '21:00'`, `weekStartsOn === 'MONDAY'`); bảng `app_meta` có 0 dòng; sau đó gọi `ensureAppMeta(today)` sinh ra `installId` mới khác `installId` cũ.
   - **D4 (AC7, Review Focus #1):** Tạo SQLite trigger `BEFORE DELETE ON app_meta` gọi `SELECT RAISE(ABORT, 'simulated failure')` để ép lỗi ở bước cuối của `deleteAllData()` → `deleteAllData()` reject VÀ rollback toàn bộ: 5 giao dịch, 2 ngân sách, `settings` và `app_meta` cũ còn nguyên 100%!

---

### 3.2 FE Contracts (`feat/fe-us20`)

#### A. `src/components/Button.tsx` & `src/components/Icon.tsx`
- `Button.tsx`: mở rộng `ButtonVariant = 'primary' | 'secondary' | 'text' | 'dangerText' | 'danger'`.
  - Khi `variant === 'danger'`: nền `colors.danger` (khi `disabled`: `colors.border`), chữ `colors.onPrimary` (khi `disabled`: `colors.textSecondary`). Giữ nguyên 100% các variant cũ.
- `Icon.tsx`: thêm `'warning'` vào `IconName` (tam giác / vòng tròn + dấu chấm than vẽ bằng `line`/`ring`/`dot` 24×24 như các icon khác, không emoji, không thư viện mới).

#### B. `src/components/TextField.tsx` (mới, `design-system` §4.3)
```ts
export interface TextFieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  helperText?: string;
  error?: string;
  editable?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoCorrect?: boolean;
  testID?: string;
}
```
- Nhãn trên (`typography.body`, `colors.textPrimary`), ô `TextInput` có `minHeight: spacing.touch` (48px), viền `colors.border` (khi focus: `colors.primary`; khi có `error`: `colors.danger`), nền `colors.bgCard`, chữ `colors.textPrimary`, placeholder `colors.textSecondary`.
- Dòng phụ dưới: ưu tiên `error` (`colors.dangerText`) hoặc `helperText` (`colors.textSecondary`), kiểu `typography.caption`.
- 0 màu hex cứng, 0 emoji.

#### C. `src/screens/SettingsScreen.tsx` (AC1)
- Trong mục **"Khác"** (hiện đã có `"Thông tin dùng thử"`), bổ sung đủ 3 `ListRow` còn lại đúng thứ tự:
  1. `"Thông tin dùng thử"` → `router.push('/trial-info')`
  2. `"Quyền riêng tư"` → `router.push('/privacy')`
  3. `"Giới thiệu"` → `router.push('/about')`
  4. `"Xoá toàn bộ dữ liệu"` (`tone="danger"`) → `router.push('/delete-all-data')`
- Giữ nguyên 100% mục Ngân sách (US02) và Nhắc nhở (US05).

#### D. `src/screens/PrivacyScreen.tsx` & `src/app/privacy.tsx` (AC2)
- `TopBar` back-title: `"Quyền riêng tư"`, nút quay lại gọi `router.back()`.
- `ScrollView` chứa đúng 4 thẻ tĩnh với chữ **nguyên văn** từ `PrivacyScreen.md` mục 4:
  1. `"Dữ liệu lưu ở đâu"` · `"Mọi khoản chi, khoản thu, ngân sách chỉ lưu trên điện thoại này. Ví Khéo không có máy chủ, không gửi dữ liệu đi đâu."`
  2. `"Ví Khéo không thu"` · `"Họ tên, số điện thoại, email, vị trí, danh bạ. Không có quảng cáo."`
  3. `"Khi bạn tham gia dùng thử"` · `"Nhóm chỉ hỏi số ngày bạn có ghi chép, xem ở màn Thông tin dùng thử. Không hỏi số tiền hay nội dung khoản chi."`
  4. `"Gỡ app"` · `"Gỡ app sẽ xoá toàn bộ dữ liệu và không khôi phục được."`

#### E. `src/screens/AboutScreen.tsx` & `src/app/about.tsx` (AC3)
- `TopBar` back-title: `"Giới thiệu"`, nút quay lại gọi `router.back()`.
- Khối đầu trang:
  - Logo 72×72 nền `colors.primary`, bo góc `radius.card`, chứa `<Icon name="wallet" size={36} color={colors.onPrimary} />`.
  - Tên `"Ví Khéo"` (`typography.screenTitle`, `colors.textPrimary`).
  - Phiên bản động từ `Constants.expoConfig?.version ?? '1.0.0'`: `` `Phiên bản ${version}` `` (`typography.caption`, `colors.textSecondary`).
- Thẻ mô tả: `"App quản lý chi tiêu tối giản cho sinh viên: ghi một khoản chi trong dưới 5 giây và luôn biết hôm nay còn được tiêu bao nhiêu."`
- Thẻ thông tin dạng hàng nhãn – giá trị:
  - `"Nhóm"` · `"Messi – 10 thành viên"`
  - `"Môn học"` · `"Quản lý dự án Agile/Scrum"`
  - `"Giảng viên"` · `"Nguyễn Thanh Yên Tùng"`

#### F. `src/screens/DeleteAllDataScreen.tsx`, `src/app/delete-all-data.tsx` & `src/app/_layout.tsx` (AC4–AC7)
- `TopBar` back-title: `"Xoá toàn bộ dữ liệu"`, nút quay lại gọi `router.back()` (khoá khi đang xoá `deleting`).
- Khung cảnh báo: nền `colors.warningLight`, viền 1px `colors.danger`, bo góc `radius.card`:
  - `<Icon name="warning" color={colors.dangerText} />` + câu đậm `"Thao tác này không hoàn tác được"` (`colors.dangerText`).
  - Mô tả: `"Mọi khoản chi, khoản thu, ngân sách và cài đặt sẽ bị xoá khỏi điện thoại này."` (`colors.textPrimary`).
- `<TextField>` với:
  - `label="Gõ XOÁ để xác nhận"`
  - `helperText="Gõ chính xác, có dấu"`
  - `autoCapitalize="characters"`, `autoCorrect={false}`, `editable={!deleting}`
- `<Button>` với:
  - `label="Xoá toàn bộ dữ liệu"`
  - `variant="danger"`
  - `disabled={!isDeleteConfirmValid(confirmText) || deleting}`
- Xử lý bấm `"Xoá toàn bộ dữ liệu"`:
  1. Khoá đồng bộ bằng `deletingRef` chống bấm 2 lần cùng tick (Review Focus #2).
  2. `await deleteAllData()`.
     - Nếu ném lỗi (AC7): mở khoá `deletingRef`, giữ nguyên màn hình, hiện `Snackbar` `"Chưa xoá được dữ liệu. Thử lại."`.
  3. Best-effort huỷ toàn bộ lịch thông báo (US05): `try { await syncReminders(); } catch {}`.
  4. Xoá sạch stack & reset bootstrap về luồng mở app lần đầu (Review Focus #3, BR-120):
     - Gọi `router.dismissAll?.()` (nếu có) và `router.replace('/onboarding')`, rồi gọi `bootstrap.retry()` (từ `useBootstrap()`).
     - **KHÔNG** hiển thị bất kỳ Snackbar Hoàn tác nào!
- Trong `src/app/_layout.tsx`:
  - Đăng ký 3 route Stack mới: `<Stack.Screen name="privacy" />`, `<Stack.Screen name="about" />`, `<Stack.Screen name="delete-all-data" />`.
  - **Quan trọng:** Reset `redirectedRef.current = false` mỗi khi `bootstrap.status === 'loading'` để sau `deleteAllData()` + `bootstrap.retry()`, `_layout.tsx` luôn chuyển sang `/onboarding` kể cả khi người dùng đã từng đi qua onboarding trong cùng phiên!

---

## 4. Review Focus (Bắt buộc kiểm chứng bởi BE, FE và QA)

1. **Review Focus #1 (Rollback nguyên tử EC-13):** Trigger lỗi ở bước cuối của `deleteAllData()` → rollback 100%, giao dịch / ngân sách / cài đặt / `app_meta` cũ còn nguyên.
2. **Review Focus #2 (Khoá bấm đúp):** Bấm nhanh `"Xoá toàn bộ dữ liệu"` 2 lần cùng tick chỉ gọi `deleteAllData()` đúng 1 lần; khi đang xoá không thể quay lại hay sửa ô nhập.
3. **Review Focus #3 (Reset stack & không hoàn tác):** Sau khi xoá thành công: huỷ lịch thông báo best-effort (lỗi scheduler không chặn reset), không có Snackbar Hoàn tác, reset `redirectedRef` + `bootstrap.retry()` + `router.replace('/onboarding')` để Back không quay lại `SettingsScreen`.
4. **Review Focus #4 (Xác nhận chuỗi BR-129 & Q20):** `"xoa"`, `"xoá"`, `"XO"`, `"XÓA"` vẫn khoá nút; chỉ `"XOÁ"` (kể cả NFD) và `"XOA"` chữ hoa (bỏ khoảng trắng đầu/cuối) mới bật nút.

---

## 5. Ma trận Tiêu chí Chấp nhận (AC1–AC7)

| AC | Mô tả ngắn | Lớp kiểm chứng |
| :--- | :--- | :--- |
| AC1 | `SettingsScreen` mục "Khác" có đủ 4 dòng: Thông tin dùng thử, Quyền riêng tư, Giới thiệu, Xoá toàn bộ dữ liệu (tone danger) | QA (`us20-screen-qa-test`) |
| AC2 | `PrivacyScreen` có đúng 4 thẻ tĩnh nguyên văn `PrivacyScreen.md`, quay lại `SettingsScreen` | QA (`us20-screen-qa-test`) |
| AC3 | `AboutScreen` có logo, "Ví Khéo", phiên bản động từ `expo-constants`, mô tả, Nhóm / Môn học / Giảng viên | QA (`us20-screen-qa-test`) |
| AC4 | `DeleteAllDataScreen` khoá nút khi rỗng / `"xoa"` / `"XO"` / `"XÓA"` | BE (`deleteConfirm-test`) + QA |
| AC5 | Bật nút variant danger khi gõ `"XOÁ"` hoặc `"XOA"` (chữ hoa, trim) | BE (`deleteConfirm-test`) + QA |
| AC6 | Xoá nguyên tử mọi bảng + reset settings/app_meta + huỷ lịch nhắc + không có Hoàn tác + reset về `/onboarding` | BE (`storage-reset-test`) + QA |
| AC7 | Lỗi DB giữa chừng → rollback toàn bộ, giữ dữ liệu cũ, hiện Snackbar `"Chưa xoá được dữ liệu. Thử lại."` và mở khoá nút | BE (`storage-reset-test`) + QA |

---

## 6. Cổng kiểm chứng chung
1. `npm run typecheck` — 0 lỗi
2. `TZ=Asia/Ho_Chi_Minh npm run test` — 100% suite & test PASS
3. `grep -rnE "#[0-9A-Fa-f]{6}" src/screens src/components` — 0 kết quả
4. Git Bash: `scripts/sync-skills.sh --check` — 30/30 skill đồng bộ
5. `EXPO_OFFLINE=1 npx expo export --platform android --output-dir dist` — thành công
