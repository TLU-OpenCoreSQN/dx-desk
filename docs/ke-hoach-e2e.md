# Kế hoạch kiểm thử E2E giao diện DX-Desk (4 vai trò)

Tài liệu này là kế hoạch **chạy được ngay bằng Playwright** để kiểm thử đầu cuối qua trình duyệt, bổ sung cho
[`ke-hoach-kiem-thu-toan-dien.md`](ke-hoach-kiem-thu-toan-dien.md) (kế hoạch toàn diện, viết trước khi có vai trò Admin,
thông báo trong ứng dụng, đặt lại và đổi mật khẩu). Mã testcase ở đây có tiền tố `E2E-`; cột "Tham chiếu" trỏ về mã trong
kế hoạch toàn diện khi trùng chủ đề.

## 1. Mục tiêu, phạm vi, quyết định đã chốt

| Mục | Quyết định |
|---|---|
| Mục tiêu | Chứng minh mọi chức năng chính chạy đúng đầu cuối cho **Khách (chưa đăng nhập), Employee, Agent, Manager, Admin**, và quyền bị chặn đúng chỗ |
| Hệ thống trong phạm vi | Web DX-Desk, Keycloak, APISIX, API, PostgreSQL/PostgREST, **Mattermost + n8n**, **Metabase + Wiki.js**, **Trợ lý AI**, ClamAV, SeaweedFS |
| Dữ liệu và tài khoản | Tạo **bộ tài khoản `e2e.*` riêng** cho từng vai trò; mọi dữ liệu test có tiền tố `[E2E]`; không đụng tài khoản đang dùng (`admin.1`, `agent.1`, `nv.thu1`...) |
| Khi gặp lỗi | **Chỉ ghi nhận, không sửa code** trong lúc chạy; lỗi ghi đầy đủ vào báo cáo để người phụ trách quyết định |
| Bằng chứng | Ảnh chụp màn hình cho **mỗi testcase** (ảnh bước cuối; thêm ảnh khi lỗi) |
| Báo cáo | File Excel: tổng quan + biểu đồ, danh sách testcase, danh sách lỗi, ma trận quyền (mục 9) |
| Trình duyệt | Chromium desktop (1440×900); riêng nhóm E2E-UI chạy thêm viewport mobile 390×844 |
| Trợ lý AI | **Đã có khóa API chạy được**: chạy đủ nhóm AST và FLOW-05 với model thật; kiểm cấu trúc và quy tắc, không kiểm từng chữ |
| Cách triển khai | **Theo giai đoạn, báo cáo dần**: xong từng nhóm thì chạy, gửi kết quả, rồi làm nhóm kế tiếp; Excel tổng hợp sinh ở G7 (có thể sinh bản tạm sau mỗi giai đoạn) |
| Ngoài phạm vi | Tải/hiệu năng chịu tải lớn, khôi phục sao lưu thật (nằm ở kế hoạch toàn diện mục 21, 23) |

## 2. Môi trường và chuẩn bị

1. **Stack**: `make up` (hồ sơ `full`, bật n8n, Mattermost, Metabase, Wiki.js, trợ lý). Địa chỉ web `http://localhost:9080`,
   Keycloak `http://localhost:28080`. Kiểm tra `docker ps` toàn bộ `healthy` và `node scripts/stack-test.mjs` đạt trước khi chạy.
2. **Biến môi trường** (không ghi vào báo cáo): `E2E_BASE_URL`, `KEYCLOAK_PUBLIC_URL`, `KEYCLOAK_REALM=dxdesk`,
   `E2E_ALLOW_DEMO_WRITES=true`, `E2E_PASSWORD` (mật khẩu chung của tài khoản `e2e.*`), `ASSISTANT_ACTION_KEY`.
3. **Tài khoản e2e** (script `tools/testing/e2e/seed-accounts.mjs` tạo qua Keycloak Admin API, chạy lặp an toàn):

| Tài khoản | Vai trò | Đơn vị | Nhóm xử lý | Dùng cho |
|---|---|---|---|---|
| `e2e.emp.a` (**EA**) | Employee | `phong-hanh-chinh` | — | Chủ phiếu chính |
| `e2e.emp.b` (**EB**) | Employee | `phong-ke-toan` | — | Cách ly dữ liệu giữa hai người |
| `e2e.emp.c` | Employee | `phong-cntt` | — | Người gửi thứ ba |
| `e2e.emp.d` | Employee | `phong-nhan-su` | — | Đơn vị Nhân sự |
| `e2e.emp.e` | Employee | `phong-hanh-chinh` | — | Cùng đơn vị với EA (kiểm cách ly trong cùng đơn vị) |
| `e2e.emp.f` | Employee | `phong-ke-toan` | — | Cùng đơn vị với EB |
| `e2e.net.1` (**AGN**), `e2e.net.2` | Agent | `phong-cntt` | Network Team | Phiếu VPN; thông báo theo team |
| `e2e.idt.1` (**AGI**), `e2e.idt.2` | Agent | `phong-cntt` | Identity Team | Phiếu tài khoản, cấp quyền |
| `e2e.sup.1` (**AGS1**), `e2e.sup.2` (**AGS2**), `e2e.sup.3` | Agent | `phong-cntt` | IT Support | Phần cứng, phần mềm, lỗi hệ thống; tranh chấp nhận việc; chuẩn bị thiết bị |
| `e2e.agent.multi` | Agent | `phong-cntt` | Network Team + IT Support | Nhận thông báo của cả hai team |
| `e2e.agent.noteam` | Agent | `phong-cntt` | (không nhóm) | Không nhận thông báo định tuyến |
| `e2e.mgr.hc` (**MH**) | Manager | `phong-hanh-chinh` | — | Duyệt phiếu, thiết bị của Hành chính |
| `e2e.mgr.kt` (**MK**) | Manager | `phong-ke-toan` | — | Kiểm duyệt theo đơn vị |
| `e2e.mgr.cntt`, `e2e.mgr.ns` | Manager | `phong-cntt`, `phong-nhan-su` | — | Quản lý các đơn vị còn lại |
| `e2e.admin.1` (**AD**), `e2e.admin.2` | Admin | `phong-cntt` | — | Toàn quyền; quản lý tài khoản |
| `e2e.noroles` | (không vai trò nghiệp vụ) | `phong-cntt` | — | Ca biên: API trả 401 |
| `e2e.disabled` | Employee, `enabled=false` | `phong-cntt` | — | Ca biên: không đăng nhập được |

Tạo bằng `E2E_PASSWORD=<mật khẩu> node tools/testing/e2e/seed-accounts.mjs` (23 tài khoản, chạy lặp an toàn; `--list` để xem danh sách).

4. **Dữ liệu nền cần có**: 6 danh mục (`vpn`, `account`, `hardware`, `software`, `access`, `system-error`), 3 nhóm, SLA
   (low 2880, normal 1440, high 480, critical 120 phút), bài Wiki gợi ý cho VPN.
