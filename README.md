# DX-Desk

Hệ thống tiếp nhận và tự động xử lý yêu cầu IT nội bộ, xây dựng trên nền tảng DX-OS Open-Core theo mô hình H-P-D-I.
Sản phẩm dự thi Olympic Tin học Sinh viên Việt Nam 2026, nội dung Phần mềm nguồn mở (đội TLU-OpenCoreSQN, Trường Đại học Thủy lợi).

> Trạng thái: **v0.5.0** (mốc M4): thêm Wiki.js, Metabase, ứng dụng 2 "Xin cấp thiết bị", biên bản PDF, JSON-LD/DCAT; nền tảng từ v0.1.0 có auto-route VPN,
> outbox/retry, kênh Mattermost, bảng việc Agent và queue phê duyệt Manager,
> cùng nền tảng/RLS, OTP và tệp quét virus/URL ký của tuần 3.
> Xem [CHANGELOG](CHANGELOG.md), [hợp đồng API](docs/api/contract.md), các lệnh kiểm thử bên dưới và CI đúng SHA.

## Tầng 1 gồm những gì

| Dịch vụ | Vai trò | Cách truy cập từ máy chủ |
|---|---|---|
| Keycloak | Định danh, SSO, OTP | http://localhost:8080 |
| Apache APISIX | Cổng API (điểm vào duy nhất) | http://localhost:9080 |
| PostgreSQL + PostgREST | Dữ liệu có cấu trúc và REST API | qua APISIX: `/rest/` |
| SeaweedFS | Kho tệp, tương thích S3 | chỉ trong mạng nội bộ |
| ClamAV | Quét mã độc tệp tải lên | chỉ trong mạng nội bộ |
| n8n | Tự động hóa quy trình | qua APISIX: `/webhook/` |
| Mattermost Team Edition | Thông báo riêng cho nhóm hỗ trợ | http://localhost:18065 |

## Yêu cầu

- Docker Engine và Docker Compose v2; cấu hình đã kiểm bằng Compose 2.40.3.
- Node.js >=22.12 cho runner đa nền tảng; GNU Make là giao diện lệnh tùy chọn dùng chung runner.
- Máy demo mục tiêu 16 GB RAM. Số đo tạm W4-09: cả hai hồ sơ dùng khoảng 3 GiB RAM container
  (mô hình AI chạy qua API bên thứ ba, không tốn RAM máy); bảng theo dịch vụ ở [docs/tai-nguyen.md](docs/tai-nguyen.md).

## Chạy từ mã nguồn

```bash
git clone https://github.com/TLU-OpenCoreSQN/dx-desk.git
cd dx-desk
cp .env.example .env     # cấu hình local; runner chưa hỗ trợ triển khai public
make up                  # dựng Tầng 1, chờ tất cả dịch vụ healthy
make ps                  # xem trạng thái
```

