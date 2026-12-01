# Bản đồ skill – skill nào làm ra file nào

> **Giai đoạn:** 1 → 5 · **Skill:** demo-present (mục 4) · **Trạng thái:** Đang cập nhật cuối mỗi Sprint (đã cập nhật hết Sprint 2 & PR #12 ngày 01/12/2026) · **Phụ trách:** Trần Ninh Nhật Tân (SM), Coordinator & PR Lead · **Cập nhật:** 01/12/2026

Trang này trả lời câu hỏi "nhóm dùng skill nào để làm việc này". Mỗi dòng kiểm được: file có dòng `**Skill:**` khớp cột Skill; bằng chứng là commit và Pull Request thực tế trên nhánh `main`. Phụ trách theo `docs/skill-standard.md` mục 5.

## 1. Cách truy vết

```
Giai đoạn → Skill (.agents/skills/<tên>/SKILL.md, mục) → Mẫu (templates/<mẫu>.md) → File đầu ra (dòng **Skill:**) → Commit / Pull Request
```

| Muốn kiểm | Lệnh / chỗ xem |
| :--- | :--- |
| File do skill nào làm | Dòng trạng thái ngay dưới tiêu đề: `**Skill:** <tên> (mục <x>)` |
| Commit dùng skill nào | `git log --grep "Skill:" --pretty="%h %an %ad %s" --date=short` |
| Ai viết, sửa skill | `git log --pretty="%an %ad %s" --date=short -- .agents/skills/<tên>` |
| Mọi file và skill đồng bộ | `bash scripts/sync-skills.sh --check` |

**Ghi chú trung thực:** dòng `**Skill:**` được thêm ngày 23/11/2026 cho các file đã có trước đó; từ Sprint 2 (30/11/2026), 100% commit code, test và tài liệu mới đều có đủ dòng `Skill:` và `Agent:` trong thân commit.

## 2. Skill → file đầu ra

| Giai đoạn | Skill (mục) | Mẫu | File đầu ra | Phụ trách | Bằng chứng (commit / PR) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 – Discovery | `user-research` (4) | — | [00-research-log.md](../discovery/00-research-log.md) | Thương, Kiệt | `21f7031` |
| 1 – Discovery | `product-discovery` (4) | `discovery-doc.md`, `backlog-row.md` | [01](../discovery/01-project-intake.md) – [07](../discovery/07-roadmap.md) (mở rộng US21–US26 & tách R2/R3) | Hoan (PO), Coordinator | `3050364`, `848b294` (PR #12) |
| 2 – Design | `design-system` (4.4, 4.6) | `screen-inventory.md`, `figma-plan.md`, `figma-gap-report.md` | [screen-inventory.md](../design/screen-inventory.md) (161 khung, 18 luồng) · [figma-plan.md](../design/figma-plan.md) · [figma-gap-report.md](../design/figma-gap-report.md) | Vy, Hưng | `4d6ce9c`, `d0fd95b`, `c71e3b8` |
| 2 – Design | `design-system` (4.4a) | `screen-spec.md` | [Đặc tả màn hình R1 & R2](../design/screens/) | Vy, Hưng, Coordinator | `7a1dcfe`, `4029585`, `f4d53a4`, `848b294` (PR #12) |
| 2 – Design | `design-system` (4.4, 4.5) | — | File Figma (161 khung, 18 luồng) · [prototype/home.html](../design/prototype/home.html) | Vy, Hưng | `4d6ce9c`, `5f8a2d9`, `4029585` |
| 2 – Design | `user-research` (4) | — | [a3-test-guide.md](../evidence/prototype-tests/a3-test-guide.md) | Thương, Kiệt | `4029585` |
| 3 – Requirements | `product-requirements` (4.1, 4.2) | `data-analysis.md`, `po-decision.md` | [data-analysis.md](../requirements/data-analysis.md) (32 thực thể) · [po-decision-proposals.md](../requirements/po-decision-proposals.md) | Bình Minh, Tiến, PA, Coordinator | `6fba12e`, `4029585`, `848b294` |
| 3 – Requirements | `product-requirements` (4.3) | `prd.md` | 16 PRD Sprint 2–5 (`US01`–`US08`, `US09a/b`, `US10`, `US16`, `US19`–`US21`, `US25`) + các PRD Sprint 6–8b | PA, Coordinator | PR #5, `09d49fd`, `f543cd9` (PR #12) |
| 4 – Code (Kiến trúc) | `tech-decision` (4.1, 4.3) | `adr.md`, `technical-design.md` | [ADR-01](../architecture/ADR-01-app-platform.md) – [ADR-05](../architecture/ADR-05-backup-export.md), [technical-design.md](../architecture/technical-design.md), `eas.json` | Phát, Nghĩa, Bình Minh, Tiến, Coordinator | PR #5, `d78ce4a` (PR #11), `848b294` (PR #12) |
| 4 – Code (Logic & Storage) | `budget-logic` (4.1–4.4, 6), `test-driven-development` | `logic-task.md` | `src/logic/*`, `src/storage/*`, `src/utils/*`, `__tests__/*` (31 suites, 309 tests) | Bình Minh, Tiến (`BE & Ops Builder`) | `0f63071`, `fa4138e`, `30884ae`, `3c1fde5`, `33b9784`, `75feb81`, `d78ce4a` (PR #7–#11) |
| 4 – Code (UI & QA) | `frontend-ui` (4.3, 6), `design-system` (4.2, 4.3, 6), `cross-review-qa` | `screen-task.md`, `pr-description.md` | `src/theme/*`, `src/components/*`, `src/screens/*`, `src/hooks/*`, `src/app/*`, `__tests__/us*-screen-qa-test.jsx` | Phát, Nghĩa (`FE Builder`, `QA & Reviewer`) | `133099b`, `7f875af`, `6c9d95f`, `60d5fad`, `3516e53`, `f761795`, `bad9d58`, `fc48a6c`, `b55c496`, `f107425` (PR #7–#11) |
| 5 – Present | `demo-present` (4) | `demo-script.md`, `final-report.md`, `skill-usage-map.md` | File này (cập nhật 01/12); kịch bản demo & báo cáo tổng kết (cuối Sprint 3) | Tân (SM), Coordinator | Đang cập nhật |
| Xuyên suốt | `scrum-sprint` (4.1, 4.2) | `master-plan.md`, `sprint-review.md` | [00-master-plan.md](../plans/00-master-plan.md) · [sprint-0-review.md](../sprints/sprint-0-review.md) · [sprint-2-review.md](../sprints/sprint-2-review.md) · `sprint-2..5-planning.md` · `sprint-6-to-11-roadmap.md` | Tân (SM), Hoan (PO), Coordinator | `3ac15ad`, `21f7031`, `5969a73` (PR #12) |

## 3. Skill hỗ trợ và superpowers đã dùng

| Skill | Dùng ở đâu | Bằng chứng |
| :--- | :--- | :--- |
| `writing-skills` | Viết lại bộ skill nhóm theo 5 giai đoạn; thêm mẫu và trường `**Skill:**` | `7a1dcfe`, `2f6a664`, `scripts/sync-skills.sh` |
| `brainstorming`, `writing-plans` | Thiết kế kỹ thuật `docs/plans/specs/` và Implementation Plan cho 16+ User Story | PR #5, `09d49fd`, `f543cd9` (PR #12) |
| `test-driven-development`, `verification-before-completion`, `verify-change` | Quy trình viết test hỏng trước cho mọi hàm logic/SQLite và kiểm chứng đủ cổng trước PR | PR #7, #8, #9, #10, #11 |
| `requesting-code-review`, `cross-review-qa` | Cross-review độc lập FE/BE bắt lỗi thực tế (B1–B3 US01, B1–B2 US19, B1–B3 US02, B1–B2 US03) | `94fcc7f`, `b19456c`, `603d2cc`, `5c7fb1b` |
| `frontend-design`, `ui-ux-pro-max` | Gợi ý khi dựng Figma và prototype | `Cần bổ sung` – ghi lại khi dùng thêm |

## 4. Agent đã dùng

| Agent | Vai trò & Phạm vi | Bằng chứng |
| :--- | :--- | :--- |
| **Claude Code** | Dựng tài liệu discovery, đặc tả, Figma, skill (Sprint 0–1); vai `FE Builder` triển khai giao diện React Native/Expo (US01, US02, US19, US03, US07) | `133099b`, `6c9d95f`, `3516e53`, `bad9d58`, `b55c496` (PR #7–#11) |
| **Codex** | Vai `BE & Ops Builder` (SQLite, migrations, logic tính tiền, `eas.json`) và `QA & Reviewer` (cross-review độc lập + test JSDOM/`sql.js`) | `0f63071`, `30884ae`, `3c1fde5`, `75feb81`, `d78ce4a`, `7f875af`, `60d5fad`, `fc48a6c`, `f107425` |
| **Antigravity** | Vai `Coordinator & PR Lead`: phân tích SPEC chính thức, cross-review BE, tích hợp nhánh & mở PR #7–#12, mở rộng Backlog Sprint 4–11, viết ADR-05, PRD & Plan | `3c2ec77`, `74c9c62`, `848b294`, `09d49fd`, `f543cd9`, `5969a73` (PR #7–#12) |
