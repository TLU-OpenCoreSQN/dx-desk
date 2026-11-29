# Vận hành DX-Desk

Dành cho người có quyền truy cập máy chạy Docker. Chạy lệnh từ gốc kho; cần Node.js >=22.12,
Docker Engine và Compose v2. Trên Windows các lệnh Node dùng được trong PowerShell.
Chi tiết cài ban đầu, OTP và biến môi trường: [cai-dat.md](cai-dat.md).

## Khởi động, kiểm tra và dừng

```sh
# Lần đầu: sao chép .env.example thành .env, cấu hình bí mật local.
node scripts/dxdesk.mjs up
node scripts/dxdesk.mjs ps
node scripts/dxdesk.mjs verify
```

`up` dựng CSDL/Keycloak, áp dụng migration có checksum, đồng bộ client/đơn vị/JWKS,
build ứng dụng, chuẩn bị Wiki/Metabase và workflow theo hồ sơ. Dùng lại volume hiện có.
Nó khởi động lại gateway và các tiến trình bind source cần nạp mã mới; dự trù một khoảng gián đoạn.
Chỉ báo sẵn sàng khi lệnh thành công và `verify` đạt; một container Running chưa đủ.

Hồ sơ mặc định `.env.example` là `full`: có Wiki, Metabase, Qdrant và Trợ lý AI.
`COMPOSE_PROFILES=demo-light` giữ Wiki nhưng không bật AI/Qdrant/Metabase; nghiệm thu theo dịch vụ của hồ sơ.
Đổi hồ sơ trên môi trường thử riêng; service của hồ sơ trước có thể vẫn còn chạy nếu chưa dừng.
Đổi cổng/URL phải đồng bộ `.env`, client Keycloak và nguồn cấu hình; chạy lại `up`, kiểm tra SSO.
Địa chỉ local phụ thuộc `.env`, không chép cứng địa chỉ của máy người khác.

```sh
node scripts/dxdesk.mjs down
```

`down` giữ volume. **Đặt lại dữ liệu** bằng `make reset` là thao tác xóa toàn bộ volume dự án,
chỉ dùng môi trường bỏ được sau khi đã sao lưu và xác định đúng project.
Không dùng reset để cập nhật source, sửa schema hoặc sửa một mật khẩu. Không xóa volume Docker hàng loạt.

Trước pull/build: xác định nhánh và cây làm việc sạch, review thay đổi, sao lưu khi có migration.
Sau pull chạy `up` rồi `verify`; không sửa migration đã áp dụng. Checksum lệch thì dừng và đối chiếu Git,
không xóa ledger hoặc sửa checksum bằng tay để bỏ qua kiểm tra.

## Secret preflight (#90)

`make up` và `node scripts/dxdesk.mjs up` kiểm trước mọi ghi chuẩn bị và lệnh Docker.
`DXDESK_DEPLOYMENT` chỉ nhận `local|public`, thiếu biến thì dùng `local`. URL trình duyệt
`KEYCLOAK_PUBLIC_URL`, `WEB_KEYCLOAK_URL` luôn được kiểm; `WIKI_PUBLIC_URL` khi bật
`demo-light`/`full`, `METABASE_PUBLIC_URL` khi bật `full`. Local yêu cầu loopback;
public yêu cầu HTTPS cho host ngoài loopback. URL sai định dạng hoặc có userinfo bị từ chối.

Public chặn secret không rỗng trùng mẫu (không phân biệt hoa thường), chứa `_dev_`,
`change_me`, `change_before_deploy`. Nhận diện theo đoạn tên `PASSWORD`, `SECRET`, `KEY`,
`TOKEN`, không coi `KEYCLOAK_VERSION` hay `GATEWAY_SIGNING_KID` là secret.
Bắt buộc có `POSTGRES_PASSWORD`, `KEYCLOAK_DB_PASSWORD`, `N8N_DB_PASSWORD`,
`AUTHENTICATOR_PASSWORD`, `API_DB_PASSWORD`, `KEYCLOAK_ADMIN_PASSWORD`, `S3_ACCESS_KEY`,
`S3_SECRET_KEY`, `N8N_ENCRYPTION_KEY`, `ATTACHMENT_SIGNING_KEY`.
Thông báo lỗi chỉ nêu tên biến/quy tắc, không in giá trị.