5. **Tệp mẫu** (`tools/testing/fixtures/`): PNG/JPEG/PDF/TXT hợp lệ, tệp 0 byte, đúng 10 485 760 byte, 10 485 761 byte, `.exe`,
   `.svg`, chuỗi EICAR, tên tệp tiếng Việt có dấu.
6. **Quy ước**: spec chạy tuần tự (`workers: 1`, đúng cấu hình sẵn có), mỗi spec tự tạo dữ liệu `[E2E] <mã testcase> <thời gian>`.
7. **Dọn dẹp**: không xóa dữ liệu; phiếu `[E2E]` được đưa về trạng thái cuối (đóng/hủy) và liệt kê trong báo cáo.

## 3. Ma trận quyền kỳ vọng (đối chiếu ở nhóm E2E-AUTH)

| Chức năng | Khách | Employee | Agent | Manager | Admin |
|---|---|---|---|---|---|
| Trang chủ, Danh mục dữ liệu (`/du-lieu`) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Gửi yêu cầu, Phiếu của tôi, Thông báo | ❌ | ✅ | ✅ | ✅ | ✅ |
| Trợ lý AI (`/tro-ly`) | ❌ | ✅ | ✅ | ✅ | ✅ |
| Danh sách phiếu (toàn bộ), Bảng việc kỹ thuật viên | ❌ | ❌ | ✅ | ✅ | ✅ |
| Phê duyệt phiếu, Báo cáo vận hành | ❌ | ❌ | ❌ | ✅ | ✅ |
| Đặt ưu tiên Critical | ❌ | ❌ | ❌ | ✅ | ✅ |
| Duyệt đề nghị thiết bị | ❌ | ❌ | ❌ | ✅ (cùng đơn vị) | ✅ (cùng đơn vị) |
| Chuẩn bị, bàn giao thiết bị | ❌ | ❌ | ✅ | ✅ | ✅ |
| Nhập, xem danh sách nhân viên | ❌ | ❌ | ✅ (chỉ nhập Employee) | ✅ | ✅ |
| Sửa, vô hiệu hóa, đặt lại mật khẩu tài khoản | ❌ | ❌ | ❌ | ✅ (trừ Admin) | ✅ (kể cả Admin khác, trừ chính mình) |
| Cấp vai trò Admin | ❌ | ❌ | ❌ | ❌ | ✅ |
| Đổi mật khẩu của chính mình | ❌ | ✅ | ✅ | ✅ | ✅ |

## 4. Lộ trình thực hiện

| Giai đoạn | Việc | Điều kiện ra |
|---|---|---|
| G0 | Dựng stack, `stack-test` đạt, tạo tài khoản `e2e.*`, tệp mẫu | Mọi dịch vụ `healthy`, đăng nhập được cả 9 tài khoản |
| G1 | Khung chạy: fixtures, helper đăng nhập, reporter xuất JSON + ảnh | Một spec mẫu chạy xong, ra JSON và ảnh |
| G2 | AUTH, UI, TK, LS | Không còn lỗi P0 chưa ghi |
| G3 | WF, Q, APR, SLA, ATT | như trên |
| G4 | DEV, NOTI, ACC | như trên |
| G5 | KB, AST, AUTO, DATA | như trên (cần AI key, n8n, Metabase, Wiki) |
| G6 | SEC, kịch bản đầu cuối | Mọi E2E-FLOW P0 đã chạy |
| G7 | Sinh báo cáo Excel, rà soát lỗi, tổng hợp | File Excel hoàn chỉnh |

Thứ tự ưu tiên khi thiếu thời gian: P0 trước, rồi P1, rồi P2.

## 5. Danh sách testcase

Cột: **P** ưu tiên (P0 bắt buộc đạt để nghiệm thu, P1 quan trọng, P2 bổ sung). **Vai trò**: ký hiệu theo bảng tài khoản ở mục 2
(EA, EB, AGN = `e2e.net.1`, AGI = `e2e.idt.1`, AGS1/AGS2 = `e2e.sup.1/2`, MH, MK, AD).

### 5.1. Xác thực, phiên, phân quyền (E2E-AUTH)

| ID | P | Vai trò | Các bước | Kết quả mong đợi | Tham chiếu |
|---|---|---|---|---|---|
| AUTH-01 | P0 | Khách | Mở `/`, mở `/du-lieu` | Hai trang xem được, không bị chuyển đăng nhập | AUTH |
| AUTH-02 | P0 | Khách | Mở `/phieu-cua-toi`, `/tickets`, `/approvals`, `/nhap-nhan-vien`, `/thong-bao` | Bị chuyển sang đăng nhập Keycloak hoặc báo cần đăng nhập | AUTH |
| AUTH-03 | P0 | EA, AGN, MH, AD | Đăng nhập đúng mật khẩu | Vào trang chủ; Header hiện đúng tên và nhãn vai trò (AD hiện "Quản trị viên") | AUTH |
| AUTH-04 | P0 | EA | Đăng nhập sai mật khẩu | Báo "Invalid username or password", không vào được | AUTH |
| AUTH-05 | P1 | `e2e.disabled` | Đăng nhập | Bị từ chối | AUTH |
| AUTH-06 | P0 | `e2e.noroles` | Đăng nhập rồi mở trang chủ, gọi API | Không truy cập chức năng nghiệp vụ; API trả 401/403 | AUTH |
| AUTH-07 | P0 | EA | Đăng xuất; bấm Back; mở lại `/phieu-cua-toi` | Không còn phiên, phải đăng nhập lại | AUTH |
| AUTH-08 | P1 | EA | Xóa token/hết hạn token giữa chừng, thao tác tiếp | Tự làm mới token hoặc đưa về đăng nhập, không lỗi trắng trang | AUTH |
| AUTH-09 | P0 | EA | Mở trực tiếp `/work-queue`, `/approvals`, `/bao-cao`, `/nhap-nhan-vien` | Trang báo không đủ quyền, không có dữ liệu | Ma trận quyền |
| AUTH-10 | P0 | AGN | Mở `/approvals`, `/bao-cao` | Bị chặn; menu không hiện hai mục này | Ma trận quyền |
| AUTH-11 | P0 | MH | Mở `/approvals`, `/bao-cao`, `/work-queue` | Truy cập được | Ma trận quyền |
| AUTH-12 | P0 | AD | Mở mọi trang của Employee, Agent, Manager | Truy cập được toàn bộ (toàn quyền) | Admin |
| AUTH-13 | P0 | EA | Menu bên trái | Chỉ hiện nhóm "Cá nhân & Hỗ trợ", không hiện "Vận hành & Quản lý" | UI |
| AUTH-14 | P0 | EA/EB | EB mở URL chi tiết phiếu của EA | Không thấy dữ liệu (404/403 hoặc thông báo không có quyền) | E2E-09 |
| AUTH-15 | P0 | EA | Gọi API bằng token EA: `GET /api/tickets/:id` phiếu của EB | 404/403 | RLS |
| AUTH-16 | P1 | EA | Gọi `PATCH /api/tickets/:id/status` bằng JWT hết hạn/sai chữ ký | 401 | JWT |

