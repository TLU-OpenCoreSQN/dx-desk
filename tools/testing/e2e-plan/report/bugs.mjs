// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
// Danh sách lỗi và ghi nhận phát hiện khi chạy E2E. Mức độ: Nghiêm trọng, Cao, Trung bình, Thấp, Ghi nhận.
// Chỉ ghi nhận, không sửa (đã thống nhất). Cập nhật sau mỗi lượt chạy.
export const BUGS = [
  {
    id: 'BUG-001', tests: ['LS-09'], severity: 'Trung bình', module: 'Danh sách và chi tiết phiếu',
    title: 'Dòng thời gian phiếu bị đảo thứ tự các bước chuyển trạng thái',
    steps: '1. Employee tạo một phiếu mới (ví dụ phần mềm).\n2. Đợi n8n tự định tuyến (new → triaged → assigned).\n3. Gọi GET /api/tickets/:id/events hoặc mở chi tiết phiếu, xem "Dòng thời gian".',
    expected: 'Các sự kiện hiển thị đúng thứ tự: new → triaged, rồi triaged → assigned, rồi phân công nhóm.',
    actual: 'Ba sự kiện được ghi cùng một mốc thời gian (cùng giao dịch). Thứ tự trả về không ổn định: ở 4/5 phiếu thử, "triaged → assigned" đứng trước "new → triaged" (ví dụ: created, triaged→assigned, new→triaged, assignment_changed).',
    proposal: 'Sắp xếp sự kiện theo (created_at, số thứ tự tăng dần) thay vì uuid ngẫu nhiên: thêm cột serial/sequence cho ticket_events hoặc dùng clock_timestamp() khi ghi từng sự kiện.',
  },
  {
    id: 'BUG-002', tests: ['ACC-09'], severity: 'Trung bình', module: 'Tài khoản và mật khẩu',
    title: 'Họ tên nhân viên bị đảo thứ tự từ sau khi nhập hoặc sửa',
    steps: '1. Nhập CSV hoặc sửa nhân viên với họ tên "Nhân Viên Đã Sửa".\n2. Xem lại danh sách nhân viên (trang Nhập nhân viên).',
    expected: 'Họ tên hiển thị đúng như đã nhập: "Nhân Viên Đã Sửa" (thứ tự họ – tên theo cách viết Việt Nam).',
    actual: 'Hiển thị "Viên Đã Sửa Nhân". Hệ thống tách "họ = từ đầu" lưu vào lastName, phần còn lại vào firstName, nhưng khi hiển thị lại ghép theo thứ tự firstName + lastName. Các tài khoản nhập thật cũng bị đảo (ví dụ "Le Minh Thu" hiển thị "Minh Thu Le").',
    proposal: 'Ghép họ tên theo thứ tự lastName + " " + firstName trong employee-import.ts (listEmployees), thống nhất với splitName. Kiểm tra các nơi khác dùng chung cách ghép.',
  },
  {
    id: 'BUG-003', tests: ['ACC-19', 'FLOW-06'], severity: 'Trung bình', module: 'Thông báo / Tài khoản',
    title: 'Admin không nhận thông báo khi nhập tài khoản trong lúc chưa cấu hình email (SMTP)',
    steps: '1. Quản lý nhập CSV tạo tài khoản mới khi Keycloak chưa cấu hình SMTP.\n2. Đăng nhập Admin, xem chuông thông báo.',
    expected: 'Admin nhận "Đã nhập N tài khoản nhân viên mới".',
    actual: 'Không có thông báo. Lần nhập kết thúc với trạng thái từng dòng là "partial" (tạo tài khoản được nhưng không gửi được email mời), mà mã thông báo chỉ đếm các dòng có trạng thái "success".',
    proposal: 'Đếm cả các dòng "partial" đã tạo tài khoản thành công (row.action === "create" và bước account = success) khi gọi notifyImported.',
  },
  {
    id: 'OBS-001', tests: ['DEV-11'], severity: 'Ghi nhận', module: 'Thiết bị',
    title: 'Admin "toàn quyền" vẫn không duyệt được đề nghị thiết bị của đơn vị khác',
    steps: '1. Employee phong-hanh-chinh gửi đề nghị thiết bị.\n2. Admin (phong-cntt) gọi POST /api/device-requests/:id/decision với to=approved.',
    expected: 'Theo định nghĩa Admin toàn quyền: duyệt được (hoặc ít nhất thấy đề nghị).',
    actual: 'API trả 404 (không thấy đề nghị của đơn vị khác). Quy tắc "quản lý trực tiếp cùng đơn vị" ở tầng cơ sở dữ liệu áp dụng cho cả Admin; Admin chỉ duyệt được đề nghị cùng đơn vị (phong-cntt).',
    proposal: 'Nếu muốn Admin duyệt mọi đơn vị: thêm ngoại lệ cho vai trò Admin trong hàm can_read_device_request và transition_device_request (migration mới). Nếu giữ nguyên thì ghi rõ trong tài liệu vai trò.',
  },
  {
    id: 'OBS-002', tests: ['SEC-05'], severity: 'Ghi nhận', module: 'Bảo mật',
    title: 'Chính sách CSP của cổng đang ở chế độ Report-Only (chưa chặn)',
    steps: 'Gửi GET http://localhost:9080/ và đọc header phản hồi.',
    expected: 'Header Content-Security-Policy ở chế độ chặn (enforce) khi phát hành.',
    actual: 'Chỉ có Content-Security-Policy-Report-Only: trình duyệt báo cáo vi phạm nhưng không chặn. Các header X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy đều có.',
    proposal: 'Sau giai đoạn quan sát, chuyển sang Content-Security-Policy (enforce) trong infra/apisix/apisix.yaml.',
  },
  {
    id: 'OBS-003', tests: ['DEV-04'], severity: 'Thấp', module: 'Thiết bị',
    title: 'Hàng chờ duyệt thiết bị sắp cũ nhất trước, phân trang và không có ô tìm kiếm',
    steps: '1. Khi đã có nhiều đề nghị chờ duyệt (ví dụ 36), một nhân viên gửi đề nghị mới.\n2. Manager cùng đơn vị mở Phê duyệt phiếu > Thiết bị.',
    expected: 'Manager tìm hoặc thấy ngay đề nghị mới (tìm kiếm hoặc mới nhất trước), như hàng chờ phê duyệt phiếu hỗ trợ có ô tìm kiếm.',
    actual: 'Đề nghị mới nằm ở trang 2/2 và Manager phải lật trang để thấy; không có ô tìm kiếm trong tab Thiết bị.',
    proposal: 'Thêm ô tìm kiếm cho tab Thiết bị và cho phép sắp mới nhất trước hoặc ưu tiên đề nghị chưa xem.',
  },
  {
    id: 'OBS-004', tests: ['AST-02', 'AST-03', 'FLOW-05'], severity: 'Trung bình', module: 'Trợ lý AI',
    title: 'Trợ lý AI đôi khi không đề xuất tạo phiếu dù yêu cầu đã đủ thông tin',
    steps: '1. Mở Trợ lý AI ở chế độ "Luôn xác nhận".\n2. Gửi: "Hãy tạo phiếu hỗ trợ ngay, không cần hỏi thêm: danh mục Kết nối VPN, phiên bản client OpenVPN 4.2, dòng lỗi Connection timeout, tiêu đề ...".',
    expected: 'Trợ lý đưa ra đề xuất tạo phiếu kèm nút "Xác nhận" trong mọi lần thử.',
    actual: 'Một số lần trợ lý trả lời "Mình chưa tạo được phiếu trong lượt này. Bạn có thể nhắn “làm tiếp”…" hoặc hỏi lại thông tin đã cung cấp, không có nút Xác nhận. Trong lượt chạy sạch: AST-02, AST-03 và FLOW-05 đều lỗi lần đầu; chạy lại thì đạt (FLOW-05 lỗi thêm một lần nữa trước khi đạt). Phản hồi của mô hình không ổn định giữa các lần.',
    proposal: 'Rà lại lời nhắc hệ thống và ngân sách bước của agent cho công cụ tạo phiếu; tự tiếp tục lượt khi đã đủ thông tin thay vì dừng lại và yêu cầu người dùng gõ "làm tiếp".',
  },
  {
    id: 'OBS-005', tests: ['DATA-01'], severity: 'Ghi nhận', module: 'Báo cáo và dữ liệu',
    title: 'Số liệu "Giờ xử lý trung bình" trên Metabase âm (-38,4 giờ) do dữ liệu kiểm thử',
    steps: 'Mở /bao-cao bằng Manager sau khi chạy bộ kiểm thử.',
    expected: 'Giờ xử lý trung bình không âm.',
    actual: 'Hiện -38,4 giờ. Nguyên nhân là ca WF-18 dịch lùi mốc "đã giải quyết" của một phiếu thử về 8 ngày trước (trước cả mốc tạo phiếu). Đây là hệ quả của dữ liệu giả lập, không phải lỗi của sản phẩm; ghi lại để người xem báo cáo không hiểu nhầm.',
    proposal: 'Không cần sửa sản phẩm. Có thể thêm điều kiện loại thời lượng âm trong truy vấn Metabase để phòng dữ liệu bất thường.',
  },
];
