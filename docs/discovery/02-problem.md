# 02. Problem Statement & Bằng chứng

> **Giai đoạn:** GĐ1 – Discovery (Sprint 0) · **Skill:** product-discovery (mục 4) · **Trạng thái:** Xong (còn mục Cần bổ sung bằng chứng phỏng vấn) · **Phụ trách:** Dương Văn Hoan (PO), Nguyễn Thị Thương, Nguyễn Tuấn Kiệt · **Cập nhật:** 17/12/2026

## 0. Opportunity Backlog – Các bài toán ứng viên (>= 3 vấn đề)

Trước khi chốt đề tài **Ví Khéo**, nhóm liệt kê 4 bài toán có thật trong đời sống sinh viên (đặc biệt nhóm ở trọ xa nhà) và chấm chọn dựa trên mức độ đau, tần suất gặp, bằng chứng sơ bộ và khả năng làm được MVP trong thời lượng môn học:

| Mã | Bài toán ứng viên | Nhóm gặp phải | Căn cứ sơ bộ | Khả năng MVP 6 tuần | Kết quả chọn |
| :-: | :--- | :--- | :--- | :--- | :--- |
| **O1** | **Không kiểm soát được chi tiêu lặt vặt hằng ngày, bỏ app ghi chép vì rườm rà dẫn tới hết tiền cuối tháng** | SV 18–22 tuổi sống xa nhà, tự quản lý tiền tháng | S1: 68% hết tiền trước cuối tháng, 76% không ghi hằng ngày, 58% từng bỏ app; T1: 26,6% đúng lập kế hoạch; T4: hành vi thực hành quyết định quản lý chi tiêu | Cao – app offline tối giản, không cần liên kết ngân hàng hay dữ liệu ngoài | **Chọn (Ví Khéo)** |
| **O2** | **Chia tiền phòng trọ, điện nước, ăn uống nhóm hay sót khoản hoặc tính nhầm cuối tháng** | SV ở trọ chung / đi chơi nhóm | Quan sát đời sống ở trọ `[NHẬN ĐỊNH]` | Trung bình – nhu cầu thật nhưng tần suất hẹp hơn chi tiêu cá nhân hằng ngày | **Đưa vào R2 (`US15`)** |
| **O3** | **SV đi làm thêm bị chồng chéo lịch học – ca làm, khó theo dõi công và ngày nhận lương** | SV làm bán thời gian (F&B, gia sư, phục vụ) | Chỉ ảnh hưởng một bộ phận SV có làm thêm `[NHẬN ĐỊNH]` | Trung bình – không giải quyết trực tiếp bài toán hụt tiền của đa số SV năm 1–2 | Loại |
| **O4** | **Tìm phòng trọ an toàn, giá minh bạch quanh khu vực trường học** | Tân sinh viên / SV chuyển trọ | Tần suất chỉ 1–2 lần/năm, dữ liệu nguồn tin cậy khó xác minh nếu không có đội ngũ vận hành | Thấp – phụ thuộc nguồn cung bên ngoài, dễ lệch chuẩn dữ liệu | Loại |

*Bài toán **O1** được chọn vì tần suất xảy ra mỗi ngày, ảnh hưởng đa số sinh viên, có đủ bằng chứng `[THỨ CẤP]` (T1, T3, T4) + `[SƠ CẤP]` (S1), và nhóm có thể giải quyết trọn vẹn bằng một MVP offline trong 6 tuần.*

## 1. Problem Statement

> **Sinh viên đại học 18–22 tuổi sống xa nhà, lần đầu tự quản lý một khoản tiền cố định mỗi tháng, thường không biết tiền đã đi đâu và bỏ cuộc với các ứng dụng ghi chép vì thao tác rườm rà – dẫn đến hết tiền trước cuối tháng, phải vay mượn và căng thẳng ảnh hưởng việc học.**

Phần "hết tiền trước cuối tháng" đã có số liệu khảo sát. Phần "vay mượn, căng thẳng ảnh hưởng việc học" vẫn là **giả thuyết**, đang kiểm chứng qua phỏng vấn.

## 2. Phân tích vấn đề

