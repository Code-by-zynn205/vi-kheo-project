# Báo cáo tổng kết – Ví Khéo

> **Giai đoạn:** 5 – Present full product · **Skill:** demo-present (mục 4) · **Trạng thái:** Hoàn thành phần tổng hợp dự án & kỹ thuật (chờ nhóm điền số liệu dùng thử thật A3/A4 & bằng chứng cá nhân còn thiếu) · **Phụ trách:** Trần Ninh Nhật Tân (SM), Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

## 1. Sản phẩm trong một câu

**Ví Khéo** là ứng dụng quản lý chi tiêu tối giản trên Android dành cho sinh viên: ghi một khoản chi trong **<= 3 thao tác (< 5 giây)**, luôn hiển thị rõ một con số duy nhất **"Hôm nay còn được tiêu bao nhiêu"**, hoạt động 100% offline, không quảng cáo và không cần đăng nhập.

## 2. Kết quả theo 5 giai đoạn (SDLC)

| Giai đoạn | Đầu ra chính | Bằng chứng trong repo | Trạng thái |
| :--- | :--- | :--- | :--- |
| 1 – Research & Discovery | Opportunity Backlog (4 vấn đề), Problem Statement, 2 Persona, so sánh 3 đối thủ, Vision Board & Opportunity Canvas, khảo sát S1 (`n = 50`), nghiên cứu thứ cấp T1 (`n = 4.140`), T4 (`n = 1.131`) | `docs/discovery/00–07`, `docs/evidence/` | Xong phần khung & khảo sát tổng hợp; **Cần bổ sung** file gốc `responses.csv`, biên bản `PV-xx` |
| 2 – Design System & Prototype | Hệ thống Token sáng/tối WCAG AA, 161 khung Figma + 18 luồng prototype, 25 đặc tả màn hình, báo cáo đối chiếu Figma & review toàn app | `docs/design/`, Figma `Ví Khéo`, `docs/design/prototype/home.html` | **Xong 100%** |
| 3 – Product Requirements | Mô hình 32 thực thể (R1/R2/R3), 130 quy tắc nghiệp vụ (`BR-01..130`), 27 trường hợp biên (`EC-01..27`), chốt Q1–Q20 (trừ Q14 R3) và **28 PRD** (`US01–US27`) | `docs/requirements/` | **Xong 100% R1 + R2** |
| 4 – Vibe Code & Kiểm thử | 6 ADR (`ADR-01..06`), `technical-design.md` (SQLite schema v1–v13), 28 Spec/Plan, 34 màn hình (35 file), 55 component, 29 module logic, 20 module storage, **91 suites / 1.942 tests PASS**, CI workflow | `docs/architecture/`, `docs/plans/`, `docs/specs/`, `src/`, `__tests__/`, `.github/workflows/ci.yml` | **Xong 100% R1 + R2** (vượt mục tiêu MVP ban đầu) |
| 5 – Verify, Release & Present | `RELEASE_NOTES.md`, `user-guide.md`, `test-execution-report.md`, `defect-log.md`, `demo-script.md`, `skill-usage-map.md`, `team-retrospective.md` | `docs/present/`, `RELEASE_NOTES.md` | Đã hoàn tất tài liệu; **Cần bổ sung** link APK cuối & kết quả UAT/A3/A4 |

## 3. Đánh giá giá trị sản phẩm: Outcome vs Output & Giả định

<!-- Số liệu có nhãn nguồn, phải có trong 00-research-log.md. -->

- **Product Output đã bàn giao:** 28/28 User Stories (94 SP — 100% R1 MVP + 100% R2 Offline mở rộng gồm `US27` & gói `UI Redesign Modern Fintech`), 32 Pull Requests đã merge vào `main`, 1.942 automated tests pass (0 fail), 24 AI Skills tái sử dụng cho 4 vai trò PO/BA/Dev/QA.
- **Product Outcome (kiểm chứng giá trị thực tế với sinh viên):**

