# DX-Desk

[English](README.md) | **Tiếng Việt**

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
[![REUSE compliant](https://img.shields.io/badge/REUSE-compliant-green.svg)](https://reuse.software/)
[![CI](https://github.com/TLU-OpenCoreSQN/dx-desk/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/TLU-OpenCoreSQN/dx-desk/actions/workflows/ci.yml)

DX-Desk là hệ thống tiếp nhận, điều phối và tự động xử lý yêu cầu IT nội bộ, xây dựng trên nền tảng
DX-OS Open-Core theo mô hình H-P-D-I (Con người, Quy trình, Dữ liệu, Trí tuệ).

> **Phiên bản: 1.0.0.** Source, checksum, ghi chú và bằng chứng kiểm chứng được công bố tại
> [trang phát hành v1.0.0](https://github.com/TLU-OpenCoreSQN/dx-desk/releases/tag/v1.0.0).
> Xem [CHANGELOG](CHANGELOG.md), [checklist phát hành](docs/phat-hanh-v1.0.0.md) và giới hạn hiện thực bên dưới.

> **Bản chạy thử:** <https://desk.nvquyen.id.vn>, là bản internet mô tả trong
> [ADR 0010](docs/adr/0010-noi-chay-ban-internet.md). Các tài khoản mẫu trong README không tồn tại ở đây; tài khoản thử
> do nhóm cấp riêng. Bản chạy thử có thể chậm hơn `main`: phiên bản đang chạy xem tại
> [`/api/health`](https://desk.nvquyen.id.vn/api/health).

## Mục lục

1. [Giới thiệu](#1-giới-thiệu)
2. [Tính năng](#2-tính-năng)
3. [Kiến trúc](#3-kiến-trúc)
   1. [Ba tầng DX-OS](#31-ba-tầng-dx-os)
   2. [Dịch vụ Tầng 1](#32-dịch-vụ-tầng-1)
   3. [Công nghệ sử dụng](#33-công-nghệ-sử-dụng)
4. [Yêu cầu](#4-yêu-cầu)
5. [Cài đặt và chạy](#5-cài-đặt-và-chạy)
   1. [Linux, macOS hoặc WSL2](#51-linux-macos-hoặc-wsl2)
   2. [Windows PowerShell](#52-windows-powershell)
   3. [Hồ sơ dịch vụ và cấu hình](#53-hồ-sơ-dịch-vụ-và-cấu-hình)
   4. [Lệnh thường dùng](#54-lệnh-thường-dùng)
6. [Sử dụng DX-Desk](#6-sử-dụng-dx-desk)
   1. [Địa chỉ truy cập](#61-địa-chỉ-truy-cập)
   2. [Tài khoản mẫu](#62-tài-khoản-mẫu)
   3. [Kiểm tra nhanh](#63-kiểm-tra-nhanh)
7. [Kiểm thử](#7-kiểm-thử)
   1. [Kiểm thử đơn vị và tích hợp](#71-kiểm-thử-đơn-vị-và-tích-hợp)
   2. [Tự động hóa và hàng đợi](#72-tự-động-hóa-và-hàng-đợi)
   3. [Kết quả auto test và manual test](#73-kết-quả-auto-test-và-manual-test)
8. [Cấu trúc kho mã (Project Structure)](#8-cấu-trúc-kho-mã)
9. [Tài liệu](#9-tài-liệu)
10. [Giấy phép và bản quyền](#10-giấy-phép-và-bản-quyền)
11. [Đóng góp](#11-đóng-góp)
12. [Tác giả](#12-tác-giả)
13. [Liên hệ](#13-liên-hệ)

## 1. Giới thiệu

Nhân viên gửi sự cố IT hoặc xin cấp thiết bị tại một nơi. Kỹ thuật viên (Agent) nhận, điều phối và xử lý phiếu
có theo dõi SLA. Quản lý (Manager) duyệt việc nhạy cảm và theo dõi vận hành qua bảng báo cáo. Workflow tự động
và trợ lý AI đảm nhận các bước lặp lại, còn mọi quyết định vẫn chịu phân quyền theo vai trò do chính cơ sở dữ
liệu thực thi.

Dự án tách thành nền tảng dùng chung chạy ngầm (Tầng 1) và các ứng dụng xây trên đó, đúng yêu cầu của khung
DX-OS. Tầng 1 cung cấp API/giao thức dùng chung, không cung cấp ứng dụng cho người dùng cuối.
Request portal/thiết bị đi qua cổng API; màn hình quản trị kỹ thuật tách khỏi các năng lực người dùng.

## 2. Tính năng

| Trục | DX-Desk cung cấp |
|---|---|
| **H — Con người** | Đăng nhập một lần bằng Keycloak, OTP tùy chọn; vai trò Employee, Agent, Manager, Admin; tri thức tự phục vụ (Wiki.js); kênh riêng cho nhóm hỗ trợ trên Mattermost; nhập giọng nói và đọc phản hồi trong trợ lý AI |
| **P — Quy trình** | Máy trạng thái phiếu kiểm ở cả API và PostgreSQL; SLA có nhắc hạn và tạm dừng; tự định tuyến (ví dụ sự cố VPN); hàng đợi phê duyệt của Manager; luồng xin thiết bị (đề nghị → quản lý duyệt → IT chuẩn bị → bàn giao kèm biên bản PDF); outbox có thử lại tới workflow n8n |
| **D — Dữ liệu** | Phân quyền theo dòng (RLS) của PostgreSQL cho mọi request; tệp đính kèm quét mã độc, lưu SeaweedFS, tải bằng URL ký ngắn hạn; dashboard Metabase cho Manager; dữ liệu tham chiếu công khai dạng JSON-LD/DCAT tại `/ld/*`; bộ sinh dữ liệu giả lập |
| **I — Trí tuệ** | Trợ lý AI tìm kiếm bài Wiki (Qdrant), lưu hội thoại, gợi ý phân loại phiếu; Agent qua API theo phân quyền, xử lý nhiều bước, nhớ ngữ cảnh và chạy nền; ba chế độ thực thi, gồm Toàn quyền trong phạm vi vai trò đăng nhập |

Cấu hình riêng của doanh nghiệp (module, danh mục, workflow, chủ đề trợ lý) nằm trong cấu hình có phiên bản ở
`config/doanh-nghiep`. Có thể điều chỉnh các thiết lập đã hỗ trợ mà không sửa nền tảng; nghiệp vụ mới vẫn có
thể cần bổ sung mã ứng dụng.

## 3. Kiến trúc

![Kiến trúc DX-Desk](./docs/images/architecture.png)

Sơ đồ thể hiện trách nhiệm logic, không phải ba hệ thống triển khai riêng. Luồng build, publish và triển khai
image: [container images](docs/container-images.md). Bản [architecture.svg](docs/images/architecture.svg)
giữ dữ liệu chỉnh sửa bằng diagrams.net.

### 3.1 Ba tầng DX-OS

| Tầng | Trách nhiệm | Thành phần trong kho |
|---|---|---|
| Tầng 1 — dịch vụ lõi headless | Định danh, gateway, dữ liệu cấu trúc/phi cấu trúc, quét tệp và thực thi workflow | Keycloak, APISIX, PostgreSQL/PostgREST, SeaweedFS, ClamAV, n8n và Qdrant; cung cấp API/giao thức, tách quản trị kỹ thuật khỏi thao tác người dùng |
| Tầng 2 — năng lực và trải nghiệm H-P-D-I dùng chung | Cổng làm việc, tri thức, cộng tác, API quy trình, SQL/BI và trợ lý AI | Portal DX-Desk và API NestJS dùng chung; Wiki.js, Mattermost, Metabase; Agent theo quyền, Wiki indexer và cấu hình tái sử dụng |
| Tầng 3 — bài toán nghiệp vụ | Quy tắc hỗ trợ IT và cấp thiết bị sử dụng các năng lực dùng chung | Danh mục phiếu, định tuyến/SLA/phê duyệt và luồng chuẩn bị/bàn giao thiết bị trong ứng dụng hiện có và `config/doanh-nghiep`; không triển khai thêm dịch vụ Tầng 3 |

Một ứng dụng có thể hiện thực cả năng lực dùng chung lẫn màn hình nghiệp vụ riêng. Frontend không mặc nhiên
thuộc Tầng 3, backend không mặc nhiên thuộc Tầng 2. RLS tại cơ sở dữ liệu vẫn là ranh giới phân quyền cuối cùng.

Request portal/thiết bị đi từ trình duyệt → APISIX (`:9080`) → `/api/*` dịch vụ ứng dụng, `/rest/*` PostgREST,
`/webhook/*` n8n, `/*` web. Phần lớn API dùng NestJS; chat/xác nhận/dừng và phân tích báo cáo AI dùng dịch vụ
assistant. APISIX tự xác minh JWT. API và PostgREST kết nối bằng vai trò hạn chế (`NOBYPASSRLS`),
nên RLS của PostgreSQL là ranh giới phân quyền cuối cùng, kể cả khi gọi REST trực tiếp. Chi tiết:
[docs/kien-truc.md](docs/kien-truc.md).

**Phạm vi hiện tại:** báo cáo dùng view PostgreSQL, chưa có lakehouse lịch sử riêng; danh mục JSON-LD/DCAT
không phải NGSI-LD broker hay tích hợp cảm biến/digital twin. Audit và SQL hỗ trợ truy vết các luồng đã có,
chưa phải nền tảng phả hệ dữ liệu toàn diện. Có CI, chính sách khởi động lại Compose và backup/restore;
chưa có bộ điều phối GitOps tự đối soát hay HA nhiều máy. Chat/embedding dùng API mô hình bên ngoài.
Đây là giới hạn hiện thực, không phải các thành phần bị lược khỏi sơ đồ.

### 3.2 Dịch vụ Tầng 1

| Dịch vụ | Vai trò | Truy cập từ máy chủ |
|---|---|---|
| Keycloak | Định danh, SSO, OTP | http://localhost:8080 |
| Apache APISIX | Cổng API (điểm vào duy nhất) | http://localhost:9080 |
| PostgreSQL + PostgREST | Dữ liệu có cấu trúc và REST API | qua APISIX: `/rest/` |
| SeaweedFS | Kho tệp tương thích S3 | chỉ trong mạng nội bộ |
| ClamAV | Quét mã độc tệp tải lên | chỉ trong mạng nội bộ |
| n8n | Tự động hóa quy trình | qua APISIX: `/webhook/` |

Dịch vụ bổ sung trong hồ sơ `demo-light` và `full`:

| Dịch vụ | Vai trò | Truy cập từ máy chủ | Hồ sơ |
|---|---|---|---|
| Mattermost Team Edition | Thông báo cho nhóm hỗ trợ | http://localhost:18065 | `demo-light`, `full` |
| Wiki.js | Tri thức tự phục vụ | http://localhost:18030 | `demo-light`, `full` |
| Metabase OSS | Dashboard cho Manager | http://localhost:18031 | `full` |
| Qdrant + assistant | Chỉ mục véc-tơ và trợ lý AI | chỉ trong mạng nội bộ | `full` |

### 3.3 Công nghệ sử dụng

| Mảng | Công nghệ |
|---|---|
| Giao diện web | React 18, TypeScript, Vite, Tailwind CSS 4, keycloak-js |
| API | NestJS 11 (TypeScript), node-postgres, jose, PDFKit |
| Dữ liệu | PostgreSQL 17 có RLS, PostgREST, SeaweedFS (S3) |
| Bảo mật | Keycloak (OIDC, PKCE, OTP), Apache APISIX (JWT, giới hạn tần suất), ClamAV |
| Tự động hóa | Transactional outbox, workflow n8n, Mattermost |
| AI | API mô hình tương thích OpenAI (mặc định Google Gemini), Qdrant |
| Vận hành | Docker Compose, runner Node.js (`scripts/dxdesk.mjs`), GNU Make, GitHub Actions, REUSE |

Mọi thành phần đều là nguồn mở, trừ n8n (fair-code, không thuộc danh sách OSI) và Google Gemini API mặc định.
Xem [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) và [báo cáo rà soát giấy phép](docs/ra-soat-giay-phep.md).

## 4. Yêu cầu

- Docker Engine kèm Docker Compose v2 (cấu hình đã kiểm với Compose 2.40.3).
- Node.js 22.12 trở lên cho runner đa nền tảng. GNU Make là giao diện lệnh tùy chọn dùng chung runner.
- Git.
- Máy demo 16 GB RAM. Số đo hiện có: mỗi hồ sơ dùng khoảng 3 GiB RAM container (mô hình AI chạy qua API bên thứ
  ba, không tốn RAM máy). Số đo theo dịch vụ: [docs/tai-nguyen.md](docs/tai-nguyen.md).
- Với hồ sơ `full`: khóa `AI_API_KEY` của một nhà cung cấp mô hình tương thích OpenAI
  ([ADR 0011](docs/adr/0011-mo-hinh-ai-qua-api-ben-thu-ba.md)).

## 5. Cài đặt và chạy

### 5.1 Linux, macOS hoặc WSL2

```bash
git clone --branch v1.0.0 https://github.com/TLU-OpenCoreSQN/dx-desk.git
cd dx-desk
cp .env.example .env     # cấu hình local; bản Internet xem mục 5.3
make up                  # dựng stack, chờ mọi dịch vụ healthy
make ps                  # xem trạng thái
```

Lần đầu ClamAV cần vài phút để tải cơ sở dữ liệu mẫu virus.

### 5.2 Windows PowerShell

Cách khuyến nghị, hoàn toàn nguồn mở, là cài Docker Engine trong một bản Linux trên WSL2 rồi chạy các lệnh ở
mục 5.1 trong đó. Docker Desktop chạy Linux containers cũng dùng được, nhưng là phần mềm nguồn đóng và không bắt
buộc. Khi đã gọi được Docker từ PowerShell:

```powershell
Copy-Item .env.example .env
node scripts/dxdesk.mjs up
node scripts/dxdesk.mjs verify
```

### 5.3 Hồ sơ dịch vụ và cấu hình

- `COMPOSE_PROFILES` chọn dịch vụ: stack mặc định (chỉ Tầng 1), `demo-light` (thêm tự động hóa, Mattermost,
  Wiki.js) hoặc `full` (thêm Metabase, Qdrant và trợ lý AI). `.env.example` dùng `full`.
- `DXDESK_DEPLOYMENT=local` (mặc định) chỉ cho URL trình duyệt dùng host loopback. `up` kiểm secret và URL trước mọi
  thao tác ghi bootstrap hoặc gọi Docker; biến shell được ưu tiên hơn `.env` như Compose.
- `DXDESK_DEPLOYMENT=public` là bản Internet chạy sau reverse proxy HTTPS
  ([ADR 0010](docs/adr/0010-noi-chay-ban-internet.md)). Preflight chặn secret mẫu, thiếu secret tĩnh và URL ngoài máy
  dùng HTTP, và bắt buộc có `DXDESK_PUBLIC_URL`. Khi đó `up` thêm `infra/compose/compose-public.yml` (Keycloak chế độ
  `start`, trang quản trị chỉ mở trên loopback), nhập realm không có tài khoản demo và tắt password grant, rồi tạo mỗi
  vai trò một tài khoản thử với mật khẩu ngẫu nhiên trong `.local/tai-khoan-thu.csv`; `verify` chạy
  `scripts/public-smoke.mjs`. Các tài khoản demo trong README không tồn tại ở bản này. DNS, proxy và tường lửa: xem
  [vận hành](docs/van-hanh.md#37-deploying-the-internet-version-w6-06).
- Đổi `.env` không tự xoay mật khẩu đã lưu trong volume hiện có.

### Chạy bằng image GHCR

[Hướng dẫn đóng gói và publish image theo phiên bản](docs/container-images.md) cho API, web, ứng dụng cấp thiết bị và Agent AI. Agent và bộ lập chỉ mục Wiki dùng chung một image, không cần mount source. Để `DXDESK_IMAGE_TAG` trống khi tự build từ source; chỉ đặt phiên bản/SHA đã publish khi dùng image có sẵn. Workflow không tạo GitHub Release mới.

Bốn package đã Public tại [TLU-OpenCoreSQN Packages](https://github.com/orgs/TLU-OpenCoreSQN/packages):

| Thành phần | Package công khai |
|---|---|
| API | [dx-desk-api](https://github.com/orgs/TLU-OpenCoreSQN/packages/container/package/dx-desk-api) |
| Portal | [dx-desk-web](https://github.com/orgs/TLU-OpenCoreSQN/packages/container/package/dx-desk-web) |
| Ứng dụng thiết bị | [dx-desk-device-request](https://github.com/orgs/TLU-OpenCoreSQN/packages/container/package/dx-desk-device-request) |
| Agent / Wiki indexer | [dx-desk-assistant](https://github.com/orgs/TLU-OpenCoreSQN/packages/container/package/dx-desk-assistant) |

Dùng source tại tag `v1.0.0` cùng image tag `1.0.0`: đặt `DXDESK_IMAGE_TAG=1.0.0` trong `.env`,
rồi chạy `node scripts/dxdesk.mjs up`. Chỉ triển khai khi đủ bốn image.
[Bằng chứng phát hành](https://github.com/TLU-OpenCoreSQN/dx-desk/releases/download/v1.0.0/release-evidence.json)
ghi đúng SHA source, CI, digest image và kết quả pull không đăng nhập. Các snapshot cũ giữ phiên bản riêng,
không ghi đè tag đã công bố.

### 5.4 Lệnh thường dùng

| Lệnh | Tác dụng |
|---|---|
| `make down` | Dừng stack, giữ dữ liệu |
| `make reset` | Xóa toàn bộ dữ liệu và dựng lại từ đầu |
| `make logs SERVICE=keycloak` | Xem log của một dịch vụ |
| `make backup` / `make restore BACKUP=<thư-mục>` | Sao lưu và khôi phục mọi CSDL và tệp ([chi tiết](docs/cai-dat.md#11-backup-and-restore-w7-01)) |
| `node scripts/dxdesk.mjs config validate` | Kiểm tra cấu hình doanh nghiệp |
| `node scripts/dxdesk.mjs import-nhan-vien <csv>` | Nhập nhân viên từ CSV vào Keycloak (mặc định chạy thử; thêm `--thuc-hien` để ghi) |

## 6. Sử dụng DX-Desk

### 6.1 Địa chỉ truy cập

| Địa chỉ | Nội dung |
|---|---|
| http://localhost:9080 | Web DX-Desk: tạo và theo dõi phiếu IT, bảng việc (`/work-queue`), phê duyệt (`/approvals`), trợ lý AI (`/tro-ly`), báo cáo (`/bao-cao`), dữ liệu mở (`/du-lieu`) |
| http://localhost:9080/thiet-bi/ | Ứng dụng 2 "Xin cấp thiết bị": dùng chung đăng nhập, gọi thẳng PostgREST bằng token người dùng |
| http://localhost:18030 | Tri thức Wiki.js |
| http://localhost:18065 | Kênh hỗ trợ Mattermost |
| https://desk.nvquyen.id.vn | Bản chạy thử công khai của web DX-Desk (bản internet, tài khoản thử cấp riêng) |

Request ứng dụng portal/thiết bị đi qua APISIX; dịch vụ định danh, tri thức, cộng tác và BI dùng địa chỉ cấu hình
riêng. Employee chỉ xem dữ liệu của mình, Agent và Manager xem dữ liệu hỗ trợ, chỉ Manager
được đặt mức ưu tiên `critical`.

### 6.2 Tài khoản mẫu

Chỉ dùng cho phát triển: `employee.a`, `employee.b`, `agent.1`, `agent.2`, `manager.1`, cùng mật khẩu `DxDesk@2026`.
Tài khoản quản trị Keycloak nằm trong `.env`. Tài khoản Mattermost dùng mật khẩu riêng được sinh trong `.env`
(`MATTERMOST_DEMO_PASSWORD`).

### 6.3 Kiểm tra nhanh

```bash
# Cổng API còn sống
curl http://localhost:9080/healthz

# Workflow n8n mẫu (nạp tự động khi make up)
curl http://localhost:9080/webhook/dxdesk-hello

# Lấy token của người dùng mẫu rồi gọi PostgREST qua APISIX
TOKEN=$(curl -s -X POST http://localhost:8080/realms/dxdesk/protocol/openid-connect/token \
  -d grant_type=password -d client_id=dxdesk-web \
  -d username=employee.a -d password='DxDesk@2026' | python3 -c 'import sys,json;print(json.load(sys.stdin)["access_token"])')
curl -H "Authorization: Bearer $TOKEN" http://localhost:9080/rest/
```

## 7. Kiểm thử

### 7.1 Kiểm thử đơn vị và tích hợp

```sh
npm ci --prefix apps/api
npm test --prefix apps/api
npm ci --prefix apps/web
npm run build --prefix apps/web
npm test --prefix apps/web
npm ci --prefix tools/testing
npm run integration --prefix tools/testing
```

Kiểm thử tích hợp dùng PostgreSQL portable và binary PostgREST thật, không cần Docker. Nghiệm thu đầy đủ Keycloak,
APISIX, n8n cần Docker: `node scripts/stack-test.mjs --restart-n8n`. Kiểm secret độc lập, không cần Docker:
`node --test tests/check-secrets.test.mjs`. Rà tương phản và bố cục bằng dữ liệu giả:
`npm run ui-audit --prefix tools/testing` (quy tắc giao diện ở [DESIGN.md](DESIGN.md)). RAM theo dịch vụ:
`node scripts/benchmark-stack.mjs`, kết quả ở [docs/tai-nguyen.md](docs/tai-nguyen.md).

### 7.2 Tự động hóa và hàng đợi

`node scripts/dxdesk.mjs up` sinh secret local, cấu hình client automation, roster Keycloak và kênh Mattermost riêng.
Agent dùng `/work-queue`, Manager dùng `/approvals`.

```sh
node tools/testing/week4-stack.mjs
node tools/testing/week4-browser.mjs
node scripts/replay-outbox.mjs status
node scripts/replay-outbox.mjs <event-uuid>
node scripts/seed-synthetic.mjs --help
node scripts/benchmark-stack.mjs --profile=demo-light --project=dx-desk --duration=30 --interval=1000
```

Bài nghiệm thu stack dừng rồi khởi động lại n8n và tạm đổi policy để tạo một phiếu SLA 1 phút, sau đó khôi phục
policy. Không chạy đồng thời hai bài trên cùng một stack. Script seed mặc định chạy thử; muốn ghi cần CSDL demo/test
và identity map thật.

### 7.3 Kết quả auto test và manual test

| Nhóm kiểm thử | Phạm vi | Kết quả và bằng chứng |
|---|---|---|
| **Auto test — đơn vị và tích hợp** | API, web, yêu cầu thiết bị, AI Agent; RLS và máy trạng thái PostgreSQL/PostgREST | Bộ test nằm trong source, được CI chạy tự động: [source và phạm vi](docs/ket-qua-kiem-thu.md#1-auto-test--bộ-kiểm-thử-trong-source) |
| **Auto test — hệ thống và giao diện** | Browser desktop/mobile, stack, OTP, workflow, cài mới hai profile và dịch vụ tích hợp | Bộ script kiểm thử nằm trong source: [source và phạm vi](docs/ket-qua-kiem-thu.md#1-auto-test--bộ-kiểm-thử-trong-source) |
| **Manual test — bộ testcase Excel** | 201 ca thuộc 17 nhóm chức năng, có bước thực hiện và kết quả mong đợi | Kết quả tham chiếu trong báo cáo 05/12/2026: **196 đạt · 4 lỗi · 1 bị chặn (97,51%)**; [bảng tổng hợp](docs/ket-qua-kiem-thu.md#2-manual-test--bộ-testcase-excel-và-kết-quả-tham-chiếu) |

**CI tại tag `v1.0.0` (`1a52203`): 16/16 job thành công** — [xem log và artifact](https://github.com/TLU-OpenCoreSQN/dx-desk/actions/runs/47613321502).
Số liệu từ Excel được báo cáo ghi nhận bằng Playwright trên `b096450` kèm **5 tệp chưa commit**, trước phát hành;
đây là kết quả tham chiếu của bộ testcase, chưa phải xác nhận một lượt manual độc lập trên `v1.0.0`.
Xem [báo cáo chi tiết và các ca chưa đạt](docs/ket-qua-kiem-thu.md). Chỉ công bố số liệu tổng hợp, không đưa file Excel lên Git.

## 8. Cấu trúc kho mã

```text
dx-desk/
├── apps/
│   ├── web/
│   │   └── src/
│   │       ├── modules/          # core, desk, devices, data; route và manifest trang
│   │       ├── components/       # UI dùng chung, biểu mẫu phiếu và điều khiển workflow
│   │       └── test/             # kiểm thử frontend
│   ├── api/
│   │   ├── src/                  # NestJS, auth, CSDL, outbox, tệp và công cụ AI
│   │   ├── legal/                # notices runtime và quyền phân phối font metrics
│   │   ├── scripts/              # sinh danh mục giấy phép runtime offline
│   │   └── test/                 # kiểm thử API và quy tắc nghiệp vụ
│   ├── assistant/                # chat, ngữ cảnh, policy, model client và chỉ mục Wiki
│   └── device-request/           # ứng dụng React thứ hai tại /thiet-bi/
├── config/
│   ├── schema.json               # schema cấu hình doanh nghiệp
│   ├── doanh-nghiep/             # danh mục, nhóm, SLA, module và chủ đề trợ lý
│   │   └── workflows/            # workflow n8n dạng JSON đã review
│   └── evaluation/               # bộ câu hỏi đánh giá AI độc lập
├── db/
│   ├── migrations/               # thay đổi lược đồ theo thứ tự, có checksum
│   └── policies/                 # chính sách phân quyền theo dòng PostgreSQL
├── infra/
│   ├── compose/                  # stack đầy đủ và stack thử nghiệm riêng
│   ├── apisix/                   # route và template gateway
│   ├── keycloak/                 # template realm và cấu hình OTP bổ sung
│   ├── n8n/                      # kiểm tra và nạp workflow
│   └── postgres/                 # khởi tạo CSDL và migration
├── scripts/                      # runner, cấu hình, sao lưu, seed và nhập dữ liệu
├── tests/                        # kiểm thử đơn vị cho runner và hạ tầng
├── tools/testing/                # kiểm thử tích hợp, trình duyệt, UI và nghiệm thu
├── docs/
│   ├── adr/                      # quyết định kiến trúc
│   ├── api/                      # hợp đồng API và OpenAPI
│   ├── images/                   # ảnh giao diện có khai báo giấy phép
│   ├── legal/                    # bằng chứng giấy phép font metrics và ClamAV
│   └── wiki/                     # bài tri thức nguồn
├── .github/workflows/            # CI GitHub Actions
├── .env.example                  # mẫu cấu hình công khai, không có API key thật
├── REUSE.toml                    # giấy phép cho file không ghi được chú thích
└── LICENSE                       # Apache License 2.0
```

## 9. Tài liệu

Tài liệu chi tiết trong `docs/` viết bằng tiếng Anh. Kế hoạch, báo cáo tuần và kịch bản demo cũ đã được gỡ khỏi
cây thư mục; vẫn xem được trong lịch sử Git tại `docs/archive/` của tag `v1.0.0`.

| Tài liệu | Nội dung |
|---|---|
| [docs/README.md](docs/README.md) | Mục lục toàn bộ tài liệu |
| [docs/kien-truc.md](docs/kien-truc.md) | Kiến trúc, ánh xạ H-P-D-I, Zero Trust, luồng phiếu, AI |
| [docs/cai-dat.md](docs/cai-dat.md) | Cài đặt, kiểm thử, xử lý sự cố |
| [docs/van-hanh.md](docs/van-hanh.md) | Vận hành: khởi động/dừng, cấu hình, log, sao lưu/khôi phục |
| [docs/huong-dan-su-dung.md](docs/huong-dan-su-dung.md) | Hướng dẫn sử dụng theo vai trò |
| [docs/api/contract.md](docs/api/contract.md), [docs/api/openapi.yaml](docs/api/openapi.yaml) | Hợp đồng API và OpenAPI |
| [docs/adr/README.md](docs/adr/README.md) | Các quyết định kiến trúc (ADR) |
| [CHANGELOG.md](CHANGELOG.md) | Lịch sử phát hành |

## 10. Giấy phép và bản quyền

DX-Desk là phần mềm tự do nguồn mở, phát hành theo [Apache License 2.0](LICENSE). Bản quyền © 2026 TLU-OpenCoreSQN.
Mỗi tệp mã nguồn ghi bản quyền và giấy phép ở phần đầu tệp theo chuẩn [REUSE](https://reuse.software/); một số phông
chữ, bài tri thức và dữ liệu giả lập dùng OFL-1.1, CC-BY-4.0 hoặc CC0-1.0 như liệt kê trong
[COPYRIGHT.txt](COPYRIGHT.txt) và [REUSE.toml](REUSE.toml). Thành phần bên thứ ba giữ giấy phép riêng: xem
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

Build API còn sinh `dist/THIRD-PARTY-LICENSES.txt` và đưa vào image API. Các
[notices bổ sung đã rà soát](apps/api/legal/README.md) giữ ghi nhận tác giả upstream cho những package thiếu
toàn văn giấy phép trong archive. Bundle frontend có `THIRD-PARTY-LICENSES.txt` riêng.
Quyền phân phối font metrics Core14 và GPL v2 nhúng trong các archive ClamAV đã kiểm tra được ghi ở
[hồ sơ giấy phép dữ liệu](docs/legal/data-licensing.md); dữ liệu phông/chữ ký giữ điều khoản riêng.

## 11. Đóng góp

Xem [CONTRIBUTING.md](CONTRIBUTING.md). Báo lỗi hoặc đề xuất qua
[GitHub Issues](https://github.com/TLU-OpenCoreSQN/dx-desk/issues).

## 12. Tác giả

DX-Desk do đội **[TLU-OpenCoreSQN](https://github.com/TLU-OpenCoreSQN)** phát triển.

| Tác giả | GitHub | Email |
|---|---|---|
| Nguyen Phu Nguyen | [@Enrique-Nguyen](https://github.com/Enrique-Nguyen) | [nguyenphunguyen2005@gmail.com](mailto:nguyenphunguyen2005@gmail.com) |
| Nguyen Van Quyen | [@itsthquyen](https://github.com/itsthquyen) | [quyen5848@gmail.com](mailto:quyen5848@gmail.com) |
| Nguyen Van Sec | [@vansec0812](https://github.com/vansec0812) | [vanlibglibg@gmail.com](mailto:vanlibglibg@gmail.com) |

## 13. Liên hệ

- Hỏi đáp về dự án, báo lỗi và đề xuất tính năng: [GitHub Issues](https://github.com/TLU-OpenCoreSQN/dx-desk/issues).
- Liên hệ trực tiếp: dùng email của các thành viên trong bảng Tác giả phía trên.
- Trao đổi về phát triển và pull request: xem [CONTRIBUTING.md](CONTRIBUTING.md).
