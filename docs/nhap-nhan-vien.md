# Nhập nhân viên trên giao diện DX-Desk

Trang `/nhap-nhan-vien` hỗ trợ CSV UTF-8 tối đa **1 MiB / 500 nhân viên** mỗi lần.
Mẫu có các cột `tai_khoan,ho_ten,email,vai_tro,nhom_xu_ly,don_vi`; `don_vi` là tùy chọn.

## Cấu hình một lần

1. Thêm `EMPLOYEE_IMPORT_CLIENT_SECRET` vào `.env`: chuỗi ngẫu nhiên tối thiểu 32 ký tự.
2. Khi Keycloak đang chạy, cấp quyền cho đúng tài khoản quản trị:

   ```powershell
   node scripts/setup-employee-import.mjs --grant-user <tai-khoan-quan-tri-nhan-vien>
   ```

   Script tạo client dịch vụ `dxdesk-employee-import` và vai trò `employee-import`.
   Chỉ tài khoản được chỉ định mới nhận quyền; vai trò `Manager` riêng lẻ không tự cấp quyền.
3. Cấu hình SMTP trong Keycloak. Tài khoản mới nhận email xác minh và đặt mật khẩu,
   liên kết có hiệu lực 24 giờ. CSV và báo cáo không chứa mật khẩu.
4. Chạy `node scripts/dxdesk.mjs up` để áp dụng migration và build lại API/web.

## Sử dụng

Chọn **Nhập nhân viên**, tải file mẫu, chọn CSV và bấm **Kiểm tra và xem trước**.
Bước này không tạo hoặc sửa tài khoản. Nếu có lỗi, hệ thống chỉ cho xác nhận sau khi
người dùng đồng ý bỏ qua các dòng lỗi.

Sau khi xác nhận, popup tự mở và hiển thị từng người với họ tên, tài khoản, email,
số dòng CSV, vai trò, đơn vị, nhóm, ID tài khoản và kết quả từng bước. Có tìm kiếm,
bộ lọc, tải báo cáo CSV đầy đủ và mở lại báo cáo sau khi đóng.

- **Thành công:** mọi bước cần thiết hoàn tất.
- **Thành công một phần:** có bước hoàn tất và có bước lỗi.
- **Thất bại:** không có bước ghi thành công hoặc dữ liệu bị từ chối.
- **Bỏ qua:** tài khoản đã đủ thông tin.
- **Chưa xác định:** mất phản hồi hoặc bị gián đoạn; phải đối chiếu trước khi nhập lại.

Email được dịch vụ chấp nhận gửi không chứng minh thư đã đến hộp thư. Nếu chỉ bước
email lỗi, sửa SMTP rồi nhập lại; tài khoản đang yêu cầu đặt mật khẩu sẽ được thử lại.
Hệ thống không tự đổi vai trò khác, không ghi đè đơn vị, không xóa người khỏi nhóm.

Địa chỉ trang giữ mã lần nhập để theo dõi sau khi tải lại. Báo cáo lưu trong PostgreSQL,
chỉ chủ sở hữu có quyền đọc; mỗi thời điểm chỉ một worker được xử lý import. Xác nhận
lặp lại cùng mã không tạo lại tài khoản. Worker dừng giữa chừng được đánh dấu là
**Chưa xác định**, không tự phát lại thao tác bên ngoài.

## Kiểm thử

```powershell
cd apps/api; npm test
cd ../web; npm test
cd ../..; node --test tests/import-nhan-vien.test.mjs
node tools/testing/employee-import-live.mjs
```

Bài live dùng PostgreSQL riêng và dịch vụ tài khoản giả lập; không gửi thư thật.