| Giả định | Ngưỡng đạt (`05-vision.md`) | Kết quả thực tế | Trạng thái |
| :--- | :--- | :--- | :--- |
| **A1** Nhiều SV thật sự hết tiền trước cuối tháng | >= 60% khảo sát xác nhận | **34/50 (68%)** từng hết tiền trước cuối tháng `[SƠ CẤP]` (S1, `00-research-log.md`) | **Đạt** |
| **A2** SV bỏ app vì nhập rườm rà, quảng cáo | Đa số nêu rườm rà / quảng cáo là lý do bỏ app | 29/50 (58%) từng bỏ app `[SƠ CẤP]`; lý do #1 rườm rà (~64%), #2 rối/quảng cáo (~42%) — *2 tỷ lệ đang chờ kiểm lại mẫu số & bổ sung biên bản PV* | **Đang kiểm chứng** |
| **A3** Con số "Hôm nay còn được tiêu" dễ hiểu hơn biểu đồ | >= 4/5 SV hiểu đúng trong 5 giây | `Cần bổ sung` (đã có hướng dẫn `a3-test-guide.md` và biểu mẫu `uat-report-template.md`, chờ chạy thực nghiệm) | **Chưa đo xong** |
| **A4** SV chịu ghi chép hằng ngày khi thao tác < 5 giây | Mục tiêu 20 SV (tối thiểu 5); >= 50% còn ghi ngày thứ 7 | `Cần bổ sung` (đã tích hợp màn đo ẩn danh `US19` `TrialInfoScreen`, chờ gom ảnh chụp dùng thử 7 ngày trên bản APK cuối) | **Chưa đo xong** |

## 4. Ai làm gì (10 thành viên nhóm Messi)

*Lưu ý minh bạch khi báo cáo giảng viên: Trên nhánh `main` của GitHub trước đợt đồng bộ tài liệu cuối kỳ, 182/188 commit không-merge được đẩy qua tài khoản `ttienzy` (đóng vai điều phối sinh code/tích hợp đa agent) và 6 commit từ `Lê Thị Nhật Vy_23ITEB123`. Do đó nhóm cần điền bổ sung bằng chứng công việc ngoài GitHub (link thẻ Trello, biên bản khảo sát, file Figma, ảnh test máy thật) cho từng thành viên trước buổi bảo vệ.*

| Thành viên | MSSV | Vai trò Scrum | Việc chính được phân công & đóng góp | Bằng chứng hiện có / Cần bổ sung |
| :--- | :--- | :--- | :--- | :--- |
| Dương Văn Hoan | 23IT.B061 | Product Owner | Chốt Problem, Vision, MoSCoW, ưu tiên Backlog R1–R2, chốt Q1–Q20 | `docs/discovery/01, 02, 05, 06`, `po-decision-proposals.md` (*Cần bổ sung link thẻ Trello*) |
| Trần Ninh Nhật Tân | 23IT.B196 | Scrum Master | Lập Master Plan, điều phối Sprint 0–8b, tổng hợp Sprint Review, bản đồ Skill | `00-master-plan.md`, `docs/sprints/`, `docs/present/` (*Cần bổ sung link Trello/Retro*) |
| Nguyễn Thị Thương | 23IT.B219 | Dev – Nghiên cứu | Khảo sát Google Form (n = 50), nghiên cứu người dùng, kịch bản test A3/A4 | `00-research-log.md` (*Cần bổ sung `responses.csv`, `PV-xx`, UAT*) |
| Nguyễn Tuấn Kiệt | 23IT.B106 | Dev – Nghiên cứu | Khảo sát Google Form (n = 50), nghiên cứu người dùng, tuyển dùng thử Android | `00-research-log.md` (*Cần bổ sung `responses.csv`, `PV-xx`, UAT*) |
| Lê Thị Nhật Vy | 23IT.EB123 | Dev – UI/UX | Design System, Figma 161 khung, đối chiếu Figma, review giao diện toàn app | 6 commits trên `main`, `figma-gap-report.md`, `ui-review-full-app.md` |
| Phạm Viết Hưng | 23IT.B087 | Dev – UI/UX | Design System, Figma 161 khung, đặc tả 25 màn hình, review giao diện | `docs/design/screens/`, `figma-gap-report.md` (*Cần bổ sung link commit/Trello*) |
| Lê Thị Phát | 23IT.B163 | Dev – Giao diện | Kiến trúc `ADR-01/03/04`, giao diện màn hình React Native / Expo (`US01–US27`) | `docs/architecture/`, `src/screens/` (*Cần bổ sung xác nhận cá nhân*) |
| Nguyễn Đức Minh Nghĩa | 23IT.B138 | Dev – Giao diện | Kiến trúc `ADR-03/04`, component UI dùng chung (`src/components/`), sửa UI bugs | `src/components/`, `docs/design/` (*Cần bổ sung xác nhận cá nhân*) |
| Nguyễn Thị Bình Minh | 23IT.B133 | Dev – Dữ liệu | Mô hình dữ liệu (`data-analysis.md`), công thức `budget-logic`, storage & unit test | `src/logic/`, `src/storage/`, `__tests__/` (*Cần bổ sung xác nhận cá nhân*) |
| Nguyễn Diên Tiến | 23CE079 | Dev – Dữ liệu & Điều phối AI | Bộ 24 AI Skills (`sync-skills.sh`), kiến trúc SQLite v1–v13, điều phối tích hợp R1 + R2 | 182 commits (`ttienzy`) trên `main` trước đồng bộ tài liệu, `.agents/skills/`, `src/`, `__tests__/` |

