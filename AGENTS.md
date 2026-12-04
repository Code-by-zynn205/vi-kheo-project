# Hướng dẫn cho AI Agent – Dự án Ví Khéo

File này là hướng dẫn chung cho mọi AI agent của nhóm (tổng cộng **24 skill** trong `.agents/skills/`: 9 skill của nhóm · 11 skill superpowers khi code · 4 skill hỗ trợ & cách làm việc):

| Agent | Đọc hướng dẫn từ | Đọc skill từ |
| :--- | :--- | :--- |
| Codex | `AGENTS.md` | `.agents/skills/` |
| Antigravity | `AGENTS.md` | `.agents/skills/` |
| Claude Code | `CLAUDE.md` (trỏ về file này) | `.claude/skills/` (bản sao sinh tự động) |

## 1. Dự án

**Ví Khéo** – app quản lý chi tiêu tối giản cho sinh viên: ghi một khoản chi trong dưới 5 giây, luôn biết "Hôm nay còn được tiêu bao nhiêu". Môn Quản lý dự án Agile/Scrum, nhóm Messi 10 người, MVP trước 13/12/2026.

- Vấn đề, persona, Backlog, tiêu chí chấp nhận: `docs/discovery/02`, `03`, `06`
- Lộ trình, Definition of Done: `docs/discovery/07-roadmap.md`
- Nguồn của mọi con số: `docs/discovery/00-research-log.md`

## 2. Năm giai đoạn và 9 skill của nhóm

Dự án đi theo 5 giai đoạn trong bảng đánh giá của giảng viên cùng quy trình Scrum xuyên suốt. Mỗi giai đoạn có skill của nhóm và **file đầu ra cố định**. Giai đoạn sau chỉ bắt đầu khi giai đoạn trước có đầu ra (xem quy tắc 1).

| # | Giai đoạn | Skill của nhóm (9 skill) | Skill hỗ trợ / superpowers | Đầu ra (file .md) |
| :-: | :--- | :--- | :--- | :--- |
| 1 | Research & Discovery | `user-research`, `product-discovery` | — | `docs/discovery/`, `docs/evidence/` |
| 2 | Design System & Prototype | `design-system` | `ui-ux-pro-max` | `docs/design/screen-inventory.md`, `figma-plan.md`, `figma-gap-report.md`, frame Figma + `docs/design/screens/<ScreenName>.md`, prototype Figma hoặc `docs/design/prototype/*.html` |
| 3 | Product Requirements (phân tích dữ liệu, PRD, User Story) | `product-requirements` | — | `docs/requirements/data-analysis.md` (nguồn để tách và viết User Story), `po-decision-proposals.md`, `docs/requirements/USxx-<english-slug>.md` |
| 4 | Vibe Code | `tech-decision` (một lần, trước US đầu tiên), `frontend-ui`, `budget-logic` | 11 skill superpowers (mục 3.1) | `docs/architecture/ADR-xx-*.md`, `docs/architecture/technical-design.md`, `docs/plans/specs/…-design.md`, `docs/plans/…md`, code trong `src/` |
| 5 | Present full product | `demo-present` | — | `docs/present/` (gồm `skill-usage-map.md`) |
| — | Xuyên suốt mỗi Sprint | `scrum-sprint` | 3 skill cách làm việc (mục 3.2) | `docs/plans/00-master-plan.md` (Sprint chia theo User Story), `docs/sprints/sprint-N-*.md` |

Mỗi skill của nhóm có thư mục `templates/` chứa mẫu file đầu ra. **AI phải tạo file từ mẫu, không tự nghĩ ra định dạng.**

**Truy vết skill** (để trả lời "việc này dùng skill nào"):

- Dòng trạng thái của mọi file đầu ra ghi `**Skill:** <tên skill> (mục <x>)` – mẫu đã có sẵn. `bash scripts/sync-skills.sh --check` báo lỗi nếu thiếu.
- Thân commit ghi một dòng `Skill: <tên skill>[, <tên skill>]` (xem `CONTRIBUTING.md`).
- Bản đồ skill -> file -> commit: `docs/present/skill-usage-map.md`.

## 3. Skill superpowers & skill hỗ trợ, cách làm việc (15 skill bên thứ ba)

