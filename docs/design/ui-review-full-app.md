# Báo cáo review và soát đồng bộ giao diện toàn ứng dụng Ví Khéo

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 5, 8) · **Trạng thái:** Xong · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng · **Cập nhật:** 05/12/2026

Tài liệu này tổng hợp kết quả review giao diện theo mẫu `.agents/skills/design-system/templates/ui-review.md` cho toàn bộ các User Story của đợt 1 (nhóm thẻ Sprint 1 trên Trello: US01, US02, US03), đợt 2 (nhóm thẻ Sprint 2 trên Trello: US04, US05, US06, US08, US19, US20; kèm đối chiếu US07 chế độ Thu trên `AddExpenseScreen`), và đợt soát đồng bộ toàn ứng dụng trước buổi demo cuối kỳ (Sprint 3 Pre-Demo Audit trên toàn bộ 31 file trong `src/screens/`, 43 file trong `src/components/`, 32 file điều hướng trong `src/app/` và 3 file token trong `src/theme/`).

*(Ghi chú ánh xạ lịch trình: trên bảng Trello của cặp UI/UX, đợt review thứ nhất gắn nhãn Sprint 1 cho US01 – US03 và đợt thứ hai gắn nhãn Sprint 2 cho US04 – US20; trong `docs/plans/00-master-plan.md` mục 2a – 4a, các story này lần lượt được code từ Sprint 2 đến Sprint 4).*

---

## 1. Review giao diện Sprint 1 (US01, US02, US03)

### 1.1 Review giao diện – US01 (kèm US07 chế độ Thu) – `AddExpenseScreen` & `SplashScreen`

Người review: Lê Thị Nhật Vy, Phạm Viết Hưng · Thiết bị: Kiểm tĩnh mã nguồn theo khung chuẩn 360 x 800 px (chờ kiểm trên điện thoại Android thật – mục 5) · Ngày: 05/12/2026

| # | Hạng mục | Kết quả | Ghi chú |
| :-: | :--- | :-: | :--- |
| 1 | Màu, cỡ chữ, bo góc đúng token (không viết cứng) | Cần sửa nhẹ | `src/screens/AddExpenseScreen.tsx:431-448` và `src/screens/SplashScreen.tsx:22-42` dùng 100% token `colors.*`, `spacing.*`, `radius.*`, `typography.*` (0 mã hex, 0 `fontSize` viết cứng). Tuy nhiên hai component con dùng trên màn nhập còn viết cứng `fontWeight: '600'` tại `src/components/QuickCategoryChip.tsx:124, 126` và `src/components/Snackbar.tsx:83` (`UI-BUG-03`). |
| 2 | Bố cục khớp frame Figma `AddExpenseScreen`, `SplashScreen` và `docs/design/screens/AddExpenseScreen.md`, `SplashScreen.md` | Đạt | `SplashScreen.tsx:10-18` khớp đặc tả: nền `colors.primary`, khối logo 96 x 96 bo `radius.logo` (28), `Icon` `wallet` 48px, tên app kiểu `hero` và câu phụ kiểu `body`. `AddExpenseScreen.tsx:268-375` dựng dạng modal bottom sheet có thanh kéo (`handle` 36 x 4), `TopBar` biến thể `sheet`, `SegmentedControl` `Chi \| Thu`, `AmountInput`, `QuickCategoryChip` 3 cột, `NoteInput`, `Button` lưu và `NumericKeypad` cố định ở đáy; vuốt xuống đóng qua `useSwipeDownToClose` (`AddExpenseScreen.tsx:170`). Lưu ý: màn hình đã tích hợp thêm hàng `OptionChip` (ngày ghi, chia danh mục, ẩn báo cáo/quỹ tháng sau) và `TagPickerButton` của US22a/US22b/US23/US24 tại `AddExpenseScreen.tsx:325-365`, cần cập nhật lại mục 5 của `AddExpenseScreen.md` khi đồng bộ tài liệu R2. |
| 3 | Chữ trên màn hình đúng nguyên văn đặc tả, tiếng Việt có dấu | Đạt | Khớp nguyên văn `AddExpenseScreen.md` mục 4 và `SplashScreen.md` mục 4: `"Ví Khéo"`, `"Biết hôm nay còn được tiêu bao nhiêu"` (`SplashScreen.tsx:15, 17`); `"Ghi khoản chi"` / `"Ghi khoản thu"` (`AddExpenseScreen.tsx:271`); `"Chi"` / `"Thu"` (`AddExpenseScreen.tsx:42-43`); `"Ghi chú nhanh (không bắt buộc)…"` / `"Ví dụ: lương làm thêm, nhà gửi"` (`AddExpenseScreen.tsx:319`); `"Lưu khoản chi"` / `"Lưu khoản thu"` (`AddExpenseScreen.tsx:369`); `"Số tiền tối đa 99.999.999đ"` (`AddExpenseScreen.tsx:37`); `"Chưa lưu được. Thử lại."` (`AddExpenseScreen.tsx:38`); `"Bỏ khoản đang nhập?"` / `"Bỏ"` / `"Tiếp tục nhập"` (`AddExpenseScreen.tsx:421-423`); `"Đã lưu"` (`HomeScreen.tsx:92`). Không có emoji. |
| 4 | Vùng bấm >= 48 x 48 px | Đạt | Nút đóng `TopBar` 48 x 48 (`TopBar.tsx:50-52`); `SegmentedControl` cao >= 48 (`SegmentedControl.tsx:57`); mỗi ô `QuickCategoryChip` cao >= 72 (`QuickCategoryChip.tsx:112`); `NoteInput` cao >= 48 (`NoteInput.tsx:54`); `OptionChip` cao >= 48 (`SplitCategoriesSheet.tsx:483`); `TagPickerButton` >= 48 x 48 (`TagPickerSheet.tsx:267-268`); `Button` chính cao >= 48 (`Button.tsx:56`); mỗi phím `NumericKeypad` cao >= 52 (`NumericKeypad.tsx:22, 59`), nhấn giữ `back` xoá về 0 (`NumericKeypad.tsx:34`). |
| 5 | Rộng 360px không vỡ, không cuộn ngang | Đạt | Phần thân bọc trong `ScrollView` dọc (`AddExpenseScreen.tsx:274`), lề ngang `spacing.page` (16px); `AmountInput` có `numberOfLines={1}` + `adjustsFontSizeToFit` (`AmountInput.tsx:34-35`); lưới 3 cột `QuickCategoryChip` chia đều `flex: 1` (~104px/cột trên màn 360px); hàng `chipRow` bật `flexWrap: 'wrap'` (`AddExpenseScreen.tsx:444`). Khi mở bàn phím hệ thống để gõ ghi chú (`noteFocused === true`), `NumericKeypad` tự ẩn (`AddExpenseScreen.tsx:374`) để không chèn ép khung nhập. |
| 6 | Có trạng thái trống và trạng thái lỗi | Đạt | Mở mới ở `0đ`, danh mục mặc định `an_uong`, khoá nút Lưu (`AddExpenseScreen.tsx:54-55, 371`). Gõ vượt `99.999.999` hiện lỗi `"Số tiền tối đa 99.999.999đ"` dưới ô tiền trong 3 giây (`AddExpenseScreen.tsx:127-130`, `AmountInput.tsx:40-46`). Ghi chú hiện bộ đếm từ 80 ký tự và đổi màu `colors.warningText` ở `100/100` (`NoteInput.tsx:7-8, 43-47, 72`). Đang lưu khoá đồng bộ bằng `savingRef` chống bấm đúp EC-11 (`AddExpenseScreen.tsx:80, 179`). Lỗi lưu giữ nguyên dữ liệu và hiện `Snackbar` ở đầu màn hình `placement="top"` để không che nút Lưu (`AddExpenseScreen.tsx:225-230, 378-385`). Lỗi khởi tạo DB lúc mở app chuyển thẳng sang `HomeScreen` hiện `EmptyState` lỗi (`src/app/_layout.tsx:39-40`, `HomeScreen.tsx:215-216`). |
| 7 | Tiền đúng định dạng `35.000đ`, chi `−`, thu `+` | Đạt | Ô nhập tiền hiển thị qua `formatMoney(amount)` (`AmountInput.tsx:37`); màu chữ phân biệt chế độ Chi (`colors.textPrimary`) và chế độ Thu (`colors.successText`) tại `AmountInput.tsx:57-58`. Danh sách giao dịch hiển thị khoản chi `−` (`colors.dangerText`) và khoản thu `+` (`colors.successText`) tại `TransactionItem.tsx:51, 115-116`. |
| 8 | Ghi một khoản chi <= 3 thao tác, < 5 giây (nếu liên quan) | Đạt (tĩnh) | Kiểm luồng thao tác trên code: (1) chạm `Fab` `"+ Ghi khoản chi"` trên `HomeScreen.tsx:251` -> (2) chạm phím số trên `NumericKeypad` đang mở sẵn (danh mục `"Ăn uống"` chọn sẵn tại `AddExpenseScreen.tsx:55`, ngày mặc định hôm nay) -> (3) chạm `"Lưu khoản chi"` đang cố định ngay trên bàn phím số (`AddExpenseScreen.tsx:368-375`). Tổng đúng 3 thao tác khi dùng phím `000` cho khoản chẵn nghìn; thời gian thực tế < 5 giây cần đo lại trên máy Android thật (mục 5). |

**Kết luận:** Duyệt có điều kiện – đạt luồng ghi nhanh và đặc tả; cần xử lý `fontWeight: '600'` viết cứng ở component dùng chung (`UI-BUG-03`) và đo thời gian thực tế trên điện thoại thật.

---

### 1.2 Review giao diện – US02 – `BudgetScreen` & `OnboardingBudgetScreen`

Người review: Lê Thị Nhật Vy, Phạm Viết Hưng · Thiết bị: Kiểm tĩnh mã nguồn theo khung chuẩn 360 x 800 px (chờ kiểm trên điện thoại Android thật – mục 5) · Ngày: 05/12/2026