Ranh giới: secret automation/Mattermost, Wiki và Metabase cùng token dịch vụ được phép
trống trước bootstrap vì runner sinh chúng; giá trị không rỗng vẫn bị kiểm mẫu.
`AI_API_KEY` là tùy chọn, không được runner sinh; bỏ trống không chứng minh AI hoạt động.
Biến shell (kể cả chuỗi rỗng) ghi đè `.env`, giống ưu tiên Compose. Preflight từ chối
shell override rỗng/chỉ khoảng trắng của các secret do bước prepare sinh:
`AUTOMATION_CLIENT_SECRET`, `AUTOMATION_WEBHOOK_KEY`, `MATTERMOST_ADMIN_PASSWORD`,
`MATTERMOST_DEMO_PASSWORD`, `WIKI_DB_PASSWORD`, `WIKI_ADMIN_PASSWORD`, `WIKI_CLIENT_SECRET`,
`ASSISTANT_ACTION_KEY`, `METABASE_DB_PASSWORD`, `METABASE_REPORTING_PASSWORD`,
`METABASE_ADMIN_PASSWORD`, `METABASE_EMBED_SECRET`. Hãy bỏ export các biến này để runner
sinh vào `.env`, hoặc đặt giá trị shell hợp lệ; mặc định rỗng trong `.env` vẫn được phép.
`COMPOSE_PROFILES` chứa phần tử `*` bị từ chối trước mọi ghi/Docker vì bootstrap chỉ nhận
profile theo tên; dùng `full`, `demo-light` hoặc lựa chọn standard không có wildcard.
Không dùng nội suy `$VAR`, `${VAR}` hay `$$` trong secret: preflight từ chối thay vì đoán
kết quả khác nhau giữa Node và Compose. Profile/URL có nội suy cũng bị từ chối.

**Public vẫn bị chặn trước mọi tác dụng phụ dù secret hợp lệ.** Đây chỉ là preflight,
không phải chứng nhận triển khai Internet, không kiểm các lệnh Docker chạy trực tiếp.
Còn chờ nhóm quyết định bootstrap thay `localDemo`, loại tài khoản demo, realm/SSO public
(password policy, SSL, brute-force, password grant, redirect/origin và phiên/token),
HTTPS/reverse proxy, tường lửa và trusted proxy. Phần đã chuẩn bị nằm ở mục dưới.

**Volume cũ:** sửa mật khẩu trong `.env` không tự thay mật khẩu đã lưu của PostgreSQL,
Keycloak hoặc dịch vụ khác. Cài mới trên môi trường riêng, hoặc sao lưu rồi xoay từng dịch vụ
bằng cơ chế quản trị của dịch vụ, cập nhật các bên dùng secret và kiểm đăng nhập/kết nối.
Không xóa volume để sửa mật khẩu; khóa mã hóa n8n phải có kế hoạch chuyển credentials,
không thay tùy tiện làm mất khả năng giải mã. Preflight không thực hiện xoay khóa.

Kiểm thử: `node --test tests/check-secrets.test.mjs` (guard thuần và runner trong thư mục
thử tạm, Docker giả; không đọc/ghi `.env` thật). CI chạy kiểm thử này và
`tests/public-realm.test.mjs` trong job `rls-integration`.

## Hardening trước v1.0.0 (#90)

### Header ở gateway

`infra/apisix/apisix.yaml` đặt cho mọi phản hồi qua APISIX: `X-Content-Type-Options`, `Referrer-Policy`,
`X-Frame-Options: DENY`, `Permissions-Policy` (giữ `microphone=(self)` cho nhập giọng nói) và
`Content-Security-Policy-Report-Only`. Origin Keycloak lấy từ issuer, origin Metabase từ `METABASE_PUBLIC_URL`.
CSP **mới ở chế độ báo cáo**, không chặn gì. Muốn chuyển sang chặn: đi hết đăng nhập, phiếu, tải tệp,
trợ lý, `/bao-cao` và `/thiet-bi/` với console mở, sửa hết vi phạm rồi mới đổi tên header.
HSTS không đặt ở cổng HTTP này mà đặt ở reverse proxy HTTPS.

