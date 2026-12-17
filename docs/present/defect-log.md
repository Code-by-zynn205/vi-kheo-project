# Nhật ký lỗi tập trung – Ví Khéo (Defect Log)

> **Giai đoạn:** 5 – Verify & Release · **Skill:** verify-change (mục 3) · **Trạng thái:** Đã xử lý toàn bộ lỗi ghi nhận tới PR #32 · **Phụ trách:** QA & Reviewer, Lê Thị Nhật Vy, Phạm Viết Hưng, FE/BE Builders · **Cập nhật:** 17/12/2026

Tổng hợp toàn bộ lỗi phát hiện trong quá trình kiểm thử chéo (Cross-Review QA), rà soát giao diện toàn ứng dụng (`docs/design/ui-review-full-app.md`) và các vòng kiểm thử tích hợp tới PR #32.

## 1. Tổng hợp lỗi đã phát hiện & xử lý

| Mã lỗi | Mức độ | Giai đoạn / Vòng | Mô tả lỗi | File / Phạm vi ảnh hưởng | Cách khắc phục & Bằng chứng | Trạng thái |
| :-: | :-: | :--- | :--- | :--- | :--- | :---: |
| **UI-BUG-01** | Cao | Pre-Demo Audit | Thanh 3 tab dưới (`Trang chủ`, `Ngân sách`, `Báo cáo`) thiếu `tabBarIcon` | `src/app/(tabs)/_layout.tsx`, `src/components/Icon.tsx` | Bổ sung icon `home`, `report` (đủ 20 icon) và gắn `tabBarIcon` 24x24 (PR #30, `43fa2c7`) | **Đã đóng** |
| **UI-BUG-02** | Cao | Pre-Demo Audit | Xoá giao dịch từ `ReportCategoryDetailScreen` quay lại bằng `router.back()` không hiện `Snackbar` "Hoàn tác" 8 giây | `src/hooks/reportDetailFeedback.ts`, `EditTransactionSheet.tsx`, `ReportCategoryDetailScreen.tsx` | Thêm hàng đợi phản hồi 1 lần trong bộ nhớ + xử lý hoàn tác cả khi danh mục tạm rỗng (PR #30) | **Đã đóng** |
| **UI-BUG-03** | Trung bình | Pre-Demo Audit | 25 vị trí viết cứng `fontWeight: '600'` thay vì dùng token `typography` | `src/theme/typography.ts`, 8 màn hình, 12 component | Bổ sung token `bodyStrong`, `captionStrong` và thay thế 100% vị trí viết cứng (PR #30) | **Đã đóng** |
| **UI-BUG-04** | Trung bình | Pre-Demo Audit | Số tổng chi ở tâm `DonutChart` thiếu `adjustsFontSizeToFit`, dễ cắt `"…"` khi >= 10.000.000đ trên màn 360px | `src/components/DonutChart.tsx` | Thêm `adjustsFontSizeToFit` và `minimumFontScale={0.75}` (PR #30) | **Đã đóng** |
| **UI-BUG-05** | Trung bình | Pre-Demo Audit | Bộ lọc `HistoryScreen` và `RecurringFormScreen`/`RecurringItem` đọc mảng cứng 6 danh mục thay vì danh mục tự tạo US23 | `HistoryScreen.tsx`, `RecurringFormScreen.tsx`, `RecurringItem.tsx` | Đồng bộ qua `useCategoryList()` và `resolveCategoryMeta` (PR #30) | **Đã đóng** |
| **UI-BUG-06** | Trung bình | Pre-Demo Audit | `TransactionItem` chưa hiện icon & tên danh mục thu tự tạo (US23 AC7) | `src/components/TransactionItem.tsx` | Giải mã danh mục `INCOME` hợp lệ mà vẫn giữ tương thích khoản thu cũ không danh mục (PR #30) | **Đã đóng** |
| **UI-BUG-07** | Trung bình | Pre-Demo Audit | Câu báo lỗi tải dữ liệu trên `RecurringListScreen` và `RecurringFormScreen` hiển thị nhầm `'Chưa lưu được. Thử lại.'` thay vì `'Không tải được dữ liệu. Thử lại.'` | `src/screens/RecurringListScreen.tsx`, `src/screens/RecurringFormScreen.tsx`, `__tests__/` | Cập nhật `LOAD_ERROR_TEXT = 'Không tải được dữ liệu. Thử lại.'` tách biệt khỏi `SAVE_ERROR_TEXT` và cập nhật test (PR #30) | **Đã đóng** |
| **UI-BUG-08** | Thấp | Pre-Demo Audit | `DeleteAllDataScreen` ghi `helperText="Gõ chính xác, có dấu"` dù Q20 đã cho phép gõ cả `XOÁ` và `XOA` không dấu | `DeleteAllDataScreen.tsx`, `DeleteAllDataScreen.md` | Cập nhật `helperText` khớp Q20 và đồng bộ đặc tả (PR #30, `db6d1bc`) | **Đã đóng** |
| **UI-BUG-09** | Trung bình | Pre-Demo Audit | Nút `"Hạn mức danh mục"` hiện khi `ReportScreen` đang tải/lỗi; vùng cuộn `EditTransactionSheet` hẹp; `SegmentedControl` dùng sai token | `ReportScreen.tsx`, `EditTransactionSheet.tsx`, `SegmentedControl.tsx` | Đưa nút vào đúng nhánh `ok`, tối ưu bố cục cuộn và sửa token màu (PR #30) | **Đã đóng** |
| **DEF-US26-01** | Trung bình | QA Round 2 (`US26`) | Khi `syncReminders` lỗi, chọn lại đúng giờ nhắc cũ không cho phép thử lại | `src/screens/SettingsScreen.tsx` | Sửa điều kiện lưu trạng thái giờ nhắc để cho phép retry đúng giờ cũ (`43580ae`, PR #31) | **Đã đóng** |
| **DEF-US13-01** | Cao | QA Round 2 (`US13`) | Khôi phục sao lưu chưa giữ tách biệt từng ví và ranh giới ngân sách theo ví (`budgetWalletIds`) | `src/storage/backup.ts`, `src/logic/backup.ts` | Giữ nguyên danh sách ví và ranh giới ngân sách khi import JSON (`d4acc07`, PR #32) | **Đã đóng** |
| **DEF-US13-02** | Cao | QA Round 2 (`US13`) | `filterTransactions` cộng nhầm giao dịch `TRANSFER` / `ADJUSTMENT` vào `totalIncome` | `src/logic/tagSearch.ts` | Chỉ cộng `type === 'INCOME'` vào `totalIncome` (`e4c96f0`, PR #32) | **Đã đóng** |
| **DEF-US12-01** | Trung bình | QA `US12` | Lỗi tràn bố cục `DebtCard` / `DebtPaymentSheet` trên màn hình 360px | `DebtCard.tsx`, `DebtPaymentSheet.tsx` | Sửa flex/shrink và kiểm chứng bằng `us12-fix-layout-test.jsx`, `us12-fix-sheet-test.jsx` (PR #27) | **Đã đóng** |

## 2. Tổng kết chỉ số lỗi

- **Tổng số lỗi đã ghi nhận & sửa:** 13 lỗi (3 Cao, 9 Trung bình, 1 Thấp).
- **Tỷ lệ xử lý:** 13/13 (100% đã đóng và có test hồi quy tự động kèm theo).
- **Lỗi tồn đọng (Open):** 0 lỗi trên nhánh `main` (chờ kết quả UAT trên điện thoại thật để ghi nhận thêm nếu phát sinh).
