# SPEC — US08: Xem lịch sử giao dịch theo ngày

> **Branch mục tiêu:** `feature/US08-daily-history` (tách từ `main` @ `b65a95d`)  
> **Sprint:** Sprint 4 (R1.5) · **Story Point:** 2 · **Ưu tiên:** Should  
> **Phụ trách:** `Coordinator & PR Lead` (SPEC & PR) · `BE & Ops Builder` (`historyDay.ts` + tests H1–H4 & calendar grid) · `FE Builder` (`DateNavigator`, `CalendarSheet`, `useHistoryDay`, `HistoryScreen`, `EditTransactionSheet` return param, `HomeScreen` link, `_layout`) · `QA & Reviewer` (Cross-review & Automated QA)  
> **Tài liệu nguồn:**
> - `docs/requirements/US08-daily-history.md` (AC1–AC8, H1–H4, BR-03, BR-04, BR-05, BR-91)
> - `docs/design/screens/HistoryScreen.md` & `docs/design/screens/HomeScreen.md` (mục 1.4)
> - `docs/plans/2026-12-01-US08-daily-history.md` & `docs/plans/specs/2026-12-01-US08-daily-history-design.md`

---

## 1. Mục tiêu & Phạm vi

Bổ sung liên kết `"Xem các ngày trước"` trên `HomeScreen` để mở `HistoryScreen` (`/history`):
- Mặc định mở ở **hôm qua** (`addDays(today, -1)`), hoặc **hôm nay** nếu `firstOpenDate >= today` (không lùi trước ngày bắt đầu dùng app).
- Duyệt từng ngày bằng `DateNavigator` (`<  Thứ Năm, 19/11  >` hoặc `<  Hôm nay  >` khi bằng `today`), vô hiệu mũi tên `<` tại `firstOpenDate` và mũi tên `>` tại `today`.
- Chạm vào chữ ngày ở giữa `DateNavigator` mở `CalendarSheet` (modal tự dựng bằng `View`/`Pressable`, lưới 7 cột T2–CN theo BR-05, không thêm thư viện lịch bên thứ ba); chỉ chọn được ngày trong `[firstOpenDate, today]`.
- Hiển thị dòng tổng ngày `"Chi −215.000đ · Thu +0đ"` (khi chi = 0 là `"Chi 0đ"`, thu luôn có dấu `+` như `"+0đ"` / `"+1.200.000đ"`) và danh sách `TransactionItem` mới nhất trên cùng.
- Chạm một `TransactionItem` mở `EditTransactionSheet` (`/edit/[id]?from=history`) để sửa hoặc xoá + Hoàn tác 8 giây ngay trên `HistoryScreen` và tự cập nhật lại tổng ngày & danh sách.

### Ngoài phạm vi (CẤM thêm)
- Không tìm kiếm theo chữ, không lọc theo danh mục / nhãn (thuộc US24 Sprint 6).
- Không xem tổng hợp theo tuần/tháng (đã có `ReportScreen` US04).
- Không thêm thư viện lịch bên thứ ba.

---

## 2. Owned Paths (Ranh giới sở hữu file)

| Bot | Nhánh | Owned Paths |
| :--- | :--- | :--- |
| `BE & Ops Builder` | `feat/be-us08` | `src/logic/historyDay.ts` (mới), `__tests__/historyDay-test.ts` (mới) |
| `FE Builder` | `feat/fe-us08` | `src/components/DateNavigator.tsx` (mới), `src/components/CalendarSheet.tsx` (mới), `src/hooks/useHistoryDay.ts` (mới), `src/screens/HistoryScreen.tsx` (mới), `src/app/history.tsx` (mới), `src/screens/HomeScreen.tsx`, `src/screens/EditTransactionSheet.tsx` (hỗ trợ param tuỳ chọn `from='history'`), `src/app/_layout.tsx` |
| `QA & Reviewer` | `test/us08` | `__tests__/us08-screen-qa-test.jsx` (mới), và cập nhật mock/assertion ở các file `__tests__/*.jsx` cũ nếu cần |

