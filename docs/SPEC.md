# SPEC — US04: Báo cáo theo danh mục

> **Branch mục tiêu:** `feature/US04-category-report` (tách từ `main` @ `aa493f1`)  
> **Sprint:** Sprint 3 (story cuối của Sprint 3) · **Story Point:** 5 · **Ưu tiên:** Must  
> **Phụ trách:** `Coordinator & PR Lead` (SPEC & PR) · `BE & Ops Builder` (`react-native-svg`, `reportByCategory`, `weekRange`/`monthRange`/`formatDateRange`, TC18–TC20) · `FE Builder` (`DonutChart`, `ProgressBar`, `ReportScreen`, tab `Báo cáo`) · `QA & Reviewer` (Cross-review & Automated QA)  
> **Tài liệu nguồn:**
> - `docs/requirements/US04-category-report.md` (AC1–AC8, BR-04, BR-05, BR-91, TC18–TC20)
> - `docs/design/screens/ReportScreen.md` (bố cục, trạng thái, chữ giao diện mục 1–4)
> - `docs/plans/2026-11-26-US04-category-report.md` & `docs/plans/specs/2026-11-26-US04-category-report-design.md`
> - `docs/architecture/technical-design.md` (mục 1, mục 6 — bổ sung phiên bản `react-native-svg`)

---

## 1. Mục tiêu & Phạm vi

Mở tab **Báo cáo** trên thanh điều hướng dưới cùng để sinh viên xem chi tiêu theo từng danh mục trong **Tháng này** (mặc định) hoặc **Tuần này** (thứ Hai -> Chủ Nhật, BR-05):
- Hiển thị dòng khoảng ngày (`"01/11 – 30/11"` hoặc `"16/11 – 22/11"`), biểu đồ vòng `DonutChart` (`react-native-svg`) có tâm `"Tổng chi"` + số tiền, và danh sách danh mục chi nhiều nhất trên cùng (chấm màu `--color-cat-*`, tên danh mục, `ProgressBar`, phần trăm nguyên, số tiền).
- Chỉ tính khoản chi (`type = 'EXPENSE'`) chưa xoá (`deletedAt === null`) trong khoảng ngày theo `date` (BR-04, BR-91); bỏ khoản thu (`INCOME`) và bỏ danh mục bằng 0đ.
- Khi chưa có khoản chi nào trong kỳ lọc: hiện `EmptyState` với nút `"+ Ghi khoản chi"` mở `/add`.

### Ngoài phạm vi (CẤM thêm)
- Không so sánh giữa các tháng, không xuất file, không báo cáo khoản thu.
- Không chọn tuần / tháng quá khứ hay tương lai ngoài hiện tại (thuộc `US25` Sprint 5).
- Không bấm vào hàng danh mục để xem chi tiết giao dịch (thuộc `US25` Sprint 5).
- Không thêm thư viện biểu đồ trọn gói; chỉ cài `react-native-svg` theo `technical-design.md` mục 6.

---

## 2. Owned Paths (Ranh giới sở hữu file)

| Bot | Nhánh | Owned Paths |
| :--- | :--- | :--- |
| `BE & Ops Builder` | `feat/be-us04` | `package.json`, `package-lock.json`, `docs/architecture/technical-design.md`, `src/logic/reportByCategory.ts` (mới), `src/utils/date.ts`, `__tests__/reportByCategory-test.ts` (mới), `__tests__/date-test.ts` |
| `FE Builder` | `feat/fe-us04` | `src/components/DonutChart.tsx` (mới), `src/components/ProgressBar.tsx` (mở rộng ngược tương thích thêm `color?`), `src/screens/ReportScreen.tsx` (mới), `src/app/(tabs)/report.tsx` (mới), `src/app/(tabs)/_layout.tsx` |
| `QA & Reviewer` | `test/us04` | `__tests__/us04-screen-qa-test.jsx` (mới), và cập nhật mock ở các file `__tests__/*.jsx` cũ nếu cần |

