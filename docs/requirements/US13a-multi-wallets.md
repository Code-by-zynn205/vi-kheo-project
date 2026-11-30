# PRD – US13a: Quản lý đa ví (Tiền mặt, Ngân hàng, Ví điện tử) & số dư

> **Giai đoạn:** 3 – Product Requirements · **Skill:** product-requirements (mục 4.3) · **Trạng thái:** Chờ duyệt (xác nhận nhu cầu tách tiền mặt/QR qua phỏng vấn trước Sprint 8b) · **Phụ trách:** Coordinator & PR Lead, PA · **Duyệt:** Dương Văn Hoan (PO) · **Cập nhật:** 01/12/2026

| Mục | Giá trị |
| :--- | :--- |
| User Story | Là sinh viên dùng cả tiền mặt, tài khoản ngân hàng và ví điện tử (MoMo/ZaloPay), tôi muốn tách các ví để biết mỗi nơi còn bao nhiêu tiền, trong khi màn hình nhập nhanh vẫn chọn sẵn ví mặc định để ghi xong trong 3 thao tác. |
| Nguồn | F20 · `data-analysis.md` E06 (`Wallet`), E01 (`walletId`), E04 (`defaultWalletId`) · BR-24, BR-34, BR-35 · EC-18 · `ERR_NAME_DUPLICATE` · Figma M8 & M2+ (`WalletPicker`) |
| Ưu tiên · Story Point · Sprint | Sprint 8b (R2.3) · 5 SP |
| Màn hình | `docs/design/screens/WalletListScreen.md` (§1.1, §1.2 — 6 khung đầu M8 + `AddExpenseScreen / WalletPicker`) |
| Phụ thuộc | US01, US02, US03 |
| Dữ liệu | `data-analysis.md` E06 (`wallets`: `name`, `type`, `opening_balance`, `include_in_budget`, `status`, `sort_order`), E01 (`wallet_id`), E04 (`default_wallet_id`); BR-24, BR-34, BR-35; EC-18 |

## 1. Bối cảnh

Nhiều sinh viên để tiền nhà gửi trong ngân hàng, rút một phần tiền mặt để ăn uống và nạp ít vào ví điện tử. Để không phá nguyên tắc HMW1 (ghi nhanh ≤ 3 thao tác), `US13a` tự tạo ví mặc định `"Ví chính"` (`CASH`, `includeInBudget = true`) khi nâng cấp schema, gán mọi giao dịch cũ vào ví đó, và đặt sẵn trong `Settings.defaultWalletId` để người dùng không bắt buộc chọn ví mỗi lần ghi chi.

## 2. Tiêu chí chấp nhận (AC)

| Mã | Cho trước (Given) | Khi (When) | Thì (Then) | Kiểm bằng | Nguồn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| AC1 | Nâng cấp từ DB chưa có bảng `wallets` | Chạy migration SQLite | Tạo bảng `wallets`, seed ví mặc định `"Ví chính"` (`id = 'wallet_default'`, `CASH`, `include_in_budget = 1`), gán `wallet_id = 'wallet_default'` cho toàn bộ giao dịch cũ và `settings.default_wallet_id = 'wallet_default'`; dữ liệu và hạn mức cũ không đổi | Unit test (`sql.js`) | BR-24, EC-13 |
| AC2 | Ở `WalletFormScreen` | Tạo ví `"Tiết kiệm"` (`SAVINGS`, `openingBalance = 1.000.000đ`) | Mặc định `includeInBudget = false`; lưu ví kèm 1 giao dịch `ADJUSTMENT` ban đầu `1.000.000đ`; tạo ví trùng tên (không phân biệt hoa/thường) báo `ERR_NAME_DUPLICATE` (`"Tên này đã có"`) | Unit test + QA auto | E06 · §12 |
| AC3 | Ví `"Ngân hàng"` (`includeInBudget = true`) có `openingBalance = 500k`, thu `+200k`, chi `−800k` | Tính số dư ví & xem `WalletListScreen` | Số dư = `−100.000đ` (cho phép âm, hiện cảnh báo `"Số dư đang âm"` – `NegativeBalance`) | Unit test + QA auto | BR-34 |
| AC4 | Có khoản chi `200.000đ` ghi vào ví `"Tiết kiệm"` (`includeInBudget = false`) | Tính `computeDailyAllowance` | Không trừ `200.000đ` vào hạn mức ngày (`BR-24`: chỉ ví `includeInBudget = true` tính vào quỹ tháng) | Unit test | BR-24 |
| AC5 | Ví đã có giao dịch và còn số dư `300.000đ` | Bấm lưu trữ ví | Không cho xoá (`BR-35`), hiện `WalletArchiveDialog (HasBalance)` hỏi chuyển số dư sang ví khác trước khi lưu trữ (`EC-18`); ví đã `ARCHIVED` ẩn khỏi `WalletPicker` trên `AddExpenseScreen` | Unit test + QA auto | BR-35, EC-18 |
| AC6 | Mở `AddExpenseScreen` | Không chạm chip chọn ví | Tự dùng `defaultWalletId`, giữ nguyên ≤ 3 thao tác ghi chi nhanh | QA auto | HMW1 |

## 3. Ngoài phạm vi

- Chuyển tiền giữa ví (`TRANSFER_OUT/IN`) và đối chiếu số dư (`ADJUSTMENT` thủ công) — thuộc `US13b` ngay sau story này.
