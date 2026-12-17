# PRD – US14: Hạn mức chi theo từng danh mục (Category Budgets)

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Đã duyệt (đã triển khai & đối chiếu PR #28) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên, tôi muốn đặt hạn mức chi hàng tháng cho từng danh mục (như Ăn uống, Mua sắm) và tuỳ chọn chuyển phần dư dương sang tháng sau, để kiểm soát nhóm dễ tiêu lố mà vẫn giữ con số chính "Hôm nay còn được tiêu". |
| Nguồn | F21 · P1 · N-a · `data-analysis.md` E09 (`CategoryBudget`), BR-26, BR-27, BR-43, EC-22 · Figma M14 (`P12`) |
| Ưu tiên · Story Point · Sprint | Sprint 7 (R2.2b) · 5 SP |
| Màn hình | `docs/design/screens/CategoryBudgetScreen.md` (M14 — 4 khung) · `ReportCategoryDetailScreen.md` (US25) |
| Phụ thuộc | US02 (ngân sách tháng), US04, US23 (danh mục 2 cấp & gộp danh mục), US25 |
| Dữ liệu | `data-analysis.md` E09 (`category_budgets`: `month`, `category_id` UNIQUE, `amount >= 1000`, `rollover_policy`, `alert_at_percent`); BR-26, BR-27, BR-43 |

## 1. Bối cảnh

Nhiều sinh viên vẫn giữ đúng tổng ngân sách tháng nhưng bị lệch cấu trúc (tiêu quá nhiều vào ăn uống / mua sắm dẫn tới thiếu tiền học tập). `US14` cho phép đặt hạn mức tùy chọn cho từng danh mục chi cấp 1 theo tháng, tự cộng dồn danh mục con (`BR-43`), cảnh báo khi tổng hạn mức danh mục vượt ngân sách tháng nhưng **không chặn** (`BR-26`), và hỗ trợ `CARRY_LEFTOVER` chỉ chuyển phần dư dương sang tháng sau (`BR-27`).

## 2. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Ở `CategoryBudgetSheet` | Đặt `amount < 1.000đ` hoặc `> 99.999.999đ` | Vô hiệu nút Lưu; giá trị hợp lệ lưu vào `category_budgets` với cặp `(month, category_id)` duy nhất (đặt lại là ghi đè) | Unit test + QA auto | E09 |
| AC2 | Ngân sách tháng `3.000.000đ`, tổng các hạn mức danh mục = `3.500.000đ` | Xem `CategoryBudgetScreen` | Hiện khung cảnh báo `"Tổng hạn mức danh mục (3.500.000đ) đang lớn hơn ngân sách tháng (3.000.000đ)"`, nhưng **vẫn cho lưu** bình thường | Unit test + QA auto | BR-26 (`SumExceedsBudget`) |
| AC3 | Hạn mức `"Ăn uống"` = `1.000.000đ`, ngưỡng `alertAtPercent = 70%`; chi `600k` ở Ăn uống + `150k` ở danh mục con Cà phê | Tính tiến độ hạn mức danh mục | Đã chi cộng dồn = `750.000đ` (75% ≥ 70%) → trạng thái `WARNING` (`"Sắp chạm"`); nếu chi `1.120.000đ` → `OVER` (`"Đã vượt 120.000đ"`) | Unit test + QA auto | BR-43 · `OverLimit` |
| AC4 | Tháng 11 đặt `"Ăn uống"` `1.000.000đ` (`CARRY_LEFTOVER`), thực chi `850.000đ` (dư `+150.000đ`); tháng 12 đặt `1.000.000đ` | Tính hạn mức hiệu dụng tháng 12 | Hạn mức hiệu dụng tháng 12 = `1.000.000 + 150.000 = 1.150.000đ`, hiện dòng `"+150.000đ dư tháng trước"` | Unit test + QA auto | BR-27 |
| AC5 | Tháng 11 đặt `"Mua sắm"` `500.000đ` (`CARRY_LEFTOVER`), thực chi `620.000đ` (âm `−120.000đ`); tháng 12 đặt `500.000đ` | Tính hạn mức hiệu dụng tháng 12 | Phần âm **KHÔNG** chuyển sang tháng sau → hạn mức hiệu dụng tháng 12 vẫn là `500.000đ` | Unit test | BR-27 |
| AC6 | Gộp danh mục A (có hạn mức `300k`) vào B (có hạn mức `700k`) qua `US23` | Kiểm tra hạn mức tháng đó | Hạn mức B tự cộng dồn thành `1.000.000đ` (và khôi phục đúng nếu Hoàn tác gộp trong 24h) | Unit test (`sql.js`) | EC-22, BR-42 |

## 3. Ngoài phạm vi

- Ép tổng hạn mức danh mục bằng ngân sách tháng; hạn mức cho danh mục thu.