| # | Hạng mục | Kết quả | Ghi chú |
| :-: | :--- | :-: | :--- |
| 1 | Màu, cỡ chữ, bo góc đúng token (không viết cứng) | Cần sửa nhẹ | `src/screens/BudgetScreen.tsx:244-269` và `src/screens/OnboardingBudgetScreen.tsx:118-145` chỉ dùng `colors.*`, `spacing.*`, `radius.*`, `typography.*` (0 mã hex, 0 `fontSize`, 0 `fontWeight` viết cứng trong 2 file màn hình). Chỉ vướng `Snackbar.tsx:83` dùng chung có `fontWeight: '600'` (`UI-BUG-03`). |
| 2 | Bố cục khớp frame Figma `BudgetScreen`, `OnboardingBudgetScreen` và đặc tả `.md` | Đạt | `BudgetScreen.tsx:161-226`: `TopBar` tiêu đề tháng, thẻ gợi ý tháng trước (`showSuggestion`), `AmountInput` cỡ Hero, khung xem trước nền `colors.primaryLight`, dòng cảnh báo `colors.warningText` khi đặt thấp hơn số đã chi, nút `"Cập nhật ngân sách"` và `NumericKeypad` cố định ở đáy (kèm các mục mở rộng R2 `ToggleRow` dành sẵn khoản cố định US09b và 4 `ListRow` điều hướng ở cuối `ScrollView` tại `BudgetScreen.tsx:195-216`). `OnboardingBudgetScreen.tsx:70-103`: câu hỏi Title, câu phụ Body, thẻ ô tiền viền 2px `colors.primary`, thẻ xem trước nền `colors.primaryLight`, nút `"Bắt đầu dùng"`, nút chữ `"Để sau"` và `NumericKeypad` ở đáy. |
| 3 | Chữ trên màn hình đúng nguyên văn đặc tả, tiếng Việt có dấu | Đạt | Khớp nguyên văn `BudgetScreen.md` mục 4 và `OnboardingBudgetScreen.md` mục 4: `"Ngân sách tháng <mm/yyyy>"` (`BudgetScreen.tsx:162`, `OnboardingBudgetScreen.tsx:78`); `"Tháng trước bạn đặt <số tiền>"` + `"Dùng lại số này"` (`BudgetScreen.tsx:171-172`); `"Từ hôm nay đến hết tháng, mỗi ngày bạn được tiêu khoảng <số tiền>."` + `"Đã chi tháng này: <số tiền> · Còn <n> ngày"` (`BudgetScreen.tsx:181, 184`); `"Ngân sách thấp hơn số bạn đã chi tháng này (<số tiền>)"` (`BudgetScreen.tsx:191`); `"Ngân sách tối đa 99.999.999đ"` (`src/hooks/useBudgetForm.ts:15`); `"Cập nhật ngân sách"` / `"Đã cập nhật ngân sách"` (`BudgetScreen.tsx:25, 220`); `"Tháng này bạn có bao nhiêu để chi tiêu?"`, `"Gồm tiền nhà gửi và tiền làm thêm. Sửa được bất cứ lúc nào."`, `"Từ hôm nay, mỗi ngày bạn được tiêu khoảng"`, `"Bắt đầu dùng"`, `"Để sau"` (`OnboardingBudgetScreen.tsx:73, 75, 84, 91, 100`). |
| 4 | Vùng bấm >= 48 x 48 px | Đạt | `Button` `"Dùng lại số này"`, `"Cập nhật ngân sách"`, `"Bắt đầu dùng"` đều cao >= 48 (`Button.tsx:56`); nút `"Để sau"` có `minHeight: spacing.touch`, `minWidth: spacing.touch` (48 x 48) tại `OnboardingBudgetScreen.tsx:143`; `ToggleRow` cao >= 56 (`ToggleRow.tsx:53`); 4 `ListRow` cao >= 48 (`ListRow.tsx:28`); các phím `NumericKeypad` cao >= 52 (`NumericKeypad.tsx:22`). |
| 5 | Rộng 360px không vỡ, không cuộn ngang | Đạt | Nội dung đặt trong `ScrollView` dọc (`BudgetScreen.tsx:168`, `OnboardingBudgetScreen.tsx:71`) với `paddingHorizontal: spacing.page` (16px); ô số tiền Hero có `adjustsFontSizeToFit` (`AmountInput.tsx:35`); không có hàng ngang nào vượt 360px. |
| 6 | Có trạng thái trống và trạng thái lỗi | Đạt | Chưa đặt ngân sách: ô hiện `0đ`, ẩn khung xem trước, khoá nút Lưu (`BudgetScreen.tsx:178, 220`, `OnboardingBudgetScreen.tsx:82, 91`). Bấm `"Dùng lại số này"` chỉ điền số vào ô, chưa tự lưu (đúng BR-22 tại `BudgetScreen.tsx:113-119`). Gõ vượt `99.999.999` báo lỗi `"Ngân sách tối đa 99.999.999đ"` (`useBudgetForm.ts:15, 28`). Lỗi tải dữ liệu trên `BudgetScreen` hiện `EmptyState` `"Không tải được dữ liệu. Thử mở lại app."` + nút `"Thử lại"` (`BudgetScreen.tsx:164-165`). Lỗi lưu trên cả 2 màn giữ nguyên số đang nhập và hiện `Snackbar` `"Chưa lưu được. Thử lại."` ở đầu màn hình (`BudgetScreen.tsx:232-239`, `OnboardingBudgetScreen.tsx:106-113`). |
| 7 | Tiền đúng định dạng `35.000đ`, chi `−`, thu `+` | Đạt | Toàn bộ số tiền gợi ý, ô nhập, hạn mức xem trước và số đã chi trong tháng đều định dạng qua `formatMoney` (`BudgetScreen.tsx:171, 181, 184, 191, 208`, `OnboardingBudgetScreen.tsx:85`, `useBudgetForm.ts:15`). |
| 8 | Ghi một khoản chi <= 3 thao tác, < 5 giây (nếu liên quan) | Không áp dụng | Màn đặt ngân sách tháng và onboarding ngân sách lần đầu. |

**Kết luận:** Duyệt – đạt đầy đủ bố cục, câu chữ, trạng thái biên và vùng bấm >= 48px (lỗi hệ thống `TabBar` thiếu icon của khung tab chung được ghi riêng tại `UI-BUG-01`).

---

### 1.3 Review giao diện – US03 – `HomeScreen` (`DailyAllowanceCard`) & `OnboardingScreen`

Người review: Lê Thị Nhật Vy, Phạm Viết Hưng · Thiết bị: Kiểm tĩnh mã nguồn theo khung chuẩn 360 x 800 px (chờ kiểm trên điện thoại Android thật – mục 5) · Ngày: 05/12/2026

| # | Hạng mục | Kết quả | Ghi chú |
| :-: | :--- | :-: | :--- |
| 1 | Màu, cỡ chữ, bo góc đúng token (không viết cứng) | Cần sửa nhẹ | `HomeScreen.tsx:306-345`, `DailyAllowanceCard.tsx:96-112`, `OnboardingScreen.tsx:171-203`, `ProgressDots.tsx:31-34` dùng đúng token `colors.*`, `spacing.*`, `radius.*`, `typography.*` (lưu ý nhỏ: `OnboardingScreen.tsx:193` viết `borderRadius: ILLUSTRATION_SIZE / 2` cho vòng tròn 180px thay vì `radius.pill`, không ảnh hưởng hiển thị; `Snackbar.tsx:83` có `fontWeight: '600'` – `UI-BUG-03`). Chữ trạng thái `DailyAllowanceCard` dùng đúng biến `*-Text` (`colors.successText`, `colors.warningText`, `colors.dangerText` tại `DailyAllowanceCard.tsx:21-26`), không dùng `colors.warning` làm màu chữ trên nền sáng. |
| 2 | Bố cục khớp frame Figma `HomeScreen`, `OnboardingScreen` và đặc tả `.md` | Cần sửa | Nội dung `HomeScreen.tsx:200-275`, `DailyAllowanceCard.tsx:48-94` và `OnboardingScreen.tsx:112-168` khớp đặc tả: chỉ có 1 con số Hero `"Hôm nay còn được tiêu"`, không đặt biểu đồ trên `HomeScreen` (`design-system` mục 7 quy tắc 3), có `ProgressBar` ngân sách tháng, danh sách `"Chi tiêu hôm nay"`, liên kết `"Xem các ngày trước"` và `Fab` `"+ Ghi khoản chi"`. Tuy nhiên thanh điều hướng dưới 3 tab tại `src/app/(tabs)/_layout.tsx:16-18` **thiếu `tabBarIcon`** trên cả 3 tab `Trang chủ · Ngân sách · Báo cáo` (`UI-BUG-01`). Ngoài ra với giao dịch thu có gắn danh mục thu tự tạo (US23 AC7), `TransactionItem.tsx:47` chưa hiện icon và tên danh mục thu (`UI-BUG-06`). |
| 3 | Chữ trên màn hình đúng nguyên văn đặc tả, tiếng Việt có dấu | Đạt | `HomeScreen.tsx` & `DailyAllowanceCard.tsx` khớp nguyên văn `HomeScreen.md` mục 2, 4: `"Hôm nay"`, `"Hôm nay còn được tiêu"`, `"Sắp chạm hạn mức hôm nay"`, `"Đã vượt <số tiền>"`, `"Đã dùng hết ngân sách tháng"` (kèm mở rộng Q17 US21 `"Đã vượt ngân sách tháng <số tiền>"` khi `overBy > 0` tại `DailyAllowanceCard.tsx:42`), `"Đặt ngân sách để biết hôm nay được tiêu bao nhiêu"` + `"Đặt ngân sách tháng"`, `"Ngân sách tháng đã dùng <x>% (<đã dùng> / <ngân sách>)"`, `"Chi tiêu hôm nay"`, `"Chưa có khoản chi nào hôm nay"`, `"Xem các ngày trước"`, `"+ Ghi khoản chi"`. `OnboardingScreen.tsx:35-54, 118-152` khớp từng chữ cả 3 trang (`FastEntry`, `DailyNumber`, `PrivacyOnDevice`) và 3 nút `"Tiếp tục"`, `"Bắt đầu"`, `"Bỏ qua"`. |
| 4 | Vùng bấm >= 48 x 48 px | Đạt | Nút cài đặt `HomeScreen.tsx:311-316` 48 x 48; nút `"Đặt ngân sách tháng"` cao >= 48 (`Button.tsx:56`); mỗi `TransactionItem` cao >= 64 (`TransactionItem.tsx:93`); liên kết `"Xem các ngày trước"` cao >= 48 (`HomeScreen.tsx:336`); `Fab` cao >= 56 (`Fab.tsx:27`); nút `"Bỏ qua"` trên `OnboardingScreen.tsx:174-180` >= 48 x 48; nút `"Tiếp tục"` / `"Bắt đầu"` cao >= 48. |
| 5 | Rộng 360px không vỡ, không cuộn ngang | Đạt | Số Hero trên `DailyAllowanceCard.tsx:77` có `numberOfLines={1}` + `adjustsFontSizeToFit`; `StreakCard.tsx:41-43` có `flex: 1, flexShrink: 1`; `FlatList` của `HomeScreen` chừa `LIST_BOTTOM_PADDING = FAB_HEIGHT + spacing.lg * 2` (`HomeScreen.tsx:37, 324`) để `Fab` không che giao dịch cuối và đẩy `Snackbar` lên `offset={FAB_HEIGHT + spacing.lg * 2}` (`HomeScreen.tsx:272`). `OnboardingScreen` phân trang theo `useWindowDimensions().width` (`OnboardingScreen.tsx:61, 136`). |
| 6 | Có trạng thái trống và trạng thái lỗi | Đạt | Đủ 5 trạng thái thẻ hạn mức (`SAFE`, `WARNING`, `OVER`, `OUT_OF_BUDGET`, `NO_BUDGET` kèm gợi ý tháng trước US21 tại `DailyAllowanceCard.tsx:55-65`); danh sách trống hiện `EmptyState` `"Chưa có khoản chi nào hôm nay"` + `"+ Ghi khoản chi"` (`HomeScreen.tsx:221`); lỗi đọc dữ liệu hoặc lỗi bootstrap hiện `EmptyState` `"Không tải được dữ liệu. Thử mở lại app."` + `"Thử lại"` (`HomeScreen.tsx:171, 215-216`); lỗi hoàn tác hiện `Snackbar` `"Không hoàn tác được. Thử lại."` + `"Thử lại"` (`HomeScreen.tsx:28, 133-139`); lỗi ghi `onboardingDoneAt` khi bấm `"Bỏ qua"` trên `OnboardingScreen` hiện `Snackbar` `"Chưa lưu được. Thử lại."` (`OnboardingScreen.tsx:78-84, 159-166`). |
| 7 | Tiền đúng định dạng `35.000đ`, chi `−`, thu `+` | Đạt | Số Hero (`DailyAllowanceCard.tsx:69`: `OVER` có `remainingToday < 0` nên `formatMoney` tự gắn dấu `−`, `OUT_OF_BUDGET` hiện `0đ`), dòng vượt hạn mức, dòng ngân sách tháng, tổng `"Chi tiêu hôm nay"` (`HomeScreen.tsx:285-289`: có chi hiện `formatMoney(totalExpense, 'minus')`, chỉ có thu hiện `"0đ"` trung tính không phải `"−0đ"` theo US07 AC5) và từng `TransactionItem` đều dùng `formatMoney`. |
| 8 | Ghi một khoản chi <= 3 thao tác, < 5 giây (nếu liên quan) | Đạt (tĩnh) | Nút nổi `Fab` `"+ Ghi khoản chi"` luôn nằm ở cạnh dưới giữa màn hình (`HomeScreen.tsx:250-252, 338-344`), thuận ngón cái một tay (Persona Minh), mở thẳng `AddExpenseScreen` trong 1 chạm. |

**Kết luận:** Cần sửa – bắt buộc bổ sung `tabBarIcon` cho 3 tab chính ở `src/app/(tabs)/_layout.tsx:16-18` (`UI-BUG-01`) trước buổi demo.

