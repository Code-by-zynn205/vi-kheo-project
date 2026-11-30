# Thiết kế kỹ thuật – US25 Báo cáo nâng cao (chi tiết danh mục, chọn kỳ quá khứ và thu–chi)

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, frontend-ui (mục 4.3), budget-logic (mục 4.3) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US25-advanced-reports.md`

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Tính kỳ lùi/tiến & Thu–Chi | Hàm thuần `src/logic/reportPeriods.ts`: `getReportRange(mode, offset, today)`, `canStepReportPrev(mode, offset, today, minDate)`, `computeCashflowSummary(currentItems, prevExpenseTotal)`, `filterCategoryTransactions(...)` | Không tự đọc giờ máy, dễ kiểm thử mọi mốc tháng 28–31 ngày và tuần giao năm |
| Tái sử dụng `DateNavigator` | Mở rộng `DateNavigator` (từ US08) nhận `label`, `prevDisabled`, `nextDisabled`, `onPrev`, `onNext` cho cả ngày (Lịch sử) và tuần/tháng (Báo cáo) | Thống nhất UI 48×48px |
| Màn chi tiết danh mục | Route `src/app/report-category.tsx` nhận params `{ categoryId, from, to, totalPeriodExpense }`; đọc lại từ SQLite khi lấy focus (`useFocusEffect`) để tự phản ánh mọi sửa/xoá từ `EditTransactionSheet` | Không bị dữ liệu cũ sau khi sửa/xoá khoản |

## Giao diện tạo ra cho story sau

- `src/app/report-category.tsx` (sẽ nối trực tiếp với màn hạn mức danh mục `US14` ở Sprint 7!)
