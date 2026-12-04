# Màn hình `CategoryManageScreen` (nhóm Danh mục tự tạo – M13)

> **Giai đoạn:** 2 – Design System & Prototype · **Skill:** design-system (mục 4.4a) · **Trạng thái:** Xong – cặp UI/UX (Lê Thị Nhật Vy, Phạm Viết Hưng) đã duyệt & đối chiếu code (05/12/2026) · **Phụ trách:** Lê Thị Nhật Vy, Phạm Viết Hưng, Nguyễn Đức Minh Nghĩa · **Cập nhật:** 05/12/2026

- **User Story:** US23 (Done, PR #28 – Quản lý danh mục tự tạo 2 cấp, sắp xếp, ẩn/gộp danh mục hoàn tác 24 giờ & danh mục khoản thu)
- **Sprint:** 7 (R2.2b – Done, PR #28)
- **Mã nguồn đã triển khai (gồm màn hình & component đồng hành):** `src/screens/CategoryManageScreen.tsx` (`/categories`), **`src/screens/CategoryFormScreen.tsx`** (`/categories/form` – màn đồng hành Thêm/Sửa danh mục), `src/components/CategoryHideDialog.tsx`, `src/components/CategoryMergeDialog.tsx`
- **Figma:** `screen-inventory.md` M13 (`CategoryManageScreen / Default`, `CategoryFormScreen / Create`, `/ Duplicate`, `CategoryHideDialog / HasTransactions`, `CategoryMergeDialog / Default`) · đối chiếu lần cuối 05/12/2026
- **Mở từ:** hàng `ListRow` `"Quản lý danh mục"` trên `BudgetScreen` hoặc ô `"Tuỳ chỉnh"` ở cuối lưới `QuickCategoryChip` trên `AddExpenseScreen` (`/categories`)

> Số liệu trong file là dữ liệu minh hoạ để dựng giao diện, không phải số liệu thật.

## 1. Bố cục các màn hình & hộp thoại nhóm M13

### 1.1 `CategoryManageScreen` (`src/screens/CategoryManageScreen.tsx`)
1. `TopBar` back-title: `"Quản lý danh mục"` + nút `"+ Thêm"` bên phải (vùng bấm >= 48 x 48).
2. `SegmentedControl` 2 tab: `"Danh mục chi"` (`EXPENSE`) · `"Danh mục thu"` (`INCOME`).
3. Thẻ hoàn tác gộp (chỉ hiện khi có bản gộp danh mục cùng loại còn hạn trong vòng 24 giờ – `BR-42`): nền `--color-primary-light`, `"Đã gộp <A> vào <B>"` + nút chữ `"Hoàn tác"`.
4. Danh sách cây danh mục 2 cấp (`E03.parentId`): danh mục cha cấp 1 có cặp nút mũi tên chuyển lên/xuống (48 x 48) sắp xếp `sortOrder`, bên dưới thụt lề các danh mục con:
   - Mỗi hàng hiển thị: vòng tròn biểu tượng + màu danh mục, tên danh mục, nhãn `"Hệ thống"` (nếu `isSystem = true`), nhãn `"Đang ẩn"` (nếu `hidden = true`, chữ `--color-text-secondary`).
   - Bấm một hàng -> mở `CategoryFormScreen` (chế độ Sửa).
5. Cuối danh sách: thẻ `"Đã ẩn (<n>)"` thu gọn/mở rộng kèm nút nhanh `"Hiện lại"` để người dùng hiện lại bất kỳ lúc nào.

### 1.2 `CategoryFormScreen` (`src/screens/CategoryFormScreen.tsx` – Tạo / Sửa danh mục)
1. `TopBar` back-title: `"Thêm danh mục"` / `"Sửa danh mục"`.
2. `SegmentedControl` `Chi | Thu` (chỉ chọn lúc tạo mới; khi sửa bị khoá để không làm lệch lịch sử giao dịch).
3. `TextField` `"Tên danh mục"` (`1`–`30` ký tự; trùng tên trong cùng `kind` và cùng `parentId` hiện lỗi `ERR_NAME_DUPLICATE`: `"Tên này đã có"`).
4. Chọn `"Danh mục cha (không bắt buộc)"` (chỉ liệt kê các danh mục cấp 1 cùng `kind` chưa bị ẩn; danh mục hệ thống hoặc danh mục đang có con luôn giữ ở cấp 1 để tối đa 2 cấp).
5. Chọn `"Biểu tượng"` (lưới 48 x 48 từ `Icon.tsx`) và chọn `"Màu"` từ bảng token danh mục (ẩn khi sửa danh mục `isSystem` – danh mục hệ thống chỉ cho đổi tên hiển thị và ẩn/hiện theo US23 AC3).
6. Ở chế độ Sửa:
   - Nút `"Ẩn danh mục"` / `"Hiện lại danh mục"` (dùng cho mọi danh mục kể cả `isSystem`).
   - Nút `"Gộp vào danh mục khác"` -> mở `CategoryMergeDialog` (chỉ hiện khi `!isSystem` và không có danh mục con).
   - Nút `dangerText` `"Xoá danh mục"`: chỉ hiện khi `!isSystem`; nếu danh mục chưa có giao dịch thì mở `ConfirmDialog` `"Xoá danh mục này?"`, nếu đã có giao dịch -> mở `CategoryHideDialog (HasTransactions)` giải thích không xoá được để giữ lịch sử, đề nghị bấm `"Ẩn danh mục"` (`BR-41`).
7. Vùng cuối màn: nút chính `"Lưu danh mục"`.

### 1.3 `CategoryHideDialog` & `CategoryMergeDialog`
1. `CategoryHideDialog (HasTransactions)`: `"Danh mục này đã có <n> giao dịch"`, mô tả `"Không thể xoá để giữ lịch sử báo cáo. Bạn có thể ẩn khỏi màn nhập."`, nút `"Ẩn danh mục"` / `"Để sau"`.
2. `CategoryMergeDialog`: chọn danh mục đích (cùng `kind`, đang hiện) -> mô tả `"Mọi giao dịch và hạn mức của <A> sẽ chuyển sang <B>, sau đó <A> sẽ bị ẩn. Bạn có thể hoàn tác trong 24 giờ."` (`BR-42`, `EC-22`) -> nút `"Gộp danh mục"` / `"Huỷ"`.

## 2. Trạng thái

| Trạng thái | Khi nào | Hiển thị |
| :--- | :--- | :--- |
| Mặc định (`Default`) | Đọc danh sách danh mục thành công | Cây danh mục 2 cấp theo tab Chi/Thu + thẻ `"Đã ẩn (<n>)"` nếu có |
| Có bản gộp trong 24h | Vừa gộp danh mục chưa quá 24 giờ | Hiện banner `"Đã gộp <A> vào <B>"` + nút `"Hoàn tác"` (tự ẩn đúng lúc hết hạn 24h) |
| Trùng tên (`Duplicate`) | Nhập tên trùng trong cùng `kind` + `parentId` | Dòng lỗi `"Tên này đã có"` dưới `TextField` |
| Chặn xoá khi có giao dịch (`HasTransactions`) | Bấm xoá danh mục đã gắn giao dịch | Mở `CategoryHideDialog` đề nghị ẩn thay vì xoá (`BR-41`) |
| Lỗi đọc / thực thi | Lỗi SQLite | `EmptyState` `"Không tải được dữ liệu. Thử lại."` hoặc `Snackbar` `"Chưa thực hiện được. Thử lại."` / `"Chưa lưu được. Thử lại."` |

## 3. Chữ trên màn hình

| Vị trí | Chữ |
| :--- | :--- |
| Tiêu đề | `"Quản lý danh mục"` · `"Thêm danh mục"` · `"Sửa danh mục"` |
| Tab | `"Danh mục chi"` · `"Danh mục thu"` |
| Lỗi tên | `"Tên này đã có"` · `"Tên tối đa 30 ký tự"` · `"Nhập tên danh mục"` |
| Chặn xoá có giao dịch | `"Danh mục này đã có <n> giao dịch"` · `"Ẩn danh mục"` · `"Để sau"` |
| Gộp & hoàn tác | `"Gộp vào danh mục khác"` · `"Gộp danh mục"` · `"Đã gộp <A> vào <B>"` · `"Hoàn tác"` |
| Nút lưu | `"Lưu danh mục"` |

## 4. Ngoài phạm vi

- Danh mục lồng 3 cấp trở lên, tải ảnh icon từ thư viện ngoài.