---

## 2. Review giao diện Sprint 2 (US04, US05, US06, US08, US19, US20)

### 2.1 Review giao diện – US04 (kèm US25 mở rộng) – `ReportScreen`

Người review: Lê Thị Nhật Vy, Phạm Viết Hưng · Thiết bị: Kiểm tĩnh mã nguồn theo khung chuẩn 360 x 800 px (chờ kiểm trên điện thoại Android thật – mục 5) · Ngày: 05/12/2026

| # | Hạng mục | Kết quả | Ghi chú |
| :-: | :--- | :-: | :--- |
| 1 | Màu, cỡ chữ, bo góc đúng token (không viết cứng) | Cần sửa nhẹ | `src/screens/ReportScreen.tsx:299-333` và `src/components/DonutChart.tsx:86-98` dùng 100% token `colors.*`, `resolveCategoryColor`, `spacing.*`, `radius.*`, `typography.*` (0 mã hex, 0 `fontSize`, 0 `fontWeight` viết cứng). Lưu ý nhỏ ở `SegmentedControl.tsx:64` dùng `colors.bgCard` thay cho `colors.onPrimary` (`UI-BUG-09`). |
| 2 | Bố cục khớp frame Figma `ReportScreen` và `docs/design/screens/ReportScreen.md` | Cần sửa nhẹ | Khớp đặc tả `ReportScreen.md` mục 1: `TopBar` `"Báo cáo"`, `SegmentedControl` `Tuần này \| Tháng này` (mặc định `Tháng này`), dòng khoảng ngày, `DonutChart` có `"Tổng chi"` ở tâm, danh sách danh mục xếp giảm dần kèm chấm màu + tên + `%` + số tiền + `ProgressBar` (luôn có chữ và số đi kèm màu danh mục), và các phần mở rộng US25/US14 (điều hướng kỳ quá khứ, dòng kết luận danh mục chi nhiều nhất, bấm hàng mở `ReportCategoryDetailScreen`, thẻ `"Thu – Chi kỳ này"`, nút `"Hạn mức danh mục"`). Điểm lệch nhỏ: nút `"Hạn mức danh mục"` tại `ReportScreen.tsx:291` nằm ngoài nhánh `current.status === 'ok'` nên vẫn hiện ngay cả lúc đang tải hoặc khi báo lỗi (`UI-BUG-09`). |
| 3 | Chữ trên màn hình đúng nguyên văn đặc tả, tiếng Việt có dấu | Đạt | Khớp nguyên văn `ReportScreen.md` mục 4: `"Báo cáo"` (`ReportScreen.tsx:160`), `"Tuần này"` / `"Tháng này"` (`ReportScreen.tsx:34-35`), `"Tổng chi"` (`DonutChart.tsx:77`), `"Chưa có khoản chi nào trong tuần này"` / `"Chưa có khoản chi nào trong tháng này"` + nút `"+ Ghi khoản chi"` (`ReportScreen.tsx:197-198`). Dòng kết luận `"<Danh mục> là danh mục chi nhiều nhất (<x>%)"` (`ReportScreen.tsx:208`) khớp gợi ý mục 4.4 của `figma-gap-report.md`. |
| 4 | Vùng bấm >= 48 x 48 px | Đạt | `SegmentedControl` cao >= 48 (`SegmentedControl.tsx:57`); hai nút mũi tên chọn kỳ `styles.arrow` 48 x 48 (`ReportScreen.tsx:305`); mỗi hàng danh mục `styles.row` có `minHeight: spacing.touch` (48px, `ReportScreen.tsx:318`); nút `"Hạn mức danh mục"` và nút trong `EmptyState` cao >= 48 (`Button.tsx:56`). |
| 5 | Rộng 360px không vỡ, không cuộn ngang | Cần sửa | Danh sách danh mục và 3 cột `"Thu – Chi kỳ này"` xử lý co giãn rất kỹ (`minWidth: 0`, `flexShrink: 1`, `adjustsFontSizeToFit`, `minimumFontScale={0.7}` tại `ReportScreen.tsx:248-283, 319-331`). Tuy nhiên ở tâm `DonutChart` (`src/components/DonutChart.tsx:76-80`), vùng chữ chỉ rộng `136px` (`200 - 64`) mà `<Text style={styles.value} numberOfLines={1}>` cỡ 16px/600 **thiếu `adjustsFontSizeToFit`**, dễ bị cắt `"…"` khi tổng chi >= `10.000.000đ` hoặc khi phóng chữ hệ thống trên màn 360px (`UI-BUG-04`). |
| 6 | Có trạng thái trống và trạng thái lỗi | Đạt | Trạng thái trống hiện `EmptyState` đúng câu theo kỳ + nút `"+ Ghi khoản chi"` (`ReportScreen.tsx:195-200`); trạng thái 1 danh mục vẽ vòng tròn khép kín không lỗi cung 360 độ (`DonutChart.tsx:49-57`); trạng thái lỗi đọc dữ liệu hiện `EmptyState` `"Không tải được báo cáo."` + nút `"Thử lại"` (`ReportScreen.tsx:193-194`). |
| 7 | Tiền đúng định dạng `35.000đ`, chi `−`, thu `+` | Đạt | Tâm `DonutChart` (`DonutChart.tsx:79`), từng dòng danh mục (`ReportScreen.tsx:232`) và bảng `"Thu – Chi kỳ này"` (`ReportScreen.tsx:253, 265-266, 281-282`: thu `+`, chi `−` hoặc `0đ` khi bằng 0, chênh lệch `+`/`−`) đều dùng `formatMoney`. |
| 8 | Ghi một khoản chi <= 3 thao tác, < 5 giây (nếu liên quan) | Không áp dụng | Màn xem báo cáo (khi trống có nút `"+ Ghi khoản chi"` mở thẳng `/add`). |

**Kết luận:** Cần sửa – thêm `adjustsFontSizeToFit` cho số tiền ở tâm `DonutChart.tsx:78` (`UI-BUG-04`), ẩn nút `"Hạn mức danh mục"` khi đang tải/lỗi ở `ReportScreen.tsx:291` (`UI-BUG-09`), và gắn icon cho tab `Báo cáo` (`UI-BUG-01`). *(Lưu ý thêm ở màn con US25 `ReportCategoryDetailScreen`: xoá giao dịch từ đây đang thiếu `Snackbar` Hoàn tác – xem `UI-BUG-02`).*

---

### 2.2 Review giao diện – US05 – `SettingsScreen` (mục Nhắc nhở & khung cài đặt)

Người review: Lê Thị Nhật Vy, Phạm Viết Hưng · Thiết bị: Kiểm tĩnh mã nguồn theo khung chuẩn 360 x 800 px (chờ kiểm trên điện thoại Android thật – mục 5) · Ngày: 05/12/2026

| # | Hạng mục | Kết quả | Ghi chú |
| :-: | :--- | :-: | :--- |
| 1 | Màu, cỡ chữ, bo góc đúng token (không viết cứng) | Cần sửa nhẹ | 0 mã hex, 0 `fontSize` viết cứng; khung cảnh báo quyền thông báo dùng đúng `colors.warningLight` và chữ `colors.warningText` (`SettingsScreen.tsx:260-268`). Còn 1 dòng viết cứng `fontWeight: '600'` tại `src/screens/SettingsScreen.tsx:268` (`warningActionLabel`) và 1 dòng tại `src/components/Snackbar.tsx:83` (`UI-BUG-03`). |
| 2 | Bố cục khớp frame Figma `SettingsScreen` và `docs/design/screens/SettingsScreen.md` | Đạt | `SettingsScreen.tsx:160-235` khớp đặc tả: `TopBar` `back-title` `"Cài đặt"`, mục `"Nhắc nhở"` chứa `ToggleRow`, khung cảnh báo khi hệ điều hành chặn thông báo, mục `"Về dữ liệu"`, mục `"Tiện ích mở rộng"` (US15 `"Chia tiền nhóm"`, US12 `"Vay mượn bạn bè"`), mục `"Khác"` chứa các `ListRow` (`"Thông tin dùng thử"`, `"Quyền riêng tư"`, `"Giới thiệu"`, `"Sao lưu & khôi phục"`, `"Xoá toàn bộ dữ liệu"` tone `danger`), dòng phiên bản ở cuối và hộp giải thích `ConfirmDialog` trước khi gọi hộp xin quyền của hệ điều hành (`SettingsScreen.tsx:95-98, 225-234`). |
| 3 | Chữ trên màn hình đúng nguyên văn đặc tả, tiếng Việt có dấu | Đạt | Khớp nguyên văn `SettingsScreen.md` mục 3, 4 và `figma-gap-report.md` A5: `"Cài đặt"`, `"Nhắc nhở"`, `"Nhắc ghi chép mỗi tối"`, `"Khoảng 21:00, chỉ nhắc khi hôm nay bạn chưa ghi khoản nào"`, hộp thoại `"Bật nhắc ghi chép?"` + `"Ví Khéo sẽ gửi 1 thông báo vào buổi tối để bạn nhớ ghi các khoản đã tiêu. Không quảng cáo."` + `"Bật nhắc"` / `"Để sau"`, cảnh báo `"Điện thoại đang chặn thông báo của Ví Khéo"` + `"Mở cài đặt điện thoại"`, `Snackbar` từ chối quyền `"Bạn có thể bật lại trong cài đặt điện thoại"` (`SettingsScreen.tsx:19`), lời mời sau khoản thứ 3 trên `HomeScreen` `"Muốn được nhắc ghi chép mỗi tối?"` + `"Bật"` (`HomeScreen.tsx:27, 81`), nội dung thông báo hệ điều hành `"Ví Khéo"` / `"Hôm nay bạn có khoản chi nào chưa ghi không?"` (`src/reminder/scheduler.ts:24-25`). |
| 4 | Vùng bấm >= 48 x 48 px | Đạt | Nút quay lại `TopBar` 48 x 48 (`TopBar.tsx:50-52`); cả hàng `ToggleRow` là vùng bấm `minHeight: 56` (`ToggleRow.tsx:53`); nút `"Mở cài đặt điện thoại"` có `minHeight: spacing.touch` (48px, rộng theo chuỗi 21 ký tự > 150px tại `SettingsScreen.tsx:263-268`); mọi `ListRow` có `minHeight: spacing.touch` (48px, `ListRow.tsx:28`). |
| 5 | Rộng 360px không vỡ, không cuộn ngang | Đạt | Toàn bộ màn hình đặt trong `ScrollView` dọc (`SettingsScreen.tsx:163`), `paddingHorizontal: spacing.page` (16px); trong `ToggleRow.tsx:61`, khối chữ dùng `flex: 1` để mô tả dài tự xuống dòng bên trái công tắc 52 x 32; `ConfirmDialog.tsx:69` bật `flexWrap: 'wrap'` cho hàng nút hành động. |
| 6 | Có trạng thái trống và trạng thái lỗi | Đạt | Đủ 4 trạng thái nghiệp vụ của đặc tả: tắt mặc định, đang bật, hộp giải thích trước khi xin quyền, và bật nhưng bị điện thoại chặn (`showBlockedCard` tại `SettingsScreen.tsx:157, 177-189`, tự ẩn và hẹn lại lịch khi người dùng cấp lại quyền từ cài đặt máy tại `SettingsScreen.tsx:62-65`). Khi lưu cài đặt hoặc hẹn lịch lỗi, khoá được mở lại và hiện `Snackbar` `"Chưa lưu được. Thử lại."` (`SettingsScreen.tsx:20, 109-116`). |
| 7 | Tiền đúng định dạng `35.000đ`, chi `−`, thu `+` | Không áp dụng | Màn hình cài đặt không hiển thị số tiền. |
| 8 | Ghi một khoản chi <= 3 thao tác, < 5 giây (nếu liên quan) | Không áp dụng | Màn hình cài đặt (chạm thông báo nhắc 21:00 điều hướng thẳng tới `/add` tại `src/app/_layout.tsx:32-36`). |

