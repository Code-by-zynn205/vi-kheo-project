# Feature Spec: US19 – Thông tin dùng thử

> **Giai đoạn:** 4 – Vibe Code · **Skill:** tech-decision, budget-logic, design-system, frontend-ui, writing-plans · **Trạng thái:** Đã duyệt triển khai (chủ dự án duyệt Đợt 2 ngày 30/11/2026) · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 30/11/2026

- **Source PRD:** `docs/requirements/US19-trial-info.md`
- **Technical Spec & Plan:** `docs/plans/specs/2026-11-26-US19-trial-info-design.md`, `docs/plans/2026-11-26-US19-trial-info.md`
- **Screen Specs:** `docs/design/screens/SettingsScreen.md` (phần khung US19), `docs/design/screens/TrialInfoScreen.md`, `docs/design/screens/HomeScreen.md` (icon cài đặt trên thanh trên)
- **Target PR Branch:** `feature/US19-trial-info` (chỉ `Coordinator & PR Lead` tích hợp và mở PR; không commit/merge trực tiếp vào `main`)
- **Execution Order:** Tuần tự — Phase 1: `BE & Ops Builder` (`feat/be-us19`) → `Coordinator & PR Lead` review chéo → Phase 2: `FE Builder` (`feat/fe-us19` nối trực tiếp trên `feat/be-us19`) → Phase 3: `QA & Reviewer` (`test/us19`) → Phase 4: `Coordinator & PR Lead` mở PR.

---

## 1. Scope & Out of Scope