`DXDESK_DEPLOYMENT=local` (mặc định) chỉ cho URL trình duyệt dùng host loopback.
`up` kiểm secret/URL trước mọi ghi bootstrap hoặc gọi Docker; biến shell có ưu tiên hơn `.env` như Compose.
`public` chặn secret mẫu/thiếu secret tĩnh và URL ngoài máy dùng HTTP. **Qua kiểm tra không có nghĩa deploy-ready**:
runner vẫn từ chối mọi `up` public vì bootstrap `localDemo` chưa an toàn cho Internet; cấu hình định danh,
HTTPS/proxy và hardening còn chờ quyết định nhóm. Secret dịch vụ do runner sinh được phép trống trước bootstrap.
Đổi `.env` không tự xoay mật khẩu trong volume hiện có; xem [vận hành](docs/van-hanh.md#secret-preflight-90).
Kiểm thử độc lập, không Docker: `node --test tests/check-secrets.test.mjs`.

Giao diện theo [DESIGN.md](DESIGN.md); rà tương phản và bố cục bằng dữ liệu giả: `npm run ui-audit --prefix tools/testing`.

Các lệnh khác: `make down` (dừng, giữ dữ liệu), `make reset` (xóa dữ liệu và dựng lại từ đầu), `make logs SERVICE=keycloak`,
`make backup` / `make restore BACKUP=<thư-mục>` (sao lưu và khôi phục, xem [cài đặt](docs/cai-dat.md#sao-lưu-và-khôi-phục-w7-01)).
Lần đầu ClamAV cần vài phút để tải cơ sở dữ liệu mẫu virus.

Trên Windows PowerShell, có Docker Desktop chạy Linux containers:

```powershell
Copy-Item .env.example .env
node scripts/dxdesk.mjs up
node scripts/dxdesk.mjs verify
```

Web: **http://localhost:9080**. Đăng nhập qua Keycloak rồi tạo/xem yêu cầu IT,
xem lịch sử và tạo yêu cầu thiết bị tối thiểu. Frontend dùng React/TypeScript,
Vite, Tailwind; backend NestJS/TypeScript; database PostgreSQL.
Ứng dụng 2 "Xin cấp thiết bị": **http://localhost:9080/thiet-bi/** — dùng chung đăng nhập, gọi thẳng
PostgREST bằng token người dùng (W5-01).
Mọi request web đi qua APISIX. Employee chỉ xem dữ liệu của mình, Agent/Manager
đọc dữ liệu hỗ trợ, Critical chỉ dành cho Manager.

Tài liệu: [cài đặt](docs/cai-dat.md), [dữ liệu](docs/du-lieu.md),
[hợp đồng API](docs/api/contract.md), [OpenAPI](docs/api/openapi.yaml),
[demo tuần 2](docs/demo-tuan-2.md), [ADR](docs/adr/README.md).
Kết quả đã chạy và phần còn thiếu: [báo cáo kiểm thử tuần 2](docs/bao-cao-kiem-thu-tuan-2.md),
[hoàn thiện tuần 3](docs/hoan-thien-tuan-3.md), [phát hành v0.1.0](docs/phat-hanh-v0.1.0.md).

## Kiểm thử

```sh
npm ci --prefix apps/api
npm test --prefix apps/api
npm ci --prefix apps/web
npm run build --prefix apps/web
npm test --prefix apps/web
npm ci --prefix tools/testing
npm run integration --prefix tools/testing
```

Integration dùng PostgreSQL portable và PostgREST thật, không cần Docker.
Nghiệm thu đầy đủ Keycloak/APISIX/n8n cần Docker:
`node scripts/stack-test.mjs --restart-n8n`.
RAM theo dịch vụ đo bằng `node scripts/benchmark-stack.mjs`, kết quả ở [docs/tai-nguyen.md](docs/tai-nguyen.md).

### Tự động hóa và hàng đợi

`node scripts/dxdesk.mjs up` sinh secret local và cấu hình client automation,
roster Keycloak thật cùng kênh Mattermost riêng. Agent dùng `/work-queue`, Manager
dùng `/approvals`. `demo-light` đủ luồng tuần 4; `full` bật thêm trợ lý AI (Qdrant, chỉ mục Wiki), cần `AI_API_KEY` của nhà cung cấp mô hình ([ADR 0011](docs/adr/0011-mo-hinh-ai-qua-api-ben-thu-ba.md)).

```sh
node tools/testing/week4-stack.mjs
node tools/testing/week4-browser.mjs
node scripts/replay-outbox.mjs status
node scripts/replay-outbox.mjs <event-uuid>
node scripts/seed-synthetic.mjs --help
node scripts/benchmark-stack.mjs --profile=demo-light --project=dx-desk --duration=30 --interval=1000
```

Chạy acceptance trên project demo: bài stack ngắt/khởi động n8n và tạm đổi policy
để tạo một phiếu SLA 1 phút, rồi khôi phục policy. Không chạy đồng thời các bài dùng cùng stack.
Seed mặc định dry-run; apply cần DB demo/test và identity map thật. Số đo local không
thay nghiệm thu máy demo 16 GB, reviewer/BTC hoặc quyết định release.

## Kiểm tra nhanh

```bash
# Cổng API sống
curl http://localhost:9080/healthz

# Workflow n8n mẫu (nạp tự động khi make up)
curl http://localhost:9080/webhook/dxdesk-hello

# Lấy token của người dùng mẫu rồi gọi PostgREST qua APISIX
TOKEN=$(curl -s -X POST http://localhost:8080/realms/dxdesk/protocol/openid-connect/token \
  -d grant_type=password -d client_id=dxdesk-web \
  -d username=employee.a -d password='DxDesk@2026' | python3 -c 'import sys,json;print(json.load(sys.stdin)["access_token"])')
curl -H "Authorization: Bearer $TOKEN" http://localhost:9080/rest/
```

Người dùng mẫu (chỉ dùng cho phát triển): `employee.a`, `employee.b`, `agent.1`, `agent.2`, `manager.1`, cùng mật khẩu `DxDesk@2026`.
Tài khoản quản trị Keycloak nằm trong `.env`.
Automation mặc định bật với profile `demo-light` và `full` (`.env.example` mặc định `full`); runner sinh secret local và bootstrap roster/kênh riêng.
Tài khoản Mattermost dùng mật khẩu riêng được sinh trong `.env` (`MATTERMOST_DEMO_PASSWORD`).

## Cấu trúc kho mã

| Thư mục | Nội dung |
|---|---|
| `infra/compose` | `docker-compose.yml` của Tầng 1 |
| `infra/keycloak`, `infra/apisix`, `infra/n8n`, `infra/postgres` | Realm, route, bộ nạp workflow và khởi tạo CSDL |
| `config/doanh-nghiep` | Cấu hình doanh nghiệp, projection module và workflow n8n; kiểm bằng `node scripts/dxdesk.mjs config validate` |
| `db/migrations`, `db/policies` | Lược đồ CSDL và chính sách RLS (chạy khi khởi tạo PostgreSQL) |
| `apps/web`, `apps/api` | React và NestJS: ứng dụng 1 DX-Desk |
| `apps/device-request` | Ứng dụng 2 "Xin cấp thiết bị" (React, không backend riêng) tại `/thiet-bi/` |
| `apps/assistant` | Trợ lý RAG Wiki/Qdrant, mô hình qua API OpenAI-compatible (mặc định Gemini) trong profile `full`, công cụ ghi chỉ chạy sau xác nhận; chất lượng mô hình cần nghiệm thu TN-05/TN-06 riêng |
| `tools/testing` | Harness PostgreSQL portable + PostgREST và kiểm tra cấu hình |
| `scripts/` | Script hỗ trợ `make up` |
| `docs/` | Tài liệu và quyết định kiến trúc (`docs/adr/`) |

## Giấy phép

Mã nguồn của đội phát hành theo [Apache License 2.0](LICENSE). Mỗi tệp mang thông tin giấy phép theo chuẩn [REUSE](https://reuse.software/).
Các thành phần bên thứ ba chạy dưới dạng image Docker chính thức, xem [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Đóng góp

Xem [CONTRIBUTING.md](CONTRIBUTING.md). Báo lỗi hoặc đề xuất qua GitHub Issues.