## 5. Bài học rút ra

1. **Làm chủ AI bằng Skill & Cổng giai đoạn (Quality Gates):** Khi ép AI đi đúng quy trình *Dữ liệu -> Đặc tả -> PRD -> Spec/Plan -> TDD -> Cross-Review*, tỷ lệ lỗi tích hợp giảm mạnh và toàn bộ 1.942 tests giữ xanh qua mọi đợt phát triển.
2. **Không để "Build nặng hơn Validate":** Nhóm triển khai kỹ thuật rất nhanh lên R2 (28 US), nhưng thu thập bằng chứng người dùng thật (phỏng vấn `PV-xx`, test 5s A3, dùng thử 7 ngày A4) bị chậm lại — đây là bài học lớn nhất về tư duy sản phẩm: giá trị cuối cùng phải chứng minh bằng hành vi người dùng thật chứ không chỉ bằng số lượng tính năng.
3. **Kỷ luật Git & Phân công thực tế:** Cần yêu cầu mỗi thành viên tự commit/review PR bằng tài khoản cá nhân ngay từ Sprint 1 thay vì gom qua một tài khoản điều phối, giúp minh bạch đóng góp và tránh điểm nghẽn tích hợp.

## 6. Dàn ý slide Canva (12 slide)

| # | Slide | Nội dung chính | Số liệu / Nguồn |
| :-: | :--- | :--- | :--- |
| 1 | Trang bìa | **Ví Khéo** – Quản lý chi tiêu tối giản cho sinh viên · Nhóm Messi (10 TV) · VKU | `01-project-intake.md` |
| 2 | Vấn đề & Opportunity Backlog | Chọn bài toán O1 từ 4 ứng viên; SV hết tiền cuối tháng vì ngại app ghi chép rườm rà | `02-problem.md` · S1: 68% hết tiền, 76% không ghi, 58% bỏ app `[SƠ CẤP]` |
| 3 | Bằng chứng nghiên cứu & Persona | Kết hợp khảo sát `n = 50` + bài báo T1 (`n = 4.140`) & T4 (`n = 1.131`) -> Persona Minh & Vy | `00-research-log.md`, `03-personas.md` |
| 4 | Thị trường & Định vị | So sánh Money Lover, MISA, ghi tay -> 4 khác biệt cốt lõi (< 5s, 1 con số, 6 danh mục SV, offline no-ads) | `04-market.md` |
| 5 | Vision, HMW & Backlog | 3 câu HMW -> 32 tính năng lọc MoSCoW -> 28 User Story chia 2 lớp R1 (MVP) & R2 (Offline mở rộng) | `05-vision.md`, `06-journey-features.md` |
| 6 | Design System & Prototype | Hệ thống Token sáng/tối WCAG AA, 161 khung Figma, 18 luồng Prototype, 25 đặc tả màn hình | `docs/design/` |
| 7 | Kiến trúc & Quy trình AI SDLC | Expo SDK 58 + SQLite v13 + **24 AI Skills** phân cho 4 vai trò PO/BA/Dev/QA | `technical-design.md`, `skill-usage-map.md` |
| 8 | Chất lượng kỹ thuật & CI/CD | 32 PRs + US27 + UI Redesign, 91 test suites / **1.942 tests PASS**, 0 lỗi TypeScript, 13/13 defects đã đóng | `test-execution-report.md`, `defect-log.md` |
| 9 | Demo trực tiếp sản phẩm | Chạy hành trình Persona Minh trên điện thoại Android thật (hoặc video dự phòng) | `demo-script.md` |
| 10 | Đánh giá giá trị (Outcome vs Output) | Đối chiếu mục tiêu & giả định A1–A4 + phản hồi UAT | `final-report.md` mục 3 (`Cần bổ sung` A3/A4) |
| 11 | Vận hành nhóm & Retrospective | Cơ cấu Scrum 10 người, bài học Git ownership & cân bằng Build–Validate | `team-retrospective.md` |
| 12 | Lộ trình tiếp theo (R3) & Q&A | Định hướng đồng bộ đám mây `ADR-06`, sổ chi tiêu chung & cảm ơn giảng viên | `ADR-06`, `sprint-6-to-11-roadmap.md` |

Link slide Canva: `Cần bổ sung`