Cập nhật stack đang chạy: `node scripts/dxdesk.mjs up` render lại `runtime.yaml`.

### Lỗi trả về client

- `/api`: bộ lọc lỗi trả thông báo cố định, không kèm SQL, tên bảng hay stack.
- `/rest`: `PGRST_CLIENT_ERROR_VERBOSITY=minimal` bỏ `details` và `hint`, là hai trường có thể chứa
  nguyên dữ liệu của dòng bị lỗi. **Rủi ro còn lại:** `code` và `message` vẫn giữ; thông báo gốc của
  PostgreSQL/PostgREST (sai kiểu, cột không tồn tại, vi phạm ràng buộc) vẫn nêu tên cột, bảng hoặc
  ràng buộc. Đề xuất chấp nhận vì schema nằm trong kho mã nguồn mở và RLS không đổi; nhóm cần xác nhận.

### Kiểm tra tự động

`npm run check --prefix tools/testing` kiểm: mọi cổng Compose công bố chỉ gắn `127.0.0.1`, không dùng
host network, ảnh Docker và `FROM` đều ghim phiên bản, header gateway, chế độ lỗi tối thiểu.
`node tools/testing/gateway-test.mjs` (cần Docker, CI chạy) kiểm header trên APISIX thật và giới hạn tần suất.

### Realm Keycloak cho bản công khai

Realm demo giữ nguyên để nghiệm thu cục bộ. Tạo bản công khai (không ghi đè tệp có sẵn):

```sh
node scripts/render-public-realm.mjs https://desk.example.org https://wiki.example.org .local/realm-public.json
```

Bản này không có tài khoản demo; tắt password grant; `sslRequired=external`; chính sách mật khẩu tối
thiểu 12 ký tự; bật chống dò mật khẩu; redirect chỉ về domain thật; đặt thời hạn phiên SSO (nhàn rỗi
30 phút, tối đa 10 giờ). Realm đã có trong volume không tự nhập lại: dùng trên cài đặt mới hoặc cập
nhật qua Admin API. Admin phải tạo tài khoản thật và gán vai trò, đơn vị. **Chưa nhập thử vào Keycloak
thật.**

### Reverse proxy, cổng và tường lửa

Mẫu `infra/proxy/nginx-public.conf.example`: HTTPS + HSTS, chỉ công bố realm `dxdesk`, không công bố
`/admin` và realm `master`. Trên máy chủ: tường lửa chỉ mở 80/443, rồi quét từ **máy ngoài** để xác nhận.
Khi đứng sau proxy, `limit-req` theo `remote_addr` gộp mọi người dùng thành một địa chỉ: cấu hình
plugin `real-ip` của APISIX, chỉ tin đúng địa chỉ proxy của mình, và kiểm bằng hai client khác nhau.

### Thời hạn token

Giữ `accessTokenLifespan=900` giây. Đề xuất ghi nhận rủi ro: khóa tài khoản hoặc gỡ vai trò thì token
đã cấp vẫn có thể dùng tới khi hết hạn (tối đa 15 phút), vì gateway và PostgREST kiểm chữ ký cục bộ.
Không giảm khi lượt trợ lý (tối đa 240 giây) chưa làm mới token giữa lượt. Nhóm quyết định cuối cùng.

## Hồi quy trước phát hành (#92)

