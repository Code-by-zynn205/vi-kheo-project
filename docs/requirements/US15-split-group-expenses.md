# PRD – US15: Chia tiền nhóm phòng trọ & gợi ý thanh toán

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Đã duyệt (đã triển khai & đối chiếu PR #25) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên ở trọ chung hoặc đi ăn nhóm, tôi muốn ghi khoản chi chung (chia đều / số cụ thể / phần trăm) và xem gợi ý thanh toán ít lượt chuyển nhất, trong khi chỉ phần của tôi mới tính vào hạn mức chi tiêu cá nhân. |
| Nguồn | F10 · `data-analysis.md` E16–E18 (`SplitGroup`, `SplitMember`, `SplitExpense`, `SplitShare`, `Settlement`) · BR-80 – BR-84 · EC-19 · Q11 · Figma M12 (`P15`) |
| Ưu tiên · Story Point · Sprint | Sprint 8a (R2.3) · 5 SP |
| Màn hình | `docs/design/screens/SplitGroupListScreen.md` (M12 — 10 khung) |
| Phụ thuộc | US01, US03 (hạn mức chỉ trừ phần của mình – BR-84) |
| Dữ liệu | `data-analysis.md` E16, E17, E18, E01 (`source = 'SPLIT'`); BR-80 – BR-84; EC-19; `ERR_SPLIT_SUM_MISMATCH` |

## 1. Bối cảnh

Sinh viên ở trọ 2–4 người thường chung tiền trọ, điện nước, mua đồ ăn nhóm. Nếu một bạn ứng ra trả `300.000đ` cho cả 3 người rồi ghi thẳng `300.000đ` vào chi tiêu cá nhân thì hạn mức ngày bị sai lệch nặng. `US15` tách bạch phần chi của mình (`BR-84`), chia lẻ công bằng theo `BR-80` (`EC-19`: `100.000đ ÷ 3 → 33.000 / 33.000 / 34.000` cho người trả), và tối ưu lượt chuyển tiền bằng thuật toán ghép cặp âm–dương (`BR-83`).

## 2. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Tạo nhóm mới | Thêm tên nhóm và 2–20 thành viên | Nhóm luôn có đúng 1 thành viên `isMe = true`; dưới 2 hoặc > 20 thành viên không cho lưu | Unit test + QA auto | E16 |
| AC2 | **EC-19:** Nhóm 3 người (Minh trả `100.000đ`), chọn `"Chia đều"` (`EQUAL`) | Tính `SplitShare` | Hai người còn lại mỗi người `33.000đ`, **người trả (Minh) chịu phần dư = `34.000đ`**; tổng `33.000 + 33.000 + 34.000 = 100.000đ` | Unit test | BR-80, BR-81, EC-19 |
| AC3 | Chọn `"Số cụ thể"` (`EXACT`) hoặc `"Phần trăm"` (`PERCENT`) | Tổng các phần ≠ số tiền khoản chung (hoặc tổng % ≠ 100%) | Báo `ERR_SPLIT_SUM_MISMATCH` và khoá nút Lưu; khi `PERCENT` đủ 100% áp `BR-80` cộng phần dư làm tròn `1.000đ` cho người trả | Unit test + QA auto | BR-81 |
| AC4 | Minh (`isMe`) trả hộ bữa ăn nhóm `300.000đ` (chia đều 3 người, phần Minh `100.000đ`), bật `"Ghi phần của tôi vào chi tiêu cá nhân"` | Lưu khoản chung | Tạo đúng 1 `Transaction` cá nhân **`100.000đ`** (`source = 'SPLIT'`, gắn `myTransactionId`); **không** trừ `200.000đ` trả hộ bạn vào hạn mức ngày của Minh | Unit test (`sql.js`) + QA auto | BR-84 |
| AC5 | Nhiều khoản chung + thanh toán trong nhóm 4 người | Tính số dư từng thành viên & gợi ý thanh toán | Tổng số dư cả nhóm luôn **= 0** (`BR-82`); `suggestSettlements` ghép người âm nhiều nhất với người dương nhiều nhất tạo số lượt chuyển tối thiểu (`≤ N − 1`, `BR-83`) | Unit test | BR-82, BR-83 |
| AC6 | Ghi nhận 1 `Settlement` (`An trả Minh 100.000đ`) | Xem số dư nhóm | Số dư An tăng `+100.000đ`, Minh giảm `−100.000đ`, tổng nhóm vẫn = 0; không tạo khoản thu/chi cá nhân giả | Unit test + QA auto | BR-82 |

## 3. Ngoài phạm vi

- Mời thành viên bằng tài khoản online / đồng bộ trực tuyến (thuộc `US17c` – Sprint 10).
