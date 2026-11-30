# Lộ trình Sprint 6 – Sprint 11 (R2.2, R2.3 & R3)

> **Giai đoạn:** 3, 4 · **Skill:** scrum-sprint (mục 4.1), product-discovery (mục 4) · **Trạng thái:** Lộ trình khung (viết đặc tả `.md`, PRD và Implementation Plan chi tiết ngay trước khi bước vào từng Sprint) · **Phụ trách:** Coordinator & PR Lead, PO, SM · **Cập nhật:** 01/12/2026

File này mô tả cấu trúc chi tiết các Sprint tiếp theo sau Sprint 5 để phủ kín toàn bộ **161 khung Figma** (`M0`–`M17`) và **32 thực thể dữ liệu** (`E01`–`E32`) trong [data-analysis.md](../requirements/data-analysis.md) và [screen-inventory.md](../design/screen-inventory.md).

---

## Sprint 6 – Quản lý cá nhân sâu (R2.2 · 13 SP)

**Sprint Goal:** Giúp sinh viên đặt mục tiêu tiết kiệm (Persona Minh G2), ghi bù giao dịch quên ghi, chia hoá đơn đi siêu thị ra nhiều danh mục và tra cứu nhanh bằng nhãn/tìm kiếm.

| Story | SP | Thực thể & Quy tắc | Khung Figma đã có | Cổng chuẩn bị trước khi code |
| :--- | :-: | :--- | :--- | :--- |
| **US11** Mục tiêu tiết kiệm (tạo mục tiêu, góp/rút, tiến độ & tuỳ chọn trừ quỹ) | 5 | `E12`, `E13` · `BR-60`–`BR-63`, `BR-124`, `EC-21`, `ERR_GOAL_OVERWITHDRAW` | M10 (10 khung, luồng `P13`) | Viết đặc tả `GoalListScreen.md`, PRD `US11`, Plan (nối `reserveMonthly` vào `reservedAmount` của `US09b`) |
| **US22a** Ghi giao dịch quá khứ (≤ 60 ngày), `excludeFromReport` & khoản thu cho tháng sau | 2 | `E01` (R2) · `BR-12`, `BR-16`, `Q1` PA B, `Q12`, `ERR_DATE_FUTURE`, `ERR_DATE_TOO_OLD` | M2+ (`PastDate`, `DateTooOld`) | Viết PRD `US22a`, Plan (tái sử dụng `CalendarSheet` từ `US08`) |
| **US22b** Chia một giao dịch vào nhiều danh mục (`SplitCategoriesSheet`) | 3 | `E07` (`TransactionSplit`) · `BR-14`, `ERR_SPLIT_SUM_MISMATCH` | M2+ (`SplitCategoriesSheet`, 2 khung) | Viết đặc tả `SplitCategoriesSheet.md`, PRD `US22b`, Plan |
| **US24** Gắn nhãn (`#tag`, tối đa 5/khoản), tìm kiếm & lọc giao dịch | 3 | `E08` (`Tag`, `TransactionTag`) · `ERR_NAME_DUPLICATE` | M15 (`TagPickerSheet`) + `HistoryScreen` | Viết đặc tả `TagPickerSheet.md`, PRD `US24`, Plan |

---

## Sprint 7 – Tuỳ biến Danh mục, Hạn mức & Trải nghiệm (R2.2b · 13 SP)

**Sprint Goal:** Cá nhân hoá hoàn chỉnh cấu trúc danh mục chi/thu, đặt trần chi tiêu cho từng danh mục và cá nhân hoá giờ nhắc / giao diện tối.

| Story | SP | Thực thể & Quy tắc | Khung Figma đã có | Cổng chuẩn bị trước khi code |
| :--- | :-: | :--- | :--- | :--- |
| **US23** Danh mục tự tạo (tối đa 2 cấp), ẩn/gộp danh mục (hoàn tác 24h) & danh mục khoản thu | 5 | `E03` (R2: `parentId`, `hidden`, `kind=INCOME`) · `BR-40`–`BR-43`, `EC-22` | M13 (5 khung) | Viết đặc tả `CategoryManageScreen.md`, PRD `US23`, Plan (chuyển `CATEGORIES` từ hằng số sang bảng SQLite seed 6 mục hệ thống) |
| **US14** Hạn mức chi theo từng danh mục (`CARRY_LEFTOVER`, cảnh báo tổng vượt ngân sách) | 5 | `E09` (`CategoryBudget`) · `BR-26`, `BR-27` | M14 (4 khung `CategoryBudget*`, luồng `P12`) | Viết đặc tả `CategoryBudgetScreen.md`, PRD `US14`, Plan |
| **US26** Tuỳ chỉnh giờ nhắc, chế độ ngân sách tháng (`MONTHLY_ONLY`) & Dark Mode | 3 | `E04` (`reminderTime`, `budgetMode`) · `F12` | Mở rộng `SettingsScreen` | Bổ sung bộ biến màu tối vào `.agents/skills/design-system/SKILL.md` §4.2 trước khi viết PRD `US26` |

---

## Sprint 8a – Tài chính xã hội sinh viên (R2.3 · 10 SP)

