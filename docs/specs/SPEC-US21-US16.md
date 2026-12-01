# SPEC — US21 + US16: Hoàn thiện biên R1 (Q17, Q18/TC17, NewMonth, Purge 30 ngày) & Chuỗi ngày ghi chép (Streak)

> **Branch mục tiêu:** `feature/US21-US16-r1-polish-streak` (tách từ `main` @ `afe1139`, chạy song song trong Đợt #1 — KHÔNG sửa `docs/SPEC.md`, `00-master-plan.md`, `requirements/README.md`, `package.json`, `migrations.ts`, `_layout.tsx`)  
> **Sprint:** Sprint 4 (R1.5 + R2.1) · **Story Point:** 4 (US21: 2 SP + US16: 2 SP)  
> **Tài liệu nguồn:** `docs/requirements/US21-r1-polish-purge.md`, `docs/requirements/US16-logging-streak.md`, `docs/plans/2026-12-01-US21-r1-polish-purge.md`, `docs/plans/2026-12-01-US16-logging-streak.md`

---

## 1. Mục tiêu & Phạm vi
Gộp hai story cùng tác động lên `HomeScreen` / `useTodayTransactions` để không xung đột file:
1. **US21 — Hoàn thiện biên R1 & Dọn xoá mềm 30 ngày:**
   - **Q17 (`OUT_OF_BUDGET`):** Tính số tiền đã vượt tổng ngân sách tháng `overBy = -fundAtStartOfDay + spentToday` (≥ 0). Trên `DailyAllowanceCard`, khi `OUT_OF_BUDGET && overBy > 0` hiện `"Đã vượt ngân sách tháng <số tiền>"` (khi `overBy === 0` giữ `"Đã dùng hết ngân sách tháng"`).
   - **Q18 (`TC17`):** Khi `dayLimit === 0` và `spentToday > 0` → `status: 'OVER'`, `remainingToday: -spentToday`, `overBy: spentToday` (Hero `−<spentToday>`, dòng phụ `"Đã vượt <spentToday>"`); khi `spentToday === 0` giữ `WARNING`.
   - **`HomeScreen / NewMonth`:** Khi `NO_BUDGET` (`budget === null`) và tháng trước có ngân sách (`getPreviousBudget(monthOf(today))`), hiện thêm gợi ý `"Tháng trước bạn đặt <số tiền>"` bên trên nút `"Đặt ngân sách tháng"`. Không gọi `getPreviousBudget` khi tháng hiện tại đã có ngân sách.
   - **Dọn xoá mềm 30 ngày (`BR-91`):** Thêm `purgeDeletedTransactions(cutoffIso)` trong `src/storage/transactions.ts` và gọi best-effort trong `useAppBootstrap` (`cutoff = now - 30 ngày`).
   - Cập nhật quy tắc Q17, Q18 & TC17 vào `.agents/skills/budget-logic/SKILL.md` và đồng bộ sang `.claude/skills/` qua `scripts/sync-skills.sh`.
2. **US16 — Chuỗi ngày ghi chép liên tục (Streak, `BR-125`):**
   - Hàm thuần `computeLoggingStreak(entryDates, today)` trả `{ currentStreak, bestStreak, loggedToday }`: giữ chuỗi tới hết hôm nay (không tụt về 0 trước 00:00 nếu hôm qua có ghi), bỏ ngày trùng & ngày `> today`, xử lý qua tháng/năm.
   - Component `StreakCard` trên `HomeScreen` ngay dưới `DailyAllowanceCard` khi `currentStreak >= 1`: `"Chuỗi <n> ngày ghi chép liên tiếp"` + dòng phụ `"Hôm nay đã ghi chép"` (nếu `loggedToday`) hoặc `"Ghi 1 khoản hôm nay để giữ chuỗi"` (nếu chưa ghi hôm nay). Ẩn hoàn toàn khi `currentStreak === 0`.

---

## 2. Owned Paths (Ranh giới sở hữu file — 0 xung đột với US10 và US25)

| Bot | Nhánh | Owned Paths |
| :--- | :--- | :--- |
| `BE & Ops Builder` | `feat/be-us21-us16` | `.agents/skills/budget-logic/SKILL.md`, `.claude/skills/budget-logic/SKILL.md` (qua `scripts/sync-skills.sh`), `src/logic/dailyAllowance.ts`, `src/logic/streak.ts` (mới), `src/storage/transactions.ts`, `src/hooks/useAppBootstrap.ts`, `__tests__/dailyAllowance-test.ts`, `__tests__/storage-purge-test.ts` (mới), `__tests__/streak-test.ts` (mới) |
| `FE Builder` | `feat/fe-us21-us16` | `src/components/DailyAllowanceCard.tsx`, `src/components/StreakCard.tsx` (mới), `src/hooks/useTodayTransactions.ts`, `src/screens/HomeScreen.tsx` |
| `QA & Reviewer` | `test/us21-us16` | `__tests__/us21-us16-screen-qa-test.jsx` (mới), và cập nhật assertion cũ ở `__tests__/us03-screen-qa-test.jsx` / `__tests__/us01-screen-qa-test.jsx` nếu bị ảnh hưởng bởi Q17 (`OUT_OF_BUDGET`) hoặc `listEntryDates` mock |

---

## 3. Hợp đồng kỹ thuật chi tiết

### 3.1 BE & Ops Contracts (`feat/be-us21-us16`)
1. **`src/logic/dailyAllowance.ts`:**
   - Khi `fundAtStartOfDay <= 0` (`OUT_OF_BUDGET`):
     ```ts
     return {
       status: 'OUT_OF_BUDGET',
       dayLimit: null,
       remainingToday: 0,
       overBy: Math.max(0, -fundAtStartOfDay + spentToday),
     };
     ```
     - Kiểm TC5+: ngân sách `3.000.000`, ngày `25/11`, chi trước `3.100.000` (`fundAtStartOfDay = -100.000`), chi hôm nay `30.000` → `overBy = 130_000`. Nếu `fundAtStartOfDay === 0` và `spentToday === 0` → `overBy = 0`.
   - Khi `dayLimit === 0` (với `fundAtStartOfDay > 0`):
     ```ts
     if (dayLimit === 0) {
       if (spentToday > 0) {
         return { status: 'OVER', dayLimit: 0, remainingToday: -spentToday, overBy: spentToday };
       }
       return { status: 'WARNING', dayLimit: 0, remainingToday: 0, overBy: 0 };
     }
     ```
     - Kiểm TC17: ngân sách `3.000.000`, ngày `02/11`, chi trước `2.990.000`, chi hôm nay `20.000` → `dayLimit: 0`, `remainingToday: -20_000`, `status: 'OVER'`, `overBy: 20_000`.
2. **Skill `budget-logic`:** Cập nhật `.agents/skills/budget-logic/SKILL.md` §4.2 & §4.4 (Q17, Q18, TC5+, TC17) và chạy `& 'C:\Program Files\Git\bin\bash.exe' scripts/sync-skills.sh` rồi `--check` để 30/30 skill đồng bộ.
3. **`src/storage/transactions.ts` & `src/hooks/useAppBootstrap.ts`:**
   - Thêm `export async function purgeDeletedTransactions(cutoffIso: string): Promise<number>`:
     ```ts
     const res = await getDb().runAsync(
       'DELETE FROM transactions WHERE deleted_at IS NOT NULL AND deleted_at < ?',
       [cutoffIso],
     );
     return res.changes ?? 0;
     ```
     (Kiểm tra kiểu trả về của `runAsync` trong `src/storage/db.ts` — nếu `runAsync` trả `Promise<void>`, có thể đếm trước hoặc trả `Promise<void>` / `Promise<number>` khớp `SqlDb`!)
   - Trong `src/hooks/useAppBootstrap.ts`: sau `await initStorage(db)`, gọi best-effort `try { const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(); await purgeDeletedTransactions(cutoff); } catch {}` — KHÔNG bao giờ chặn khởi động app.
4. **`src/logic/streak.ts` (mới):**
   ```ts
   export interface LoggingStreak {
     currentStreak: number;
     bestStreak: number;
     loggedToday: boolean;
   }
   export function computeLoggingStreak(entryDates: readonly string[], today: string): LoggingStreak;
   ```
   - Lọc bỏ ngày `> today`, khử trùng bằng `Set<string>`, sắp xếp tăng dần để tính `bestStreak`.
   - `loggedToday = set.has(today)`; bắt đầu đếm `currentStreak` từ `today` nếu `loggedToday`, hoặc từ `addDays(today, -1)` nếu hôm qua có ghi (BR-125); ngược lại `currentStreak = 0`.
5. **Test BE bắt buộc:** `__tests__/dailyAllowance-test.ts` (TC1–TC11 giữ nguyên trừ cập nhật TC5 Q17 + thêm TC5+ & TC17 & `dayLimit=0, spentToday=0 -> WARNING`), `__tests__/storage-purge-test.ts` (P1: biên 30 ngày + bảo toàn bản ghi hoạt động + bảo toàn bản < 30 ngày), `__tests__/streak-test.ts` (S1–S4, ngày trùng, ngày `> today`, mảng rỗng, qua tháng/năm).

### 3.2 FE Contracts (`feat/fe-us21-us16`)
1. **`src/components/DailyAllowanceCard.tsx`:**
   - Thêm prop tuỳ chọn `previousBudgetAmount?: number | null`.
   - `OUT_OF_BUDGET`: nếu `allowance.overBy > 0` hiện dòng phụ `` `Đã vượt ngân sách tháng ${formatMoney(allowance.overBy)}` ``; nếu `allowance.overBy === 0` giữ `"Đã dùng hết ngân sách tháng"`.
   - `NO_BUDGET`: nếu `previousBudgetAmount && previousBudgetAmount > 0` hiện thêm dòng gợi ý `` `Tháng trước bạn đặt ${formatMoney(previousBudgetAmount)}` `` (màu `colors.textSecondary`, `typography.caption`) ngay trên nút `"Đặt ngân sách tháng"`.
2. **`src/components/StreakCard.tsx` (mới):**
   - Props: `streak: LoggingStreak`.
   - Khi `streak.currentStreak < 1` trả `null`.
   - Card gọn (`backgroundColor: colors.bgCard`, `borderRadius: radius.card`, `borderWidth: 1`, `borderColor: colors.border`), `<Icon name="bolt" color={colors.warning} />`, dòng chính `` `Chuỗi ${streak.currentStreak} ngày ghi chép liên tiếp` `` (`typography.body`, `colors.textPrimary`), dòng phụ `streak.loggedToday ? 'Hôm nay đã ghi chép' : 'Ghi 1 khoản hôm nay để giữ chuỗi'` (`typography.caption`, `colors.textSecondary`). 0 emoji, 0 hex cứng, không tràn ngang trên 360px.
3. **`src/hooks/useTodayTransactions.ts` & `src/screens/HomeScreen.tsx`:**
   - Trong `useTodayTransactions(today)`:
     - Khi `budget === null`: gọi `getPreviousBudget(monthOf(today))` để lấy `previousBudgetAmount = prev?.amount ?? null`; **KHÔNG** gọi `getPreviousBudget` khi `budget !== null` (Review Focus #3 của US21!).
     - Gọi `listEntryDates('0000-01-01', today)` (best-effort `catch(() => [])` để không làm gãy test cũ nếu chưa mock) và tính `streak = computeLoggingStreak(entryDates, today)`.
   - Trong `HomeScreen.tsx`: truyền `previousBudgetAmount={data.previousBudgetAmount}` vào `DailyAllowanceCard`, và render `<StreakCard streak={data.streak} />` ngay dưới `DailyAllowanceCard` (khi `data.streak.currentStreak >= 1`).
