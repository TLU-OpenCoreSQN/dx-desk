# 0012. Hệ token giao diện dùng chung và bỏ preset tùy biến

- Trạng thái: Đề xuất (chờ nhóm duyệt cùng [DESIGN.md](../../DESIGN.md))
- Ngày: 02/12/2026
- Người ghi: TV1 (nền tảng)
- Mã kế hoạch: #83 (hướng thiết kế giao diện)

## Bối cảnh

Bản đầu của DESIGN.md (#83) mô tả token nằm trong `src/index.css` của từng ứng dụng, chỉ so khớp
khối token ngữ nghĩa giữa hai ứng dụng, và cho người dùng chọn 10 preset màu nhấn cùng ba kiểu
giao diện (`clear`, `classic`, `modern`) đổi bo góc. Đợt làm lại giao diện doanh nghiệp
(nhánh `feature/enterprise-ui-lockdown`) phát hiện:

- Preset màu nhấn nhân số tổ hợp cần kiểm tương phản (10 màu × sáng/tối) mà không giúp công việc
  xử lý phiếu; màu do người dùng tự nhập không bảo đảm được tương phản AA.
- Ở chế độ tối, màu chữ trạng thái (`status-*`) rất nhạt: dùng nó làm nền dưới `text-white` cho
  chữ không đọc được.
- Hai tệp `index.css` lệch nhau dần ngoài khối đã so khớp (bo góc, chữ, khoảng cách).

## Quyết định

- Một tệp `src/styles/tokens.css` ba tầng (giá trị gốc → token ngữ nghĩa sáng/tối → token thành
  phần), bản sao giống hệt ở `apps/web` và `apps/device-request`; `tailwind.config.js` của hai ứng
  dụng cũng giống hệt. `tools/testing/check-config.mjs` so khớp cả hai tệp.
- Bỏ preset màu nhấn và kiểu giao diện. Người dùng chỉ chọn sáng/tối (mặc định theo hệ điều hành),
  lưu ở khóa `dx-desk-theme`; giá trị cũ dạng đối tượng vẫn đọc được phần `mode`.
- Thêm token `on-status` cho chữ trên nền trạng thái đặc; bỏ `surface-warm` và `action-*` của bản
  đầu (`on-status` cùng `status-*-solid` thay cho `action-*`).
- Hai token đổ bóng `--shadow-raised`, `--shadow-overlay` có giá trị riêng cho sáng và tối, ánh xạ
  thành `shadow-raised`, `shadow-overlay` trong Tailwind.
- Giữ các luật cấm của #83 (màu `[var(--color-…)]` viết tay, gradient, kính mờ, bo góc lớn, bóng
  ngoài hai token, icon lấp lánh) và kiểm chúng trong `npm run check`.

## Phương án đã xem xét

| Phương án | Ưu điểm | Nhược điểm | Kết luận |
|---|---|---|---|
| Giữ preset màu nhấn và kiểu giao diện | Người dùng tự chọn | Nhiều tổ hợp phải kiểm tương phản; màu tự nhập không bảo đảm AA; không phục vụ công việc | Không chọn |
| Token riêng trong `index.css` mỗi ứng dụng, so một khối | Ít thay đổi | Hai ứng dụng vẫn lệch ở phần không so | Không chọn |
| Một `tokens.css` và một cấu hình Tailwind dùng chung | Hai ứng dụng đồng nhất, kiểm bằng so khớp nguyên tệp | Sửa phải chép sang cả hai tệp | **Chọn** |
| Cho phép `[var(--color-…)]` trong component | Viết nhanh | Không phát hiện được màu viết tay; class theme đã có cùng tên | Không chọn |

## Kết quả

- `npm run check --prefix tools/testing`: PASS khối token dùng chung và khối luật #83.
- `npm run ui-audit --prefix tools/testing`: mọi route, sáng/tối, ba cỡ màn hình; không còn trang
  cuộn ngang sau khi sửa thanh tab hàng đợi (`relative`) và stepper thiết bị (`min-w-0`).

## Hệ quả

- Người dùng đã chọn màu nhấn khác sẽ thấy lại màu chủ đạo mặc định; cần ghi trong CHANGELOG.
- Thêm token mới phải thêm vào cả hai tầng sáng và tối, rồi chép `tokens.css` sang ứng dụng kia.
- Hướng dẫn sử dụng và ảnh chụp trong `docs/` cần cập nhật theo giao diện mới.