**Cấm:** Không chỉnh sửa `src/storage/**`, `src/reminder/**`, `src/theme/**`, `app.json` (trừ khi Expo thực sự yêu cầu plugin — `react-native-svg` không cần plugin trong `app.json`).

---

## 3. Hợp đồng kỹ thuật chi tiết

### 3.1 BE & Ops Contracts (`feat/be-us04`)

#### A. Thư viện `react-native-svg` & `docs/architecture/technical-design.md`
- Chạy `npm ci` trong worktree `feat-be-us04`, sau đó cài `npx expo install react-native-svg` để tương thích Expo SDK 58 (không dùng junction `node_modules` ở BE worktree).
- Cập nhật `docs/architecture/technical-design.md`:
  - Mục 1 (hoặc mục 6): ghi rõ phiên bản `react-native-svg` đã cài (thay dòng chờ ở mục 6) và ghi lịch sử ở mục 7.
- Kiểm chứng `npx expo config --type public --json` và `EXPO_OFFLINE=1 npx expo export --platform android --output-dir dist` thành công.

#### B. `src/utils/date.ts`
Bổ sung 3 hàm thuần và kiểu `DateRange` (giữ nguyên toàn bộ hàm hiện có):

```ts
export interface DateRange {
  from: string; // 'YYYY-MM-DD'
  to: string;   // 'YYYY-MM-DD'
}

/** Tuần chứa `today`, bắt đầu Thứ Hai và kết thúc Chủ Nhật (BR-05). */
export function weekRange(today: string): DateRange;

/** Tháng chứa `today`, từ ngày 01 tới ngày cuối tháng (xử lý 28/29/30/31). */
export function monthRange(today: string): DateRange;

/** Định dạng "01/11 – 30/11" (en-dash U+2013 có khoảng trắng hai bên). */
export function formatDateRange(range: DateRange): string;
```

