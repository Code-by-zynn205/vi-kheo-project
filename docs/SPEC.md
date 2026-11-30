# SPEC – US07: Ghi khoản thu & Cấu hình EAS Build APK (ADR-03)

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans, frontend-ui (mục 4.3, 6), design-system (mục 4.2, 4.3, 6), budget-logic (mục 4.1, 4.2, 4.4, 6), tech-decision (mục 6), product-requirements (mục 6) · **Trạng thái:** Chính thức (chủ dự án duyệt triển khai Đợt 4 ngày 01/12/2026) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**Tham chiếu bắt buộc:**
- PRD: `docs/requirements/US07-add-income.md` (AC1 – AC6, Ngoài phạm vi §6)
- Thiết kế & Kế hoạch: `docs/plans/specs/2026-11-26-US07-add-income-design.md`, `docs/plans/2026-11-26-US07-add-income.md`
- Đặc tả màn hình: `docs/design/screens/AddExpenseScreen.md` (chế độ Thu), `docs/design/screens/HomeScreen.md` (trạng thái "Có khoản thu hôm nay")
- Phát hành bản dùng thử: `docs/architecture/ADR-03-trial-distribution.md`, `docs/architecture/technical-design.md` (§1, §4, §5, §6)
- Logic & Dữ liệu: `.agents/skills/budget-logic/SKILL.md` (§4.1, §4.2, §4.4 TC7/TC12/TC13/TC15), `docs/requirements/data-analysis.md` (E01, BR-01..04, BR-10, BR-21, ERR_AMOUNT_ZERO, ERR_AMOUNT_MAX, ERR_NOTE_TOO_LONG, EC-11)
- Design System: `.agents/skills/design-system/SKILL.md` (§4.2, §4.3 `SegmentedControl` & `TransactionItem`, §6)

---

## 1. Phạm vi (In Scope) & Ngoài phạm vi (Out of Scope)

