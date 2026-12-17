# 05. Product Vision Board & Giả định cần Kiểm chứng

> **Giai đoạn:** GĐ1 – Discovery (Sprint 0) · **Skill:** product-discovery (mục 4) · **Trạng thái:** Xong (còn kết quả A3, A4 chờ cập nhật) · **Phụ trách:** Dương Văn Hoan (PO) · **Cập nhật:** 17/12/2026

## 1. Product Vision Board (khung Roman Pichler)

> **Tầm nhìn:** Giúp sinh viên tự tin làm chủ đồng tiền ngay từ những năm đầu đại học.

| Nhóm mục tiêu | Nhu cầu | Sản phẩm | Mục tiêu dự án |
| :--- | :--- | :--- | :--- |
| Sinh viên 18–22 tuổi, sống xa nhà, nhận tiền gia đình hoặc làm thêm theo tháng | **N-a.** Biết tiền đi đâu · **N-b.** Không hết tiền trước cuối tháng · **N-c.** Ghi chép nhanh, không phiền | App di động tối giản: ghi nhanh · ngân sách tháng · "Hôm nay còn được tiêu" · báo cáo theo danh mục | MVP chạy được sau 3 Sprint (trước 13/12/2026) · **20 SV dùng thử** (tối thiểu 5) · **≥ 50%** vẫn ghi chép vào ngày thứ 7 |

*Con số 20 SV và 50% là mục tiêu nhóm tự đặt, có thể điều chỉnh theo góp ý của giảng viên.*

### 1a. Ánh xạ sang Product Opportunity Canvas (bám sát đầu mục Tuần 1)

| Thành phần Opportunity Canvas | Nội dung tóm tắt của Ví Khéo | Nguồn chi tiết trong repo |
| :--- | :--- | :--- |
| **1. Problem / Pain** | SV 18–22 tuổi không nhớ tiền đi đâu (76% không ghi chép), ngại nhập liệu rườm rà (58% bỏ app) và hết tiền trước cuối tháng (68% từng hụt tiền) | [02-problem.md](02-problem.md) |
| **2. Target Users** | Persona chính: Hoàng Minh (20t, ở trọ, thu ~3,7tr/tháng); Persona phụ: Thảo Vy (18t, KTX, 2,5tr/tháng) | [03-personas.md](03-personas.md) |
| **3. Value Proposition** | Ghi một khoản chi <= 3 thao tác (< 5 giây) + 1 con số "Hôm nay còn được tiêu" + 6 danh mục SV + 100% offline, không quảng cáo, không đăng nhập | [04-market.md](04-market.md) mục 2 |
| **4. Solution & MVP Scope** | R1 MVP: Ghi chi/thu nhanh, ngân sách tháng, hạn mức ngày 5 trạng thái màu, báo cáo Donut, nhắc 21:00, sửa/xoá hoàn tác 8s, lịch sử & riêng tư (mở rộng R2 khi lõi ổn định) | [06-journey-features.md](06-journey-features.md) |
| **5. Market & Alternatives** | Money Lover (5Tr+ tải), Sổ Thu Chi MISA (1Tr+ tải), ghi tay/Excel — đối thủ mạnh tính năng nhưng rườm rà và có quảng cáo | [04-market.md](04-market.md) mục 1 |
| **6. Adoption & Success Metrics** | 20 SV dùng thử Android (tối thiểu 5); >= 50% còn ghi ít nhất 1 khoản vào ngày thứ 7 (A4); >= 4/5 hiểu ngay số "Hôm nay còn được tiêu" trong 5 giây (A3) | Bảng mục tiêu trên & mục 3 |
| **7. Key Risks & Assumptions** | Giả định A1–A4 và rủi ro lịch/kỹ thuật (chứng chỉ APK cài đè, mất dữ liệu khi gỡ app, độ trễ thông báo Android) | Mục 3 & [00-master-plan.md](../plans/00-master-plan.md) mục 6 |

## 2. Mô hình vận hành

| Giai đoạn | Mô hình |
| :--- | :--- |
| **MVP (Sprint 1–3)** | App chạy độc lập trên máy, lưu dữ liệu cục bộ, không đăng nhập, miễn phí, không quảng cáo |
| **Sau MVP (ngoài phạm vi môn học)** | Chia tiền phòng trọ, chuỗi ngày ghi chép, xuất báo cáo, gợi ý ưu đãi quanh trường |

## 3. Giả định cần kiểm chứng

Mọi điều trên vẫn là **giả định**. Nhóm kiểm chứng bằng dữ liệu thật trước khi đầu tư nhiều công sức lập trình; giả định nào sai → điều chỉnh hướng sản phẩm sớm.

| # | Giả định | Cách kiểm chứng | Coi là đúng khi | Khi nào | Trạng thái |
| :-: | :--- | :--- | :--- | :--- | :--- |
| A1 | Nhiều SV thật sự hết tiền trước cuối tháng | Khảo sát online ≥ 50 SV | ≥ 60% xác nhận | Sprint 0 | **Đạt** – 34/50 (68%) |
| A2 | SV thích app đơn giản, không quảng cáo hơn app nhiều tính năng | Khảo sát (lý do bỏ app) + phỏng vấn sâu 5–8 SV | Đa số nêu rườm rà/quảng cáo là lý do bỏ app | Sprint 0 → 1 | **Đang kiểm chứng** – khảo sát ủng hộ (lý do #1, #2 đều là rườm rà/quảng cáo), nhưng 2 tỷ lệ này đang chờ kiểm lại mẫu số; chờ đủ phỏng vấn |
| A3 | Con số "Hôm nay còn được tiêu" dễ hiểu hơn biểu đồ | Cho 5 SV xem bản HTML màn hình chính trong 5 giây | ≥ 4/5 hiểu đúng ngay | Sprint 1 | **Chưa làm** – chuyển từ Sprint 0 vì nhóm không dùng Figma, test bằng bản HTML do AI sinh |
| A4 | SV chịu ghi chép hằng ngày nếu thao tác đủ nhanh | Cho SV dùng thử MVP 7 ngày, từ 04/12 đến 10/12, bằng bản build cuối Sprint 2 | **≥ 50% người dùng thử còn ghi ít nhất 1 khoản vào ngày thứ 7** | Sprint 3 | **Chưa làm** – *PO chốt cách đo* |

**Ghi chú về A4**
- Muốn đủ 7 ngày trước khi kết thúc Sprint 3 (12/12), buổi dùng thử phải bắt đầu ngay đầu Sprint 3 (04/12) bằng bản build cuối Sprint 2 (có US01, US02, US03, US07).
- Bản đó **chưa có nhắc nhở (US05)**. Nếu US05 xong giữa Sprint 3, cập nhật cho người dùng thử và ghi lại ngày cập nhật để phân tích riêng.
- Nhật ký chi tiêu 7 ngày ở Sprint 0 (S3) dùng làm mốc so sánh: ghi bằng tay/Sheets thì bao nhiêu người duy trì được.

**Nếu A3 sai** (ít hơn 4/5 hiểu) → đổi nhãn/cách hiển thị con số trước khi làm US03 ở Sprint 2.
**Nếu A4 sai** → ưu tiên nhắc nhở (US05) và rút ngắn thao tác ghi hơn nữa trước khi thêm tính năng mới.
