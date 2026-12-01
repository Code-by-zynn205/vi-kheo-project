# SPEC — US06: Sửa / xoá giao dịch (Hoàn tác 8 giây)

> **Branch mục tiêu:** `feature/US06-edit-delete-transaction` (tách từ `main` @ `058a61a`)  
> **Sprint:** Sprint 3 · **Story Point:** 3 · **Ưu tiên:** Should  
> **Phụ trách:** `Coordinator & PR Lead` (SPEC & PR) · `BE & Ops Builder` (Storage/Logic/Utils) · `FE Builder` (UI/Router/Home Undo) · `QA & Reviewer` (Cross-review & Automated QA)  
> **Tài liệu nguồn:**
> - `docs/requirements/US06-edit-delete-transaction.md` (AC1–AC11, BR-11, BR-90, Q6/Q7/Q15)
> - `docs/design/screens/EditTransactionSheet.md` (bố cục, trạng thái, chữ giao diện mục 1–4)
> - `docs/design/design-system.md` (mục 4.2, 4.3, 6)
> - `docs/plans/2026-11-26-US06-edit-delete-transaction.md` & `docs/plans/specs/2026-11-26-US06-edit-delete-transaction-design.md`

---

## 1. Mục tiêu & Phạm vi

Cho phép người dùng chạm vào một giao dịch trong danh sách trên `HomeScreen` để mở `EditTransactionSheet` (`/edit/[id]`, `presentation: 'modal'`):
- **Sửa** số tiền, danh mục (chỉ với khoản chi) và ghi chú; **không cho đổi ngày, không cho đổi Chi <-> Thu** (BR-11, Q7).
- **Xoá mềm** (`deleted_at` trong SQLite, BR-90, Q6) **không cần hộp xác nhận** (Q15), đóng sheet ngay và hiện `Snackbar` `"Đã xoá khoản <số tiền>"` kèm nút `"Hoàn tác"` trong **8 giây** ở `HomeScreen`.
- Mọi con số ngân sách / hạn mức hôm nay (`TC16`) đều tính lại ngay sau khi sửa, xoá hoặc hoàn tác; lịch nhắc buổi tối (`syncReminders()`, US05) tự đồng bộ lại sau khi xoá hoặc hoàn tác (sửa không đổi ngày hay trạng thái xoá mềm theo BR-11).

### Ngoài phạm vi (CẤM thêm)
- Không có công tắc `Chi | Thu`, không có bộ chọn ngày.
- Không có hộp xác nhận trước khi xoá (chỉ dùng Hoàn tác 8 giây theo Q15).
- Không có thùng rác "Đã xoá gần đây", không xoá nhiều khoản cùng lúc.
- Không làm dọn cứng bản ghi xoá mềm sau 30 ngày (`BR-91` thuộc `US21` Sprint 4).
- Không làm `HistoryScreen` (`US08` Sprint 4 sẽ tái sử dụng `EditTransactionSheet`).

---

## 2. Owned Paths (Ranh giới sở hữu file)

| Bot | Nhánh | Owned Paths |
| :--- | :--- | :--- |
| `BE & Ops Builder` | `feat/be-us06` | `src/storage/transactions.ts`, `src/logic/editForm.ts` (mới), `src/utils/date.ts`, `__tests__/storage-editDelete-test.ts` (mới), `__tests__/tc16-test.ts` (mới), `__tests__/editForm-test.ts` (mới), `__tests__/date-test.ts` |
| `FE Builder` | `feat/fe-us06` | `src/screens/EditTransactionSheet.tsx` (mới), `src/app/edit/[id].tsx` (mới), `src/app/_layout.tsx`, `src/screens/HomeScreen.tsx`, `src/components/TransactionItem.tsx` (nếu cần tinh chỉnh phản hồi bấm) |
| `QA & Reviewer` | `test/us06` | `__tests__/us06-screen-qa-test.jsx` (mới), và cập nhật mock ở các file `__tests__/*.jsx` cũ nếu cần |

**Cấm:** Không chỉnh sửa `src/theme/**`, `package.json`, `app.json`, hoặc `src/reminder/**`. Không thêm thư viện mới.