**Kết luận:** Duyệt có điều kiện – chỉ cần thay `fontWeight: '600'` viết cứng tại `src/screens/SettingsScreen.tsx:268` bằng token chữ (`UI-BUG-03`) và đo giờ nhận thông báo trên 2 điện thoại Android thật theo ADR-04.

---

### 2.3 Review giao diện – US06 – `EditTransactionSheet`

Người review: Lê Thị Nhật Vy, Phạm Viết Hưng · Thiết bị: Kiểm tĩnh mã nguồn theo khung chuẩn 360 x 800 px (chờ kiểm trên điện thoại Android thật – mục 5) · Ngày: 05/12/2026

| # | Hạng mục | Kết quả | Ghi chú |
| :-: | :--- | :-: | :--- |
| 1 | Màu, cỡ chữ, bo góc đúng token (không viết cứng) | Cần sửa nhẹ | `src/screens/EditTransactionSheet.tsx:555-581` dùng 100% token `colors.*`, `spacing.*`, `radius.*`, `typography.*` (0 mã hex, 0 `fontSize`, 0 `fontWeight` viết cứng trong file màn hình); chỉ vướng `fontWeight: '600'` ở các component con `QuickCategoryChip`, `SplitCategoriesSheet`, `TagPickerSheet`, `Snackbar` (`UI-BUG-03`). |
| 2 | Bố cục khớp frame Figma `EditTransactionSheet` và `docs/design/screens/EditTransactionSheet.md` | Cần sửa | Khớp đặc tả `EditTransactionSheet.md` mục 1 – 3 khi mở từ `HomeScreen` và `HistoryScreen`: tiêu đề `"Sửa khoản chi"` / `"Sửa khoản thu"` + nút `X`, dòng chỉ đọc `"Ghi lúc <HH:mm>, <Thứ> <dd/mm>"`, không có công tắc `Chi \| Thu`, không cho đổi ngày (BR-11), nút `"Lưu thay đổi"`, nút chữ `"Xoá khoản này"` màu `colors.dangerText` cách nút chính `marginTop: spacing.xl` (24px, `EditTransactionSheet.tsx:573`). **Có 2 vấn đề cần sửa:** (1) khi mở từ `ReportCategoryDetailScreen` (`from='report-detail'`), bấm `"Xoá khoản này"` xoá ngay không có hộp xác nhận và quay lại bằng `router.back()` không có `Snackbar` `"Hoàn tác"` 8 giây (`EditTransactionSheet.tsx:84, 390` – `UI-BUG-02`); (2) ghim cố định cả `"Lưu thay đổi"` + `"Xoá khoản này"` + `NumericKeypad` ở `footer` chiếm ~376px chiều dọc làm vùng cuộn còn ~292px trên màn 360 x 800 (`EditTransactionSheet.tsx:489-507`, liên quan `figma-gap-report.md` A3 – `UI-BUG-09`). |
| 3 | Chữ trên màn hình đúng nguyên văn đặc tả, tiếng Việt có dấu | Đạt | Khớp nguyên văn `EditTransactionSheet.md` mục 4: `"Sửa khoản chi"` / `"Sửa khoản thu"` (`EditTransactionSheet.tsx:398`); `"Ghi lúc <HH:mm>, <Thứ> <dd/mm>"` (`EditTransactionSheet.tsx:399`, `src/utils/date.ts:62-66`); `"Lưu thay đổi"` (`EditTransactionSheet.tsx:491`); `"Xoá khoản này"` (`EditTransactionSheet.tsx:504`); `"Bỏ thay đổi?"` / `"Bỏ"` / `"Tiếp tục sửa"` (`EditTransactionSheet.tsx:544-546`); `"Đã lưu thay đổi"` và `"Đã xoá khoản <số tiền>"` + `"Hoàn tác"` (`HomeScreen.tsx:108, 154-155`, `HistoryScreen.tsx:283, 329-330`). |
| 4 | Vùng bấm >= 48 x 48 px | Đạt | Nút đóng `TopBar` 48 x 48; `Button` `"Lưu thay đổi"` cao >= 48; nút `"Xoá khoản này"` có `minHeight: spacing.touch` (48px, rộng toàn hàng tại `EditTransactionSheet.tsx:574`); `NumericKeypad` mỗi phím cao >= 52; `QuickCategoryChip` >= 72; `NoteInput` >= 48; `OptionChip` và `TagPickerButton` >= 48. |
| 5 | Rộng 360px không vỡ, không cuộn ngang | Cần sửa nhẹ | Chiều ngang 360px không tràn (`ScrollView` dọc, `AmountInput` có `adjustsFontSizeToFit`, `chipRow` có `flexWrap: 'wrap'`). Về chiều dọc 800px, nên chuyển nút `"Xoá khoản này"` vào cuối `ScrollView` hoặc ẩn `NumericKeypad` cho tới khi chạm ô số tiền theo `figma-gap-report.md` A3 để `NoteInput` không bị khuất ngay lúc mở (`UI-BUG-09`). |
| 6 | Có trạng thái trống và trạng thái lỗi | Đạt | Khoản không tồn tại hoặc đã xoá mềm tự đóng sheet đúng 1 lần (`EditTransactionSheet.tsx:92-110`); lỗi đọc giao dịch hiện `TopBar` `"Sửa khoản"` + `EmptyState` `"Không tải được giao dịch."` + `"Thử lại"` (`EditTransactionSheet.tsx:127-135`); mới mở hoặc sửa rồi hoàn về giá trị gốc thì khoá `"Lưu thay đổi"` (`EditTransactionSheet.tsx:252-277, 493`); lỗi lưu/xoá giữ nguyên bản nháp và hiện `Snackbar` `"Chưa lưu được. Thử lại."` / `"Chưa xoá được. Thử lại."` ở đầu màn hình (`EditTransactionSheet.tsx:50-51, 510-517`). |
| 7 | Tiền đúng định dạng `35.000đ`, chi `−`, thu `+` | Đạt | Ô số tiền định dạng qua `formatMoney` (`AmountInput.tsx:37`); `Snackbar` sau khi xoá lấy đúng `tx.amount` gốc đã lưu (`EditTransactionSheet.tsx:391`, `HomeScreen.tsx:154`, `HistoryScreen.tsx:329`). |
| 8 | Ghi một khoản chi <= 3 thao tác, < 5 giây (nếu liên quan) | Không áp dụng | Màn sửa/xoá giao dịch đã ghi (bấm 1 chạm vào `TransactionItem` mở thẳng sheet). |

**Kết luận:** Cần sửa – bắt buộc bổ sung `Snackbar` `"Hoàn tác"` cho luồng xoá từ `ReportCategoryDetailScreen` (`UI-BUG-02`) và cải thiện chiều cao vùng cuộn trên màn 360 x 800 (`UI-BUG-09`).

---

### 2.4 Review giao diện – US08 (kèm US24 tìm kiếm & lọc) – `HistoryScreen`

Người review: Lê Thị Nhật Vy, Phạm Viết Hưng · Thiết bị: Kiểm tĩnh mã nguồn theo khung chuẩn 360 x 800 px (chờ kiểm trên điện thoại Android thật – mục 5) · Ngày: 05/12/2026

| # | Hạng mục | Kết quả | Ghi chú |
| :-: | :--- | :-: | :--- |
| 1 | Màu, cỡ chữ, bo góc đúng token (không viết cứng) | Cần sửa nhẹ | 0 mã hex, 0 `fontSize` viết cứng. Có 3 dòng viết cứng `fontWeight: '600'` tại `src/screens/HistoryScreen.tsx:659, 694, 712` và trong component con `CalendarSheet.tsx:165`, `TagChip.tsx:75`, `Snackbar.tsx:83` (`UI-BUG-03`). |
| 2 | Bố cục khớp frame Figma `HistoryScreen` và `docs/design/screens/HistoryScreen.md` | Cần sửa | Chế độ duyệt từng ngày khớp đặc tả `HistoryScreen.md` mục 1 – 3: `TopBar` `back-title` `"Lịch sử"`, `DateNavigator` mặc định mở hôm qua (hoặc hôm nay nếu mới cài hôm nay), kẹp biên `[minDate, today]`, bấm nhãn ngày mở `CalendarSheet`, dòng tổng ngày và `FlatList` `TransactionItem` bấm mở `EditTransactionSheet` (`from='history'`). Kèm thanh tìm kiếm & bộ lọc của US24 (`HistoryScreen.tsx:364-521`). **Lỗi đồng bộ tính năng:** vùng chọn bộ lọc `"Danh mục"` (`HistoryScreen.tsx:431`) và nhãn đang lọc (`HistoryScreen.tsx:349`) vẫn đọc mảng cứng `CATEGORIES` (6 danh mục hệ thống) thay vì `categories` từ `useCategoryList()` đã nạp ở dòng 225, nên không lọc được danh mục tự tạo của US23 (`UI-BUG-05`). Ngoài ra `TransactionItem` chưa hiện danh mục thu tự tạo (`UI-BUG-06`). |
| 3 | Chữ trên màn hình đúng nguyên văn đặc tả, tiếng Việt có dấu | Đạt | Khớp nguyên văn `HistoryScreen.md` mục 2, 4: `"Lịch sử"` (`HistoryScreen.tsx:358`), `"Hôm nay"` khi tiến tới ngày hiện tại (`HistoryScreen.tsx:527`), dòng tổng ngày `"Chi −215.000đ · Thu +0đ"` (chi = 0 hiện `"Chi 0đ"`, thu luôn có `+` tại `src/logic/historyDay.ts:57-62`), ngày trống `"Ngày này không có khoản nào"` (`HistoryScreen.tsx:44`), tìm kiếm không khớp `"Không tìm thấy khoản nào phù hợp"` + `"Xoá bộ lọc"` (`HistoryScreen.tsx:45-46`). Lưu ý nhỏ: `HistoryScreen.md` vẫn đang để trạng thái `"Đang làm – chờ cặp UI/UX duyệt"` và mục 5 chưa cập nhật US24. |
| 4 | Vùng bấm >= 48 x 48 px | Đạt | Nút quay lại `TopBar` 48 x 48; ô tìm kiếm `minHeight: 48`, nút xoá từ khoá 48 x 48, nút `"Lọc"` >= 48 x 48 (`HistoryScreen.tsx:628, 643, 645-646`); các `OptionChip` và `TagChip` lọc >= 48 x 48 (`HistoryScreen.tsx:683-684`, `TagChip.tsx:66`); nút `"Xoá bộ lọc"` >= 48 x 48 (`HistoryScreen.tsx:711`); `DateNavigator` hai mũi tên 48 x 48 và nhãn ngày `minHeight: 48` (`DateNavigator.tsx:65-72`); mỗi ô ngày `CalendarSheet` trên màn 360px có rộng `(360 - 24) / 7 = 48px` và `minHeight: 48px` (`CalendarSheet.tsx:133, 155`). |
| 5 | Rộng 360px không vỡ, không cuộn ngang | Đạt | Thanh tìm kiếm co giãn `flex: 1`; bảng bộ lọc giới hạn `maxHeight: 320` có `ScrollView` riêng và các dòng chip đều `flexWrap: 'wrap'` (`HistoryScreen.tsx:672, 681, 697`); `DateNavigator` cắt 1 dòng gọn gàng (`DateNavigator.tsx:38`); lưới lịch 7 cột vừa khít 336px (`7 x 48px`). |
| 6 | Có trạng thái trống và trạng thái lỗi | Đạt | Ngày trống hiện chữ `"Ngày này không có khoản nào"` không kèm nút hành động đúng `HistoryScreen.md` mục 2 (`HistoryScreen.tsx:538-542`); lọc không có kết quả hiện `EmptyState` + nút `"Xoá bộ lọc"` (`HistoryScreen.tsx:497`); lỗi đọc `appMeta`, lỗi đọc ngày hoặc lỗi đọc dữ liệu tìm kiếm đều hiện `EmptyState` `"Không tải được dữ liệu. Thử lại."` + `"Thử lại"` (`HistoryScreen.tsx:361, 495, 523`); xoá khoản từ lịch sử có đủ `Snackbar` `"Hoàn tác"` 8 giây và xử lý lỗi hoàn tác (`HistoryScreen.tsx:289-335`). |
| 7 | Tiền đúng định dạng `35.000đ`, chi `−`, thu `+` | Đạt | Dòng tổng ngày (`src/logic/historyDay.ts:60-62`), dòng tổng kết quả lọc (`HistoryScreen.tsx:501`), `Snackbar` xoá khoản (`HistoryScreen.tsx:329`) và từng `TransactionItem` đều dùng `formatMoney` đúng dấu `−` / `+`. |
| 8 | Ghi một khoản chi <= 3 thao tác, < 5 giây (nếu liên quan) | Không áp dụng | Màn xem và tra cứu lịch sử giao dịch. |

