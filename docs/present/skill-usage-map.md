# Bản đồ skill – skill nào làm ra file nào

> **Giai đoạn:** 1 -> 5 · **Skill:** demo-present (mục 4) · **Trạng thái:** Đã cập nhật tới `main` @ `9aaa8aa` (28/28 US R1 + R2, US27, UI Redesign, 91 test suites / 1.942 tests) · **Phụ trách:** Trần Ninh Nhật Tân (SM), Coordinator & PR Lead · **Cập nhật:** 17/12/2026

Trang này trả lời câu hỏi "nhóm dùng skill nào để làm việc này". Mỗi dòng kiểm được: file có dòng `**Skill:**` khớp cột Skill; bằng chứng là commit và Pull Request thực tế trên nhánh `main` (PR #1–#32). Toàn bộ kho skill hiện tinh gọn còn **24 skill** trong `.agents/skills/` (9 skill của nhóm · 11 skill superpowers khi code · 4 skill hỗ trợ & cách làm việc). Phụ trách theo `docs/skill-standard.md` mục 5.

## 0. Bản đồ AI Skills Kit theo 4 vai trò Syllabus (PO – BA – Developer – QA)

| Vai trò Syllabus | Bộ Skill tái sử dụng trong `.agents/skills/` | Đầu ra chính tạo từ Skill |
| :--- | :--- | :--- |
| **PO (Product Owner)** | `product-discovery`, `scrum-sprint`, `demo-present`, `restate-intent` | `docs/discovery/01–07`, `docs/plans/00-master-plan.md`, `docs/sprints/`, `docs/present/` |
| **BA / Researcher** | `user-research`, `product-requirements`, `design-system`, `ui-ux-pro-max`, `feature-map` | `docs/discovery/00-research-log.md`, `docs/requirements/data-analysis.md`, `po-decision-proposals.md`, 28 PRD (`US01–US27`), 25 đặc tả màn hình |
| **Developer (FE & BE)** | `tech-decision`, `budget-logic`, `frontend-ui`, `brainstorming`, `writing-plans`, `executing-plans`, `test-driven-development`, `systematic-debugging` | `docs/architecture/ADR-01..06`, `technical-design.md`, `docs/plans/`, `src/` (34 màn hình / 35 file, 55 component, 29 module logic, 20 module SQLite v1–v13) |
| **QA & Reviewer** | `verify-change`, `verification-before-completion`, `requesting-code-review`, `receiving-code-review`, `finishing-a-development-branch` | 91 file test (`1.942` tests), `docs/design/ui-review-full-app.md`, `docs/present/test-execution-report.md`, `defect-log.md`, kiểm duyệt 32 PRs + US27 + UI Redesign |

## 1. Cách truy vết

```
Giai đoạn -> Skill (.agents/skills/<tên>/SKILL.md, mục) -> Mẫu (templates/<mẫu>.md) -> File đầu ra (dòng **Skill:**) -> Commit / Pull Request
```

| Muốn kiểm | Lệnh / chỗ xem |
| :--- | :--- |
| File do skill nào làm | Dòng trạng thái ngay dưới tiêu đề: `**Skill:** <tên> (mục <x>)` |
| Commit dùng skill nào | `git log --grep "Skill:" --pretty="%h %an %ad %s" --date=short` |
| Ai viết, sửa skill | `git log --pretty="%an %ad %s" --date=short -- .agents/skills/<tên>` |
| Mọi file và 24 skill đồng bộ | `bash scripts/sync-skills.sh --check` |

**Ghi chú trung thực:** dòng `**Skill:**` được thêm ngày 23/11/2026 cho các file đã có trước đó; từ Sprint 2 (30/11/2026) qua hết PR #7–#28, các commit code, test và tài liệu mới đều truy vết rõ skill và vai trò agent thực hiện.

## 2. Chín (9) skill của nhóm -> file đầu ra

| Giai đoạn | Skill (mục) | Mẫu | File đầu ra | Phụ trách | Bằng chứng (commit / PR) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 – Discovery | `user-research` (4) | `survey-summary.md`, `interview.md`, `prototype-test.md` | [00-research-log.md](../discovery/00-research-log.md), [a3-test-guide.md](../evidence/prototype-tests/a3-test-guide.md) | Thương, Kiệt | `21f7031`, `4029585` |
| 1 – Discovery | `product-discovery` (4) | `discovery-doc.md`, `backlog-row.md` | [01](../discovery/01-project-intake.md) – [07](../discovery/07-roadmap.md) (mở rộng Backlog US01–US26 & lộ trình R1/R2/R3) | Hoan (PO), Coordinator | `3050364`, `848b294` (PR #12), `c393cde` (PR #13) |
| 2 – Design | `design-system` (4.2, 4.3, 4.4, 4.6) | `screen-inventory.md`, `figma-plan.md`, `figma-gap-report.md` | Token sáng/tối (mở khoá US26 AC4) & 43 component · [screen-inventory.md](../design/screen-inventory.md) · [figma-plan.md](../design/figma-plan.md) · [figma-gap-report.md](../design/figma-gap-report.md) | Vy, Hưng | `4d6ce9c`, `d0fd95b`, `c71e3b8`, nhánh `docs/ui-ux-sync-and-skill-cleanup` |
| 2 – Design | `design-system` (4.4a, 4.5, 8) | `screen-spec.md`, `ui-review.md` | 25 đặc tả màn hình R1 & R2 trong [docs/design/screens/](../design/screens/) · File Figma (161 khung, 18 luồng) · [prototype/home.html](../design/prototype/home.html) · báo cáo review giao diện toàn app | Vy, Hưng, Coordinator | `7a1dcfe`, `4029585`, `f4d53a4`, PR #12, PR #13, nhánh `docs/ui-ux-sync-and-skill-cleanup` |
| 3 – Requirements | `product-requirements` (4.1, 4.2) | `data-analysis.md`, `po-decision.md` | [data-analysis.md](../requirements/data-analysis.md) (32 thực thể, BR-01–BR-130, EC-01–EC-27) · [po-decision-proposals.md](../requirements/po-decision-proposals.md) (Q1–Q20) | Bình Minh, Tiến, PA, Coordinator | `6fba12e`, `4029585`, `848b294` (PR #12), `c393cde` (PR #13) |
| 3 – Requirements | `product-requirements` (4.3) | `prd.md` | 28 PRD (`US01`–`US08`, `US09a/b`, `US10`–`US12`, `US13a/b`, `US14`–`US16`, `US19`–`US21`, `US22a/b`, `US23`–`US27`), **28/28 US đã Done qua PR #7–#32 + `efaa1b4`** | PA, Coordinator | PR #5, `09d49fd`, `f543cd9` (PR #12), PR #13, `efaa1b4` |
| 4 – Code (Kiến trúc) | `tech-decision` (4.1, 4.3) | `adr.md`, `technical-design.md` | [ADR-01](../architecture/ADR-01-app-platform.md) – [ADR-06](../architecture/ADR-06-r3-cloud-sync-framework.md), [technical-design.md](../architecture/technical-design.md), `eas.json` | Phát, Nghĩa, Bình Minh, Tiến, Coordinator | PR #5, `d78ce4a` (PR #11), `848b294` (PR #12) |
| 4 – Code (Logic & Storage) | `budget-logic` (4.1–4.4, 6) | `logic-task.md` | `src/logic/*` (29 module), `src/storage/*` (20 module, SQLite migrations v1 -> v13), `src/reminder/*`, `src/utils/*`, unit & integration test trong `__tests__/` (**91 suites, 1.942 tests**) | Bình Minh, Tiến (`BE & Ops Builder`) | PR #7–#11, PR #14–#32, `efaa1b4` (`0f63071`, `e0c690a`, `88e4a49`, `4fffb16`, `264c8ad`…) |
| 4 – Code (UI & QA) | `frontend-ui` (4.3, 6), `design-system` (4.2, 4.3, 6) | `screen-task.md`, `pr-description.md` | `src/theme/*`, 55 component trong `src/components/*`, 34 màn hình trong `src/screens/*`, 11 hooks, 35 routes, `__tests__/us*-screen-qa-test.*` | Phát, Nghĩa (`FE Builder`, `QA & Reviewer`), Vy, Hưng | PR #7–#11 (R1), PR #14–#19 (Sprint 3–4), PR #20–#32, `efaa1b4` (US27), `9aaa8aa` (UI Redesign) |
| 5 – Present | `demo-present` (4) | `demo-script.md`, `final-report.md`, `skill-usage-map.md` | [demo-script.md](demo-script.md), [final-report.md](final-report.md), [user-guide.md](user-guide.md), [test-execution-report.md](test-execution-report.md), [defect-log.md](defect-log.md), [team-retrospective.md](team-retrospective.md) | Tân (SM), Coordinator | Nhánh `docs/complete-syllabus-deliverables` |
| Xuyên suốt | `scrum-sprint` (4.1, 4.2) | `master-plan.md`, `sprint-review.md` | [00-master-plan.md](../plans/00-master-plan.md) · [sprint-0-review.md](../sprints/sprint-0-review.md) · [sprint-2-review.md](../sprints/sprint-2-review.md) · `sprint-2..5-planning.md` · `sprint-6-to-11-roadmap.md` | Tân (SM), Hoan (PO), Coordinator | `3ac15ad`, `21f7031`, `5969a73` (PR #12), `c393cde` (PR #13), `18936a8` (PR #27) |

## 3. Mười lăm (15) skill bên thứ ba đang dùng (11 superpowers + 4 hỗ trợ & cách làm việc)

| Nhóm | Skill | Dùng ở đâu | Bằng chứng |
| :--- | :--- | :--- | :--- |
| Superpowers khởi động & viết skill | `using-superpowers`, `writing-skills` | Quét skill đầu mỗi prompt (`AGENTS.md` mục 3); chuẩn hoá 9 skill nhóm, mẫu `templates/` và `scripts/sync-skills.sh` | `7a1dcfe`, `2f6a664`, nhánh `docs/ui-ux-sync-and-skill-cleanup` |
| Superpowers thiết kế & thực thi | `brainstorming`, `writing-plans`, `executing-plans` | Viết đặc tả kỹ thuật `docs/plans/specs/` (kèm `SPEC-US*`) và Implementation Plan `docs/plans/`, triển khai từng task qua PR #7–#28 | PR #5, PR #12, `8ac6940`, `6315434`, `de7250a`, `50141e6`, `ad28b21` |
| Superpowers chất lượng | `test-driven-development`, `systematic-debugging`, `verification-before-completion` | Viết test hỏng trước cho logic tiền/SQLite, gỡ lỗi biên (trần tiền, khoá trả vượt nợ, phần dư chia tiền, xoá lùi hạn mức) và kiểm chứng trước khi đóng nhánh | PR #7–#11, PR #14–#28 (`b0653ee`, `cce6747`, `171f1cc`, `3405dc2`, `53be3d6`, `d503f69`) |
| Superpowers review & đóng nhánh | `requesting-code-review`, `receiving-code-review`, `finishing-a-development-branch` | Cross-review độc lập FE/BE và QA màn hình trên JSDOM/`sql.js` trước khi merge vào `main` | `94fcc7f`, `b19456c`, `603d2cc`, `5c7fb1b`, `847fe7e`, `717e5d9`, `db1b636` (PR #7–#28) |
| Hỗ trợ UX & 3 skill cách làm việc | `ui-ux-pro-max`, `restate-intent`, `feature-map`, `verify-change` | Tra cứu độ tương phản WCAG AA (>= 4.5:1 cho token sáng/tối), làm rõ yêu cầu nhiều tầng, lập bản đồ US/màn hình từ file thật và chạy bảng lệnh kiểm chứng trước PR | PR #7–#28, `docs/design/ui-review-full-app.md`, nhánh `docs/ui-ux-sync-and-skill-cleanup` |

## 4. Các skill dư thừa đã loại bỏ (05/12/2026)

Để bộ skill gọn, không trùng lặp và 100% đi qua cổng kiểm tra `scripts/sync-skills.sh`, nhóm đã dọn dẹp ngày 05/12/2026 (chi tiết tại [third_party/README.md](../../third_party/README.md) mục 2b):

- **Thư mục `skills/` ở gốc repo (43 skill Figma rời):** xoá toàn bộ vì nằm ngoài `.agents/skills/`, không qua `sync-skills.sh` và chứa nhiều tác vụ ngoài phạm vi MVP Android (`figma-shaders`, `figma-swiftui`, `figma-3d-transforms`…).
- **6 skill trong `.agents/skills/` (từ 30 tinh gọn còn 24 skill):** xoá `frontend-design` (chồng chéo `design-system` + `ui-ux-pro-max`, kèm xoá giấy phép Apache-2.0 không còn dùng), `subagent-driven-development` (chuyển 4 script dùng chung sang `executing-plans/scripts/`), `using-git-worktrees` (nhóm dùng trực tiếp nhánh `feature/USxx-*`), và 3 skill nháp ít dùng từ CreatorFlow (`show-me`, `assess-idea`, `fix-root-cause`).

## 5. Agent đã dùng

| Agent | Vai trò & Phạm vi | Bằng chứng |
| :--- | :--- | :--- |
| **Claude Code** | Dựng tài liệu discovery, đặc tả, Figma, skill (Sprint 0–1); vai `FE Builder` triển khai giao diện React Native/Expo xuyên suốt R1 & R2 | `133099b`, `6c9d95f`, `3516e53`, `bad9d58`, `b55c496`, `0945dbb`, `54c88f9` (PR #7–#28) |
| **Codex** | Vai `BE & Ops Builder` (SQLite schema v1–v10, logic tính tiền, nhắc nhở, sao lưu, `eas.json`) và `QA & Reviewer` (cross-review độc lập + 80 bộ test logic/SQLite/JSDOM) | `0f63071`, `d78ce4a`, `4fffb16`, `0007122`, `2ae9f68`, `88e4a49`, `e0c690a`, `717e5d9`, `db1b636` (PR #7–#28) |
| **Antigravity** | Vai `Coordinator & PR Lead`: phân tích SPEC, điều phối nhánh & mở PR #7–#28, mở rộng Backlog/PRD/Plan Sprint 4–11, đồng bộ Design System (Dark Mode, 43 component), duyệt đặc tả & tinh gọn 24 skill | `3c2ec77`, `848b294`, `c6df7aa`, `c393cde`, `7cb79db`, `b328dc0`, `f5963a2`, `4c8b28f` (PR #7–#28) |
