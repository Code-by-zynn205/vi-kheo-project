# Skill bên thứ ba

Skill lấy từ bên ngoài nằm chung trong `.agents/skills/` với 9 skill của nhóm (tổng cộng **24 skill** trong repo: 9 skill nhóm + **15 skill bên thứ ba**). File này ghi nguồn, phiên bản, giấy phép, các skill đã loại bỏ và mọi chỗ nhóm đã sửa. Giấy phép gốc ở `third_party/licenses/`.

## 1. Danh sách 15 skill bên thứ ba đang dùng

| Skill | Nguồn | Phiên bản (commit) | Giấy phép | Ngày đưa vào | Giai đoạn dùng |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 11 skill superpowers (bảng mục 2) | https://github.com/obra/superpowers – Jesse Vincent | 7.0.2 – `22f0b463e7a5e579904dd6211a520321035526f7` | MIT (`superpowers-MIT.txt`) | 14/11/2026 (`writing-skills`: 20/11/2026) | 4 – Vibe Code, sửa skill |
| `ui-ux-pro-max` | https://github.com/nextlevelbuilder/ui-ux-pro-max-skill – Next Level Builder | `2de1134dc4d1cfe112934611ae5803ae17a1bd7e` | MIT (`ui-ux-pro-max-MIT.txt`) | 20/11/2026 | 2 – Design System & Prototype, review giao diện |
| `restate-intent`, `feature-map`, `verify-change` | Dự án CreatorFlow (repo cá nhân) – Nguyễn Diên Tiến (ttienzy), thư mục `.claude/skills/` | `ed063481cda2e5e4bc41b4e8d3c1b823bf61167e` | MIT | 26/11/2026 | Mọi giai đoạn – cách làm việc với AI (mục 2a) |

## 2. Mười một (11) skill superpowers đã chọn

| Nhóm | Skill | Dùng trong dự án khi |
| :--- | :--- | :--- |
| Khởi động | `using-superpowers` | Đầu mỗi phiên |
| Thiết kế & lập kế hoạch | `brainstorming` | Có PRD đã duyệt, bắt đầu code: chốt thiết kế kỹ thuật |
| | `writing-plans` | Chia User Story thành task nhỏ có test |
| Thực thi | `executing-plans` | Làm theo plan trong phiên hiện tại (mặc định duy nhất) |
| Chất lượng | `test-driven-development` | Code tính tiền, logic, lưu trữ: viết test hỏng trước |
| | `systematic-debugging` | Gặp lỗi: tìm nguyên nhân gốc trước khi sửa |
| | `verification-before-completion` | Trước khi báo "xong" |
| Review & merge | `requesting-code-review`, `receiving-code-review` | Mở / nhận review Pull Request |
| | `finishing-a-development-branch` | Xong nhánh |
| Viết skill | `writing-skills` | Viết hoặc sửa skill của nhóm |

## 2a. Ba (3) skill cách làm việc (từ CreatorFlow)

Đưa vào từ 26/11/2026 và giữ lại chính thức ngày 05/12/2026 sau khi dùng thực tế qua Sprint 1–3:

| Skill | Dùng khi | Quan hệ với skill khác |
| :--- | :--- | :--- |
| `restate-intent` | Yêu cầu dài, nhiều ý, mơ hồ hoặc gõ vội: nhắc lại và chờ xác nhận trước khi làm | Chạy trước `feature-map`, `brainstorming` và skill của nhóm |
| `feature-map` | Cần biết một User Story / màn hình đang ở đâu, đụng dữ liệu nào, đã có đặc tả, PRD, code chưa | Đầu vào cho `brainstorming` và skill của nhóm |
| `verify-change` | Trước khi báo xong, commit, mở PR: bảng lệnh kiểm tra và khuôn báo cáo của Ví Khéo | Cụ thể hoá `verification-before-completion` |

Thứ tự cho việc lớn: `restate-intent` -> `feature-map` -> [người dùng / PO chốt] -> làm -> `verify-change`. Sửa lỗi: `systematic-debugging` -> `test-driven-development` -> `verify-change`.

## 2b. Không đưa vào / Đã loại bỏ (05/12/2026)