**Kết luận:** Cần sửa – cập nhật bộ lọc danh mục ở `src/screens/HistoryScreen.tsx:349, 431` dùng danh sách danh mục động của US23 (`UI-BUG-05`), xử lý hiển thị danh mục thu ở `TransactionItem` (`UI-BUG-06`) và thay `fontWeight: '600'` viết cứng (`UI-BUG-03`).

---

### 2.5 Review giao diện – US19 – `TrialInfoScreen`

Người review: Lê Thị Nhật Vy, Phạm Viết Hưng · Thiết bị: Kiểm tĩnh mã nguồn theo khung chuẩn 360 x 800 px (chờ kiểm trên điện thoại Android thật – mục 5) · Ngày: 05/12/2026

| # | Hạng mục | Kết quả | Ghi chú |
| :-: | :--- | :-: | :--- |
| 1 | Màu, cỡ chữ, bo góc đúng token (không viết cứng) | Đạt | `src/screens/TrialInfoScreen.tsx:93-126` dùng 100% token `colors.*`, `spacing.*`, `radius.*`, `shadow`, `typography.*` (0 mã hex, 0 `fontSize`, 0 `fontWeight` viết cứng; lưu ý nhỏ `DOT_SIZE / 2` cho chấm tròn 32px đồng đương `radius.pill`). |
| 2 | Bố cục khớp frame Figma `TrialInfoScreen` và `docs/design/screens/TrialInfoScreen.md` | Đạt | Khớp 100% `TrialInfoScreen.md` mục 1: `TopBar` `back-title` `"Thông tin dùng thử"`, thẻ tổng kết nền `colors.primaryLight` với số `<x>/<n> ngày` kiểu `hero` màu `colors.primary`, hàng 7 chấm tròn 32px (`colors.success` / `colors.border`) kèm nhãn thứ `T2 … CN`, thẻ 3 dòng thông tin có vạch ngăn cách và dòng ghi chú cuối trang. Tuyệt đối không hiển thị bất kỳ số tiền, danh mục hay ghi chú nào (đúng BR-126). |
| 3 | Chữ trên màn hình đúng nguyên văn đặc tả, tiếng Việt có dấu | Đạt | Khớp từng chữ với `TrialInfoScreen.md` mục 4: `"Thông tin dùng thử"`, `"Bạn đã dùng Ví Khéo <n> ngày"`, `"<x>/<n> ngày"`, `"có ghi ít nhất 1 khoản"`, `"Ngày bắt đầu"`, `"Ngày thứ 7"`, `"Ngày thứ 7 có ghi"` (`"Có"` / `"Không"` / `"Chưa tới"`), `"Màn này không hiện số tiền. Khi nhóm hỏi, bạn chỉ cần chụp màn hình này gửi lại."` (`TrialInfoScreen.tsx:16-20, 30, 39-47, 57-61`). |
| 4 | Vùng bấm >= 48 x 48 px | Đạt | Phần tử tương tác duy nhất trên màn bình thường là nút quay lại của `TopBar` kích thước 48 x 48 (`TopBar.tsx:50-52`); ở trạng thái lỗi, nút `"Thử lại"` của `EmptyState` cao >= 48 (`Button.tsx:56`). Các hàng thông tin tĩnh cũng giữ `minHeight: spacing.touch` (48px, `TrialInfoScreen.tsx:116`). |
| 5 | Rộng 360px không vỡ, không cuộn ngang | Đạt | Bọc trong `ScrollView` dọc (`TrialInfoScreen.tsx:35`); số Hero `<x>/<n> ngày` có `numberOfLines={1}` + `adjustsFontSizeToFit` (`TrialInfoScreen.tsx:58`); hàng 7 chấm tròn rộng `7 x 32 = 224px` nằm thoải mái trong `360 - 32 = 328px` (`dotCell` dùng `flex: 1`, trung bình ~46,8px/cột cho chấm 32px không chồng lấp). |
| 6 | Có trạng thái trống và trạng thái lỗi | Đạt | Dùng chưa đủ 7 ngày hiện `"Chưa tới"` (`TrialInfoScreen.tsx:19, 43`); ngày mở đầu tiên có 0 khoản chi hiện `"0/1 ngày"` và 7 chấm xám `colors.border`; lỗi đọc dữ liệu hiện `EmptyState` `"Không tải được dữ liệu. Thử mở lại app."` + nút `"Thử lại"` (`TrialInfoScreen.tsx:32-33`). |
| 7 | Tiền đúng định dạng `35.000đ`, chi `−`, thu `+` | Không áp dụng | Màn hình cố ý không hiện số tiền để bảo vệ quyền riêng tư người dùng thử (BR-126). |
| 8 | Ghi một khoản chi <= 3 thao tác, < 5 giây (nếu liên quan) | Không áp dụng | Màn xem thống kê ngày ghi chép phục vụ đo giả định A4. |

**Kết luận:** Duyệt – đạt trọn vẹn toàn bộ tiêu chí thiết kế và quy tắc bảo mật dữ liệu dùng thử BR-126.

---

### 2.6 Review giao diện – US20 – `PrivacyScreen`, `AboutScreen` & `DeleteAllDataScreen`

Người review: Lê Thị Nhật Vy, Phạm Viết Hưng · Thiết bị: Kiểm tĩnh mã nguồn theo khung chuẩn 360 x 800 px (chờ kiểm trên điện thoại Android thật – mục 5) · Ngày: 05/12/2026

| # | Hạng mục | Kết quả | Ghi chú |
| :-: | :--- | :-: | :--- |
| 1 | Màu, cỡ chữ, bo góc đúng token (không viết cứng) | Đạt | Cả 3 file `src/screens/PrivacyScreen.tsx:50-62`, `src/screens/AboutScreen.tsx:60-94`, `src/screens/DeleteAllDataScreen.tsx:131-146` và component `src/components/TextField.tsx:67-82` chỉ dùng token `colors.*`, `spacing.*`, `radius.*`, `shadow`, `typography.*` (0 mã hex, 0 `fontSize`, 0 `fontWeight` viết cứng; chỉ `Snackbar.tsx:83` dùng ở `DeleteAllDataScreen` có `fontWeight: '600'` – `UI-BUG-03`). Lưu ý đồng bộ tài liệu: biến thể `variant="danger"` của `Button` dùng ở `DeleteAllDataScreen.tsx:113` đã có trong `Button.tsx:6` và `DeleteAllDataScreen.md:18` nhưng chưa được liệt kê vào dòng mô tả `Button` ở `.agents/skills/design-system/SKILL.md:168` (`UI-BUG-09`). |
| 2 | Bố cục khớp frame Figma và đặc tả `PrivacyScreen.md`, `AboutScreen.md`, `DeleteAllDataScreen.md` | Đạt | `PrivacyScreen.tsx:33-46`: `TopBar` + 4 thẻ nội dung nối tiếp. `AboutScreen.tsx:25-56`: `TopBar` + khối logo 72 x 72 nền `colors.primary` có `Icon` `wallet` 36px + tên `"Ví Khéo"` + phiên bản + thẻ mô tả + thẻ 3 dòng thông tin nhóm/môn/giảng viên. `DeleteAllDataScreen.tsx:85-127`: `TopBar` + khung cảnh báo nền `colors.warningLight` viền `colors.danger` có `Icon` `warning` + `TextField` xác nhận + `Button` `danger` khoá cho tới khi gõ đúng, xoá xong gọi `router.replace('/onboarding')` và `bootstrap.retry()` (`DeleteAllDataScreen.tsx:80-81`). |
| 3 | Chữ trên màn hình đúng nguyên văn đặc tả, tiếng Việt có dấu | Cần sửa nhẹ | `PrivacyScreen.tsx:9-26` và `AboutScreen.tsx:13-17, 33-40` khớp từng chữ với `PrivacyScreen.md` mục 4 và `AboutScreen.md` mục 4. Riêng `DeleteAllDataScreen.tsx:102` giữ `helperText="Gõ chính xác, có dấu"` theo dòng cũ `DeleteAllDataScreen.md:45`, trong khi quyết định Q20 (`DeleteAllDataScreen.md:26, 52` và `src/logic/deleteConfirm.ts:6-9`) đã cho phép gõ cả `"XOÁ"` lẫn `"XOA"` không dấu để tránh kẹt trên máy không có bộ gõ tiếng Việt (`UI-BUG-08`). |
| 4 | Vùng bấm >= 48 x 48 px | Đạt | Nút quay lại `TopBar` trên cả 3 màn 48 x 48; ô nhập `TextField` có `minHeight: spacing.touch` (48px, `TextField.tsx:72`); `Button` `"Xoá toàn bộ dữ liệu"` có `minHeight: spacing.touch` (48px, `Button.tsx:56`). |
| 5 | Rộng 360px không vỡ, không cuộn ngang | Đạt | Cả 3 màn đều bọc trong `ScrollView` dọc với `paddingHorizontal: spacing.page` (16px); `DeleteAllDataScreen.tsx:88` có `KeyboardAvoidingView`; `warningTitle` và `infoValue` đều có `flex: 1` để xuống dòng an toàn trên màn 360px (`AboutScreen.tsx:93`, `DeleteAllDataScreen.tsx:144`). |
| 6 | Có trạng thái trống và trạng thái lỗi | Đạt | `PrivacyScreen` và `AboutScreen` là màn tĩnh không phụ thuộc truy vấn bất đồng bộ. `DeleteAllDataScreen` khoá nút xoá khi ô trống hoặc gõ sai (`!isDeleteConfirmValid(confirmText)` tại `DeleteAllDataScreen.tsx:115`), chặn nút Back trong lúc đang xoá (`usePreventRemove` tại `DeleteAllDataScreen.tsx:46`), chống bấm đúp bằng `deletingRef`, và hiện `Snackbar` `"Chưa xoá được dữ liệu. Thử lại."` ở đầu màn nếu lỗi (`DeleteAllDataScreen.tsx:18, 120-126`). |
| 7 | Tiền đúng định dạng `35.000đ`, chi `−`, thu `+` | Không áp dụng | Cả 3 màn hình đều không hiển thị số tiền. |
| 8 | Ghi một khoản chi <= 3 thao tác, < 5 giây (nếu liên quan) | Không áp dụng | Nhóm màn thông tin quyền riêng tư, giới thiệu và xoá toàn bộ dữ liệu. |

**Kết luận:** Duyệt có điều kiện – cần cập nhật dòng gợi ý `helperText` trên `DeleteAllDataScreen.tsx:102` (và `DeleteAllDataScreen.md:45`) cho khớp quyết định Q20 (`UI-BUG-08`).

---

## 3. Soát đồng bộ toàn app trước demo (Sprint 3 Pre-Demo Audit)

Phạm vi quét tĩnh 100% mã nguồn giao diện hiện có trong nhánh:
- **`src/screens/`:** 31 file (`SplashScreen.tsx` + 30 màn hình và bottom sheet tương tác của cả R1, R1.5 và R2).
- **`src/components/`:** 43 file component.
- **`src/app/`:** 32 file điều hướng Expo Router (`_layout.tsx`, `(tabs)/_layout.tsx` và 30 route màn hình).
- **`src/theme/`:** 3 file token (`colors.ts`, `spacing.ts`, `typography.ts`) và `src/utils/formatMoney.ts`.