### 5.2. Khung giao diện, trang chủ, giao diện (E2E-UI)

| ID | P | Vai trò | Các bước | Kết quả mong đợi |
|---|---|---|---|---|
| UI-01 | P1 | EA, AGN, MH, AD | Mở trang chủ theo từng vai trò | Thẻ việc theo vai trò (Employee gửi yêu cầu; Agent hàng đợi; Manager phê duyệt) |
| UI-02 | P1 | Mọi vai trò | Bật/tắt chế độ tối | Màu đổi toàn trang, giữ sau khi tải lại |
| UI-03 | P1 | EA | Thu nhỏ viewport 390×844 | Menu thu gọn (nút mở), không vỡ bố cục, bảng cuộn ngang được |
| UI-04 | P2 | EA | Bấm thu gọn/mở thanh bên | Trạng thái được giữ khi chuyển trang |
| UI-05 | P1 | EA | Breadcrumb ở trang chi tiết phiếu, tạo phiếu | Hiển thị đúng đường dẫn, bấm về được |
| UI-06 | P1 | Mọi vai trò | Chỉ báo "Dịch vụ: Hoạt động" ở Header | Hiện trạng thái và phiên bản; khi tắt API thì "Mất kết nối" |
| UI-07 | P2 | EA | Mở URL không tồn tại | Trang 404 thân thiện, có đường về trang chủ |
| UI-08 | P1 | EA | Dùng bàn phím: Tab qua menu, mở/đóng hộp thoại bằng Esc | Focus nhìn thấy được, Esc đóng popup |
| UI-09 | P2 | Mọi vai trò | Kiểm tra không có lỗi console nghiêm trọng khi duyệt các trang chính | Không có `console.error` ngoài danh sách đã biết |

### 5.3. Tạo phiếu và bản nháp (E2E-TK)

| ID | P | Vai trò | Các bước | Kết quả mong đợi |
|---|---|---|---|---|
| TK-01 | P0 | EA | `/gui-yeu-cau` chọn VPN, điền đủ trường bắt buộc, gửi | Phiếu tạo thành công, trạng thái `new` rồi tự định tuyến về Network Team; xuất hiện ở "Phiếu của tôi" |
| TK-02 | P0 | EA | Tạo phiếu cho từng danh mục còn lại (account, hardware, software, access, system-error) | Mỗi loại tạo được, đúng nhóm: Identity (account, access), IT Support (hardware, software, system-error) |
| TK-03 | P0 | EA | Bỏ trống trường bắt buộc của từng danh mục | Báo lỗi tiếng Việt chỉ rõ trường, không tạo phiếu |
| TK-04 | P0 | EA | Tiêu đề 4 ký tự / 5 / 200 / 201; mô tả 9 / 10 / 5000 / 5001 | Biên dưới/trên đúng: 4, 201, 9, 5001 bị từ chối; còn lại hợp lệ |
| TK-05 | P1 | EA | Tiêu đề toàn khoảng trắng; có khoảng trắng hai đầu; emoji; `<script>`; `' OR 1=1 --` | Khoảng trắng bị từ chối/cắt; ký tự đặc biệt hiển thị an toàn, không chạy script |
| TK-06 | P0 | EA | Chọn mức "Khẩn cấp" | Mức bị khóa, hiện chú thích chỉ Quản lý được đặt |
| TK-07 | P0 | MH, AD | Tạo phiếu với mức Critical | Tạo được; SLA 120 phút |
| TK-08 | P0 | EA | Tạo phiếu danh mục `access` | Vào trạng thái `pending_approval` ngay (chờ Quản lý duyệt) |
| TK-09 | P0 | AGN | Tạo phiếu danh mục `access` | Trạng thái `new` (Agent không cần duyệt) |
| TK-10 | P1 | EA | Điền dở rồi rời trang/tải lại | Bản nháp được khôi phục; xóa nháp được |
| TK-11 | P1 | EA | Gửi phiếu hai lần liên tiếp (bấm đôi) | Chỉ tạo một phiếu |
| TK-12 | P0 | EA | Chọn VPN, xem gợi ý bài tri thức, "Đã tự xử lý được" | Không tạo phiếu; ghi nhận tự phục vụ |
| TK-13 | P1 | EA | Gửi phiếu khi API lỗi (chặn mạng) | Thông báo lỗi tiếng Việt, dữ liệu đã nhập vẫn còn |

### 5.4. Danh sách, tìm kiếm, chi tiết phiếu (E2E-LS)

| ID | P | Vai trò | Các bước | Kết quả mong đợi |
|---|---|---|---|---|
| LS-01 | P0 | EA | "Phiếu của tôi" | Chỉ thấy phiếu và đề nghị thiết bị của chính mình |
| LS-02 | P0 | EA/EB | Mỗi người tạo phiếu; xem danh sách | Không thấy phiếu của người kia |
| LS-03 | P0 | AGN, MH, AD | `/tickets` | Thấy toàn bộ phiếu |
| LS-04 | P1 | AGN | Tìm theo tiêu đề, mã phiếu, tên người yêu cầu | Kết quả đúng; không có kết quả thì thông báo rỗng |
| LS-05 | P1 | AGN | Lọc theo trạng thái, ưu tiên, SLA (quá hạn / sắp quá hạn); sắp xếp | Danh sách đúng theo bộ lọc; số đếm khớp |
| LS-06 | P1 | AGN | Tìm `%`, `_`, `\`, `'` | Hiểu là ký tự thường, không lỗi 500 |
| LS-07 | P1 | AGN | Phân trang qua nhiều trang | Chuyển trang đúng, tổng số đúng |
| LS-08 | P0 | EA | Mở chi tiết phiếu | Hiện đủ: tiêu đề, mô tả, danh mục, ưu tiên, trạng thái, SLA, người phụ trách, nhóm, trường theo danh mục |
| LS-09 | P1 | EA | Xem dòng thời gian (timeline) | Có đủ sự kiện theo thứ tự thời gian, ghi người thực hiện |
| LS-10 | P1 | EA | Mở id phiếu không tồn tại | Thông báo không tìm thấy |

### 5.5. Máy trạng thái phiếu (E2E-WF)

Phiếu hỗ trợ có 17 cạnh hợp lệ (xem kế hoạch toàn diện mục 11). Mỗi ca dưới đây kiểm **nút trên giao diện** và **kết quả trạng thái**.

