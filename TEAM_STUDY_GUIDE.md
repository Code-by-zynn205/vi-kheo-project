# Hướng dẫn Học bài & Phân công Đọc Tài liệu theo 6 Tuần – Nhóm Messi (Ví Khéo)

> **Giai đoạn:** 1 -> 6 (Syllabus 6 tuần) · **Skill:** scrum-sprint (mục 4.2), demo-present (mục 4) · **Trạng thái:** Đang dùng (đồng bộ nhánh main và bảng Trello) · **Phụ trách:** Trần Ninh Nhật Tân (SM), Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

Tài liệu này giúp **từng thành viên trong 10 người của nhóm Messi** biết rõ: bạn thuộc vai trò nào trong môn học, cần học kỹ những chủ đề nào theo lộ trình **6 tuần / 33 chủ đề / 36 mục checklist**, cần đọc chính xác **những file `.md` nào** trong repo, và cần chuẩn bị câu trả lời gì khi giảng viên hỏi.

- **Nguồn Syllabus môn học:** [VKU Agile Project Management Syllabus (6 tuần, 36 checklist)](https://claude.ai/artifact/P4n5zVN9U6prFjyUQzEd36#week-5)
- **Bảng quản lý công việc Trello:** [Ví Khéo – Scrum 4 tuần](https://trello.com/b/MY9bJaKj/vi-kheo-scrum-4-tu%E1%BA%A7n-%F0%9F%A7%A9)
- **Cách dùng nhanh trong 3 bước:**
  1. Tra tên bạn ở **Mục 1** để biết vai trò và các tuần trọng tâm.
  2. Đọc kỹ **Mục 3** đúng tiểu mục của riêng bạn để học lý thuyết, đọc đủ các file `.md` bắt buộc, xử lý thẻ Trello và ôn câu hỏi bảo vệ.
  3. Trước buổi bảo vệ 30 phút, cả 10 thành viên cùng đọc lướt **Mục 4** để thống nhất toàn bộ số liệu chung.

### 6 năng lực đầu ra của Syllabus và minh chứng của Ví Khéo

| Năng lực (Syllabus) | Ý nghĩa | Minh chứng thực tế trong dự án Ví Khéo |
| :--- | :--- | :--- |
| **Problem Discovery** | Tìm ra vấn đề thật đáng giải quyết | Khảo sát `n = 50`, nghiên cứu thứ cấp T1 (`n = 4.140`) & T4 (`n = 1.131`), chọn bài toán O1 trong [02-problem.md](docs/discovery/02-problem.md) |
| **Product Thinking** | Định nghĩa người dùng, giá trị, outcome | 2 Persona, định vị 4 khác biệt, tầm nhìn & giả định A1–A4 trong [03-personas.md](docs/discovery/03-personas.md), [04-market.md](docs/discovery/04-market.md), [05-vision.md](docs/discovery/05-vision.md) |
| **AI-Native Development** | Ứng dụng AI xuyên suốt vòng đời SDLC | Bộ 24 AI Skills cho 4 vai trò PO/BA/Dev/QA trong [.agents/skills/](.agents/skills/) và bản đồ truy vết [skill-usage-map.md](docs/present/skill-usage-map.md) |
| **Engineering Excellence** | Xây dựng, kiểm thử và triển khai MVP chạy được | Expo SDK 58 + SQLite v1–v13, 28/28 User Story R1+R2, 91 suites / 1.942 tests PASS, 0 lỗi TypeScript ([test-execution-report.md](docs/present/test-execution-report.md)) |
| **Ownership** | Chịu trách nhiệm về quyết định và kết quả sản phẩm | Quyết định PO Q1–Q20 ([po-decision-proposals.md](docs/requirements/po-decision-proposals.md)), bảng phân công 10 thành viên ([final-report.md](docs/present/final-report.md)) |
| **Agile Project Management** | Vận hành Agile/Scrum từ đầu đến cuối | Sprint 0–8c, Master Plan ([00-master-plan.md](docs/plans/00-master-plan.md)), Trello, Retrospective ([team-retrospective.md](docs/present/team-retrospective.md)) |

---

## 1. Bản đồ tổng quan 10 thành viên (Nhìn 1 bảng hiểu ngay vai trò)

| # | Thành viên (MSSV) | Vai trò Scrum | Vai trò Syllabus | Tuần trọng tâm | Phần cần hiểu sâu để trả lời giảng viên | Thẻ Trello hiện tại |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Dương Văn Hoan** (`23IT.B061`) | Product Owner | **PO** | **Tuần 1, 2, 6** *(phối hợp Tuần 4)* | Problem O1–O4, phạm vi MVP / Won't-have, chốt Q1–Q20, Outcome vs Output | [#51](https://trello.com/c/fXU0EGPW) (`Đang làm`) |
| 2 | **Trần Ninh Nhật Tân** (`23IT.B196`) | Scrum Master | **PO / SM / Điều phối** | **Tuần 6** & xuyên suốt Tuần 1–6 | Quy trình Scrum Sprint 0–8c, DoD 5 tiêu chí, AI Skills Kit (24 skills), Retro & Demo | [#52](https://trello.com/c/CdBa0Bqx) (`Đang làm`) |
| 3 | **Nguyễn Thị Thương** (`23IT.B219`) | Dev – Nghiên cứu | **BA / Researcher** | **Tuần 1, 5** *(phối hợp Tuần 6)* | Khảo sát S1 (`n = 50`), mẫu số bỏ app, phân biệt `[SƠ CẤP]` / `[THỨ CẤP]` / `[NHẬN ĐỊNH]`, phỏng vấn | [#47](https://trello.com/c/9QpczaXe) (`Đang làm`) |
| 4 | **Nguyễn Tuấn Kiệt** (`23IT.B106`) | Dev – Nghiên cứu | **BA / Researcher / UAT** | **Tuần 1, 5** *(phối hợp Tuần 6)* | Persona Minh/Vy, kịch bản test 5s (A3), dùng thử 7 ngày (A4) với `US19` bảo mật số tiền | [#48](https://trello.com/c/U9czsrp7) (`Đang làm`) |
| 5 | **Lê Thị Nhật Vy** (`23IT.EB123`) | Dev – UI/UX | **BA / UI-UX / QA giao diện** | **Tuần 2, 5, 6** *(phối hợp Tuần 3)* | Design System (token sáng/tối WCAG AA), 161 khung Figma, 18 luồng Prototype, 12 slide Canva | [#49](https://trello.com/c/MRBXQWy5) (`Đang làm`) |
| 6 | **Phạm Viết Hưng** (`23IT.B087`) | Dev – UI/UX | **BA / UI-UX / QA giao diện** | **Tuần 2, 5** *(phối hợp Tuần 1, 3)* | Phân tích đối thủ (Money Lover, MISA), 25 đặc tả màn hình, soát 9 lỗi UI trước demo (`UI-BUG-01..09`) | [#50](https://trello.com/c/PCh1vmF5) (`Đang làm`) |
| 7 | **Lê Thị Phát** (`23IT.B163`) | Dev – Giao diện (FE) | **Developer (FE) / QA máy thật** | **Tuần 3, 4, 5** *(phối hợp Tuần 2)* | React Native / Expo Router, luồng ghi chi `< 5s` (`<= 3` chạm), 34 màn hình, test trên Android thật | [#44](https://trello.com/c/N60fkqk2) (`Đang làm`) |
| 8 | **Nguyễn Đức Minh Nghĩa** (`23IT.B138`) | Dev – Giao diện (FE) | **Developer (FE) / QA máy thật** | **Tuần 3, 4, 5** *(phối hợp Tuần 2)* | 55 component dùng chung, tuân thủ token 100%, Dark Mode, tương thích màn 360px & biểu đồ mới | [#45](https://trello.com/c/8MVuHoOK) (`Đang làm`) |
| 9 | **Nguyễn Thị Bình Minh** (`23IT.B133`) | Dev – Dữ liệu (BE) | **Developer (BE) / BA dữ liệu / QA** | **Tuần 2, 3, 4** *(phối hợp Tuần 5)* | 32 thực thể, 130 BR, công thức "Hôm nay còn được tiêu" (TC1–TC17), TDD & `sql.js` | [#46](https://trello.com/c/M2lEvEzU) (`Đang làm`) |
| 10 | **Nguyễn Diên Tiến** (`23CE079`) | Dev – Dữ liệu & Điều phối AI | **Developer (BE) / CI-CD / AI Coordinator** | **Tuần 2, 3, 4, 5** *(phối hợp Tuần 6)* | ADR-01..06, SQLite migration v1–v13, `eas build` APK, CI/CD, cơ chế `sync-skills.sh` & 24 skill | [#43](https://trello.com/c/2B3LGpuV) (`Done`) |

---

## 2. Phân công học bài & đối chiếu 36 mục Checklist theo từng Tuần (Tuần 1 -> Tuần 6)

### Tuần 1 · Discover & Validate (Khám phá & Kiểm chứng vấn đề)

**01 · LEARN – 6 chủ đề cần học:**
1. *Design Thinking and Product Thinking* (Tư duy thiết kế và tư duy sản phẩm: đi từ nỗi đau thật thay vì nghĩ tính năng trước) -> **Hoan, Thương, Kiệt** học chính; cả nhóm đọc lướt.
2. *Problem discovery and observation* (Khám phá vấn đề và quan sát hành vi thực tế của sinh viên ở trọ) -> **Thương, Kiệt, Hưng**.
3. *User interviews and empathy mapping* (Phỏng vấn sâu và thấu cảm điểm đau sinh viên) -> **Thương, Kiệt**.
4. *Problem Statement and Root Cause Analysis* (Phát biểu vấn đề và phân tích nguyên nhân gốc rễ) -> **Hoan, Thương**.
5. *Business Goal vs. Business Outcome* (Phân biệt mục tiêu kinh doanh/sản phẩm với kết quả thay đổi hành vi người dùng) -> **Hoan, Tân**.
6. *Opportunity identification and validation* (Nhận diện cơ hội và kiểm chứng giả định sớm) -> **Hoan, Kiệt**.

**02 · DELIVER – Checklist Tuần 1 (6/6 mục):**

| # | Mục Checklist (Syllabus) | File `.md` / Bằng chứng trong repo | Đọc chính | Phối hợp | Trạng thái hiện tại |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | Opportunity Backlog (>= 3 candidate problems) | [docs/discovery/02-problem.md](docs/discovery/02-problem.md) (4 vấn đề O1–O4) | Hoan | Thương, Kiệt | Xong |
| 2 | Problem Statement | [docs/discovery/02-problem.md](docs/discovery/02-problem.md) (mục 1, 2) | Hoan | Thương | Xong |
| 3 | Target User / Persona | [docs/discovery/03-personas.md](docs/discovery/03-personas.md) (Persona Minh, Persona Vy) | Thương, Kiệt | Hoan | Xong (chờ thay trích dẫn PV thật) |
| 4 | Evidence of problem validation | [docs/discovery/00-research-log.md](docs/discovery/00-research-log.md), [docs/discovery/04-market.md](docs/discovery/04-market.md), [docs/evidence/README.md](docs/evidence/README.md) | Thương, Kiệt, Hưng | Hoan | Xong phần tổng hợp; `Cần bổ sung` `responses.csv`, `PV-xx`, `market/`, `papers/` |
| 5 | Business Goal & Expected Outcome | [docs/discovery/05-vision.md](docs/discovery/05-vision.md) (giả định A1–A4) | Hoan | Tân | Xong phần khung; A3, A4 chờ đo |
| 6 | Initial Product Opportunity Canvas | [docs/discovery/05-vision.md](docs/discovery/05-vision.md) (mục 1a), [docs/discovery/01-project-intake.md](docs/discovery/01-project-intake.md) | Hoan, Tân | Cả nhóm | Xong |

---

### Tuần 2 · Define & Design (Định nghĩa & Thiết kế)

**01 · LEARN – 6 chủ đề cần học:**
1. *Product Vision and Value Proposition* (Tầm nhìn sản phẩm và tuyên bố giá trị khác biệt) -> **Hoan, Hưng, Vy**.
2. *PRD and Requirement Analysis* (Tài liệu yêu cầu sản phẩm, mô hình thực thể, quy tắc nghiệp vụ và trường hợp biên) -> **Bình Minh, Tiến, Hoan**.
3. *User Journey Mapping* (Bản đồ hành trình người dùng từ cài app đến xem báo cáo) -> **Hoan, Vy**.
4. *User Stories and Acceptance Criteria* (Viết User Story và tiêu chí chấp nhận Given/When/Then) -> **Hoan, Bình Minh**.
5. *MVP Scope and Prioritization* (Khoanh vùng MVP theo MoSCoW, kiên quyết cắt tính năng thừa) -> **Hoan, Tân**.
6. *UI/UX and Solution Architecture* (Hệ thống thiết kế, prototype và kiến trúc giải pháp / CSDL) -> **Vy, Hưng, Tiến, Phát**.

**02 · DELIVER – Checklist Tuần 2 (8/8 mục):**

| # | Mục Checklist (Syllabus) | File `.md` / Bằng chứng trong repo | Đọc chính | Phối hợp | Trạng thái hiện tại |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 7 | Product Vision | [docs/discovery/05-vision.md](docs/discovery/05-vision.md) (mục 1) | Hoan | Vy | Xong |
| 8 | Value Proposition | [docs/discovery/04-market.md](docs/discovery/04-market.md) (mục 2), [docs/discovery/05-vision.md](docs/discovery/05-vision.md) | Hoan, Hưng | Vy | Xong |
| 9 | PRD | [docs/requirements/README.md](docs/requirements/README.md), [data-analysis.md](docs/requirements/data-analysis.md), [po-decision-proposals.md](docs/requirements/po-decision-proposals.md), 28 file PRD (`US01`–`US27`) | Bình Minh, Tiến, Hoan | Phát, Nghĩa | Xong 28/28 PRD R1+R2 |
| 10 | User Journey Map | [docs/discovery/06-journey-features.md](docs/discovery/06-journey-features.md) | Hoan, Vy | Hưng | Xong |
| 11 | Product Backlog | [docs/discovery/06-journey-features.md](docs/discovery/06-journey-features.md), [07-roadmap.md](docs/discovery/07-roadmap.md), [00-master-plan.md](docs/plans/00-master-plan.md) | Hoan, Tân | Cả nhóm | Xong (Hoan dọn ghi chú Q2/Q15) |
| 12 | User Stories and Acceptance Criteria | [docs/discovery/06-journey-features.md](docs/discovery/06-journey-features.md), [US01-add-expense.md](docs/requirements/US01-add-expense.md)..[US27-backup-onboarding-reminder.md](docs/requirements/US27-backup-onboarding-reminder.md) | Hoan, Bình Minh | Phát, Nghĩa | Xong 28/28 US |
| 13 | UI/UX Prototype | [docs/design/README.md](docs/design/README.md), [screen-inventory.md](docs/design/screen-inventory.md), [figma-plan.md](docs/design/figma-plan.md), [figma-gap-report.md](docs/design/figma-gap-report.md), [home.html](docs/design/prototype/home.html), [docs/design/screens/](docs/design/screens/) | Vy, Hưng | Phát, Nghĩa | Xong (161 khung Figma, 18 luồng, 25 đặc tả) |
| 14 | Solution Architecture and Database Design | [docs/architecture/README.md](docs/architecture/README.md), [ADR-01](docs/architecture/ADR-01-app-platform.md)..[ADR-06](docs/architecture/ADR-06-r3-cloud-sync-framework.md), [technical-design.md](docs/architecture/technical-design.md) | Tiến, Bình Minh | Phát, Nghĩa | Xong (SQLite v1–v13) |

---

### Tuần 3 · Develop I (Xây dựng nền tảng & MVP lõi)

**01 · LEARN – 6 chủ đề cần học:**
1. *AI-assisted coding workflow* (Quy trình lập trình có AI hỗ trợ theo cổng: Spec -> Plan -> TDD -> Code -> Review) -> **Tiến, Phát, Bình Minh, Nghĩa**.
2. *Software architecture implementation* (Hiện thực hoá kiến trúc Expo Router + tầng logic/storage/theme) -> **Tiến, Phát**.
3. *Git and pull request workflow* (Quy ước nhánh, commit có truy vết Skill, mở và duyệt Pull Request) -> **Tân, Tiến, Vy**.
4. *Frontend and backend development* (Phát triển màn hình mobile và tầng xử lý dữ liệu cục bộ) -> **Phát, Nghĩa, Bình Minh, Tiến**.
5. *API and database implementation* (Khởi tạo SQLite `expo-sqlite`, migration idempotent và hợp đồng storage trả Promise) -> **Bình Minh, Tiến**.
6. *Code review and coding standards* (Kiểm tra chéo giữa các cặp, không viết cứng mã màu/font, không bỏ qua TypeScript) -> **Vy, Hưng, Phát, Nghĩa, Bình Minh**.

**02 · DELIVER – Checklist Tuần 3 (5/5 mục):**

| # | Mục Checklist (Syllabus) | File `.md` / Bằng chứng trong repo | Đọc chính | Phối hợp | Trạng thái hiện tại |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 15 | Development environment | [docs/architecture/technical-design.md](docs/architecture/technical-design.md), [package.json](package.json), [eas.json](eas.json), [tsconfig.json](tsconfig.json) | Tiến, Phát | Nghĩa | Xong |
| 16 | Repository and project structure | [README.md](README.md), [CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md), [docs/architecture/technical-design.md](docs/architecture/technical-design.md) | Tiến, Tân | Cả nhóm | Xong |
| 17 | Database and API foundation | [ADR-02-local-storage.md](docs/architecture/ADR-02-local-storage.md), [technical-design.md](docs/architecture/technical-design.md), [.agents/skills/budget-logic/SKILL.md](.agents/skills/budget-logic/SKILL.md), [src/storage/](src/storage/) | Bình Minh, Tiến | Phát | Xong |
| 18 | Initial working application | [2026-11-26-US01-add-expense.md](docs/plans/2026-11-26-US01-add-expense.md), [sprint-2-review.md](docs/sprints/sprint-2-review.md), [src/](src/) | Phát, Nghĩa, Bình Minh, Tiến | Vy, Hưng | Xong (PR #7–#11) |
| 19 | Pull Requests and code review records | [CONTRIBUTING.md](CONTRIBUTING.md), [sprint-3-to-8-summary.md](docs/sprints/sprint-3-to-8-summary.md), [skill-usage-map.md](docs/present/skill-usage-map.md) | Tân, Tiến | Vy, Hoan | Xong (PR #1–#32) |

---

### Tuần 4 · Develop II (Hoàn thiện tính năng, Kiểm thử & Tài liệu kỹ thuật)

**01 · LEARN – 5 chủ đề cần học:**
1. *Feature development and integration* (Phát triển và ghép nối các tính năng R1 + R2 từ `budget-logic` lên `frontend-ui`) -> **Phát, Nghĩa, Bình Minh, Tiến**.
2. *Product backlog management* (Quản lý tiến độ Sprint 4–8c, phụ thuộc dữ liệu và kiểm soát phạm vi) -> **Hoan, Tân**.
3. *AI-assisted implementation* (Điều phối Spec/Plan song song và giữ kỷ luật theo `AGENTS.md`) -> **Tiến, Tân, Bình Minh**.
4. *Unit and integration testing* (Viết TDD bằng test case TC1–TC17, kiểm SQLite thật bằng `sql.js` và màn hình trên JSDOM) -> **Bình Minh, Tiến, Phát, Nghĩa**.
5. *Security and performance fundamentals* (An toàn dữ liệu offline, không lưu lộ khoá bí mật, checksum SHA-256 khi sao lưu, tối ưu tốc độ mở app) -> **Tiến, Bình Minh**.

**02 · DELIVER – Checklist Tuần 4 (5/5 mục):**

| # | Mục Checklist (Syllabus) | File `.md` / Bằng chứng trong repo | Đọc chính | Phối hợp | Trạng thái hiện tại |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 20 | Core MVP features | [00-master-plan.md](docs/plans/00-master-plan.md), [sprint-3-to-8-summary.md](docs/sprints/sprint-3-to-8-summary.md), [docs/specs/](docs/specs/) | Phát, Nghĩa, Bình Minh, Tiến | Hoan | Xong (28/28 US R1+R2) |
| 21 | Integrated frontend and backend | [.agents/skills/frontend-ui/SKILL.md](.agents/skills/frontend-ui/SKILL.md), [.agents/skills/budget-logic/SKILL.md](.agents/skills/budget-logic/SKILL.md), [docs/specs/](docs/specs/) | Phát, Nghĩa, Bình Minh, Tiến | Vy, Hưng | Xong |
| 22 | Test Cases and Test Data | [.agents/skills/budget-logic/SKILL.md](.agents/skills/budget-logic/SKILL.md) (TC1–TC17), [data-analysis.md](docs/requirements/data-analysis.md) (EC-01..27), [__tests__/](__tests__/) | Bình Minh, Tiến | Phát, Nghĩa | Xong |
| 23 | Unit and Integration Test Results | [docs/present/test-execution-report.md](docs/present/test-execution-report.md) (91 suites / 1.942 tests PASS, 0 lỗi TypeScript) | Bình Minh, Tiến | Phát, Nghĩa | Xong |
| 24 | Updated technical documentation | [technical-design.md](docs/architecture/technical-design.md), [docs/requirements/README.md](docs/requirements/README.md), [ui-review-full-app.md](docs/design/ui-review-full-app.md) | Tiến, Vy, Hưng | Bình Minh | Xong |

---

### Tuần 5 · Verify & Release (Kiểm chứng & Phát hành)

**01 · LEARN – 6 chủ đề cần học:**
1. *Functional and non-functional testing* (Kiểm thử chức năng theo AC và phi chức năng: màn 360px, Dark Mode WCAG AA, `< 5 giây`, offline) -> **Phát, Nghĩa, Bình Minh, Vy**.
2. *Defect management* (Ghi nhận, phân mức độ ưu tiên, sửa và xác minh đóng lỗi qua Defect Log) -> **Vy, Hưng, Phát, Nghĩa**.
3. *Regression and automation testing* (Kiểm thử hồi quy toàn bộ bộ test mỗi khi sửa lỗi, chạy `typecheck` & Jest) -> **Bình Minh, Tiến**.
4. *CI/CD and deployment* (Chạy CI trên GitHub Actions, đóng gói APK với `eas build` và giữ khoá ký cài đè) -> **Tiến, Phát**.
5. *User Acceptance Testing* (Cho sinh viên thật kiểm thử 5s A3 và dùng thử thực tế A4) -> **Kiệt, Thương**.
6. *Product feedback and iteration* (Tổng hợp phản hồi người dùng để tinh chỉnh trước khi demo cuối) -> **Kiệt, Thương, Hoan**.

**02 · DELIVER – Checklist Tuần 5 (6/6 mục):**

| # | Mục Checklist (Syllabus) | File `.md` / Bằng chứng trong repo | Đọc chính | Phối hợp | Trạng thái hiện tại |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 25 | Test Execution Report | [docs/present/test-execution-report.md](docs/present/test-execution-report.md) | Phát, Nghĩa, Bình Minh, Tiến | Vy | Xong tự động; `Cần bổ sung` số đo máy thật |
| 26 | Defect Log | [docs/present/defect-log.md](docs/present/defect-log.md), [ui-review-full-app.md](docs/design/ui-review-full-app.md), [SPEC-UI-BUGS-PRE-DEMO.md](docs/specs/SPEC-UI-BUGS-PRE-DEMO.md) | Vy, Hưng, Phát, Nghĩa | Tiến | Xong (13/13 lỗi đã đóng) |
| 27 | UAT Results | [a3-test-guide.md](docs/evidence/prototype-tests/a3-test-guide.md), [uat-report-template.md](docs/evidence/trial/uat-report-template.md) | Kiệt, Thương | Phát | `Cần bổ sung` kết quả thực nghiệm A3/A4 |
| 28 | Deployed MVP | [ADR-03-trial-distribution.md](docs/architecture/ADR-03-trial-distribution.md), [eas.json](eas.json), [RELEASE_NOTES.md](RELEASE_NOTES.md) | Tiến, Phát | Nghĩa | Thẻ Trello `#43` đã `Done`; chờ dán link APK cuối & test máy thật |
| 29 | Release Notes | [RELEASE_NOTES.md](RELEASE_NOTES.md) | Tiến, Tân | Hoan | Xong nội dung (chờ điền link APK cuối) |
| 30 | Product Usage Guide | [docs/present/user-guide.md](docs/present/user-guide.md) | Tân, Phát | Nghĩa | Xong |

---

### Tuần 6 · Validate & Showcase (Kiểm chứng giá trị & Trình bày)

**01 · LEARN – 4 chủ đề cần học:**
1. *Product Outcome vs. Product Output* (Phân biệt đã làm ra bao nhiêu tính năng/test với giá trị thật sinh viên nhận được) -> **Hoan, Tân, Thương, Kiệt**.
2. *Value Measurement* (Đo lường giả định A1–A4 bằng chỉ số cụ thể có mẫu số rõ ràng) -> **Thương, Kiệt, Hoan**.
3. *Product Demo Storytelling* (Kể chuyện demo theo hành trình Persona Minh trong 7 phút trên máy thật) -> **Tân, Hoan, Phát, Vy**.
4. *Retrospective and continuous improvement* (Nhìn lại Keep / Stop / Start trung thực và kế hoạch cải tiến của cả 10 thành viên) -> **Tân và đủ 10 thành viên**.

**02 · DELIVER – Checklist Tuần 6 (6/6 mục):**

| # | Mục Checklist (Syllabus) | File `.md` / Bằng chứng trong repo | Đọc chính | Phối hợp | Trạng thái hiện tại |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 31 | Final Working Product | [README.md](README.md), [RELEASE_NOTES.md](RELEASE_NOTES.md), [docs/present/demo-script.md](docs/present/demo-script.md) | Phát, Tiến, Hoan, Tân | Cả nhóm | Xong mã nguồn; chờ diễn tập & video dự phòng |
| 32 | Complete SDLC Artifact Repository | [README.md](README.md), [docs/present/README.md](docs/present/README.md), [docs/plans/00-master-plan.md](docs/plans/00-master-plan.md) | Tân, Tiến | Cả nhóm | Xong khung; chờ hoàn tất `docs/evidence/` |
| 33 | AI Skills Kit | [AGENTS.md](AGENTS.md), [docs/skill-standard.md](docs/skill-standard.md), [skill-usage-map.md](docs/present/skill-usage-map.md), [third_party/README.md](third_party/README.md) | Tân, Tiến | Cả nhóm | Xong (24 skills cho 4 vai trò PO/BA/Dev/QA) |
| 34 | Product Value Assessment | [docs/present/final-report.md](docs/present/final-report.md) (mục 3: Outcome vs Output, A1–A4) | Hoan, Kiệt, Thương | Tân | Đang hoàn thiện (`Cần bổ sung` A3/A4) |
| 35 | Final Presentation | [docs/present/final-report.md](docs/present/final-report.md) (mục 6: 12 slide Canva), [demo-script.md](docs/present/demo-script.md) | Vy, Hoan, Tân | Hưng, Nghĩa | Đang làm (cập nhật slide Canva & điền link) |
| 36 | Team Retrospective | [docs/present/team-retrospective.md](docs/present/team-retrospective.md) | Tân + 10 thành viên | Hoan | Đang hoàn thiện (chờ 10/10 xác nhận cá nhân) |

---

## 3. Hướng dẫn tự học RIÊNG cho từng thành viên

### 3.1 Dương Văn Hoan (`23IT.B061`) – Product Owner

1. **Vai trò của bạn:** Chủ sở hữu sản phẩm (PO), chịu trách nhiệm giải thích **vì sao nhóm chọn làm Ví Khéo**, thứ tự ưu tiên Backlog, phạm vi MVP/R2/R3 và đánh giá giá trị sản phẩm (Outcome vs Output).
2. **Tuần & chủ đề lý thuyết cần học kỹ:**
   - **Tuần 1:** Problem Statement, Opportunity Backlog (O1–O4), Business Goal vs. Business Outcome.
   - **Tuần 2:** Product Vision, Value Proposition, User Story, MVP Scope & MoSCoW Prioritization.
   - **Tuần 6:** Product Outcome vs. Product Output, Demo Storytelling.
3. **File `.md` BẮT BUỘC phải đọc:**

| File `.md` | Mục cần xem | Đọc để nắm gì |
| :--- | :--- | :--- |
| [02-problem.md](docs/discovery/02-problem.md) | Toàn bộ | Lý do chọn bài toán O1, loại O3/O4, đưa O2 sang R2 |
| [05-vision.md](docs/discovery/05-vision.md) | Mục 1, 1a, 3 | Tầm nhìn, Opportunity Canvas và 4 giả định A1–A4 |
| [06-journey-features.md](docs/discovery/06-journey-features.md) | Mục 3, 4, 5 | Các tính năng Won't-have (ngân hàng, OCR, đăng nhập) và 28 User Story |
| [po-decision-proposals.md](docs/requirements/po-decision-proposals.md) | Bảng Q1–Q20 | Các quyết định nghiệp vụ PO đã chốt (và Q14 chặn R3) |
| [final-report.md](docs/present/final-report.md) | Mục 3, 6 | Đánh giá Outcome vs Output và dàn ý 12 slide |
| [demo-script.md](docs/present/demo-script.md) | Mục 2, 3 | Kịch bản demo 7 phút và phần trả lời Q&A của PO |

4. **Thẻ Trello hiện tại của bạn:** [#51](https://trello.com/c/fXU0EGPW) (`[Hoan] Dọn ghi chú Q2/Q15 trong Backlog, duyệt Outcome/Slide & chốt vai demo`) — nhớ tự commit xác nhận cá nhân vào [team-retrospective.md](docs/present/team-retrospective.md) và [final-report.md](docs/present/final-report.md).
5. **Câu hỏi giảng viên hay hỏi vai trò của bạn:**
   - *Vì sao không làm liên kết ngân hàng hay AI quét hoá đơn (OCR)?* -> Xem đáp án sẵn ở [demo-script.md](docs/present/demo-script.md) mục 3 và [06-journey-features.md](docs/discovery/06-journey-features.md) mục 3.
   - *Làm sao xác định thứ tự ưu tiên từ R1 (MVP) sang R2 và dừng R3?* -> Xem [05-vision.md](docs/discovery/05-vision.md) và [00-master-plan.md](docs/plans/00-master-plan.md) mục 4a, 5.

---

### 3.2 Trần Ninh Nhật Tân (`23IT.B196`) – Scrum Master

1. **Vai trò của bạn:** Điều phối quy trình Agile/Scrum của 10 thành viên, nắm toàn bộ tiến độ Sprint 0–8c, chuẩn chất lượng Definition of Done, hệ thống truy vết 24 AI Skills và điều phối buổi demo/Retrospective.
2. **Tuần & chủ đề lý thuyết cần học kỹ:**
   - **Tuần 1–2:** Agile Project Management, quản lý Backlog và phụ thuộc giữa các Story.
   - **Tuần 3:** Git & Pull Request workflow, giữ kỷ luật nhóm qua quy tắc chung.
   - **Tuần 6:** Product Demo Storytelling, Team Retrospective (Keep / Stop / Start) và minh bạch đóng góp nhóm.
3. **File `.md` BẮT BUỘC phải đọc:**

| File `.md` | Mục cần xem | Đọc để nắm gì |
| :--- | :--- | :--- |
| [07-roadmap.md](docs/discovery/07-roadmap.md) | Toàn bộ | Mốc thời gian các Sprint và 5 tiêu chí Definition of Done |
| [00-master-plan.md](docs/plans/00-master-plan.md) | Mục 2, 2a, 4a | Chuỗi việc một User Story, cổng giai đoạn và lộ trình Sprint 4–11 |
| [sprint-3-to-8-summary.md](docs/sprints/sprint-3-to-8-summary.md) | Toàn bộ | Kết quả hoàn thành 28/28 US (94/94 SP) và 3 việc tồn đọng Tuần 5–6 |
| [skill-usage-map.md](docs/present/skill-usage-map.md) | Mục 0, 1, 2 | Cách 24 AI Skills phục vụ 4 vai trò PO/BA/Dev/QA và truy vết PR |
| [team-retrospective.md](docs/present/team-retrospective.md) | Toàn bộ | Đúc kết Keep/Stop/Start và kế hoạch hành động trước bảo vệ |
| [demo-script.md](docs/present/demo-script.md) | Toàn bộ | Điều phối 10 bước demo và 2 câu Q&A dành cho SM |

4. **Thẻ Trello hiện tại của bạn:** [#52](https://trello.com/c/CdBa0Bqx) (`[Tân] Đồng bộ Trello 10 thành viên, họp Retro cuối kỳ & quay video demo dự phòng`) — nhớ đôn đốc đủ 10/10 thành viên tự commit xác nhận cá nhân.
5. **Câu hỏi giảng viên hay hỏi vai trò của bạn:**
   - *Nhóm ứng dụng AI vào SDLC thế nào để tránh AI viết code sai quy tắc?* -> Xem [demo-script.md](docs/present/demo-script.md) mục 3 và [skill-usage-map.md](docs/present/skill-usage-map.md).
   - *Việc phân công 10 thành viên thế nào khi lịch sử Git tập trung chủ yếu ở tài khoản điều phối?* -> Xem [final-report.md](docs/present/final-report.md) mục 4 và [team-retrospective.md](docs/present/team-retrospective.md) mục 1.

---

### 3.3 Nguyễn Thị Thương (`23IT.B219`) – Dev – Nghiên cứu

1. **Vai trò của bạn:** Phụ trách chính phần **bằng chứng nghiên cứu sơ cấp** (khảo sát Google Form `n = 50`, phỏng vấn sâu, nhật ký chi tiêu 7 ngày) và đảm bảo mọi con số báo cáo đều trung thực, có nguồn gốc rõ ràng.
2. **Tuần & chủ đề lý thuyết cần học kỹ:**
   - **Tuần 1:** Problem discovery, User interviews & empathy mapping, phân biệt dữ liệu `[SƠ CẤP]`, `[THỨ CẤP]` và `[NHẬN ĐỊNH]`.
   - **Tuần 5:** User Acceptance Testing, Product feedback and iteration.
   - **Tuần 6:** Value Measurement (đo lường giả định bằng tử số / mẫu số).
3. **File `.md` BẮT BUỘC phải đọc:**

| File `.md` | Mục cần xem | Đọc để nắm gì |
| :--- | :--- | :--- |
| [00-research-log.md](docs/discovery/00-research-log.md) | Toàn bộ | Mọi số liệu khảo sát S1 (`n = 50`), nguồn T1/T4 và 2 tỷ lệ cần kiểm lại |
| [02-problem.md](docs/discovery/02-problem.md) | Mục 1, 2, 3 | Số liệu chứng minh sinh viên hết tiền và bỏ app ghi chép |
| [03-personas.md](docs/discovery/03-personas.md) | Toàn bộ | Chân dung Persona Minh & Vy và các mục chờ thay trích dẫn thật |
| [docs/evidence/README.md](docs/evidence/README.md) | Toàn bộ | Danh mục file cần nộp và quy tắc ẩn danh dữ liệu người tham gia |
| [final-report.md](docs/present/final-report.md) | Mục 3, 5 | Đối chiếu giả định A1–A4 và bài học cân bằng Build – Validate |

4. **Thẻ Trello hiện tại của bạn:** [#47](https://trello.com/c/9QpczaXe) (`[Thương] Bổ sung bằng chứng gốc khảo sát S1 (ẩn danh) & biên bản phỏng vấn PV-xx`) — nhớ tự commit phần việc và xác nhận cá nhân vào [team-retrospective.md](docs/present/team-retrospective.md) & [final-report.md](docs/present/final-report.md).
5. **Câu hỏi giảng viên hay hỏi vai trò của bạn:**
   - *Làm sao chứng minh sinh viên thật sự gặp vấn đề này chứ không phải nhóm tự nghĩ ra?* -> Trình bày số liệu S1 (`n = 50`: 68% hết tiền, 76% không ghi, 58% bỏ app, 82% muốn `< 10s`) kèm bài báo T1 (`n = 4.140`) trong [00-research-log.md](docs/discovery/00-research-log.md).
   - *Vì sao nhóm phải ẩn danh dữ liệu khảo sát/phỏng vấn và ghi rõ mục nào chưa kiểm xong?* -> Dựa theo nguyên tắc trung thực dữ liệu ở [00-research-log.md](docs/discovery/00-research-log.md) và [docs/evidence/README.md](docs/evidence/README.md).

---

### 3.4 Nguyễn Tuấn Kiệt (`23IT.B106`) – Dev – Nghiên cứu

1. **Vai trò của bạn:** Phụ trách **kiểm chứng giá trị sản phẩm với người dùng thật**: thực hiện bài test 5 giây (giả định A3) và tổ chức dùng thử UAT 7 ngày trên APK cuối (giả định A4).
2. **Tuần & chủ đề lý thuyết cần học kỹ:**
   - **Tuần 1:** Opportunity validation, Target User / Persona, Business Outcome.
   - **Tuần 5:** User Acceptance Testing (UAT), Product feedback and iteration.
   - **Tuần 6:** Product Outcome vs. Product Output, Value Measurement.
3. **File `.md` BẮT BUỘC phải đọc:**

| File `.md` | Mục cần xem | Đọc để nắm gì |
| :--- | :--- | :--- |
| [a3-test-guide.md](docs/evidence/prototype-tests/a3-test-guide.md) | Toàn bộ | Quy trình test 5 giây con số "Hôm nay còn được tiêu" với 5 SV |
| [uat-report-template.md](docs/evidence/trial/uat-report-template.md) | Toàn bộ | Biểu mẫu ghi kết quả A3 và UAT/A4 ẩn danh (`UAT-01..05`) |
| [US19-trial-info.md](docs/requirements/US19-trial-info.md) | Toàn bộ | Màn hình Thông tin dùng thử giúp đo A4 mà không lộ số tiền |
| [05-vision.md](docs/discovery/05-vision.md) | Mục 3 | Ngưỡng đạt của 4 giả định A1–A4 |
| [00-research-log.md](docs/discovery/00-research-log.md) | Mục 2, 3 | Bảng kết quả S4 (A3), S5 (A4) và nhận định N1–N5 |

4. **Thẻ Trello hiện tại của bạn:** [#48](https://trello.com/c/U9czsrp7) (`[Kiệt] Chạy test 5 giây A3 & dùng thử UAT/A4 (>= 5 SV) trên APK cuối`) — nhớ tự commit kết quả A3/A4 và xác nhận cá nhân vào [team-retrospective.md](docs/present/team-retrospective.md) & [final-report.md](docs/present/final-report.md).
5. **Câu hỏi giảng viên hay hỏi vai trò của bạn:**
   - *Nhóm đo giả định A3 (dễ hiểu trong 5 giây) và A4 (duy trì ghi chép 7 ngày) bằng cách nào?* -> Dựa trên [a3-test-guide.md](docs/evidence/prototype-tests/a3-test-guide.md), [US19-trial-info.md](docs/requirements/US19-trial-info.md) và [uat-report-template.md](docs/evidence/trial/uat-report-template.md).
   - *Làm sao thu bằng chứng dùng thử mà không xâm phạm quyền riêng tư số tiền của bạn bè?* -> Giải thích cơ chế màn hình `TrialInfoScreen` (`US19`) chỉ đếm số ngày có ghi chép, ẩn toàn bộ số tiền.

---

### 3.5 Lê Thị Nhật Vy (`23IT.EB123`) – Dev – UI/UX

1. **Vai trò của bạn:** Chủ trì **Design System, file Figma (161 khung, 18 luồng Prototype)**, kiểm soát sự đồng bộ giữa thiết kế với code (Dark Mode, Modern Fintech) và chịu trách nhiệm hoàn thiện **12 slide Canva** báo cáo cuối kỳ.
2. **Tuần & chủ đề lý thuyết cần học kỹ:**
   - **Tuần 2:** UI/UX Prototype, User Journey Mapping, Design System (Token sáng/tối, chuẩn WCAG AA).
   - **Tuần 3–5:** Code/UI review standards, Defect management (đối chiếu Figma với app thật).
   - **Tuần 6:** Product Demo Storytelling và trình bày Final Presentation.
3. **File `.md` BẮT BUỘC phải đọc:**

| File `.md` | Mục cần xem | Đọc để nắm gì |
| :--- | :--- | :--- |
| [docs/design/README.md](docs/design/README.md) | Toàn bộ | Tổng quan file Figma `Ví Khéo`, 161 khung và 18 luồng prototype P1–P18 |
| [screen-inventory.md](docs/design/screen-inventory.md) | Mục 1–4 | Danh mục toàn bộ màn hình phủ 3 lớp R1/R2/R3 |
| [figma-gap-report.md](docs/design/figma-gap-report.md) | Toàn bộ | Các điểm lệch Figma – đặc tả – code đã chốt (D1–D8, A1–A21) |
| [.agents/skills/design-system/SKILL.md](.agents/skills/design-system/SKILL.md) | Mục 4.2, 4.3 | Bộ token màu sáng/tối, cỡ chữ, khoảng cách và danh sách component |
| [defect-log.md](docs/present/defect-log.md) | Toàn bộ | 13 lỗi UI (`UI-BUG-01..09` + QA Round 2) đã phát hiện và đóng |
| [final-report.md](docs/present/final-report.md) | Mục 6 | Dàn ý chuẩn 12 slide Canva và vị trí gắn link slide |

4. **Thẻ Trello hiện tại của bạn:** [#49](https://trello.com/c/MRBXQWy5) (`[Vy] Hoàn thiện 12 slide Canva & sửa 2 lỗi lệch số liệu (trang 10, trang 17)`) — lưu ý sửa `n = 30 -> n = 50` ở trang 10 và bổ sung đủ 5 tiêu chí DoD ở trang 17, rồi tự commit xác nhận cá nhân.
5. **Câu hỏi giảng viên hay hỏi vai trò của bạn:**
   - *Design System giúp ích gì khi làm việc cùng AI code giao diện?* -> Giải thích quy tắc `AGENTS.md` mục 7: AI bắt buộc dùng token `colors.*`, `typography.*` trong `design-system` (0 mã màu cứng), hỗ trợ Dark Mode đồng nhất 34 màn hình.
   - *Cặp UI/UX kiểm soát chất lượng giao diện trước khi merge bằng cách nào?* -> Nêu quy trình đối chiếu trong [figma-gap-report.md](docs/design/figma-gap-report.md) và [ui-review-full-app.md](docs/design/ui-review-full-app.md).

---

### 3.6 Phạm Viết Hưng (`23IT.B087`) – Dev – UI/UX

1. **Vai trò của bạn:** Đồng phụ trách **UI/UX (đặc tả 25 màn hình, rà lỗi hiển thị 360px)** và phụ trách hoàn thiện **bằng chứng thị trường (`market/`) + bài báo nghiên cứu thứ cấp (`papers/`)** để bảo vệ căn cứ thiết kế của Ví Khéo.
2. **Tuần & chủ đề lý thuyết cần học kỹ:**
   - **Tuần 1:** Problem observation & phân tích đối thủ cạnh tranh (Money Lover, Sổ Thu Chi MISA).
   - **Tuần 2:** Đặc tả màn hình (`screen-spec`), Value Proposition và User Journey.
   - **Tuần 5:** Functional & non-functional UI testing (360px, tương phản, luồng người dùng), Defect management.
3. **File `.md` BẮT BUỘC phải đọc:**

| File `.md` | Mục cần xem | Đọc để nắm gì |
| :--- | :--- | :--- |
| [04-market.md](docs/discovery/04-market.md) | Toàn bộ | So sánh Money Lover, MISA, ghi tay và 4 khác biệt của Ví Khéo |
| [docs/evidence/README.md](docs/evidence/README.md) | Bảng `market/`, `papers/` | Những ảnh chụp thị trường và PDF/link bài báo cần bổ sung |
| [ui-review-full-app.md](docs/design/ui-review-full-app.md) | Toàn bộ | Kết quả rà soát toàn bộ màn hình ở kích thước 360px và 9 lỗi UI-BUG |
| [docs/design/screens/HomeScreen.md](docs/design/screens/HomeScreen.md) & [AddExpenseScreen.md](docs/design/screens/AddExpenseScreen.md) | Toàn bộ | Mẫu đặc tả màn hình lõi (`<= 3` thao tác, trạng thái rỗng/lỗi) |
| [defect-log.md](docs/present/defect-log.md) | Mục 1 | Danh sách lỗi UI đã khắc phục và bằng chứng kiểm chứng |

4. **Thẻ Trello hiện tại của bạn:** [#50](https://trello.com/c/PCh1vmF5) (`[Hưng] Bổ sung bằng chứng thị trường (market/), bài báo (papers/) & soát UI APK cuối`) — nhớ tự commit phần bằng chứng và xác nhận cá nhân vào [team-retrospective.md](docs/present/team-retrospective.md) & [final-report.md](docs/present/final-report.md).
5. **Câu hỏi giảng viên hay hỏi vai trò của bạn:**
   - *Ví Khéo khác gì Money Lover hay Sổ Thu Chi MISA để sinh viên không bỏ app nữa?* -> Trả lời dựa trên bảng so sánh ở [04-market.md](docs/discovery/04-market.md): ghi `< 5s`, 1 con số hạn mức ngày, 6 danh mục sinh viên, offline không quảng cáo.
   - *Vì sao phải viết đặc tả `.md` cho 25 màn hình khi đã có Figma?* -> Giải thích: AI agent đọc trực tiếp đặc tả chữ, trạng thái rỗng/lỗi và mã `EC/ERR` từ `.md` chính xác hơn chỉ nhìn ảnh Figma (`AGENTS.md` quy tắc 6).

---

### 3.7 Lê Thị Phát (`23IT.B163`) – Dev – Giao diện (FE)

1. **Vai trò của bạn:** Lập trình **giao diện React Native / Expo (34 màn hình)**, tham gia quyết định kiến trúc (`ADR-01`, `ADR-03`, `ADR-04`) và phụ trách chính **kiểm thử trên điện thoại Android thật** (tốc độ ghi `< 5 giây`, chạy trọn 10 bước demo).
2. **Tuần & chủ đề lý thuyết cần học kỹ:**
   - **Tuần 2–3:** Solution Architecture (Expo SDK 58, Expo Router), Frontend development workflow.
   - **Tuần 4:** Tích hợp Frontend với Backend cục bộ (`storage` Promise), điều hướng màn hình.
   - **Tuần 5:** Non-functional testing trên thiết bị thật (độ trễ thao tác, thông báo nhắc 21:00), Product Usage Guide.
3. **File `.md` BẮT BUỘC phải đọc:**

| File `.md` | Mục cần xem | Đọc để nắm gì |
| :--- | :--- | :--- |
| [ADR-01-app-platform.md](docs/architecture/ADR-01-app-platform.md) & [ADR-04-reminder-notifications.md](docs/architecture/ADR-04-reminder-notifications.md) | Toàn bộ | Lý do chọn React Native (Expo) chỉ Android và cơ chế lịch nhắc cuộn 7 ngày |
| [.agents/skills/frontend-ui/SKILL.md](.agents/skills/frontend-ui/SKILL.md) | Toàn bộ | Quy trình code màn hình từ PRD, chống bấm đúp, focus sẵn bàn phím số |
| [test-execution-report.md](docs/present/test-execution-report.md) | Mục 3, 4 | Các chỉ số cần đo thực tế trên điện thoại Android thật |
| [user-guide.md](docs/present/user-guide.md) | Toàn bộ | Hướng dẫn sử dụng toàn app cho người dùng cuối |
| [demo-script.md](docs/present/demo-script.md) | Mục 1, 2 | 10 bước thao tác demo trên điện thoại thật trong 7 phút |

4. **Thẻ Trello hiện tại của bạn:** [#44](https://trello.com/c/N60fkqk2) (`[Phát] Test APK cuối trên Android thật, đo tốc độ < 5s & chạy thử 10 bước demo`) — nhớ tự commit kết quả đo vào [test-execution-report.md](docs/present/test-execution-report.md) và xác nhận cá nhân.
5. **Câu hỏi giảng viên hay hỏi vai trò của bạn:**
   - *Làm thế nào để đảm bảo thao tác ghi một khoản chi dưới 5 giây (`<= 3` chạm)?* -> Giải thích luồng `US01` (nút nổi `+ Ghi khoản chi` -> focus sẵn `NumericKeypad` có phím `000` -> mặc định danh mục `Ăn uống` -> bấm `Lưu`).
   - *Nhắc ghi chép 21:00 hoạt động thế nào khi app hoàn toàn offline?* -> Giải thích cơ chế lịch cuộn 7 ngày (`expo-notifications`) và bỏ qua nhắc nếu hôm nay đã ghi trong [ADR-04-reminder-notifications.md](docs/architecture/ADR-04-reminder-notifications.md).

---

### 3.8 Nguyễn Đức Minh Nghĩa (`23IT.B138`) – Dev – Giao diện (FE)

1. **Vai trò của bạn:** Xây dựng hệ thống **55 component dùng chung** (`src/components/`), nâng cấp giao diện **Modern Fintech & Dark Mode**, sửa các lỗi UI (`UI-BUG-01..09`) và kiểm thử hiển thị trên máy Android màn hình nhỏ (~360px).
2. **Tuần & chủ đề lý thuyết cần học kỹ:**
   - **Tuần 3:** Component hóa UI, coding standards (không hardcode màu/font, dùng 100% theme token).
   - **Tuần 4:** Tích hợp biểu đồ tương tác (`DonutChart`, `SpendingTrendChart`, `AllocationBar`), hỗ trợ giao diện Sáng/Tối.
   - **Tuần 5:** Compatibility & Accessibility testing (360px, tương phản WCAG AA), Defect management.
3. **File `.md` BẮT BUỘC phải đọc:**

| File `.md` | Mục cần xem | Đọc để nắm gì |
| :--- | :--- | :--- |
| [technical-design.md](docs/architecture/technical-design.md) | Mục 1, 2 | Cấu trúc `src/theme/`, `src/components/`, `src/screens/` |
| [US26-preferences-dark-mode.md](docs/requirements/US26-preferences-dark-mode.md) | Toàn bộ | Yêu cầu chế độ Dark Mode (`SYSTEM`/`LIGHT`/`DARK`) và `MONTHLY_ONLY` |
| [SPEC-UI-BUGS-PRE-DEMO.md](docs/specs/SPEC-UI-BUGS-PRE-DEMO.md) | Toàn bộ | 9 lỗi UI đã sửa trước demo (tab icon, bỏ 25 chỗ `fontWeight` cứng, 360px) |
| [defect-log.md](docs/present/defect-log.md) | Toàn bộ | Cách khắc phục và kiểm chứng 13 lỗi giao diện |
| [test-execution-report.md](docs/present/test-execution-report.md) | Mục 4 | Bảng kiểm thử phi chức năng (360px, Dark Mode) |

4. **Thẻ Trello hiện tại của bạn:** [#45](https://trello.com/c/8MVuHoOK) (`[Nghĩa] Kiểm thử máy Android nhỏ (360px), Dark Mode & chụp bộ ảnh thật cho slide`) — nhớ gửi ảnh cho Vy chèn slide và tự commit xác nhận cá nhân.
5. **Câu hỏi giảng viên hay hỏi vai trò của bạn:**
   - *Làm sao đổi toàn bộ 34 màn hình sang Dark Mode và phong cách Modern Fintech mà không vỡ giao diện?* -> Giải thích kiến trúc `src/theme/` lấy token từ `design-system` và kiểm thử hồi quy bằng JSDOM (`us26-screen-qa-test.jsx`, `ui-redesign-qa-test.ts`).
   - *Khi màn hình Android nhỏ (360px) hiển thị số tiền lớn (>= 10 triệu đồng), nhóm xử lý tràn chữ thế nào?* -> Nêu cách sửa `UI-BUG-04` trong [defect-log.md](docs/present/defect-log.md).

---

### 3.9 Nguyễn Thị Bình Minh (`23IT.B133`) – Dev – Dữ liệu (BE)

1. **Vai trò của bạn:** Chủ trì **mô hình dữ liệu (32 thực thể, 130 BR, 27 EC)**, công thức cốt lõi **"Hôm nay còn được tiêu"** (`budget-logic`), viết unit test theo TDD và kiểm chứng độ chính xác của toàn bộ dữ liệu số trong app.
2. **Tuần & chủ đề lý thuyết cần học kỹ:**
   - **Tuần 2:** Requirement & Data Analysis (Entity, Business Rules, Edge Cases, Read/Write Matrix).
   - **Tuần 3:** Database & local storage foundation (hợp đồng async Promise, làm tròn số nguyên VND).
   - **Tuần 4:** Test-Driven Development (TDD), Test Cases / Test Data (TC1–TC17), Unit & Integration Testing.
3. **File `.md` BẮT BUỘC phải đọc:**

| File `.md` | Mục cần xem | Đọc để nắm gì |
| :--- | :--- | :--- |
| [data-analysis.md](docs/requirements/data-analysis.md) | Mục 4, 8, 10, 11, 12, 14 | 32 thực thể, công thức 10.2, BR-01..130, ma trận đọc/ghi, mã lỗi & trường hợp biên |
| [.agents/skills/budget-logic/SKILL.md](.agents/skills/budget-logic/SKILL.md) | Mục 4.1–4.4 | Quy tắc lưu trữ, công thức hạn mức ngày, 5 trạng thái màu và 17 test case (TC1–TC17) |
| [US03-daily-allowance.md](docs/requirements/US03-daily-allowance.md) & [US09b-reserve-fixed-costs.md](docs/requirements/US09b-reserve-fixed-costs.md) | Toàn bộ | Logic tính hạn mức ngày và trừ sẵn khoản cố định (tiền trọ/điện nước) |
| [test-execution-report.md](docs/present/test-execution-report.md) | Mục 2, 3 | Phân bổ 91 test suites / 1.942 tests (`budget-logic`, `sql.js`, JSDOM) |
| [demo-script.md](docs/present/demo-script.md) | Mục 1, 3 | Bộ số mẫu demo (`3.000.000đ`) và câu Q&A dành riêng cho BE Lead |

4. **Thẻ Trello hiện tại của bạn:** [#46](https://trello.com/c/M2lEvEzU) (`[Bình Minh] Kiểm chứng dữ liệu mẫu demo, chạy test cuối & chuẩn bị Q&A logic`) — nhớ tự commit xác nhận cá nhân vào [team-retrospective.md](docs/present/team-retrospective.md) & [final-report.md](docs/present/final-report.md).
5. **Câu hỏi giảng viên hay hỏi vai trò của bạn:**
   - *Công thức tính "Hôm nay còn được tiêu" xử lý thế nào nếu hôm qua chi lố hoặc có tiền trọ cố định?* -> Xem câu trả lời chuẩn ở [demo-script.md](docs/present/demo-script.md) mục 3 (tính động từ Quỹ còn lại đầu ngày chia số ngày còn lại — `BR-06`, trừ sẵn khoản cố định `US09b`, 5 trạng thái màu, qua đủ `TC1–TC17`).
   - *Vì sao không lưu cứng số dư hạn mức ngày trong database?* -> Tránh sai lệch khi người dùng sửa/xoá giao dịch quá khứ (`US06`, `US22a`) hoặc đổi ngân sách giữa tháng (`US02`).

---

### 3.10 Nguyễn Diên Tiến (`23CE079`) – Dev – Dữ liệu & Điều phối AI

1. **Vai trò của bạn:** Kiến trúc sư **CSDL SQLite (`v1 -> v13`)**, người xây dựng và vận hành **bộ 24 AI Skills** (`sync-skills.sh`), điều phối tích hợp đa tác nhân (Claude Code / Codex / Antigravity) và **đóng gói phát hành APK cuối** (`eas build`).
2. **Tuần & chủ đề lý thuyết cần học kỹ:**
   - **Tuần 2:** Solution Architecture & Database Design (`ADR-01..06`, thiết kế kỹ thuật).
   - **Tuần 3–4:** AI-assisted coding workflow, SQLite Migrations giữ dữ liệu cũ, Security (SHA-256 backup checksum, giữ khoá ký EAS).
   - **Tuần 5–6:** CI/CD (`ci.yml`), Deployment (`eas build` APK), Complete SDLC & AI Skills Kit.
3. **File `.md` BẮT BUỘC phải đọc:**

| File `.md` | Mục cần xem | Đọc để nắm gì |
| :--- | :--- | :--- |
| [ADR-02-local-storage.md](docs/architecture/ADR-02-local-storage.md), [ADR-03-trial-distribution.md](docs/architecture/ADR-03-trial-distribution.md), [ADR-06-r3-cloud-sync-framework.md](docs/architecture/ADR-06-r3-cloud-sync-framework.md) | Toàn bộ | Quyết định SQLite cục bộ, phát hành APK dùng chung 1 khoá ký EAS và định hướng R3 |
| [technical-design.md](docs/architecture/technical-design.md) | Toàn bộ | Ngăn xếp công nghệ, lược đồ SQLite v1–v13, lệnh chạy/test/build |
| [AGENTS.md](AGENTS.md) & [docs/skill-standard.md](docs/skill-standard.md) | Toàn bộ | 14 quy tắc bắt buộc của AI agent và chuẩn 8 mục cho 24 skill |
| [skill-usage-map.md](docs/present/skill-usage-map.md) | Toàn bộ | Truy vết 24 skill -> 4 vai trò -> file đầu ra -> 32 PRs |
| [RELEASE_NOTES.md](RELEASE_NOTES.md) | Toàn bộ | Bản phát hành `1.0.0` (R1 + R2), migration v1–v13 và giới hạn đã biết |

4. **Thẻ Trello hiện tại của bạn:** [#43](https://trello.com/c/2B3LGpuV) (`[Tiến] Đóng gói APK cuối (EAS Build) & kiểm thử cài đè SQLite v1-v13`) — **đã ở cột `Done`**; lưu ý dán link APK cuối vào [RELEASE_NOTES.md](RELEASE_NOTES.md) và [00-master-plan.md](docs/plans/00-master-plan.md) và tự commit xác nhận cá nhân vào [team-retrospective.md](docs/present/team-retrospective.md) & [final-report.md](docs/present/final-report.md).
5. **Câu hỏi giảng viên hay hỏi vai trò của bạn:**
   - *Làm sao cài đè bản APK mới (khi lên R2 / SQLite v13) mà người dùng thử không bị mất dữ liệu?* -> Giải thích 2 điều kiện trong [00-master-plan.md](docs/plans/00-master-plan.md) rủi ro R6: dùng cùng một khoá ký EAS (`ADR-03`) và viết migration `PRAGMA user_version` an toàn theo từng bước `v1 -> v13`.
   - *Tại sao cần giữ đồng bộ `.agents/skills/` và `.claude/skills/` qua `scripts/sync-skills.sh`?* -> Để Codex, Antigravity và Claude Code đọc cùng một nguồn chân lý duy nhất và tự động kiểm tra lỗi cấu trúc trên CI.

---

## 4. Bộ 6 file `.md` cốt lõi cả 10 thành viên cùng đọc lướt (30 phút trước bảo vệ)

Dù thuộc vai trò nào, mỗi thành viên cần đọc qua 6 file sau để trả lời đồng nhất với giảng viên:

| # | File cần đọc lướt | Thời gian | Phải nhớ điều gì |
| :-: | :--- | :-: | :--- |
| 1 | [README.md](README.md) | 4 phút | Sản phẩm trong 1 câu, cấu trúc 5 giai đoạn, 24 AI Skills |
| 2 | [01-project-intake.md](docs/discovery/01-project-intake.md) | 4 phút | Cơ cấu 10 thành viên (PO, SM, 4 cặp Dev) và phạm vi MVP / Ngoài phạm vi |
| 3 | [00-research-log.md](docs/discovery/00-research-log.md) | 5 phút | Số liệu gốc: khảo sát `n = 50` (68% hết tiền, 76% không ghi, 58% bỏ app, 82% muốn ghi `< 10s`); T1 `n = 4.140`, T4 `n = 1.131` |
| 4 | [final-report.md](docs/present/final-report.md) | 7 phút | Tổng kết 5 giai đoạn, bảng Outcome vs Output (A1–A4) và 12 slide Canva |
| 5 | [demo-script.md](docs/present/demo-script.md) | 5 phút | Kịch bản 10 bước demo 7 phút trên máy thật và 4 câu Q&A mẫu |
| 6 | [team-retrospective.md](docs/present/team-retrospective.md) | 5 phút | Bài học Keep / Stop / Start và việc tự xác nhận đóng góp của cả 10 thành viên |

### Bộ con số thống nhất toàn nhóm (không nói lệch nhau khi bảo vệ)

- **Người dùng & Nghiên cứu:** Khảo sát `n = 50` sinh viên (`34/50 = 68%` từng hết tiền trước cuối tháng; `38/50 = 76%` không ghi chép hằng ngày; `29/50 = 58%` từng tải app rồi bỏ; `41/50 = 82%` muốn ghi dưới `10 giây`). Nghiên cứu thứ cấp: `T1` (`4.140` SV, điểm KT tài chính `3,63/8`, câu lập kế hoạch đúng `26,6%`), `T4` (`1.131` SV).
- **Thiết kế:** `161` khung Figma (`M0–M17`), `18` luồng Prototype (`P1–P18`), `25` đặc tả màn hình `.md`, Token sáng/tối chuẩn WCAG AA.
- **Kỹ thuật & Sản phẩm:** `28/28` User Story R1 + R2 (`94` Story Point, PR #7–#32 + `US27` + `UI Redesign`), SQLite `v1 -> v13`, `91` test suites / `1.942` tests PASS, `0` lỗi TypeScript, `13/13` lỗi UI/QA đã đóng, `24` AI Skills tái sử dụng.
- **Giới hạn phạm vi MVP (chỉ nói đúng sự thật):** Chỉ hỗ trợ Android, 100% offline, không liên kết ngân hàng, không OCR/AI quét hoá đơn, không đăng nhập/đồng bộ đám mây (lớp R3 đang dừng ở khung `ADR-06`).
