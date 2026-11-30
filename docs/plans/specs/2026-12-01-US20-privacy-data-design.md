# Thiết kế kỹ thuật – US20 Quyền riêng tư, giới thiệu và xoá toàn bộ dữ liệu

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, frontend-ui (mục 4.3) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US20-privacy-data.md` · **Nền móng:** `2026-11-26-US01-add-expense-design.md` phần A

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Kiểm tra chuỗi xác nhận | Hàm thuần `isDeleteConfirmValid(input: string): boolean` trong `src/logic/deleteConfirm.ts` (trim → khớp `'XOÁ'` hoặc `'XOA'`) | Tách logic khỏi màn hình, dễ test (BR-129, Q20) |
| Xoá nguyên tử | `deleteAllData(): Promise<void>` trong `src/storage/reset.ts` chạy `withTransactionAsync`: `DELETE FROM transactions`, `DELETE FROM monthly_budgets`, reset dòng `settings (id=1)` về mặc định, `DELETE FROM app_meta` | Bảo đảm EC-13 (hoặc xoá hết hoặc giữ nguyên) |
| Huỷ lịch thông báo | Gọi `syncReminderSchedule` / `cancelAllReminders()` của `src/reminder/` sau khi xoá DB thành công (không để lỗi thông báo làm treo luồng) | Không bắn thông báo sau khi đã xoá toàn bộ dữ liệu |
| Reset điều hướng | Sau `deleteAllData()`, cập nhật `BootstrapContext` (khởi tạo lại `ensureAppMeta` cho `firstOpenDate` mới) và gọi `router.replace('/onboarding')` | Chặn bấm Back Android quay lại `SettingsScreen` |
| Component `TextField` & `Button` danger | Thêm `src/components/TextField.tsx` (`design-system` 4.3) và mở rộng `Button` thêm variant `'danger'` (nền `colors.danger`, chữ `colors.bgCard`) | Tái sử dụng cho mọi form R2 |

## Giao diện tạo ra cho story sau

- `src/components/TextField.tsx` (nhãn + ô nhập + dòng gợi ý, trạng thái default/focus/error, cao ≥ 48px)
- `src/storage/reset.ts` → `deleteAllData()`
- Route: `src/app/privacy.tsx`, `src/app/about.tsx`, `src/app/delete-all-data.tsx`

## Để lại cho người code

Khoá nút xoá bằng `savingRef` đồng bộ chống bấm 2 lần trong lúc `deleteAllData()` đang chạy.