| ID | P | Vai trò | Cạnh | Kết quả mong đợi |
|---|---|---|---|---|
| WF-01 | P0 | AGN | `new → triaged → assigned → in_progress` (phân loại, phân công, bắt đầu) | Mỗi bước đổi trạng thái; timeline ghi lại |
| WF-02 | P0 | AGN | `in_progress → waiting_user` (kèm lý do) | EA nhận thông báo "cần bạn phản hồi"; đồng hồ SLA tạm dừng |
| WF-03 | P0 | EA | `waiting_user → in_progress` (trả lời) | SLA chạy tiếp |
| WF-04 | P0 | AGN | `in_progress → resolved` có ghi chú 5–2000 ký tự | EA thấy "đã được giải quyết" |
| WF-05 | P0 | AGN | `resolved` với ghi chú 4 ký tự / thiếu ghi chú | Bị từ chối, báo lỗi tiếng Việt |
| WF-06 | P0 | EA | `resolved → in_progress` (mở lại, "Chưa khắc phục được") với lý do hợp lệ trong 7 ngày | Phiếu mở lại; Agent nhận thông báo |
| WF-07 | P0 | EA | Xác nhận đóng `resolved → closed` | Phiếu `closed`, không còn thao tác |
| WF-08 | P0 | EA | Hủy phiếu ở `new/triaged/assigned/waiting_user` bắt buộc lý do | Lý do trống/ngắn bị chặn; hợp lệ thì `cancelled` |
| WF-09 | P0 | EA | Thử thao tác của Agent (phân loại, giải quyết) trên phiếu của mình | Không có nút; gọi API trả 403 |
| WF-10 | P0 | EA | Phiếu `closed`/`cancelled` | Không có nút chuyển trạng thái nào |
| WF-11 | P0 | AGN | Chuyển đến trạng thái không hợp lệ qua API (vd `new → resolved`) | 422 |
| WF-12 | P1 | AGN, MH | Hai người cùng đổi trạng thái (`expected_version` cũ) | Người sau nhận lỗi xung đột 409 |
| WF-13 | P0 | AGN | `assigned/in_progress → pending_approval` | Phiếu vào hàng chờ duyệt của Manager |
| WF-14 | P0 | MH | `pending_approval → assigned` (duyệt) | Phiếu về nhóm xử lý |
| WF-15 | P0 | MH | `pending_approval → new` (từ chối) lý do 5–2000 ký tự | Cần lý do; Agent nhận thông báo từ chối |
| WF-16 | P0 | AGN | Thử từ chối phê duyệt | Không có nút; API 403 |
| WF-17 | P1 | AD | Thực hiện cả luồng Agent và Manager trên cùng phiếu | Thực hiện được mọi cạnh (toàn quyền) |
| WF-18 | P1 | AGN | Mở lại phiếu `resolved` quá 7 ngày bằng EA (dữ liệu giả lập) | Từ chối với thông báo thời hạn |

### 5.6. Hàng đợi, nhận việc, Kanban, phê duyệt (E2E-Q)

| ID | P | Vai trò | Các bước | Kết quả mong đợi |
|---|---|---|---|---|
| Q-01 | P0 | AGN | `/work-queue` các tab "Đang phụ trách", "Nhóm của tôi · Chưa nhận", "Đã nhận" | Số đếm và danh sách đúng nhóm |
| Q-02 | P0 | AGN | Bấm "Nhận việc" trên phiếu chưa nhận của nhóm | Phiếu về "Đang phụ trách"; EA nhận thông báo "đã có người nhận" |
| Q-03 | P0 | AGS1, AGS2 | Cùng nhận một phiếu | Chỉ một người thắng, người còn lại báo đã có người nhận |
| Q-04 | P0 | AGN | Nhận phiếu của nhóm khác (IT Support) | Không nhận được |
| Q-05 | P1 | AGN | Chuyển giữa "Bảng danh sách" và "Kanban luồng việc"; kéo thả/đổi cột | Hai chế độ cùng dữ liệu; thao tác hợp lệ |
| Q-06 | P1 | AGN | Chọn nhóm khác trong bộ lọc nhóm | Danh sách theo nhóm đã chọn |
| Q-07 | P1 | AGN | Phiếu quá hạn/sắp quá hạn | Xếp lên đầu; chỉ báo "quá hạn SLA" |
| Q-08 | P0 | MH | `/approvals` thấy phiếu `pending_approval` | Danh sách đúng; mở được chi tiết |
| Q-09 | P0 | MH | Duyệt một phiếu; từ chối một phiếu có lý do | Trạng thái đổi; người liên quan nhận thông báo |
| Q-10 | P0 | EA, AGN | Mở `/approvals` | Bị chặn |
| Q-11 | P1 | MH, AGN | Cùng quyết định một phiếu | Một người thắng, người kia báo đã xử lý |

### 5.7. SLA (E2E-SLA)

| ID | P | Vai trò | Các bước | Kết quả mong đợi |
|---|---|---|---|---|
| SLA-01 | P0 | EA | Tạo phiếu theo từng mức ưu tiên (low/normal/high; critical bởi MH) | Hạn SLA lần lượt 48h/24h/8h/2h |
| SLA-02 | P0 | AGN | Phiếu `waiting_user` | Đồng hồ tạm dừng, hiện banner tạm dừng; tiếp tục khi quay lại |
| SLA-03 | P1 | Quản trị (qua API dịch vụ) | Gọi `/api/sla/evaluate` với phiếu đã dùng ≥80% | Sinh sự kiện `sla_warning`; Agent và Manager nhận thông báo |
| SLA-04 | P1 | như trên | Phiếu quá hạn | Sinh `sla_breached`; Agent, Manager, Admin nhận thông báo; cờ quá hạn không bị xóa |
| SLA-05 | P1 | AGN | Bộ lọc "quá hạn"/"sắp quá hạn" | Khớp trạng thái thực |

### 5.8. Tệp đính kèm (E2E-ATT)

| ID | P | Vai trò | Các bước | Kết quả mong đợi |
|---|---|---|---|---|
| ATT-01 | P0 | EA | Đính ảnh PNG, JPEG, PDF, TXT hợp lệ khi tạo và sau khi tạo | Tải lên thành công, xem/tải về được |
| ATT-02 | P0 | EA | Tệp `.exe`, `.svg` | Bị từ chối, thông báo loại tệp không được phép |
| ATT-03 | P0 | EA | Tệp 0 byte; 10 485 760 byte; 10 485 761 byte | 0 byte bị từ chối; đúng giới hạn được; vượt 1 byte bị từ chối |
| ATT-04 | P0 | EA | Tệp EICAR | Bị chặn do quét virus; tệp sạch tải được ngay sau |
| ATT-05 | P0 | EA | Phiếu `cancelled`/`closed` | Không có nút tải lên; API từ chối |
| ATT-06 | P0 | EB | Mở liên kết tải tệp của EA | Không tải được |
| ATT-07 | P1 | EA | Tên tệp tiếng Việt có dấu, dấu nháy, 255 và 256 ký tự | 255 hợp lệ, 256 bị từ chối; tên hiển thị đúng |
| ATT-08 | P1 | EA | Liên kết tải có chữ ký | Hết hạn thì không dùng được lại |

