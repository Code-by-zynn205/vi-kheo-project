# Sprint 8 Planning – Tài chính xã hội & Đa ví (Sprint 8a & 8b · R2.3)

> **Giai đoạn:** 3, 4 · **Skill:** scrum-sprint (mục 4.2) · **Trạng thái:** Sẵn sàng thực thi sau Sprint 7 (và sau khi xác nhận giả thuyết phỏng vấn N5 & đa ví) · **Phụ trách:** Coordinator & PR Lead, Trần Ninh Nhật Tân (SM) · **Cập nhật:** 01/12/2026

**Sprint 8a Goal (10 SP):** Giải quyết hai nhu cầu xã hội phổ biến của sinh viên ở trọ chung: chia tiền phòng trọ/đi chơi (`US15`) và theo dõi vay mượn bạn bè (`US12`) mà không làm lệch hạn mức chi tiêu cá nhân.

**Sprint 8b Goal (8 SP):** Tách đa ví tiền mặt / ngân hàng / ví điện tử (`US13a`), chuyển tiền nguyên khối giữa ví và đối chiếu số dư thực tế (`US13b`) mà vẫn bảo toàn trải nghiệm ghi chi ≤ 3 thao tác nhờ ví mặc định.

## 1. Danh sách User Story trong Sprint 8a & 8b (18 SP)

| Đợt | Story | SP | Phụ thuộc | Đặc tả màn hình | PRD & Plan | Nhánh |
| :-: | :--- | :-: | :--- | :--- | :--- | :--- |
| **8a** | **US15** Chia tiền nhóm phòng trọ & gợi ý thanh toán | 5 | US01, US03 | `SplitGroupListScreen.md` | [PRD](../requirements/US15-split-group-expenses.md) · [Plan](../plans/2026-12-01-US15-split-group-expenses.md) | `feature/US15-split-group-expenses` |
| **8a** | **US12** Vay mượn bạn bè & nhắc đến hạn | 5 | US01, US05 *(xác nhận PV N5)* | `DebtListScreen.md` | [PRD](../requirements/US12-friend-debts.md) · [Plan](../plans/2026-12-01-US12-friend-debts.md) | `feature/US12-friend-debts` |
| **8b** | **US13a** Quản lý đa ví & số dư (`includeInBudget`) | 5 | US01, US02, US03 *(xác nhận PV)* | `WalletListScreen.md` §1.1–1.2 | [PRD](../requirements/US13a-multi-wallets.md) · [Plan](../plans/2026-12-01-US13a-multi-wallets.md) | `feature/US13a-multi-wallets` |
| **8b** | **US13b** Chuyển tiền giữa ví & đối chiếu số dư | 3 | US13a | `WalletListScreen.md` §1.3 | [PRD](../requirements/US13b-wallet-transfers.md) · [Plan](../plans/2026-12-01-US13b-wallet-transfers.md) | `feature/US13b-wallet-transfers` |

## 2. Hoàn tất lớp R2 sau Sprint 8b

Sau khi hoàn thành Sprint 8b, **100% lớp dữ liệu R1 + R2 (`E01`–`E19`, 135/161 khung Figma `M0`–`M15`)** đều đã hoàn thiện trên nền offline SQLite. Bước tiếp theo (Sprint 9–11 · R3) chỉ kích hoạt sau khi duyệt [ADR-06](../architecture/ADR-06-r3-cloud-sync-framework.md) và chốt pháp lý **Q14**.