Đầu mỗi phiên, đọc skill `using-superpowers`. Ghi `superpowers:<tên>` nghĩa là skill `<tên>` trong thư mục skill ở trên.

**Mỗi prompt:** quét danh sách 24 skill, mở đầu câu trả lời bằng một dòng `Skill: <tên> – <vì sao>` (hoặc `Skill: không cần – <vì sao>`), rồi nạp skill đó trước khi làm. Người dùng chỉ cần nói việc + đối tượng ("viết ADR nền tảng app", "viết PRD US01"); chọn skill, đọc đầu vào, kiểm cổng giai đoạn là việc của AI. Claude Code được nhắc tự động bằng hook `UserPromptSubmit` trong `.claude/settings.json` (`scripts/hooks/skill-check-reminder.sh`).

### 3.1 Mười một (11) skill superpowers khi code

| Khi | Skill |
| :--- | :--- |
| Đầu mỗi phiên làm việc | `using-superpowers` |
| Bắt đầu code: chọn story nào | Dòng đầu tiên chưa `Done` trong `docs/plans/00-master-plan.md` mục 2a (hàng đợi code) – kiểm cổng trước, thiếu thì dừng |
| Bắt đầu code một User Story đã có PRD | `brainstorming` -> `writing-plans` |
| Làm theo plan | `executing-plans` |
| Viết code tính tiền, logic, lưu trữ | `test-driven-development` |
| Gặp lỗi, test fail | `systematic-debugging` |
| Trước khi báo "xong" | `verification-before-completion` |
| Trước khi mở / khi nhận review Pull Request | `requesting-code-review` / `receiving-code-review` |
| Xong nhánh | `finishing-a-development-branch` |
| Viết hoặc sửa skill của nhóm | `writing-skills` |

### 3.2 Bốn (4) skill hỗ trợ & cách làm việc (nguồn: `third_party/README.md`)

| Khi | Skill |
| :--- | :--- |
| Tra cứu quy tắc UX, accessibility, bố cục mobile tài chính (chỉ gợi ý, không ghi đè token) | `ui-ux-pro-max` |
| Yêu cầu dài, nhiều ý, mơ hồ hoặc gõ vội | `restate-intent` – nhắc lại, chờ xác nhận rồi mới làm |
| Cần biết một User Story / màn hình đang ở đâu, đụng dữ liệu và file nào | `feature-map` |
| Trước khi báo "xong", commit, mở PR | `verify-change` (cụ thể hoá `verification-before-completion` cho Ví Khéo) |

Thứ tự ưu tiên: **file này** -> **9 skill của nhóm** (làm cái gì: nội dung, màu, công thức, AC) -> **11 skill superpowers & 3 skill cách làm việc** (làm thế nào) -> **skill hỗ trợ** (`ui-ux-pro-max` chỉ để gợi ý, không ghi đè `design-system`).

### Vị trí file và phần đầu plan (ghi đè mặc định của superpowers)

- Spec của `brainstorming`: `docs/plans/specs/YYYY-MM-DD-USxx-<english-slug>-design.md`
- Plan của `writing-plans`: `docs/plans/YYYY-MM-DD-USxx-<english-slug>.md`
- Phần đầu plan, ngay sau dòng `**Spec:**`, thêm 2 dòng bắt buộc:

```markdown
**PRD:** docs/requirements/USxx-<english-slug>.md
**Skill nhóm áp dụng:** <tên skill> (mục <số>), <tên skill> (mục <số>)
```

- Mỗi task trong plan ghi skill nó dựa vào, ví dụ `### Task 2: Hàm tính hạn mức ngày [budget-logic §5, §7]`.
- Mục **Global Constraints** của plan phải chép nguyên văn mục "Khi viết plan" của từng skill nhóm được áp dụng, luôn gồm `tech-decision`.
- **Tech Stack**, đường dẫn file và lệnh kiểm tra của plan lấy từ `docs/architecture/technical-design.md`.

## 4. Quy tắc bắt buộc

### Nội dung và số liệu