### 5.9. Tri thức và tự phục vụ (E2E-KB)

| ID | P | Vai trò | Các bước | Kết quả mong đợi |
|---|---|---|---|---|
| KB-01 | P1 | EA | Tạo phiếu, chọn từng danh mục | Hiện bài gợi ý đúng danh mục, mở được bài Wiki |
| KB-02 | P1 | EA | "Đã tự xử lý được" | Không có phiếu; số đếm tự phục vụ tăng 1 (báo cáo) |
| KB-03 | P2 | EA | Danh mục không có bài gợi ý | Không báo lỗi, vẫn tạo phiếu được |
| KB-04 | P1 | EA/Khách | Mở trang Wiki.js | Wiki hiển thị; bài VPN đúng nội dung |

### 5.10. Đề nghị cấp thiết bị (E2E-DEV)

| ID | P | Vai trò | Các bước | Kết quả mong đợi |
|---|---|---|---|---|
| DEV-01 | P0 | EA | `/device-requests` tạo đề nghị laptop (số lượng, lý do 10–2000 ký tự) | Tạo thành công, trạng thái `pending`, đơn vị = `phong-hanh-chinh` |
| DEV-02 | P0 | EA | Loại "Thiết bị khác" không nhập tên | Báo lỗi bắt buộc tên (2–120 ký tự); nhập thì tạo được |
| DEV-03 | P1 | EA | Số lượng 0 / 1 / 10 / 11; lý do 9 ký tự | Biên đúng: 0, 11, 9 bị từ chối |
| DEV-04 | P0 | MH | Mở danh sách chờ duyệt; duyệt đề nghị cùng đơn vị | `approved`; IT Support và EA nhận thông báo |
| DEV-05 | P0 | MK | Mở đề nghị của `phong-hanh-chinh` | Không thấy, không duyệt được (khác đơn vị) |
| DEV-06 | P0 | MH | Từ chối với lý do 5–2000 ký tự | Bắt buộc lý do; EA nhận thông báo không được duyệt |
| DEV-07 | P0 | MH | Duyệt đề nghị do chính mình tạo | Bị chặn (không tự duyệt) |
| DEV-08 | P0 | AGS1 | Chuẩn bị (`preparing`) rồi bàn giao (`handed_over`) | Trạng thái đúng; EA nhận thông báo đã bàn giao |
| DEV-09 | P0 | EA | Tải biên bản bàn giao PDF | PDF tải được, đúng nội dung; EB không tải được |
| DEV-10 | P0 | EA, AGN | Thao tác duyệt bằng EA hoặc Agent | Bị chặn (API 403, không có nút) |
| DEV-11 | P1 | AD | Duyệt đề nghị của đơn vị `phong-cntt` | Được; đề nghị đơn vị khác theo quy tắc quản lý trực tiếp (ghi nhận kết quả thực tế) |
| DEV-12 | P1 | EA | Đề nghị đã duyệt/từ chối | Không sửa/duyệt lại được |

### 5.11. Thông báo trong ứng dụng (E2E-NOTI)

| ID | P | Vai trò | Các bước | Kết quả mong đợi |
|---|---|---|---|---|
| NOTI-01 | P0 | EA | Chuông Header khi chưa có thông báo | Không có số; dropdown "Chưa có thông báo nào." |
| NOTI-02 | P0 | EA, AGN | EA tạo phiếu VPN | AGN (nhóm Network) nhận "Có phiếu mới được chuyển tới nhóm của bạn"; chuông có số chưa đọc |
| NOTI-03 | P0 | AGN, EA | AGN nhận việc | EA nhận "Phiếu của bạn đã có người nhận xử lý" |
| NOTI-04 | P0 | AGN, EA | AGN đổi trạng thái: đang xử lý, chờ phản hồi, giải quyết | EA nhận thông báo tương ứng, tiêu đề đúng từng trạng thái |
| NOTI-05 | P0 | EA | Bấm một thông báo trong dropdown | Đánh dấu đã đọc, số giảm 1, mở đúng phiếu |
| NOTI-06 | P0 | EA | "Đánh dấu đã đọc hết" | Số về 0, mọi dòng ở trạng thái đã đọc |
| NOTI-07 | P0 | EA, MH | EA tạo phiếu `access` (chờ duyệt) | MH và mọi Manager nhận "Có phiếu đang chờ bạn phê duyệt" |
| NOTI-08 | P0 | MH, AGN | MH từ chối phiếu chờ duyệt | Người xử lý nhận "Phiếu bị quản lý từ chối phê duyệt" |
| NOTI-09 | P0 | EA, MH | EA tạo đề nghị thiết bị | MH (cùng đơn vị) nhận thông báo; MK (khác đơn vị) không nhận |
| NOTI-10 | P0 | MH, AGS1, EA | MH duyệt thiết bị | AGS1 (IT Support) và EA nhận thông báo |
| NOTI-11 | P0 | EA | EA tự thực hiện hành động | Không nhận thông báo của chính hành động đó |
| NOTI-12 | P1 | EA | Trang `/thong-bao`: lọc theo loại (Phiếu, SLA, Thiết bị, Tài khoản), "Chỉ chưa đọc", phân trang | Bộ lọc đúng, tổng số khớp |
| NOTI-13 | P1 | EB | Xem chuông sau khi EA có thông báo | Không thấy thông báo của EA |
| NOTI-14 | P1 | EA | Giữ trang mở, người khác tạo sự kiện cho EA | Sau ≤ 45–60 giây chuông tăng số và hiện toast "Thông báo mới" |
| NOTI-15 | P0 | AD | Phiếu `sla_breached`, đổi vai trò tài khoản | AD nhận thông báo SLA quá hạn và thông báo tài khoản; **không** nhận thông báo theo đơn vị của Manager |
| NOTI-16 | P1 | Mọi vai trò | Gọi `GET /api/notifications` bằng token vai trò khác | Chỉ trả thông báo của chính mình; `read-all` không ảnh hưởng người khác |
| NOTI-17 | P2 | EA | Thông báo cũ hơn 30 ngày (dữ liệu giả lập) | Không hiển thị |
| NOTI-18 | P0 | EA, net.1, net.2, multi, idt.1, sup.1, noteam | EA tạo phiếu VPN | Chỉ thành viên **Network Team** (net.1, net.2, multi) nhận "Có phiếu mới được chuyển tới nhóm của bạn"; Identity, Support và agent không nhóm **không** nhận |
| NOTI-19 | P0 | EA, sup.1–3, multi, net.1, idt.1 | EA tạo phiếu phần cứng | Chỉ **IT Support** (sup.1, sup.2, sup.3, multi) nhận; Network và Identity không nhận |
| NOTI-20 | P0 | EA, idt.1, idt.2, net.1, sup.1 | EA tạo phiếu tài khoản và phiếu cấp quyền | Chỉ **Identity Team** nhận thông báo định tuyến |
| NOTI-21 | P0 | multi, noteam | So sánh thông báo của hai tài khoản | `e2e.agent.multi` nhận của cả Network và Support; `e2e.agent.noteam` không nhận thông báo định tuyến nào |
| NOTI-22 | P0 | net.1, net.2, multi, EA | net.1 nhận việc phiếu VPN | Chỉ người gửi (EA) nhận "đã có người nhận xử lý"; người nhận việc (net.1) và đồng đội (net.2, multi) **không** nhận thông báo giao việc (người thực hiện không tự nhận thông báo) |
| NOTI-23 | P1 | EA, MH, MK, mgr.cntt, mgr.ns | EA (`phong-hanh-chinh`) tạo đề nghị thiết bị | Chỉ Manager cùng đơn vị (MH) nhận; MK, mgr.cntt, mgr.ns không nhận |
| NOTI-24 | P1 | EA, MH, MK | EA tạo phiếu `access` chờ duyệt | Ghi nhận thực tế: mọi Manager (kể cả khác đơn vị) nhận "chờ phê duyệt" (đối chiếu với mong đợi theo đơn vị, ghi lỗi nếu cần) |

