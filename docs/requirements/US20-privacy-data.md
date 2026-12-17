# PRD – US20: Quyền riêng tư, giới thiệu và xoá toàn bộ dữ liệu

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Đã duyệt (đã triển khai & đối chiếu PR #17) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên, tôi muốn biết dữ liệu của mình được lưu ở đâu và xoá được toàn bộ khi cần, để yên tâm dùng app. |
| Nguồn | F25 · EC-10 · BR-129 · Q20 – `docs/discovery/06-journey-features.md` |
| Ưu tiên · Story Point · Sprint | Should · 2 · Sprint 4 (R1.5) |
| Màn hình | `docs/design/screens/SettingsScreen.md` (3 dòng còn lại của mục "Khác") · `PrivacyScreen.md` · `AboutScreen.md` · `DeleteAllDataScreen.md` |
| Phụ thuộc | US01 (SQLite), US19 (khung `SettingsScreen`), US05 (huỷ lịch thông báo khi xoá toàn bộ dữ liệu) |
| Dữ liệu | `data-analysis.md` E01, E02, E04, E05; BR-120, BR-129; EC-10, EC-13; Q20 |

## 1. Bối cảnh

Ví Khéo chạy hoàn toàn trên điện thoại, không đăng nhập, không máy chủ (ADR-02). Người dùng cần nơi đọc rõ cam kết quyền riêng tư, thông tin nhóm phát triển và cách tự xoá sạch toàn bộ dữ liệu trên máy khi không dùng nữa hoặc khi muốn bắt đầu lại từ đầu.

## 2. Luồng thao tác chính

1. Mở `SettingsScreen`, trong mục "Khác" hiện đủ 4 dòng: "Thông tin dùng thử" (US19), "Quyền riêng tư", "Giới thiệu", "Xoá toàn bộ dữ liệu" (tone danger).
2. Bấm "Quyền riêng tư" → `PrivacyScreen` (4 thẻ tĩnh giải thích lưu trữ trên máy, dữ liệu không thu, quy tắc dùng thử và gỡ app).
3. Bấm "Giới thiệu" → `AboutScreen` (logo, phiên bản lấy từ bản build, mô tả, thông tin nhóm/môn học/giảng viên).
4. Bấm "Xoá toàn bộ dữ liệu" → `DeleteAllDataScreen` → đọc khung cảnh báo → gõ `XOÁ` (hoặc `XOA` không dấu theo Q20) → nút "Xoá toàn bộ dữ liệu" bật → bấm → xoá nguyên tử toàn bộ bảng SQLite, huỷ toàn bộ lịch nhắc thông báo, reset về `SplashScreen` → `OnboardingScreen`.

## 3. Dữ liệu

| Thực thể | Đọc / Ghi | Trường dùng | Theo |
| :--- | :--- | :--- | :--- |
| E01 `Transaction` | D | Xoá toàn bộ dòng bảng `transactions` | BR-129, EC-13 |
| E02 `MonthlyBudget` | D | Xoá toàn bộ dòng bảng `monthly_budgets` | BR-129, EC-13 |
| E04 `Settings` | U/D | Khôi phục mặc định (`reminderEnabled = 0`, `onboardingDoneAt = NULL`, `reminderInviteShownAt = NULL`) | BR-120, BR-129 |
| E05 `AppMeta` | U/D | Sinh lại `installId` và đặt lại `firstOpenDate` ở lần khởi chạy kế tiếp | BR-129 |

**Quy tắc nghiệp vụ áp dụng:** BR-120 (mở lại onboarding sau khi xoá), BR-129 (gõ xác nhận, không hoàn tác), EC-13 (chạy trong `withTransactionAsync` để không có trạng thái xoá dở dang).

## 4. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Ở `SettingsScreen` | Xem mục "Khác" | Hiện đủ 4 `ListRow`: "Thông tin dùng thử", "Quyền riêng tư", "Giới thiệu", "Xoá toàn bộ dữ liệu" (màu `--color-danger-text`) | Điện thoại + QA auto | `SettingsScreen.md` mục 1.6 |
| AC2 | Ở `SettingsScreen` | Bấm "Quyền riêng tư" | Mở `PrivacyScreen` với đúng 4 thẻ nội dung theo `PrivacyScreen.md` mục 4; nút quay lại về `SettingsScreen` | Điện thoại + QA auto | `PrivacyScreen.md` |
| AC3 | Ở `SettingsScreen` | Bấm "Giới thiệu" | Mở `AboutScreen` với logo, tên "Ví Khéo", phiên bản động từ `expo-constants`, mô tả và thẻ nhóm/môn học/giảng viên | Điện thoại + QA auto | `AboutScreen.md` |
| AC4 | Ở `DeleteAllDataScreen` | Ô xác nhận trống hoặc gõ chữ khác (`"xoa"`, `"XO"`, `"XÓA"`) | Nút "Xoá toàn bộ dữ liệu" vô hiệu | Unit test + QA auto | BR-129 · `DeleteAllDataScreen.md` |
| AC5 | Ở `DeleteAllDataScreen` | Gõ `"XOÁ"` hoặc `"XOA"` (chữ hoa, bỏ khoảng trắng đầu/cuối – Q20) | Nút "Xoá toàn bộ dữ liệu" (variant danger) bật | Unit test + QA auto | BR-129 · Q20 |
| AC6 | Đang có giao dịch, ngân sách và lịch nhắc đang bật | Bấm "Xoá toàn bộ dữ liệu" khi nút đã bật | Chạy giao dịch nguyên tử (`withTransactionAsync`) xoá toàn bộ giao dịch, ngân sách, đặt lại `settings` & `app_meta`, huỷ toàn bộ lịch thông báo (US05), không có Snackbar Hoàn tác, điều hướng replace về luồng mở app lần đầu (`OnboardingScreen`) | Unit test + QA auto + điện thoại | BR-120, BR-129, EC-13 |
| AC7 | Quá trình xoá gặp lỗi DB | DB báo lỗi giữa chừng | Rollback toàn bộ giao dịch (dữ liệu cũ còn nguyên), hiện Snackbar "Chưa xoá được dữ liệu. Thử lại." và mở khoá nút | Unit test + QA auto | EC-13 |

## 5. Test case

### 5.1 Hàm thuần & SQLite (`sql.js`)
| # | Tình huống | Kết quả mong đợi | AC |
| :-: | :--- | :--- | :-: |
| D1 | `isDeleteConfirmValid('')`, `'xoa'`, `'XO'`, `'XÓA'` | `false` | AC4 |
| D2 | `isDeleteConfirmValid('XOÁ')`, `'  XOÁ  '`, `'XOA'` | `true` | AC5 |
| D3 | `deleteAllData()` khi có 5 giao dịch, 2 ngân sách, `onboardingDoneAt` khác null | Tất cả bảng sạch, `settings` về mặc định (`onboardingDoneAt = null`), `app_meta` xoá sạch | AC6 |
| D4 | Trigger lỗi SQLite ở bước cuối của `deleteAllData()` | Rollback toàn bộ; 5 giao dịch và 2 ngân sách còn nguyên | AC7 |

### 5.2 Giao diện (điện thoại thật)
| # | Bước | Kết quả mong đợi | AC |
| :-: | :--- | :--- | :-: |
| 1 | Mở Cài đặt → kiểm 4 dòng trong "Khác" → mở từng màn Quyền riêng tư & Giới thiệu | Đủ chữ nguyên văn, rộng 360px không vỡ | AC1–AC3 |
| 2 | Mở Xoá toàn bộ dữ liệu → thử gõ sai → gõ `XOÁ` → bấm Xoá | Nút chỉ bật khi đúng; xoá xong về Onboarding; bấm Back Android không quay lại màn cũ | AC4–AC6 |

## 6. Ngoài phạm vi

- Xoá một phần theo tháng/danh mục.
- Tự động sao lưu trước khi xoá (người dùng tự sao lưu qua US10).
- Văn bản pháp lý R3 cho đăng nhập/máy chủ (`PrivacyScreen` sẽ viết lại khi lên Sprint 9).

## 7. Skill áp dụng khi code

| Skill | Mục | Dùng cho |
| :--- | :--- | :--- |
| `frontend-ui` | 4, 6 | `PrivacyScreen`, `AboutScreen`, `DeleteAllDataScreen`, cập nhật `SettingsScreen` |
| `design-system` | 4.2, 4.3, 6 | `TopBar`, `ListRow` (tone danger), `TextField`, `Button` (danger) |
| `budget-logic` | 4.1, 6 | `deleteAllData` nguyên tử trong `src/storage/`, hàm thuần `isDeleteConfirmValid` |

## 8. Câu hỏi mở

Không còn câu hỏi chặn (Q20 đã chốt ngày 01/12/2026: chấp nhận cả `XOÁ` và `XOA` chữ hoa).

## 9. Lịch sử thay đổi

| Ngày | Thay đổi | Người sửa | Đã báo người code |
| :--- | :--- | :--- | :--- |
| 01/12/2026 | Tạo PRD chính thức từ 3 đặc tả màn hình & BR-129 | Coordinator & PR Lead (Antigravity) | — |
