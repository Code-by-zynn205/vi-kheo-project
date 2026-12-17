# PRD – US25: Báo cáo nâng cao (chi tiết danh mục, chọn kỳ quá khứ và thu–chi)

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Đã duyệt (đã triển khai & đối chiếu PR #20) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên, tôi muốn bấm vào từng danh mục trong báo cáo để xem các khoản cụ thể, lùi xem báo cáo các tuần/tháng trước và xem tóm tắt tổng thu–tổng chi so với tháng trước, để rút kinh nghiệm cho tháng sau. |
| Nguồn | F30 · `screen-inventory.md` M14 (`ReportCategoryDetailScreen`) · `figma-gap-report.md` (D8, mục 4.4) · `US04` §6 · `US07` §6 |
| Ưu tiên · Story Point · Sprint | Could → Sprint 5 (R2.1) · 5 SP |
| Màn hình | `docs/design/screens/ReportCategoryDetailScreen.md` · `ReportScreen.md` (mở rộng) · `EditTransactionSheet.md` (US06) |
| Phụ thuộc | US04 (`ReportScreen`, `DonutChart`, `reportByCategory`), US06 (`EditTransactionSheet`), US07 (`INCOME`) |
| Dữ liệu | `data-analysis.md` E01, E03, E05 (`firstOpenDate`); BR-04, BR-05, BR-91 |

## 1. Bối cảnh

`US04` (Sprint 3) chỉ cho xem tổng chi của tuần/tháng hiện tại và không bấm vào danh mục được. Khi dùng app qua tháng thứ hai, sinh viên cần lùi xem tháng trước, kiểm tra tổng thu–chi chênh lệch bao nhiêu, và chạm vào một danh mục (ví dụ "Ăn uống 48%") để thấy cụ thể những khoản nào làm mục đó cao — thậm chí sửa/xoá ngay khoản nhập nhầm.

## 2. Luồng thao tác chính

1. Trên `ReportScreen`, người dùng giữ nguyên bộ lọc `Tuần này | Tháng này`, đồng thời có thanh điều hướng kỳ `‹  Tháng 11/2026  ›` (hoặc `‹  16/11 – 22/11  ›`) để lùi/tiến sang các kỳ trước; mũi tên `›` vô hiệu ở kỳ hiện tại.
2. Dưới `DonutChart`, hiện dòng kết luận ngắn: `"<Tên danh mục> là danh mục chi nhiều nhất (<x>%)"` (chỉ hiện khi có ≥ 1 khoản chi).
3. Ở chế độ tháng, hiện thẻ **"Thu – Chi kỳ này"** gồm Tổng thu (`+…đ`), Tổng chi (`−…đ`), Chênh lệch (`+…đ` / `−…đ`) và dòng so sánh phần trăm chi tiêu với tháng trước (nếu tháng trước có chi > 0).
4. Bấm vào bất kỳ hàng danh mục nào → mở `ReportCategoryDetailScreen` hiển thị thẻ tóm tắt danh mục + danh sách `TransactionItem` của danh mục đó trong đúng kỳ đang xem; bấm một khoản mở `EditTransactionSheet` (US06).

## 3. Dữ liệu

| Thực thể | Đọc / Ghi | Trường dùng | Theo |
| :--- | :--- | :--- | :--- |
| E01 `Transaction` | R | Giao dịch chưa xoá theo khoảng ngày của kỳ chọn và tháng liền trước | `listTransactions` · BR-04, BR-05, BR-91 |
| E03 `Category` | R | Tên, màu `--color-cat-*` | `CATEGORIES` |
| E05 `AppMeta` | R | `firstOpenDate` (xác định kỳ cũ nhất được phép lùi tới) | `getAppMeta()` |

## 4. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Ở `ReportScreen` (chế độ Tháng hoặc Tuần) | Bấm `‹` / `›` trên thanh điều hướng kỳ | Lùi/tiến đúng 1 tháng (hoặc 1 tuần từ T2→CN); không tiến quá kỳ hiện tại (`›` vô hiệu); không lùi trước kỳ chứa `firstOpenDate` (`‹` vô hiệu); đổi chế độ Tuần ↔ Tháng đặt lại về kỳ hiện tại | Unit test + QA auto | `ReportCategoryDetailScreen.md` §1.1 |
| AC2 | Kỳ đang xem có ≥ 1 danh mục chi | Xem dưới `DonutChart` | Hiện đúng `"<Tên danh mục> là danh mục chi nhiều nhất (<x>%)"` (lấy hàng đầu tiên sau khi sắp xếp) | QA auto | `figma-gap-report.md` mục 4.4 |
| AC3 | Tháng 11 có Thu `3.700.000đ`, Chi `2.000.000đ`; tháng 10 có Chi `2.500.000đ` | Xem thẻ `"Thu – Chi kỳ này"` | Hiện Tổng thu `+3.700.000đ`, Tổng chi `−2.000.000đ`, Chênh lệch `+1.700.000đ`, so sánh `"Giảm 20% so với tháng trước"` (làm tròn số nguyên gần nhất); nếu tháng trước chi = 0 thì ẩn dòng so sánh % | Unit test + QA auto | `ReportCategoryDetailScreen.md` §1.1 |
| AC4 | Đang xem báo cáo kỳ `01/11 – 30/11` | Bấm vào hàng `"Ăn uống"` | Mở `ReportCategoryDetailScreen` với tiêu đề `"Ăn uống"`, dòng phụ `"01/11 – 30/11"`, tóm tắt `"48% tổng chi · <n> khoản"` và đúng danh sách giao dịch chi thuộc `an_uong` trong kỳ (không lẫn danh mục khác, không lẫn `INCOME` hay đã xoá) | Unit test + QA auto + điện thoại | `screen-inventory.md` M14 |
| AC5 | Đang ở `ReportCategoryDetailScreen` | Bấm một khoản → sửa/xoá qua `EditTransactionSheet` | Danh sách chi tiết và tổng trên `ReportScreen` tự cập nhật; nếu xoá hết khoản của danh mục đó thì hiện `EmptyState` `"Không còn khoản chi nào trong mục này"` + nút `"Quay lại báo cáo"` | QA auto + điện thoại | `ReportCategoryDetailScreen.md` §2 |
| AC6 | Đổi kỳ `‹`/`›` liên tục | Đọc DB bất đồng bộ | Chống stale race (`requestId` + reset `loaded = null`): không hiển thị số liệu của kỳ cũ dưới tiêu đề kỳ mới | QA auto | Review Focus US04/US03 |

## 5. Test case

| # | Dữ liệu | Kết quả mong đợi | AC |
| :-: | :--- | :--- | :-: |
| AR1 | `stepReportPeriod('month', 0, '2026-11-20', '2026-09-10')` lùi 1, 2, 3 bước | Tháng 10, Tháng 9, bị chặn tại Tháng 9 | AC1 |
| AR2 | `computeCashflowSummary`: thu `3.700.000`, chi `2.000.000`, tháng trước chi `2.500.000` | `net: 1_700_000`, `changePercent: -20`, `direction: 'DOWN'` | AC3 |
| AR3 | Tháng trước chi `0` | `changePercent: null` (không chia cho 0) | AC3 |
| AR4 | `filterCategoryTransactions(items, 'an_uong', '2026-11-01', '2026-11-30')` | Chỉ giữ `EXPENSE`, `an_uong`, trong khoảng ngày, sắp mới nhất trước | AC4 |

## 6. Ngoài phạm vi

- Xuất PDF, biểu đồ đường đa năm, phân tích theo danh mục khoản thu (danh mục thu thuộc `US23` – Sprint 7).

## 7. Skill áp dụng khi code

| Skill | Mục | Dùng cho |
| :--- | :--- | :--- |
| `budget-logic` | 4.3, 6 | Hàm thuần `src/logic/reportPeriods.ts` & `computeCashflowSummary` |
| `frontend-ui` | 4, 6 | Mở rộng `ReportScreen`, dựng `ReportCategoryDetailScreen` nối `EditTransactionSheet` |
| `design-system` | 4.2, 4.3, 6 | `DateNavigator` (tái sử dụng từ US08), `TransactionItem`, `EmptyState`, token màu |

## 8. Câu hỏi mở

Không có.

## 9. Lịch sử thay đổi

| Ngày | Thay đổi | Người sửa | Đã báo người code |
| :--- | :--- | :--- | :--- |
| 01/12/2026 | Tạo PRD `US25` từ Figma M14, `figma-gap-report.md` D8 & `US04` §6 | Coordinator & PR Lead (Antigravity) | — |