### 3.1 Bảng tổng kết 8 tiêu chí đồng bộ toàn ứng dụng

| # | Tiêu chí kiểm tra | Phạm vi quét | Kết quả | Bằng chứng xác thực (`file:dòng`) |
| :-: | :--- | :--- | :-: | :--- |
| 1 | **Token màu sắc** (`colors.*`, không viết cứng mã màu) | Toàn bộ `src/` ngoài `src/theme/` | **Đạt** | **0** mã hex (`#...`), **0** `rgb(`/`rgba(`, **0** `hsl(`, **0** màu chữ tên tiếng Anh ngoài `src/theme/colors.ts` và `src/theme/spacing.ts:23`. Không nơi nào dùng `colors.warning` (`#F59E0B`) làm màu chữ trên nền trắng (`colors.warning` chỉ dùng cho thanh `ProgressBar.tsx:18` và icon tia chớp `StreakCard.tsx:18`). Ghi chú chuẩn bị cho Dark Mode (US26): `SegmentedControl.tsx:64` và `Snackbar.tsx:81` đang dùng `colors.bgCard` thay vì `colors.onPrimary` cho chữ trắng (`UI-BUG-09`). |
| 2 | **Token kiểu chữ** (`typography.*`, không viết cứng `fontSize`, `fontFamily`, `fontWeight`) | `src/screens/`, `src/components/`, `src/app/` | **Cần sửa** | **0** `fontSize`, **0** `fontFamily`, **0** `lineHeight` viết cứng ngoài `src/theme/typography.ts`. Tuy nhiên có **25 vị trí** viết cứng `fontWeight: '600'` tại 7 màn hình và 13 component do `src/theme/typography.ts` chưa chép 2 token `bodyStrong` (14px/600) và `captionStrong` (12px/600) từ `.agents/skills/design-system/SKILL.md:141-145` (xem bảng kê đầy đủ ở mục 3.2 và `UI-BUG-03`). |
| 3 | **Icon & Thanh điều hướng dưới (`TabBar`)** | `src/app/(tabs)/_layout.tsx`, `src/components/Icon.tsx`, toàn bộ JSX | **Cần sửa** | (1) `src/app/(tabs)/_layout.tsx:16-18` **thiếu `tabBarIcon`** trên cả 3 tab `Trang chủ`, `Ngân sách`, `Báo cáo` (`UI-BUG-01`). (2) `src/components/Icon.tsx:4-22` có đủ **18 icon** nét 2px dựng bằng `View` (không emoji) khớp `.agents/skills/design-system/SKILL.md:175` (`an_uong`, `di_chuyen`, `nha_tro`, `hoc_tap`, `mua_sam`, `khac`, `wallet`, `close`, `plus`, `backspace`, `back`, `settings`, `chevronLeft`, `chevronRight`, `bolt`, `target`, `lock`, `warning`), nhưng chưa có icon biểu đồ cho tab `Báo cáo` (và chưa tách icon riêng cho `Trang chủ` ngoài `nha_tro`). (3) Không có màn hình nào dùng ký tự mũi tên ASCII/Unicode thô thay cho `Icon` trên nút điều hướng (chỉ có dấu `›` nối tên cha – tên con trong `CategoryMergeDialog.tsx:24` và dấu `+` trong nhãn chữ nút `"+ Ghi khoản chi"`, `"+ Thêm"` đúng nguyên văn đặc tả). |
| 4 | **Vùng bấm tối thiểu >= 48 x 48 px** | Toàn bộ 85 điểm dùng `Pressable`, `TextInput` trong `src/` | **Đạt** | Mọi phần tử tương tác thực sự đều đạt chiều cao và chiều rộng vùng chạm >= 48px (`spacing.touch = 48`): `Button` (`minHeight: 48, minWidth: 48` – `Button.tsx:56-57`), `Fab` (`minHeight: 56` – `Fab.tsx:27`), `TopBar` `iconButton` (`48 x 48` – `TopBar.tsx:51-52`), `HomeScreen` `settingsButton` (`48 x 48` – `HomeScreen.tsx:312-313`), `NumericKeypad` (`minHeight: 52` – `NumericKeypad.tsx:22, 59`), `QuickCategoryChip` (`minHeight: 72` – `QuickCategoryChip.tsx:112`), `SegmentedControl` (`minHeight: 48` – `SegmentedControl.tsx:57`), `ToggleRow` (`minHeight: 56` – `ToggleRow.tsx:53`), `ListRow` (`minHeight: 48` – `ListRow.tsx:28`), `TransactionItem` (`minHeight: 64` – `TransactionItem.tsx:93`), `DateNavigator` (`48 x 48` và `minHeight: 48` – `DateNavigator.tsx:65-72`), `CalendarSheet` (`dayCell` rộng `(360 - 24) / 7 = 48px`, `minHeight: 48` bọc ngoài vòng tròn trang trí 40px – `CalendarSheet.tsx:155-158`), `FrequencyPicker` (`dayCell` `48 x 48` bọc vòng 40px – `FrequencyPicker.tsx:105-108`), `RecurringFormScreen` (`remindCell` `48 x 48` bọc vòng 40px – `RecurringFormScreen.tsx:346-349`), `CategoryFormScreen` (`cell` `48 x 48` bọc ô màu 28px – `CategoryFormScreen.tsx:402, 426-435`), `TagChip` (`size="md"` bấm được có `minHeight: 48, minWidth: 48`; `size="sm"` dưới `TransactionItem` là `View` chỉ đọc không bấm – `TagChip.tsx:38-39, 66`). |
| 5 | **An toàn bố cục 360px (ngang & dọc)** | Toàn bộ 31 file `src/screens/` & 43 file `src/components/` | **Cần sửa nhẹ** | Không có màn hình nào cuộn ngang ngoài ý muốn trên chiều rộng 360px; các hàng chip đều bật `flexWrap: 'wrap'` và các dòng tên dài có `flex: 1`, `minWidth: 0`, `numberOfLines={1}`. Tuy nhiên có 3 điểm cần chỉnh: (1) số tiền ở tâm `DonutChart.tsx:78` rộng 136px thiếu `adjustsFontSizeToFit` (`UI-BUG-04`); (2) `EditTransactionSheet.tsx:489-507` ghim cả nút xoá và bàn phím số làm vùng cuộn còn ~292px trên chiều cao 800px (`UI-BUG-09`); (3) `RecurringItem.tsx:75` để `numberOfLines={2}` thay vì `1` như `design-system` mục 4.3 (`UI-BUG-09`). |
| 6 | **Định dạng tiền tệ (`formatMoney`)** | Toàn bộ `src/` | **Đạt** | **0** chỗ gọi `toLocaleString` hay `Intl.NumberFormat`; **0** chỗ ghép dấu gạch ngang ASCII `-` trước số tiền. Mọi hiển thị tiền đều đi qua `src/utils/formatMoney.ts:1-5` (`35.000đ`, khoản chi dấu trừ toán học `−` `U+2212`, khoản thu dấu `+`). |
| 7 | **Trạng thái trống (`EmptyState`) & trạng thái lỗi** | Toàn bộ 31 file `src/screens/` | **Cần sửa** | Mọi màn hình có dữ liệu bất đồng bộ đều xử lý trạng thái trống và lỗi đọc/ghi, kèm khoá đồng bộ `useRef` chống bấm đúp. Phát hiện **3 lỗi nghiệp vụ giao diện**: (1) xoá khoản từ `ReportCategoryDetailScreen` thiếu cả hộp xác nhận lẫn `Snackbar` `"Hoàn tác"` (`UI-BUG-02`); (2) `RecurringListScreen.tsx:20, 95` và `RecurringFormScreen.tsx:231` hiện nhầm `"Chưa lưu được. Thử lại."` khi lỗi **tải** dữ liệu (`UI-BUG-07`); (3) `ReportScreen.tsx:291` vẫn hiện nút `"Hạn mức danh mục"` khi đang tải hoặc báo lỗi (`UI-BUG-09`). |
| 8 | **Tiếng Việt có dấu & Không emoji** | Toàn bộ `src/` | **Cần sửa nhẹ** | **0** emoji trên toàn bộ `src/`. Toàn bộ nhãn giao diện tiếng Việt có dấu đầy đủ. Phát hiện **1 chỗ lệch câu hướng dẫn**: `DeleteAllDataScreen.tsx:102` vẫn ghi `"Gõ chính xác, có dấu"` dù Q20 đã chấp nhận cả `XOÁ` và `XOA` không dấu (`UI-BUG-08`); đồng thời danh mục tự tạo US23 chưa đồng bộ sang bộ lọc `HistoryScreen`, `RecurringFormScreen`/`RecurringItem` (`UI-BUG-05`) và dòng khoản thu của `TransactionItem` (`UI-BUG-06`). |

### 3.2 Bảng kê đầy đủ 25 vị trí viết cứng `fontWeight: '600'` ngoài `src/theme/typography.ts`

| # | Vị trí (`file:dòng`) | Style | Ngữ cảnh hiển thị |
| :-: | :--- | :--- | :--- |
| 1 | `src/screens/CategoryFormScreen.tsx:423` | `pillTextSelected` | Chip chọn danh mục cha đang chọn (14px) |
| 2 | `src/screens/DebtDetailScreen.tsx:297` | `historyAmount` | Số tiền trong lịch sử trả nợ (14px) |
| 3 | `src/screens/DebtDetailScreen.tsx:306` | `deleteText` | Nút chữ `"Xoá"` lần trả nợ (14px) |
| 4 | `src/screens/DebtFormScreen.tsx:278` | `dateValue` | Giá trị ngày vay / hạn trả (14px) |
| 5 | `src/screens/GoalDetailScreen.tsx:276` | `historyAmount` | Số tiền lịch sử góp/rút mục tiêu (14px) |
| 6 | `src/screens/GoalFormScreen.tsx:265` | `dateValue` | Giá trị hạn mục tiêu (14px) |
| 7 | `src/screens/HistoryScreen.tsx:659` | `filterLabelActive` | Chữ nút `"Lọc"` khi đang mở/có bộ lọc (14px) |
| 8 | `src/screens/HistoryScreen.tsx:694` | `optionTextSelected` | Chip tuỳ chọn đang chọn trong bảng lọc lịch sử (14px) |
| 9 | `src/screens/HistoryScreen.tsx:712` | `clearLabel` | Nút chữ `"Xoá bộ lọc"` (14px) |
| 10 | `src/screens/RecurringFormScreen.tsx:359` | `remindTextSelected` | Số ngày nhắc trước hạn đang chọn (14px) |
| 11 | `src/screens/SettingsScreen.tsx:268` | `warningActionLabel` | Nút `"Mở cài đặt điện thoại"` khi bị chặn quyền (14px) |
| 12 | `src/components/CalendarSheet.tsx:165` | `dayTextSelected` | Số ngày đang chọn trên lịch tháng (14px) |
| 13 | `src/components/CategoryBudgetRow.tsx:101` | `chipText` | Nhãn trạng thái hạn mức danh mục (12px) |
| 14 | `src/components/CategoryBudgetSheet.tsx:198` | `alertTextSelected` | Chip ngưỡng cảnh báo `70% / 80% / 90%` đang chọn (14px) |
| 15 | `src/components/CategoryMergeDialog.tsx:152` | `optionTextSelected` | Danh mục đích đang chọn khi gộp (14px) |
| 16 | `src/components/DebtCard.tsx:100` | `text` | Nhãn chip trạng thái khoản vay (12px) |
| 17 | `src/components/FrequencyPicker.tsx:115` | `dayTextSelected` | Ngày trong tháng đang chọn cho chu kỳ tháng (14px) |
| 18 | `src/components/QuickCategoryChip.tsx:124` | `manageText` | Ô `"Tuỳ chỉnh"` cuối lưới danh mục (12px) |
| 19 | `src/components/QuickCategoryChip.tsx:126` | `nameSelected` | Tên danh mục đang chọn trên lưới chip (12px) |
| 20 | `src/components/Snackbar.tsx:83` | `actionLabel` | Nút hành động `"Hoàn tác"` / `"Bật"` / `"Thử lại"` trên `Snackbar` (14px) |
| 21 | `src/components/SplitCategoriesSheet.tsx:448` | `pickerNameSelected` | Chip danh mục phần chia đang chọn (12px) |
| 22 | `src/components/SplitCategoriesSheet.tsx:495` | `chipLabelActive` | `OptionChip` khi đang bật dưới ô ghi chú (14px) |
| 23 | `src/components/StatusChip.tsx:55` | `text` | Nhãn trạng thái mục tiêu tiết kiệm (12px) |
| 24 | `src/components/TagChip.tsx:75` | `textSelected` | Nhãn `#tag` đang chọn (14px) |
| 25 | `src/components/TagPickerSheet.tsx:279` | `triggerLabelActive` | Nút `"Gắn nhãn (k)"` khi đã có nhãn (14px) |

