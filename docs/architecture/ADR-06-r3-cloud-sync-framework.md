# ADR-06: Khung kiến trúc Backend, Xác thực & Đồng bộ Offline-First cho lớp R3

> **Giai đoạn:** 4 – Vibe Code (khung chuẩn bị R3 – Sprint 9–11) · **Skill:** tech-decision (mục 4.1) · **Trạng thái:** Đề xuất sơ bộ – **chặn thực thi cho tới khi xong R2 và chốt pháp lý Q14** · **Phụ trách:** Coordinator & PR Lead · **Cập nhật:** 01/12/2026

| Mục | Giá trị |
| :--- | :--- |
| Câu hỏi | Khi nâng Ví Khéo lên lớp R3 (`US17a–d`, `US18a–d`: đăng nhập, đồng bộ nhiều thiết bị, sổ chia sẻ, Web Admin), chọn kiến trúc máy chủ, cơ chế đồng bộ và bảo mật dữ liệu tài chính cá nhân như thế nào để **không phá vỡ kiến trúc offline-first SQLite** của R1/R2? |
| Ảnh hưởng tới | Sprint 9–11 (`US17a–d`, `US18a–d`), toàn bộ thực thể `E20`–`E32`, `PrivacyScreen` |
| Thay thế | Không (mở rộng từ ADR-02) |
| Hạn quyết định | Trước khi khởi chạy Sprint 9 (R3) |

## 1. Bối cảnh & Yêu cầu bắt buộc từ `data-analysis.md`

Từ `data-analysis.md` mục 6, 8.11, 8.12 và 15:
- **Offline-first bắt buộc (`BR-100`):** app phải tiếp tục ghi chép 100% không cần mạng trên SQLite (`expo-sqlite`), chỉ đẩy/kéo phần thay đổi khi có mạng.
- **Đồng bộ theo `serverVersion` (`BR-101`–`BR-104`):** mỗi thực thể có UUID do client sinh sẵn từ R1, thêm `bookId`, `serverVersion`, `lastModifiedByDeviceId`; giải xung đột theo **từng trường** ưu tiên `serverVersion` máy chủ ghi sau (không tin đồng hồ máy); cặp chuyển ví (`BR-30`) và giao dịch chia nhỏ (`BR-14`) đồng bộ nguyên khối; xoá thắng sửa (`BR-103`).
- **Quyền riêng tư & Kiểm toán (`BR-110`–`BR-116`, `BR-130`):** quản trị viên mặc định không đọc được giao dịch cá nhân, chỉ xem `DailyMetric` gộp cho nhóm ≥ 10 thiết bị; mọi xem dữ liệu hỗ trợ phải ghi `reason` vào `AuditLog` bất biến (append-only); yêu cầu xoá tài khoản đặt `PENDING_DELETION` trước khi xoá hẳn theo thời hạn **Q14**.

## 2. Phương án kiến trúc Backend R3

| # | Phương án | Ưu điểm | Đánh đổi |
| :-: | :--- | :--- | :--- |
| **1 (Đề xuất)** | **PostgreSQL + REST/Sync API (Node.js/TypeScript hoặc Supabase Edge/Backend)** | Chung TypeScript với app; kiểm soát hoàn toàn logic `serverVersion` tăng đơn điệu, transaction nguyên khối cho cặp transfer/split (`BR-104`), RBAC & `AuditLog` append-only (`BR-112`), và dễ tổng hợp `DailyMetric` ≥ 10 thiết bị | Cần tự vận hành/triển khai API & cron job tổng hợp |
| 2 | Firebase Firestore thuần | SDK offline có sẵn | Khó kiểm soát giao dịch nhiều bảng nguyên khối theo `serverVersion` đơn điệu + khó truy vấn gộp SQL/RBAC kiểm toán cho Web Admin |

## 3. Khung quyết định kiến trúc đề xuất (chốt chi tiết trước Sprint 9)

1. **Xác thực không mật khẩu (`US17a`):** hỗ trợ Sign in with Google, Apple (nếu mở iOS) và Email OTP 6 số (không lưu mật khẩu dạng đọc được – `E20`), cấp JWT ngắn hạn + Refresh Token gắn theo `Device.id` để hỗ trợ thu hồi thiết bị từ xa (`revokedAt`, `BR-105`).
2. **Giao thức đồng bộ (`US17b`):** hai endpoint chính:
   - `POST /sync/push`: nhận lô mutation có `clientMutationId` (idempotent) + `baseServerVersion` từng bản ghi; xử lý trong 1 PostgreSQL transaction, giải xung đột từng trường (`BR-102`, `BR-103`), trả về `newServerVersion` và danh sách conflict đã giải để app hiển thị trên `SyncStatusSheet`.
   - `GET /sync/pull?bookId=...&sinceVersion=X`: trả toàn bộ thay đổi (kể cả tombstone `deletedAt`) có `serverVersion > X`.
3. **Sổ chia sẻ (`US17c`):** mọi truy vấn đều lọc theo `book_id` và kiểm tra vai trò `BookMember (OWNER | EDITOR | VIEWER)` ở tầng API (`VIEWER` ghi trả `ERR_PERMISSION_DENIED` – `EC-26`).
4. **Web Admin (`US18a–d`):** ứng dụng web riêng (React + TypeScript, khung 1440px theo M17), bắt buộc 2FA TOTP cho `AdminUser`, phân quyền đúng ma trận 10 mã quyền `data-analysis.md` §8.12, bảng `audit_logs` cấu hình quyền DB chỉ `INSERT`/`SELECT` (không `UPDATE`/`DELETE`).
5. **Mã hoá & Pháp lý (`Q14`):** bắt buộc TLS 1.3 khi truyền, mã hoá ổ đĩa/DB at-rest; **trước khi code Sprint 9 phải hoàn tất rà soát quy định pháp luật về bảo vệ dữ liệu cá nhân tại Việt Nam (`Q14`)** và viết lại `PrivacyScreen`.

## 4. Cổng mở khoá trước khi chuyển trạng thái `Đã chấp nhận`

- [ ] Hoàn thành toàn bộ lớp R2 (hoặc chốt phạm vi sản phẩm thương mại sau môn học).
- [ ] Chốt văn bản pháp lý & thời hạn xoá hẳn dữ liệu (`Q14`).
- [ ] Benchmark tải & chi phí vận hành máy chủ miễn phí/giá rẻ cho sinh viên.