**Sprint Goal:** Hỗ trợ các tình huống đặc trưng của sinh viên ở trọ chung: chia tiền ăn/phòng trọ và ghi nhớ vay mượn bạn bè mà không làm lệch hạn mức ngày.

| Story | SP | Thực thể & Quy tắc | Khung Figma đã có | Cổng chuẩn bị trước khi code |
| :--- | :-: | :--- | :--- | :--- |
| **US15** Chia tiền nhóm phòng trọ (chia đều/chính xác/%) & gợi ý thanh toán ít lượt nhất | 5 | `E16`–`E18` · `BR-80`–`BR-84`, `EC-19`, `Q11` | M12 (10 khung, luồng `P15`) | Viết đặc tả `SplitGroupListScreen.md`, PRD `US15`, Plan |
| **US12** Vay mượn bạn bè, trả từng phần, nhắc đến hạn & xoá nợ | 5 | `E14`, `E15` · `BR-70`–`BR-75`, `BR-123`, `EC-20`, `Q10` | M11 (11 khung, luồng `P14`) | Xác nhận giả thuyết `N5` từ phỏng vấn thực tế; viết đặc tả `DebtListScreen.md`, PRD `US12`, Plan |

---

## Sprint 8b – Đa ví & Đối chiếu số dư (R2.3 · 8 SP)

**Sprint Goal:** Cho phép sinh viên tách tiền mặt, ngân hàng, ví điện tử và chuyển tiền/đối chiếu số dư mà vẫn giữ trải nghiệm ghi nhanh ≤ 3 thao tác nhờ `defaultWalletId`.

| Story | SP | Thực thể & Quy tắc | Khung Figma đã có | Cổng chuẩn bị trước khi code |
| :--- | :-: | :--- | :--- | :--- |
| **US13a** Quản lý đa ví (`CASH/BANK/EWALLET/SAVINGS`), số dư & cờ `includeInBudget` | 5 | `E06` (`Wallet`), `E01.walletId`, `E04.defaultWalletId` · `BR-24`, `BR-34`, `BR-35`, `EC-18` | M8 (6 khung đầu) + M2+ (`WalletPicker`) | Xác nhận nhu cầu từ phỏng vấn; viết đặc tả `WalletListScreen.md`, PRD `US13a`, Plan |
| **US13b** Chuyển tiền giữa ví (`TRANSFER_OUT/IN`) & đối chiếu số dư (`ADJUSTMENT`) | 3 | `E01` (`transferPeerId`) · `BR-15`, `BR-30`–`BR-33`, `BR-36`, `EC-17` | M8 (6 khung còn lại, luồng `P10`) | Viết đặc tả `TransferSheet.md`, PRD `US13b`, Plan |

---

## Sprint 9 – Sprint 11: Lớp R3 – Cloud, Đồng bộ & Web Admin (38 SP)

> **Cổng cứng bắt buộc trước khi bắt đầu Sprint 9:**
> 1. Viết và duyệt **ADR-06** (chọn nền tảng Backend/DB đám mây, xác thực không mật khẩu, mã hoá truyền/lưu và giao thức đồng bộ `serverVersion`).
> 2. Chốt **Q14** (đối chiếu văn bản pháp luật về bảo vệ dữ liệu cá nhân tại Việt Nam cho `ConsentRecord`, `DataRequest`, thời hạn xoá hẳn tài khoản).
> 3. Viết lại nội dung `PrivacyScreen` (cập nhật cam kết lưu trữ khi có máy chủ).

| Sprint | Story | SP | Phạm vi chính (`E20`–`E32`, `M16`–`M17`) |
| :-: | :--- | :-: | :--- |
| **Sprint 9** (10 SP) | **US17a** Đăng nhập không mật khẩu, thiết bị & `ConsentRecord`<br>**US17b** Đồng bộ offline-first (`serverVersion`) & giải xung đột theo trường | 5<br>5 | `E20`, `E21`, `E23`, `E31` · `BR-100`–`BR-105`, `EC-24`, `EC-25` · Figma M16 (luồng `P17`) |
| **Sprint 10** (13 SP) | **US17c** Sổ chi tiêu chia sẻ (`OWNER/EDITOR/VIEWER`)<br>**US17d** Yêu cầu xuất/xoá tài khoản (`PENDING_DELETION`)<br>**US18a** Web Admin: đăng nhập 2FA, RBAC & `AuditLog` bất biến | 5<br>3<br>5 | `E22`, `E24`, `E25`, `E32` · `BR-112`, `BR-116`, `EC-26`, `EC-27` · Figma M16, M17 |
| **Sprint 11** (15 SP) | **US18b** Web Admin: Dashboard chỉ số gộp (≥ 10 thiết bị) & Góp ý<br>**US18c** Web Admin: Thông báo trong app, `AppConfig` & `SystemCategory`<br>**US18d** Web Admin: Hỗ trợ tài khoản (`BR-111`) & xử lý `DataRequest` | 5<br>5<br>5 | `E26`–`E30`, `E32` · `BR-110`, `BR-111`, `BR-113`–`BR-116`, `BR-130` · Figma M17 (luồng `P18`) |