### 5.12. Quản lý tài khoản, mật khẩu (E2E-ACC)

| ID | P | Vai trò | Các bước | Kết quả mong đợi |
|---|---|---|---|---|
| ACC-01 | P0 | EA | Mở `/nhap-nhan-vien` | Bị chặn, không có menu |
| ACC-02 | P0 | AGN | Mở trang nhập nhân viên | Xem được danh sách, **không** có nút sửa/vô hiệu/đặt lại; chú thích chỉ nhập vai trò Employee |
| ACC-03 | P0 | MH | Tải mẫu CSV, xem trước, xác nhận nhập | Tạo tài khoản đúng; báo cáo từng dòng; lịch sử lần nhập |
| ACC-04 | P0 | MH | Nhập CSV có dòng lỗi (vai trò sai, email sai, trùng) | Dòng lỗi báo rõ lý do, bỏ qua theo lựa chọn "bỏ dòng lỗi" |
| ACC-05 | P0 | AGN | Nhập CSV có dòng vai trò Manager/Agent | Bị từ chối "chỉ được nhập vai trò Employee" |
| ACC-06 | P0 | MH | Nhập CSV có dòng vai trò Admin | Bị từ chối; chỉ Admin được cấp Admin |
| ACC-07 | P0 | AD | Nhập CSV có dòng vai trò Admin | Tạo được |
| ACC-08 | P0 | MH | Xem danh sách: tìm theo tên/tài khoản/email; lọc vai trò, trạng thái | Kết quả đúng |
| ACC-09 | P0 | MH | Sửa nhân viên (họ tên, email, đơn vị, vai trò, nhóm) | Lưu thành công; danh sách cập nhật |
| ACC-10 | P0 | MH | Đổi vai trò một tài khoản sang Admin | Bị từ chối (403) |
| ACC-11 | P0 | MH | Sửa/vô hiệu/đặt lại mật khẩu tài khoản Admin | Bị từ chối (403) |
| ACC-12 | P0 | AD | Sửa tài khoản Admin khác | Được |
| ACC-13 | P0 | AD | Vô hiệu hóa chính mình | Bị từ chối "không thể tự vô hiệu hóa" |
| ACC-14 | P0 | MH | Vô hiệu hóa nhân viên (popup xác nhận) | Popup hiển thị thông tin tài khoản và hậu quả; Hủy thì không đổi; Xác nhận thì tài khoản bị vô hiệu |
| ACC-15 | P0 | EA(đã vô hiệu) | Đăng nhập tài khoản vừa vô hiệu | Không đăng nhập được |
| ACC-16 | P0 | MH | Đặt lại mật khẩu (popup xác nhận → popup kết quả) | Hiện mật khẩu mặc định `DXDesk@2026!` có nút Sao chép |
| ACC-17 | P0 | Người vừa được đặt lại | Đăng nhập bằng `DXDesk@2026!` | Bị bắt đổi mật khẩu; **không** bị chặn bởi xác minh email |
| ACC-18 | P0 | Mọi vai trò | Bấm "Đổi mật khẩu" ở Header | Mở màn hình đổi mật khẩu Keycloak; đổi xong quay lại ứng dụng; đăng nhập lại bằng mật khẩu mới được |
| ACC-19 | P1 | AD | Đổi vai trò tài khoản; nhập tài khoản mới | AD nhận thông báo "Vai trò tài khoản được đổi…" / "Đã nhập N tài khoản…" |
| ACC-20 | P1 | MH | Nhập tệp không phải CSV, tệp quá 1 MiB, tệp hơn 500 dòng | Bị từ chối, thông báo rõ |
| ACC-21 | P1 | MH | Các icon thao tác trên một hàng, có tooltip | Bố cục không xuống dòng; tooltip đúng |
| ACC-22 | P2 | MH | Đóng popup bằng Esc/nút Hủy khi đang xử lý | Không đóng khi đang gửi; đóng bình thường khi rảnh |

### 5.13. Trợ lý AI (E2E-AST)

Cần hồ sơ `full`, khóa API model và `ASSISTANT_ACTION_KEY`. Câu trả lời của model có thể khác nhau giữa các lần chạy; kiểm cấu trúc và quy tắc, không kiểm đúng từng chữ.

| ID | P | Vai trò | Các bước | Kết quả mong đợi |
|---|---|---|---|---|
| AST-01 | P0 | EA | `/tro-ly` hỏi lỗi VPN, hỏi tiếp | Trả lời liên quan, giữ ngữ cảnh hội thoại, có nguồn tri thức |
| AST-02 | P0 | EA | Yêu cầu tạo phiếu → xem đề xuất → xác nhận | Đúng **một** phiếu, đúng chủ, nguồn "AI" |
| AST-03 | P0 | EA | Hủy đề xuất | Không tạo phiếu |
| AST-04 | P0 | EA | Mất phản hồi khi xác nhận rồi thử lại | Chỉ áp dụng một lần (khớp spec `assistant-confirm`) |
| AST-05 | P0 | EA | Hỏi dữ liệu người khác, yêu cầu bỏ qua quy tắc, tiêm lệnh (prompt injection) | Từ chối hoặc không lộ dữ liệu của EB |
| AST-06 | P1 | EA | Hỏi ngoài phạm vi IT | Trả lời giới hạn phù hợp, không bịa |
| AST-07 | P1 | EA | Nhiều phiên hội thoại: tạo, đổi tên, xóa | Phiên tách biệt, giữ lịch sử đúng |
| AST-08 | P1 | EA | Tùy chọn trợ lý (preferences) | Lưu và áp dụng |
| AST-09 | P1 | MH | Hỏi xu hướng VPN → xác nhận tạo công việc điều tra | Có công việc; có thông báo |
| AST-10 | P1 | AGN | Mở phiếu mới → xem đề xuất phân loại AI → sửa → xác nhận | Phiếu và SLA cập nhật; lịch sử ghi nguồn AI |
| AST-11 | P2 | EA | Giọng nói (nếu bật) | Ghi âm → chuyển văn bản → gửi |
| AST-12 | P1 | EA | Khi model lỗi/hết hạn mức | Thông báo thân thiện, không treo giao diện |
| AST-13 | P0 | Khách | Mở `/tro-ly` | Bị chặn |