### 3.3 Tóm tắt rà soát 17 màn hình mở rộng lớp R2 đã có trong `src/screens/`

Ngoài 14 màn hình R1/R1.5 ở mục 1 và mục 2, 17 màn hình R2 còn lại trong `src/screens/` đã được kiểm tra từng file:
- **Sao lưu (`BackupScreen.tsx` – US10):** Đạt token, vùng bấm >= 48px, có hộp xác nhận `ConfirmDialog` trước khi khôi phục, cảnh báo `ERR_IMPORT_NEWER_SCHEMA` bằng khung `colors.warningLight` + `Icon` `warning` (`BackupScreen.tsx:222-227`).
- **Định kỳ (`RecurringListScreen.tsx`, `RecurringFormScreen.tsx` – US09a/b):** Đạt vùng bấm >= 48px (`remindCell` 48 x 48, `FrequencyPicker` 48 x 48); vướng lỗi thông báo khi tải thất bại (`UI-BUG-07`), chưa nối danh mục tự tạo US23 (`UI-BUG-05`) và `RecurringItem.tsx:75` cắt sau 2 dòng thay vì 1 dòng (`UI-BUG-09`).
- **Báo cáo chi tiết danh mục (`ReportCategoryDetailScreen.tsx` – US25):** Đạt token, hỗ trợ gộp danh mục con vào cha (BR-43) và `adjustsFontSizeToFit` cho tổng chi (`ReportCategoryDetailScreen.tsx:187`); vướng mất `Snackbar` `"Hoàn tác"` khi xoá khoản chi qua `EditTransactionSheet` (`UI-BUG-02`).
- **Mục tiêu tiết kiệm (`GoalListScreen.tsx`, `GoalFormScreen.tsx`, `GoalDetailScreen.tsx` – US11):** Đạt token màu, vùng bấm >= 48px, có `EmptyState` trống/lỗi/không tìm thấy, chặn rút vượt số đã góp ở `ContributeSheet.tsx:99-100`, hộp xác nhận huỷ mục tiêu rõ hệ quả (`GoalDetailScreen.tsx:219-227`); chỉ vướng 2 chỗ `fontWeight: '600'` (`UI-BUG-03`).
- **Danh mục tự tạo & hạn mức danh mục (`CategoryManageScreen.tsx`, `CategoryFormScreen.tsx`, `CategoryBudgetScreen.tsx` – US23, US14):** Đạt vùng bấm >= 48px (`moveButton` 48 x 48, ô chọn icon/màu `cell` 48 x 48), khoá đúng danh mục hệ thống (US23 AC3), có hoàn tác gộp 24 giờ (`CategoryManageScreen.tsx:216-223`) và cảnh báo khi tổng hạn mức danh mục vượt ngân sách tháng (`CategoryBudgetScreen.tsx:154-160`).
- **Chia tiền nhóm (`SplitGroupListScreen.tsx`, `SplitGroupFormScreen.tsx`, `SplitGroupDetailScreen.tsx`, `SettleUpScreen.tsx` – US15):** Đạt token màu, vùng bấm >= 48px, xếp chồng tối đa 2 `MemberAvatar` lệch `-12px` đúng `design-system` mục 4.3 (`SplitGroupListScreen.tsx:15-16, 50`), không thu SĐT thành viên.
- **Vay mượn bạn bè (`DebtListScreen.tsx`, `DebtFormScreen.tsx`, `DebtDetailScreen.tsx` – US12):** Đạt token màu, vùng bấm >= 48px, ghi rõ `"Vay mượn không làm đổi hạn mức chi tiêu hôm nay"` (`DebtListScreen.tsx:19, 107`), chặn trả vượt `ERR_DEBT_OVERPAY` (`DebtPaymentSheet.tsx:83-85`), xoá nợ có công tắc ghi chi danh mục Khác cho chiều `OWED_TO_ME` (`DebtForgiveDialog.tsx:41-47`).

---

## 4. Danh sách lỗi giao diện cần tạo thẻ mới trên Trello (mục 2 checklist thẻ Sprint 3)

Danh sách dưới đây gồm **9 lỗi giao diện xác thực** (2 mức Cao, 5 mức Trung bình, 2 mức Thấp) đã được ghi thành **3 thẻ lỗi mới** ở cột `Sprint 3 · 30/11–06/12` trên bảng Trello (nhãn `Giao diện – Phát, Nghĩa`):

- **Thẻ 1 (`UI-BUG-01`, `UI-BUG-03`):** https://trello.com/c/p4S8C8qD
- **Thẻ 2 (`UI-BUG-02`, `UI-BUG-04`, `UI-BUG-05`, `UI-BUG-06`):** https://trello.com/c/CjU5nddn
- **Thẻ 3 (`UI-BUG-07`, `UI-BUG-08`, `UI-BUG-09`):** https://trello.com/c/e4odIjYv

### `UI-BUG-01` – Thanh điều hướng dưới (`Tabs`) thiếu icon trên cả 3 tab `Trang chủ`, `Ngân sách`, `Báo cáo`
- **Tiêu đề thẻ Trello:** `[UI-BUG-01] Bổ sung tabBarIcon 24x24 cho 3 tab chính ở (tabs)/_layout.tsx`
- **Mức độ:** Cao (ảnh hưởng trực tiếp ấn tượng thị giác đầu tiên khi mở app demo)
- **Vị trí:** `src/app/(tabs)/_layout.tsx:16-18`, `src/components/Icon.tsx:4-22`, `.agents/skills/design-system/SKILL.md:170, 175`
- **Hiện tại vs Kỳ vọng:**
  - *Hiện tại:* Ba `Tabs.Screen` (`index`, `budget`, `report`) chỉ truyền `title`, không truyền `tabBarIcon`, làm thanh tab dưới thiếu biểu tượng (chỉ hiện chữ 12px dưới ô icon trống). Ngoài ra `Icon.tsx` chưa có icon biểu đồ cho tab `Báo cáo`.
  - *Kỳ vọng:* Ba tab hiển thị đủ icon nét 2px cỡ 24 x 24 đồng bộ `design-system` mục 4.3, đổi màu theo `colors.primary` (đang chọn) và `colors.textSecondary` (chưa chọn).
- **Gợi ý sửa:** Thêm icon `home` và `report` vào `.agents/skills/design-system/SKILL.md` mục 4.3 và `src/components/Icon.tsx` (tab `Ngân sách` dùng `wallet`), sau đó khai báo `tabBarIcon: ({ color }) => <Icon name="..." color={color} />` cho cả 3 `Tabs.Screen` trong `src/app/(tabs)/_layout.tsx:16-18`.

### `UI-BUG-02` – Xoá giao dịch từ `ReportCategoryDetailScreen` không có hộp xác nhận và mất luôn thanh `Snackbar` "Hoàn tác" 8 giây
- **Tiêu đề thẻ Trello:** `[UI-BUG-02] Thêm Snackbar Hoàn tác 8 giây khi xoá/sửa khoản từ ReportCategoryDetailScreen`
- **Mức độ:** Cao (rủi ro mất dữ liệu khi bấm nhầm không thể hoàn tác)
- **Vị trí:** `src/screens/EditTransactionSheet.tsx:84, 361-362, 390-391`, `src/screens/ReportCategoryDetailScreen.tsx:197-200`
- **Hiện tại vs Kỳ vọng:**
  - *Hiện tại:* `EditTransactionSheet` xoá mềm ngay lập tức khi chạm `"Xoá khoản này"` (không mở hộp xác nhận vì dựa vào `Snackbar` `"Hoàn tác"` ở màn gọi). Nhưng khi mở từ `ReportCategoryDetailScreen` (`from='report-detail'`), `EditTransactionSheet` chỉ gọi `router.back()` không trả `deletedId`/`deletedAmount`/`edited`, còn `ReportCategoryDetailScreen` không gắn `Snackbar`.
  - *Kỳ vọng:* Xoá khoản từ `ReportCategoryDetailScreen` phải hiện `Snackbar` `"Đã xoá khoản <số tiền>"` kèm nút `"Hoàn tác"` trong 8 giây (và `"Đã lưu thay đổi"` khi sửa), đúng quy tắc an toàn của `design-system` mục 4.3.
- **Gợi ý sửa:** Truyền `edited` / `deletedId` / `deletedAmount` về `/report-category` (hoặc lưu qua store thông báo tạm) và gắn `Snackbar` + logic `restoreTransaction` + `syncReminders` trên `ReportCategoryDetailScreen.tsx` tương tự `HistoryScreen.tsx:280-335`.

### `UI-BUG-03` – Viết cứng `fontWeight: '600'` tại 25 vị trí ngoài `src/theme/typography.ts`
- **Tiêu đề thẻ Trello:** `[UI-BUG-03] Chép token bodyStrong/captionStrong vào src/theme/typography.ts và gỡ 25 chỗ viết cứng fontWeight: '600'`
- **Mức độ:** Trung bình (vi phạm quy tắc không viết cứng `fontWeight` của `design-system` mục 6)
- **Vị trí:** `src/theme/typography.ts:9-15` và 25 vị trí liệt kê chi tiết tại mục 3.2 (gồm `src/screens/SettingsScreen.tsx:268`, `src/screens/HistoryScreen.tsx:659, 694, 712`, `src/components/QuickCategoryChip.tsx:124, 126`, `src/components/Snackbar.tsx:83`, `src/components/CalendarSheet.tsx:165` và 17 vị trí ở màn/component R2).
- **Hiện tại vs Kỳ vọng:**
  - *Hiện tại:* `.agents/skills/design-system/SKILL.md:141-145` đã có 2 vai trò chữ `bodyStrong` (14px/600/20px) và `captionStrong` (12px/600/16px), nhưng `src/theme/typography.ts` mới khai báo `body` (14/400) và `caption` (12/400) nên 25 nơi đang ghi đè `fontWeight: '600'` trực tiếp.
  - *Kỳ vọng:* Không viết cứng `fontWeight` trong `src/screens/` và `src/components/` (`.agents/skills/design-system/SKILL.md:296`, `AGENTS.md` quy tắc 7).
- **Gợi ý sửa:** Chép `bodyStrong` và `captionStrong` vào `src/theme/typography.ts`, rồi thay toàn bộ 25 vị trí ở mục 3.2.

### `UI-BUG-04` – Số tiền `"Tổng chi"` ở tâm `DonutChart` thiếu `adjustsFontSizeToFit` trên màn 360px
- **Tiêu đề thẻ Trello:** `[UI-BUG-04] Bật adjustsFontSizeToFit cho số tiền tổng ở tâm DonutChart`
- **Mức độ:** Trung bình (dễ cắt mất đuôi số tiền và chữ `đ` khi tổng chi >= 10 triệu hoặc chữ hệ thống lớn)
- **Vị trí:** `src/components/DonutChart.tsx:76-80`
- **Hiện tại vs Kỳ vọng:**
  - *Hiện tại:* Khung chữ bên trong vành khuyên chỉ rộng `136px` (`size 200 - paddingHorizontal 32 x 2`), nhưng `<Text style={styles.value} numberOfLines={1}>{formatMoney(total)}</Text>` (16px/600) không có `adjustsFontSizeToFit`.
  - *Kỳ vọng:* Số tổng chi luôn hiển thị đầy đủ (ví dụ `12.500.000đ`), tự thu nhỏ cỡ chữ vừa khung giống `DailyAllowanceCard.tsx:77` và `ReportScreen.tsx:250`.