**Yêu cầu biên:**
- `weekRange('2026-11-19')` (Thứ Năm, TC19) → `{ from: '2026-11-16', to: '2026-11-22' }`.
- `weekRange('2026-11-22')` (Chủ Nhật, Review Focus #1) → `{ from: '2026-11-16', to: '2026-11-22' }`.
- `weekRange('2026-11-16')` (Thứ Hai) → `{ from: '2026-11-16', to: '2026-11-22' }`.
- Xử lý đúng tuần vắt qua tháng và qua năm (ví dụ `2026-12-31` → `{ from: '2026-12-28', to: '2027-01-03' }`).
- `monthRange('2026-11-19')` → `{ from: '2026-11-01', to: '2026-11-30' }`; năm nhuận `2028-02-10` → `{ from: '2028-02-01', to: '2028-02-29' }`.
- `formatDateRange({ from: '2026-11-01', to: '2026-11-30' })` → `'01/11 – 30/11'`.

#### C. `src/logic/reportByCategory.ts` (mới)
```ts
import type { CategoryId, Transaction } from '@/types';
import type { DateRange } from '@/utils/date';

export interface CategoryReportRow {
  categoryId: CategoryId;
  amount: number;  // số nguyên VND > 0
  percent: number; // Math.round(amount * 100 / total), số nguyên 0..100
}

export interface CategoryReport {
  total: number; // số nguyên VND >= 0
  rows: CategoryReportRow[];
}

export function reportByCategory(
  transactions: readonly Transaction[],
  range: DateRange,
): CategoryReport;
```

**Quy tắc tính toán (`budget-logic` §4.3, `BR-04`, `BR-91`):**
1. Chỉ nhận các bản ghi thoả đồng thời: `t.type === 'EXPENSE'`, `t.deletedAt === null`, `t.categoryId !== null`, và `t.date >= range.from && t.date <= range.to`.
2. Cộng dồn `amount` theo `categoryId`; chỉ giữ các danh mục có tổng `> 0` (AC4: danh mục không có chi không xuất hiện).
3. `total` = tổng các khoản chi hợp lệ. Nếu `total === 0` → trả `{ total: 0, rows: [] }` (TC20 / AC6).
4. Mỗi hàng: `percent = Math.round((amount * 100) / total)` (AC5: chấp nhận tổng các `%` lệch `100 ± 1`; Review Focus #3: khoản rất nhỏ như `1.000đ / 1.577.000đ` làm tròn thành `0%` nhưng **vẫn có hàng** vì `amount > 0`).
5. Sắp xếp `rows`: `amount` giảm dần; nếu hai danh mục bằng tiền nhau thì sắp theo thứ tự gốc trong `CATEGORIES` (`sortOrder` tăng dần — Review Focus #2).

#### D. Bộ test BE bắt buộc (TDD)
1. `__tests__/reportByCategory-test.ts`:
   - **TC18** (AC1, AC3, AC4, AC5): tháng 11/2026 có Ăn uống `757.000`, Nhà trọ `505.000`, Di chuyển `142.000`, Học tập `95.000`, Mua sắm `78.000`, khoản thu `1.200.000`, không có Khác → `total = 1.577.000`, 5 hàng đúng thứ tự với `%` lần lượt `48, 32, 9, 6, 5`, không có `khac`, không tính khoản thu.
   - **TC19** (AC2): `today = '2026-11-19'`, `weekRange` `{ from: '2026-11-16', to: '2026-11-22' }`, gồm Ăn uống `30.000` (16/11), Di chuyển `20.000` (19/11), khoản 15/11 (ngoài tuần), khoản thu trong tuần, khoản đã xoá mềm trong tuần → `total = 50.000`, Ăn uống `60%`, Di chuyển `40%`.
   - **TC20** (AC6): chỉ có khoản thu trong tuần (hoặc mảng rỗng / chỉ có khoản đã xoá) → `{ total: 0, rows: [] }`.
   - **AC7:** Mọi khoản chi đều thuộc 1 danh mục (`an_uong`) → 1 hàng `percent = 100`.
   - **Review Focus #2:** Hai danh mục bằng tiền nhau (ví dụ `di_chuyen` và `an_uong` cùng `100.000đ`) → `an_uong` đứng trước `di_chuyen` theo thứ tự `CATEGORIES`.
   - **Review Focus #3:** Khoản `1.000đ` (`khac`) trong tổng `1.577.000đ` → có hàng `khac` với `amount = 1000`, `percent = 0`.
2. `__tests__/date-test.ts`:
   - `weekRange` (Thứ Năm TC19, Chủ Nhật Review Focus #1, Thứ Hai, vắt qua tháng, vắt qua năm), `monthRange` (tháng 30, 31, tháng 2 thường & nhuận), `formatDateRange`.

---

### 3.2 FE Contracts (`feat/fe-us04`)

#### A. `src/components/ProgressBar.tsx` (mở rộng ngược tương thích)
- Thêm prop tuỳ chọn `color?: string` và đặt `tone?: ProgressTone` (mặc định `'safe'`):
  - `fillColor = color ?? (safePercent > 100 ? colors.danger : TONE_COLORS[tone])`.
- Giữ nguyên 100% hành vi hiện có cho `DailyAllowanceCard` khi truyền `tone`.

#### B. `src/components/DonutChart.tsx` (mới, dùng `react-native-svg`)
- Props:
  ```ts
  export interface DonutChartProps {
    rows: readonly CategoryReportRow[];
    total: number;
    size?: number; // mặc định 180 hoặc 200
  }
  ```
- Vẽ bằng `react-native-svg` (`Svg`, `Circle` / `Path`):
  - **Chỉ 1 danh mục (AC7, 100%):** vẽ vòng tròn khép kín một màu (`<Circle>`) bằng `categoryColors[rows[0].categoryId]` để tránh lỗi cung 360 độ có điểm đầu trùng điểm cuối của SVG `Path`.
  - **Nhiều danh mục:** mỗi danh mục là một cung màu `categoryColors[row.categoryId]` theo tỷ lệ `row.amount / total` (dùng tỷ lệ thật `amount / total` thay vì `percent` đã làm tròn để vòng tròn luôn khép đủ 100%!). Có thể thêm khoảng hở nhỏ tinh tế giữa các cung (hoặc `strokeDasharray` gọn đẹp theo theme, 0 màu hex cứng).
  - **Tâm biểu đồ:** hiển thị `"Tổng chi"` (`typography.caption`, `colors.textSecondary`) và `formatMoney(total)` (`typography.sectionTitle`, `colors.textPrimary`).
  - Hỗ trợ `accessibilityRole="image"` & `accessibilityLabel={`Tổng chi ${formatMoney(total)}`}`.

#### C. `src/screens/ReportScreen.tsx` (mới)
Theo `docs/design/screens/ReportScreen.md` mục 1–4 (0 màu hex cứng, 0 emoji, vùng bấm ≥ 48dp):
1. **Tiêu đề:** `TopBar` variant `"title"`, `title="Báo cáo"`.
2. **Bộ lọc & Khoảng ngày:**
   - `SegmentedControl` 2 lựa chọn: `"Tuần này"` (`'week'`) và `"Tháng này"` (`'month'`), **mặc định `'month'` (`"Tháng này"`)**.
   - Dòng phụ ngay dưới bộ lọc: `formatDateRange(range)` (kiểu `typography.caption`, `colors.textSecondary`, ví dụ `"01/11 – 30/11"` hoặc `"16/11 – 22/11"`).
3. **Nạp dữ liệu & Chống race condition (Review Focus #4):**
   - Dùng `useToday()` cho `today`, tính `range = period === 'week' ? weekRange(today) : monthRange(today)`.
   - Gọi `listTransactions(range.from, range.to)` khi `period` / `today` đổi và khi màn hình focus (`useFocusEffect`, để sau khi thêm/sửa/xoá giao dịch quay lại tab Báo cáo luôn thấy số mới).
   - Dùng `requestIdRef` tăng dần cho mỗi lần tải: nếu response về nhưng `reqId !== requestIdRef.current` thì **bỏ qua** (đổi bộ lọc liên tục không bao giờ hiện số của bộ lọc cũ — Review Focus #4).
   - Khi đọc SQLite lỗi: hiện `EmptyState` (`message="Không tải được báo cáo."`, `actionLabel="Thử lại"`, `onAction` gọi tải lại).
4. **Trạng thái trống (`report.total === 0`, AC6):**
   - `EmptyState`:
     - `period === 'week'`: `message="Chưa có khoản chi nào trong tuần này"`
     - `period === 'month'`: `message="Chưa có khoản chi nào trong tháng này"`
     - `actionLabel="+ Ghi khoản chi"` → `router.push('/add')`.
5. **Trạng thái có dữ liệu (`report.total > 0`, AC1, AC2, AC7, Review Focus #5):**
   - Card chứa `<DonutChart rows={report.rows} total={report.total} />`.
   - Danh sách từng danh mục trong `report.rows` (KHÔNG bấm được, không drill-down):
     - Bố cục 2 dòng an toàn cho màn 360px (Review Focus #5):
       - Dòng trên: chấm màu tròn (`categoryColors[row.categoryId]`) + tên danh mục (`flex: 1, minWidth: 0, flexShrink: 1`, `numberOfLines={1}`) bên trái; `${row.percent}%` + `formatMoney(row.amount)` (`flexShrink: 0`) bên phải.
       - Dòng dưới: `<ProgressBar percent={row.percent} color={categoryColors[row.categoryId]} />`.
     - Đảm bảo 6 danh mục kể cả `"Mua sắm & Sinh hoạt"` và `"Nhà trọ & Điện nước"` không vỡ hàng hay cuộn ngang trên màn rộng 360px.

#### D. `src/app/(tabs)/report.tsx` & `src/app/(tabs)/_layout.tsx` (AC8)
- Tạo `src/app/(tabs)/report.tsx` export default `ReportScreen`.
- Trong `src/app/(tabs)/_layout.tsx`: bỏ `href: null` ở `<Tabs.Screen name="report" ... />` và đổi thành `<Tabs.Screen name="report" options={{ title: 'Báo cáo' }} />`.

---

## 4. Review Focus (Bắt buộc kiểm chứng bởi BE, FE và QA)

1. **Review Focus #1 (Chủ Nhật):** `weekRange('2026-11-22')` → `{ from: '2026-11-16', to: '2026-11-22' }` (`"16/11 – 22/11"`).
2. **Review Focus #2 (Bằng tiền nhau):** Hai danh mục cùng số tiền → thứ tự ổn định theo `CATEGORIES`.
3. **Review Focus #3 (Khoản rất nhỏ):** `1.000đ` trong `1.577.000đ` → hiện `0%` nhưng vẫn xuất hiện trong danh sách.
4. **Review Focus #4 (Đổi bộ lọc nhanh):** Đổi `"Tháng này"` → `"Tuần này"` → `"Tháng này"` khi query đầu chậm hơn query sau → không bao giờ ghi đè bằng số của bộ lọc cũ.
5. **Review Focus #5 (Màn 360px):** 6 danh mục đầy đủ gồm `"Mua sắm & Sinh hoạt"` và `"Nhà trọ & Điện nước"` không vỡ hàng, mỗi màu luôn đi kèm tên và số liệu.

---

## 5. Ma trận Tiêu chí Chấp nhận (AC1–AC8)

| AC | Mô tả ngắn | Lớp kiểm chứng |
| :--- | :--- | :--- |
| AC1 | Dữ liệu TC18 (tháng 11/2026), mặc định "Tháng này": `"01/11 – 30/11"`, tâm `"Tổng chi"` `1.577.000đ`, 5 danh mục `48% / 32% / 9% / 6% / 5%` | BE (`reportByCategory-test`) + QA (`us04-screen-qa-test`) |
| AC2 | Dữ liệu TC19 (Thứ Năm 19/11/2026), chọn "Tuần này": `"16/11 – 22/11"`, tổng `50.000đ`, Ăn uống `60%`, Di chuyển `40%`; bỏ 15/11, thu, đã xoá | BE (`reportByCategory-test`, `date-test`) + QA (`us04-screen-qa-test`) |
| AC3 | Tháng có khoản thu `1.200.000đ` → không vào tổng, không vào danh sách | BE + QA |
| AC4 | Danh mục "Khác" bằng 0đ → không hiện hàng "Khác" | BE + QA |
| AC5 | Phần trăm lẻ (`78.000 / 1.577.000 = 4,95%`) làm tròn `5%`; tổng `%` lệch `100 ± 1` chấp nhận | BE + QA |
| AC6 | Tuần này chỉ có khoản thu → `EmptyState` `"Chưa có khoản chi nào trong tuần này"` + nút `"+ Ghi khoản chi"` (tháng trống: `"Chưa có khoản chi nào trong tháng này"`) | BE (`TC20`) + QA (`us04-screen-qa-test`) |
| AC7 | Mọi khoản chi đều là Ăn uống → vòng tròn 1 màu khép kín, danh sách 1 hàng `100%` | BE + QA (`us04-screen-qa-test`) |
| AC8 | Tab `"Báo cáo"` hiển thị trên thanh điều hướng dưới cùng (`(tabs)/_layout.tsx`) | QA (`us04-screen-qa-test`) |

---

## 6. Cổng kiểm chứng chung
1. `npm run typecheck` — 0 lỗi
2. `TZ=Asia/Ho_Chi_Minh npm run test` — 100% suite & test PASS
3. `grep -rnE "#[0-9A-Fa-f]{6}" src/screens src/components` — 0 kết quả
4. Git Bash: `scripts/sync-skills.sh --check` — 30/30 skill đồng bộ
5. `EXPO_OFFLINE=1 npx expo export --platform android --output-dir dist` — thành công
