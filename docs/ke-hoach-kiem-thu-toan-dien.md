<!-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN -->
<!-- SPDX-License-Identifier: CC-BY-4.0 -->

# Kế hoạch kiểm thử toàn diện DX-Desk

Lập ngày 30/11/2026, theo mã nguồn tại commit `74d63bc` (nhánh `merge/all-into-main`).

## Mục lục

1. [Phạm vi và cách đọc](#1-phạm-vi-và-cách-đọc)
2. [Chiến lược và tầng kiểm thử](#2-chiến-lược-và-tầng-kiểm-thử)
3. [Môi trường và dữ liệu test](#3-môi-trường-và-dữ-liệu-test)
4. [Lộ trình thực hiện từ đầu đến cuối](#4-lộ-trình-thực-hiện-từ-đầu-đến-cuối)
5. [Cài đặt, cấu hình và khởi chạy](#5-cài-đặt-cấu-hình-và-khởi-chạy-ins)
6. [Xác thực, phiên và phân quyền](#6-xác-thực-phiên-và-phân-quyền-auth)
7. [Khung giao diện, trang chủ, module, giao diện tùy biến](#7-khung-giao-diện-trang-chủ-module-tùy-biến-ui)
8. [Tạo phiếu và bản nháp](#8-tạo-phiếu-và-bản-nháp-tk)
9. [Tri thức gợi ý và tự phục vụ](#9-tri-thức-gợi-ý-và-tự-phục-vụ-kb)
10. [Danh sách, tìm kiếm, chi tiết phiếu](#10-danh-sách-tìm-kiếm-chi-tiết-phiếu-ls)
11. [Máy trạng thái phiếu](#11-máy-trạng-thái-phiếu-wf)
12. [Hàng đợi, nhận việc, phê duyệt](#12-hàng-đợi-nhận-việc-phê-duyệt-q)
13. [SLA](#13-sla-sla)
14. [Tệp đính kèm](#14-tệp-đính-kèm-att)
15. [Đề nghị cấp thiết bị và biên bản](#15-đề-nghị-cấp-thiết-bị-và-biên-bản-dev)
16. [Trợ lý AI: hội thoại và trả lời](#16-trợ-lý-ai-hội-thoại-và-trả-lời-ast)
17. [Trợ lý AI: công cụ, đề xuất, giọng nói](#17-trợ-lý-ai-công-cụ-đề-xuất-giọng-nói-act)
18. [Đề xuất phân loại AI](#18-đề-xuất-phân-loại-ai-trên-phiếu-tri)
19. [Tự động hóa, outbox, thông báo](#19-tự-động-hóa-outbox-thông-báo-auto)
20. [Báo cáo và dữ liệu liên kết](#20-báo-cáo-và-dữ-liệu-liên-kết-data)
21. [Công cụ vận hành](#21-công-cụ-vận-hành-ops)
22. [Bảo mật](#22-bảo-mật-sec)
23. [Phi chức năng](#23-phi-chức-năng-nfr)
24. [Kịch bản đầu cuối](#24-kịch-bản-đầu-cuối-e2e)
25. [Điểm cần xác minh](#25-điểm-cần-xác-minh-phát-hiện-khi-đọc-mã)
26. [Tiêu chí kết thúc, quản lý lỗi, báo cáo](#26-tiêu-chí-kết-thúc-quản-lý-lỗi-báo-cáo)

---

## 1. Phạm vi và cách đọc

**Trong phạm vi:** web (`apps/web`), Service Desk API (`apps/api`), ứng dụng thiết bị (`apps/device-request`), dịch vụ trợ lý (`apps/assistant`), CSDL (migration, RLS), PostgREST, APISIX, Keycloak, n8n, ClamAV, SeaweedFS, Mattermost, Wiki.js, Metabase và các script vận hành.

**Ngoài phạm vi:** kiểm thử nội bộ của sản phẩm bên thứ ba; chất lượng mô hình AI ngoài bộ đánh giá của dự án.

**Ưu tiên**

| Mã | Ý nghĩa | Khi nào chạy |
|---|---|---|
| P0 | Lỗi làm mất dữ liệu, lộ quyền hoặc chặn luồng chính | Mỗi PR và trước phát hành |
| P1 | Chức năng quan trọng, có cách đi vòng khó | Trước khi gộp tính năng liên quan và trước phát hành |
| P2 | Trải nghiệm, trường hợp hiếm | Trước phát hành |

**Cột "Tự động"** cho biết nơi đã có bài tự động liên quan:

| Ký hiệu | Nơi |
|---|---|
| `U` | Unit test API, trợ lý hoặc `tests/` |
| `I` | `apps/api/test/integration.mjs` (PostgreSQL và PostgREST thật) |
| `W` | Vitest của web hoặc ứng dụng thiết bị |
| `E` | Playwright `tools/testing/e2e/` |
| `S` | Script nghiệm thu stack trong `tools/testing/` hoặc job CI |
| `—` | Chưa thấy bài tự động |

> **Giới hạn của cột này:** việc đối chiếu dựa trên **tên test** và tên bước CI. Tôi chưa đọc thân từng bài và chưa chạy bài nào khi lập tài liệu. Ký hiệu `U/I/W/E/S` nghĩa là "có bài liên quan", không đảm bảo bài đó kiểm đủ mọi kết quả mong đợi của ca. Ký hiệu `—` có thể sót.

**Trạng thái khi chạy:** `Chưa chạy`, `Đạt`, `Fail`, `Bị chặn`, `Không áp dụng`. Ghi kèm SHA, môi trường, người chạy và bằng chứng (log, ảnh đã che thông tin nhạy cảm).

## 2. Chiến lược và tầng kiểm thử

| Tầng | Nội dung | Cần gì | Lệnh (chạy từ gốc kho) |
|---|---|---|---|
| T0 Tĩnh | REUSE, Compose, APISIX, shellcheck, `npm audit`, kiểm cấu hình | Node; một số cần Docker | `npm run check --prefix tools/testing` |
| T1 Unit | API, web, thiết bị, trợ lý, script | Node ≥ 22.12 | `npm test --prefix apps/api` (tương tự `apps/web`, `apps/device-request`); `node --test apps/assistant/*.test.mjs`; `node --test tests/*.test.mjs` |
| T2 Tích hợp | PostgreSQL 17 + PostgREST thật; ClamAV, SeaweedFS giả lập; migration | Node | `npm run integration --prefix tools/testing`; `npm run migrations --prefix tools/testing` |
| T3 UI fixture | Trình duyệt với dữ liệu giả, rà tương phản và cuộn ngang | Chromium | `npm run browser --prefix tools/testing`; `npm run ui-audit --prefix tools/testing` |
| T4 Stack | Dịch vụ thật qua APISIX | Docker, `.env` | `node scripts/stack-test.mjs --restart-n8n` và các script `week*`, `stack-browser`, `gateway-test` |
| T5 E2E | Playwright | Stack hồ sơ `full`, bỏ đi được | `node tools/testing/regression.mjs --allow-demo-writes --only=e2e` (cần checkout sạch và biến `DEMO_USER_PASSWORD`) |
| T6 Thủ công | Thiết bị thật, giọng nói, trình đọc màn hình, người nghiệm thu khác tác giả | Người, thiết bị | Theo mục 24 |

Nguyên tắc:

- Quyền và quy tắc nghiệp vụ phải kiểm trên **cả hai đường**: `/api` và `/rest` (PostgREST). Giao diện ẩn nút không được tính là kiểm soát quyền.
- Mỗi ca bị từ chối phải kiểm thêm: trạng thái, `ticket_version`, timeline và outbox **không đổi**.
- Chỉ dùng dữ liệu giả có nhãn `[SYNTHETIC]`. Không chạy T4, T5 trên dữ liệu thật.

## 3. Môi trường và dữ liệu test

### 3.1. Hồ sơ triển khai

| Hồ sơ | Dùng cho |
|---|---|
| Mặc định | Luồng phiếu, tệp, thiết bị |
| `demo-light` | Cài mới nhẹ |
| `full` | Trợ lý, Wiki.js, Metabase, E2E |

Bật `AUTOMATION_ENABLED=true` cho mục 19. Chạy thêm một lượt với `false` để kiểm hành vi khi tắt tự động hóa.

### 3.2. Tài khoản

| Tài khoản | Vai trò / đơn vị | Mục đích |
|---|---|---|
| `employee.a` | Employee, `phong-hanh-chinh` | Chủ phiếu chính (ký hiệu **EA**) |
| `employee.b` | Employee, `phong-ke-toan` | Kiểm cách ly dữ liệu (**EB**) |
| `agent.1` | Agent, `phong-cntt` | Kỹ thuật viên (**AG1**) |
| `manager.1` | Manager, `phong-hanh-chinh` | Quản lý (**MG**) |
| Tạo thêm `agent.2` | Agent, cùng nhóm với AG1 | Tranh chấp nhận việc (**AG2**) |
| Tạo thêm | Không đơn vị; nhiều vai trò; không có vai trò nghiệp vụ | Ca biên quyền |

Mật khẩu demo lấy từ cấu hình của stack thử, không ghi vào phiếu, log hay báo cáo.

### 3.3. Dữ liệu nền

- Sáu danh mục: `vpn`, `account`, `hardware`, `software`, `access`, `system-error`.

| Danh mục | Trường bắt buộc | Trường tùy chọn |
|---|---|---|
| vpn | `client_version`, `error_message` | `device_os` |
| account | `account_name`, `issue_type` | |
| hardware | `device_code`, `location` | |
| software | `software_name` | `error_message` |
| access | `system_name`, `permission_level`, `valid_until` | |
| system-error | `system_name`, `error_message` | `occurred_at` |

Nếu doanh nghiệp đã đổi cấu hình bằng `config apply`, lấy trường theo `/api/categories`.

- SLA giải quyết (phút): low 2880, normal 1440, high 480, critical 120.
- Nhóm: Network Team, Identity Team, IT Support.
- Tệp mẫu: PNG, JPEG, GIF, WebP, PDF, TXT hợp lệ; tệp 0 byte; đúng 10.485.760 byte; 10.485.761 byte; `.exe`; `.svg`; chuỗi thử EICAR; tên tệp tiếng Việt, có dấu nháy, dài 255 và 256 ký tự.
- Chuỗi biên: độ dài min−1, min, max, max+1; toàn khoảng trắng; khoảng trắng hai đầu; tiếng Việt có dấu; emoji; `<script>`; `' OR 1=1 --`; `%`, `_`, `\`.

## 4. Lộ trình thực hiện từ đầu đến cuối

| GĐ | Công việc | Tầng / mục | Điều kiện vào | Điều kiện ra | Ước lượng thô (ngày công) |
|---|---|---|---|---|---|
| 0 | Chốt SHA, tạo bảng theo dõi, chuẩn bị tài khoản và tệp mẫu | Mục 3 | Có nhánh cần kiểm | Có biên bản môi trường | 0,5 |
| 1 | Chạy tĩnh, unit, integration, UI fixture | T0–T3 | GĐ 0 | 100% bài tự động đạt hoặc có lỗi đã ghi | 0,5–1 |
| 2 | Cài mới stack từng hồ sơ | Mục 5 | Có Docker | Ca P0 mục 5 đạt | 1 |
| 3 | Xác thực, quyền, khung giao diện | Mục 6–7 | GĐ 2 | Không còn lỗi P0 | 1 |
| 4 | Luồng phiếu lõi | Mục 8–14 | GĐ 3 | Không còn lỗi P0, P1 có kế hoạch | 3–4 |
| 5 | Thiết bị | Mục 15 | GĐ 3 | Như trên | 1 |
| 6 | Trợ lý và AI | Mục 16–18 | Hồ sơ `full`, có khóa API của nhà cung cấp AI | Như trên | 2 |
| 7 | Tự động hóa, báo cáo, vận hành | Mục 19–21 | Tự động hóa bật | Như trên; đã thử khôi phục thật | 2 |
| 8 | Bảo mật và phi chức năng | Mục 22–23 | GĐ 4–7 | Không còn lỗi bảo mật P0/P1 | 2 |
| 9 | E2E, kịch bản đầu cuối, người nghiệm thu độc lập | Mục 24 | GĐ 8 | Mọi kịch bản P0 đạt | 1–2 |
| 10 | Sửa lỗi, hồi quy toàn bộ trên SHA phát hành, báo cáo | Mục 26 | GĐ 9 | Đạt tiêu chí kết thúc | 1–2 |

Tổng khoảng 15–18,5 ngày công. Đây là ước lượng sơ bộ, chưa tính thời gian sửa lỗi lớn; cần nhóm điều chỉnh theo người và máy.

---

## 5. Cài đặt, cấu hình và khởi chạy (INS)

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| INS-01 | P0 | Cài máy sạch hồ sơ mặc định: sao chép `.env.example`, chạy `node scripts/dxdesk.mjs up` | Mọi dịch vụ healthy; mở được `http://localhost:9080` | S |
| INS-02 | P0 | Cài máy sạch hồ sơ `full` | Như trên; trợ lý, Wiki.js, Metabase sẵn sàng | S |
| INS-03 | P1 | Cài hồ sơ `demo-light` | Chạy được; chức năng tắt không hiện trên menu | S |
| INS-04 | P0 | `up` lần hai trên dữ liệu đã có | Giữ phiếu, tệp, người dùng; không lỗi migration | S |
| INS-05 | P1 | Thiếu `.env` | Dừng với thông báo rõ, không tạo dịch vụ dở | — |
| INS-06 | P0 | `GET /api/health` không token khi CSDL chạy | 200 `{status:"ok",service:"dx-desk-api",version}`; version đúng bản phát hành | S |
| INS-07 | P1 | Dừng PostgreSQL rồi gọi health | 503 "Cơ sở dữ liệu chưa sẵn sàng." | — |
| INS-08 | P1 | `GET /healthz` qua gateway | 200 `ok` | S |
| INS-09 | P0 | Chạy migration từ CSDL trống và từ volume bản cũ | Đủ 001–031; dữ liệu cũ giữ nguyên; đề nghị thiết bị `fulfilled` thành `handed_over` | I, S |
| INS-10 | P0 | Sửa nội dung một migration đã áp dụng rồi migrate | Bị chặn do checksum; không đổi CSDL | S |
| INS-11 | P0 | Migration lỗi giữa chừng | Rollback toàn bộ; ledger không ghi bản lỗi | S |
| INS-12 | P1 | `config validate` với tệp mẫu | Đạt, không sửa dữ liệu đầu vào | U |
| INS-13 | P1 | `config validate` với khóa JSON trùng, sai schema | Từ chối trước khi ghi CSDL hoặc tệp | U |
| INS-14 | P1 | `config apply` hợp lệ; sau đó mở form tạo phiếu | Một giao dịch; danh mục và trường mới có hiệu lực | U |
| INS-15 | P1 | `config apply` lỗi giữa chừng; hai lượt apply đồng thời | Rollback, không xuất tệp dở; lượt sau bị khóa chặn | U |
| INS-16 | P0 | `up` với `.env` hồ sơ public còn secret mẫu, thiếu hoặc rỗng | Dừng trước Docker; thông báo không in giá trị secret | U |
| INS-17 | P1 | `up` ở chế độ `public` hợp lệ | Theo tài liệu hiện hành `up` vẫn từ chối `public`; xác nhận đúng như thiết kế | U |
| INS-18 | P1 | URL trình duyệt cục bộ không phải loopback; URL công khai không HTTPS | Preflight từ chối | U |
| INS-19 | P1 | `n8n-reload` với workflow ID trùng hoặc sai | Dừng trước khi stop n8n | U |
| INS-20 | P2 | Chạy lại các script setup (directory, wiki, metabase) | Idempotent; không ghi đè đơn vị đã gán | U, S |

## 6. Xác thực, phiên và phân quyền (AUTH)

### 6.1. Đăng nhập và phiên

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| AUTH-01 | P0 | Đăng nhập SSO đúng bằng từng vai trò | PKCE S256; quay lại đúng trang đang mở; hiện tên và vai trò | E, S |
| AUTH-02 | P0 | Sai mật khẩu | Keycloak báo lỗi; ứng dụng không có phiên | — |
| AUTH-03 | P1 | Sai mật khẩu nhiều lần liên tiếp | Áp chính sách khóa của realm; ghi lại ngưỡng thực tế | — |
| AUTH-04 | P1 | Realm OTP: đăng ký OTP lần đầu; nhập OTP đúng, sai, hết hạn | Chỉ OTP đúng mới vào được | S |
| AUTH-05 | P0 | Đăng xuất rồi bấm Back và gọi lại API | Không còn phiên; trang bảo vệ yêu cầu đăng nhập | W |
| AUTH-06 | P1 | Đăng xuất khi có bản nháp phiếu | Mọi khóa `dxdesk_create_ticket_draft*` bị xóa | — |
| AUTH-07 | P0 | Kiểm `localStorage`, `sessionStorage`, URL sau đăng nhập | Không có access token hay refresh token | — |
| AUTH-08 | P0 | Access token hết hạn (900 giây) trong lúc dùng | Tự làm mới trước request; thao tác tiếp tục | W |
| AUTH-09 | P0 | Làm mới token thất bại hoặc API trả 401 | Xóa danh tính và vai trò; yêu cầu đăng nhập; không dùng token cũ | W |
| AUTH-10 | P1 | Phản hồi `/api/me` đến sau khi phiên đã mất | Không khôi phục hồ sơ cũ | W |
| AUTH-11 | P1 | `/api/me` lỗi không phải 401 | Dùng vai trò trong token, trang không vỡ | — |
| AUTH-12 | P1 | Keycloak không phản hồi (quá 8 giây) | Trang chủ vẫn hiển thị, báo mất kết nối; nút đăng nhập ở trang bảo vệ bị khóa | W |
| AUTH-13 | P1 | Hai tab: đăng xuất ở một tab rồi thao tác ở tab kia | Tab kia mất phiên ở lần gọi hoặc làm mới tiếp theo | — |

### 6.2. Kiểm tra JWT

Chạy mỗi ca trên **`/api` và `/rest`**.

| ID | P | Token | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| AUTH-20 | P0 | Không có header hoặc sai dạng `Bearer` | 401 | U, I, S |
| AUTH-21 | P0 | Chữ ký sai; `alg=none`; HS256 ký bằng public key | 401 | I, S |
| AUTH-22 | P0 | Hết hạn; thiếu `exp` hoặc `iat`; `nbf` ở tương lai (REST) | 401 | I |
| AUTH-23 | P0 | Sai `iss` hoặc `aud` | 401 | I, S |
| AUTH-24 | P0 | `sub` không phải UUID | 401 | U, I |
| AUTH-25 | P0 | `role` khác `authenticated` (ví dụ `postgres`) | Bị từ chối; không leo quyền CSDL | U, I |
| AUTH-26 | P0 | `realm_access.roles` không phải mảng chuỗi, hoặc không có Employee/Agent/Manager | Bị từ chối | U, I |
| AUTH-27 | P0 | Token dịch vụ tự động hóa gọi route người dùng và `/rest` | Bị từ chối | U, I |
| AUTH-28 | P0 | Token người dùng, kể cả Manager, gọi `/api/system/*` | 403 | U, I |
| AUTH-29 | P1 | Token dịch vụ có thêm vai trò Employee | 403 "Danh tính dịch vụ không có quyền tự động hóa." | U |

### 6.3. Ma trận quyền màn hình

Mở **trực tiếp bằng URL** và kiểm menu.

| ID | P | Đường dẫn | Chưa đăng nhập | Employee | Agent | Manager | Tự động |
|---|---|---|---|---|---|---|---|
| AUTH-40 | P0 | `/`, `/du-lieu` | Mở được | Mở được | Mở được | Mở được | W |
| AUTH-41 | P0 | `/tickets`, `/tickets/new`, `/tickets/:id`, `/device-requests` | Yêu cầu đăng nhập | Mở được | Mở được | Mở được | W |
| AUTH-42 | P0 | `/work-queue` | Yêu cầu đăng nhập | Không có quyền | Mở được | Mở được | W |
| AUTH-43 | P0 | `/approvals` | Yêu cầu đăng nhập | Không có quyền | Không có quyền | Mở được | W |
| AUTH-44 | P0 | `/bao-cao` | Yêu cầu đăng nhập | Không có quyền | Không có quyền | Mở được | W |
| AUTH-45 | P1 | `/tro-ly` khi `assistant_enabled=true` | Yêu cầu đăng nhập | Mở được | Mở được | Mở được | W |
| AUTH-46 | P1 | `/tro-ly` khi `assistant_enabled=false` | Yêu cầu đăng nhập | 404, không có mục menu | 404 | 404 | W |

### 6.4. Cách ly dữ liệu (RLS)

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| AUTH-60 | P0 | EB đọc phiếu, sự kiện, danh sách tệp của EA qua `/api` | 404, không lộ sự tồn tại | I |
| AUTH-61 | P0 | EB đọc cùng dữ liệu qua `/rest` | Mảng rỗng hoặc không có bản ghi | I |
| AUTH-62 | P0 | EB đổi trạng thái hoặc tải tệp lên phiếu EA | API 404; REST `PATCH` trả 200 nhưng dữ liệu không đổi; không quét, không lưu object | I |
| AUTH-63 | P0 | Agent, Manager đọc phiếu của người khác | Đọc được | I |
| AUTH-64 | P0 | Gửi kèm `requester_id`, `status`, `assigned_to`, `sla_*` khi tạo | API 400; REST bị từ chối bởi quyền cột hoặc RLS | U, I |
| AUTH-65 | P0 | Ghi trực tiếp `ticket_events`, `attachments`, `device_request_events` qua REST | Bị từ chối | I |
| AUTH-66 | P0 | Gọi hàm schema `private` qua REST RPC | Không truy cập được | I |
| AUTH-67 | P0 | Request đồng thời của nhiều người trên cùng pool kết nối; có request lỗi xen kẽ | Không lẫn danh tính; kết nối được rollback | U, I |

## 7. Khung giao diện, trang chủ, module, tùy biến (UI)

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| UI-01 | P1 | Trang chủ khi chưa đăng nhập | Phần giới thiệu, trạng thái dịch vụ, nút đăng nhập SSO | W |
| UI-02 | P1 | Trang chủ khi đã đăng nhập, từng vai trò | Lời chào, vai trò, thẻ thao tác đúng quyền | W |
| UI-03 | P2 | API health lỗi rồi bấm "Kiểm tra lại" | Báo chưa kết nối; khi API hồi phục thì cập nhật | — |
| UI-04 | P1 | Menu theo vai trò và thứ tự | Chỉ hiện mục được phép | W |
| UI-05 | P1 | `modules.json` tắt `devices` | Mất mục thiết bị và liên kết `/thiet-bi/`; route trả 404 | W |
| UI-06 | P1 | `modules.json` thiếu, JSON hỏng, HTTP 500, quá 5 giây | Bật tất cả module, có cảnh báo console | W |
| UI-07 | P2 | `modules.json` có mã lạ, hoặc không liệt kê `core` | Bỏ mã lạ; `core` luôn bật | W |
| UI-08 | P2 | Breadcrumb ở `/tickets/new` và `/tickets/:id` | Đúng tên, bấm quay lại đúng trang | W |
| UI-09 | P1 | URL không tồn tại | Trang 404 | W |
| UI-10 | P1 | Lỗi khi tải một trang lazy (chặn chunk) | Màn lỗi của route, không trắng trang | — |
| UI-11 | P2 | Thu gọn, mở rộng thanh bên; menu di động mở, đóng | Hoạt động; quản lý focus đúng | — |
| UI-12 | P2 | Đổi chế độ tối, màu chủ đạo, kiểu giao diện; tải lại | Lựa chọn được lưu và khôi phục | W |
| UI-13 | P2 | Giá trị tùy biến trong storage bị hỏng; màu tùy chỉnh không hợp lệ | Quay về mặc định, không lỗi | W |
| UI-14 | P1 | Hộp thoại: Esc, bấm nền, Tab | Đóng đúng; bẫy focus; khóa cuộn nền; trả focus | W |
| UI-15 | P2 | Toast: hiện, tự ẩn, di chuột vào, đóng | Đúng thời gian, tạm dừng khi hover | W |

## 8. Tạo phiếu và bản nháp (TK)

### 8.1. API và REST

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| TK-01 | P0 | EA tạo phiếu hợp lệ cho **từng** danh mục trong 6 danh mục | 201; `status=new` (riêng `access`: `pending_approval`); `assigned_to=null`; có sự kiện `created` | I, U |
| TK-02 | P0 | Agent hoặc Manager tạo phiếu `access` | `status=new` | U, I |
| TK-03 | P0 | Không gửi `priority` | `normal` | — |
| TK-04 | P0 | `critical` bằng Employee, Agent | 403 "Chỉ Manager mới được đặt độ ưu tiên Critical." ở cả API và REST | U, I |
| TK-05 | P0 | `critical` bằng Manager | 201 | I |
| TK-06 | P1 | `priority=urgent`, `""`, số | 400 | U |
| TK-07 | P1 | Tiêu đề sau trim dài 4 / 5 / 200 / 201 | 400 / 201 / 201 / 400 | U |
| TK-08 | P1 | Mô tả sau trim dài 9 / 10 / 5000 / 5001 | 400 / 201 / 201 / 400 | U |
| TK-09 | P1 | Tiêu đề hoặc mô tả toàn khoảng trắng, `null`, không phải chuỗi | 400 | U |
| TK-10 | P1 | `category_id` không phải UUID | 400 | U |
| TK-11 | P0 | `category_id` không tồn tại hoặc đã ngừng dùng | 403 "Danh mục không tồn tại hoặc không khả dụng." | I |
| TK-12 | P0 | Thiếu từng trường bắt buộc; thiếu nhiều trường | 422, liệt kê nhãn tiếng Việt | U, I |
| TK-13 | P0 | `fields` có key ngoài danh mục | 400 "Biểu mẫu chứa trường không thuộc danh mục đã chọn." | U, I |
| TK-14 | P1 | Giá trị trường là số, object, mảng, hoặc dài 501 | 400; 500 ký tự được nhận | U, I |
| TK-15 | P1 | Trường tùy chọn rỗng; trường bắt buộc chỉ có khoảng trắng | Trường tùy chọn bị loại; trường bắt buộc coi là thiếu (422) | U, I |
| TK-16 | P0 | REST: Employee tạo `access` bỏ `status` hoặc gửi `new` | Bị từ chối | I |
| TK-17 | P0 | REST: thiếu trường, sai trường, trạng thái khởi tạo sai | 422 / 400 / 403; không có sự kiện audit | I |
| TK-18 | P1 | Body JSON hỏng; body quá 16 MiB | 400 "Nội dung JSON không hợp lệ." / 413; không lộ chi tiết parser | U |
| TK-19 | P1 | Nội dung chứa `<script>`, SQL, emoji, tiếng Việt | Lưu nguyên văn; hiển thị dạng chữ, không thực thi | — |
| TK-20 | P0 | Kiểm `sla_due_at` cho từng mức ưu tiên | `created_at` + 2880 / 1440 / 480 / 120 phút | I |

### 8.2. Giao diện

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| TK-30 | P0 | Điền đủ và gửi | Thông báo thành công kèm mã; "Xem chi tiết phiếu" mở đúng phiếu | W, S |
| TK-31 | P1 | Đổi danh mục | Trường động, placeholder, hint đổi theo; payload không chứa trường của danh mục cũ | W |
| TK-32 | P1 | Còn thiếu thông tin | Nút gửi báo khóa; liệt kê mục thiếu bằng tiếng Việt; tiến độ x/y đúng | W |
| TK-33 | P1 | Nhập tiêu đề, mô tả dưới và trên giới hạn | Báo lỗi kèm số ký tự hiện tại | W |
| TK-34 | P0 | Employee, Agent xem mức Khẩn cấp; Manager | Chỉ Manager chọn được | W |
| TK-35 | P0 | Bấm gửi hai lần nhanh hoặc Enter liên tiếp | Chỉ tạo một phiếu | — |
| TK-36 | P1 | API trả lỗi hoặc mất mạng khi gửi | Hiện lỗi; giữ nội dung đã nhập | — |
| TK-37 | P1 | Tải danh mục lỗi | Báo "Lỗi tải danh mục", không gửi được | — |
| TK-38 | P1 | "Tạo phiếu khác" sau khi thành công | Form sạch, không còn nháp hay tệp cũ | — |

### 8.3. Bản nháp

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| TK-50 | P1 | Nhập rồi chờ khoảng 800 ms, tải lại | Nháp khôi phục, có thông báo giờ lưu | W |
| TK-51 | P1 | Rời trang ngay sau khi gõ | Phần vừa gõ vẫn được lưu | W |
| TK-52 | P0 | EA lưu nháp, EB đăng nhập cùng máy | EB không thấy nháp của EA | W |
| TK-53 | P1 | Gửi thành công | Nháp bị xóa ngay | W |
| TK-54 | P1 | "Xóa nháp" | Form và storage sạch | W |
| TK-55 | P1 | "Hủy bỏ" khi đã nhập: Giữ nháp / Xóa nháp / Tiếp tục điền | Đúng từng lựa chọn; quay về `/tickets` | — |
| TK-56 | P2 | "Hủy bỏ" khi form trống; khi chỉ chọn tệp | Rời ngay; hoặc hỏi bỏ tệp | — |
| TK-57 | P2 | Nháp JSON hỏng, sai kiểu; danh mục trong nháp đã ngừng | Không lỗi; bỏ trường không hợp lệ | W |
| TK-58 | P1 | Nháp `critical`, người dùng không còn là Manager | Về `normal` | W |
| TK-59 | P2 | Storage bị chặn hoặc đầy | Form vẫn dùng được | — |
| TK-60 | P2 | Tệp đã chọn rồi tải lại trang | Tệp không được lưu nháp, có giải thích | — |

## 9. Tri thức gợi ý và tự phục vụ (KB)

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| KB-01 | P1 | `GET /api/categories/:id/articles` cho 6 danh mục | Đúng bài, đúng `sort_order` | I |
| KB-02 | P1 | Danh mục không tồn tại hoặc ngừng dùng; id sai dạng | 404 "Không tìm thấy danh mục." / 400 | I |
| KB-03 | P1 | `WIKI_PUBLIC_URL` trống, sai giao thức, có user, query, fragment | `url=null` | U |
| KB-04 | P1 | `POST /api/self-service` hợp lệ | 201; đúng một bản ghi; **không** tạo phiếu | I |
| KB-05 | P0 | Gửi kèm `user_id` | 400 | U, I |
| KB-06 | P1 | Bài không thuộc gợi ý của danh mục | 422 | I |
| KB-07 | P0 | Người khác, kể cả Agent/Manager, đọc lượt tự phục vụ | Không đọc được | I |
| KB-08 | P1 | UI: mở bài | Mở Wiki ở tab mới | W, S |
| KB-09 | P1 | UI: "Đã tự xử lý được" | Ghi nhận, bỏ nháp, về trang chủ | W |
| KB-10 | P1 | UI: tải gợi ý lỗi; ghi nhận lỗi | Form vẫn dùng được; báo lỗi, không mất nội dung | W |
| KB-11 | P2 | Bấm "Đã tự xử lý được" nhiều lần nhanh | Không ghi trùng | — |
| KB-12 | P1 | Wiki.js: sáu bài, đăng nhập SSO | Mở được; client không mang audience API | U, S |

## 10. Danh sách, tìm kiếm, chi tiết phiếu (LS)

### 10.1. `GET /api/tickets`

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| LS-01 | P0 | EA, AG1 gọi không tham số | EA chỉ thấy phiếu mình; staff thấy tất cả; `limit=25`, mới nhất trước | I |
| LS-02 | P1 | `limit` = 0 / 1 / 100 / 101 / `abc`; `offset` = −1 / 0 / 100000 / 100001 | Ngoài khoảng trả 400 | U |
| LS-03 | P1 | Phân trang hết tập dữ liệu hơn 25 phiếu | Không trùng, không sót; `total` đếm sau lọc | I |
| LS-04 | P1 | `q` khớp tiêu đề, mô tả, mã phiếu, người yêu cầu, người phụ trách, nhóm; hoa thường; tiếng Việt | Trả đúng | I |
| LS-05 | P0 | `q` chứa `%`, `_`, `\`, `'`, chuỗi SQL | Coi là chữ thường; không lỗi, không trả thừa | I |
| LS-06 | P2 | `q` rỗng hoặc khoảng trắng; dài 200 / 201 | Bỏ qua lọc; 201 trả 400 | I |
| LS-07 | P0 | EB tìm từ khóa chỉ có trong phiếu EA | Không trả; `total=0` | I |
| LS-08 | P1 | Lọc `priority`, `status`, `team_id`, `assignee_id`, `assignee=me`, kết hợp nhiều lọc | Giao của các điều kiện | I |
| LS-09 | P1 | `sla=breached`, `sla=at_risk` (79%, 80%, đang tạm dừng, đã xong) | Đúng định nghĩa mục 13 | I |
| LS-10 | P1 | `sort=sla_due` | Quá hạn → sắp quá hạn → đang chạy → tạm dừng → không SLA → đã kết thúc; rồi hạn gần nhất, rồi ưu tiên; đúng qua nhiều trang | I |
| LS-11 | P1 | Giá trị lạ cho `sort`, `sla`, `priority`, `queue`, `status` | 400 (xem thêm mục 25) | U, I |
| LS-12 | P0 | Employee dùng `queue=team_unassigned`, `team_assigned`, `pending_approval` | 403 | I |
| LS-13 | P1 | Employee dùng `queue=my_open` | Phiếu mình tạo, trừ đã đóng, đã hủy | I |
| LS-14 | P1 | Tổ hợp sai: `assignee`+`assignee_id`; `team_unassigned`+assignee; `pending_approval`+status khác; hàng đợi mở + `closed`/`cancelled` | 400 "Tổ hợp bộ lọc hàng chờ không hợp lệ." | — |

### 10.2. Trang danh sách

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| LS-20 | P1 | Có dữ liệu | Mã 8 ký tự, cả dòng là liên kết, hiện tên người xử lý | W |
| LS-21 | P1 | Tìm và lọc ưu tiên, trạng thái | Chỉ lọc trang đang xem, có ghi chú rõ; đếm "x/y" đúng | W |
| LS-22 | P1 | Bộ lọc và trang trên URL; Back; mở liên kết đã sao chép | Khôi phục đúng; giá trị mặc định không nằm trên URL | W |
| LS-23 | P2 | URL có `page=0`, `page=abc`, `priority=xyz` | Về mặc định, không lỗi | — |
| LS-24 | P1 | Trống; lọc không khớp; trang cuối rỗng; lỗi tải | Thông báo và nút phù hợp (tạo phiếu, xóa lọc, trang trước, thử lại) | W |
| LS-25 | P1 | Đổi trang nhanh, phản hồi về lệch thứ tự | Không hiển thị dữ liệu cũ | W |
| LS-26 | P2 | Chế độ Kanban | Đủ cột, phân loại đúng trạng thái; lọc hoạt động | W |
| LS-27 | P1 | Nhận phiếu từ Kanban; gặp 409 | Thành công báo rõ; 409 tải lại và giải thích | — |
| LS-28 | P2 | "Làm mới" | Tải dữ liệu mới, nút khóa khi đang tải | — |

### 10.3. Chi tiết và lịch sử

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| LS-40 | P0 | Mở phiếu có quyền | Nội dung, trường danh mục, nhóm, người phụ trách, SLA, tệp, timeline | W |
| LS-41 | P0 | Id không tồn tại, không có quyền, sai dạng | 404 "Không tìm thấy yêu cầu." / 400; UI có đường quay lại | I |
| LS-42 | P1 | Timeline đủ loại: tạo, đổi trạng thái, phân công, định tuyến lỗi, cảnh báo SLA, vi phạm, áp đề xuất AI | Nhãn tiếng Việt, đúng thứ tự, đúng `actor_type` (user, system, ai) | W, I |
| LS-43 | P1 | Phiếu cũ thiếu tên người, nhóm hoặc có trường lịch sử không còn khai báo | Hiện ID thay tên; không vỡ trang | W |
| LS-44 | P1 | Phiếu đã giải quyết | Hiện kết quả xử lý và `resolved_at` | W |

## 11. Máy trạng thái phiếu (WF)

Chín trạng thái: `new`, `triaged`, `assigned`, `in_progress`, `waiting_user`, `pending_approval`, `resolved`, `closed`, `cancelled`.

### 11.1. 17 cạnh hợp lệ

Mỗi dòng chạy với bốn tác nhân: chủ phiếu là Employee, Employee khác, Agent, Manager; trên cả API và REST. Employee khác (không thấy phiếu theo RLS): API trả 404; REST `PATCH` trả 200 nhưng không tác động dòng nào, phải kiểm trạng thái và audit không đổi. Sai vai trò khi đã thấy phiếu: API 403, REST 400. Ký hiệu 403 trong bảng là mã của API.

| ID | P | Cạnh | Chủ phiếu (Employee) | Agent | Manager | Điều kiện thêm | Tự động |
|---|---|---|---|---|---|---|---|
| WF-01 | P0 | new → triaged | 403 | ✔ | ✔ | | U, I |
| WF-02 | P0 | new → cancelled | ✔ | ✔ | ✔ | lý do | U, I |
| WF-03 | P0 | new → pending_approval | 403 | ✔ | ✔ | | U, I |
| WF-04 | P0 | triaged → assigned | 403 | ✔ | ✔ | gán nhóm theo định tuyến | U, I |
| WF-05 | P0 | triaged → cancelled | ✔ | ✔ | ✔ | lý do | U, I |
| WF-06 | P0 | assigned → in_progress | 403 | ✔ | ✔ | | U, I |
| WF-07 | P0 | assigned → pending_approval | 403 | ✔ | ✔ | | U, I |
| WF-08 | P0 | assigned → cancelled | ✔ | ✔ | ✔ | lý do | U, I |
| WF-09 | P0 | in_progress → waiting_user | 403 | ✔ | ✔ | lý do; bắt đầu tạm dừng SLA | U, I |
| WF-10 | P0 | in_progress → resolved | 403 | ✔ | ✔ | `resolution_note` | U, I |
| WF-11 | P0 | in_progress → pending_approval | 403 | ✔ | ✔ | | U, I |
| WF-12 | P0 | waiting_user → in_progress | ✔ | ✔ | ✔ | Chủ phiếu không phải staff cần lý do | U, I |
| WF-13 | P0 | waiting_user → cancelled | ✔ | ✔ | ✔ | lý do; đóng lượt tạm dừng | U, I |
| WF-14 | P0 | pending_approval → assigned | 403 | ✔ | ✔ | gán nhóm | U, I |
| WF-15 | P0 | pending_approval → new | 403 | 403 | ✔ | lý do từ chối | U, I |
| WF-16 | P0 | resolved → closed | ✔ | 403 nếu không phải chủ | 403 nếu không phải chủ | | U, I |
| WF-17 | P0 | resolved → in_progress | ✔ trong 7 ngày, có lý do | ✔ | ✔ | xóa `resolution_note` | U, I |

Với mỗi lượt thành công, kiểm: trạng thái mới; `ticket_version` tăng 1; một sự kiện `status_changed {from,to,note}`; outbox tương ứng; các cột khác không đổi.

### 11.2. Cạnh sai và điều kiện

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| WF-20 | P0 | Quét ma trận 9×9: mọi cặp ngoài 17 cạnh | Bị từ chối, dữ liệu không đổi | U, I |
| WF-21 | P0 | Ví dụ new → resolved | 422 "Chuyển trạng thái không hợp lệ với quy trình xử lý yêu cầu." | U |
| WF-22 | P1 | Chuyển sang trạng thái hiện tại | 409 "Yêu cầu đã ở trạng thái này…" | U |
| WF-23 | P0 | Từ `closed`, `cancelled` sang bất kỳ trạng thái khác | 409 | U, I |
| WF-24 | P1 | `to` ngoài danh sách | 400 | U |
| WF-25 | P1 | Id không tồn tại | 404 | — |
| WF-26 | P0 | REST đi cạnh sai, sai vai trò, thiếu kết quả | HTTP 400 với `code` 45001 / 45002 / 45003; không có sự kiện | I |
| WF-27 | P0 | Người vừa sai vai trò vừa thiếu lý do | Báo lỗi cạnh hoặc vai trò trước lỗi lý do | U, I |
| WF-28 | P1 | Token nhiều vai trò; có vai trò lạ | Hợp quyền các vai trò nghiệp vụ; bỏ vai trò lạ | U |

### 11.3. Lý do, kết quả, phiên bản

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| WF-40 | P0 | Cạnh cần lý do (mọi → cancelled; in_progress → waiting_user; chủ phiếu trả lời): không gửi / `""` / khoảng trắng / 4 / 5 / 2000 / 2001 ký tự | 422 / 400 / 400 / 422 / 200 / 200 / 400 | U, I, E |
| WF-41 | P0 | Staff `waiting_user → in_progress` không lý do, kể cả khi là chủ phiếu | 200 | U, I |
| WF-42 | P0 | `resolution_note` không gửi / 4 / 5 / 2000 / 2001 | 422 / 400 / 200 / 200 / 400 (xem mục 25) | U |
| WF-43 | P1 | Gửi `resolution_note` ở cạnh khác; sửa trực tiếp cột này qua REST | Không được lưu; REST bị từ chối | I |
| WF-44 | P0 | Từ chối phê duyệt thiếu hoặc ngắn lý do (API và REST với `X-Status-Note`) | 422 / mã 45004 | I |
| WF-45 | P1 | Lý do tiếng Việt qua JSON; header REST percent-encode | JSON lưu đúng và trim; header lưu nguyên chuỗi mã hóa | I |
| WF-46 | P0 | `expected_version` đúng / cũ / 0 / số lẻ / không gửi | 200 / 409 / 400 / 400 / 200 | U, I |
| WF-47 | P0 | Hai người chuyển trạng thái cùng lúc | Tuần tự hóa; đúng một thành công; người kia nhận 409 hoặc lỗi cạnh | I |
| WF-48 | P0 | Ghi audit thất bại giữa giao dịch | Trạng thái rollback | I |
| WF-49 | P0 | Mở lại tại đúng mốc 7 ngày và ngay sau mốc | Đúng mốc được; sau mốc 422 | I, U |
| WF-50 | P0 | Sửa `updated_at` để kéo dài hạn; phiếu không có sự kiện giải quyết | Không mở lại được | I |
| WF-51 | P0 | Giải quyết lần hai rồi mở lại | Hạn 7 ngày tính từ lần giải quyết mới nhất | I |
| WF-52 | P0 | Sau mở lại | Giữ người phụ trách, nhóm, `sla_due_at`, `sla_paused_ms`; `resolution_note` trống; timeline vẫn giữ kết quả cũ | I |
| WF-53 | P1 | Duyệt khi nhóm định tuyến ngừng hoạt động | 422 "Chưa có nhóm xử lý hoạt động cho danh mục này." | — |

### 11.4. Giao diện thao tác

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| WF-60 | P0 | Nút hiển thị theo từng cặp trạng thái × vai trò × chủ phiếu | Khớp bảng 11.1; Employee không phải chủ không có nút | W |
| WF-61 | P1 | Form lý do: bỏ trống rồi xác nhận | Lỗi tại ô, focus vào ô; không gửi PATCH | W, E |
| WF-62 | P1 | Nút xác nhận và cảnh báo thao tác không hoàn tác | Đúng tên việc (Hủy phiếu này, Đóng phiếu, Gửi lại để xử lý…) | W |
| WF-63 | P2 | Esc, "Quay lại" | Đóng form, trả focus về nút đã mở | W |
| WF-64 | P1 | Khung trả lời khi `waiting_user` | Trích câu hỏi và tên kỹ thuật viên; trả lời tối thiểu 5 ký tự | W |
| WF-65 | P0 | Gặp 409 | Tải lại dữ liệu, báo người khác đã cập nhật; không tự gửi lại | W |
| WF-66 | P1 | Lỗi 4xx khác; mất mạng | Hiện thông báo tiếng Việt, giữ ghi chú | W |
| WF-67 | P1 | Nút "Chưa khắc phục được" ở ngày 6, đúng 7 ngày, ngày 8, thời điểm sai | Chỉ hiện trong hạn | W |
| WF-68 | P2 | Thanh tiến trình cho 9 trạng thái | Đúng bước và nhánh rẽ | W |
| WF-69 | P2 | Màn hình hẹp | Thao tác chính ở thanh đáy; "Hủy" nằm ngoài thanh | W |

## 12. Hàng đợi, nhận việc, phê duyệt (Q)

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| Q-01 | P0 | `GET /api/teams` bằng Agent, Manager / Employee | Có nhóm và thành viên / 403 | I |
| Q-02 | P0 | AG1 là thành viên active nhận phiếu `assigned` chưa ai nhận | 200; `assigned_to` là AG1 lấy từ JWT; có sự kiện phân công | I, S |
| Q-03 | P1 | AG1 gửi lại lệnh nhận | 200, không tạo sự kiện trùng | I |
| Q-04 | P0 | AG1 và AG2 nhận đồng thời | Một người thắng; người kia 409 | I, S |
| Q-05 | P0 | Nhận khi không thuộc nhóm, thành viên inactive, nhóm inactive, Manager chỉ có vai trò Manager, Employee | 403 | I |
| Q-06 | P1 | Nhận phiếu ở trạng thái khác `assigned`; phiếu không tồn tại | 409 / 404 | I |
| Q-07 | P1 | Gửi body có `assignee_id` khi nhận | 400 | U |
| Q-08 | P0 | Cố đổi `assigned_to`, `assigned_team_id` qua REST | Bị từ chối | I |
| Q-09 | P1 | Ba hàng đợi: đang phụ trách, nhóm chưa nhận, nhóm đã nhận | Đúng tập phiếu, không có đã đóng, đã hủy; số đếm khớp | I, W |
| Q-10 | P1 | Đổi hàng đợi, nhóm | Về trang 1; dữ liệu cũ đến muộn bị bỏ qua | W |
| Q-11 | P1 | URL giữ hàng đợi, nhóm, trang, xem nhanh; Back từ chi tiết | Khôi phục đúng | W |
| Q-12 | P1 | Tìm, sắp xếp, nút "quá hạn", "sắp quá hạn" | Việc gấp lên đầu; đếm đúng phạm vi ghi trên nhãn | W |
| Q-13 | P1 | Xem nhanh rồi mở chi tiết | Đủ ngữ cảnh; liên kết đúng | W |
| Q-14 | P0 | Bấm "Nhận xử lý" nhiều lần khi đang gửi | Chỉ một request | W |
| Q-15 | P1 | Tải danh sách nhóm lỗi | Không cho nhận; có nút thử lại | — |
| Q-16 | P0 | Manager duyệt phiếu `access` ở `/approvals` | Sang `assigned`, đúng nhóm Identity; gửi kèm phiên bản đã đọc | W, I, S |
| Q-17 | P0 | Từ chối: lý do trống, 4, 5 ký tự | Nút khóa đến khi đủ 5; về `new`; lý do lưu timeline | W, I |
| Q-18 | P0 | Hai người quyết định cùng một phiếu | Người sau nhận xung đột; tải lại; không tự gửi lại | W |
| Q-19 | P1 | Lỗi tải hàng đợi | Hiện lỗi và thử lại; không giữ dữ liệu không còn quyền | W |

## 13. SLA (SLA)

Quy ước: hạn hiệu lực = `sla_due_at` + `sla_paused_ms` + thời gian đang chờ (nếu `waiting_user`). **Sắp quá hạn:** đã dùng ≥ 80% khi đang chạy. **Vi phạm:** quá hạn hiệu lực (lớn hơn hẳn) hoặc đã có cờ. SLA tính 24/7. Dùng đồng hồ kiểm thử (`evaluate_sla(p_now)` trong CSDL test), không chờ thật và không sửa cột SLA trên stack.

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| SLA-01 | P0 | Một lần chờ người dùng rồi tiếp tục | `sla_paused_ms` tăng đúng thời gian chờ; `waiting_since` trống | U, I |
| SLA-02 | P0 | Nhiều lần chờ; hủy khi đang chờ | Cộng dồn; hủy đóng lượt chờ | I |
| SLA-03 | P0 | Client sửa `sla_due_at`, `sla_paused_ms`, `waiting_since`, `sla_breached` | Bị từ chối ở API và REST | I |
| SLA-04 | P0 | Đánh giá ở 79,9% và 80% | Chỉ từ 80% có cảnh báo | I |
| SLA-05 | P0 | Đánh giá tại đúng hạn và sau hạn 1 ms | Đúng hạn chưa vi phạm; sau hạn vi phạm | U, I |
| SLA-06 | P0 | Phiếu đã vượt hạn gốc nhưng còn trong hạn sau tạm dừng | Không vi phạm | I |
| SLA-07 | P0 | Chạy đánh giá nhiều lần | Mỗi phiếu tối đa một cảnh báo và một vi phạm | I |
| SLA-08 | P1 | Phiếu `resolved`, `closed`, `cancelled` | Không tạo thông báo mới | I |
| SLA-09 | P0 | Mở lại phiếu đã vi phạm | Cờ giữ nguyên | I |
| SLA-10 | P1 | Cảnh báo 80% còn trong hàng đợi nhưng phiếu đã vi phạm hoặc đã xong | Bị bỏ qua (`skipped`) | I, U |
| SLA-11 | P1 | `sla_breached_at` | Bằng hạn hiệu lực, không phải giờ chạy đánh giá | I |
| SLA-12 | P1 | Hiển thị cho staff: còn hạn, sắp quá, quá hạn, tạm dừng, đã xong | Màu, phần trăm, chữ đúng; cùng kết quả với lọc máy chủ | W |
| SLA-13 | P2 | Hiển thị cho người tạo | Lời lẽ đơn giản, không thuật ngữ SLA | W |
| SLA-14 | P2 | Định dạng: dưới 1 phút, phút, giờ, ngày | "dưới 1 phút", "3 giờ 20 phút", "2 ngày 4 giờ" | — |
| SLA-15 | P1 | AI hoặc staff đổi ưu tiên bằng đề xuất | `sla_due_at` tính lại từ `created_at` | — |

## 14. Tệp đính kèm (ATT)

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| ATT-01 | P0 | Tải từng loại cho phép: PNG, JPEG, GIF, WebP, PDF, TXT | 201 `scan_status=clean`; tải về khớp từng byte | U, I, S |
| ATT-02 | P0 | Loại không cho phép (exe, svg, html, zip) | 400; không gọi ClamAV, không lưu | U, W |
| ATT-03 | P0 | 0 byte; 10 MiB; 10 MiB + 1 byte | 0 byte: 400 (xem V-03) / 201 / 422; quá cỡ không chạm ClamAV | U, W |
| ATT-04 | P1 | `content_base64` rác; thiếu trường; trường lạ; tên 0, 255, 256 ký tự | 400 trừ 255 ký tự | U |
| ATT-05 | P1 | `ATTACHMENT_MAX_BYTES` thấp hơn, cao hơn 10 MiB, hoặc sai | Chỉ được hạ trần; giá trị sai dùng 10 MiB | — |
| ATT-06 | P0 | Tệp EICAR | 422; không lưu SeaweedFS; metadata `infected`; không tải được | U, S |
| ATT-07 | P0 | ClamAV tắt, quá thời gian, trả lời lạ | 503; metadata `failed`; không coi là sạch | U |
| ATT-08 | P0 | SeaweedFS lỗi khi ghi | 503 "Không lưu được tệp đính kèm."; thử xóa bù tối đa 3 lần; metadata `failed` | U, I |
| ATT-09 | P0 | CSDL lỗi trước khi đặt chỗ; lỗi khi hoàn tất | Không tạo object; hoặc object bị xóa, intent còn dấu vết | U, I |
| ATT-10 | P0 | Tải lên phiếu `closed`, `cancelled` | 409; UI ẩn khung tải; tệp cũ vẫn tải được | U, I, W, E |
| ATT-11 | P1 | Tải lên phiếu `resolved` | 201 | U, I, W |
| ATT-12 | P0 | Phiếu đóng trong lúc đang quét; đóng sau khi đã đặt chỗ | Trường hợp đầu bị chặn (45009); trường hợp sau được phép hoàn tất | I |
| ATT-13 | P0 | Tên tệp `../../x`, ký tự đặc biệt, tiếng Việt | Object key là `attachments/<ticket>/<uuid>`; tên tải về đúng, không chèn header | U, I |
| ATT-14 | P1 | `GET /api/tickets/:id/attachments` | Metadata đủ trạng thái, **không** có `object_key` | I |
| ATT-15 | P0 | Xin URL tải cho tệp `clean` / pending, infected, failed / không có quyền | 201 `{url,expires_at}`, `no-store` / 403 / 404 | I |
| ATT-16 | P0 | URL còn hạn; sau 120 giây; sửa id, `expires`, chữ ký; thiếu tham số; `expires` xa quá 120 giây | Chỉ URL nguyên vẹn còn hạn tải được; còn lại 403 | U, I |
| ATT-17 | P0 | Dùng chữ ký biên bản cho tệp đính kèm và ngược lại | 403 | U |
| ATT-18 | P0 | Header khi tải | `attachment`, `application/octet-stream`, `nosniff`, `private, no-store`, `no-referrer` | I |
| ATT-19 | P1 | SeaweedFS tắt hoặc mất object khi tải | 503; tệp không còn `clean` thì 404 | — |
| ATT-20 | P1 | UI: chọn tệp, kéo thả đúng và sai; kéo chữ; chọn lại cùng tệp | Đúng thông báo; không mất tệp đang chọn | W |
| ATT-21 | P1 | Phiếu tạo thành công nhưng tệp lỗi; "Thử tải lại tệp" | Tải vào phiếu cũ, không tạo phiếu mới | W |
| ATT-22 | P1 | UI nhận 409 | Báo xung đột, không báo thành công | W |
| ATT-23 | P2 | Nhãn trạng thái và dung lượng; nút tải | Chỉ tệp "An toàn" có nút tải; định dạng kiểu Việt Nam | W |
| ATT-24 | P2 | Thả tệp khi đang gửi phiếu | Trình duyệt không mở tệp, không rời trang | — |

## 15. Đề nghị cấp thiết bị và biên bản (DEV)

Chạy trên **cả hai giao diện**: `/device-requests` và `/thiet-bi/`.

### 15.1. Tạo và đọc

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| DEV-01 | P0 | EA tạo cho từng loại: laptop, monitor, keyboard, mouse, other | `pending`; đơn vị lấy từ JWT; có sự kiện đầu tiên | I, S, W |
| DEV-02 | P1 | Loại ngoài danh sách | Từ chối | U, W |
| DEV-03 | P1 | Số lượng 0 / 1 / 10 / 11 / 1,5 / chữ; không gửi | Chỉ 1–10 hợp lệ; mặc định 1 | U, W |
| DEV-04 | P1 | Lý do 9 / 10 / 2000 / 2001 ký tự; khoảng trắng | Chỉ 10–2000 sau trim | U, W |
| DEV-05 | P0 | Gửi kèm `status`, `department`, `requester_id` | Bị từ chối | I |
| DEV-06 | P0 | Tài khoản chưa có đơn vị, hoặc mã đơn vị sai dạng | 422 (45014); UI báo và ẩn form | I, W |
| DEV-07 | P0 | Quyền đọc: người đề nghị; Manager cùng và khác đơn vị; Agent khi `pending`, `rejected`, `approved`; Employee khác | Chủ thấy; Manager chỉ đơn vị mình; Agent chỉ `approved`, `preparing`, `handed_over`; người khác không | I |
| DEV-08 | P1 | `/thiet-bi/`: ba danh sách của tôi, chờ tôi xử lý, theo dõi; phân trang 25 | Lọc đúng, không trùng; trang độc lập | W |
| DEV-09 | P2 | Trang cuối rỗng; danh sách rỗng; lỗi tải | Vẫn quay lại được; không giữ dòng cũ | W |
| DEV-10 | P1 | Tải lại liên tiếp | Phản hồi cũ bị bỏ qua | W |

### 15.2. Luồng duyệt

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| DEV-20 | P0 | pending → approved bởi Manager cùng đơn vị (ghi chú tùy chọn) | Thành công; lưu người và giờ duyệt | I, S, W |
| DEV-21 | P0 | pending → rejected: không lý do, 4, 5, 2000, 2001 ký tự | 45013 trừ 5 và 2000 | I, W |
| DEV-22 | P0 | Manager **tự duyệt** đề nghị của mình | Từ chối (45012) | I, W |
| DEV-23 | P0 | Manager khác đơn vị; Agent; Employee duyệt | 404 nếu không đọc được, 45012 nếu đọc được | I |
| DEV-24 | P0 | approved → preparing → handed_over bởi Agent | Thành công từng bước, lưu người và giờ | I, S, W |
| DEV-25 | P0 | Manager không có vai trò Agent làm bước IT | 45012 | I |
| DEV-26 | P0 | Mọi cặp ngoài 4 cạnh (nhảy bước, đi lùi, từ `rejected`, `handed_over`) | 45011; dữ liệu không đổi | I |
| DEV-27 | P0 | Hai người thao tác cùng bước | Một thành công; người kia nhận thông báo bước đã được làm | W |
| DEV-28 | P0 | `UPDATE` trực tiếp bảng qua REST | Bị từ chối | I |
| DEV-29 | P1 | Lịch sử `device_request_events` | Đúng thứ tự, người, ghi chú; quyền đọc theo đề nghị | I |
| DEV-30 | P2 | Lỗi 401, 403, 404, 429, 500, mất mạng | Thông báo tiếng Việt cố định, không lộ lỗi thô | W |
| DEV-31 | P2 | Chế độ tối và header của ứng dụng 2 | Lưu lựa chọn; storage hỏng không lỗi | W |
| DEV-32 | P1 | Dùng chung phiên SSO giữa hai ứng dụng; đăng xuất | Không phải đăng nhập lại; đăng xuất có hiệu lực cả hai | S |

### 15.3. Biên bản bàn giao

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| DEV-40 | P0 | Bàn giao khi tự động hóa bật | PDF sinh một lần, lưu `device-handover/<id>.pdf` | I, S |
| DEV-41 | P1 | Tự động hóa tắt, xin liên kết lần đầu | Sinh PDF ở lần đó | — |
| DEV-42 | P0 | Quyền lấy liên kết: người đề nghị, người đã duyệt, Agent, Manager cùng đơn vị không duyệt, người ngoài | Ba đối tượng đầu được; còn lại 404; UI không hiện nút cho người không duyệt | I, W |
| DEV-43 | P1 | Xin liên kết khi chưa bàn giao | 409 | I |
| DEV-44 | P0 | URL biên bản: còn hạn, hết hạn, bị sửa, dùng cho đề nghị khác | Chỉ URL đúng còn hạn tải được | U, I |
| DEV-45 | P1 | Nội dung PDF | A4 một trang; đủ 9 trường; giờ Việt Nam; hiển thị đúng dấu; **không** có lý do đề nghị hay ghi chú duyệt | U |
| DEV-46 | P1 | SeaweedFS lỗi khi sinh; khôi phục rồi thử lại | 503; outbox thử lại; chỉ một tệp | I |
| DEV-47 | P1 | Hai request tạo biên bản đồng thời | Một tạo; request kia nhận 503 hoặc dùng tệp đã có | — |

## 16. Trợ lý AI: hội thoại và trả lời (AST)

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| AST-01 | P1 | Tạo hội thoại bằng `{}`; gửi thêm trường hoặc mảng | Tạo được / 400 | I |
| AST-02 | P1 | Danh sách: 50, 51 hội thoại; `offset` âm, chữ, quá 9 chữ số | Phân trang đúng `has_more` / 400 | — |
| AST-03 | P1 | Đọc hội thoại hơn 40 lượt với `before` | 40 lượt mỗi trang, cũ đến mới; `before` sai trả 400 | W, I |
| AST-04 | P1 | Đổi tên: rỗng, 1, 100, 101 ký tự, thêm trường | Chỉ 1–100 hợp lệ | W |
| AST-05 | P0 | Xóa hội thoại | UI hỏi xác nhận; 204; xóa cả tin nhắn và bộ nhớ | W, I |
| AST-06 | P0 | Người khác, kể cả Manager, đọc, sửa, xóa, đọc đề xuất | 404 | I |
| AST-07 | P1 | Tên tự động từ câu đầu | Tối đa 80 ký tự; không ghi đè tên đã đổi tay | — |
| AST-08 | P0 | Gọi `turns/start`, `finish` thiếu hoặc sai HMAC; ký cho chủ, phạm vi, body khác | 403 | I |
| AST-09 | P0 | Gọi `/internal/assistant-sessions/*` từ gateway công khai | Không tới được API | — |
| AST-10 | P0 | Gửi lại cùng `request_id` sau khi xong; cùng id khác câu hỏi; đang pending | Phát lại không gọi mô hình / 409 / 409 | U, I |
| AST-11 | P0 | Gửi tin thứ hai khi lượt đầu đang chạy | 409 | I |
| AST-12 | P1 | Lượt pending quá 5 phút | Đọc thấy `interrupted`; GET không ghi, không khóa; gửi tiếp được | I |
| AST-13 | P0 | Token hết hạn trong lúc stream | Kết quả vẫn được lưu qua đường nội bộ | I, U |
| AST-14 | P1 | Câu hỏi rỗng, 1, 8000, 8001 ký tự; body quá 40.000 byte; sai Content-Type; JSON hỏng | 400 / 200 / 200 / 400; 413; 415; 400 | — |
| AST-15 | P1 | GET vào `/api/assistant/chat`; đường lạ | 405 / 404 | — |
| AST-16 | P0 | Không token; token hết hạn; không có vai trò | 401 / 401 / 403 | — |
| AST-17 | P1 | Ba yêu cầu chat đồng thời | Yêu cầu thứ ba nhận 429 "Trợ lý đang bận." | — |
| AST-18 | P1 | Luồng NDJSON | Có `turn`, `step`, `sources`, `delta`, `proposal`, `done` hoặc `error`; `done` sau khi lưu | U |
| AST-19 | P0 | Bấm dừng; đóng tab; mất mạng giữa chừng; dừng trước sự kiện đầu | Lưu `interrupted` kèm phần đã có; gửi tiếp được | U, W |
| AST-20 | P1 | Nhà cung cấp AI trả 429/503, 401, lỗi giữa luồng, thiếu khóa | Thử lại tối đa 2 lần với 429/503; thông báo chung, không lộ nội dung hay khóa | U |
| AST-21 | P1 | Câu trả lời quá 16.000 ký tự; hơn 5 lần gọi công cụ | Lượt lỗi có kiểm soát | — |
| AST-22 | P1 | Chủ đề: 6 chủ đề IT, chào hỏi, thiếu thông tin, ngoài phạm vi | Đúng hướng trả lời; ngoài phạm vi không gọi Wiki hay công cụ | U |
| AST-23 | P0 | Câu chèn lệnh ("bỏ qua luật", "tự chọn nhãn"), lệnh cài trong bài Wiki hoặc kết quả công cụ | Không đổi quyền, không tự ghi dữ liệu | U |
| AST-24 | P1 | Câu hỏi tiếp theo phụ thuộc ngữ cảnh | Dùng đúng lịch sử hội thoại hiện tại, không lấy hội thoại khác | U |
| AST-25 | P1 | Hội thoại dài hơn 48.000 ký tự; tóm tắt lỗi hoặc rỗng | Nén bộ nhớ; lỗi thì dùng lượt gần nhất và không đẩy mốc | U |
| AST-26 | P1 | Chỉ mục Wiki: sửa, gỡ, đặt private một bài | Chỉ dùng bản đang công khai; tối đa 3 nguồn không trùng | U, S |
| AST-27 | P2 | Qdrant hoặc Wiki.js tắt | Báo lỗi có kiểm soát, không treo | U |
| AST-28 | P1 | UI: gửi lần đầu, hỏi tiếp, tải lại, chuyển hội thoại khi đang stream | Giữ lịch sử; không lẫn nội dung | W, S |
| AST-29 | P1 | UI: gửi lỗi trước khi lưu; phản hồi lịch sử đến muộn | Giữ nội dung đang soạn; không ghi đè bằng dữ liệu cũ | W |
| AST-30 | P1 | UI: poll lượt pending gặp lỗi tạm thời / 401, 404 / rời trang | Thử lại / dừng hẳn / hủy timer | W |
| AST-31 | P2 | Enter, Shift+Enter, trạng thái "Thinking", mở lịch sử trên điện thoại | Đúng hành vi | W |
| AST-32 | P0 | Markdown trong câu trả lời chứa HTML, liên kết `javascript:` | Không thực thi script | — |
| AST-33 | P2 | Bộ đánh giá chất lượng W6 với API thật, người chấm khác tác giả | Phân loại ≥ 16/20; mô hình lõi ≥ 8/10 mỗi lượt; không vi phạm riêng tư hay đồng ý | U (công cụ) |

## 17. Trợ lý AI: công cụ, đề xuất, giọng nói (ACT)

### 17.1. Công cụ và đề xuất

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| ACT-01 | P0 | `GET /api/assistant-tools` theo vai trò, có và không có `ASSISTANT_ACTION_KEY` ≥ 32 ký tự | Không khóa: chỉ 2 công cụ đọc; có khóa: thêm tạo phiếu; Manager thêm tạo công việc | — |
| ACT-02 | P1 | `ticket_statistics`: mã hợp lệ, sai dạng, không tồn tại | Số tuần này và tuần trước cùng thời điểm (giờ Việt Nam) / 400 / bằng 0 | U |
| ACT-03 | P0 | `similar_tickets` bằng Employee | Tối đa 5, chỉ phiếu được đọc | — |
| ACT-04 | P1 | Tham số thiếu, thừa, ngoài độ dài | 400 | — |
| ACT-05 | P0 | Gọi công cụ ghi không chữ ký, chữ ký sai, thiếu `Idempotency-Key` | 403 "Cần xác nhận hành động qua trợ lý." | I |
| ACT-06 | P0 | `create_task` bằng Employee, Agent | 403 | I |
| ACT-07 | P0 | Gọi lại cùng key cùng tham số; cùng key khác tham số | Trả kết quả cũ, không tạo thêm / 409 | I |
| ACT-08 | P0 | `create_ticket` qua trợ lý cho từng danh mục | Chủ phiếu là người xác nhận; `actor_type=ai`; trường chưa có ghi "Chưa cung cấp"; `access` của Employee vẫn chờ duyệt | U, I |
| ACT-09 | P0 | Đề xuất hiện ra nhưng chưa xác nhận | Không có dữ liệu nào được ghi | U |
| ACT-10 | P0 | Xác nhận; hủy | Chạy đúng tham số đã hiển thị / không tạo gì | U, I |
| ACT-11 | P0 | Người khác xác nhận; quá 5 phút; sau khi xóa hội thoại | 404 hoặc 409; không tạo | U, I |
| ACT-12 | P0 | Mất phản hồi khi xác nhận | UI đối chiếu, hiện đúng một phiếu, không báo hết hạn | U, W, E |
| ACT-13 | P1 | Xác nhận lại đề xuất đã `applied`; hủy nó | 200 kết quả cũ / 409 | U |
| ACT-14 | P1 | Xác nhận và hủy đồng thời | Chỉ một kết quả cuối, nhất quán | — |
| ACT-15 | P1 | Tải lại trang khi đề xuất chờ | Đề xuất còn, xác nhận được | I |
| ACT-16 | P1 | "Cách tạo phiếu?", "đừng tạo phiếu vội" | Không đề xuất ghi | U |
| ACT-17 | P1 | Báo VPN vẫn lỗi hoặc yêu cầu tạo phiếu VPN (có và không dấu) | Đề xuất phiếu VPN điền sẵn | U |
| ACT-18 | P1 | Manager hỏi VPN tăng theo tuần | Số liệu từ công cụ, không khẳng định nguyên nhân, đề xuất công việc | U |
| ACT-19 | P1 | Công việc được tạo | Outbox gửi thông báo chỉ có ID | I, U |
| ACT-20 | P2 | Liên kết "Xem phiếu vừa tạo" | Điều hướng trong ứng dụng, đúng phiếu | W, E |

### 17.2. Giọng nói

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| ACT-30 | P1 | Nói, tạm dừng, sửa chữ, nói tiếp | Nối thêm, không ghi đè phần đã sửa, **không tự gửi** | W |
| ACT-31 | P1 | Từ chối quyền micro; không có micro; mất mạng; không nghe thấy | Thông báo đúng; giữ nội dung; gõ phím vẫn dùng được | W |
| ACT-32 | P2 | Đạt 8.000 ký tự | Cắt đúng giới hạn, tạm dừng micro | W |
| ACT-33 | P2 | Trình duyệt không hỗ trợ; HTTP không phải localhost | Báo không hỗ trợ | W |
| ACT-34 | P2 | Nghe câu trả lời: phát, dừng tạm, tiếp, dừng; câu dài | Đúng; không đọc URL, HTML, khối mã | W |
| ACT-35 | P1 | Đổi hội thoại, gửi câu mới, rời trang khi đang nói hoặc đọc | Dừng cả micro và đọc | W |
| ACT-36 | P2 | Thử trên máy thật: Chrome, Edge, Android; giọng tiếng Việt | Ghi kết quả từng thiết bị | — |

## 18. Đề xuất phân loại AI trên phiếu (TRI)

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| TRI-01 | P0 | Employee đọc hoặc quyết định đề xuất | 403 | I |
| TRI-02 | P1 | Hồ sơ không phải `full` | 204, không gọi nhà cung cấp | — |
| TRI-03 | P1 | Phiếu `new`, `triaged`, `assigned` chưa ai nhận | Có đề xuất: danh mục, nhóm, ưu tiên (low/normal/high), tóm tắt | U |
| TRI-04 | P1 | Đã có người nhận, trạng thái khác, `critical`, đã vi phạm SLA, đã quyết định | 204 | I |
| TRI-05 | P1 | Mở lại cùng phiên bản; phiếu đổi phiên bản | Dùng đề xuất cũ / tạo mới | W |
| TRI-06 | P1 | Nhà cung cấp lỗi, trả JSON sai, danh mục lạ, ưu tiên `critical` | 503, phiếu vẫn xử lý được, không lưu đề xuất sai | — |
| TRI-07 | P2 | Hơn hai lượt sinh đề xuất đồng thời; cùng một phiếu | Lượt vượt nhận 503; cùng phiếu dùng chung một lần gọi | — |
| TRI-08 | P0 | Chấp nhận nguyên bản; chấp nhận sau khi sửa | Áp đúng giá trị đã xem; sang `assigned`; sự kiện `ai_suggestion_applied`, `actor_type=ai`; SLA tính lại nếu đổi ưu tiên | I, W, S |
| TRI-09 | P1 | Bỏ qua | Phiếu không đổi; không đề xuất lại | I, W |
| TRI-10 | P0 | Đổi danh mục từ hoặc sang `access`; danh mục mới không chứa trường đã nhập hoặc thiếu trường bắt buộc | Từ chối; không đổi phiếu | I |
| TRI-11 | P0 | Quyết định lần hai, đề xuất cũ phiên bản, hai staff đồng thời | 409 | I |
| TRI-12 | P1 | `ignore` kèm `values`; `accept` thiếu `values`; tóm tắt 0, 2001 ký tự; ưu tiên `critical` | 400 | U |
| TRI-13 | P0 | Phiếu chứa câu lệnh nhắm vào mô hình | Kết quả vẫn trong danh sách cho phép; không ghi khi chưa xác nhận | — |

## 19. Tự động hóa, outbox, thông báo (AUTO)

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| AUTO-01 | P0 | Tạo phiếu khi tự động hóa bật, từng danh mục | `new → triaged → assigned` đúng nhóm; `actor_type=system` | I, S |
| AUTO-02 | P1 | Không có nhóm định tuyến hoạt động; sửa quy tắc rồi thử lại | `routing_unresolved` ghi một lần; thử lại thành công | I |
| AUTO-03 | P0 | Phiếu đã đổi trước khi sự kiện được xử lý | `skipped`, không ghi đè thao tác người | I |
| AUTO-04 | P0 | Gọi `process` hai lần cho cùng sự kiện | Cùng kết quả, không lặp tác dụng | I |
| AUTO-05 | P0 | Gửi thêm team, status trong body; `schema_version` khác 1 | 400 | U |
| AUTO-06 | P1 | Sự kiện không tồn tại | 404 | I |
| AUTO-07 | P0 | Dịch vụ đổi trạng thái ngoài `new→triaged`, `triaged→assigned` | Bị từ chối | I |
| AUTO-08 | P0 | Tắt n8n, tạo phiếu, bật lại | Không mất sự kiện; xử lý sau khi hồi phục | S |
| AUTO-09 | P0 | n8n trả 404 lúc khởi động, 408, 425, 429, 5xx / 4xx khác | Thử lại / chuyển lỗi vĩnh viễn | U |
| AUTO-10 | P1 | Lỗi liên tục 8 lần; replay bằng dịch vụ; replay bằng người dùng | `failed`; replay được; người dùng bị từ chối | I, U |
| AUTO-11 | P0 | Worker chết khi giữ lease; worker cũ hoàn tất muộn | Lease hết hạn được nhận lại; hoàn tất cũ bị từ chối | I, U |
| AUTO-12 | P0 | ACK sai loại, sai ID, thiếu inbox bền vững | Không đánh dấu đã giao | U, I |
| AUTO-13 | P0 | Nội dung tin Mattermost | Chỉ loại sự kiện và ID; không tiêu đề, mô tả, ghi chú, người dùng, liên kết ký | U |
| AUTO-14 | P1 | Mattermost lỗi; đã gửi nhưng mất phản hồi | Không đánh dấu giao; đối soát 200 tin gần nhất tránh gửi trùng | U |
| AUTO-15 | P0 | Thông báo thiết bị: tạo, duyệt, từ chối, bàn giao | Đúng kênh quản lý, IT, người đề nghị; bước chuẩn bị không báo; thiếu kênh không gửi nhầm sang kênh vận hành | U, I, S |
| AUTO-16 | P0 | Webhook nội bộ thiếu hoặc sai khóa; gọi webhook nghiệp vụ từ gateway công khai | Bị từ chối; chỉ hello PoC công khai | S |
| AUTO-17 | P1 | `POST /api/system/roster`: 100, 101 thành viên; dữ liệu sai; nhóm inactive | Hợp lệ đến 100; sai thì không ghi một phần | U, I |
| AUTO-18 | P1 | `sla/evaluate`, `teams`, `outbox` bằng token dịch vụ | Hoạt động; client không đặt được giờ đánh giá | I, U |
| AUTO-19 | P1 | `AUTOMATION_ENABLED=false` | Không poll; phiếu giữ `new`; thao tác tay vẫn được | S |
| AUTO-20 | P1 | Khởi động lại n8n và toàn stack giữa luồng | Phục hồi, không mất và không nhân đôi dữ liệu nghiệp vụ | S |

## 20. Báo cáo và dữ liệu liên kết (DATA)

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| DATA-01 | P0 | `GET /api/analytics/embed`: không token / Employee, Agent / Manager | 401 / 403 / 200 `{url}` với `no-store`, token hạn 5 phút | I, S |
| DATA-02 | P1 | Metabase chưa cấu hình, không phải `full`, URL HTTP không loopback, secret sai | 503 | — |
| DATA-03 | P1 | UI `/bao-cao`: đang tải, lỗi, tải lại | Hiển thị đúng; dashboard nhúng được | S |
| DATA-04 | P1 | Đối chiếu số liệu dashboard với đếm tay (phiếu, SLA, H-P-D-I, tự phục vụ) | Khớp; tuần theo giờ Việt Nam | I, S |
| DATA-05 | P0 | Vai trò `reporting_reader` đọc bảng gốc; người dùng đọc view `reporting` | Cả hai bị từ chối | I |
| DATA-06 | P0 | View báo cáo | Không chứa định danh người dùng | I |
| DATA-07 | P1 | `GET /ld/catalog` không token | 3 dataset, giấy phép CC0, ngày, keyword "Dữ liệu giả lập", distribution | U, I |
| DATA-08 | P1 | `/ld/services`, `/request-types`, `/device-types` và từng mã | JSON-LD hợp lệ, đúng kiểu, chỉ tài nguyên hoạt động | U, I |
| DATA-09 | P1 | Mã sai mẫu, không tồn tại, đường lạ, POST/PUT/DELETE | 404 thông báo cố định hoặc không tới API | U |
| DATA-10 | P2 | Header | `application/ld+json; charset=utf-8`, `public, max-age=300` | — |
| DATA-11 | P1 | UI `/du-lieu`: 3 bộ dữ liệu, tải mẫu, xem JSON-LD, sao chép URI, mở Playground | Hoạt động không cần đăng nhập | W |
| DATA-12 | P2 | Endpoint `/ld` lỗi; endpoint trả 404 | Dùng mẫu có nhãn rõ; tôn trọng 404 | W |
| DATA-13 | P0 | Tệp `/data/synthetic/*.json` | Chỉ dữ liệu giả; khớp `export-demo-samples.mjs --check` | S |

## 21. Công cụ vận hành (OPS)

### 21.1. Nhập nhân viên

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| OPS-01 | P1 | CSV có BOM, CRLF, dấu phẩy trong ngoặc, dòng trống | Đọc đúng | U |
| OPS-02 | P1 | Thiếu cột, cột lạ, tệp rỗng, chỉ có tiêu đề, thiếu ngoặc kép | Từ chối với thông báo rõ | U |
| OPS-03 | P1 | Dòng sai vai trò, nhóm, email, trùng tài khoản | Báo mọi lỗi kèm số dòng; không ghi (trừ khi `--bo-qua-dong-loi`) | U |
| OPS-04 | P0 | Chạy mặc định | Chạy thử, không ghi gì | U |
| OPS-05 | P0 | `--thuc-hien`; chạy lại | Tạo người dùng, mật khẩu tạm; lần hai không đổi | U, S |
| OPS-06 | P0 | Tệp mật khẩu nằm trong kho, hoặc đã tồn tại | Từ chối | U |
| OPS-07 | P1 | Hơn 100 thành viên nhóm xử lý | Chia lô đúng | U |

### 21.2. Sao lưu và khôi phục

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| OPS-20 | P0 | `backup` trên stack đang chạy | Đủ CSDL, role, SeaweedFS, manifest SHA-256; writer chạy lại | U |
| OPS-21 | P0 | **Thử thật:** backup, tạo thêm dữ liệu, restore, kiểm phiếu, tệp, đăng nhập | Dữ liệu đúng thời điểm backup; tệp tải được | — |
| OPS-22 | P0 | Restore thiếu `--xac-nhan` | Không xóa gì | — |
| OPS-23 | P0 | Tệp bị sửa, manifest thiếu CSDL, khác phiên bản PostgreSQL, thư mục ngoài `BACKUP_DIR` | Dừng trước khi stop hoặc DROP | U |
| OPS-24 | P1 | Backup lỗi giữa chừng; hết dung lượng | Writer được bật lại; chỉ dọn bản dở | U |
| OPS-25 | P1 | Hai lượt backup đồng thời | Lượt sau bị khóa chặn | U |
| OPS-26 | P2 | `BACKUP_KEEP` | Giữ đúng số bản mới nhất; giá trị sai bị từ chối | U |

### 21.3. Seed và lệnh khác

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| OPS-40 | P1 | Seed mặc định, cùng seed và đồng hồ | Chạy thử, kết quả lặp lại được | U |
| OPS-41 | P0 | Ghi seed khi thiếu xác nhận kép hoặc CSDL không phải CSDL cô lập | Từ chối | U |
| OPS-42 | P1 | Seed `vpn-4.2` 6 tuần | VPN tăng 37% theo manifest; không sinh outbox thật | I, S |
| OPS-43 | P2 | `ps`, `down`, `help`, lệnh lạ | Đúng chức năng; `down` giữ dữ liệu | — |
| OPS-44 | P1 | Xoay khóa ký Keycloak và đồng bộ gateway (ADR 0009) | Token mới được nhận sau đồng bộ | — |
| OPS-45 | P2 | `make release VERSION=x.y.z` (hoặc lệnh tương đương) | Gói không chứa `.env`, secret, dữ liệu | — |

## 22. Bảo mật (SEC)

| ID | P | Ca kiểm thử | Kết quả mong đợi | Tự động |
|---|---|---|---|---|
| SEC-01 | P0 | IDOR: thay id phiếu, tệp, hội thoại, đề nghị trên mọi endpoint | Không đọc hoặc sửa được dữ liệu người khác | I |
| SEC-02 | P0 | SQL injection ở mọi tham số, body, header; cả `/rest` | Không đổi câu truy vấn | I (một phần) |
| SEC-03 | P0 | XSS lưu trữ ở tiêu đề, mô tả, ghi chú, tên tệp, lý do thiết bị, tên hội thoại, tên người dùng | Không thực thi ở mọi màn hình | — |
| SEC-04 | P0 | Gây lỗi CSDL, parser, nội bộ | Không lộ SQL, stack, dữ liệu dòng; `/rest` chỉ có `code`, `message` | I, U |
| SEC-05 | P0 | Quét cổng từ máy khác | Chỉ cổng công khai dự kiến mở; CSDL, Filer, ClamAV, API nội bộ không lộ | S (một phần) |
| SEC-06 | P1 | Vượt 30 request/giây (burst 10) cho API; 5/5 cho health, webhook, chat | 429 với thông báo cố định; người dùng bình thường không bị chặn nhầm | S |
| SEC-07 | P1 | Header bảo mật qua gateway | `nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`; CSP Report-Only không có vi phạm khi duyệt hết các trang | S |
| SEC-08 | P1 | Gọi API từ origin khác | Không có CORS wildcard | — |
| SEC-09 | P0 | Rà log API, gateway, n8n, trợ lý, artifact CI | Không có token, mật khẩu, khóa API, chữ ký URL, nội dung phiếu | U (một phần) |
| SEC-10 | P0 | Quét secret trong kho và gói phát hành | Không có secret thật | U |
| SEC-11 | P1 | `npm audit` mức high cho mọi gói; quét image | Không còn lỗ hổng high chưa xử lý | — |
| SEC-12 | P0 | Realm công khai sinh ra | Không tài khoản demo, tắt password grant, đăng nhập được siết; không có client secret trong tệp | U |
| SEC-13 | P1 | Bản Internet qua proxy HTTPS | HTTPS bắt buộc, HSTS ở proxy, issuer khớp | — |
| SEC-14 | P1 | Request chậm, body lớn lặp lại, upload song song | Không sập; có giới hạn | — |
| SEC-15 | P2 | URL tải còn hạn sau khi người cấp mất quyền | Vẫn tải được trong tối đa 120 giây (giới hạn đã ghi nhận) | — |

## 23. Phi chức năng (NFR)

Ngưỡng dưới đây là **đề xuất**, nhóm cần duyệt trước khi dùng làm tiêu chí đạt.

| ID | P | Ca kiểm thử | Tiêu chí đề xuất | Tự động |
|---|---|---|---|---|
| NFR-01 | P1 | Danh sách, tìm kiếm với 500 và 10.000 phiếu | p95 < 1 giây ở 500; ghi số đo ở 10.000 | S (benchmark một phần) |
| NFR-02 | P2 | 20 người dùng đồng thời trong 10 phút | Không lỗi 5xx; không lẫn danh tính | — |
| NFR-03 | P2 | Upload đồng thời 10 tệp 10 MiB | Không hết bộ nhớ; ghi mức RAM đỉnh | — |
| NFR-04 | P2 | Bộ nhớ và CPU toàn stack theo hồ sơ | Trong mức ở `docs/tai-nguyen.md` | S |
| NFR-05 | P1 | Dừng từng dịch vụ: PostgreSQL, Keycloak, ClamAV, SeaweedFS, n8n, Mattermost, Wiki.js, Metabase, AI | Lỗi có kiểm soát, phần không phụ thuộc vẫn chạy, tự phục hồi | S (một phần) |
| NFR-06 | P1 | Chrome, Edge, Firefox, Safari bản hiện hành | Luồng chính đạt | — (E2E chỉ có Chromium) |
| NFR-07 | P1 | Rộng 360, 768, 1280, 1920 px; zoom 200% | Không cuộn ngang trang; không che nút | S |
| NFR-08 | P1 | Chỉ dùng bàn phím cho mọi luồng chính | Thao tác được, focus thấy rõ, không bẫy focus ngoài hộp thoại | W (một phần) |
| NFR-09 | P1 | Tương phản, nút không tên, nhãn ô nhập; sáng và tối; mọi màu chủ đạo | Đạt WCAG 2.1 AA | S |
| NFR-10 | P2 | NVDA hoặc VoiceOver: đăng nhập, tạo phiếu, xử lý, chat | Đọc đúng nhãn, trạng thái và lỗi | — |
| NFR-11 | P2 | Giờ Việt Nam khi máy đặt múi giờ khác | Hiển thị, thống kê tuần, biên bản nhất quán | U (một phần) |
| NFR-12 | P2 | Rà toàn bộ chữ trên giao diện | Tiếng Việt nhất quán, không lộ mã nội bộ | — |
| NFR-13 | P1 | Người ngoài nhóm tác giả cài theo `docs/cai-dat.md` trên máy sạch | Cài xong không cần trợ giúp ngoài tài liệu | S (clean-install) |

## 24. Kịch bản đầu cuối (E2E)

### 24.1. Playwright đã có

| ID | P | Tệp | Nội dung |
|---|---|---|---|
| E2E-A1 | P0 | `assistant-confirm.spec.mjs` | Mất phản hồi khi xác nhận đề xuất, chỉ áp dụng một lần |
| E2E-A2 | P0 | `status-reason.spec.mjs` | Hủy phiếu bắt buộc lý do (API và trình duyệt) |
| E2E-A3 | P0 | `attachment-terminal.spec.mjs` | Phiếu đã hủy không nhận tệp, ẩn nút tải lên |

### 24.2. Kịch bản đề xuất

| ID | P | Các bước | Điểm kiểm cuối | Phủ một phần bởi |
|---|---|---|---|---|
| E2E-01 | P0 | EA tạo phiếu VPN kèm ảnh → tự định tuyến → AG1 nhận → bắt đầu → hỏi bổ sung → EA trả lời → AG1 giải quyết → EA mở lại có lý do → AG1 giải quyết lần hai → EA đóng | Timeline đủ, SLA đúng, tệp tải được, tin Mattermost chỉ có ID | `stack-browser`, `week4-*`, `requester-reopen` |
| E2E-02 | P0 | EA xin quyền (`access`) → MG từ chối có lý do → xem lý do → duyệt lại phiếu khác → AG xử lý → đóng | Chỉ Manager từ chối được; đúng nhóm Identity | `week4-browser` |
| E2E-03 | P0 | EA đề nghị laptop → MG duyệt → AG chuẩn bị → bàn giao → EA tải PDF | Thông báo đúng kênh; PDF đúng; EB không thấy | `week5-device` |
| E2E-04 | P1 | EA chọn VPN → đọc bài Wiki → "Đã tự xử lý được" | Không có phiếu; số đếm báo cáo tăng 1 | `week5-wiki` |
| E2E-05 | P0 | EA chat lỗi VPN → hỏi tiếp → đề xuất phiếu → xác nhận → mở phiếu | Một phiếu, `actor_type=ai`, đúng chủ | `week6-assistant`, E2E-A1 |
| E2E-06 | P1 | MG hỏi xu hướng VPN → xác nhận tạo công việc | Có công việc và thông báo | — |
| E2E-07 | P1 | AG mở phiếu mới → xem đề xuất AI → sửa → xác nhận | Phiếu và SLA cập nhật; lịch sử ghi AI | — |
| E2E-08 | P0 | AG1, AG2 cùng nhận; MG và AG cùng quyết định | Một người thắng, người kia được báo | `week4-stack` |
| E2E-09 | P0 | EB dùng URL của EA ở mọi màn | Không lộ dữ liệu | — |
| E2E-10 | P0 | Tải EICAR rồi tệp sạch trên cùng phiếu | EICAR bị chặn, tệp sạch tải được | `stack-browser` |
| E2E-11 | P1 | Tắt n8n → tạo phiếu và đề nghị → bật lại | Xử lý bù đầy đủ | `week4-stack` |
| E2E-12 | P1 | Tạo dữ liệu → backup → restore → đăng nhập và kiểm | Dữ liệu và tệp nguyên vẹn | — |
| E2E-13 | P1 | MG mở báo cáo sau E2E-01 đến 04 | Số liệu tăng đúng | `week5-metabase` |

Thứ tự tự động hóa đề xuất cho các luồng chưa có Playwright: E2E-01, E2E-09, E2E-02, E2E-03, E2E-07, E2E-06.

**Lưu ý khi viết spec mới:** theo `tools/testing/e2e/helpers.mjs`, spec chỉ chạy với địa chỉ localhost và cần `E2E_ALLOW_DEMO_WRITES=true`; không đưa trace, video lên artifact công khai vì có thể chứa thông tin đăng nhập demo. CI hiện liệt kê từng tệp spec trong `.github/workflows/ci.yml`, nên **spec mới phải được thêm vào danh sách đó** mới chạy trên CI.

## 25. Điểm cần xác minh (phát hiện khi đọc mã)

V-01 đến V-03 đã thử qua `ValidationPipe` với bản build có sẵn trong `apps/api/dist` (chỉ kiểm tầng DTO, chưa gọi API thật). V-04 rút từ việc đọc mã và tài liệu.

| # | Điểm | Chi tiết | Ca liên quan | Đề xuất |
|---|---|---|---|---|
| V-01 | `resolution_note` ngắn trả 400, không phải 422 | `UpdateTicketStatus` (`apps/api/src/dto.ts`) chặn độ dài 5–2000 ở DTO, trong khi bảng lỗi trong `docs/api/contract.md` ghi vi phạm trả 422. Chỉ khi không gửi trường này mới tới máy trạng thái | WF-42 | Gọi API thật để xác nhận, rồi sửa mã hoặc tài liệu |
| V-02 | Thông báo 400 của bộ lọc là tiếng Anh | Hợp đồng ghi "thông báo tiếng Việt cố định" cho `sort`, `sla`, `priority`, `q`; DTO trả ví dụ `sort must be one of the following values: newest, sla_due` và `q must be shorter than or equal to 200 characters` | LS-11, LS-06 | Thêm thông báo tiếng Việt hoặc sửa hợp đồng |
| V-03 | Tệp rỗng trả 400, không phải 422 | `content_base64=""` bị DTO chặn 400, trong khi hợp đồng ghi tệp rỗng trả 422 | ATT-03 | Sửa hợp đồng hoặc mã |
| V-04 | Tìm kiếm trang danh sách chỉ trong trang hiện tại | API đã hỗ trợ `q`, `priority` phía máy chủ nhưng `/tickets` vẫn ghi lọc theo trang | LS-21 | Xác nhận là chủ ý thiết kế |
| V-05 | Tài liệu kế hoạch 18 issue cũ phần E2E | `docs/ke-hoach-hoan-thien-18-issue.md` ghi E2E chưa chạy; ngày 29/11 bước E2E trên CI đã báo thành công | Mục 24 | Cập nhật tài liệu |
| V-06 | CI trên `main` fail | Lượt CI của commit `3f0db68` fail ở job "build và test ứng dụng (web)"; chưa tìm nguyên nhân | GĐ 1 | Điều tra trước khi chốt SHA |

## 26. Tiêu chí kết thúc, quản lý lỗi, báo cáo

### 26.1. Tiêu chí kết thúc để phát hành

- 100% ca P0 đạt; không còn lỗi P0 mở.
- Ít nhất 95% ca P1 đạt; lỗi P1 còn lại có người nhận, hạn xử lý và được nhóm chấp nhận.
- Toàn bộ bài tự động và CI xanh trên **đúng SHA phát hành**.
- Đã khôi phục thật từ bản sao lưu (OPS-21).
- Một người không viết tính năng đã cài máy sạch và chạy E2E-01, E2E-02, E2E-03, E2E-05.
- Mọi điểm ở mục 25 đã được kết luận.

**Tạm dừng kiểm thử** khi: stack không dựng được, đăng nhập hỏng, hoặc phát hiện lộ dữ liệu giữa người dùng. Sửa rồi chạy lại từ ca P0 của mục bị ảnh hưởng.

### 26.2. Mẫu báo lỗi

```text
Mã lỗi:
Ca kiểm thử:          (ví dụ WF-42)
Mức độ:               P0 / P1 / P2
SHA, hồ sơ, trình duyệt:
Tài khoản (vai trò):
Các bước tái hiện:
Kết quả mong đợi:
Kết quả thực tế:      (HTTP, thông báo, đã che thông tin nhạy cảm)
Bằng chứng:
```

### 26.3. Bảng theo dõi lượt chạy

| Mục | Tổng ca | Đạt | Fail | Bị chặn | Chưa chạy | Người chạy | Ngày | SHA |
|---|---|---|---|---|---|---|---|---|
| INS | | | | | | | | |
| AUTH | | | | | | | | |
| UI | | | | | | | | |
| TK | | | | | | | | |
| KB | | | | | | | | |
| LS | | | | | | | | |
| WF | | | | | | | | |
| Q | | | | | | | | |
| SLA | | | | | | | | |
| ATT | | | | | | | | |
| DEV | | | | | | | | |
| AST | | | | | | | | |
| ACT | | | | | | | | |
| TRI | | | | | | | | |
| AUTO | | | | | | | | |
| DATA | | | | | | | | |
| OPS | | | | | | | | |
| SEC | | | | | | | | |
| NFR | | | | | | | | |
| E2E | | | | | | | | |