`node tools/testing/regression.mjs --allow-demo-writes` chạy tuần tự trên stack demo, yêu cầu cây Git sạch.
Bài `e2e` (#79, #84, #85) cần hồ sơ `full` và biến môi trường `DEMO_USER_PASSWORD`; chạy riêng bằng
`--only=e2e`. #82 được kiểm ở tầng integration. Chỉ chạy trên stack demo vì các bài ghi dữ liệu.

## Cấu hình doanh nghiệp và workflow

```sh
node scripts/dxdesk.mjs config validate
node scripts/dxdesk.mjs config apply
node infra/n8n/validate-workflows.mjs
node scripts/dxdesk.mjs n8n-reload
```

Nguồn danh mục/nhóm/SLA/module là `config/doanh-nghiep/cau-hinh.json`.
Validate trước apply; xem diff và thử ở demo trước. Thay SLA áp dụng cho phiếu mới,
không làm mới hạn của phiếu cũ. Không tự sửa `config/doanh-nghiep/modules.json` được sinh ra.
Workflow nguồn ở `config/doanh-nghiep/workflows/`, giữ ID ổn định. `up` dừng n8n trước khi import/publish
để tiến trình không đọc trạng thái chuyển tiếp; sau publish mới khởi động n8n. `n8n-reload` kiểm cấu trúc trước
khi dừng/nạp/bật workflow. Workflow vắng trong thư mục không mặc định bị xóa trên server.
Sau reload kiểm routing VPN, outbox và thông báo; `node scripts/stack-test.mjs --restart-n8n`
thử phục hồi sau restart. Không chạy cùng các bài SLA/stack khác trên cùng project.

## Keycloak: realm, người dùng, OTP

Realm JSON được import **khi realm chưa tồn tại**. Restart container không ghi đè realm đã có.
`up` đồng bộ các client/mapper/đơn vị do mã setup quản lý, không thay toàn bộ realm và người dùng.
Thay đổi lớn: sao lưu CSDL Keycloak, thử trên project tách biệt, review diff rồi cập nhật có kiểm soát
bằng Admin Console/Admin API. Không xóa realm đang dùng để “nạp lại”: tài khoản, ID và MFA sẽ bị mất.
Sau thay đổi issuer/khóa, chạy `up` để đồng bộ JWKS và kiểm login Employee/Agent/Manager.
Hồ sơ OTP có hướng dẫn riêng trong [cài đặt](cai-dat.md); không tắt OTP của người khác để test.

Nhập nhân viên CSV: chạy `node scripts/dxdesk.mjs import-nhan-vien --help`, dùng chế độ offline/chạy thử
trước `--thuc-hien`. Tệp mật khẩu xuất ra để ngoài kho, chuyển riêng và yêu cầu đổi lần đầu;
không đưa vào ảnh, commit, issue hoặc log nghiệm thu.

## Xem log và xử lý lỗi

```sh
docker compose --env-file .env -f infra/compose/docker-compose.yml ps
docker compose --env-file .env -f infra/compose/docker-compose.yml logs --tail 100 api apisix
docker compose --env-file .env -f infra/compose/docker-compose.yml logs --tail 100 n8n n8n-publish
docker compose --env-file .env -f infra/compose/docker-compose.yml logs --tail 100 assistant wiki-index
```

`n8n-publish` là tiến trình nạp/kích hoạt workflow; publisher outbox chạy cùng API.
Không công bố `.env`, `docker inspect`, token trong request hoặc log thô chưa kiểm/che bí mật.

| Hiện tượng | Kiểm tra / hành động |
|---|---|
| 401/403 sau SSO | Issuer/audience, thời gian hệ thống, mapper client, JWKS; đăng nhập lại sau `up`, không in JWT |
| 502 sau build API/web | Chạy `up` để gateway nạp lại upstream, kiểm health API, không sửa runtime YAML được sinh |
| Phiếu chưa tự định tuyến | Automation bật chưa, workflow active, n8n/publisher và outbox; thử fixture VPN, không phát lại hàng loạt |
| Thông báo trùng/thiếu | Đối chiếu event ID và idempotency; thông báo chỉ loại sự kiện + ID, không đưa nội dung phiếu vào chat |
| Tệp bị chặn/chưa tải được | ClamAV, kết quả quét, quyền phiếu; URL ký hết hạn thì xin lại, không mở Seaweed ra Internet |
| AI chưa sẵn sàng | `AI_API_KEY` local, model/provider, log assistant/wiki-index, chỉ mục Qdrant; restart assistant sau đổi config |
| Micro không hoạt động | API của trình duyệt, quyền micro, HTTPS/localhost; tiếp tục nhập chữ, không cần thêm khóa AI |
| Migration checksum mismatch | Dừng cập nhật, đối chiếu file với Git và người đã triển khai; thêm migration sửa thay vì sửa file cũ |

APISIX dùng `infra/apisix/apisix.yaml`; `runtime.yaml` sinh từ nguồn và JWKS.
Không sửa tay tệp sinh. AI topic ở `config/doanh-nghiep/assistant.json`; chạy unit/evaluation
rồi restart assistant. Đổi khóa AI trong `.env`, chạy lại `up` để môi trường container được cập nhật.

## Sao lưu và khôi phục

```sh
node scripts/dxdesk.mjs backup
```

Xếp lịch **một phiên bảo trì**: backup tạm dừng các dịch vụ ghi đang chạy để DB và tệp cùng trạng thái,
rồi bật lại trong `finally`. Nếu gateway vốn chạy, APISIX được restart sau writers để bỏ IP upstream cũ.
Chỉ báo hoàn tất khi phục hồi dịch vụ xong. Nếu báo lỗi phục hồi, archive hoàn chỉnh được giữ;
kiểm dịch vụ/gateway và `verify` trước khi mở lại cho người dùng. Gateway vốn tắt không tự bật.
Sao lưu gồm roles, các CSDL của hồ sơ, SeaweedFS và manifest SHA-256; `.env` **không nằm trong bản sao**.
Giữ `.env`, khóa mã hóa n8n và bí mật liên quan riêng trong nơi bảo mật. Thiếu khóa cũ có thể khiến
credentials không giải mã được dù dữ liệu DB đã phục hồi. Qdrant có thể dựng lại từ Wiki nguồn.

Lưu mặc định trong `.local/backups`, cấu hình `BACKUP_DIR`/`BACKUP_KEEP` xem [cài đặt](cai-dat.md).
Kiểm manifest, copy ra thiết bị/kho tách máy, giới hạn người đọc và diễn tập phục hồi định kỳ.
Khóa thao tác trong `.local/backup-locks` ngăn hai lần backup/restore trên cùng project.
Nếu tiến trình bị kill để lại khóa, xác nhận không còn tác vụ chạy và đúng project trước khi xử lý khóa;
không xóa khóa để chạy chồng tác vụ.

```sh
# Chỉ chạy trên project đích đã xác định và được phép thay toàn bộ dữ liệu:
node scripts/dxdesk.mjs restore <thu-muc-ban-sao> --xac-nhan
node scripts/dxdesk.mjs up
node scripts/dxdesk.mjs verify
```

**Restore xóa/thay CSDL và nội dung SeaweedFS của project đích.** Kiểm đường dẫn, manifest,
profile, phiên bản chính PostgreSQL và project trước khi xác nhận. Script kiểm checksum/cấu trúc
archive trước khi dừng/xóa; lỗi khi đã phục hồi một phần vẫn cần người vận hành xử lý,
không có cam kết tự rollback toàn stack. Không tiếp tục phục vụ từ trạng thái phục hồi dở.
Diễn tập vào project/volume riêng, không dùng bản đang phục vụ làm nơi thử. Đối chiếu số dòng,
vai trò RLS, tệp tải SHA-256, đăng nhập và `verify`, rồi mới công nhận phục hồi thành công.
VPS/lịch sao lưu tự động chỉ coi là đã bật khi có log lần chạy và người chịu trách nhiệm xác nhận.

## Nghiệm thu một phiên bản source

```sh
# Cây Git sạch, chỉ chạy ở demo: tạo dữ liệu giả lập, restart n8n và thử SLA thật.
node tools/testing/regression.mjs --allow-demo-writes
# Chạy riêng một nhóm, vẫn tuần tự:
node tools/testing/regression.mjs --allow-demo-writes --only=verify,requester-reopen
```

Runner ghi SHA/tree, OS/Node/Docker, profile, thời gian và cả bài fail vào
`.local/reports/regression-<thoi-gian>/report.json`; log lọc các bí mật đã biết trong `.env`.
Kiểm `cleaned_up` của bài OTP/CSV: hoàn thành các bước nghiệp vụ nhưng chưa dọn fixture vẫn là bài fail.
Kiểm restart n8n chỉ bật lại service đã dừng bằng `--no-deps`; nạp workflow dùng lệnh riêng ở trên.
Vẫn review artifact trước khi chia sẻ. Chạy `npm ci --prefix tools/testing` và cài Playwright Chromium trước.
Các unit/integration/migration chạy riêng theo [CONTRIBUTING](../CONTRIBUTING.md).
Một host dev đã có volume không được gọi là máy sạch. Kiểm clone/cài mới ở VM/runner mới
và người khác làm theo hướng dẫn là gate riêng. Đợt #92 hiện nghiệm thu source/PR, **chưa gắn v1.0.0**.