1. **Đi đúng thứ tự giai đoạn.** Không viết code cho User Story chưa có PRD được PO duyệt (`docs/requirements/USxx-*.md`, trạng thái `Đã duyệt`). Không viết PRD cho màn hình chưa có đặc tả trong `docs/design/screens/`. Không viết plan code khi chưa có ADR nền tảng `Đã chấp nhận` và `docs/architecture/technical-design.md`.
2. **Không bịa số liệu, trích dẫn.** Con số phải có trong `00-research-log.md`, gắn nhãn `[SƠ CẤP]` / `[THỨ CẤP]` / `[NHẬN ĐỊNH]`. Chưa có dữ liệu thì ghi `Cần bổ sung`.
3. **Giữ phạm vi MVP.** Không thêm liên kết ngân hàng, OCR/AI, đầu tư, đăng nhập. Tính năng mới phải có User Story do PO duyệt.
4. **Tên file, thư mục, nhánh luôn bằng tiếng Anh**, không dấu: chữ thường nối `-` (`US01-add-expense.md`, `ADR-01-app-platform.md`, `00-master-plan.md`); màn hình và component dùng PascalCase (`HomeScreen.md`). **Nội dung tài liệu và giao diện viết tiếng Việt có dấu.** Trạng thái ghi bằng chữ (`Xong` / `Đang làm` / `Chưa làm` / `Cần bổ sung`), không dùng emoji. Không dùng LaTeX – dùng `>=`, `->`.
5. **Tiền là số nguyên VND**, hiển thị `35.000đ`. Công thức và test case theo `budget-logic`.
6. **Thiết kế trên Figma, nhưng repo vẫn là nguồn cho AI.** Bố cục, hình ảnh: frame Figma. Token: `design-system` mục 4.2 (Variables Figma chép đúng giá trị). Chữ hiển thị, trạng thái, thao tác: đặc tả `docs/design/screens/<ScreenName>.md`, có link frame Figma. Figma và đặc tả lệch nhau -> báo cặp UI/UX, không tự chọn. AI chỉ đọc Figma; không sửa file Figma nếu không được yêu cầu rõ.

### Giao diện

7. **Chỉ dùng token của `design-system`.** Không viết cứng màu, cỡ chữ, font, độ đậm trong màn hình. Gợi ý từ `ui-ux-pro-max` muốn dùng thì phải sửa `design-system` trước (qua Pull Request, cặp UI/UX duyệt).

### Code và Git

8. **Definition of Done:** đạt mọi AC trong PRD · chạy trên điện thoại thật · đúng design system · review qua Pull Request (phần tính tiền có unit test) · thẻ Trello sang Done.
9. **Không commit thẳng vào `main`.** Nhánh `feature/USxx-<english-slug>`, `docs/<topic>`, `fix/<english-slug>`. Commit `<loại>(<phạm vi>): <mô tả>` (xem `CONTRIBUTING.md`).
10. **Pull Request ghi rõ:** User Story, link PRD và plan, AI agent đã dùng (Codex / Antigravity / Claude Code), skill đã dùng, ảnh chụp trên điện thoại thật nếu là giao diện.
11. **Người commit chịu trách nhiệm** đọc lại và chạy thử mọi dòng code, mọi con số AI sinh ra. Không dán code chưa chạy.

### An toàn

12. **Không đưa dữ liệu cá nhân** của người được khảo sát/phỏng vấn lên repo (họ tên, SĐT, MSSV).
13. **Không commit khoá API, token, mật khẩu**, file build, `node_modules`.
14. **Không cài skill, thư viện, script từ nguồn chưa duyệt.** Skill bên ngoài phải ghi nguồn, phiên bản, giấy phép trong `third_party/README.md`.

## 5. Sửa skill

- **Nguồn gốc duy nhất:** `.agents/skills/<tên>/`. Không sửa tay `.claude/skills/`.
- Sau khi sửa, chạy `bash scripts/sync-skills.sh` (Git Bash) – script kiểm tra cấu trúc rồi chép sang `.claude/skills/`. Commit cả 2 thư mục.
- Skill của nhóm phải đủ các mục theo `docs/skill-standard.md`.
- Sửa skill bên ngoài (superpowers, `ui-ux-pro-max`, 3 skill cách làm việc): ghi lại thay đổi ở `third_party/README.md`.
