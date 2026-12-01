# Thiết kế kỹ thuật – US13b Chuyển tiền giữa ví & đối chiếu số dư

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, budget-logic (mục 4.1, 4.2), frontend-ui (mục 4.3) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US13b-wallet-transfers.md`

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Schema SQLite | Migration mở rộng `transactions`: thêm cột `transfer_peer_id TEXT`, `adjustment_sign INTEGER` (hoặc `amount` dương + `direction`/`type` `ADJUSTMENT_IN`/`ADJUSTMENT_OUT` hoặc giữ `type = 'ADJUSTMENT'` với cột `signed_delta INTEGER` vì `transactions.amount` có `CHECK (amount BETWEEN 1 AND 99999999)`!) và nới ràng buộc `type` hỗ trợ `TRANSFER_OUT`, `TRANSFER_IN`, `ADJUSTMENT` | **Phát hiện kiến trúc quan trọng:** ở SQLite không `ALTER CHECK` trực tiếp được — migration cần bảng mới + copy dữ liệu trong `withTransactionAsync` (hoặc cột `signed_delta` cho `ADJUSTMENT` âm/dương) và test kỹ trên `sql.js`! |
| Ghi/sửa/xoá cặp chuyển ví | `createTransferAtomic`, `updateTransferAmountAtomic`, `deleteTransferAtomic`, `restoreTransferAtomic` trong `src/storage/transfers.ts` luôn chạy trong `withTransactionAsync` cho cả 2 dòng đối ứng | Bảo đảm bất biến BR-30 & EC-17 |
| Ảnh hưởng quỹ tháng (`BR-33`) | Trong `computeDailyAllowance`: cộng `TRANSFER_IN` có ví nguồn `includeInBudget = false` & ví đích `true`; trừ `TRANSFER_OUT` có ví nguồn `true` & ví đích `false`; bỏ qua chuyển nội bộ và `ADJUSTMENT` (`BR-15`, `BR-32`) | Khớp 100% công thức 10.2 `data-analysis.md` |
