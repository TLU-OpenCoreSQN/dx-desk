# Tài liệu DX-Desk

Thư mục này chứa tài liệu kỹ thuật dài hơn [README](../README.md) của kho: kiến trúc, cài đặt chi tiết, vận hành, đặc tả API và các quyết định kiến trúc. README chỉ giới thiệu và hướng dẫn chạy nhanh bằng `make up`.

| Tệp | Trả lời câu hỏi | Trạng thái |
|---|---|---|
| [adr/](adr/README.md) | Vì sao hệ thống được thiết kế như vậy, thử nghiệm nào đã làm và kết quả ra sao | Đang viết |
| [kien-truc.md](kien-truc.md) | Ba tầng DX-OS, ánh xạ H-P-D-I, Zero-Trust, luồng phiếu và AI | Bản source W7; chờ review độc lập |
| [du-lieu.md](du-lieu.md) | Schema/RLS tuần 2; JSON-LD/DCAT ở mốc sau | Bản tuần 2; migration 003–011 ghi trong CHANGELOG |
| [cai-dat.md](cai-dat.md) | Cài đặt/kiểm thử, Windows/Linux, xử lý sự cố | Cập nhật tuần 4 |
| [van-hanh.md](van-hanh.md) | Khởi động/dừng, cấu hình, workflow/realm, log, backup/restore và nghiệm thu | Bản source W7; chờ review độc lập |
| [huong-dan-su-dung.md](huong-dan-su-dung.md) | Thao tác Employee/Agent/Manager, thiết bị, hội thoại và giọng nói AI | Bản source W7; chờ người khác thực hiện walkthrough |
| [api/](api/contract.md) | Contract và OpenAPI cho các endpoint | Cập nhật tuần 4 |
| [danh-gia-ui-toan-dien.md](danh-gia-ui-toan-dien.md) | Kiểm toán và đánh giá toàn diện giao diện người dùng (UI/UX) hậu R2 theo từng màn hình và module | Tham khảo từ nhánh giao diện, mã không gộp |
| [de-xuat-thiet-ke-toi-gian-doanh-nghiep.md](de-xuat-thiet-ke-toi-gian-doanh-nghiep.md) | Luận chứng giữ màu/bố cục R2 và đặc tả thiết kế tối giản chuyên nghiệp cho doanh nghiệp (chỉ đặc tả) | Tham khảo từ nhánh giao diện, mã không gộp |

## Tài liệu tuần 2

- [Kế hoạch và tiến độ có ô tick](ke-hoach-tuan-2.md).
- [Cài đặt Windows/Linux và kiểm thử](cai-dat.md).
- [Schema và quyền dữ liệu](du-lieu.md).
- [API contract](api/contract.md) và [OpenAPI](api/openapi.yaml).
- [Kịch bản demo/nghiệm thu](demo-tuan-2.md).
- [Báo cáo kiểm thử và bàn giao](bao-cao-kiem-thu-tuan-2.md).
- [Danh sách Issue chuẩn bị cho GitHub](github-issues-tuan-2.md).

## Tài liệu tuần 3

- [Kế hoạch tuần 3 và trạng thái tiêu chí M2](ke-hoach-tuan-3.md).
- [Hoàn thiện tuần 3: ánh xạ W3-01…W3-09, lệnh kiểm thử, phần cần người nghiệm thu](hoan-thien-tuan-3.md).
- [Các bản sửa sau review source](sec-dev-fixes.md).
- ADR tuần 3: [0007 vị trí quét ClamAV](adr/0007-vi-tri-quet-clamav.md), [0008 SSO cho ứng dụng có sẵn](adr/0008-sso-keycloak-cho-ung-dung-co-san.md), [0009 JWT tại gateway và URL tải tệp](adr/0009-gateway-jwt-va-url-tai-tep.md).

## Kế hoạch tuần 2–4 (lịch sử)

- [Kế hoạch hợp nhất: đóng nợ tuần 2–3 trước, sau đó triển khai tuần 4](ke-hoach-tuan-4.md).
- Giai đoạn A: 12 ticket C23, có checklist/bằng chứng và hướng làm để đóng 100% W2–W3.
- Giai đoạn B: 17 ticket ánh xạ W4-01…09; chỉ mở khi C23-11 DONE. Có contract đề xuất, ownership nhiều agent, test và gate M3.
- Checklist/journal cũ của tuần 2–3 giữ nguyên làm lịch sử; không tự tick công việc mới chỉ vì đã viết kế hoạch.

## Tài liệu tuần 5

- Wiki.js tri thức với SSO Keycloak, bài gợi ý theo danh mục và lượt tự phục vụ: [cài đặt](cai-dat.md#wikijs-tri-thức-w5-08), [bài nguồn](wiki/), [ADR 0008](adr/0008-sso-keycloak-cho-ung-dung-co-san.md) (W5-08).
- [ADR 0010 — nơi chạy bản Internet](adr/0010-noi-chay-ban-internet.md) (QĐ-7, đề xuất).
- [Bản nháp phát hành v1.0.0](phat-hanh-v1.0.0.md) (#93).
- [Chuẩn bị phát hành v0.5.0 và bảng mốc M4](phat-hanh-v0.5.0.md) (W5-09).

## Tài liệu tuần 4

- Lệnh tự động hóa, replay outbox, seed và đo tài nguyên: [README – Tự động hóa và hàng đợi](../README.md#tự-động-hóa-và-hàng-đợi).
- Endpoint queue, claim, phê duyệt và `/system/*`: [hợp đồng API](api/contract.md) và [OpenAPI](api/openapi.yaml).
- [Kịch bản demo tuần 4 — luồng VPN](demo-tuan-4.md).
- [Kịch bản demo tuần 5 — cảnh 1–3 có ứng dụng 2](demo-tuan-5.md) (v0.5.0).
- [RAM theo dịch vụ cho hồ sơ `full` và `demo-light`](tai-nguyen.md) (W4-09, số đo tạm).
- [Tham số giả định cho bộ sinh dữ liệu](tham-so-du-lieu-gia-lap.md) (W4-10 đã hủy ngày 12/11/2026).
- ADR 0008 cập nhật trạng thái runtime Mattermost và giấy phép image 12.0.1 (W4-04).

## Phát hành

- [Nhật ký thay đổi](../CHANGELOG.md).
- [Phát hành v0.1.0: release notes, checklist và việc cần người phụ trách](phat-hanh-v0.1.0.md).

## Quy ước

- Tên tệp viết tiếng Việt không dấu, nối bằng gạch ngang. Chỉ tạo thư mục con khi có nhiều tệp cùng loại.
- Sơ đồ vẽ bằng [Mermaid](https://mermaid.js.org/) ngay trong tệp `.md` để GitHub hiển thị được và không cần khai báo giấy phép riêng cho ảnh. Nếu buộc phải dùng ảnh, thêm đường dẫn ảnh vào `REUSE.toml`.
- Tệp YAML hoặc mã trong `docs/` ghi chú thích SPDX ở đầu tệp để `reuse lint` không báo lỗi.
- Thay đổi cách cài đặt, vận hành hay API thì sửa tài liệu trong cùng pull request với mã.
