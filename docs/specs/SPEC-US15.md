# SPEC-US15 — US15: Chia tiền nhóm phòng trọ & gợi ý thanh toán (M12)

- **Feature branch:** `feature/US15-split-group-expenses` (tách từ `main` @ `ebb5feb`)
- **Story Points:** 5 SP (kéo sớm từ Sprint 8a — R2.3 · Luồng song song 3/3 Đợt #3)
- **Nguồn:** `docs/requirements/US15-split-group-expenses.md`, `docs/design/screens/SplitGroupListScreen.md`, `docs/requirements/data-analysis.md` (E16, E17, E18, BR-80–BR-84, EC-19, Q11, `ERR_SPLIT_SUM_MISMATCH`)

---

## 1. Phân chia Owned Paths (bắt buộc tuân thủ — 0 xung đột file UI với `US11` & `US22`)

| Bot | Nhánh | Owned Paths |
| :--- | :--- | :--- |
| **BE & Ops Builder** | `feat/be-us15` (tách từ `feature/US15-split-group-expenses`) | `src/types.ts`, `src/storage/migrations.ts`, `src/storage/splitGroups.ts` (mới), `src/storage/reset.ts`, `src/storage/backup.ts`, `src/logic/splitGroup.ts` (mới), `src/logic/backup.ts`, `__tests__/splitGroup-test.ts` (mới), `__tests__/storage-splitGroups-test.ts` (mới), `__tests__/migrations-test.ts`, `__tests__/storage-reset-test.ts`, `__tests__/storage-backup-test.ts` |
| **FE Builder** | `feat/fe-us15` (tách từ `feat/be-us15`) | `src/components/MemberAvatar.tsx` (mới), `src/components/BalanceRow.tsx` (mới), `src/components/SharedExpenseSheet.tsx` (mới), `src/components/SettlementSheet.tsx` (mới), `src/screens/SplitGroupListScreen.tsx` (mới), `src/screens/SplitGroupFormScreen.tsx` (mới), `src/screens/SplitGroupDetailScreen.tsx` (mới), `src/screens/SettleUpScreen.tsx` (mới), `src/screens/SettingsScreen.tsx`, `src/app/groups/index.tsx` (mới), `src/app/groups/form.tsx` (mới), `src/app/groups/[id].tsx` (mới), `src/app/groups/settle.tsx` (mới), `src/app/_layout.tsx` |
| **QA & Reviewer** | `test/us15` (tách từ `feat/fe-us15`) | `__tests__/us15-screen-qa-test.jsx` (mới), giữ nguyên 100% test cũ (`us19` & `us20` không được vỡ!) |

> **Lưu ý song song cực kỳ quan trọng:**
> - `US15` KHÔNG đụng `HomeScreen`, `BudgetScreen`, `AddExpenseScreen`, `EditTransactionSheet`, `ReportScreen`, `HistoryScreen`, `useTodayTransactions`, `useBudgetForm`!
> - Trên `SettingsScreen.tsx`: đặt `"Chia tiền nhóm"` vào **mục riêng `"Tiện ích mở rộng"`** nằm giữa `"Về dữ liệu"` và `"Khác"` — **KHÔNG chạm vào thẻ `"Khác"` (giữ đúng 5 dòng để `us19-screen-qa-test.jsx` & `us20-screen-qa-test.jsx` giữ nguyên 100% PASS!)**.

---

## 2. Hợp đồng dữ liệu & Migration v6 (`src/types.ts`, `src/storage/migrations.ts`)

### 2.1 Kiểu dữ liệu (`src/types.ts`)
- Mở rộng `TransactionSource`: `'MANUAL' | 'RECURRING' | 'SPLIT'`
- Thêm kiểu mới:
  ```ts
  export type SplitGroupStatus = 'ACTIVE' | 'ARCHIVED';
  export type SplitMethod = 'EQUAL' | 'EXACT' | 'PERCENT';

  export interface SplitGroup {
    id: string;
    name: string; // 1..40 ký tự
    status: SplitGroupStatus;
    createdAt: string;
    updatedAt: string;
  }

  export interface SplitMember {
    id: string;
    groupId: string;
    displayName: string; // 1..30 ký tự (chỉ tên gọi, không thu SĐT/email)
    isMe: boolean; // đúng 1 thành viên isMe = true trong mỗi nhóm
    createdAt: string;
  }

  export interface SplitExpense {
    id: string;
    groupId: string;
    payerMemberId: string;
    amount: number; // số nguyên VND 1..99_999_999
    note?: string; // <= 100 ký tự
    categoryId: CategoryId; // mặc định 'khac' hoặc danh mục chọn để ghi phần của mình
    splitMethod: SplitMethod;
    date: string; // YYYY-MM-DD
    myTransactionId: string | null; // BR-84: id giao dịch cá nhân chỉ chứa phần của mình (nếu bật)
    createdAt: string;
    deletedAt: string | null;
  }

  export interface SplitShare {
    id: string;
    expenseId: string;
    memberId: string;
    shareAmount: number; // số nguyên VND >= 0; tổng các share = expense.amount
    percent?: number | null; // dùng khi splitMethod === 'PERCENT'
  }

  export interface Settlement {
    id: string;
    groupId: string;
    fromMemberId: string;
    toMemberId: string;
    amount: number; // số nguyên VND > 0
    date: string; // YYYY-MM-DD
    note?: string;
    createdAt: string;
    deletedAt: string | null;
  }
  ```

### 2.2 SQLite Migration v5 → v6 (`CURRENT_SCHEMA_VERSION = 6` trên nhánh `US15`)
```sql
CREATE TABLE IF NOT EXISTS split_groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS split_members (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL,
  display_name TEXT NOT NULL CHECK (length(display_name) BETWEEN 1 AND 30),
  is_me INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS split_expenses (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL,
  payer_member_id TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999),
  note TEXT CHECK (note IS NULL OR length(note) <= 100),
  category_id TEXT NOT NULL DEFAULT 'khac',
  split_method TEXT NOT NULL CHECK (split_method IN ('EQUAL', 'EXACT', 'PERCENT')),
  date TEXT NOT NULL,
  my_transaction_id TEXT,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS split_shares (
  id TEXT PRIMARY KEY,
  expense_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  share_amount INTEGER NOT NULL CHECK (share_amount >= 0),
  percent REAL
);

CREATE TABLE IF NOT EXISTS settlements (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL,
  from_member_id TEXT NOT NULL,
  to_member_id TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 99999999),
  date TEXT NOT NULL,
  note TEXT CHECK (note IS NULL OR length(note) <= 100),
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_split_members_group ON split_members(group_id);
CREATE INDEX IF NOT EXISTS idx_split_expenses_group ON split_expenses(group_id, date);
CREATE INDEX IF NOT EXISTS idx_split_shares_expense ON split_shares(expense_id);
CREATE INDEX IF NOT EXISTS idx_settlements_group ON settlements(group_id, date);
PRAGMA user_version = 6;
```
- `src/storage/reset.ts`: `deleteAllData()` xoá thêm 5 bảng (`settlements`, `split_shares`, `split_expenses`, `split_members`, `split_groups`) trong cùng `withTransactionAsync`.
- `src/logic/backup.ts` & `src/storage/backup.ts`:
  - Hỗ trợ tuỳ chọn `splitGroups`, `splitMembers`, `splitExpenses`, `splitShares`, `settlements` (chỉ xuất khi có dữ liệu để checksum/file `<= v5` không đổi; mọi test US10/US24 giữ 100% PASS!).

---

## 3. Hợp đồng Logic thuần & Storage (BE & Ops Builder)

### 3.1 `src/logic/splitGroup.ts` (100% hàm thuần, không đọc DB / giờ máy)
- Hằng số: `MIN_GROUP_MEMBERS = 2`, `MAX_GROUP_MEMBERS = 20`.
- `computeEqualShares(totalAmount: number, participantIds: readonly string[], payerMemberId: string): { memberId: string; shareAmount: number }[]`
  - **BR-80 / EC-19 (AC2):** mỗi người = `Math.floor(Math.floor(totalAmount / n) / 1000) * 1000` (nếu `totalAmount < n * 1000` thì `Math.floor(totalAmount / n)`), phần dư `totalAmount - base * n` cộng vào **người trả (`payerMemberId`)** nếu người trả nằm trong `participantIds` (ngược lại cộng cho người đầu tiên trong `participantIds`).
  - Ví dụ **EC-19:** `100_000 ÷ 3` (Minh trả): 2 bạn mỗi người `33_000`, Minh `34_000`; tổng `= 100_000`.
- `computePercentShares(totalAmount: number, entries: readonly { memberId: string; percent: number }[], payerMemberId: string): { ok: true; shares: { memberId: string; shareAmount: number; percent: number }[] } | { ok: false; code: 'ERR_SPLIT_SUM_MISMATCH'; message: string }`
  - **BR-81 (AC3):** tổng `percent` phải bằng `100` (sai số chấp nhận `<= 0.01`, mỗi phần `>= 0`). Làm tròn xuống `1.000đ` từng phần (nếu `totalAmount >= 1000`), cộng phần dư cho người trả (`payerMemberId` nếu có trong danh sách, ngược lại phần tử đầu tiên) để tổng tuyệt đối `=== totalAmount`.
- `validateExactShares(totalAmount: number, entries: readonly { memberId: string; shareAmount: number }[]): { ok: true } | { ok: false; code: 'ERR_SPLIT_SUM_MISMATCH'; message: string }`
  - **BR-81 (AC3):** mọi `shareAmount` nguyên `>= 0`, tổng `=== totalAmount`; lệch báo `ERR_SPLIT_SUM_MISMATCH`.
- `export interface MemberBalance { memberId: string; displayName: string; isMe: boolean; balance: number; }`
- `computeMemberBalances(members: readonly SplitMember[], expenses: readonly SplitExpense[], shares: readonly SplitShare[], settlements: readonly Settlement[]): MemberBalance[]`
  - **BR-82 (AC5, AC6):** chỉ tính `expenses` và `settlements` có `deletedAt === null`.
  - Với mỗi khoản chung: `payer` `+expense.amount`; mỗi `share` của khoản đó: `share.memberId` `−share.shareAmount`.
  - Với mỗi `settlement` (`fromMemberId` trả `toMemberId` `amount`): `fromMemberId` `+amount` (bớt nợ), `toMemberId` `−amount` (đã nhận lại tiền).
  - Bất biến: tổng `balance` mọi thành viên **luôn = 0**.
- `export interface SettlementSuggestion { fromMemberId: string; fromName: string; toMemberId: string; toName: string; amount: number; }`
- `suggestSettlements(balances: readonly MemberBalance[]): SettlementSuggestion[]`
  - **BR-83 (AC5):** thuật toán tham lam ghép cặp người âm lớn nhất (con nợ lớn nhất) với người dương lớn nhất (chủ nợ lớn nhất) → tối thiểu số lượt chuyển (`<= N - 1`), ổn định thứ tự theo `memberId` khi bằng tiền.

### 3.2 `src/storage/splitGroups.ts`
- Dùng lazy `require('expo-crypto')` (không kéo native module vào test cũ).
- `export class SplitGroupError extends Error { constructor(public readonly code: 'ERR_GROUP_INVALID' | 'ERR_GROUP_NOT_FOUND' | 'ERR_SPLIT_SUM_MISMATCH' | 'ERR_SETTLEMENT_INVALID', message?: string) ... }`
- `createSplitGroup(input: { name: string; members: readonly { displayName: string; isMe: boolean }[] }, now?, newId?): Promise<{ group: SplitGroup; members: SplitMember[] }>`:
  - **AC1:** kiểm tên 1–40, số thành viên `2..20`, có **đúng 1** thành viên `isMe === true`, tên thành viên 1–30. Ghi nguyên tử trong `withTransactionAsync`.
- `listSplitGroups()` (kèm thành viên + số dư của mình hoặc `getSplitGroupDetail(groupId)`), `setSplitGroupStatus(groupId, status, now?)`.
- `addSharedExpense(input: { groupId: string; payerMemberId: string; amount: number; note?: string; categoryId?: CategoryId; splitMethod: SplitMethod; date: string; shares: readonly { memberId: string; shareAmount: number; percent?: number | null }[]; recordMyExpense: boolean }, now?, newId?): Promise<{ expense: SplitExpense; shares: SplitShare[]; myTransaction: Transaction | null }>`:
  - Nguyên tử trong `withTransactionAsync` (**AC4, BR-84**):
    - Kiểm `validateExactShares(amount, shares)` → lỗi ném `SplitGroupError('ERR_SPLIT_SUM_MISMATCH', ...)`.
    - Nếu `recordMyExpense === true` và tìm thấy `myShare` (`member.isMe === true`) có `shareAmount > 0`: tạo đúng 1 `Transaction` cá nhân với `amount = myShare.shareAmount` (`type = 'EXPENSE'`, `categoryId = input.categoryId ?? 'khac'`, `source = 'SPLIT'`, `note = input.note ?? group.name`, `date = input.date`) qua `saveTransaction` — **KHÔNG** bao giờ ghi phần trả hộ bạn vào `transactions`!
    - Ghi `split_expenses` (gắn `my_transaction_id`) + N dòng `split_shares`.
- `recordSettlement(input: { groupId: string; fromMemberId: string; toMemberId: string; amount: number; date: string; note?: string }, now?, newId?): Promise<Settlement>`:
  - **AC6:** kiểm `fromMemberId !== toMemberId`, `amount` nguyên `1..99_999_999`, ghi `settlements` (KHÔNG tạo khoản thu/chi cá nhân giả!).

---

## 4. Hợp đồng Giao diện (FE Builder) — bám nguyên văn `SplitGroupListScreen.md`

- **Routes:**
  - `src/app/groups/index.tsx` → `SplitGroupListScreen`
  - `src/app/groups/form.tsx` → `SplitGroupFormScreen`
  - `src/app/groups/[id].tsx` → `SplitGroupDetailScreen`
  - `src/app/groups/settle.tsx` → `SettleUpScreen`
  - `src/app/_layout.tsx`: thêm 4 `<Stack.Screen>` tương ứng.
- **Component mới:**
  - `src/components/MemberAvatar.tsx`: hình tròn chữ cái đầu của `displayName` dùng token màu `src/theme/`, hỗ trợ xếp chồng lệch `−12px` trên thẻ nhóm.
  - `src/components/BalanceRow.tsx`: hàng ≥ 48px hiện `MemberAvatar`, `displayName` (kèm `(Bạn)` nếu `isMe`), số dư (`+...đ` xanh / `−...đ` đỏ / `0đ` trung tính).
  - `src/components/SharedExpenseSheet.tsx`: `Modal` tiêu đề `"Ghi khoản chung"` + `X`; `AmountInput` + `NumericKeypad`, `NoteInput`, chọn người trả (`payerMemberId`, mặc định `"Tôi"`), `SegmentedControl` `"Chia đều"` / `"Số cụ thể"` / `"Phần trăm"`, danh sách thành viên (chọn tham gia với `EQUAL`, nhập số tiền / `%` với `EXACT` / `PERCENT`, báo lỗi `ERR_SPLIT_SUM_MISMATCH` và khoá nút Lưu khi tổng không khớp), `ToggleRow` `"Ghi phần của tôi vào chi tiêu cá nhân"` (mặc định bật khi mình có phần chịu > 0), nút chính `"Lưu khoản chung"` (khoá `busyRef` chống bấm đúp).
  - `src/components/SettlementSheet.tsx`: `Modal` xác nhận ghi nhận thanh toán (`fromName trả toName`), sửa số tiền nếu trả một phần, nút `"Xác nhận thanh toán"` (khoá `busyRef`).
- **Màn hình mới:**
  - `src/screens/SplitGroupListScreen.tsx`: `TopBar` `"Chia tiền nhóm"` + `"+ Tạo nhóm"`; trống: `EmptyState` `"Chưa có nhóm chia tiền nào"` + `"+ Tạo nhóm đầu tiên"`; có nhóm: thẻ nhóm (`ACTIVE` trên, `ARCHIVED` thu gọn dưới) kèm `MemberAvatar` xếp chồng và dòng `"Bạn được nhận +..."` / `"Bạn cần trả −..."` / `"Đã cân bằng"`.
  - `src/screens/SplitGroupFormScreen.tsx`: `"Tạo nhóm mới"`, nhập tên nhóm, danh sách thành viên mặc định có sẵn `"Tôi"` (`isMe = true`, không xoá được) + ô thêm thành viên (`2..20`), nút `"Lưu nhóm"`.
  - `src/screens/SplitGroupDetailScreen.tsx`: `TopBar` tên nhóm + nút `"Thanh toán"` → `/groups/settle?id=...`; thẻ số dư (`BalanceRow`); nút `"+ Ghi khoản chung"` → `SharedExpenseSheet`; danh sách khoản chung & thanh toán gần đây.
  - `src/screens/SettleUpScreen.tsx`: `TopBar` `"Gợi ý thanh toán"`; danh sách `"<A> trả <B> <số tiền>"` + nút `"Ghi nhận"` (≥ 48px) mở `SettlementSheet`; khi tất cả cân bằng hiện `"Mọi người đã thanh toán xong"`.
- **Mở rộng `SettingsScreen.tsx` (bảo vệ test cũ!):**
  - Thêm mục mới `"Tiện ích mở rộng"` nằm giữa `"Về dữ liệu"` và `"Khác"` chứa `ListRow` `"Chia tiền nhóm"` → `router.push('/groups')`. **KHÔNG thêm/sửa gì trong thẻ `"Khác"` (giữ đúng 5 dòng cho `us19` & `us20`)!**
- **Ràng buộc UI:** 0 mã hex cứng, 0 emoji, mọi vùng bấm ≥ 48×48, nguyên văn chữ tiếng Việt từ `SplitGroupListScreen.md`.

---

## 5. Tiêu chí kiểm chứng (QA & Reviewer)
- Phủ đầy đủ AC1–AC6 (`US15`), `BR-80–BR-84`, `EC-19`.
- Giữ xanh 100% test cũ (`us19`, `us20`, `us01`–`us25`).
- `npm run typecheck` = 0 lỗi, `TZ=Asia/Ho_Chi_Minh npm run test` = 100% PASS, 0 hex/emoji, `EXPO_OFFLINE=1 npx expo export --platform android` PASS.
