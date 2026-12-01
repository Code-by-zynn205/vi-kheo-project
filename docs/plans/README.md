# Spec và plan khi code (giai đoạn 4 – Vibe Code)

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans (mục 4) · **Trạng thái:** Đang cập nhật · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**Thứ tự công việc của cả dự án và lệnh cho AI agent:** [00-master-plan.md](00-master-plan.md).

Thư mục này chứa file do skill superpowers sinh ra khi code một User Story (xem `AGENTS.md` mục 3):

| File | Skill sinh ra | Đặt tên |
| :--- | :--- | :--- |
| `specs/…-design.md` | `brainstorming` | `specs/YYYY-MM-DD-USxx-<english-slug>-design.md` |
| `…md` | `writing-plans` | `YYYY-MM-DD-USxx-<english-slug>.md` |

Trước plan đầu tiên phải có ADR nền tảng `Đã chấp nhận` và `docs/architecture/technical-design.md` (skill `tech-decision`).

## Danh mục Spec & Plan hiện có (27 User Story: phủ trọn R1 + R2 từ Sprint 2 – Sprint 8b)

- **Sprint 2 (Done trên `main`):** `US01`, `US02`, `US03`, `US19`, `US07` (bộ `2026-11-26-US*.md`). Spec nền móng dùng chung: `specs/2026-11-26-US01-add-expense-design.md` phần A.
- **Sprint 3 (Đang triển khai):** `US05`, `US06`, `US04` (bộ `2026-11-26-US*.md`).
- **Sprint 4 (R1.5 + R2.1):** `US20`, `US08`, `US21`, `US16`, `US10` (bộ `2026-12-01-US*.md`).
- **Sprint 5 (R2.1):** `US09a`, `US09b`, `US25` (bộ `2026-12-01-US*.md`).
- **Sprint 6 (R2.2):** `US11`, `US22a`, `US22b`, `US24` (bộ `2026-12-01-US*.md`).
- **Sprint 7 (R2.2b):** `US23`, `US14`, `US26` (bộ `2026-12-01-US*.md`).
- **Sprint 8a – 8b (R2.3):** `US15`, `US12`, `US13a`, `US13b` (bộ `2026-12-01-US*.md`).
- **Sprint 9 – 11 (R3):** triển khai sau khi duyệt [ADR-06](../architecture/ADR-06-r3-cloud-sync-framework.md) và chốt pháp lý `Q14` (xem [sprint-6-to-11-roadmap.md](../sprints/sprint-6-to-11-roadmap.md)).

Mỗi plan bắt buộc có:

- Phần đầu: dòng `**PRD:**` và `**Skill nhóm áp dụng:**`.
- Tech Stack, đường dẫn file, lệnh kiểm tra: lấy từ `docs/architecture/technical-design.md`.
- Global Constraints: chép nguyên văn mục "Khi viết plan" của từng skill nhóm được áp dụng, luôn gồm `tech-decision`.
- Task giao diện theo `.agents/skills/frontend-ui/templates/screen-task.md`; task tính tiền theo `.agents/skills/budget-logic/templates/logic-task.md`.