- **Không đưa vào từ đầu:** `dispatching-parallel-agents` (tốn chi phí, không cần cho MVP) · `diagnosing-superpowers` (dùng để báo lỗi cho tác giả superpowers).
- **Xoá thư mục `skills/` ở gốc repo (43 skill Figma + `FIGMA-SKILLS.md`, ngày 05/12/2026):** bộ skill Figma rời (`figma-shaders`, `figma-3d-transforms`, `figma-swiftui`, `figma-to-code`…) nằm ngoài `.agents/skills/`, không qua cổng kiểm tra `scripts/sync-skills.sh`, trùng lặp với quy trình Figma đã chuẩn hoá trong `.agents/skills/design-system/SKILL.md` mục 4.4–4.6 và nhiều mục ngoài phạm vi dự án React Native Android.
- **Xoá 6 skill dư thừa trong `.agents/skills/` (ngày 05/12/2026) để tinh gọn từ 30 xuống 24 skill:**
  - `frontend-design` (Anthropic, Apache-2.0): chồng chéo với `design-system` + `ui-ux-pro-max` và dễ gợi ý màu/font vượt ngoài bảng token mục 4.2; đồng thời xoá `third_party/licenses/frontend-design-Apache-2.0.txt` vì không còn skill nào dùng giấy phép Apache-2.0.
  - `subagent-driven-development` (superpowers): tốn token cho mỗi task nhỏ trong khi nhóm đã chuẩn hoá chạy trực tiếp bằng `executing-plans` kết hợp review độc lập cuối nhánh qua `requesting-code-review`. Bốn script dùng chung (`sdd-repo`, `sdd-workspace`, `task-brief`, `review-package`) được chuyển vào `.agents/skills/executing-plans/scripts/` để `executing-plans` tự chủ hoàn toàn.
  - `using-git-worktrees` (superpowers): nhóm làm việc trực tiếp trên nhánh `feature/USxx-<english-slug>` theo `CONTRIBUTING.md`, không dùng git worktree phụ.
  - `show-me`, `assess-idea`, `fix-root-cause` (3 skill nháp từ CreatorFlow ngày 26/11/2026): ít kích hoạt riêng lẻ và chồng chéo trực tiếp với `feature-map` (trình bày cây `<= 20` dòng), `product-requirements` mục 4.2 (đề xuất quyết định PO `Qx`), `systematic-debugging` + `test-driven-development` (tìm nguyên nhân gốc và khoá lỗi bằng unit test); thanh lọc đúng quy tắc đánh giá sau dùng thực tế.

## 3. Thay đổi so với bản gốc

| Skill | Thay đổi |
| :--- | :--- |
| `using-superpowers/SKILL.md` | Mục *Platform Adaptation* chỉ giữ Claude Code, Codex, Antigravity; thêm ghi chú `superpowers:<tên>` = skill `<tên>` trong repo; đổi ví dụ `frontend-design` thành `frontend-ui, design-system` |
| `using-superpowers/references/` | Giữ `claude-code-tools.md`, `codex-tools.md`, `antigravity-tools.md`; gỡ tham chiếu tới `subagent-driven-development` và `using-git-worktrees` |
| `writing-plans/SKILL.md` | Bỏ tuỳ chọn `subagent-driven-development` và `using-git-worktrees`, trỏ thẳng sang `executing-plans` và nhánh `feature/USxx-<english-slug>` |
| `executing-plans/` | Chuyển 4 script dùng chung (`sdd-repo`, `sdd-workspace`, `task-brief`, `review-package`) vào `executing-plans/scripts/`, cập nhật `task-start`, `task-done` và `SKILL.md` để không phụ thuộc thư mục `subagent-driven-development` |
| `writing-skills/` | `SKILL.md` dòng 12: thay link `gemini-tools.md` bằng `antigravity-tools.md`, chỉ tới `docs/skill-standard.md`; `render-graphs.js`: đổi ví dụ sang `../executing-plans` |
| `ui-ux-pro-max/SKILL.md` | Đổi đường dẫn script `${CLAUDE_PLUGIN_ROOT}/.claude/skills/ui-ux-pro-max/scripts/search.py` thành `.agents/skills/ui-ux-pro-max/scripts/search.py` (chạy từ thư mục gốc repo) |
| `ui-ux-pro-max` | Chỉ lấy thư mục `.claude/skills/ui-ux-pro-max` của repo gốc, không lấy các skill khác trong đó (`design-system`, `brand`, `slides`… – trùng tên hoặc ngoài phạm vi) |
| 3 skill CreatorFlow (mục 2a) | Viết lại cho Ví Khéo: bỏ Electron, Flow/Muse/ChatGPT, ReactFlow, backend, e2e harness; thay bằng tầng tài liệu (Backlog -> `data-analysis.md` -> đặc tả -> PRD -> plan), `budget-logic`, `sync-skills.sh` (24 skill), điện thoại thật (DoD), nhãn số liệu `[SƠ CẤP]`/`[THỨ CẤP]`/`[NHẬN ĐỊNH]`. Gỡ tham chiếu sang 3 skill đã thanh lọc (`show-me`, `assess-idea`, `fix-root-cause`) |

Mục vị trí plan/spec của superpowers được ghi đè bằng `AGENTS.md` mục 3 (không sửa phần thân quy trình của file skill).

## 4. Lưu ý

- `ui-ux-pro-max` cần Python 3 (không cần cài thêm thư viện). Script chỉ đọc dữ liệu CSV trong thư mục skill, không gọi mạng.
- `brainstorming` có "visual companion" (tuỳ chọn) tải logo từ máy chủ của tác giả để đếm lượt dùng. Tắt bằng biến môi trường `SUPERPOWERS_DISABLE_TELEMETRY=1`.
- Thư mục làm việc tạm `.superpowers/`, `.worktrees/` đã có trong `.gitignore`.

## 5. Cập nhật phiên bản

1. Chép lại thư mục skill từ repo gốc vào `.agents/skills/` (ghi đè).
2. Làm lại các thay đổi ở mục 3.
3. Cập nhật cột "Phiên bản" ở mục 1.
4. Chạy `bash scripts/sync-skills.sh`, commit trên nhánh `docs/update-<skill-name>`.
