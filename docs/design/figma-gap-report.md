# Đối chiếu Figma với đặc tả màn hình

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.6) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã chốt & đối chiếu bản code thực tế (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng · **Người đọc Figma:** AI (Claude Code, kết nối Figma bản web, chỉ đọc) + đối chiếu code bởi cặp UI/UX · **Cập nhật:** 05/12/2026

## 0. Nguồn

| Mục | Giá trị |
| :--- | :--- |
| File | [Ví Khéo](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o) – bản demo cũ ở `Highframe` (`18:2`, đã chuyển `_Archive`) và bộ hoàn chỉnh 161 khung ở trang `Demo UI` (`102:2`), `Prototype` (`112:2259`) |
| Cách đọc & đối chiếu | Đọc cấu trúc layer/chữ trên Figma ngày 21/11/2026; cặp UI/UX và PO chốt toàn bộ quyết định và đối chiếu trực tiếp với mã nguồn `src/` (PR #7 – #28) ngày 05/12/2026 |
| Kết quả tổng thể | **8/8 quyết định D1 – D8** và **21/21 điểm đối chiếu A1 – A21** đã có kết luận rõ ràng; 24/25 đặc tả màn hình đã khớp code thực tế, 1 đặc tả (`WalletListScreen.md`) đã duyệt chờ code `US13a/US13b` |

| Frame Figma demo ban đầu (21/11) | Node | Kích thước cũ | Ứng với đặc tả chuẩn hiện tại |
| :--- | :--- | :--- | :--- |
| `01_NganSachThang` | `18:3` | 390 x 844 | [`BudgetScreen.md`](screens/BudgetScreen.md) (chuẩn hoá 360 x 800) |
| `02_HomNay` | `18:59` | 390 x 844 | [`HomeScreen.md`](screens/HomeScreen.md) (chuẩn hoá 360 x 800) |
| `03_GhiKhoanChi` | `18:112` | 390 x 844 | [`AddExpenseScreen.md`](screens/AddExpenseScreen.md) (chuẩn hoá 360 x 800) |
| `04_BaoCaoDanhMuc` | `18:172` | 390 x 844 | [`ReportScreen.md`](screens/ReportScreen.md) (chuẩn hoá 360 x 800) |

---

## 1. Lệch chung của bản demo cũ & kết quả xử lý

| # | Figma demo cũ | Đặc tả / quy tắc | Kết quả xử lý (05/12/2026) |
| :-: | :--- | :--- | :--- |
| G1 | Khung 390 x 844 (cỡ iPhone) | `figma-plan.md` mục 2: 360 x 800 (Android, khớp "rộng 360px không vỡ") | **Đã chốt 360 x 800** (xem D1); toàn bộ 161 khung mới và code `src/` đều thiết kế an toàn ở bề ngang 360px |
| G2 | Tên frame, layer tiếng Việt (`02_HomNay`, "Nội dung") | `AGENTS.md` quy tắc 4, `design-system` 4.4: tên tiếng Anh `HomeScreen / SAFE`, component `TabBar`, `Icon` | **Đã xử lý:** toàn bộ khung trên `Demo UI` và file trong `src/` dùng đúng PascalCase tiếng Anh |
| G3 | Tiền viết `125.000 đ` (có dấu cách) | `35.000đ` – liền nhau (`AGENTS.md` quy tắc 5) | **Đã xử lý:** hàm `src/utils/formatMoney.ts` định dạng chuẩn `35.000đ`, chi `−35.000đ`, thu `+35.000đ` |
| G4 | Nút chính còn chữ giữ chỗ "Nút chính" | Chữ nút cụ thể theo đặc tả mục 4 ("Lưu khoản chi", "Cập nhật ngân sách") | **Đã xử lý:** mọi nút trên 161 khung mới và trong `src/screens/` ghi đúng động từ hành động |
| G5 | Không thấy component, Variables (layer vẽ rời) | `figma-plan.md` mục 3, 4: dựng Variables + component trước | **Đã xử lý:** dựng biến `Ví Khéo / Tokens` và bộ component dùng chung trong `src/components/` + `src/theme/` |
| G6 | Có thanh trạng thái iPhone và Home indicator | Không quy định cứng | **Đã xử lý:** trên Figma chỉ để minh hoạ; trên app thật dùng `SafeAreaView` theo hệ điều hành Android |
| G7 | Mỗi màn chỉ 1 trạng thái | Mỗi màn cần đủ trạng thái dữ liệu, trống, lỗi | **Đã xử lý:** mở rộng đủ 161 khung trên Figma và cài đặt đủ trạng thái trống/lỗi trên toàn bộ màn hình `src/screens/` |
| G8 | Thanh điều hướng 3 tab "Hôm nay · Ngân sách · Báo cáo", thiếu nút nổi | Tab "Trang chủ · Ngân sách · Báo cáo" + nút nổi `+ Ghi khoản chi` | **Đã xử lý:** `src/app/(tabs)/_layout.tsx` dùng 3 tab chuẩn, `HomeScreen.tsx` gắn `Fab` "+ Ghi khoản chi" |

---

## 2. Bảng quyết định D1 – D8 (đã chốt & triển khai)

| # | Câu hỏi | Figma demo cũ | Đặc tả chuẩn | Người chốt | Quyết định & đối chiếu bản code thực tế (PR #7 – #28) |
| :-: | :--- | :--- | :--- | :--- | :--- |
| D1 | Khung thiết kế chuẩn | 390 x 844 | 360 x 800 | Cặp UI/UX (Vy, Hưng) | **Chốt 360 x 800** (máy Android tầm trung phổ biến của sinh viên `[NHẬN ĐỊNH]`). Đã dựng đủ 161 khung ở 360 x 800; code dùng `flexShrink: 1` và `adjustsFontSizeToFit` chống tràn ngang |
| D2 | Bộ danh mục mặc định | 5 danh mục (có "Hóa đơn") | 6 danh mục chi chuẩn (`budget-logic` 4.1, `data-analysis.md` 3.3) | PO (Hoan) | **Chốt giữ 6 danh mục chi hệ thống** ở MVP (`US01`, PR #7). Lên R2 mở rộng thêm danh mục tự tạo 2 cấp và danh mục khoản thu ở `US23` (PR #28) |
| D3 | Cách chọn danh mục | Danh sách thả xuống + dòng chip | Lưới 3 cột `QuickCategoryChip`, chọn sẵn "Ăn uống" | Cặp UI/UX (Vy, Hưng) | **Chốt lưới 3 cột `QuickCategoryChip`** mặc định chọn `Ăn uống` để đạt <= 3 thao tác (`US01`, PR #7); ở `US23` (PR #28) thêm ô "Tuỳ chỉnh" ở cuối lưới mở `CategoryManageScreen` |
| D4 | Có chọn ngày khi ghi khoản chi | Có ô "Ngày chi" bắt buộc | MVP không chọn ngày (luôn hôm nay – Q7, `BR-11`) | PO (Hoan) | **Chốt 2 bước:** MVP (`US01` PR #7, `US06` PR #15) luôn ghi ngày hôm nay và sửa không đổi ngày (`BR-11`). Lên R2 (`US22a`, PR #26): trên `AddExpenseScreen` thêm `OptionChip` mặc định `"Hôm nay"` mở `CalendarSheet` chọn quá khứ `<= 60 ngày` (`BR-12`, Q12) mà không làm chậm luồng 3 thao tác; `EditTransactionSheet` giữ nguyên không đổi ngày |
| D5 | Màn ghi chi: số ô nhập | 4 ô rời + dấu `*` bắt buộc | Số tiền Hero + lưới chip + ghi chú tuỳ chọn + `NumericKeypad` | Cặp UI/UX (Vy, Hưng) | **Chốt theo đặc tả** (`AddExpenseScreen.tsx`, PR #7): không có dấu `*` rườm rà; các tuỳ chọn nâng cao R2 (`US22a`, `US22b`, `US24`) gom gọn thành hàng chip phụ dưới `NoteInput` |
| D6 | Tên tab đầu tiên | "Hôm nay" | "Trang chủ" | Cặp UI/UX (Vy, Hưng) | **Chốt:** nhãn trên thanh tab dưới là `"Trang chủ" · "Ngân sách" · "Báo cáo"` (`src/app/(tabs)/_layout.tsx`), còn tiêu đề `TopBar` trên màn hình chính là `"Hôm nay"` (`HomeScreen.tsx`) |
| D7 | Màn ngân sách cho chọn tháng | Có `‹ Tháng 11 / 2026 ›` | Chỉ đặt cho tháng hiện tại (`BudgetScreen.md`) | PO (Hoan) | **Chốt chỉ đặt/sửa cho tháng hiện tại** (`BudgetScreen.tsx`, PR #9), kèm thẻ gợi ý ngân sách tháng trước khi sang tháng mới (`Q2`) |
| D8 | Màn báo cáo: chọn kỳ | `‹ Tháng 11 / 2026 ›` | `Tuần này \| Tháng này` | PO (Hoan) | **Chốt kết hợp theo lộ trình:** MVP (`US04`, PR #16) có `SegmentedControl` `Tuần này \| Tháng này`; lên R2 (`US25`, PR #20) giữ nguyên công tắc này và thêm thanh mũi tên `‹ <Kỳ> ›` duyệt các tuần/tháng quá khứ |

---

## 3. Lệch theo từng màn hình của bản demo cũ (lịch sử đối chiếu 21/11)

### 3.1 `02_HomNay` <-> `HomeScreen.md`

| Phần | Figma demo cũ | Đặc tả & code thực tế | Kết quả chốt |
| :--- | :--- | :--- | :--- |
| Tiêu đề | "Ví Khéo" + "Thứ Bảy, 14 tháng 11" | "Hôm nay" + "Thứ Sáu, 20/11" (`formatDayHeader`) | Theo đặc tả (`HomeScreen.tsx`) |
| Thẻ chính | Có thêm dòng phụ cho `SAFE` | Số Hero + dòng phụ chỉ hiện khi `WARNING / OVER / OUT_OF_BUDGET` + dòng dành sẵn US09b + `ProgressBar` | Giữ `SAFE` không có dòng phụ trạng thái để tối giản (xem A1) |
| Nút chính | Nút giữ chỗ giữa màn hình | Nút nổi `Fab` `+ Ghi khoản chi` phía trên thanh tab | Theo đặc tả (`HomeScreen.tsx`, PR #7) |
| Tóm tắt tháng | Tách thành thẻ riêng | Gộp 1 dòng `Ngân sách tháng đã dùng <x>% (...)` ngay trong `DailyAllowanceCard` | Theo đặc tả – giữ nguyên tắc "Một con số" (`US03`, PR #10) |
| Danh sách | "Khoản chi hôm nay" dạng chữ | "Chi tiêu hôm nay" + tổng chi bên phải + danh sách `TransactionItem` | Theo đặc tả (`US01` PR #7, `US07` PR #11) |

### 3.2 `03_GhiKhoanChi` <-> `AddExpenseScreen.md`

| Phần | Figma demo cũ | Đặc tả & code thực tế |
| :--- | :--- | :--- |
| Dạng màn hình | Màn đầy đủ có thanh tab | Modal sheet toàn màn hình (`presentation: 'modal'`), có thanh kéo vuốt đóng và nút `X`, ẩn thanh tab |
| Công tắc Chi/Thu | Không có | `SegmentedControl` `Chi \| Thu` (`US07`, PR #11) |
| Số tiền & bàn phím | Ô nhập hệ thống | `AmountInput` cỡ Hero + `NumericKeypad` nửa dưới màn hình (`US01`, PR #7) |
| Danh mục | Dropdown + chip | Lưới 3 cột `QuickCategoryChip` (`US01` PR #7; mở rộng 2 cấp + ô "Tuỳ chỉnh" ở `US23` PR #28) |
| Tuỳ chọn nâng cao | Ô ngày cố định | Hàng `OptionChip` gọn dưới `NoteInput` cho ngày quá khứ <= 60 ngày, loại báo cáo, thu tháng sau (`US22a`), chia danh mục (`US22b`) và gắn nhãn (`US24`) |

### 3.3 `01_NganSachThang` <-> `BudgetScreen.md`

| Phần | Figma demo cũ | Đặc tả & code thực tế |
| :--- | :--- | :--- |
| Tiêu đề & kỳ | "Đặt ngân sách tháng" + mũi tên đổi tháng | `TopBar` "Ngân sách tháng <MM/YYYY>" cố định cho tháng hiện tại (`US02`, PR #9) |
| Xem trước | Chia cố định `/ 30 ngày` | Tính động theo số ngày thực tế còn lại trong tháng, số đã chi, phần dành sẵn cố định (`US09b`, PR #23) và mục tiêu tiết kiệm (`US11`, PR #24) |
| Gợi ý tháng trước | Không có | Thẻ "Tháng trước bạn đặt …" + nút "Dùng lại số này" (`Q2`, PR #9) |
| Lối vào mở rộng | Không có | 4 hàng `ListRow` mở `Khoản định kỳ`, `Mục tiêu tiết kiệm`, `Hạn mức theo danh mục`, `Quản lý danh mục` |

### 3.4 `04_BaoCaoDanhMuc` <-> `ReportScreen.md`

| Phần | Figma demo cũ | Đặc tả & code thực tế |
| :--- | :--- | :--- |
| Kỳ báo cáo | Chỉ chọn tháng | `Tuần này \| Tháng này` (`US04` PR #16) + thanh `‹ <Kỳ> ›` xem kỳ trước (`US25` PR #20) |
| Biểu đồ & % | Thanh ngang, phần trăm số lẻ | `DonutChart` + danh sách có `ProgressBar`, phần trăm làm tròn số nguyên gần nhất (`US04` PR #16) |
| Dòng kết luận | "Ăn uống là danh mục chi nhiều nhất." | Đã đưa vào đặc tả và code ở `US25` (PR #20): `"<Tên danh mục> là danh mục chi nhiều nhất (<x>%)"` |
| Chi tiết & Thu–Chi | Không có | Chạm hàng mở `ReportCategoryDetailScreen`, thêm thẻ "Thu – Chi kỳ này" ở chế độ tháng (`US25` PR #20) và nút "Hạn mức danh mục" (`US14` PR #28) |

---

## 4. Kết quả xử lý 5 ý tưởng từ bản demo cũ

| # | Ý tưởng từ bản demo | Quyết định của cặp UI/UX & PO (05/12/2026) |
| :-: | :--- | :--- |
| 1 | Thẻ chính hiện thêm "Hạn mức hôm nay … · Đã chi hôm nay …" | **Không đưa vào** để giữ thẻ chính gọn đúng nguyên tắc "Một con số"; tổng đã chi hôm nay đã nằm ngay tiêu đề mục "Chi tiêu hôm nay" bên dưới |
| 2 | Dòng chữ "Bạn vẫn trong hạn mức hôm nay." cho trạng thái `SAFE` | **Không đưa vào** (xem A1): `SAFE` giữ sạch không có dòng phụ để tín hiệu chữ chỉ xuất hiện khi cần chú ý (`WARNING`, `OVER`, `OUT_OF_BUDGET`) |
| 3 | Chú thích ngân sách có thể điều chỉnh lại trong tháng | **Đã đưa vào** `OnboardingBudgetScreen.md` & code (`"Gồm tiền nhà gửi và tiền làm thêm. Sửa được bất cứ lúc nào."`, PR #9) |
| 4 | Câu kết luận "Ăn uống là danh mục chi nhiều nhất" ở báo cáo | **Đã đưa vào** đặc tả `ReportScreen.md` / `ReportCategoryDetailScreen.md` và triển khai trong `ReportScreen.tsx` ở `US25` (PR #20) |
| 5 | Đồng bộ tên tab đầu và tiêu đề màn chính | **Đã chốt** (D6): tab dưới ghi `"Trang chủ"`, tiêu đề màn hình ghi `"Hôm nay"` |

---

## 5. Kết quả thực hiện kế hoạch đồng bộ (hoàn tất 05/12/2026)

| # | Việc | Phụ trách | Trạng thái (05/12/2026) |
| :-: | :--- | :--- | :--- |
| 1 | Chốt D1 – D8 | PO (D2, D4, D7, D8), cặp UI/UX (D1, D3, D5, D6) | **Xong** – đã áp dụng xuyên suốt PR #7 – #28 |
| 2 | Chốt các ý ở mục 4 | Cặp UI/UX | **Xong** – đã cập nhật vào đặc tả liên quan |
| 3 | Dựng trọn bộ 161 khung Figma & 18 luồng Prototype, đưa demo cũ vào `_Archive` | Vy, Hưng | **Xong** (161/161 khung, 18/18 luồng) |
| 4 | Duyệt toàn bộ 25 đặc tả màn hình `docs/design/screens/*.md` và đối chiếu code `src/` | Vy, Hưng | **Xong** (05/12/2026) |

---

## 6. Đối chiếu chi tiết A1 – A21 giữa trang `Demo UI` (161 khung) và đặc tả / code thực tế

| # | Màn / khung | Figma (`Demo UI`) | Đặc tả ban đầu | Quyết định chốt & trạng thái trong `src/` (05/12/2026) |
| :-: | :--- | :--- | :--- | :--- |
| A1 | `HomeScreen / SAFE` | Có dòng phụ "Bạn vẫn trong hạn mức hôm nay" | `SAFE` không có dòng phụ | **Chốt theo đặc tả:** `DailyAllowanceCard.tsx` không hiện dòng phụ ở `SAFE`, giữ thẻ gọn (PR #10) |
| A2 | `HomeScreen / Saved` | `Snackbar` "Đã lưu khoản chi 35.000đ" | "Đã lưu" | **Chốt theo đặc tả:** `HomeScreen.tsx` hiện `Snackbar` `"Đã lưu"` dùng chung cho cả chi và thu (PR #7, #11) |
| A3 | `EditTransactionSheet / Default` | Ẩn bàn phím số trên khung tĩnh 800px | Có `NumericKeypad` | **Chốt trong code:** phần thân đặt trong `ScrollView`, `NumericKeypad` hiện sẵn ở đáy để sửa nhanh và tự ẩn khi gõ `NoteInput` (`EditTransactionSheet.tsx`, PR #15) |
| A4 | `BudgetScreen / FirstTime` | Ô số tiền ghi chữ mờ "Nhập số tiền" | Ô số tiền trống / `0đ` | **Chốt nhất quán component:** `AmountInput.tsx` hiển thị `0đ` khi `amount = 0` và ẩn khung xem trước cho tới khi gõ số > 0 (PR #9) |
| A5 | `SettingsScreen / PermissionExplain` | Hộp thoại "Bật nhắc ghi chép?" với nút "Bật nhắc" / "Để sau" | Chưa ghi tên 2 nút | **Chốt giữ theo Figma:** đã cập nhật vào `SettingsScreen.md` và code `SettingsScreen.tsx` với đúng tiêu đề và 2 nút `"Bật nhắc"` / `"Để sau"` (PR #14) |
| A6 | Mọi màn | Có thanh trạng thái mẫu "9:41" | Không quy định | **Chốt:** chỉ giữ trên Figma để trình bày; app thật dùng `SafeAreaView` theo hệ thống Android |
| A7 | Token cảnh báo & phủ mờ | Thêm `warningLight` (`#FFFBEB`), `scrim` (`#111827` mờ 45%) | Thêm ngày 21/11 chờ duyệt | **Chốt duyệt:** đã đưa chính thức vào `src/theme/colors.ts` và `design-system` mục 4.2 (PR #7) |
| A8 | Khung chuẩn | 360 x 800 | `figma-plan.md` (D1) | **Xong** – chuẩn hoá toàn dự án |
| A9 | `SettingsScreen / ReminderOn` | Thêm mục "Khác" | Chờ cặp UI/UX duyệt | **Chốt duyệt & mở rộng:** mục `"Khác"` có 5 dòng (`US19` PR #8, `US20` PR #17, `US10` PR #21) và thêm mục `"Tiện ích mở rộng"` 2 dòng (`US15` PR #25, `US12` PR #27) |
| A10 | 8 màn mới đợt 1 | `Splash`, `Onboarding` (3), `OnboardingBudget`, `About`, `Privacy`, `TrialInfo`, `DeleteAllData`, `NotificationMock` | Chưa gắn đủ User Story ngày 21/11 | **Xong 100%:** PO đã gắn đủ vào `US01` (PR #7), `US19` (PR #8), `US02` (PR #9), `US03` (PR #10), `US05` (PR #14), `US20` (PR #17); cả 7 đặc tả đều đã `Xong` |
| A11 | `DailyAllowanceCard`, `TransactionItem` | Xử lý chữ/số dài bằng xuống dòng hoặc cắt `"…"` | Đặc tả chưa ghi rõ | **Chốt duyệt:** số Hero dùng `numberOfLines={1} adjustsFontSizeToFit`, tên/ghi chú trên `TransactionItem` dùng `numberOfLines={1}` cắt `"…"` không vỡ khung 360px |
| A12 | 32 khung R2 (đợt 2) | M8 Đa ví, M2+ Ghi chi nâng cao, M9 Định kỳ, M14 Hạn mức danh mục & Chi tiết báo cáo | Chưa có đặc tả `.md` ngày 21/11 | **Đã viết & duyệt đủ 5 đặc tả:** đã triển khai code 4/5 nhóm (`US25` PR #20, `US09a/b` PR #23, `US22a/b` PR #26, `US14` PR #28); còn `WalletListScreen.md` (`US13a/b`) đã duyệt đặc tả, chờ triển khai ở Sprint 8b |
| A13 | 42 khung R2 (đợt 3) | M10 Mục tiêu, M11 Vay mượn, M12 Chia nhóm, M13 Danh mục tự tạo, M15 Nhãn/Streak/Sao lưu | Chưa có đặc tả `.md` ngày 21/11 | **Xong 100%:** đã viết & duyệt đủ 6 đặc tả (`BackupScreen`, `GoalListScreen`, `DebtListScreen`, `SplitGroupListScreen`, `CategoryManageScreen`, `TagPickerSheet` + `StreakCard` trên `HomeScreen`) và triển khai xong toàn bộ ở PR #19, #21, #22, #24, #25, #27, #28 |
| A14 | `DebtCard`, `GoalCard`, `BalanceRow` | Phân biệt chiều vay nợ, tiến độ mục tiêu, số dư nhóm | Chờ cặp dữ liệu xác nhận | **Đã xác nhận & triển khai:** chốt Q10, Q11 ngày 01/12/2026; code khớp `BR-60`–`BR-84` (PR #24, #25, #27), có chú thích cố định vay mượn không đổi hạn mức ngày |
| A15 | 26 khung R3 (đợt 4 – M16, M17) | Tài khoản, đồng bộ đám mây, sổ chung, Web Admin | `US17`, `US18` thuộc R3 | **Giữ đúng ranh giới R3:** đã quy hoạch vào Sprint 9 – 11 (`US17a–d`, `US18a–d`) kèm khung `ADR-06`; chỉ viết đặc tả `.md` khi mở cổng R3 |
| A16 | `DeleteAccountScreen`, `AdminDataRequests` | Ghi "Cần kiểm chứng (Q14)" cho thời hạn xoá dữ liệu máy chủ | Chờ căn cứ pháp lý VN | **Giữ cổng chặn R3 (`Q14`):** không ảnh hưởng bản R1/R2 hiện tại (xoá cục bộ trên máy đã triển khai tức thì ở `DeleteAllDataScreen` – `US20`, PR #17) |
| A17 | Số liệu trên `AdminDashboard`, `AdminUserList` | Nhãn "Số liệu minh hoạ, không phải số liệu thật" | Quy tắc 2 `AGENTS.md` | **Tuân thủ nghiêm ngặt:** giữ nhãn minh hoạ trên Figma, không dùng trong báo cáo hay slide thuyết trình |
| A18 | Thanh ngân sách trên `HomeScreen` | `53% (1.577.000đ / 3.000.000đ)` | Đã thống nhất 53% ngày 26/11 | **Chốt theo Q19:** làm tròn tới số nguyên gần nhất (`Math.round`), mẫu số = ngân sách + tổng thu tháng (`US03`, PR #10) |
| A19 | `TrialInfoScreen` khi dùng < 7 ngày | Thiếu khung `Before7` lúc dựng đầu tiên | Đặc tả chốt "Chưa tới" & chấm `--color-border` | **Đã triển khai đầy đủ** trong `TrialInfoScreen.tsx` & `trialStats.ts` (`US19`, PR #8) |
| A20 | Lối vào trên `HomeScreen` | Khung vẽ đủ 3 tab, icon cài đặt | Mở dần theo từng story | **Đã hội tụ hoàn toàn:** toàn bộ các story trên `HomeScreen` (`US01`–`US08`, `US19`, `US21`, `US16`, `US09a/b`) đều đã hoàn thành (PR #7 – #23) |
| A21 | Các mục trên `SettingsScreen` | Khung vẽ đủ "Nhắc nhở" và "Khác" | Mở dần theo từng story | **Đã hội tụ & mở rộng:** đã hoàn thành đủ `US19`, `US05`, `US20` và bổ sung thêm `US10`, `US15`, `US12` (PR #8 – #27) |
