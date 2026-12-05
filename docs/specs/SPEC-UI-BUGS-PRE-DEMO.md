# SPEC-UI-BUGS-PRE-DEMO — Sửa 9 lỗi giao diện trước demo (UI-BUG-01..09)

> **Giai đoạn:** 3 – Triển khai & Kiểm thử · **Skill:** design-system, verify-change · **Trạng thái:** Đang làm · **Nguồn:** `docs/design/ui-review-full-app.md` (PR #29, 3 thẻ Trello Sprint 3) · **Cập nhật:** 05/12/2026

## 1. Mục tiêu & Phạm vi

Xử lý trọn vẹn **9 lỗi giao diện thực tế (`UI-BUG-01` đến `UI-BUG-09`)** đã được phát hiện trong đợt soát đồng bộ toàn ứng dụng trước buổi demo cuối kỳ.

- **Không thay đổi schema SQLite** (giữ nguyên `CURRENT_SCHEMA_VERSION = 10`), không thay đổi tầng `src/storage/` hoặc `src/logic/`.
- **Phạm vi FE (`FE Builder`):** `src/theme/typography.ts`, `src/app/(tabs)/_layout.tsx`, `src/hooks/`, `src/components/`, `src/screens/`.
- **Phạm vi tài liệu & skill (đồng bộ bởi `Coordinator & PR Lead` hoặc cùng đợt):** `.agents/skills/design-system/SKILL.md`, `.claude/skills/design-system/SKILL.md` (chạy `scripts/sync-skills.sh --check` đạt 24/24), `docs/design/screens/DeleteAllDataScreen.md`.
- **Phạm vi kiểm thử (`QA & Reviewer`):** `__tests__/` (cập nhật 2 assertion chữ cũ của `UI-BUG-07` & `UI-BUG-08`, bổ sung suite JSDOM mới `__tests__/ui-bugs-pre-demo-qa-test.jsx` phủ cả 9 lỗi, không thêm package mới).

---

## 2. Chi tiết kỹ thuật & Tiêu chí chấp nhận (AC)

### `UI-BUG-01` (Cao) — `tabBarIcon` 24x24 cho 3 tab chính
- **File:** `src/components/Icon.tsx`, `src/app/(tabs)/_layout.tsx`
- **Yêu cầu:**
  1. Bổ sung 2 icon mới vào `IconName` và `SHAPES` trong `src/components/Icon.tsx` (nét 2px trên lưới 24x24, dựng bằng `View` dùng `line`/`rect`/`ring`/`dot`, không thêm thư viện SVG, không emoji):
     - `home`: biểu tượng trang chủ (mái nhà + thân nhà gọn gàng).
     - `report`: biểu tượng biểu đồ báo cáo (3 cột đứng cao thấp + trục đáy).
     *(Tổng cộng 20 icon trong `Icon.tsx`.)*
  2. Trong `src/app/(tabs)/_layout.tsx`, bổ sung `tabBarIcon` cho cả 3 `Tabs.Screen`:
     - `index` (`Trang chủ`): `tabBarIcon: ({ color }) => <Icon name="home" color={color} />`
     - `budget` (`Ngân sách`): `tabBarIcon: ({ color }) => <Icon name="wallet" color={color} />`
     - `report` (`Báo cáo`): `tabBarIcon: ({ color }) => <Icon name="report" color={color} />`
- **AC1:** Cả 3 tab đều có `tabBarIcon` kích thước 24x24 nhận đúng `color` (`colors.primary` khi chọn, `colors.textSecondary` khi chưa chọn).

### `UI-BUG-02` (Cao) — `Snackbar` "Hoàn tác" 8 giây khi xoá/sửa từ `ReportCategoryDetailScreen`
- **File:** `src/hooks/reportDetailFeedback.ts` *(file nhỏ mới)*, `src/screens/EditTransactionSheet.tsx`, `src/screens/ReportCategoryDetailScreen.tsx`
- **Ràng buộc tương thích cực kỳ quan trọng:**
  - `us25-screen-qa-test.jsx` kiểm tra rằng khi `from === 'report-detail'`, `EditTransactionSheet` **vẫn phải gọi `router.back()`** (KHÔNG dùng `router.dismissTo`), để giữ nguyên stack điều hướng và bộ tham số `categoryId/from/to` của `ReportCategoryDetailScreen`.
- **Yêu cầu:**
  1. Tạo module nhẹ `src/hooks/reportDetailFeedback.ts` lưu phản hồi một lần trong bộ nhớ (in-memory one-shot queue):
     ```ts
     export type ReportDetailFeedback =
       | { type: 'edited' }
       | { type: 'deleted'; id: string; amount: number };
     export function setReportDetailFeedback(feedback: ReportDetailFeedback): void;
     export function consumeReportDetailFeedback(): ReportDetailFeedback | null;
     ```
  2. Trong `EditTransactionSheet.tsx`:
     - Trước `router.back()` khi `returnPath === 'back'` sau lưu thành công: gọi `setReportDetailFeedback({ type: 'edited' })`.
     - Trước `router.back()` khi `returnPath === 'back'` sau xoá thành công: gọi `setReportDetailFeedback({ type: 'deleted', id: tx.id, amount: tx.amount })` (số tiền lấy từ `tx.amount` gốc đã lưu, không lấy bản nháp).
  3. Trong `ReportCategoryDetailScreen.tsx`:
     - Khi màn hình lấy lại focus trong `useFocusEffect`, gọi `consumeReportDetailFeedback()`:
       - `edited`: hiện `Snackbar` `"Đã lưu thay đổi"`.
       - `deleted`: hiện `Snackbar` `"Đã xoá khoản ${formatMoney(amount)}"` với nút `"Hoàn tác"` (tự ẩn sau 8 giây theo mặc định của `Snackbar`).
     - Khi bấm `"Hoàn tác"`: chống bấm đúp bằng `useRef`, gọi `restoreTransaction(id)`, best-effort `syncReminders()`, rồi `load()` lại danh sách & tổng chi danh mục.
     - Nếu `restoreTransaction` ném lỗi: hiện `Snackbar` `"Không hoàn tác được. Thử lại."` kèm nút `"Thử lại"` gọi lại hàm hoàn tác (tương tự `HistoryScreen.tsx:289-335`).
     - `Snackbar` hiển thị kể cả khi danh mục tạm thời trở về trạng thái rỗng (`items.length === 0`) sau khi xoá khoản cuối cùng, để người dùng vẫn bấm `"Hoàn tác"` khôi phục được khoản đó!
- **AC2:** Sửa/xoá khoản từ `ReportCategoryDetailScreen` vẫn gọi `router.back()`, hiện đúng `Snackbar` `"Đã lưu thay đổi"` / `"Đã xoá khoản <số tiền>"` + `"Hoàn tác"` 8 giây, khôi phục thành công kể cả khi vừa xoá khoản cuối cùng của danh mục, và hiện lỗi `"Không hoàn tác được. Thử lại."` nếu `restoreTransaction` lỗi.

### `UI-BUG-03` (Trung bình) — Token `bodyStrong` / `captionStrong` & gỡ toàn bộ `fontWeight: '600'` viết cứng
- **File:** `src/theme/typography.ts` + toàn bộ 25 vị trí ở mục 3.2 của `docs/design/ui-review-full-app.md` (7 màn hình, 13 component):
  - Screens (7): `CategoryFormScreen.tsx`, `DebtDetailScreen.tsx`, `DebtFormScreen.tsx`, `GoalDetailScreen.tsx`, `GoalFormScreen.tsx`, `HistoryScreen.tsx`, `RecurringFormScreen.tsx`, `SettingsScreen.tsx` *(8 file màn hình, 11 vị trí)*
  - Components (13): `CalendarSheet.tsx`, `CategoryBudgetRow.tsx`, `CategoryBudgetSheet.tsx`, `CategoryMergeDialog.tsx`, `DebtCard.tsx`, `FrequencyPicker.tsx`, `QuickCategoryChip.tsx`, `Snackbar.tsx`, `SplitCategoriesSheet.tsx`, `StatusChip.tsx`, `TagChip.tsx`, `TagPickerSheet.tsx` *(12 file component, 14 vị trí)*
- **Yêu cầu:**
  1. Bổ sung vào `src/theme/typography.ts` đúng theo `.agents/skills/design-system/SKILL.md:141-143`:
     ```ts
     bodyStrong: { fontFamily, fontSize: 14, fontWeight: '600', lineHeight: 20 },
     captionStrong: { fontFamily, fontSize: 12, fontWeight: '600', lineHeight: 16 },
     ```
  2. Thay toàn bộ 25 vị trí viết cứng `fontWeight: '600'` bằng `...typography.bodyStrong` (nếu là 14px) hoặc `...typography.captionStrong` (nếu là 12px).
- **AC3:** Quét regex `fontWeight\s*:` trong toàn bộ `src/screens/`, `src/components/`, `src/app/` cho kết quả **0 vị trí**.

### `UI-BUG-04` (Trung bình) — `adjustsFontSizeToFit` ở tâm `DonutChart`
- **File:** `src/components/DonutChart.tsx`
- **Yêu cầu:** Trên `<Text style={styles.value} numberOfLines={1}>` ở tâm vòng tròn, bổ sung `adjustsFontSizeToFit` và `minimumFontScale={0.75}`.
- **AC4:** `DonutChart` render tổng chi ở tâm với `numberOfLines={1}`, `adjustsFontSizeToFit`, `minimumFontScale={0.75}`.

### `UI-BUG-05` (Trung bình) — Đồng bộ danh mục tự tạo US23 vào `HistoryScreen`, `RecurringFormScreen` và `RecurringItem`
- **File:** `src/screens/HistoryScreen.tsx`, `src/screens/RecurringFormScreen.tsx`, `src/screens/RecurringListScreen.tsx`, `src/components/RecurringItem.tsx`
- **Yêu cầu:**
  1. **`HistoryScreen.tsx`:**
     - Danh mục cho bảng lọc (`Danh mục`): dùng danh sách từ `useCategoryList()` đã nạp ở dòng 225. Khi `categories` có dữ liệu, lọc các danh mục chưa ẩn (`!c.hidden`, gồm cả chi & thu, hoặc sắp xếp theo `sortOrder` từ DB); khi `categories === undefined` (lỗi đọc best-effort) rơi về `CATEGORIES` như cũ.
     - Nhãn đang lọc (`appliedLabels`): dò tên trong `categories ?? CATEGORIES` (bao gồm cả danh mục đã ẩn nếu đang được chọn) thay vì chỉ `CATEGORIES`.
     - Chú ý giữ nguyên cách đọc best-effort qua `useCategoryList()` để không làm gãy spy `FROM categories` của `us08-screen-qa-test.jsx`.
  2. **`RecurringFormScreen.tsx`:**
     - Gọi `useCategoryList()` và truyền `categories={categories}` vào `<QuickCategoryChip ... />` (khi `type === 'EXPENSE'`, `QuickCategoryChip` tự lọc danh mục chi chưa ẩn + hiện nút quản lý nếu cần; chú ý không truyền `onManage` nếu form định kỳ không mở quản lý danh mục, giữ giao diện gọn như hiện tại).
  3. **`RecurringListScreen.tsx` & `RecurringItem.tsx`:**
     - `RecurringListScreen` gọi `useCategoryList()` và truyền `categories={categories}` xuống từng `<RecurringItem rule={rule} categories={categories} ... />`.
     - `RecurringItemProps` thêm `categories?: readonly Category[]`.
     - `recurringTitle(rule, categories?)`: nếu có `note` không rỗng trả `note`; nếu là `EXPENSE` dùng `resolveCategoryMeta(rule.categoryId, categories).name` (khi `rule.categoryId` có giá trị); nếu là `INCOME` (không có danh mục) trả `'Khoản thu'`. (Giữ tương thích ngược chữ ký `recurringTitle(rule)` khi không truyền `categories`.)
     - `RecurringItem`: với `isExpense`, dùng `meta = resolveCategoryMeta(rule.categoryId, categories)` và `<Icon name={meta.iconKey} color={resolveCategoryColor(meta.colorKey)} />` — không rơi nhầm về icon ví màu xanh `"Khoản thu"` khi dùng danh mục tự tạo hoặc danh mục đã ẩn/đổi tên!
- **AC5:** Lọc lịch sử theo danh mục tự tạo US23 trả đúng giao dịch & hiện đúng tên trên thanh chip; tạo/sửa khoản chi định kỳ chọn được danh mục tự tạo và `RecurringItem` hiện đúng tên, icon, màu của danh mục đó.

### `UI-BUG-06` (Trung bình) — `TransactionItem` hiện icon & tên danh mục thu (US23 AC7) mà vẫn an toàn với khoản thu cũ (US07 RF2)
- **File:** `src/components/TransactionItem.tsx`
- **Yêu cầu:**
  - Khi `isExpense && !isSplit`: giữ nguyên `meta = resolveCategoryMeta(transaction.categoryId, categories)`.
  - Khi `!isExpense && !isSplit && transaction.categoryId !== null`:
    - Chỉ giải mã thành `meta` nếu `transaction.categoryId` **là một danh mục thu hợp lệ**:
      - Nếu có truyền `categories`: tìm `cat = categories.find((c) => c.id === transaction.categoryId && c.kind === 'INCOME')`; nếu khớp thì `meta = resolveCategoryMeta(cat.id, categories)`.
      - Nếu không truyền `categories`: chỉ nhận `transaction.categoryId === 'thu_nhap'` → `resolveCategoryMeta('thu_nhap')`.
    - Nếu khoản thu cũ bị lệch dữ liệu có `categoryId` là danh mục chi (ví dụ `'di_chuyen'` trong `us07-screen-qa-test.jsx` RF2) hoặc `categoryId === null`: `meta = undefined` → không hiện `iconBadge`, tiêu đề khi không có ghi chú vẫn là `'Khoản thu'`.
  - Khi `meta` tồn tại cho khoản thu: hiện `iconBadge` với `<Icon name={meta.iconKey} color={resolveCategoryColor(meta.colorKey)} />`, và nếu không có `note` thì `title = meta.name` (ví dụ `"Làm thêm"`, `"Gia đình"`, `"Thu nhập"`).
- **AC6:** Khoản thu gắn danh mục thu (như `"Làm thêm"`, `"Thu nhập"`) hiện đúng iconBadge, màu và tên danh mục trên `HomeScreen` / `HistoryScreen`; khoản thu không gắn danh mục (`null`) hoặc dữ liệu cũ lệch danh mục chi (`'di_chuyen'`) vẫn giữ `"Khoản thu"` không có `iconBadge` (pass `us07-screen-qa-test.jsx` RF2).

### `UI-BUG-07` (Trung bình) — Sửa câu báo lỗi tải dữ liệu trên `RecurringListScreen` & `RecurringFormScreen`
- **File:** `src/screens/RecurringListScreen.tsx`, `src/screens/RecurringFormScreen.tsx`
- **Yêu cầu:**
  - `RecurringListScreen.tsx`: đổi `LOAD_ERROR_TEXT` từ `'Chưa lưu được. Thử lại.'` thành `'Không tải được dữ liệu. Thử lại.'`.
  - `RecurringFormScreen.tsx`: tách riêng `LOAD_ERROR_TEXT = 'Không tải được dữ liệu. Thử lại.'` dùng cho `<EmptyState message={LOAD_ERROR_TEXT} ... />` khi đọc DB lỗi; giữ nguyên `SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.'` cho `Snackbar` khi lưu/xoá/tạm dừng lỗi.
- **AC7:** Khi tải SQLite lỗi trên cả 2 màn hình định kỳ, `EmptyState` hiển thị `'Không tải được dữ liệu. Thử lại.'` + nút `'Thử lại'`.

### `UI-BUG-08` (Thấp) — Cập nhật `helperText` màn Xoá toàn bộ dữ liệu khớp Q20
- **File:** `src/screens/DeleteAllDataScreen.tsx`, `docs/design/screens/DeleteAllDataScreen.md`
- **Yêu cầu:**
  - Đổi `helperText` tại `src/screens/DeleteAllDataScreen.tsx:102` từ `'Gõ chính xác, có dấu'` thành `'Gõ chữ in hoa XOÁ (hoặc XOA không dấu)'`.
  - Đồng bộ dòng 48 của `docs/design/screens/DeleteAllDataScreen.md` tương ứng.
- **AC8:** Ô xác nhận trên `DeleteAllDataScreen` hiện đúng `'Gõ chữ in hoa XOÁ (hoặc XOA không dấu)'`, vẫn chấp nhận cả `XOÁ` và `XOA` qua `isDeleteConfirmValid`.

### `UI-BUG-09` (Thấp) — Tinh chỉnh vùng cuộn `EditTransactionSheet`, ẩn nút phụ khi lỗi ở `ReportScreen`, `RecurringItem` 1 dòng & chuẩn bị Dark Mode
- **File:** `src/screens/EditTransactionSheet.tsx`, `src/screens/ReportScreen.tsx`, `src/components/RecurringItem.tsx`, `src/components/SegmentedControl.tsx`, `src/components/Snackbar.tsx`
- **Yêu cầu:**
  1. **`EditTransactionSheet.tsx`:** Di chuyển nút `"Xoá khoản này"` (`Pressable` với `styles.deleteButton`, giữ `marginTop: spacing.xl`, `minHeight: spacing.touch`, `accessibilityRole="button"`, `accessibilityLabel="Xoá khoản này"`) từ `footer` lên **cuối `ScrollView`** (ngay sau `TagPickerButton`) để giải phóng ~72px chiều cao cho vùng cuộn trên màn 360x800, chỉ ghim `"Lưu thay đổi"` và `NumericKeypad` ở `footer`.
  2. **`ReportScreen.tsx`:** Chỉ render nút `"Hạn mức danh mục"` (`styles.budgetLink`) khi `current !== null && current.status === 'ok'` (ẩn khi đang tải hoặc đang hiện `EmptyState` lỗi).
  3. **`RecurringItem.tsx:75`:** Đổi `numberOfLines={2}` thành `numberOfLines={1}` cho `styles.detail`.
  4. **`SegmentedControl.tsx:64` & `Snackbar.tsx:81`:** Đổi `colors.bgCard` sang `colors.onPrimary` cho màu chữ sáng trên nền đậm (`colors.primary` / `colors.textPrimary`), sẵn sàng cho Dark Mode (US26).
- **AC9:** Cả 4 tinh chỉnh đạt đủ, 0 mã hex cứng, 0 emoji, 0 regression.

---

## 3. Kế hoạch bàn giao & kiểm chứng

1. **`FE Builder`** (nhánh `feat/fe-ui-bugs-pre-demo`, worktree `C:/Users/nguye/orca/workspaces/vi-kheo-project/fix-fe-ui-bugs`):
   - Thực hiện toàn bộ code cho `UI-BUG-01..09` (chỉ sửa file thuộc `src/theme/`, `src/app/`, `src/hooks/`, `src/components/`, `src/screens/`; không sửa `__tests__/`, `src/storage/`, `src/logic/`, `package.json`).
   - Chạy `npm run typecheck` (0 lỗi) và kiểm tra grep 0 `fontWeight:` ngoài `src/theme/`, 0 mã hex cứng, 0 emoji.
   - Commit Conventional Commits kèm `Skill:` và `Agent: FE Builder` (chưa push, chưa mở PR).
2. **`Coordinator & PR Lead`**:
   - Cross-review toàn bộ diff của `FE Builder`.
   - Đồng bộ tài liệu `.agents/skills/design-system/SKILL.md` (thêm `home`, `report` → 20 icon), chạy `scripts/sync-skills.sh` để đồng bộ sang `.claude/skills/`, và cập nhật `docs/design/screens/DeleteAllDataScreen.md` (`UI-BUG-08`).
3. **`QA & Reviewer`** (nhánh `test/ui-bugs-pre-demo`):
   - Cập nhật 2 kỳ vọng câu chữ cũ (`__tests__/us09-screen-qa-test.jsx:247`, `__tests__/us20-screen-qa-test.jsx:401`).
   - Viết suite kiểm thử màn hình bằng **JSDOM (zero extra dep)** `__tests__/ui-bugs-pre-demo-qa-test.jsx` phủ toàn bộ `UI-BUG-01..09`.
   - Chạy `npm run typecheck`, `TZ=Asia/Ho_Chi_Minh npm run test` (100% PASS), quét 0 hex cứng / 0 emoji / 0 `fontWeight:` ngoài `src/theme/`, và kiểm chứng `EXPO_OFFLINE=1 npx expo export --platform android`.
4. **`Coordinator & PR Lead`**:
   - Tích hợp vào `fix/ui-bugs-pre-demo`, chạy full verification + `scripts/sync-skills.sh --check`, mở Pull Request về `main` để chủ sở hữu duyệt (KHÔNG tự merge).
