# Màn hình `HomeScreen`

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng · **Cập nhật:** 05/12/2026

- **User Story:** US01 (Done, PR #7 – thanh trên, danh sách hôm nay, nút nổi) · US02 (Done, PR #9 – trạng thái `NO_BUDGET`) · US03 (Done, PR #10 – `DailyAllowanceCard`, thanh ngân sách) · US19 (Done, PR #8 – nút cài đặt) · US07 (Done, PR #11 – hiển thị khoản thu hôm nay) · US05 (Done, PR #14 – lời mời bật nhắc sau khoản thứ 3) · US06 (Done, PR #15 – chạm khoản mở `EditTransactionSheet`, hoàn tác xoá 8 giây) · US08 (Done, PR #18 – liên kết "Xem các ngày trước") · US21 (Done, PR #19 – gợi ý tháng mới `NewMonth`, số vượt ngân sách tháng Q17, `OVER` khi hạn mức = 0 Q18) · US16 (Done, PR #19 – `StreakCard`) · US09a (Done, PR #23 – `PendingRecurringCard` & `ConfirmRecurringSheet`) · US09b (Done, PR #23 – dòng tóm tắt khoản cố định dành sẵn trên `DailyAllowanceCard`) · US22b (Done, PR #26 – nhãn khoản chia nhiều danh mục) · US23 (Done, PR #28 – hiển thị tên/icon/màu danh mục tự tạo kể cả đã ẩn) · *Mở rộng chờ triển khai:* US26 (Sprint 7 – chế độ `MONTHLY_ONLY` và giao diện tối Dark Mode)
- **Sprint:** 2 -> 7 (đã triển khai từ PR #7 đến PR #28; chờ US26)
- **Mã nguồn đã triển khai:** `src/screens/HomeScreen.tsx`, `src/components/DailyAllowanceCard.tsx`, `src/components/StreakCard.tsx`, `src/components/BackupReminderCard.tsx` (`US27`), `src/components/ConfirmRecurringSheet.tsx` (`PendingRecurringCard`, `ConfirmRecurringSheet`), `src/app/(tabs)/_layout.tsx`
- **Figma:** [trang Demo UI](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=106-13) – `HomeScreen / SAFE`; trạng thái khác ở hàng `HomeScreen – states` và `HomeScreen / Deleted`, `HomeScreen / InviteReminder`, `HomeScreen / PendingRecurring` · đối chiếu lần cuối 05/12/2026 (cặp UI/UX đã duyệt & đối chiếu code)
- **Prototype:** [trang Prototype](https://www.figma.com/design/r3QiOYkP7orX9dNyDEDmvl/V%C3%AD-Kh%C3%A9o?node-id=112-2259) (Figma) · `docs/design/prototype/home.html` (HTML, chỉ HomeScreen)
- **Mở từ:** mở app (sau `SplashScreen` khi đã xong onboarding); tab `Trang chủ`

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục (từ trên xuống)

1. **Thanh trên (`TopBar` + nút cài đặt)** – trái: "Hôm nay" (tiêu đề màn hình, 20px/600) và dòng ngày "Thứ Sáu, 20/11" (12px, `--color-text-secondary`); phải: icon `settings` (vùng bấm 48 x 48) -> `SettingsScreen` (US19).
2. **`DailyAllowanceCard`** – nền `--color-primary-light`, bo góc 16px:
   - Nhãn "Hôm nay còn được tiêu" (14px; ở chế độ `MONTHLY_ONLY` của US26 dự kiến đổi thành "Ngân sách tháng còn lại").
   - Số Hero `86.000đ` (36px/700, `adjustsFontSizeToFit`) – ví dụ ngày 20/11, ngân sách 3.000.000đ, đã chi trước hôm nay 1.530.000đ, hôm nay 47.000đ -> hạn mức 133.000đ, còn 86.000đ, màu theo trạng thái (mục 2).
   - Dòng phụ theo trạng thái (mục 2), 12px.
   - Dòng phụ dành sẵn (US09b – chỉ hiện khi bật dành sẵn và tổng > 0): "Đang dành sẵn <số tiền> cho <n> khoản cố định".
   - `ProgressBar` + chữ "Ngân sách tháng đã dùng 53% (1.577.000đ / 3.000.000đ)" – phần trăm làm tròn tới số nguyên gần nhất (Q19); mẫu số = ngân sách + tổng thu tháng; trên 100% hiện đúng số %, thanh đầy, chữ `--color-danger-text`.
3. **`StreakCard`** (US16 – ẩn hoàn toàn khi chuỗi < 1): nền `--color-bg-card`, viền `--color-border`, icon `bolt` màu `--color-warning`, dòng chính "Chuỗi <n> ngày ghi chép liên tiếp" và dòng phụ "Hôm nay đã ghi chép" (hoặc "Ghi 1 khoản hôm nay để giữ chuỗi" nếu tính tới hôm qua).
4. **`PendingRecurringCard`** (US09a – chỉ hiện khi có >= 1 kỳ định kỳ `PENDING`): nền `--color-warning-light`, chữ `--color-warning-text` "Có <n> khoản định kỳ cần xác nhận" + nút phụ "Xem" -> mở `ConfirmRecurringSheet`.
5. **`BackupReminderCard`** (US27 – chỉ hiện khi `evaluateBackupReminder` trả `visible: true`): nền `--color-bg-card`, viền `--color-border`, icon `lock` màu `--color-primary`, tiêu đề `"Sao lưu dữ liệu định kỳ"`, dòng phụ giải thích lý do (`"Bạn chưa từng sao lưu dữ liệu trên máy này."` / `"Đã <n> ngày kể từ lần sao lưu gần nhất."` / `"Bạn có <n> giao dịch mới chưa sao lưu."`), nút `"Sao lưu ngay"` -> `/backup` và `"Để sau"` -> hoãn nhắc 7 ngày (`backupReminderSnoozedUntil`).
5. **Mục "Chi tiêu hôm nay"** – tiêu đề mục (16px/600) + tổng bên phải "−47.000đ" (`--color-danger-text`; nếu hôm nay chỉ có khoản thu thì hiện `0đ` màu `--color-text-secondary`, US07 AC5); danh sách `TransactionItem`, mới nhất trên cùng (hỗ trợ hiển thị danh mục tự tạo 2 cấp kể cả đã ẩn – US23, và nhãn "Nhiều danh mục" khi chia nhỏ – US22b).
6. **Liên kết** "Xem các ngày trước" (chữ `--color-primary`, vùng bấm >= 48px) -> `HistoryScreen` (US08).
7. **Thanh điều hướng dưới & nút nổi** – 3 tab `Trang chủ` · `Ngân sách` · `Báo cáo`; nút nổi `Fab` "+ Ghi khoản chi" màu `--color-primary` nằm giữa phía trên thanh điều hướng -> `AddExpenseScreen`; `Snackbar` đặt cao hơn nút nổi để không che khuất.

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| `SAFE` | Đã tiêu hôm nay < 70% hạn mức (và hạn mức > 0) | Số Hero `--color-success-text`; không có dòng phụ |
| `WARNING` | 70% – 100% hạn mức (hoặc hạn mức = 0 và chưa chi hôm nay – Q18) | Số Hero `--color-warning-text`; dòng phụ "Sắp chạm hạn mức hôm nay" |
| `OVER` | Đã tiêu hôm nay > hạn mức (kể cả khi hạn mức = 0 mà đã chi > 0 – Q18, US21) | Số Hero hiện số âm `−15.000đ` màu `--color-danger-text`; dòng phụ "Đã vượt 15.000đ" |
| `OUT_OF_BUDGET` | Quỹ còn lại đầu ngày <= 0 | Số Hero `0đ` màu `--color-danger-text`; dòng phụ "Đã vượt ngân sách tháng <số tiền>" khi vượt > 0 (Q17, US21) hoặc "Đã dùng hết ngân sách tháng" khi vừa đúng bằng 0 |
| `NO_BUDGET` | Chưa đặt ngân sách tháng này (US02) | Thay số Hero bằng câu "Đặt ngân sách để biết hôm nay được tiêu bao nhiêu" + nút "Đặt ngân sách tháng" -> `BudgetScreen`; ẩn `ProgressBar` |
| Tháng mới (`NewMonth` – US21) | Sang tháng mới chưa có ngân sách, tháng trước có ngân sách > 0 | Trong `DailyAllowanceCard` (`NO_BUDGET`), hiện thêm gợi ý "Tháng trước bạn đặt <số tiền>" trên nút "Đặt ngân sách tháng" |
| Chuỗi ngày (`Streak` – US16) | Có >= 1 ngày ghi liên tiếp (BR-125) | Hiện `StreakCard` dưới `DailyAllowanceCard` |
| Có kỳ định kỳ chờ (`PendingRecurring` – US09a) | Có >= 1 `RecurringOccurrence` trạng thái `PENDING` | Hiện `PendingRecurringCard` + mở được `ConfirmRecurringSheet` |
| Trống | Hôm nay chưa có giao dịch nào | Mục 5 thay bằng `EmptyState`: "Chưa có khoản chi nào hôm nay" + nút "+ Ghi khoản chi" (vẫn giữ liên kết "Xem các ngày trước" bên dưới) |
| Có khoản thu hôm nay | Có `INCOME` hôm nay (US07) | Khoản thu hiện trong danh sách với `+1.200.000đ` màu `--color-success-text`; tổng mục 5 chỉ cộng khoản chi |
| Lỗi đọc dữ liệu | Không đọc được dữ liệu trên máy | `EmptyState`: "Không tải được dữ liệu. Thử mở lại app." + nút "Thử lại" |
| Mở rộng chờ US26 | Người dùng bật `MONTHLY_ONLY` hoặc Dark Mode | `DailyAllowanceCard` đổi nhãn thành "Ngân sách tháng còn lại", số Hero hiện quỹ tháng còn lại; toàn màn chuyển sang bộ token màu tối (`design-system` mục 4.2) |

## 3. Thao tác

| Thao tác | Kết quả |
| :--- | :--- |
| Bấm `+ Ghi khoản chi` | Mở `AddExpenseScreen` (`/add`) |
| Bấm icon cài đặt | Mở `SettingsScreen` (`/settings`, US19) |
| Bấm tab `Ngân sách` / nút "Đặt ngân sách tháng" | Mở `BudgetScreen` (`from=home` khi mở từ nút trên thẻ để lưu xong tự quay về Home kèm `Snackbar` "Đã cập nhật ngân sách") |
| Bấm tab `Báo cáo` | Mở `ReportScreen` (US04) |
| Bấm nút "Xem" trên `PendingRecurringCard` | Mở `ConfirmRecurringSheet` để xác nhận ghi hoặc bỏ qua kỳ định kỳ (US09a) |
| Bấm một `TransactionItem` | Mở `EditTransactionSheet` (`/edit/[id]`, US06) |
| Bấm "Hoàn tác" trên `Snackbar` sau khi xoá (8 giây) | Khôi phục khoản vừa xoá (`restoreTransaction`), đồng bộ lại lịch nhắc 21:00 và tính lại hạn mức (US06) |
| Bấm "Bật" trên `Snackbar` mời nhắc (sau khoản thứ 3) | Mở `SettingsScreen` với hộp giải thích bật nhắc 21:00 (`askReminder=1`, US05) |
| Bấm "Xem các ngày trước" | Mở `HistoryScreen` (`/history`, US08) |
| Quay lại app sau 00:00 | Ngày, hạn mức, chuỗi ngày và danh sách tự tính lại cho ngày mới |

## 4. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | "Hôm nay" |
| Dòng ngày | "<Thứ>, <dd/mm>" – ví dụ "Thứ Sáu, 20/11" |
| Nhãn thẻ | "Hôm nay còn được tiêu" *(chờ US26 bổ sung chế độ "Ngân sách tháng còn lại")* |
| Dòng phụ `OUT_OF_BUDGET` | "Đã vượt ngân sách tháng <số tiền>" · "Đã dùng hết ngân sách tháng" |
| Dòng dành sẵn (US09b) | "Đang dành sẵn <số tiền> cho <n> khoản cố định" |
| Dòng ngân sách | "Ngân sách tháng đã dùng <x>% (<đã dùng> / <ngân sách>)" |
| `NO_BUDGET` & `NewMonth` | "Đặt ngân sách để biết hôm nay được tiêu bao nhiêu" · "Tháng trước bạn đặt <số tiền>" · nút "Đặt ngân sách tháng" |
| `StreakCard` (US16) | "Chuỗi <n> ngày ghi chép liên tiếp" · "Hôm nay đã ghi chép" · "Ghi 1 khoản hôm nay để giữ chuỗi" |
| `PendingRecurringCard` (US09a) | "Có <n> khoản định kỳ cần xác nhận" · nút "Xem" |
| `BackupReminderCard` (US27) | "Sao lưu dữ liệu định kỳ" · "Sao lưu ngay" · "Để sau" |
| Tiêu đề danh sách | "Chi tiêu hôm nay" |
| Liên kết lịch sử | "Xem các ngày trước" |
| Nút nổi | "+ Ghi khoản chi" |
| Tab | "Trang chủ" · "Ngân sách" · "Báo cáo" |
| `Snackbar` phản hồi | "Đã lưu" · "Đã cập nhật ngân sách" · "Đã lưu thay đổi" · "Đã xoá khoản <số tiền>" + "Hoàn tác" · "Không hoàn tác được. Thử lại." · "Muốn được nhắc ghi chép mỗi tối?" + "Bật" · "Đã khôi phục <n> bản ghi" |

Tên thứ: "Thứ Hai" … "Thứ Bảy", "Chủ Nhật".

## 5. Ngoài phạm vi

- Không có biểu đồ trên `HomeScreen` (biểu đồ ở `ReportScreen` – nguyên tắc "Một con số").
- Không lời chào theo tên (app không thu thập tên người dùng ở R1/R2).
- Không quảng cáo, không bắt đăng nhập.
