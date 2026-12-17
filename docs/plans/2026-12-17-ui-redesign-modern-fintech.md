# Plan: Nâng cấp giao diện Ví Khéo theo phong cách Modern Fintech Soft-Depth & Gradient Hero

**Trạng thái:** Xong
**Nhánh:** `feature/ui-redesign-modern-fintech`
**Skill:** design-system (mục 4.2, 4.2b, 4.3), frontend-ui

---

## Mục tiêu

Nâng cấp giao diện Ví Khéo từ trạng thái phẳng/tĩnh hiện tại sang phong cách **Modern Fintech Soft-Depth & Gradient Hero** (Hướng A đã chốt qua demo tương tác), áp dụng đồng bộ lên toàn bộ hệ thống theme, component lõi và 34 màn hình + TabBar trong `src/` mà không thay đổi logic nghiệp vụ hay viết cứng mã màu/fontWeight trong màn hình.

## Thứ tự triển khai theo lớp & từng page

### Giai đoạn 1: Design System & Theme Tokens (`src/theme/`)
- Cập nhật `.agents/skills/design-system/SKILL.md` (bổ sung mục `4.2b Bề mặt nâng cao`) và đồng bộ `.claude/skills/` qua `scripts/sync-skills.sh`.
- Tạo `src/theme/surfaces.ts` chứa bộ token Light/Dark cho gradient Hero (`heroSafe`, `heroWarning`, `heroDanger`), gradient nút CTA/FAB, `splash`, `cardBorder`, `specularBorder`, `heroOrbPrimary/Secondary`, `categoryTints`.
- Cập nhật `src/theme/ThemeContext.tsx` (hook `useThemeSurfaces()`), `src/theme/spacing.ts` (`radius` mở rộng + thang `elevation` 4 cấp), `src/theme/typography.ts` (`tabular-nums`).

### Giai đoạn 2: Bộ Core Components (`src/components/`)
- Tạo `src/components/GradientBackdrop.tsx` (dùng `react-native-svg` ở runtime thật, an toàn với Jest).
- Nâng cấp `Icon.tsx` (nét SVG mảnh tròn đều trên lưới 24x24, giữ fallback Jest), `Button.tsx`, `Fab.tsx`, `ProgressBar.tsx`, `DailyAllowanceCard.tsx`, `TransactionItem.tsx`, `NumericKeypad.tsx`, `QuickCategoryChip.tsx`, `AmountInput.tsx`, `SegmentedControl.tsx`, và các thẻ dùng chung (`StreakCard.tsx`, `BackupReminderCard.tsx`, `WalletCard.tsx`, `GoalCard.tsx`, `DebtCard.tsx`, `CategoryBudgetRow.tsx`, `RecurringItem.tsx`, `BalanceRow.tsx`, `EmptyState.tsx`, `Snackbar.tsx`, `ListRow.tsx`, `TopBar.tsx`, `StatusChip.tsx`, `NoteInput.tsx`, `TextField.tsx`).

### Giai đoạn 3: 5 nhóm màn hình + TabBar (`src/app/` & `src/screens/`)
1. **Nhóm 1 — Điều hướng & Khởi động:** `src/app/(tabs)/_layout.tsx`, `SplashScreen.tsx`, `OnboardingScreen.tsx`, `OnboardingBudgetScreen.tsx`.
2. **Nhóm 2 — Luồng cốt lõi:** `HomeScreen.tsx`, `AddExpenseScreen.tsx`, `EditTransactionSheet.tsx`, `BudgetScreen.tsx`.
3. **Nhóm 3 — Báo cáo & Lịch sử:** `ReportScreen.tsx`, `ReportCategoryDetailScreen.tsx`, `HistoryScreen.tsx`.
4. **Nhóm 4 — Ví, Mục tiêu, Nợ & Chia tiền nhóm:** `WalletListScreen.tsx`, `WalletDetailScreen.tsx`, `WalletFormScreen.tsx`, `GoalListScreen.tsx`, `GoalDetailScreen.tsx`, `GoalFormScreen.tsx`, `DebtListScreen.tsx`, `DebtDetailScreen.tsx`, `DebtFormScreen.tsx`, `SplitGroupListScreen.tsx`, `SplitGroupDetailScreen.tsx`, `SplitGroupFormScreen.tsx`, `SettleUpScreen.tsx`.
5. **Nhóm 5 — Danh mục, Hạn mức, Định kỳ & Cài đặt/Dữ liệu:** `CategoryManageScreen.tsx`, `CategoryFormScreen.tsx`, `CategoryBudgetScreen.tsx`, `RecurringListScreen.tsx`, `RecurringFormScreen.tsx`, `SettingsScreen.tsx`, `BackupScreen.tsx`, `DeleteAllDataScreen.tsx`, `AboutScreen.tsx`, `PrivacyScreen.tsx`, `TrialInfoScreen.tsx`.

### Giai đoạn 4: Cập nhật Test & Kiểm chứng
- Cập nhật assertion màu Hero trên `us03`, `us04`, `us07`, `us26` và bổ sung `__tests__/ui-redesign-qa-test.ts`.
- Chạy `scripts/sync-skills.sh --check`, `npm run typecheck`, `TZ=Asia/Ho_Chi_Minh npm run test -- --silent`, và `EXPO_OFFLINE=1 npx expo export --platform android --output-dir dist`.
