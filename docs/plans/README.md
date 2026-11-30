# Spec và plan khi code (giai đoạn 4 – Vibe Code)

> **Giai đoạn:** 4 – Vibe Code · **Skill:** writing-plans (mục 4) · **Trạng thái:** Đang cập nhật · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

**Thứ tự công việc của cả dự án và lệnh cho AI agent:** [00-master-plan.md](00-master-plan.md).

Thư mục này chứa file do skill superpowers sinh ra khi code một User Story (xem `AGENTS.md` mục 3):

| File | Skill sinh ra | Đặt tên |
| :--- | :--- | :--- |
| `specs/…-design.md` | `brainstorming` | `specs/YYYY-MM-DD-USxx-<english-slug>-design.md` |
| `…md` | `writing-plans` | `YYYY-MM-DD-USxx-<english-slug>.md` |

Trước plan đầu tiên phải có ADR nền tảng `Đã chấp nhận` và `docs/architecture/technical-design.md` (skill `tech-decision`).

## Danh mục Spec & Plan hiện có (16 User Story: Sprint 2 – Sprint 5)

- **Sprint 2 (Done trên `main`):** `US01`, `US02`, `US03`, `US19`, `US07` (bộ `2026-11-26-US*.md`). Spec nền móng dùng chung: `specs/2026-11-26-US01-add-expense-design.md` phần A.
- **Sprint 3 (Sẵn sàng code):** `US05`, `US06`, `US04` (bộ `2026-11-26-US*.md`).
- **Sprint 4 (R1.5 + R2.1 — mới bổ sung 01/12/2026):** `US20`, `US08`, `US21`, `US16`, `US10` (bộ `2026-12-01-US*.md`).
- **Sprint 5 (R2.1 — mới bổ sung 01/12/2026):** `US09a`, `US09b`, `US25` (bộ `2026-12-01-US*.md`).
- **Sprint 6 – 11 (R2.2, R2.3, R3):** lập spec & plan theo đợt sau khi hoàn tất đặc tả màn hình `.md` và PRD của từng Sprint (xem [sprint-6-to-11-roadmap.md](../sprints/sprint-6-to-11-roadmap.md)).

Mỗi plan bắt buộc có:

- Phần đầu: dòng `**PRD:**` và `**Skill nhóm áp dụng:**`.
- Tech Stack, đường dẫn file, lệnh kiểm tra: lấy từ `docs/architecture/technical-design.md`.
- Global Constraints: chép nguyên văn mục "Khi viết plan" của từng skill nhóm được áp dụng, luôn gồm `tech-decision`.
- Task giao diện theo `.agents/skills/frontend-ui/templates/screen-task.md`; task tính tiền theo `.agents/skills/budget-logic/templates/logic-task.md`.
