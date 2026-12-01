# SPEC — US25: Báo cáo nâng cao (chi tiết danh mục, chọn kỳ quá khứ & thu–chi)

> **Branch mục tiêu:** `feature/US25-advanced-reports` (tách từ `main` @ `afe1139`, chạy song song trong Đợt #1 — KHÔNG sửa `docs/SPEC.md`, `00-master-plan.md`, `requirements/README.md`, `package.json`, `migrations.ts`, `HomeScreen.tsx`)  
> **Sprint:** Sprint 5 (kéo sớm trong Đợt Song Song #1 vì mọi phụ thuộc US04/US06/US07/US08 đã Done) · **Story Point:** 5  
> **Tài liệu nguồn:** `docs/requirements/US25-advanced-reports.md`, `docs/design/screens/ReportCategoryDetailScreen.md`, `docs/plans/2026-12-01-US25-advanced-reports.md`

---

## 1. Mục tiêu & Phạm vi
Mở rộng `ReportScreen` (US04) và thêm `ReportCategoryDetailScreen` (`/report-category`):
1. Thanh điều hướng kỳ `<  Tháng 11/2026  >` / `<  16/11 – 22/11  >` cho phép lùi/tiến sang các kỳ trước từ `firstOpenDate` đến kỳ hiện tại (`>` vô hiệu ở kỳ hiện tại, `<` vô hiệu ở kỳ chứa `firstOpenDate`; đổi bộ lọc Tuần ↔ Tháng đặt lại về kỳ hiện tại).
2. Dòng kết luận nhanh dưới `DonutChart`: `"<Tên danh mục> là danh mục chi nhiều nhất (<x>%)"` khi có ≥ 1 khoản chi.
3. Thẻ **"Thu – Chi kỳ này"** ở chế độ Tháng: Tổng thu (`+…đ`), Tổng chi (`−…đ`), Chênh lệch (`+…đ` / `−…đ`) và so sánh % chi tiêu với tháng trước (`"Tăng <x>% so với tháng trước"` / `"Giảm <x>% so với tháng trước"` / `"Bằng tháng trước"`; ẩn dòng so sánh nếu tháng trước chi = 0).
4. Bấm vào bất kỳ hàng danh mục nào trên `ReportScreen` (có `chevronRight`, cao ≥ 48px) → mở `ReportCategoryDetailScreen` hiển thị thẻ tóm tắt (`"<x>% tổng chi · <n> khoản"`) + danh sách `TransactionItem` của danh mục đó trong kỳ; bấm một khoản mở `EditTransactionSheet` (`from='report-detail'`) — sửa/xoá xong tự cập nhật lại; nếu xoá hết hiện `EmptyState` `"Không còn khoản chi nào trong mục này"` + nút `"Quay lại báo cáo"`.

---

## 2. Owned Paths (Ranh giới sở hữu file — 0 xung đột với US21+US16; chỉ chung `_layout.tsx` 1 dòng với US10)

| Bot | Nhánh | Owned Paths |
| :--- | :--- | :--- |
| `BE & Ops Builder` | `feat/be-us25` | `src/logic/reportPeriods.ts` (mới), `__tests__/reportPeriods-test.ts` (mới) |
| `FE Builder` | `feat/fe-us25` | `src/screens/ReportScreen.tsx`, `src/screens/ReportCategoryDetailScreen.tsx` (mới), `src/app/report-category.tsx` (mới), `src/screens/EditTransactionSheet.tsx` (thêm nhánh `from === 'report-detail'` quay lại bằng `router.back()`), `src/app/_layout.tsx` (đăng ký `<Stack.Screen name="report-category" />`) |
| `QA & Reviewer` | `test/us25` | `__tests__/us25-screen-qa-test.jsx` (mới), và cập nhật 1 assertion ở `__tests__/us04-screen-qa-test.jsx` (trước đây US04 kiểm tra hàng danh mục KHÔNG bấm được, nay US25 AC4 cho bấm mở chi tiết) |

---

## 3. Hợp đồng kỹ thuật chi tiết

### 3.1 BE & Ops Contracts (`feat/be-us25`)
#### `src/logic/reportPeriods.ts` (mới — hàm thuần, KHÔNG đọc đồng hồ)
```ts
import type { CategoryId, Transaction } from '@/types';
import type { DateRange } from '@/utils/date';

export type ReportPeriod = 'week' | 'month';

export interface ReportPeriodWindow {
  period: ReportPeriod;
  offset: number;              // <= 0 (0 là kỳ hiện tại, -1 là kỳ trước, ...)
  range: DateRange;
  label: string;               // 'Tháng 11/2026' cho tháng, '16/11 – 22/11' cho tuần
  canPrev: boolean;
  canNext: boolean;
  prevMonthRange: DateRange | null; // tháng liền trước (chỉ có khi period === 'month')
}

export interface CashflowSummary {
  totalIncome: number;         // số nguyên VND >= 0
  totalExpense: number;        // số nguyên VND >= 0
  net: number;                 // totalIncome - totalExpense (có thể âm)
  prevMonthExpense: number;    // số nguyên VND >= 0
  changePercent: number | null; // Math.round((totalExpense - prevMonthExpense) * 100 / prevMonthExpense); null nếu prevMonthExpense <= 0
  direction: 'UP' | 'DOWN' | 'EQUAL' | null; // null nếu changePercent === null
}

/**
 * Tính cửa sổ kỳ báo cáo ở bước `offset` (kẹp trong [minOffset, 0], không vượt kỳ hiện tại và không lùi trước kỳ chứa firstOpenDate).
 */
export function resolveReportPeriod(
  period: ReportPeriod,
  offset: number,
  today: string,
  firstOpenDate: string,
): ReportPeriodWindow;

/** Lùi/tiến `delta` kỳ (-1 hoặc +1) từ `currentOffset`, luôn kẹp biên (AR1, AC1). */
export function stepReportPeriod(
  period: ReportPeriod,
  currentOffset: number,
  delta: number,
  today: string,
  firstOpenDate: string,
): ReportPeriodWindow;

/**
 * Tóm tắt Thu - Chi kỳ hiện tại và so sánh % chi tiêu với tháng liền trước (AR2, AR3, AC3).
 * Chỉ tính bản ghi deletedAt === null. Nếu prevMonthExpense === 0 thì changePercent = null, direction = null (không chia cho 0).
 */
export function computeCashflowSummary(
  transactions: readonly Transaction[],
  currentRange: DateRange,
  prevMonthRange: DateRange | null,
): CashflowSummary;

/** Định dạng dòng so sánh: "Tăng 20% so với tháng trước" / "Giảm 20% so với tháng trước" / "Bằng tháng trước" / null. */
export function formatExpenseComparison(summary: CashflowSummary): string | null;

/** Lọc khoản chi (EXPENSE, deletedAt === null) thuộc đúng categoryId trong range, sắp createdAt DESC (AR4, AC4). */
export function filterCategoryTransactions(
  transactions: readonly Transaction[],
  categoryId: CategoryId,
  range: DateRange,
): Transaction[];
```
- **Test BE bắt buộc (`__tests__/reportPeriods-test.ts`, TDD):**
  - **AR1:** `stepReportPeriod('month', 0, -1, '2026-11-20', '2026-09-10')` → Tháng 10 → lùi tiếp Tháng 9 → lùi tiếp bị chặn tại Tháng 9 (`canPrev = false`); tiến về Tháng 11 bị chặn (`canNext = false`). Cả chế độ `'week'` gồm tuần giao năm `2026-12-28 – 2027-01-03` và `firstOpenDate > today` phòng vệ.
  - **AR2:** Thu `3.700.000`, Chi `2.000.000`, tháng trước Chi `2.500.000` → `net = 1_700_000`, `changePercent = -20`, `direction = 'DOWN'`, `formatExpenseComparison` = `'Giảm 20% so với tháng trước'`. Thêm ca tăng (`+25%` → `'Tăng 25% so với tháng trước'`), bằng nhau (`0%` → `'Bằng tháng trước'`), chênh lệch âm (`net < 0`).
  - **AR3:** Tháng trước chi `0` → `changePercent = null`, `direction = null`, `formatExpenseComparison = null` (không `NaN`/`Infinity`).
  - **AR4:** `filterCategoryTransactions` chỉ giữ `EXPENSE`, đúng `categoryId`, trong `[from, to]`, bỏ `INCOME` và `deletedAt !== null`, sắp `createdAt DESC`.

### 3.2 FE Contracts (`feat/fe-us25`)
1. **`src/screens/ReportScreen.tsx` (mở rộng US04):**
   - Đọc `firstOpenDate` từ `ensureAppMeta(today)` (best-effort fallback `today` nếu mock cũ chưa có `ensureAppMeta`).
   - Giữ `SegmentedControl` `"Tuần này" | "Tháng này"` (mặc định `'month'`); khi đổi chế độ đặt `offset = 0`.
   - Dùng `DateNavigator` (hoặc thanh điều hướng kỳ dùng `chevronLeft` / `chevronRight` vùng bấm ≥ 48px, bấm chữ giữa là no-op hoặc không mở calendar) hiển thị `window.label` (`"Tháng 11/2026"` hoặc `"16/11 – 22/11"`), kèm dòng phụ `formatDateRange(window.range)` (khi ở chế độ tháng là `"01/11 – 30/11"` để giữ tương thích US04 AC1!).
   - Kẹp biên trực tiếp trong functional updater `setOffset((prev) => stepReportPeriod(...).offset)` (rút kinh nghiệm từ US08 chống double-tap vượt biên!).
   - Tải `listTransactions(fetchFrom, window.range.to)` (trong đó `fetchFrom = window.prevMonthRange ? window.prevMonthRange.from : window.range.from`) với `requestIdRef` + gắn thẻ `{ period, offset, today }` chống stale race A → B → A (AC6, Review Focus #2).
   - Khi `report.total > 0`:
     - Dưới `DonutChart`: hiện dòng kết luận `` `${topCategory.name} là danh mục chi nhiều nhất (${topRow.percent}%)` `` (AC2).
     - Chế độ `'month'`: hiện thẻ **"Thu – Chi kỳ này"** gồm 3 cột `"Tổng thu"` (`formatMoney(totalIncome, 'plus')`, `colors.successText`), `"Tổng chi"` (`totalExpense > 0 ? formatMoney(totalExpense, 'minus') : formatMoney(0)`, `colors.dangerText`), `"Chênh lệch"` (`net >= 0 ? formatMoney(net, 'plus') : formatMoney(-net, 'minus')`), và dòng `formatExpenseComparison(cashflow)` nếu khác `null` (AC3). (Chú ý: nếu tháng chỉ có thu mà không có chi, vẫn có thể hiện thẻ Thu – Chi hoặc trạng thái trống cho chi theo AC6 của US04; ưu tiên giữ `EmptyState` chi tiêu của US04 khi `report.total === 0` để không làm gãy US04 AC6!).
     - Mỗi hàng danh mục trở thành `Pressable` (`minHeight: spacing.touch`, `accessibilityRole="button"`) kèm `<Icon name="chevronRight" />` → `router.push({ pathname: '/report-category', params: { categoryId: row.categoryId, from: window.range.from, to: window.range.to } })` (AC4).
2. **`src/screens/EditTransactionSheet.tsx`:**
   - Thêm nhánh: nếu `from === 'report-detail'`, sau khi lưu hoặc xoá gọi `disablePrevention(); router.back();` để quay thẳng về `ReportCategoryDetailScreen` (và `ReportCategoryDetailScreen` tự reload qua `useFocusEffect`). Giữ nguyên 100% hành vi `'history'` và `'/'`!
3. **`src/screens/ReportCategoryDetailScreen.tsx`, `src/app/report-category.tsx` & `src/app/_layout.tsx`:**
   - Route `/report-category` nhận params `{ categoryId, from, to }`.
   - `TopBar` back-title: tên danh mục (`CATEGORIES.find(c => c.id === categoryId)?.name ?? 'Chi tiết'`), dòng phụ `formatDateRange({ from, to })`.
   - Tải `listTransactions(from, to)` trong `useFocusEffect` (có `requestIdRef` chống stale), tính tổng chi toàn kỳ (`reportByCategory`) và lọc danh sách bằng `filterCategoryTransactions(all, categoryId, { from, to })`.
   - Thẻ tóm tắt danh mục: chấm màu `categoryColors[categoryId]`, tổng chi danh mục `formatMoney(catTotal, 'minus')`, dòng `` `${percent}% tổng chi · ${items.length} khoản` ``.
   - Danh sách `TransactionItem`: bấm vào khoản mở `/edit/[id]` với `from: 'report-detail'`.
   - Khi `items.length === 0` (ví dụ sau khi xoá hết khoản của danh mục — AC5, Review Focus #3): `EmptyState` `message="Không còn khoản chi nào trong mục này"`, `actionLabel="Quay lại báo cáo"`, `onAction={() => router.back()}`.
   - Khi lỗi đọc SQLite: `EmptyState` `message="Không tải được dữ liệu. Thử mở lại app."`, `actionLabel="Thử lại"`.
   - 0 màu hex cứng, 0 emoji, vùng bấm ≥ 48dp.