**Cấm:** Không chỉnh sửa `package.json`, `app.json`, `src/theme/**`, `src/storage/**`, `src/reminder/**`. Không thêm thư viện mới.

---

## 3. Hợp đồng kỹ thuật chi tiết

### 3.1 BE & Ops Contracts (`feat/be-us08`)

#### A. `src/logic/historyDay.ts` (mới — hàm thuần, không tự đọc giờ máy)
```ts
import type { Transaction } from '@/types';

export interface DaySummary {
  totalExpense: number; // số nguyên VND >= 0
  totalIncome: number;  // số nguyên VND >= 0
}

export interface CalendarCell {
  date: string | null; // 'YYYY-MM-DD' hoặc null cho ô trống đầu/cuối lưới
  day: number | null;  // 1..31 hoặc null
  disabled: boolean;   // true nếu ô trống hoặc date < minDate hoặc date > maxDate
}

/** Mặc định mở ở hôm qua; nếu firstOpenDate >= today thì giữ ở today (AC1, AC2, Review Focus #3). */
export function initialHistoryDate(today: string, firstOpenDate: string): string;

/** Kẹp date vào đoạn [minDate, maxDate] (khi minDate > maxDate thì trả maxDate). */
export function clampHistoryDate(date: string, minDate: string, maxDate: string): string;

export function canStepPrev(current: string, minDate: string): boolean;
export function canStepNext(current: string, maxDate: string): boolean;

/** Tiến/lùi delta ngày (-1 hoặc +1) và luôn kẹp trong [minDate, maxDate] (Review Focus #2). */
export function stepHistoryDate(current: string, delta: number, minDate: string, maxDate: string): string;

/** Tổng chi và tổng thu chưa xoá của danh sách giao dịch trong ngày (H4, AC5). */
export function summarizeDay(transactions: readonly Transaction[]): DaySummary;

/** Định dạng "Chi −215.000đ · Thu +0đ" (chi = 0 -> "Chi 0đ"; thu luôn dấu '+' -> "+0đ" / "+1.200.000đ"). */
export function formatDaySummary(summary: DaySummary): string;

/**
 * Lưới lịch 1 tháng ('YYYY-MM') theo tuần bắt đầu Thứ Hai (BR-05):
 * trả về mảng các tuần (mỗi tuần đúng 7 CalendarCell từ T2 đến CN).
 * Các ngày < minDate hoặc > maxDate có disabled = true (Review Focus #2).
 */
export function monthCalendarGrid(month: string, minDate: string, maxDate: string): CalendarCell[][];

/** Có thể chuyển sang tháng trước / tháng sau trong CalendarSheet hay không. */
export function canStepPrevMonth(month: string, minDate: string): boolean;
export function canStepNextMonth(month: string, maxDate: string): boolean;
```