- **Gợi ý sửa:** Thêm `adjustsFontSizeToFit` và `minimumFontScale={0.75}` vào `<Text style={styles.value}>` tại `src/components/DonutChart.tsx:78`.

### `UI-BUG-05` – Bộ lọc danh mục ở `HistoryScreen` và chọn/hiển thị danh mục ở `RecurringFormScreen`, `RecurringItem` chưa hỗ trợ danh mục tự tạo (US23)
- **Tiêu đề thẻ Trello:** `[UI-BUG-05] Đồng bộ danh mục tự tạo US23 vào bộ lọc HistoryScreen và màn Định kỳ`
- **Mức độ:** Trung bình (lệch dữ liệu hiển thị giữa các màn hình trong cùng ứng dụng)
- **Vị trí:** `src/screens/HistoryScreen.tsx:349, 431`, `src/screens/RecurringFormScreen.tsx:242`, `src/components/RecurringItem.tsx:24, 48, 62-70`
- **Hiện tại vs Kỳ vọng:**
  - *Hiện tại:* `HistoryScreen` nạp `useCategoryList()` ở dòng 225 nhưng bảng lọc danh mục (`HistoryScreen.tsx:431`) vẫn dùng hằng `CATEGORIES` cố định (6 danh mục hệ thống). `RecurringFormScreen.tsx:242` không truyền `categories` cho `QuickCategoryChip`, còn `RecurringItem.tsx:24, 48` chỉ dò trong `CATEGORIES` nên khoản chi định kỳ mang danh mục tự tạo sẽ hiện nhầm thành `"Khoản thu"` kèm icon ví màu xanh.
  - *Kỳ vọng:* Mọi nơi chọn, lọc và hiển thị danh mục đều nhận diện đúng danh mục tự tạo và tên danh mục hệ thống đã đổi của US23.
- **Gợi ý sửa:** Thay `CATEGORIES` ở `HistoryScreen.tsx:349, 431` bằng danh sách từ `useCategoryList()`; truyền `categories` vào `QuickCategoryChip` trên `RecurringFormScreen.tsx:242`; dùng `resolveCategoryMeta` và `resolveCategoryColor` trong `RecurringItem.tsx`.

### `UI-BUG-06` – `TransactionItem` không hiển thị tên và icon danh mục thu khi khoản thu có gắn danh mục (US23 AC7)
- **Tiêu đề thẻ Trello:** `[UI-BUG-06] Hiển thị icon và tên danh mục thu trên TransactionItem khi khoản thu có categoryId`
- **Mức độ:** Trung bình (người dùng chọn danh mục thu lúc nhập nhưng ra danh sách không thấy)
- **Vị trí:** `src/components/TransactionItem.tsx:47-50, 63-67`
- **Hiện tại vs Kỳ vọng:**
  - *Hiện tại:* `TransactionItem.tsx:47` chỉ gọi `resolveCategoryMeta` khi `isExpense && !isSplit`, khiến khoản thu có `categoryId` (US23 AC7) không có `iconBadge` và rơi về chữ `"Khoản thu"` nếu không nhập ghi chú.
  - *Kỳ vọng:* Khoản thu có gắn danh mục thu hiển thị đúng icon, màu và tên danh mục thu; khoản thu không gắn danh mục giữ nhãn `"Khoản thu"`.
- **Gợi ý sửa:** Cho phép giải mã `meta = (!isSplit && (isExpense || transaction.categoryId !== null)) ? resolveCategoryMeta(transaction.categoryId, categories) : undefined` tại `src/components/TransactionItem.tsx:47`.

### `UI-BUG-07` – Hiện nhầm thông báo `"Chưa lưu được. Thử lại."` khi lỗi tải dữ liệu ở `RecurringListScreen` và `RecurringFormScreen`
- **Tiêu đề thẻ Trello:** `[UI-BUG-07] Sửa câu báo lỗi tải dữ liệu trên RecurringListScreen và RecurringFormScreen`
- **Mức độ:** Trung bình (thông báo lỗi sai thao tác gây hoang mang cho người dùng)
- **Vị trí:** `src/screens/RecurringListScreen.tsx:20, 95`, `src/screens/RecurringFormScreen.tsx:43, 231`
- **Hiện tại vs Kỳ vọng:**
  - *Hiện tại:* Mở màn danh sách hoặc màn sửa khoản định kỳ mà đọc SQLite lỗi thì `EmptyState` hiện `"Chưa lưu được. Thử lại."`.
  - *Kỳ vọng:* Hiện `"Không tải được dữ liệu. Thử lại."` đồng bộ với `HistoryScreen`, `GoalListScreen`, `DebtListScreen`, `CategoryManageScreen`.
- **Gợi ý sửa:** Đổi `LOAD_ERROR_TEXT` tại `src/screens/RecurringListScreen.tsx:20` và tách hằng `LOAD_ERROR_TEXT = 'Không tải được dữ liệu. Thử lại.'` riêng cho `EmptyState` tại `src/screens/RecurringFormScreen.tsx:231`.

### `UI-BUG-08` – Dòng gợi ý `"Gõ chính xác, có dấu"` ở `DeleteAllDataScreen` chưa cập nhật theo quyết định Q20
- **Tiêu đề thẻ Trello:** `[UI-BUG-08] Cập nhật helperText màn Xoá toàn bộ dữ liệu khớp quy tắc Q20 (XOÁ hoặc XOA)`
- **Mức độ:** Thấp (lệch chữ hướng dẫn so với logic đã mở rộng cho máy thiếu bộ gõ tiếng Việt)
- **Vị trí:** `src/screens/DeleteAllDataScreen.tsx:102`, `docs/design/screens/DeleteAllDataScreen.md:48`
- **Hiện tại vs Kỳ vọng:**
  - *Hiện tại:* Hàm `isDeleteConfirmValid` (`src/logic/deleteConfirm.ts:6-9`) và mục 2, 5 của `DeleteAllDataScreen.md` đã chấp nhận cả `"XOÁ"` và `"XOA"` không dấu (Q20), nhưng `helperText` của `TextField` vẫn nhắc `"Gõ chính xác, có dấu"`.
  - *Kỳ vọng:* Người dùng không có bàn phím tiếng Việt biết rõ có thể gõ `XOA` in hoa không dấu.
- **Gợi ý sửa:** Cặp UI/UX sửa `DeleteAllDataScreen.md:48` và `src/screens/DeleteAllDataScreen.tsx:102` thành `"Gõ chữ in hoa XOÁ (hoặc XOA không dấu)"`.

### `UI-BUG-09` – Tinh chỉnh vùng cuộn `EditTransactionSheet` trên màn 360 x 800 và đồng bộ các chi tiết nhỏ với `design-system`
- **Tiêu đề thẻ Trello:** `[UI-BUG-09] Thoáng vùng cuộn EditTransactionSheet 360x800, ẩn nút phụ khi lỗi ở ReportScreen và đồng bộ token chữ sáng`
- **Mức độ:** Thấp (hoàn thiện độ chỉn chu giao diện và sẵn sàng cho Dark Mode US26)
- **Vị trí:** `src/screens/EditTransactionSheet.tsx:489-507`, `src/screens/ReportScreen.tsx:291`, `src/components/RecurringItem.tsx:75`, `src/components/SegmentedControl.tsx:64`, `src/components/Snackbar.tsx:81`, `.agents/skills/design-system/SKILL.md:168`
- **Hiện tại vs Kỳ vọng:**
  - *Hiện tại:* (1) `EditTransactionSheet` ghim cả `"Lưu thay đổi"` + `"Xoá khoản này"` (`marginTop: 24`, cao 48) + `NumericKeypad` (232px) ở đáy làm `ScrollView` chỉ còn ~292px trên màn 360 x 800 (`figma-gap-report.md` A3); (2) `ReportScreen.tsx:291` vẫn hiện nút `"Hạn mức danh mục"` khi đang tải hoặc lỗi; (3) `RecurringItem.tsx:75` để `numberOfLines={2}` thay vì `1` theo `.agents/skills/design-system/SKILL.md:188`; (4) `SegmentedControl.tsx:64` và `Snackbar.tsx:81` dùng `colors.bgCard` thay vì `colors.onPrimary` cho chữ sáng trên nền đậm (sẽ mất tương phản khi bật Dark Mode ở US26 vì `--color-bg-card` tối là `#1F2937`). *(Biến thể `danger` của `Button` đã được bổ sung trực tiếp vào `.agents/skills/design-system/SKILL.md:168` trong cùng đợt cập nhật 05/12/2026.)*
  - *Kỳ vọng:* Vùng cuộn thoáng trên màn 800px; màn lỗi chỉ hiện `EmptyState`; component và tài liệu `design-system` khớp 100%, sẵn sàng cho Dark Mode US26.
- **Gợi ý sửa:** Chuyển nút `"Xoá khoản này"` vào cuối `ScrollView` của `EditTransactionSheet` (hoặc ẩn `NumericKeypad` cho tới khi chạm ô tiền theo A3); chỉ render nút `"Hạn mức danh mục"` khi `current?.status === 'ok'`; đổi `RecurringItem.tsx:75` sang `numberOfLines={1}`; đổi `colors.bgCard` sang `colors.onPrimary` tại `SegmentedControl.tsx:64` và `Snackbar.tsx:81`.

---

## 5. Giới hạn kiểm chứng trung thực

Theo quy tắc của skill `verify-change` và `AGENTS.md` quy tắc 8, 11, báo cáo này phân định rõ phần đã kiểm chứng thật và phần chưa thể chạy trong môi trường hiện tại:

- **Đã kiểm chứng tĩnh 100% trên mã nguồn và tài liệu trong repo:**
  - Đọc trực tiếp và quét tự động bằng PowerShell toàn bộ **31 file** trong `src/screens/`, **43 file** trong `src/components/`, **32 file** trong `src/app/`, **3 file** trong `src/theme/` và `src/utils/formatMoney.ts`.
  - Đối chiếu từng màn hình Sprint 1, Sprint 2/3 với đặc tả trong `docs/design/screens/*.md`, `docs/design/figma-gap-report.md`, `docs/design/figma-plan.md` và `.agents/skills/design-system/SKILL.md`.
  - Kiểm tra cấu trúc dòng trạng thái `**Skill:**`, tên file ASCII, không emoji, không LaTeX trên chính file báo cáo này bằng PowerShell.
  - **Kiểm tra đồng bộ skill (`bash scripts/sync-skills.sh`):** Đã chạy thực tế và đạt `Kiểm tra xong: 24 skill, không có lỗi.` (đồng bộ 1:1 giữa `.agents/skills/` và `.claude/skills/`, kiểm đủ dòng `**Skill:**` và tên file ASCII).
- **Chưa kiểm chứng trong phiên này (cần thực hiện trước khi đóng thẻ Definition of Done):**
  - **Chạy thật trên điện thoại Android vật lý (rộng 360px):** Chưa cài APK/Expo lên máy Android thật để chụp ảnh màn hình từng trạng thái, kiểm tra bàn phím ảo tiếng Việt, cỡ chữ hệ thống phóng to (115% – 130%), vùng an toàn tai thỏ/thanh điều hướng cử chỉ, giờ nhận thông báo nhắc 21:00 thực tế (US05 / ADR-04) và bấm đồng hồ đo thao tác ghi chi < 5 giây (US01 AC8).
  - **Chạy bộ unit test / kiểm kiểu tự động (`npm test`, `npx tsc --noEmit`):** Máy làm việc hiện chưa cài đặt thư mục `node_modules` (`Test-Path node_modules -> False`) và môi trường sandbox không mở mạng để cài gói mới.
