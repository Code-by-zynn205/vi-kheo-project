# Màn hình `CategoryBudgetScreen` (nhóm Hạn mức theo danh mục – M14)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Đề xuất (chuyển hoá chi tiết từ Figma đợt 2 M14) · **Phụ trách:** Lê Thị Phát, Lê Thị Nhật Vy, Coordinator & PR Lead · **Cập nhật:** 01/12/2026

- **User Story:** US14 (Hạn mức chi theo từng danh mục)
- **Sprint:** 7 (R2.2b)
- **Figma:** `screen-inventory.md` M14 (`CategoryBudgetScreen / Default`, `/ OverLimit`, `/ SumExceedsBudget`, `CategoryBudgetSheet / Edit`) · Prototype luồng `P12`
- **Mở từ:** mục `"Hạn mức theo danh mục"` trên `BudgetScreen` hoặc nút thiết lập hạn mức trên `ReportScreen`

## 1. Bố cục `CategoryBudgetScreen` & `CategoryBudgetSheet`

### 1.1 `CategoryBudgetScreen`
1. `TopBar` back-title: `"Hạn mức danh mục · Tháng 11/2026"`.
2. Khung cảnh báo tổng (chỉ hiện khi tổng các hạn mức danh mục > ngân sách tháng — `SumExceedsBudget`, `BR-26`): nền `--color-warning-light`, chữ `--color-warning-text`: `"Tổng hạn mức danh mục (3.500.000đ) đang lớn hơn ngân sách tháng (3.000.000đ)"` — chỉ cảnh báo, không chặn lưu.
3. Danh sách `CategoryBudgetRow` (`design-system` §4.3 — cho các danh mục chi cấp 1):
   - Dòng trên: chấm màu + tên danh mục + `StatusChip` (`"An toàn"` < 70%, `"Sắp chạm"` 70%–100%, `"Vượt mức"` > 100% — `OverLimit`).
   - `ProgressBar` tỷ lệ `đã chi (gồm danh mục con – BR-43) ÷ hạn mức hiệu dụng (gồm phần dư chuyển sang nếu CARRY_LEFTOVER – BR-27)`.
   - Dòng dưới: `"Đã chi 750.000đ / 1.000.000đ (Còn 250.000đ)"` hoặc `"Đã vượt 120.000đ"` (màu `--color-danger-text`); ghi chú nhỏ `"+100.000đ dư tháng trước"` nếu có phần dư dương chuyển sang.
   - Bấm một hàng → mở `CategoryBudgetSheet (Edit)` để đặt/sửa/xoá hạn mức; chạm nút `"Xem chi tiết"` → mở `ReportCategoryDetailScreen` (US25).
4. Các danh mục chưa đặt hạn mức nằm mục `"Chưa đặt hạn mức"` bên dưới — chạm để đặt ngay.

### 1.2 `CategoryBudgetSheet` (`Edit`)
1. `TopBar` sheet: `"Hạn mức · <Tên danh mục>"` + nút `X`.
2. `AmountInput` + `NumericKeypad` (`amount ≥ 1.000đ`, tối đa `99.999.999đ` theo `data-analysis.md` E09).
3. `ToggleRow` `"Chuyển phần dư sang tháng sau"` (`rolloverPolicy = CARRY_LEFTOVER` vs `NONE` mặc định — chú thích `"Chỉ chuyển phần dư dương; chi lố không trừ sang tháng sau"`, `BR-27`).
4. Chọn ngưỡng cảnh báo `alertAtPercent` (`50%`–`100%`, mặc định `70%` khớp ngưỡng `WARNING`).
5. Nút chính `"Lưu hạn mức"` + nút `dangerText` `"Bỏ hạn mức này"` (khi đang sửa).

## 2. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | `"Hạn mức danh mục"` |
| Cảnh báo tổng vượt ngân sách | `"Tổng hạn mức danh mục (<tổng>) đang lớn hơn ngân sách tháng (<ngân sách>)"` |
| Chuyển phần dư | `"Chuyển phần dư sang tháng sau"` · `"Chỉ chuyển phần dư dương; chi lố không trừ sang tháng sau"` |
| Nút lưu / bỏ | `"Lưu hạn mức"` · `"Bỏ hạn mức này"` |

## 3. Ngoài phạm vi

- Ngân sách phong bì ép tổng danh mục = ngân sách tháng (`data-analysis.md` §1 kết luận giữ "Một con số" của Ví Khéo, không ép phân bổ 100%).
- Chuyển phần chi lố (số âm) sang tháng sau (`BR-27` quy định rõ chỉ chuyển phần dư dương).
