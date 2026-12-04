# Màn hình `CategoryBudgetScreen` (nhóm Hạn mức theo danh mục – M14)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng, Lê Thị Phát · **Cập nhật:** 05/12/2026

- **User Story:** US14 (Done, PR #28 – Hạn mức chi theo từng danh mục cấp 1 & chuyển phần dư dương) · liên kết US23 (Done, PR #28 – danh mục tự tạo, gộp giao dịch danh mục con lên cha theo `BR-43`), US25 (Done, PR #20 – nút "Xem chi tiết" mở `ReportCategoryDetailScreen`), US22b (Done, PR #26 – tính đúng các phần chia `TransactionSplit`)
- **Sprint:** 7 (R2.2b – Done, PR #28)
- **Mã nguồn đã triển khai:** `src/screens/CategoryBudgetScreen.tsx`, `src/components/CategoryBudgetRow.tsx`, `src/components/CategoryBudgetSheet.tsx`
- **Figma:** `screen-inventory.md` M14 (`CategoryBudgetScreen / Default`, `/ OverLimit`, `/ SumExceedsBudget`, `CategoryBudgetSheet / Edit`) · Prototype luồng `P12` · đối chiếu lần cuối 05/12/2026
- **Mở từ:** hàng `ListRow` `"Hạn mức theo danh mục"` trên `BudgetScreen` hoặc nút `"Hạn mức danh mục"` ở cuối `ReportScreen` (`/category-budgets`)

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục `CategoryBudgetScreen` & `CategoryBudgetSheet`

### 1.1 `CategoryBudgetScreen`
1. `TopBar` back-title: `"Hạn mức danh mục · Tháng 11/2026"`.
2. Khung cảnh báo tổng (chỉ hiện khi tổng các hạn mức danh mục > ngân sách tháng — `SumExceedsBudget`, `BR-26`): nền `--color-warning-light`, viền `--color-warning-text`, chữ `--color-warning-text`: `"Tổng hạn mức danh mục (3.500.000đ) đang lớn hơn ngân sách tháng (3.000.000đ)"` — chỉ cảnh báo, không chặn lưu.
3. Danh sách `CategoryBudgetRow` (`design-system` mục 4.3 — cho các danh mục chi cấp 1 đã đặt hạn mức; nếu chưa có hạn mức nào thì hiện gợi ý `"Chưa có hạn mức nào. Chạm một danh mục bên dưới để đặt."`):
   - Dòng trên: chấm màu + tên danh mục + `StatusChip` (`"An toàn"` < ngưỡng cảnh báo, `"Sắp chạm"` >= ngưỡng cảnh báo đến 100%, `"Vượt mức"` > 100% — `OverLimit`).
   - `ProgressBar` tỷ lệ `đã chi (gồm danh mục con – BR-43 và phần chia – US22b) / hạn mức hiệu dụng (gồm phần dư chuyển sang nếu CARRY_LEFTOVER – BR-27)`.
   - Dòng dưới: `"Đã chi 750.000đ / 1.000.000đ (Còn 250.000đ)"` hoặc `"Đã vượt 120.000đ"` (màu `--color-danger-text`); ghi chú nhỏ `"+100.000đ dư tháng trước"` nếu có phần dư dương chuyển sang.
   - Bấm một hàng -> mở `CategoryBudgetSheet (Edit)` để đặt/sửa/xoá hạn mức; chạm nút `"Xem chi tiết"` -> mở `ReportCategoryDetailScreen` (US25).
4. Các danh mục chi cấp 1 chưa đặt hạn mức nằm ở mục `"Chưa đặt hạn mức"` bên dưới — chạm một hàng (cao >= 48px) để đặt ngay.

### 1.2 `CategoryBudgetSheet` (`Edit`)
1. `TopBar` sheet: `"Hạn mức · <Tên danh mục>"` + nút `X`.
2. `AmountInput` + `NumericKeypad` (`amount >= 1.000đ`, tối đa `99.999.999đ` theo `data-analysis.md` E09).
3. `ToggleRow` `"Chuyển phần dư sang tháng sau"` (`rolloverPolicy = CARRY_LEFTOVER` vs `NONE` mặc định — chú thích `"Chỉ chuyển phần dư dương; chi lố không trừ sang tháng sau"`, `BR-27`).
4. Chọn ngưỡng cảnh báo `alertAtPercent` (`50%`–`100%`, mặc định `70%` khớp ngưỡng `WARNING`).
5. Nút chính `"Lưu hạn mức"` + nút `dangerText` `"Bỏ hạn mức này"` (khi đang sửa hạn mức đã có).

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Chưa đặt hạn mức nào | Tháng chưa có `CategoryBudget` nào | Câu hướng dẫn `"Chưa có hạn mức nào. Chạm một danh mục bên dưới để đặt."` + thẻ `"Chưa đặt hạn mức"` |
| Đã đặt (`Default` / `OverLimit`) | Có >= 1 hạn mức danh mục | Danh sách `CategoryBudgetRow` kèm `StatusChip` (`An toàn` / `Sắp chạm` / `Vượt mức`) |
| Tổng vượt ngân sách tháng (`SumExceedsBudget`) | Tổng hạn mức danh mục > ngân sách tháng (`BR-26`) | Hiện khung cảnh báo vàng ở đầu trang, không khoá thao tác |
| Lỗi đọc dữ liệu | Lỗi SQLite | `EmptyState`: `"Không tải được dữ liệu. Thử lại."` + nút `"Thử lại"` |

## 3. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | `"Hạn mức danh mục · Tháng <mm/yyyy>"` |
| Chưa có hạn mức | `"Chưa có hạn mức nào. Chạm một danh mục bên dưới để đặt."` · `"Chưa đặt hạn mức"` |
| Cảnh báo tổng vượt ngân sách | `"Tổng hạn mức danh mục (<tổng>) đang lớn hơn ngân sách tháng (<ngân sách>)"` |
| Chuyển phần dư | `"Chuyển phần dư sang tháng sau"` · `"Chỉ chuyển phần dư dương; chi lố không trừ sang tháng sau"` |
| Nút lưu / bỏ | `"Lưu hạn mức"` · `"Bỏ hạn mức này"` |

## 4. Ngoài phạm vi

- Ngân sách phong bì ép tổng danh mục = ngân sách tháng (`data-analysis.md` mục 1 kết luận giữ nguyên tắc "Một con số" của Ví Khéo, không ép phân bổ 100%).
- Chuyển phần chi lố (số âm) sang tháng sau (`BR-27` quy định rõ chỉ chuyển phần dư dương).