### In Scope (Đợt 4 – hoàn tất Sprint 2 + chuẩn bị đóng gói bản dùng thử 03/12)
1. **Logic & SQLite cho khoản thu (`US07`):**
   - Khẳng định và bao phủ kiểm thử đầy đủ cho `createTransaction` (`type: 'INCOME'` luôn ép `categoryId = null`, BR-10), `saveTransaction` / `listTransactions` (SQLite thật với `category_id = NULL`), `computeDayLimit` / `computeDailyAllowance` (TC7 — AC4, cô lập tháng theo `date` — AC6 & Review Focus #3, không có ngân sách vẫn `NO_BUDGET` — Review Focus #5), `sumByType` (`EXPENSE` không cộng khoản thu — AC5 & Review Focus #4).
2. **Cấu hình EAS Build APK (`ADR-03`):**
   - Tạo `eas.json` ở gốc repo theo ADR-03 §6 (profile `preview` với `"distribution": "internal"` và `"android": { "buildType": "apk" }`, `"cli": { "appVersionSource": "local" }`, `credentialsSource` mặc định `remote`).
   - Bổ sung định danh Android trong `app.json` (`"android": { "package": "com.vikheo.app", "versionCode": 1 }`) để sẵn sàng chạy `eas build -p android --profile preview` và đảm bảo cài đè tăng `versionCode` (ADR-03 §7).
   - Giữ sạch `.gitignore` (đã chặn `credentials.json`, `*.jks`, `*.keystore`, `.env`); tuyệt đối không commit khoá ký hay bí mật.
3. **Giao diện chế độ "Thu" & hiển thị khoản thu ở Home (`US07`):**
   - Tạo component `src/components/SegmentedControl.tsx` (`design-system` §4.3, dùng cho `Chi | Thu` ở US07 và tái sử dụng cho `Tuần này | Tháng này` ở US04).
   - Cập nhật `src/screens/AddExpenseScreen.tsx`: hiện công tắc `Chi | Thu` (mặc định `Chi`); khi chuyển sang `Thu` đổi tiêu đề `"Ghi khoản thu"`, ẩn lưới `QuickCategoryChip`, giữ nguyên `amount` (AC1), đổi `AmountInput` sang `tone="income"` (`colors.successText`), xoá ngay lỗi vượt mức nếu đang hiện (Review Focus #1), đổi placeholder ghi chú `"Ví dụ: lương làm thêm, nhà gửi"`, đổi nút chính `"Lưu khoản thu"`, lưu với `type: 'INCOME'`, `categoryId: null` (AC2), áp dụng đầy đủ kiểm tra số 0 / vượt 99.999.999 / ghi chú > 100 ký tự (AC3).
   - Cập nhật `src/components/TransactionItem.tsx`: xử lý an toàn khoản thu (`type === 'INCOME'`, `categoryId === null` — Review Focus #2): hiển thị `"+<số tiền>"` màu `colors.successText`, **không** hiển thị icon danh mục chi tiêu, tiêu đề lấy `note` hoặc mặc định `"Khoản thu"`, dòng phụ chỉ hiện giờ `HH:mm`.
   - Cập nhật `src/screens/HomeScreen.tsx`: mục `"Chi tiêu hôm nay"` khi hôm nay chỉ có khoản thu (`items.length > 0`, `totalExpense === 0`) hiển thị `"0đ"` (không hiện `"−0đ"`, màu `colors.textSecondary`, Review Focus #4); khi có khoản chi hiển thị `"−<tổng chi>"` màu `colors.dangerText` (AC5).

### Out of Scope (CẤM làm trong US07)
- Danh mục khoản thu, báo cáo khoản thu (R2).
- Chọn "dùng cho tháng sau" khi ghi khoản thu (Q1 phương án B — R2).
- Nút riêng `"+ Ghi khoản thu"` trên `HomeScreen` — người dùng vào qua nút `"+ Ghi khoản chi"` rồi gạt công tắc `Chi | Thu`.
- Chọn ngày khác hôm nay (BR-11), sửa/xoá giao dịch (US06), nhắc 21:00 (US05), biểu đồ danh mục (US04).
- Thêm bất kỳ thư viện npm mới nào ngoài danh sách `docs/architecture/technical-design.md` §6.

---

## 2. Phân quyền thư mục (Owned Paths) & Thứ tự triển khai

Mọi worker làm trên git worktree riêng, không tự push hay mở PR. Chỉ `Coordinator & PR Lead` tích hợp vào `feature/US07-add-income` và mở PR.

| Pha | Bot | Nhánh | Owned Paths (được tạo/sửa) | Cấm sửa |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `BE & Ops Builder` | `feat/be-us07` (từ `feature/US07-add-income`) | `eas.json`, `app.json`, `src/logic/**` *(chỉ nếu cần)*, `src/storage/**` *(chỉ nếu cần)*, `__tests__/income-test.ts`, `__tests__/easConfig-test.ts` | `src/screens/**`, `src/components/**`, `src/hooks/**`, `src/theme/**`, `src/app/**`, `package.json`, `package-lock.json` |
| 2 | `FE Builder` | `feat/fe-us07` (từ `feat/be-us07` sau khi Coordinator duyệt) | `src/components/SegmentedControl.tsx`, `src/screens/AddExpenseScreen.tsx`, `src/components/TransactionItem.tsx`, `src/screens/HomeScreen.tsx` | `src/logic/**`, `src/storage/**`, `src/utils/**`, `src/types.ts`, `__tests__/**`, `eas.json`, `app.json`, `package.json` |
| 3 | `QA & Reviewer` | `test/us07` (từ `feat/fe-us07`) | `__tests__/us07-screen-qa-test.jsx` (và cập nhật `__tests__/*` cũ nếu hợp đồng đổi) | Mọi file trong `src/**`, `eas.json`, `app.json`, `package.json` |
| 4 | `Coordinator & PR Lead` | `feature/US07-add-income` | Tích hợp nhánh, soát cross-review, cập nhật `docs/plans/00-master-plan.md`, `docs/requirements/README.md`, mở PR | Không tự viết tính năng lớn; không merge vào `main` |

---

## 3. Hợp đồng kỹ thuật chi tiết

### 3.1 BE & Ops (`feat/be-us07`)

#### A. `eas.json` (tạo mới ở gốc repo — ADR-03 §6)
```json
{
  "cli": {
    "appVersionSource": "local"
  },
  "build": {
    "preview": {
      "distribution": "internal",
      "android": {
        "buildType": "apk"
      }
    }
  }
}
```
- `credentialsSource` giữ mặc định `remote` (EAS giữ một khoá ký duy nhất cho mọi bản cập nhật — không cấu hình `local`, không tạo hay commit `credentials.json`, `.jks`, `.keystore`).

#### B. `app.json` (cập nhật — giữ nguyên các khoá hiện có)
Bổ sung khối `"android"` trong `"expo"`:
```json
"android": {
  "package": "com.vikheo.app",
  "versionCode": 1
}
```
- Lệnh kiểm tra cấu hình Expo: `npx expo config --type public --json` không lỗi và chứa `android.package === "com.vikheo.app"`, `android.versionCode === 1`.
- Lệnh bundle Android: `EXPO_OFFLINE=1 npx expo export --platform android --output-dir dist` chạy thành công.

#### C. Unit test `__tests__/income-test.ts` & `__tests__/easConfig-test.ts`
1. `__tests__/income-test.ts`:
   - **BR-10 / AC2:** `createTransaction({ type: 'INCOME', amount: 1_200_000, categoryId: 'an_uong', note: '  Lương làm thêm  ' }, now)` → `type === 'INCOME'`, `categoryId === null`, `amount === 1_200_000`, `note === 'Lương làm thêm'`, `deletedAt === null`.
   - **AC3 / TC12, TC13, TC15:** kiểm tra `canSaveAmount(0) === false`, `applyAmountKey(99_999_999, '1')` trả `ERR_AMOUNT_MAX`, `createTransaction` với `type: 'INCOME'` và `note` 150 ký tự Unicode tiếng Việt bị cắt còn đúng 100 code points.
   - **AC4 / TC7 (end-to-end qua `createTransaction`):** ngày `today = '2026-11-16'`, ngân sách `2_500_000`, chi trước `2026-11-16` tổng `2_000_000`, khoản thu `1_200_000` tạo bằng `createTransaction({ type: 'INCOME', amount: 1_200_000 }, new Date(2026, 10, 5, 10))` → `computeDailyAllowance` trả `{ status: 'SAFE', dayLimit: 113_000, remainingToday: 113_000, overBy: 0 }` và `computeMonthUsage` trả `{ percent: 54, used: 2_000_000, base: 3_700_000 }`.
   - **AC6 / Review Focus #3 (BR-04, BR-21, Q1):** khoản thu ngày `2026-11-28` và `2026-11-30` cộng vào quỹ tháng `2026-11`, **không** cộng vào quỹ tháng `2026-12` (`today = '2026-12-01'`).
   - **AC5 / Review Focus #4:** ngày hôm nay chỉ có khoản thu `1_200_000` → `sumByType(items, 'EXPENSE', today, today) === 0`; có thêm khoản chi `47_000` → `sumByType(items, 'EXPENSE', today, today) === 47_000`.
   - **Review Focus #5:** `budget === null` + có khoản thu `1_200_000` → `computeDailyAllowance` trả `{ status: 'NO_BUDGET' }`, không ném lỗi.
   - **SQLite round-trip (`sql.js` thật):** `saveTransaction` một bản ghi `INCOME` (`categoryId: null`) → `listTransactions` đọc lại đúng `type: 'INCOME'`, `categoryId: null`, `amount`, `note`; `listEntryDates` (BR-126) trả về ngày của khoản thu.
2. `__tests__/easConfig-test.ts`:
   - Kiểm `eas.json` tồn tại, hợp lệ, `build.preview.android.buildType === 'apk'`, `build.preview.distribution === 'internal'`, không set `credentialsSource: 'local'`.
   - Kiểm `app.json` có `expo.android.package` hợp lệ (`com.vikheo.app`) và `expo.android.versionCode` là số nguyên dương (`>= 1`).
   - Kiểm `.gitignore` chứa `credentials.json`, `*.jks`, `*.keystore`, `.env`.

### 3.2 FE (`feat/fe-us07`)

#### A. `src/components/SegmentedControl.tsx` (`design-system` §4.3)
```ts
export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}

export function SegmentedControl<T extends string>(props: SegmentedControlProps<T>): JSX.Element;
```
- Dùng hoàn toàn token từ `src/theme/` (`colors`, `spacing`, `radius`, `typography`), **không** viết cứng mã hex, cỡ chữ hay `fontWeight`.
- Vùng bấm mỗi mục: `flex: 1`, `minHeight: spacing.touch` (48px), căn giữa.
- Accessibility: mỗi mục dùng `Pressable` với `accessibilityRole="button"`, `accessibilityLabel={option.label}`, `accessibilityState={{ selected: isSelected, disabled: Boolean(disabled) }}`.
- Mục đang chọn: nền `colors.primary`, chữ `colors.bgCard` (`typography.sectionTitle`); mục chưa chọn: nền trong suốt trên khung `colors.bgCard` viền `colors.border`, chữ `colors.textSecondary` (`typography.body`).
- Khi `disabled` hoặc bấm vào mục đang chọn: không gọi `onChange`.

#### B. `src/screens/AddExpenseScreen.tsx`
- Thêm state `mode: TransactionType` (mặc định `'EXPENSE'`).
- Đặt `<SegmentedControl options={MODE_OPTIONS} value={mode} onChange={onModeChange} disabled={saving} />` ngay đầu phần thân (trên `AmountInput`), với `MODE_OPTIONS = [{ value: 'EXPENSE', label: 'Chi' }, { value: 'INCOME', label: 'Thu' }] as const`.
- **`onModeChange(nextMode: TransactionType)`:**
  - Bỏ qua nếu `savingRef.current` hoặc `nextMode === mode`.
  - Cập nhật `setMode(nextMode)`.
  - **Giữ nguyên `amount` và `note`** (AC1).
  - **Xoá ngay `amountError` (`setAmountError(undefined)`) và `clearTimeout(amountErrorTimer.current)`** (Review Focus #1: đổi `Chi` → `Thu` khi đang có lỗi vượt mức → lỗi biến mất ngay, số giữ nguyên).
  - Nếu đang ở chế độ `Chi`, chọn danh mục khác `Ăn uống`, đổi sang `Thu` rồi quay lại `Chi`: giữ nguyên `categoryId` đã chọn.
- Thay đổi theo `mode` (`isExpense = mode === 'EXPENSE'`):
  - Tiêu đề `TopBar`: `isExpense ? 'Ghi khoản chi' : 'Ghi khoản thu'` (`AddExpenseScreen.md` §4).
  - `AmountInput`: `tone={isExpense ? 'expense' : 'income'}` (màu chữ `colors.textPrimary` khi Chi, `colors.successText` khi Thu).
  - `QuickCategoryChip`: chỉ render khi `isExpense` (ẩn hoàn toàn ở chế độ Thu — AC1).
  - `NoteInput`: `placeholder={isExpense ? 'Ghi chú nhanh (không bắt buộc)…' : 'Ví dụ: lương làm thêm, nhà gửi'}` (`AddExpenseScreen.md` §4).
  - Nút chính `Button`: `label={isExpense ? 'Lưu khoản chi' : 'Lưu khoản thu'}` (`AddExpenseScreen.md` §4).
  - `onSave`: gọi `createTransaction({ type: mode, amount, categoryId: isExpense ? categoryId : null, note }, new Date())` → `await saveTransaction(transaction)` → về Home với `{ pathname: '/', params: { saved: '1' } }`.
  - Mọi quy tắc US01 giữ nguyên cho cả hai chế độ: `savingRef` chống bấm Lưu 2 lần (EC-11), `usePreventRemove` + `ConfirmDialog` khi `amount > 0` (AC12), lỗi ghi hiện Snackbar `"Chưa lưu được. Thử lại."` và mở khoá nút Lưu (AC13), ẩn `NumericKeypad` khi `noteFocused`.

#### C. `src/components/TransactionItem.tsx`
- `const isExpense = transaction.type === 'EXPENSE';`
- `const category = isExpense ? CATEGORIES.find((c) => c.id === transaction.categoryId) : undefined;`
- `const title = transaction.note ?? category?.name ?? 'Khoản thu';`
- `const amountText = formatMoney(transaction.amount, isExpense ? 'minus' : 'plus');`
- Khi `category` có (khoản chi): hiện `iconBadge` với `<Icon name={category.iconKey as IconName} color={categoryColors[category.id]} />`.
- Khi `category` không có (khoản thu — `categoryId === null`): **không** hiện `iconBadge` / icon danh mục (Review Focus #2, Plan Task 2 Step 2); không ném lỗi; số tiền `amountText` (`"+1.200.000đ"`) dùng `styles.income` (`color: colors.successText`); dòng phụ chỉ hiện giờ `HH:mm`.

#### D. `src/screens/HomeScreen.tsx`
- Trong `SectionHeader({ totalExpense })`:
  - `const totalText = totalExpense > 0 ? formatMoney(totalExpense, 'minus') : formatMoney(0);`
  - Khi `totalExpense === 0` (hôm nay chỉ có khoản thu, `items.length > 0`): hiện `"0đ"` màu `colors.textSecondary` (không hiện `"−0đ"`, Review Focus #4).
  - Khi `totalExpense > 0` (có khoản chi, kể cả khi có thêm khoản thu): hiện `"−<tổng chi>"` màu `colors.dangerText` (AC5).

---

## 4. Tiêu chí nghiệm thu & Lệnh kiểm tra bắt buộc

### Bảng AC bắt buộc đạt (US07 + ADR-03)
| Mã | Mô tả | Cách kiểm |
| :-: | :--- | :--- |
| AC1 | Đang ở Chi có `50.000đ` → chuyển Thu: tiêu đề `"Ghi khoản thu"`, ẩn 6 chip danh mục, số vẫn `50.000đ` màu `successText`, nút `"Lưu khoản thu"`, placeholder `"Ví dụ: lương làm thêm, nhà gửi"` | QA auto + máy thật |
| AC2 | Chế độ Thu, nhập `1200000` → bấm `"Lưu khoản thu"`: về Home, hiện `"+1.200.000đ"` màu `successText`, bản ghi `type: 'INCOME'`, `categoryId: null`, không icon danh mục | Unit test + QA auto + máy thật |
| AC3 | Chế độ Thu: số `0` nút Lưu vô hiệu (TC12), gõ vượt `99.999.999` hiện lỗi 3s (TC13), ghi chú > 100 ký tự cắt còn 100 và hiện `100/100` (TC15) | Unit test + QA auto |
| AC4 | TC7: ngày `16/11`, ngân sách `2.500.000đ`, chi trước hôm nay `2.000.000đ`, thu `1.200.000đ` → `dayLimit = 113.000đ` | Unit test + QA auto |
| AC5 | Hôm nay có chi `47.000đ` + thu `1.200.000đ` → cả hai hiện trong danh sách, tổng `"Chi tiêu hôm nay"` = `"−47.000đ"` | Unit test + QA auto + máy thật |
| AC6 | Khoản thu ngày `28/11` và `30/11` chỉ cộng vào tháng 11, không cộng vào tháng 12 | Unit test |
| RF1 | Đổi `Chi` → `Thu` khi đang có lỗi vượt mức → lỗi biến mất ngay, số tiền giữ nguyên | QA auto + máy thật |
| RF2 | Khoản thu `categoryId: null` render trên `TransactionItem` không lỗi, không icon danh mục | QA auto |
| RF4 | Hôm nay chỉ có khoản thu → mục `"Chi tiêu hôm nay"` hiện `"0đ"` (không hiện `"−0đ"`) | Unit test + QA auto |
| RF5 | Chưa đặt ngân sách (`NO_BUDGET`) + lưu khoản thu → Home vẫn `NO_BUDGET`, không lỗi | Unit test + QA auto |
| ADR-03 | `eas.json` (`preview` APK) + `app.json` (`android.package`, `android.versionCode`), không commit secrets, `expo config` & `expo export` sạch | Unit test + CLI verify |

### Lệnh kiểm tra bắt buộc (mọi pha)
1. `npm run typecheck` → 0 lỗi
2. `TZ=Asia/Ho_Chi_Minh npm run test` → 100% PASS
3. `grep -rnE "#[0-9A-Fa-f]{6}" src/screens src/components` → không có kết quả
4. `bash scripts/sync-skills.sh --check` → mọi skill khớp
5. `npx expo config --type public --json` → hợp lệ, có `android.package` & `android.versionCode`
6. `EXPO_OFFLINE=1 npx expo export --platform android --output-dir dist` → xuất bundle Android thành công

### Quy ước Commit
- Conventional Commits: `feat(US07): ...`, `fix(US07): ...`, `test(US07): ...`, `chore(US07): ...`
- Thân commit bắt buộc có đủ 2 dòng:
  - `Skill: <tên skill áp dụng>`
  - `Agent: <Codex | Claude Code | Antigravity>`