### In Scope (US19 — AC1 đến AC8)
- Hàm thuần `src/logic/trialStats.ts`: `computeTrialStats` và `weekdayShort` phủ **T1–T5** (PRD mục 5.1) và **Review Focus #1–#3** (giờ máy lùi trước `firstOpenDate`, bỏ ngày trước `firstOpenDate`, qua tháng `28/11 → 04/12`).
- Truy vấn lưu trữ `listEntryDates(fromDate, toDate): Promise<string[]>` trong `src/storage/transactions.ts`: `SELECT DISTINCT date FROM transactions WHERE deleted_at IS NULL AND date BETWEEN ? AND ? ORDER BY date ASC` — **chỉ đọc cột `date`, TUYỆT ĐỐI không đọc số tiền** (BR-126, BR-91, Review Focus #4).
- Component `src/components/ListRow.tsx` theo `design-system` §4.3 (nhãn + `chevronRight`, vùng chạm cả hàng `>= 48px`, hỗ trợ `tone?: 'default' | 'danger'`).
- `SettingsScreen` (`/settings`, phần khung US19): `TopBar` back-title `"Cài đặt"`, mục `"Về dữ liệu"` (`"Dữ liệu chỉ lưu trên điện thoại này. Gỡ app sẽ mất toàn bộ dữ liệu."`), mục `"Khác"` có **đúng 1 dòng** `"Thông tin dùng thử"` → `/trial-info`, dòng phiên bản app đọc từ `expo-constants` (đã có sẵn trong `package.json`: `expo-constants ~58.0.16`).
- `TrialInfoScreen` (`/trial-info`): `TopBar` back-title `"Thông tin dùng thử"`, thẻ tổng quan (`"Bạn đã dùng Ví Khéo <n> ngày"`, `"<x>/<n> ngày"`, `"có ghi ít nhất 1 khoản"`), hàng 7 chấm tròn 32px (`success` / `border`) + nhãn thứ (`T2..CN`), thẻ nhãn–giá trị (`"Ngày bắt đầu"`, `"Ngày thứ 7"`, `"Ngày thứ 7 có ghi"` với giá trị `"Có"` / `"Không"` / `"Chưa tới"`), ghi chú cuối `"Màn này không hiện số tiền. Khi nhóm hỏi, bạn chỉ cần chụp màn hình này gửi lại."`, trạng thái lỗi `EmptyState`.
- Nút icon cài đặt (`48 x 48`) bên phải thanh trên của `HomeScreen` → `/settings`.

### Out of Scope (CẤM đưa vào US19)
- **KHÔNG** hiện mục `"Nhắc nhở"` hay `ToggleRow` trong `SettingsScreen` (US05 — Sprint 3).
- **KHÔNG** hiện `"Quyền riêng tư"`, `"Giới thiệu"`, `"Xoá toàn bộ dữ liệu"` trong `SettingsScreen` (US20).
- **KHÔNG** hiển thị số tiền, danh mục, ghi chú hay nút `"Gửi cho nhóm"` ở `TrialInfoScreen`; không gọi mạng, không gửi `installId`.
- **KHÔNG** sửa tab `budget` hay `report` (tab `budget` thuộc nhánh US02).

---

## 2. Owned Paths (Chống Merge Conflict)

| Bot | Nhánh | Owned Paths |
| :--- | :--- | :--- |
| **BE & Ops Builder** (`codex`) | `feat/be-us19` (từ `feature/US19-trial-info`) | `src/logic/trialStats.ts`, `src/storage/transactions.ts` (thêm `listEntryDates`), `src/utils/date.ts` (nếu thêm helper thuần `formatFullDate` dạng `dd/mm/yyyy`), và TDD tests: `__tests__/trialStats-test.ts`, `__tests__/storage-entryDates-test.ts` |
| **FE Builder** (`claude`) | `feat/fe-us19` (từ commit đã duyệt của `feat/be-us19`) | `src/components/ListRow.tsx`, `src/hooks/useTrialInfo.ts`, `src/screens/SettingsScreen.tsx`, `src/screens/TrialInfoScreen.tsx`, `src/screens/HomeScreen.tsx` (thêm icon cài đặt trên thanh trên), `src/app/settings.tsx`, `src/app/trial-info.tsx`, `src/app/_layout.tsx` (đăng ký route `settings` và `trial-info`) |
| **QA & Reviewer** (`codex`) | `test/us19` (từ commit đã duyệt của `feat/fe-us19`) | `__tests__/**` (chỉ thêm/sửa test QA; **CẤM** sửa bất kỳ file nào trong `src/**` hay `package.json`) |

---

## 3. Data, Storage & Logic Contracts (Source of Truth)

### 3.1 `src/logic/trialStats.ts`

```ts
export type WeekdayShort = 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7' | 'CN';
export type Day7Status = 'YES' | 'NO' | 'NOT_YET';

export interface TrialDayDot {
  date: string; // 'YYYY-MM-DD'
  hasEntry: boolean;
  weekdayShort: WeekdayShort;
}

export interface TrialStatsInput {
  firstOpenDate: string; // 'YYYY-MM-DD'
  today: string; // 'YYYY-MM-DD'
  entryDates: readonly string[]; // danh sách 'YYYY-MM-DD' có >= 1 giao dịch chưa xoá
}

export interface TrialStats {
  daysUsed: number; // >= 1, tính cả 2 đầu [firstOpenDate..today]
  daysWithEntry: number; // số ngày duy nhất trong [firstOpenDate..today] có trong entryDates
  day7Date: string; // addDays(firstOpenDate, 6)
  day7Status: Day7Status; // today < day7Date -> 'NOT_YET'; else entrySet.has(day7Date) ? 'YES' : 'NO'
  last7: TrialDayDot[]; // đúng 7 ngày liên tiếp kết thúc ở today (từ addDays(today, -6) tới today)
}

export function weekdayShort(date: string): WeekdayShort;
export function computeTrialStats(input: TrialStatsInput): TrialStats;
```

- Quy tắc bắt buộc:
  - Dùng UTC midnight cho phép trừ ngày lịch (nhất quán `src/utils/date.ts`, tránh lệch DST).
  - Nếu `today < firstOpenDate` (đổi giờ máy lùi về trước — Review Focus #1): `daysUsed = 1`, `daysWithEntry = 0`, `day7Status = 'NOT_YET'`, mọi chấm trong `last7` có `hasEntry: false`.
  - Mọi phần tử trong `entryDates` nằm ngoài `[firstOpenDate, today]` đều bị bỏ qua (Review Focus #2); trùng ngày trong `entryDates` chỉ đếm 1 lần.
  - Trong `last7`: ngày nào `< firstOpenDate` luôn có `hasEntry: false` (theo chốt UI/UX 26/11 — hiển thị như ngày không ghi `--color-border`).
  - Pass đầy đủ **T1–T5** (PRD US19 §5.1) và `weekdayShort('2026-12-04') === 'T6'`.

### 3.2 `src/storage/transactions.ts` (bổ sung)

```ts
export function listEntryDates(fromDate: string, toDate: string): Promise<string[]>;
```

- Câu lệnh SQL bắt buộc: `SELECT DISTINCT date FROM transactions WHERE deleted_at IS NULL AND date BETWEEN ? AND ? ORDER BY date ASC`.
- Chỉ đọc cột `date` (không đọc `amount`, `category_id`, `note` — Review Focus #4, BR-126). Đếm cả `EXPENSE` và `INCOME` chưa xoá; loại bỏ bản ghi có `deleted_at IS NOT NULL` (`T5`, AC6).

### 3.3 UI & Routes Contracts (`FE Builder`)

- **`HomeScreen`:** Thêm nút icon cài đặt (`Icon` `settings`, vùng bấm `48 x 48`, `accessibilityLabel="Cài đặt"`) ở bên phải thanh trên (`TopBar` hoặc header của `HomeScreen`) → `router.push('/settings')`.
- **`ListRow` (`src/components/ListRow.tsx`):** `label: string`, `onPress: () => void`, `tone?: 'default' | 'danger'`. Cả hàng là vùng bấm cao `>= 48px`, bên trái nhãn, bên phải `Icon` `chevronRight`.
- **`SettingsScreen` (`/settings`, `SettingsScreen.md` phần khung US19):**
  - `TopBar` `variant="back-title"`, `title="Cài đặt"`, `onBack={() => router.back()}`.
  - Mục `"Về dữ liệu"` + đoạn chữ: `"Dữ liệu chỉ lưu trên điện thoại này. Gỡ app sẽ mất toàn bộ dữ liệu."`.
  - Mục `"Khác"` (Caption, `colors.textSecondary`) + thẻ chứa đúng 1 `ListRow` `"Thông tin dùng thử"` → `router.push('/trial-info')`.
  - Dòng phiên bản app (12px, `colors.textSecondary`), đọc từ `Constants.expoConfig?.version ?? '1.0.0'` (`expo-constants`).
- **`TrialInfoScreen` (`/trial-info`, `TrialInfoScreen.md`):**
  - `TopBar` `variant="back-title"`, `title="Thông tin dùng thử"`, `onBack={() => router.back()}`.
  - Tải dữ liệu qua `ensureAppMeta(today)` (hoặc đọc `firstOpenDate`) và `listEntryDates(firstOpenDate, today)` rồi gọi `computeTrialStats({ firstOpenDate, today, entryDates })` (không gọi `listTransactions`!). Có trạng thái lỗi `EmptyState` `"Không tải được dữ liệu. Thử mở lại app."` + `"Thử lại"`.
  - Thẻ nền `colors.primaryLight` bo góc 16: `"Bạn đã dùng Ví Khéo <n> ngày"`, `"<x>/<n> ngày"` (Hero, `colors.primary`), `"có ghi ít nhất 1 khoản"` (Caption).
  - Hàng 7 chấm tròn `32 x 32` (`borderRadius: 16`): `hasEntry ? colors.success : colors.border`, dưới mỗi chấm là `weekdayShort` (`T2..CN`).
  - Thẻ nhãn–giá trị:
    - `"Ngày bắt đầu"`: định dạng `dd/mm/yyyy` (vd `04/12/2026`)
    - `"Ngày thứ 7"`: định dạng `dd/mm/yyyy` (vd `10/12/2026`)
    - `"Ngày thứ 7 có ghi"`: `"Có"` (`YES`), `"Không"` (`NO`), `"Chưa tới"` (`NOT_YET`)
  - Ghi chú cuối (Caption, `colors.textSecondary`): `"Màn này không hiện số tiền. Khi nhóm hỏi, bạn chỉ cần chụp màn hình này gửi lại."`.

---

## 4. Acceptance Criteria & Verification Gates

- [ ] **AC1–AC8** (`docs/requirements/US19-trial-info.md`) & **T1–T5** (PRD §5.1).
- [ ] **Review Focus #1–#5** trong `docs/plans/2026-11-26-US19-trial-info.md`.
- [ ] `npm run typecheck` → 0 lỗi; `TZ=Asia/Ho_Chi_Minh npm run test` → 100% pass (không làm hỏng 92 test US01).
- [ ] `grep -rnE "#[0-9A-Fa-f]{6}" src/screens src/components` → rỗng.
- [ ] `EXPO_OFFLINE=1 npx expo export --platform android --output-dir dist` → pass.
- [ ] Commits đúng Conventional Commits kèm `Skill:` và `Agent:`.