---

## 3. Hợp đồng kỹ thuật chi tiết

### 3.1 BE & Ops Contracts (`feat/be-us06`)

#### A. `src/storage/transactions.ts`
Bổ sung 4 hàm (giữ nguyên toàn bộ hàm cũ `saveTransaction`, `listEntryDates`, `countAllTransactions`, `listTransactions`):

```ts
export async function getTransaction(id: string): Promise<Transaction | null>;
export async function updateTransaction(t: Transaction, now?: Date): Promise<void>;
export async function deleteTransaction(id: string, now?: Date): Promise<void>;
export async function restoreTransaction(id: string, now?: Date): Promise<void>;
```

**Yêu cầu cụ thể:**
1. **`getTransaction(id)`:**
   - Truy vấn `SELECT id, type, amount, category_id, note, date, created_at, updated_at, deleted_at FROM transactions WHERE id = ?` (KHÔNG lọc `deleted_at IS NULL`, để caller/test kiểm tra được `deletedAt` sau xoá mềm và `EditTransactionSheet` nhận biết khoản đã bị xoá theo Review Focus #3).
   - Map `row.note === null` → bỏ trường `note` (đồng nhất với `listTransactions`).
2. **`updateTransaction(t, now = new Date())`:**
   - Kiểm tra `Number.isInteger(t.amount)` (nếu không phải số nguyên thì ném `RangeError('Số tiền phải là số nguyên VND.')`).
   - Chuẩn hoá ghi chú giống `createTransaction`: `const normalizedNote = clampNote(t.note?.trim() ?? '').trimEnd() || null`.
   - Cập nhật `updated_at = now.toISOString()`.
   - Câu lệnh SQL **CHỈ** được ghi `amount`, `category_id`, `note`, `updated_at` trên bản ghi chưa xoá (`WHERE id = ? AND deleted_at IS NULL`), **TUYỆT ĐỐI KHÔNG** thay đổi `type`, `date`, `created_at` dù đối tượng `t` truyền vào có `type`/`date` khác (BR-11, Q7):
     ```sql
     UPDATE transactions
     SET amount = ?,
         category_id = CASE WHEN type = 'INCOME' THEN NULL ELSE ? END,
         note = ?,
         updated_at = ?
     WHERE id = ? AND deleted_at IS NULL
     ```
3. **`deleteTransaction(id, now = new Date())`:**
   - Xoá mềm bản ghi chưa xoá (`deleted_at = nowIso`, `updated_at = nowIso`, `WHERE id = ? AND deleted_at IS NULL`).
   - Gọi lại lần 2 trên bản ghi đã xoá là no-op (không ghi đè `deleted_at` cũ).
   - Bản ghi vẫn tồn tại trong DB với số tiền hiện tại (Review Focus #2), không xuất hiện trong `listTransactions` và `listEntryDates`.
4. **`restoreTransaction(id, now = new Date())`:**
   - Khôi phục bản ghi đã xoá mềm (`deleted_at = NULL`, `updated_at = nowIso`, `WHERE id = ? AND deleted_at IS NOT NULL`).
   - Giữ nguyên `created_at` và `rowid` để khi `listTransactions` sắp xếp `ORDER BY created_at DESC, rowid DESC`, khoản khôi phục quay lại đúng vị trí ban đầu kể cả sau khi đã thêm khoản mới (Review Focus #1).

#### B. `src/logic/editForm.ts` (mới)
```ts
import type { Transaction } from '@/types';

export type EditableTransactionFields = Pick<Transaction, 'amount' | 'categoryId' | 'note'>;

export function isEdited(
  original: EditableTransactionFields,
  draft: EditableTransactionFields,
): boolean;
```
- Chuẩn hoá ghi chú trước khi so sánh bằng `clampNote((note ?? '').trim()).trimEnd()` (hoặc `(note ?? '').trim()`).
- Giống hệt → `false`.
- Đổi `amount`, `categoryId`, hoặc `note` sau trim → `true`.
- Đổi rồi đổi lại về giá trị gốc → `false` (Review Focus #5).
- `'cơm '` so với `'cơm'`, hoặc `undefined` so với `''` / `'   '` → `false`.

#### C. `src/utils/date.ts`
Thêm hàm thuần định dạng dòng thời gian chỉ đọc trên `EditTransactionSheet` (`AC1`, `EditTransactionSheet.md` mục 4):
```ts
/** "Ghi lúc 12:05, Thứ Sáu 20/11" — giờ phút theo giờ địa phương của createdAt, thứ + dd/mm theo date. */
export function formatRecordedAt(createdAt: string, date?: string): string;
```
- Định dạng chính xác: `"Ghi lúc <HH:mm>, <Thứ> <dd/mm>"` (dấu phẩy sau `<HH:mm>`, **không** có dấu phẩy giữa `<Thứ>` và `<dd/mm>`). Ví dụ: `createdAt = '2026-11-20T12:05:00+07:00'`, `date = '2026-11-20'` → `"Ghi lúc 12:05, Thứ Sáu 20/11"`.

#### D. Bộ test BE bắt buộc
1. `__tests__/storage-editDelete-test.ts`:
   - Sửa 30.000 → 35.000: `amount` mới, `updatedAt` mới, `type` & `date` & `createdAt` giữ nguyên dù `t` truyền vào có `type`/`date` khác (BR-11); khoản `INCOME` giữ `categoryId = null`; lỗi khi `amount` không nguyên / `<= 0` / `> 99999999`.
   - Xoá mềm: `listTransactions` & `listEntryDates` không còn; `getTransaction` vẫn trả với `deletedAt !== null`.
   - Hoàn tác: `deletedAt === null`; thêm một khoản mới sau khi xoá rồi mới hoàn tác → khoản cũ quay lại **đúng vị trí theo `createdAt`**, không nhảy lên đầu (Review Focus #1).
   - Review Focus #2: sửa khoản 30.000 → 35.000 rồi xoá → `getTransaction` giữ `amount = 35000` và `deletedAt !== null`.
   - AC9: sửa khoản chi của tháng 10 (`2026-10-15`) chỉ thay đổi tổng tháng 10; `computeDailyAllowance` của ngày tháng 11 (`2026-11-16`) không đổi.
2. `__tests__/tc16-test.ts`:
   - `TC16` (AC5, EC-04): Ngày `2026-11-16`, ngân sách tháng `2026-11` là `2.500.000đ`, chi từ `01/11` đến `15/11` tổng `1.300.000đ` (gồm khoản hôm qua `2026-11-15` là `50.000đ`) → trước khi xoá `dayLimit = 80.000đ`; sau `deleteTransaction` khoản hôm qua → `computeDailyAllowance(...).dayLimit = 83.000đ` (và `computeDayLimit(...).dayLimit = 83.000đ`); sau `restoreTransaction` → `dayLimit` trở về `80.000đ`.
3. `__tests__/editForm-test.ts`:
   - Giống hệt, đổi số, đổi danh mục, đổi ghi chú, đổi rồi hoàn về gốc (Review Focus #5), `'cơm '` vs `'cơm'`, `undefined` vs `''` / `'   '`.
4. `__tests__/date-test.ts`:
   - Thêm unit test cho `formatRecordedAt` (ví dụ `2026-11-20T12:05:00+07:00` → `"Ghi lúc 12:05, Thứ Sáu 20/11"`, cả `Chủ Nhật` và giờ/phút 1 chữ số `09:05`).

---

### 3.2 FE Contracts (`feat/fe-us06`)

#### A. `src/app/edit/[id].tsx` & `src/app/_layout.tsx`
- Tạo route `src/app/edit/[id].tsx` export default `EditTransactionSheet`.
- Đăng ký trong `src/app/_layout.tsx`:
  ```tsx
  <Stack.Screen name="edit/[id]" options={{ presentation: 'modal' }} />
  ```

#### B. `src/screens/EditTransactionSheet.tsx` (mới)
Dùng lại bố cục và component của `AddExpenseScreen` (`TopBar`, `AmountInput`, `QuickCategoryChip`, `NoteInput`, `Button`, `NumericKeypad`, `ConfirmDialog`, `Snackbar`, `EmptyState`), với các quy tắc sau:
1. **Tải giao dịch theo `id` (`useLocalSearchParams<{ id?: string }>()`)**:
   - Gọi `getTransaction(id)`.
   - Nếu `!id` hoặc `!tx` hoặc `tx.deletedAt !== null` (Review Focus #3 — bấm nhanh hai lần vào khoản đã xoá): đóng màn ngay (`router.back()`), không ném lỗi, không hiện trạng thái lỗi.
   - Nếu đọc SQLite lỗi: hiện `EmptyState` (`"Không tải được giao dịch."`, nút `"Thử lại"` gọi tải lại) + `TopBar` có nút đóng `X`.
2. **Tiêu đề & Dòng thông tin chỉ đọc (`AC1`, `AC3`, `AC11`):**
   - Tiêu đề `TopBar`: `"Sửa khoản chi"` nếu `tx.type === 'EXPENSE'`, `"Sửa khoản thu"` nếu `tx.type === 'INCOME'`; nút `X` đóng bên phải.
   - Ngay dưới `TopBar`: dòng văn bản chỉ đọc `formatRecordedAt(tx.createdAt, tx.date)` (kiểu `typography.caption`, màu `colors.textSecondary`, ví dụ `"Ghi lúc 12:05, Thứ Sáu 20/11"`).
   - **KHÔNG** render `SegmentedControl` (`Chi | Thu`), **KHÔNG** render chọn ngày (`AC3`).
   - Lưới `QuickCategoryChip` **CHỈ** render khi `tx.type === 'EXPENSE'`; ẩn hoàn toàn với khoản thu (`AC11`).
3. **Kiểm tra hợp lệ & Trạng thái nút (`AC1`, `AC2`, `AC4`, Review Focus #5):**
   - Điền sẵn `amount = tx.amount`, `categoryId = tx.categoryId ?? DEFAULT_EXPENSE_CATEGORY`, `note = tx.note ?? ''`.
   - `dirty = isEdited(original, { amount, categoryId: isExpense ? categoryId : null, note })`.
   - Quy tắc nhập số tiền & ghi chú giống hệt `AddExpenseScreen` (`AC4`): vượt `99.999.999` hiện lỗi 3 giây (`AMOUNT_ERROR_TEXT`), ghi chú tối đa 100 ký tự, `amount === 0` vô hiệu nút lưu.
   - Nút chính `"Lưu thay đổi"`: `disabled={!dirty || !canSaveAmount(amount) || busy}`.
4. **Nút `"Xoá khoản này"` (`AC6`, `EditTransactionSheet.md` mục 1):**
   - Đặt ngay dưới nút chính, cách nút chính `marginTop >= spacing.xl` (24px) để khó bấm nhầm.
   - Dạng nút chữ (`Pressable`, `minHeight: spacing.touch` = 48px), chữ màu `colors.dangerText`, không viền/nền nặng, `accessibilityRole="button"`, `disabled={busy}`.
   - **KHÔNG** mở hộp xác nhận khi bấm (`AC6`, Q15).
5. **Xử lý Lưu thay đổi (`AC2`):**
   - Khoá đồng bộ bằng `busyRef` chống bấm đúp.
   - Gọi `await updateTransaction({ ...tx, amount, categoryId: isExpense ? categoryId : null, note })`.
   - Nếu lỗi: mở khoá `busyRef`, giữ nguyên dữ liệu đang sửa, hiện `Snackbar` `"Chưa lưu được. Thử lại."`.
   - Thành công: tắt `usePreventRemove` (`disablePrevention()`), điều hướng `router.dismissTo({ pathname: '/', params: { edited: '1' } })`.
6. **Xử lý Xoá khoản (`AC6`, Review Focus #4):**
   - Khoá đồng bộ bằng `busyRef` chống bấm đúp.
   - Gọi `await deleteTransaction(tx.id)`.
   - Nếu lỗi: mở khoá `busyRef`, giữ nguyên màn hình, hiện `Snackbar` `"Chưa xoá được. Thử lại."`.
   - Thành công:
     - Gọi `syncReminders()` best-effort (`try { await syncReminders(); } catch {}`) để hẹn lại nhắc tối 21:00 nếu vừa xoá khoản duy nhất hôm nay (Review Focus #4).
     - Tắt `usePreventRemove` (`disablePrevention()`), điều hướng `router.dismissTo({ pathname: '/', params: { deletedId: tx.id, deletedAmount: String(tx.amount) } })`.
7. **Xác nhận bỏ thay đổi khi đóng (`AC10`):**
   - Dùng `usePreventRemove(!leaving && (dirty || busy), ...)` + `useSwipeDownToClose` giống `AddExpenseScreen`:
     - Khi `!dirty`: bấm `X`, Back, hoặc vuốt xuống đóng ngay không hỏi.
     - Khi `dirty`: mở `ConfirmDialog` với `title="Bỏ thay đổi?"`, `confirmLabel="Bỏ"`, `cancelLabel="Tiếp tục sửa"`, `confirmVariant="dangerText"`.

#### C. `src/screens/HomeScreen.tsx` & `src/components/TransactionItem.tsx`
1. Trong `HomeScreen.tsx`:
   - Truyền `onPress={() => router.push({ pathname: '/edit/[id]', params: { id: item.id } })}` vào `<TransactionItem transaction={item} onPress={...} />`.
   - Quản lý thống nhất trạng thái `Snackbar` (1 thanh duy nhất tại một thời điểm) cho 4 nguồn param từ route:
     - `inviteReminder === '1'` (US05 — giữ nguyên hành vi cũ)
     - `saved === '1'` (US01/US07 — giữ nguyên hành vi cũ)
     - `budgetSaved === '1'` (US02 — giữ nguyên hành vi cũ)
     - `edited === '1'` (US06 AC2): hiện `Snackbar` `"Đã lưu thay đổi"`, xoá param `edited: undefined`.
     - `deletedId` & `deletedAmount` (US06 AC6–AC8):
       - Xoá ngay params `deletedId: undefined, deletedAmount: undefined`.
       - Hiện `Snackbar` trong 8 giây (`SNACKBAR_DURATION_MS = 8000`) với:
         - `message={`Đã xoá khoản ${formatMoney(Number(deletedAmount))}`}` (ví dụ `"Đã xoá khoản 30.000đ"`)
         - `actionLabel="Hoàn tác"`
         - `onAction`: khoá ref chống bấm đúp → `await restoreTransaction(id)` → best-effort `try { await syncReminders(); } catch {}` (Review Focus #4) → `data.reload()`. Nếu `restoreTransaction` lỗi → hiện `Snackbar` `"Không hoàn tác được. Thử lại."`.
       - Sau 8 giây `Snackbar` tự ẩn (`onDismiss`), không còn hoàn tác được (`AC8`).
2. `TransactionItem.tsx`: đã hỗ trợ `onPress?: () => void`, `minHeight: 64`, `accessibilityRole={onPress ? 'button' : undefined}`. Có thể giữ nguyên hoặc thêm hiệu ứng `opacity` nhẹ khi `pressed` (không dùng màu hex cứng).

---

## 4. Review Focus (Bắt buộc kiểm chứng bởi BE, FE và QA)

1. **Review Focus #1 (Vị trí hoàn tác):** Sau khi xoá khoản A, ghi thêm khoản B, rồi bấm "Hoàn tác" khoản A → khoản A quay lại đúng vị trí theo `createdAt` (nằm dưới khoản B), không nhảy lên đầu danh sách.
2. **Review Focus #2 (Sửa rồi xoá):** Sửa khoản 30.000 → 35.000 và lưu, sau đó mở lại và xoá chính khoản đó → bản ghi xoá mềm lưu `amount = 35000` và `Snackbar` hiện `"Đã xoá khoản 35.000đ"`.
3. **Review Focus #3 (Mở khoản đã xoá):** Mở `/edit/<id>` của `id` không tồn tại hoặc đã có `deletedAt !== null` → đóng màn ngay, không lỗi.
4. **Review Focus #4 (Đồng bộ lịch nhắc US05):** Xoá khoản duy nhất hôm nay → gọi `syncReminders()` (hẹn lại nhắc hôm nay 21:00); bấm "Hoàn tác" → gọi `syncReminders()` (bỏ nhắc hôm nay). Cả hai đều best-effort, không làm hỏng luồng xoá/hoàn tác nếu scheduler lỗi.
5. **Review Focus #5 (Hoàn nguyên bản nháp):** Sửa số tiền 30.000 → 35.000 (`Lưu thay đổi` bật) → sửa lại thành 30.000 → `Lưu thay đổi` vô hiệu trở lại và bấm `X` đóng ngay không hỏi "Bỏ thay đổi?".

---

## 5. Ma trận Tiêu chí Chấp nhận (AC1–AC11)

| AC | Mô tả ngắn | Lớp kiểm chứng |
| :--- | :--- | :--- |
| AC1 | Mở khoản chi 30.000đ lúc 12:05 Thứ Sáu 20/11 → "Sửa khoản chi", "Ghi lúc 12:05, Thứ Sáu 20/11", điền sẵn, "Lưu thay đổi" vô hiệu | BE (`date-test`, `editForm-test`) + QA (`us06-screen-qa-test`) |
| AC2 | Đổi 30.000 → 35.000, lưu → Snackbar "Đã lưu thay đổi", danh sách −35.000đ, hạn mức giảm 5.000đ, `updatedAt` mới | BE (`storage-editDelete`) + QA (`us06-screen-qa-test`) |
| AC3 | Không có công tắc `Chi | Thu`, không có chọn ngày; `updateTransaction` giữ nguyên `type`, `date` | BE (`storage-editDelete`) + QA (`us06-screen-qa-test`) |
| AC4 | Validate số tiền = 0 / > 99.999.999 (lỗi 3 giây) / ghi chú > 100 ký tự | QA (`us06-screen-qa-test`) |
| AC5 | TC16: ngày 16/11 (TC3), xoá khoản chi hôm qua 50.000đ → hạn mức hôm nay = 83.000đ | BE (`tc16-test`) |
| AC6 | Bấm "Xoá khoản này": không hộp xác nhận, đóng sheet, khoản biến mất, Snackbar "Đã xoá khoản 30.000đ" + "Hoàn tác" 8 giây, bản ghi có `deletedAt` | BE (`storage-editDelete`) + QA (`us06-screen-qa-test`) |
| AC7 | Bấm "Hoàn tác" trong 8 giây → khoản hiện lại đúng vị trí cũ, con số tính lại, `deletedAt` rỗng | BE (`storage-editDelete`) + QA (`us06-screen-qa-test`) |
| AC8 | Chờ quá 8 giây (9 giây) → Snackbar tự ẩn, không còn nút "Hoàn tác" | QA (`us06-screen-qa-test`) |
| AC9 | Sửa khoản chi tháng 10 → chỉ số liệu tháng 10 đổi, hạn mức hôm nay tháng 11 không đổi | BE (`storage-editDelete`) |
| AC10 | Đã sửa chưa lưu, bấm `X` → `ConfirmDialog` "Bỏ thay đổi?" với "Bỏ" / "Tiếp tục sửa" | QA (`us06-screen-qa-test`) |
| AC11 | Bấm khoản thu +1.200.000đ → "Sửa khoản thu", không hiện lưới danh mục | QA (`us06-screen-qa-test`) |

---

## 6. Cổng kiểm chứng chung
1. `npm run typecheck` — 0 lỗi
2. `TZ=Asia/Ho_Chi_Minh npm run test` — 100% suite & test PASS
3. `grep -rnE "#[0-9A-Fa-f]{6}" src/screens src/components` — 0 kết quả
4. Git Bash: `scripts/sync-skills.sh --check` — 30/30 skill đồng bộ
5. `EXPO_OFFLINE=1 npx expo export --platform android --output-dir dist` — thành công