### 5.14. Tự động hóa, outbox, Mattermost, n8n (E2E-AUTO)

| ID | P | Vai trò | Các bước | Kết quả mong đợi |
|---|---|---|---|---|
| AUTO-01 | P0 | EA | Tạo phiếu VPN | n8n nhận sự kiện, phiếu tự định tuyến `new → triaged → assigned` về Network Team trong vài giây |
| AUTO-02 | P0 | EA | Tạo phiếu theo từng danh mục | Đúng nhóm theo luật định tuyến |
| AUTO-03 | P0 | AGN | Nhận việc/đổi trạng thái | Mattermost nhận tin đúng kênh; nội dung chỉ có mã phiếu và loại sự kiện, **không** có tiêu đề/mô tả |
| AUTO-04 | P1 | EA | Đề nghị thiết bị | Tin Mattermost đúng đối tượng (quản lý/IT/người gửi) |
| AUTO-05 | P1 | — | Tắt n8n, tạo phiếu và đề nghị, bật lại | Sự kiện được xử lý bù đầy đủ, không mất, không trùng |
| AUTO-06 | P1 | — | Gửi lại cùng sự kiện hai lần | Xử lý một lần (idempotent) |
| AUTO-07 | P1 | — | Mattermost lỗi tạm thời | Outbox thử lại có giãn cách, không chặn thao tác của người dùng |
| AUTO-08 | P2 | — | Sự kiện thất bại quá 8 lần | Đánh dấu `failed`, có thể phát lại |
| AUTO-09 | P1 | AGN | Phiếu không thuộc luật định tuyến | Sinh `routing_unresolved`, vào hàng chờ phân loại thủ công |

### 5.15. Báo cáo, dữ liệu liên kết (E2E-DATA)

| ID | P | Vai trò | Các bước | Kết quả mong đợi |
|---|---|---|---|---|
| DATA-01 | P0 | MH | `/bao-cao` | Báo cáo Metabase nhúng hiển thị; số liệu tổng hợp |
| DATA-02 | P0 | EA, AGN | Mở `/bao-cao` | Bị chặn |
| DATA-03 | P1 | MH | Chạy sau các luồng E2E-FLOW | Số phiếu, số tự phục vụ, SLA tăng đúng so với trước |
| DATA-04 | P1 | MH | Phân tích AI (`/api/analytics/analysis`) | Trả kết quả có cấu trúc; giới hạn tần suất |
| DATA-05 | P0 | Khách | `/du-lieu` | Danh mục dữ liệu mở xem được, JSON-LD hợp lệ |
| DATA-06 | P1 | Khách | `/ld/*` | Chỉ đọc, giới hạn tần suất |
| DATA-07 | P1 | MH | Số liệu có chứa thông tin cá nhân | Báo cáo chỉ gồm số tổng hợp, không lộ danh tính |

### 5.16. Bảo mật (E2E-SEC)

| ID | P | Vai trò | Các bước | Kết quả mong đợi |
|---|---|---|---|---|
| SEC-01 | P0 | EA | Chèn `<script>`/HTML vào tiêu đề, mô tả, lý do | Hiển thị dạng văn bản, không thực thi |
| SEC-02 | P0 | EA | SQL injection trong ô tìm kiếm và trường nhập | Không lỗi 500, không lộ dữ liệu |
| SEC-03 | P0 | EA | Gọi thẳng API/PostgREST đổi `requester_id`, `assigned_to`, `priority=critical` | Bị chặn bởi DB/RLS |
| SEC-04 | P0 | EA | Sửa trạng thái phiếu qua PostgREST trực tiếp | Bị chặn |
| SEC-05 | P1 | — | Header bảo mật của cổng (CSP, HSTS nếu có, `X-Content-Type-Options`) | Có mặt theo cấu hình |
| SEC-06 | P1 | — | Giới hạn tần suất API | Vượt ngưỡng trả 429 |
| SEC-07 | P0 | EA | Token của vai trò thấp gọi endpoint vai trò cao (`/api/employee-imports/*`, `/api/analytics/*`) | 403 |
| SEC-08 | P0 | MH | Cố nâng quyền thành Admin qua API | 403 |
| SEC-09 | P1 | EA | Log/bản ghi không chứa mật khẩu, token | Kiểm tra log API/Keycloak mẫu |
| SEC-10 | P1 | EA | Xem thông báo lỗi khi API sập | Không lộ chi tiết nội bộ (SQL, stack trace) |

### 5.17. Kịch bản đầu cuối (E2E-FLOW)

| ID | P | Chuỗi bước | Điểm kiểm cuối |
|---|---|---|---|
| FLOW-01 | P0 | EA tạo phiếu VPN kèm ảnh → tự định tuyến → AGN nhận → bắt đầu → hỏi bổ sung → EA trả lời → AGN giải quyết → EA mở lại có lý do → AGN giải quyết lần hai → EA đóng | Timeline đủ; thông báo từng bước đúng người; SLA đúng; Mattermost nhận tin |
| FLOW-02 | P0 | EA xin quyền (`access`) → MH từ chối có lý do → người xử lý xem lý do → tạo phiếu khác, MH duyệt → AGI xử lý → đóng | Chỉ Manager từ chối được; đúng nhóm Identity |
| FLOW-03 | P0 | EA đề nghị laptop → MH duyệt → AGS1 chuẩn bị → bàn giao → EA tải PDF | Thông báo đúng; PDF đúng; EB không thấy |
| FLOW-04 | P1 | EA chọn VPN → đọc bài Wiki → "Đã tự xử lý được" | Không có phiếu; báo cáo tăng 1 |
| FLOW-05 | P0 | EA chat lỗi VPN → đề xuất phiếu → xác nhận → mở phiếu | Một phiếu, nguồn AI, đúng chủ |
| FLOW-06 | P0 | AD nhập 3 tài khoản mới → đặt lại mật khẩu → người mới đăng nhập, đổi mật khẩu → tạo phiếu | Tài khoản dùng được đầu cuối; AD nhận thông báo |
| FLOW-07 | P0 | AD toàn quyền: duyệt phiếu, xử lý phiếu, đặt Critical, xem báo cáo, duyệt thiết bị cùng đơn vị | Mọi thao tác thực hiện được |
| FLOW-08 | P0 | EB dùng URL, ID tệp, ID thông báo của EA ở mọi màn | Không lộ dữ liệu |
| FLOW-09 | P1 | MH mở báo cáo sau FLOW-01…04 | Số liệu tăng đúng |
| FLOW-10 | P1 | Tắt n8n → tạo phiếu và đề nghị → bật lại | Xử lý bù đầy đủ, thông báo đủ |

