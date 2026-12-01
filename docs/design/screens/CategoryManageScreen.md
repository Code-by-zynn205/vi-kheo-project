# Màn hình `CategoryManageScreen` (nhóm Danh mục tự tạo – M13)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Đề xuất (chuyển hoá chi tiết từ Figma đợt 3 M13) · **Phụ trách:** Nguyễn Đức Minh Nghĩa, Lê Thị Nhật Vy, Coordinator & PR Lead · **Cập nhật:** 01/12/2026

- **User Story:** US23 (Quản lý danh mục tự tạo 2 cấp, ẩn/gộp danh mục & danh mục khoản thu)
- **Sprint:** 7 (R2.2b)
- **Figma:** `screen-inventory.md` M13 (`CategoryManageScreen / Default`, `CategoryFormScreen / Create`, `/ Duplicate`, `CategoryHideDialog / HasTransactions`, `CategoryMergeDialog / Default`)
- **Mở từ:** mục `"Quản lý danh mục"` trong `SettingsScreen` hoặc nút `"Tuỳ chỉnh"` ở cuối lưới chọn danh mục trên `AddExpenseScreen`

## 1. Bố cục các màn hình & hộp thoại nhóm M13

### 1.1 `CategoryManageScreen`
1. `TopBar` back-title: `"Quản lý danh mục"` + nút `"+ Thêm"` (vùng bấm ≥ 48 × 48).
2. `SegmentedControl` 2 tab: `"Danh mục chi"` (`EXPENSE`) · `"Danh mục thu"` (`INCOME`).
3. Danh sách danh mục cha (có nút kéo/sắp xếp thứ tự `sortOrder`), dưới mỗi danh mục cha thụt lề danh mục con (tối đa 2 cấp — `E03.parentId`):
   - Mỗi hàng hiển thị: icon + chấm màu, tên danh mục, nhãn `"Hệ thống"` (nếu `isSystem = true`), nhãn `"Đang ẩn"` (nếu `hidden = true`, chữ `--color-text-secondary`).
   - Bấm một hàng → mở `CategoryFormScreen` (chế độ Sửa).
4. Cuối danh sách: mục `"Đã ẩn (<n>)"` thu gọn để người dùng hiện lại bất kỳ lúc nào.

### 1.2 `CategoryFormScreen` (Tạo / Sửa danh mục)
1. `TopBar` back-title: `"Thêm danh mục"` / `"Sửa danh mục"`.
2. `SegmentedControl` `Chi | Thu` (chỉ chọn lúc tạo mới; khi sửa bị khoá để không làm lệch lịch sử giao dịch).
3. `TextField` tên danh mục (`1`–`30` ký tự; trùng tên trong cùng `kind` và cùng `parentId` hiện lỗi `ERR_NAME_DUPLICATE`: `"Tên này đã có"`).
4. Chọn danh mục cha (tuỳ chọn — chỉ liệt kê các danh mục cấp 1 cùng `kind` chưa bị ẩn; nếu danh mục đang sửa đã có danh mục con thì không cho chọn cha khác để giữ tối đa 2 cấp).
5. Chọn `iconKey` (lưới icon từ `Icon.tsx`) và chọn màu từ bảng token `--color-cat-*`.
6. Ở chế độ Sửa:
   - Nút `"Ẩn danh mục"` / `"Hiện lại danh mục"` (dùng cho mọi danh mục kể cả `isSystem`).
   - Nút `"Gộp vào danh mục khác"` → mở `CategoryMergeDialog` (chỉ hiện khi không có danh mục con hoặc cho gộp sang danh mục cùng `kind`).
   - Nút `dangerText` `"Xoá danh mục"`: chỉ bật khi `!isSystem`; nếu danh mục đã có giao dịch → mở `CategoryHideDialog (HasTransactions)` giải thích không xoá được để giữ lịch sử, đề nghị bấm `"Ẩn danh mục"` (`BR-41`).

### 1.3 `CategoryHideDialog` & `CategoryMergeDialog`
1. `CategoryHideDialog (HasTransactions)`: `"Danh mục này đã có <n> giao dịch"`, mô tả `"Không thể xoá để giữ lịch sử báo cáo. Bạn có thể ẩn khỏi màn nhập."`, nút `"Ẩn danh mục"` / `"Để sau"`.
2. `CategoryMergeDialog`: chọn danh mục đích (cùng `kind`, đang hiện) → mô tả `"Mọi giao dịch và hạn mức của <A> sẽ chuyển sang <B>, sau đó <A> sẽ bị ẩn. Bạn có thể hoàn tác trong 24 giờ."` (`BR-42`, `EC-22`) → nút `"Gộp danh mục"` / `"Huỷ"`.
   - Sau khi gộp xong: hiện thẻ `"Đã gộp <A> vào <B>"` kèm nút `"Hoàn tác"` trên `CategoryManageScreen` trong vòng 24 giờ (`BR-42`).

## 2. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | `"Quản lý danh mục"` · `"Thêm danh mục"` · `"Sửa danh mục"` |
| Tab | `"Danh mục chi"` · `"Danh mục thu"` |
| Lỗi trùng tên | `"Tên này đã có"` |
| Chặn xoá có giao dịch | `"Danh mục này đã có <n> giao dịch"` · `"Ẩn danh mục"` |
| Gộp danh mục | `"Gộp vào danh mục khác"` · `"Gộp danh mục"` · `"Hoàn tác"` |

## 3. Ngoài phạm vi

- Danh mục lồng 3 cấp trở lên, tải ảnh icon từ thư viện ngoài.