**Chi tiết biên bắt buộc:**
- `initialHistoryDate('2026-11-20', '2026-11-01')` → `'2026-11-19'`.
- `initialHistoryDate('2026-11-20', '2026-11-20')` → `'2026-11-20'` (AC2, Review Focus #3).
- `initialHistoryDate('2026-11-20', '2026-11-25')` → `'2026-11-20'` (phòng khi đồng hồ máy bị lùi).
- `summarizeDay(items)` chỉ cộng bản ghi `deletedAt === null`; `EXPENSE` cộng vào `totalExpense`, `INCOME` cộng vào `totalIncome`.
- `formatDaySummary({ totalExpense: 215000, totalIncome: 0 })` → `'Chi −215.000đ · Thu +0đ'`.
- `formatDaySummary({ totalExpense: 0, totalIncome: 1200000 })` → `'Chi 0đ · Thu +1.200.000đ'`.
- `formatDaySummary({ totalExpense: 0, totalIncome: 0 })` → `'Chi 0đ · Thu +0đ'`.
- `monthCalendarGrid`:
  - Tuần bắt đầu Thứ Hai (`(weekday + 6) % 7` ô `null` đầu tuần 1, đệm `null` cuối tuần cuối cho đủ bội số 7).
  - Xử lý đúng tháng 28, 29 (năm nhuận `2028-02`), 30, 31 ngày.
  - Ngày `date < minDate` hoặc `date > maxDate` đều có `disabled = true`.
- `canStepPrevMonth(month, minDate)`: `month > monthOf(minDate)`; `canStepNextMonth(month, maxDate)`: `month < monthOf(maxDate)`.

#### B. Bộ test BE bắt buộc (`__tests__/historyDay-test.ts`)
- **H1** (AC1), **H2** (AC2, Review Focus #3), phòng vệ `firstOpenDate > today`.
- **H3** (AC3, Review Focus #2): `canStepPrev`, `canStepNext`, `stepHistoryDate` tại biên `minDate` / `maxDate` và ở giữa, kể cả qua biên tháng/năm.
- **H4** (AC5): `summarizeDay` và `formatDaySummary` cho 4 tổ hợp (chỉ chi, chỉ thu, cả chi & thu, rỗng + bỏ khoản đã xoá mềm).
- `monthCalendarGrid`: kiểm tra tuần bắt đầu Thứ Hai (BR-05) với tháng bắt đầu bằng Chủ Nhật (6 ô rỗng đầu, vd `2026-11`), tháng bắt đầu Thứ Hai (0 ô rỗng đầu, vd `2026-06`), tháng 2 nhuận (`2028-02` có 29 ngày) & thường (`2026-02` có 28 ngày), và cờ `disabled` ngoài `[minDate, maxDate]`.
- `canStepPrevMonth` / `canStepNextMonth`.

---

### 3.2 FE Contracts (`feat/fe-us08`)

#### A. `src/components/DateNavigator.tsx` (mới)
- Props: `label: string`, `canPrev: boolean`, `canNext: boolean`, `onPrev: () => void`, `onNext: () => void`, `onOpenCalendar: () => void`.
- Hai nút mũi tên `<` (`chevronLeft`) và `>` (`chevronRight`) có vùng bấm ≥ `48 × 48` (`spacing.touch`), `disabled={!canPrev}` / `disabled={!canNext}`, làm mờ khi vô hiệu bằng token theme (không hex cứng), `accessibilityLabel="Ngày trước"` / `"Ngày sau"`.
- Nhãn ngày ở giữa là `Pressable` (`minHeight: spacing.touch`, `accessibilityRole="button"`, `accessibilityLabel={`Chọn ngày, đang xem ${label}`}`) gọi `onOpenCalendar`.

#### B. `src/components/CalendarSheet.tsx` (mới)
- Props: `visible: boolean`, `selectedDate: string`, `minDate: string`, `maxDate: string`, `onSelectDate: (date: string) => void`, `onClose: () => void`.
- Dùng `Modal` (`transparent`, `animationType="slide"`, `onRequestClose={onClose}`) với nền mờ `colors.scrim` và sheet bo góc trên `radius.sheet`, 100% token `src/theme/`, 0 màu hex cứng, 0 emoji.
- Thanh chọn tháng bên trong lịch: mũi tên tháng trước (`disabled={!canStepPrevMonth}`), nhãn `"Tháng mm/yyyy"` (`formatMonthYear`), mũi tên tháng sau (`disabled={!canStepNextMonth}`). Khi mở lịch (`visible` chuyển sang `true`), hiển thị đúng tháng của `selectedDate`.
- Hàng tiêu đề 7 cột cố định theo BR-05: `T2`, `T3`, `T4`, `T5`, `T6`, `T7`, `CN`.
- Lưới ngày từ `monthCalendarGrid(displayMonth, minDate, maxDate)`:
  - Ô hợp lệ có vùng bấm tối thiểu cao `44–48px` vừa 7 cột trên màn 360px không tràn ngang.
  - Ngày đang chọn tô nền `colors.primary`, chữ `colors.onPrimary`.
  - Ngày `disabled` (ngoài `[minDate, maxDate]`) không bấm được (`disabled={cell.disabled}`), chữ mờ.
  - Bấm ngày hợp lệ gọi `onSelectDate(cell.date)` và đóng lịch.

#### C. `src/hooks/useHistoryDay.ts` (mới)
- Nhận `(date: string | null)`:
  - Khi `date === null`: trả `{ status: 'loading', reload }`.
  - Gọi `listTransactions(date, date)` và tính `summary = summarizeDay(items)` khi `date` thay đổi hoặc khi màn focus (`useFocusEffect`) hoặc khi gọi `reload()`.
  - **Review Focus #1 (chống race A → B → A):** Dùng `requestIdRef` tăng dần và reset `loaded = null` ngay khi `date` đổi, gắn thẻ `loadedDate` vào state để không bao giờ hiển thị dữ liệu của ngày cũ khi bấm `<` / `>` liên tục!
  - Khi đọc SQLite lỗi: trả `{ status: 'error', reload }`.

#### D. `src/screens/EditTransactionSheet.tsx` (mở rộng ngược tương thích)
- Đọc thêm param tuỳ chọn `from?: string` từ `useLocalSearchParams<{ id?: string; from?: string }>()`.
- Xác định đường về: `const returnPath = from === 'history' ? '/history' : '/';`
- Khi lưu thành công: `router.dismissTo({ pathname: returnPath, params: { edited: '1' } })`.
- Khi xoá thành công: `router.dismissTo({ pathname: returnPath, params: { deletedId: tx.id, deletedAmount: String(tx.amount) } })`.
- Giữ nguyên 100% hành vi US06 khi mở từ `HomeScreen` (không truyền `from` → về `'/'`).

#### E. `src/screens/HistoryScreen.tsx` & `src/app/history.tsx` (AC1–AC8)
- `TopBar` back-title `"Lịch sử"` (`onBack={() => router.back()}`).
- Khởi tạo `firstOpenDate` từ `ensureAppMeta(today)` (hoặc `getAppMeta` / `ensureAppMeta(today)` — `ensureAppMeta(today)` luôn đảm bảo trả về `AppMeta` có `firstOpenDate` hợp lệ):
  - `minDate = firstOpenDate <= today ? firstOpenDate : today`, `maxDate = today`.
  - Ngày khởi tạo: `selectedDate = initialHistoryDate(today, firstOpenDate)`.
  - Nếu lỗi đọc `ensureAppMeta`: hiện `EmptyState` lỗi + nút `"Thử lại"`.
- Nhãn ngày trên `DateNavigator`: nếu `selectedDate === today` thì `"Hôm nay"`, ngược lại `formatDayHeader(selectedDate)` (ví dụ `"Thứ Năm, 19/11"`).
- Dòng tổng ngày: `formatDaySummary(data.summary)` (ví dụ `"Chi −215.000đ · Thu +0đ"`).
- Danh sách `TransactionItem`: bấm vào khoản gọi `router.push({ pathname: '/edit/[id]', params: { id: item.id, from: 'history' } })`.
- Khi ngày không có khoản nào (`items.length === 0`, AC6): `EmptyState` `message="Ngày này không có khoản nào"` (**không có nút hành động**).
- Khi lỗi đọc SQLite (AC8): `EmptyState` `message="Không tải được dữ liệu. Thử lại."` + `actionLabel="Thử lại"` gọi `reload`.
- Xử lý params quay về từ `EditTransactionSheet` (`edited`, `deletedId`, `deletedAmount`) với đúng cơ chế `Snackbar` thống nhất có `key` tăng dần + `undoingIds` `Set<string>` + nút `"Thử lại"` gắn `id` khi `restoreTransaction` lỗi + guard `snackbarCount === expectedKey` giống hệt `HomeScreen` (US06), kèm best-effort `syncReminders()` và gọi `data.reload()` sau khi Hoàn tác!

#### F. `src/screens/HomeScreen.tsx` & `src/app/_layout.tsx`
- `HomeScreen.tsx`: thêm liên kết `"Xem các ngày trước"` (`Pressable`, `minHeight: spacing.touch` = 48px, chữ `colors.primary`, `accessibilityRole="button"`, gọi `router.push('/history')`) hiển thị ngay dưới mục `"Chi tiêu hôm nay"` ở **cả hai trường hợp** hôm nay có giao dịch (`ListFooterComponent`) và hôm nay trống (dưới `EmptyState`).
- `src/app/_layout.tsx`: đăng ký `<Stack.Screen name="history" />`.

---

## 4. Review Focus (Bắt buộc kiểm chứng bởi BE, FE và QA)

1. **Review Focus #1 (Chống stale A → B → A):** Bấm `<` / `>` nhanh khi query ngày cũ chậm hơn ngày mới → không hiển thị dữ liệu cũ.
2. **Review Focus #2 (Biên ngày chặt):** Không bao giờ chọn được ngày `> today` hoặc `< firstOpenDate` trên cả `DateNavigator` lẫn `CalendarSheet`.
3. **Review Focus #3 (`firstOpenDate === today`):** Mở `HistoryScreen` ở `"Hôm nay"`, cả `<` và `>` đều `disabled`, không lùi sang hôm qua.
4. **Review Focus #4 (Sửa / xoá / Hoàn tác từ Lịch sử):** Bấm giao dịch từ `HistoryScreen` → mở `/edit/[id]?from=history` → sửa hoặc xoá quay lại đúng `/history` (không nhảy về Home), hiện Snackbar `"Đã lưu thay đổi"` hoặc `"Đã xoá khoản ..."` + `"Hoàn tác"` 8s (kèm retry nếu `restoreTransaction` lỗi), và cập nhật đúng tổng ngày & danh sách.

---

## 5. Ma trận Tiêu chí Chấp nhận (AC1–AC8)

| AC | Mô tả ngắn | Lớp kiểm chứng |
| :--- | :--- | :--- |
| AC1 | Từ Home bấm `"Xem các ngày trước"` → `HistoryScreen` mặc định ở hôm qua, có `DateNavigator`, dòng tổng, danh sách mới nhất trên cùng | BE (`H1`) + QA (`us08-screen-qa-test`) |
| AC2 | `firstOpenDate === today` → mặc định `"Hôm nay"`, cả `<` và `>` đều vô hiệu | BE (`H2`) + QA |
| AC3 | Bấm `<` / `>` lùi/tiến 1 ngày; tại `today` nút `>` vô hiệu & hiện `"Hôm nay"`; tại `firstOpenDate` nút `<` vô hiệu | BE (`H3`) + QA |
| AC4 | Bấm chữ ngày mở `CalendarSheet`; ngày ngoài `[firstOpenDate, today]` bị vô hiệu; chọn ngày hợp lệ đóng lịch và tải dữ liệu ngày đó | BE (`monthCalendarGrid`) + QA |
| AC5 | Dòng tổng hiện đúng `"Chi −215.000đ · Thu +0đ"` / `"Chi 0đ · Thu +1.200.000đ"` | BE (`H4`) + QA |
| AC6 | Ngày trống hiện `EmptyState` `"Ngày này không có khoản nào"` không có nút hành động | QA |
| AC7 | Bấm khoản mở `EditTransactionSheet` (`from='history'`); sửa/xoá + Hoàn tác 8s cập nhật ngay danh sách & tổng ngày trên `HistoryScreen` | QA |
| AC8 | Lỗi đọc SQLite hiện `EmptyState` lỗi + nút `"Thử lại"` tải lại thành công | QA |

---

## 6. Cổng kiểm chứng chung
1. `npm run typecheck` — 0 lỗi
2. `TZ=Asia/Ho_Chi_Minh npm run test` — 100% suite & test PASS
3. `grep -rnE "#[0-9A-Fa-f]{6}" src/screens src/components` — 0 kết quả
4. Git Bash: `scripts/sync-skills.sh --check` — 30/30 skill đồng bộ
5. `EXPO_OFFLINE=1 npx expo export --platform android --output-dir dist` — thành công
