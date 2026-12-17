# Kiến trúc và quyết định công nghệ (giai đoạn 4 – chuẩn bị)

> **Giai đoạn:** 4 – Vibe Code (chuẩn bị & đối chiếu thực tế) · **Skill:** tech-decision (mục 5) · **Phụ trách:** Lê Thị Phát, Nguyễn Đức Minh Nghĩa, Nguyễn Thị Bình Minh, Nguyễn Diên Tiến · **Cập nhật:** 17/12/2026

Tạo bằng skill `tech-decision`. Chưa có ADR nền tảng `Đã chấp nhận` và `technical-design.md` thì chưa viết plan code (AGENTS.md, quy tắc 1).

| File | Mẫu |
| :--- | :--- |
| `ADR-xx-<english-slug>.md` – mỗi quyết định một file | `.agents/skills/tech-decision/templates/adr.md` |
| `technical-design.md` – công nghệ, thư mục, dữ liệu, lệnh | `.agents/skills/tech-decision/templates/technical-design.md` |

## Danh sách ADR

| ADR | Câu hỏi | Trạng thái | Ngày |
| :--- | :--- | :--- | :--- |
| [ADR-01](ADR-01-app-platform.md) | App chạy trên nền tảng nào? – React Native (Expo) + TypeScript, Android trước | Đã chấp nhận | 26/11/2026 |
| [ADR-02](ADR-02-local-storage.md) | Lưu dữ liệu trên máy bằng cách nào? – SQLite qua `expo-sqlite`, đám mây để R3 | Đã chấp nhận | 26/11/2026 |
| [ADR-03](ADR-03-trial-distribution.md) | Phát hành bản dùng thử bằng cách nào? – EAS Build ra APK (`eas.json` xong PR #11; chờ chạy `eas build` bản cuối) | Đã chấp nhận | 17/12/2026 |
| [ADR-04](ADR-04-reminder-notifications.md) | Nhắc ghi chép 21:00 làm bằng cách nào? – `expo-notifications`, lịch cuộn 7 ngày (PR #14, mở rộng PR #31) | Đã chấp nhận | 17/12/2026 |
| [ADR-05](ADR-05-backup-export.md) | Sao lưu & khôi phục dữ liệu offline trên Android làm bằng cách nào? – `expo-file-system` + `expo-sharing` + `expo-document-picker` (PR #21) | Đã chấp nhận | 17/12/2026 |
| [ADR-06](ADR-06-r3-cloud-sync-framework.md) | Khung kiến trúc Backend, Xác thực & Đồng bộ Offline-First cho lớp R3 (`US17a–d`, `US18a–d`) | Đề xuất sơ bộ (chờ mở R3 & chốt Q14) | 01/12/2026 |

Thiết kế kỹ thuật: [technical-design.md](technical-design.md) – Đã cập nhật đồng bộ schema v12 & PR #32.
