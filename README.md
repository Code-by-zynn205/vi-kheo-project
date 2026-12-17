# Ví Khéo – Ứng dụng quản lý chi tiêu tối giản cho sinh viên

Dự án môn **Chuyên đề 3 (IT): Quản lý dự án với Agile/Scrum** · Giảng viên: **Nguyễn Thanh Yên Tùng**
Nhóm **Messi** – 10 thành viên: PO Dương Văn Hoan · SM Trần Ninh Nhật Tân · 8 Developers

> **Sản phẩm trong một câu:** Ghi một khoản chi trong dưới 5 giây và luôn biết *"Hôm nay còn được tiêu bao nhiêu"*.

## 1. Năm giai đoạn

| # | Giai đoạn                            | Đầu ra                                                           | Skill AI                                                     | Trạng thái                   |
| :-: | :------------------------------------- | :----------------------------------------------------------------- | :----------------------------------------------------------- | :----------------------------- |
| 1 | Research & Discovery                   | [docs/discovery/](docs/discovery/), [docs/evidence/](docs/evidence/) | `user-research`, `product-discovery`                     | Xong (còn mục Cần bổ sung ở `docs/evidence/`) |
| 2 | Design System & Prototype              | [docs/design/](docs/design/)                                        | `design-system` (+ `ui-ux-pro-max`) | Xong (161 khung Figma, 25 đặc tả màn hình) |
| 3 | Product Requirements (PRD, User Story) | [docs/requirements/](docs/requirements/)                            | `product-requirements`                                     | Xong (28 PRD R1 + R2, `data-analysis.md`) |
| 4 | Vibe Code                              | [docs/architecture/](docs/architecture/), [docs/plans/](docs/plans/), `src/` | `tech-decision`, `frontend-ui`, `budget-logic` + superpowers | Xong R1 + R2 (PR #7–#32, US27, UI Redesign; 91 test suites / 1.942 tests, SQLite v13) |
| 5 | Present full product                   | [docs/present/](docs/present/)                                      | `demo-present`                                             | Đang hoàn tất (kịch bản, báo cáo, dùng thử A3/A4) |
| — | Mỗi Sprint                            | [docs/sprints/](docs/sprints/)                                      | `scrum-sprint`                                             | Xong (Sprint 0–8c) |

Trước User Story đầu tiên: **chọn công nghệ (ADR) → thiết kế kỹ thuật**. Mỗi User Story đi qua: **đặc tả màn hình → PRD (PO duyệt) → spec + plan → code → Pull Request**. Lịch Sprint: [docs/discovery/07-roadmap.md](docs/discovery/07-roadmap.md). Thứ tự công việc, việc nào chờ việc nào, lệnh cho AI: [docs/plans/00-master-plan.md](docs/plans/00-master-plan.md).

## 2. Cấu trúc thư mục

```
vi-kheo-project/
├── AGENTS.md              hướng dẫn và QUY TẮC BẮT BUỘC cho AI (Codex, Antigravity đọc trực tiếp)
├── CLAUDE.md              trỏ về AGENTS.md cho Claude Code
├── CONTRIBUTING.md        nhánh, commit, Pull Request
├── RELEASE_NOTES.md       ghi chú phát hành sản phẩm (R1 + R2)
├── .github/workflows/     CI tự động chạy typecheck, unit test, sync-skills check
├── .agents/skills/        NGUỒN GỐC của mọi skill (24 skill) – sửa ở đây
├── .claude/skills/        bản sao cho Claude Code – sinh bằng script, không sửa tay
├── scripts/sync-skills.sh kiểm tra skill + chép sang .claude/skills
├── third_party/           nguồn, phiên bản, giấy phép của skill bên ngoài
├── src/                   mã nguồn ứng dụng React Native (Expo SDK 58 + SQLite)
├── __tests__/             91 bộ kiểm thử logic, SQLite (`sql.js`) và giao diện JSDOM
└── docs/
    ├── skill-standard.md  chuẩn viết skill của nhóm + ai phụ trách skill nào
    ├── discovery/         1 – vấn đề, persona, thị trường, tầm nhìn, Backlog, lộ trình
    ├── evidence/          1 – khảo sát, phỏng vấn, test prototype, dùng thử UAT
    ├── design/            2 – đặc tả màn hình, prototype HTML, đối chiếu Figma
    ├── requirements/      3 – phân tích dữ liệu, PRD từng User Story (US01–US27)
    ├── architecture/      4 – ADR chọn công nghệ, thiết kế kỹ thuật (schema v1–v13)
    ├── plans/             4 – spec và plan khi code
    ├── specs/             4 – SPEC kỹ thuật phối hợp đa tác nhân theo từng đợt
    ├── present/           5 – kịch bản demo, báo cáo tổng kết, hướng dẫn dùng, QA/Defect log
    └── sprints/           planning và review từng Sprint
```

## 3. Skill AI (24 skill chuẩn hoá)

| Loại                               | Skill                                                                                                                                                                                                                                                                                                                                                                        |
| :---------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Của nhóm (9)                      | `user-research` · `product-discovery` · `design-system` · `product-requirements` · `tech-decision` · `frontend-ui` · `budget-logic` · `scrum-sprint` · `demo-present` – chuẩn và người phụ trách: [docs/skill-standard.md](docs/skill-standard.md)                                                                                                                |
| Hỗ trợ & cách làm việc (4) | `ui-ux-pro-max` · `restate-intent` · `feature-map` · `verify-change` – nguồn và cách dùng: [third_party/README.md](third_party/README.md) |
| Quy trình code – superpowers (11) | `using-superpowers` · `brainstorming` · `writing-plans` · `executing-plans` · `test-driven-development` · `systematic-debugging` · `verification-before-completion` · `requesting-code-review` · `receiving-code-review` · `finishing-a-development-branch` · `writing-skills` |

Nguồn và giấy phép skill bên ngoài: [third_party/README.md](third_party/README.md).

Ví dụ yêu cầu cho AI:

```
Dùng skill product-requirements, viết PRD cho US01 từ docs/discovery/06-journey-features.md
và docs/design/screens/AddExpenseScreen.md.
```

```
Dùng skill frontend-ui. Làm US01 theo PRD docs/requirements/US01-add-expense.md:
brainstorming trước, rồi writing-plans.
```

## 4. Công cụ

| Việc                              | Công cụ                                                                            |
| :--------------------------------- | :----------------------------------------------------------------------------------- |
| Quản lý Sprint, thẻ công việc | Trello                                                                               |
| Tài liệu, skill AI, mã nguồn   | GitHub (repo này)                                                                   |
| AI agent                           | Codex · Antigravity · Claude Code                                                  |
| Khảo sát                         | Google Form + Google Sheets                                                          |
| Thiết kế giao diện              | **Figma** (bố cục, prototype) + token và đặc tả `.md` trong repo cho AI đọc – skill `design-system` |
| Slide báo cáo                    | Canva                                                                                |

## 5. Quy ước

| Trạng thái                                      |  | Nguồn dữ liệu   | Ý nghĩa                                             |
| :------------------------------------------------ | :-: | :----------------- | :---------------------------------------------------- |
| Xong · Đang làm · Chưa làm · Cần bổ sung |  | `[SƠ CẤP]`     | Nhóm tự thu thập                                   |
| (PRD) Nháp · Chờ duyệt · Đã duyệt         |  | `[THỨ CẤP]`    | Tài liệu đã công bố, có trích dẫn            |
|                                                   |  | `[NHẬN ĐỊNH]` | Ý kiến/giả thuyết của nhóm, chưa là số liệu |