| Thành phần | Nội dung | Nguồn |
| :--- | :--- | :--- |
| **Ai** | Sinh viên 18–22 tuổi, ở trọ/KTX/xa nhà, nhận tiền gia đình hoặc lương làm thêm theo tháng (mẫu khảo sát chủ yếu SV năm 1–3, chi 2–5 triệu/tháng) | `[SƠ CẤP]` S1 |
| **Bối cảnh** | Chi nhiều khoản nhỏ trong ngày (ăn sáng, gửi xe, cà phê, tài liệu), trả bằng cả tiền mặt và quét QR → khó nhớ tổng | `[NHẬN ĐỊNH]` – chờ phỏng vấn xác nhận |
| **Nguyên nhân 1** | Thiếu kỹ năng lập kế hoạch chi tiêu | `[THỨ CẤP]` T1 |
| **Nguyên nhân 2** | Các app hiện có nhiều bước nhập, nhiều tính năng, có quảng cáo → bỏ sau vài ngày | `[SƠ CẤP]` S1 (lý do bỏ app) · `[THỨ CẤP]` T3 |
| **Hậu quả 1** | Hết tiền trước cuối tháng | `[SƠ CẤP]` S1 – 34/50 |
| **Hậu quả 2** | Vay bạn bè, xin thêm gia đình, căng thẳng ảnh hưởng việc học | `[NHẬN ĐỊNH]` N5 – chờ phỏng vấn xác nhận |

*Khi có biên bản phỏng vấn (`PV-xx`) hoặc câu khảo sát tương ứng, đổi nhãn `[NHẬN ĐỊNH]` thành `[SƠ CẤP]` kèm mã nguồn.*

## 3. Bằng chứng thứ cấp – nhóm tìm kiếm `[THỨ CẤP]`

Nguồn: Nguyễn Thị Hoài Lê (2023), *Kiến thức tài chính của sinh viên Việt Nam: Thực trạng và các vấn đề đặt ra*, Tạp chí Khoa học & Đào tạo Ngân hàng, số 254, tháng 7/2023 – DOI [10.59276/TCKHDT.2023.07.2528](https://doi.org/10.59276/TCKHDT.2023.07.2528). Khảo sát online 4.140 SV trên cả nước năm 2021, 11 câu hỏi.

| Số liệu | Ý nghĩa với Ví Khéo |
| :--- | :--- |
| Điểm kiến thức tài chính căn bản trung bình **3,63/8** | Kiến thức tài chính của SV ở mức thấp |
| Câu lập kế hoạch tài chính cá nhân chỉ **26,6%** trả lời đúng – thấp nhất trong 11 câu | Lập kế hoạch chi tiêu là điểm yếu rõ nhất |
| **33,2%** chọn "Tôi không biết" ở chính câu đó – cao nhất | Nhiều SV không biết bắt đầu lập kế hoạch từ đâu |

**Giới hạn:** bài báo đo *kiến thức*, không đo *thói quen ghi chép*. Đây là lý do nhóm tự khảo sát (mục 4).

## 4. Bằng chứng sơ cấp – nhóm tự thu thập `[SƠ CẤP]`

Khảo sát Google Form, **50 phản hồi hợp lệ** (chi tiết: [00-research-log.md](00-research-log.md)).

| Chỉ số | Kết quả |
| :--- | :--- |
| Từng hết tiền trước cuối tháng | **34/50 (68%)** |
| Đang ghi chép chi tiêu hằng ngày | **12/50 (24%)** |
| Từng tải app quản lý chi tiêu rồi xoá/bỏ | **29/50 (58%)** |
| Lý do bỏ app #1: ngại nhập, thao tác rườm rà | **~64%** người từng bỏ app – *cần kiểm lại mẫu số* |
| Lý do bỏ app #2: giao diện rối, nhiều tính năng, quảng cáo | **~42%** người từng bỏ app – *cần kiểm lại mẫu số* |
| Muốn ghi một khoản chi trong dưới 10 giây | **41/50 (82%)** |

## 5. Kết luận

Sinh viên **không thiếu app**, mà thiếu một cách **đủ nhanh để duy trì ghi chép** và **một con số đơn giản để biết hôm nay tiêu bao nhiêu là vừa**. Đây vẫn là giả thuyết đang được kiểm chứng (A3, A4 trong [05-vision.md](05-vision.md)).
