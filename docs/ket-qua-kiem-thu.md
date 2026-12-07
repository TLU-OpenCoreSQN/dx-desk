# Kết quả kiểm thử DX-Desk

## 1. Auto test — bộ kiểm thử trong source

Các bộ kiểm thử được lưu và quản lý cùng mã nguồn. GitHub Actions tự động chạy khi có pull request
và khi cập nhật các nhánh được khai báo trong [workflow CI](../.github/workflows/ci.yml).

| Nhóm auto test | Source có thể kiểm tra | Nội dung |
|---|---|---|
| Đơn vị và tích hợp | [API](../apps/api/test), [web](../apps/web/src/test), [yêu cầu thiết bị](../apps/device-request/src), [AI Agent](../apps/assistant), [PostgreSQL/PostgREST](../tools/testing/run-integration.mjs) | Build ứng dụng, quy tắc nghiệp vụ, RLS, máy trạng thái, quyền và công cụ AI |
| Hệ thống và giao diện | [Browser smoke](../tools/testing/browser-smoke.mjs), [UI audit](../tools/testing/ui-audit.mjs), [stack](../scripts/stack-test.mjs), [browser OTP](../tools/testing/stack-browser.mjs), [cài mới](../tools/testing/clean-install.mjs), [ứng dụng nền](../tools/testing/tn04-runtime.mjs) | Desktop/mobile, workflow, tệp đính kèm, OTP, hai profile cài đặt và các dịch vụ tích hợp |

**Kết quả CI tại tag `v1.0.0`: 16/16 job thành công**, commit `1a52203`, ngày 06/12/2026.
[Xem log và artifact của lượt chạy #47613321502](https://github.com/TLU-OpenCoreSQN/dx-desk/actions/runs/47613321502).
Số 16 là số job CI, không phải số testcase. Ngoài hai nhóm trên, CI còn kiểm tra REUSE, Docker Compose,
APISIX và ShellCheck. Các lệnh kiểm thử theo thành phần có tại
[CONTRIBUTING.md](../CONTRIBUTING.md#4-tests-before-opening-a-pull-request).

## 2. Manual test — bộ testcase Excel và kết quả tham chiếu

Bộ testcase Excel `BaoCao-E2E-DXDesk-2026-12-05.xlsx` gồm **201 ca / 17 nhóm chức năng**,
có bước thực hiện, kết quả mong đợi, kết quả thực tế và trạng thái để đối chiếu khi kiểm thử manual.
Trang này chỉ công bố kết quả tổng hợp; không đưa file Excel lên kho mã.
Danh sách testcase và ma trận vai trò xem tại [kế hoạch kiểm thử](ke-hoach-e2e.md).

| Tổng số ca | Đạt | Lỗi | Bị chặn | Tỷ lệ đạt |
|---:|---:|---:|---:|---:|
| **201** | **196** | **4** | **1** | **97,51%** |

**Nguồn số liệu:** báo cáo ngày 05/12/2026 ghi phương pháp thực thi bằng Playwright 1.62.1 / Chromium,
Node.js v24.11.1, trên `b096450` của `develop-quyennnv` kèm **5 tệp chưa commit**.
Đây là kết quả tham chiếu của bộ testcase, không phải xác nhận một lượt chạy tay độc lập hay
nghiệm thu đầy đủ trên tag `v1.0.0`. Ca bị chặn không được tính là đạt.

| Nhóm chức năng | Tổng | Đạt | Lỗi | Bị chặn |
|---|---:|---:|---:|---:|
| Xác thực và phân quyền | 16 | 16 | 0 | 0 |
| Khung giao diện | 9 | 9 | 0 | 0 |
| Tạo phiếu | 13 | 13 | 0 | 0 |
| Danh sách và chi tiết phiếu | 10 | 9 | 1 | 0 |
| Máy trạng thái phiếu | 18 | 18 | 0 | 0 |
| Hàng đợi và phê duyệt | 11 | 11 | 0 | 0 |
| SLA | 5 | 5 | 0 | 0 |
| Tệp đính kèm | 8 | 8 | 0 | 0 |
| Tri thức và tự phục vụ | 4 | 4 | 0 | 0 |
| Thiết bị | 12 | 12 | 0 | 0 |
| Thông báo | 24 | 24 | 0 | 0 |
| Tài khoản và mật khẩu | 22 | 20 | 2 | 0 |
| Trợ lý AI | 13 | 12 | 0 | 1 |
| Tự động hóa | 9 | 9 | 0 | 0 |
| Báo cáo và dữ liệu | 7 | 7 | 0 | 0 |
| Bảo mật | 10 | 10 | 0 | 0 |
| Kịch bản đầu cuối | 10 | 9 | 1 | 0 |
| **Tổng** | **201** | **196** | **4** | **1** |

### Các ca chưa đạt trong báo cáo tham chiếu

| Testcase | Ưu tiên | Kết quả ghi nhận ngày 05/12/2026 |
|---|---|---|
| LS-09 | P1 | Thứ tự sự kiện trên dòng thời gian khi trùng mốc thời gian chưa đúng (BUG-001) |
| ACC-09 | P0 | Thứ tự họ tên sau khi sửa tài khoản chưa đúng (BUG-002) |
| ACC-19 | P1 | Thiếu thông báo cho Admin khi nhập tài khoản (BUG-003) |
| FLOW-06 | P0 | Luồng nhập tài khoản thiếu thông báo Admin tương ứng (cùng BUG-003) |
| AST-11 | P2 | Bị chặn do không có micro; chỉ xác nhận nút nhập giọng nói hiện diện |

Bốn testcase lỗi tương ứng ba mã lỗi; hai testcase lỗi có ưu tiên P0.
Các chỉnh sửa sau lượt chạy không thay đổi kết quả lịch sử này. CI xanh không thay thế việc chạy lại
toàn bộ bộ testcase hoặc xác nhận manual của người kiểm thử. Khi kiểm tra lại, ghi rõ SHA, môi trường,
kết quả và người xác nhận cho lượt mới.
