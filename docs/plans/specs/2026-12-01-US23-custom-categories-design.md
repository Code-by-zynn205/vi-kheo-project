# Thiết kế kỹ thuật – US23 Quản lý danh mục tự tạo, gộp danh mục & danh mục khoản thu

> **Giai đoạn:** 4 – Vibe Code · **Skill:** brainstorming, budget-logic (mục 4.1, 4.3), frontend-ui (mục 4.3) · **Trạng thái:** Nháp · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**PRD:** `docs/requirements/US23-custom-categories.md`

## Quyết định

| Việc | Cách làm | Lý do |
| :--- | :--- | :--- |
| Schema SQLite | Migration tạo `categories(id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, normalized_name TEXT NOT NULL, icon_key TEXT NOT NULL, color_key TEXT NOT NULL, sort_order INTEGER NOT NULL, is_system INTEGER NOT NULL, parent_id TEXT, hidden INTEGER NOT NULL DEFAULT 0)` (seed 6 mục chi + `thu_nhap`) và `category_merges(id TEXT PRIMARY KEY, source_id TEXT NOT NULL, target_id TEXT NOT NULL, snapshot_json TEXT NOT NULL, expires_at TEXT NOT NULL, undone_at TEXT)` | Giữ bất biến mã `id` hệ thống (BR-40) và hỗ trợ hoàn tác gộp chính xác trong 24h (BR-42) |
| Kiểm tra 2 cấp & trùng tên | Hàm thuần `src/logic/categoryTree.ts`: `validateCategoryHierarchy`, `rollupByParentCategory(rows, categories)` cho `reportByCategory` (BR-43) | Đảm bảo không bao giờ tạo chu trình hay cấp 3 |
| Mở rộng `CategoryId` | Trong `src/types.ts`: đổi `CategoryId` thành `SystemCategoryId \| (string & {})` để giữ gợi ý mã hệ thống trong TypeScript đồng thời chấp nhận UUID danh mục tự tạo | Tương thích ngược toàn bộ code R1 |