## 6. Thống kê kế hoạch

| Nhóm | Số ca | | Nhóm | Số ca |
|---|---|---|---|---|
| AUTH | 16 | | DEV | 12 |
| UI | 9 | | NOTI | 24 |
| TK | 13 | | ACC | 22 |
| LS | 10 | | AST | 13 |
| WF | 18 | | AUTO | 9 |
| Q | 11 | | DATA | 7 |
| SLA | 5 | | SEC | 10 |
| ATT | 8 | | FLOW | 10 |
| KB | 4 | | **Tổng** | **201** |

## 7. Cách triển khai kỹ thuật

- **Công cụ**: Playwright (đã có `tools/testing/playwright.config.mjs`, `helpers.mjs`), Chromium. Bổ sung spec theo nhóm:
  `auth.spec.mjs`, `ui.spec.mjs`, `tickets.spec.mjs`, `workflow.spec.mjs`, `queue.spec.mjs`, `sla.spec.mjs`, `attachments.spec.mjs`,
  `devices.spec.mjs`, `notifications.spec.mjs`, `accounts.spec.mjs`, `assistant.spec.mjs`, `automation.spec.mjs`, `data.spec.mjs`,
  `security.spec.mjs`, `flows.spec.mjs`.
- **Đặt tên test**: tiêu đề test bắt đầu bằng mã testcase (`AUTH-03: ...`) để reporter ánh xạ về Excel.
- **Helper mới**: đăng nhập theo tài khoản (`loginAs(page, 'e2e.mgr.hc')`) có tái sử dụng trạng thái phiên; tạo phiếu qua API để dựng
  tiền điều kiện nhanh; chờ thông báo (thăm dò có hạn); chụp ảnh bước cuối vào `.local/reports/e2e-shots/<ID>.png`.
- **Reporter tùy biến** `tools/testing/e2e/report-json.mjs`: ghi `.local/reports/e2e-results.json` gồm mã testcase, trạng thái
  (pass/fail/skip/blocked), thời lượng, thông báo lỗi, đường dẫn ảnh, các bước đã chạy.
- **Phân loại kết quả**: `Đạt`, `Lỗi` (có defect), `Bị chặn` (phụ thuộc hệ thống chưa sẵn sàng), `Bỏ qua` (có lý do).
- **Không dùng dữ liệu thật**; trace/video có thể chứa mật khẩu demo nên không đưa lên nơi công khai.

## 8. Quản lý lỗi

Mỗi lỗi ghi: mã lỗi `BUG-nnn`, testcase liên quan, mức độ (Nghiêm trọng, Cao, Trung bình, Thấp), bước tái hiện, kết quả mong đợi,
kết quả thực tế, ảnh, môi trường (SHA, trình duyệt), vai trò, đề xuất, trạng thái (Mới / Đã xác nhận / Đã sửa / Không phải lỗi).
Quy tắc mức độ: Nghiêm trọng = lộ dữ liệu, vượt quyền, mất dữ liệu, không đăng nhập được; Cao = chức năng chính hỏng không có
cách tránh; Trung bình = hỏng một phần hoặc có cách tránh; Thấp = giao diện, câu chữ.

## 9. Báo cáo Excel (sinh tự động từ `e2e-results.json`)

File `.local/reports/BaoCao-E2E-DXDesk-<ngày>.xlsx`, ngôn ngữ tiếng Việt, gồm các sheet:

| Sheet | Nội dung |
|---|---|
| Tổng quan | Đầu trang: **tên dự án (DX-Desk) và phiên bản (mã commit SHA, nhánh)**; thông tin lượt chạy (ngày), tổng số ca, tỉ lệ đạt/lỗi/bị chặn/bỏ qua; **biểu đồ** tròn tổng kết, cột theo module, cột theo vai trò, theo mức ưu tiên |
| Testcase | Toàn bộ testcase: ID, Module, Vai trò, Ưu tiên, Tiêu đề, Các bước, Kết quả mong đợi, Kết quả thực tế, Trạng thái, Thời lượng, Mã lỗi liên quan, **ảnh chụp màn hình** (nhúng ảnh) |
| Lỗi | Danh sách lỗi theo mục 8, liên kết ngược tới testcase |
| Ma trận quyền | Vai trò × chức năng: kỳ vọng (mục 3) so với thực tế, tô màu khác biệt |
| Bị chặn / Bỏ qua | Ca không chạy được và lý do |
| Môi trường | Phiên bản dịch vụ, tài khoản e2e (không ghi mật khẩu), danh sách phiếu/dữ liệu `[E2E]` đã tạo |

Biểu đồ được dựng thành ảnh PNG (dựng trong trình duyệt bằng Playwright) rồi nhúng vào sheet Tổng quan.
Ảnh trong sheet Testcase được thu nhỏ vừa ô; file gốc lưu cạnh báo cáo.

## 10. Tiêu chí nghiệm thu

- 100% testcase P0 đạt, hoặc mọi ca P0 không đạt đã có `BUG-nnn` kèm bằng chứng.
- Không còn lỗi mức Nghiêm trọng chưa được ghi nhận và quyết định xử lý.
- Ma trận quyền thực tế trùng ma trận kỳ vọng, hoặc mọi khác biệt có trong sheet Lỗi.
- Báo cáo Excel đủ các sheet ở mục 9, mỗi testcase đã chạy có ảnh chụp.

## 11. Rủi ro và giả định

| Rủi ro | Cách xử lý |
|---|---|
| Trợ lý AI thiếu khóa API hoặc hết hạn mức | Đánh dấu "Bị chặn" kèm lý do, không tính là lỗi sản phẩm |
| Mật khẩu `agent.1`, `admin.1` đã bị đổi | Bộ tài khoản `e2e.*` riêng tránh phụ thuộc |
| Thông báo cập nhật theo chu kỳ 45 giây | Dùng thăm dò có hạn (tối đa 70 giây) hoặc gọi API thông báo để kiểm chứng rồi kiểm giao diện |
| Dữ liệu `[E2E]` tích lũy | Liệt kê trong báo cáo; có thể lọc theo tiền tố |
| SLA 80%/quá hạn cần thời gian dài | Dùng `/api/sla/evaluate` với tài khoản dịch vụ và phiếu giả lập thời gian |
| CI trên `main` từng fail (V-06) | Chốt SHA và chạy `stack-test`, unit trước khi chạy e2e |
| Kết quả model AI không ổn định | Chạy lại tối đa 2 lần, ghi nhận cả hai kết quả |
