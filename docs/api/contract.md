# Hợp đồng API tuần 3–4

## Phần thêm: tìm kiếm và lọc danh sách phiếu phía máy chủ (chưa phát hành)

`GET /tickets` nhận thêm bốn tham số, kết hợp được với `queue`, `status`, `team_id`, `assignee_id`
và `limit/offset` ở dưới. `total` luôn đếm sau khi lọc, nên phân trang và số đếm "cần chú ý"
đúng trên toàn bộ dữ liệu, không chỉ 25 dòng của trang đang xem. RLS giữ nguyên: tìm kiếm không
bao giờ trả phiếu mà người gọi không đọc được.

- `q` (chuỗi, tối đa 200 ký tự): tìm không phân biệt hoa thường trong tiêu đề, mô tả, mã phiếu,
  tên người phụ trách, tên nhóm và tên người yêu cầu. Ký tự `%`, `_`, `\` của người dùng được
  thoát (`ESCAPE '\'`), không làm ký tự đại diện. Chuỗi rỗng hoặc chỉ khoảng trắng bị bỏ qua.
- `priority=low|normal|high|critical`.
- `sla=breached|at_risk`: `breached` là đã vi phạm (cờ `sla_breached`) hoặc còn mở mà hạn hiệu
  lực đã qua; `at_risk` là còn chạy (không tạm dừng, chưa kết thúc) và đã dùng ≥ 80% cửa sổ SLA.
  Hạn hiệu lực = `sla_due_at + sla_paused_ms` (+ thời gian đang chờ nếu `waiting_user`), cùng quy
  ước với `apps/web/src/lib/sla.ts`.
- `sort=newest|sla_due`: `newest` (mặc định) mới tạo trước; `sla_due` xếp việc gấp lên đầu theo
  thứ tự quá hạn → sắp quá hạn → đang chạy → tạm dừng → không có SLA → đã kết thúc, rồi hạn hiệu
  lực gần nhất, rồi mức ưu tiên.
- Giá trị ngoài danh sách cho phép (ví dụ `sort=oldest`, `sla=late`, `priority=urgent`) hoặc `q`
  dài quá 200 ký tự trả 400 với thông báo tiếng Việt cố định.

## Phần thêm tuần 4 (0.3.0)

- `GET /tickets` nhận `queue=my_open|team_unassigned|team_assigned|pending_approval`,
  `status`, `team_id`, `assignee_id` hoặc `assignee=me`, `limit/offset`; trả thêm `total`.
  Bộ lọc allow-list và truy vấn có tham số. Không có queue giữ phạm vi RLS cũ.
  `my_open` là phiếu được giao cho staff hiện tại; với Employee là phiếu họ tạo.
- `GET /teams` chỉ Agent/Manager: `{data:[{id,name,active,members:[{user_id,display_name,active}]}]}`.
  Queue không mở rộng RLS; Employee không đọc team/roster hay queue staff.
- `POST /tickets/:id/claim {}`: chỉ Agent là thành viên active của team, ticket phải
  `assigned`. Lấy assignee từ JWT; cùng Agent retry trả 200, người khác thắng trước → 409.
- `PATCH /tickets/:id/status` thêm `expected_version` tùy chọn. Khi có, sai phiên bản
  trả 409 trước chuyển tiếp; client cũ vẫn hoạt động. Duyệt `pending_approval→assigned`
  gắn team hợp lệ trong cùng giao dịch. Manager từ chối `→new` cần note 5–2000 ký tự;
  direct PostgREST dùng header `X-Status-Note` cùng giới hạn, audit giữ nội dung này.
  Các quyền Agent/Manager hiện có và đồ thị 17 cạnh được giữ nguyên.
- Ticket trả thêm `ticket_version`, `assigned_team_id`, `team_name`, `assignee_name`,
  `requester_name`, `sla_breached/sla_breached_at`. Tên thiếu được thể hiện bằng ID,
  không tự bịa danh tính. Version đổi theo trạng thái/phân công/kết quả, không đổi
  vì bookkeeping breach. Events thêm `actor_type=user|system` và `actor_name`.
  Từ migration 017 (W5-10) `actor_type` nhận thêm `ai` cho bước do AI thực hiện (W6-08 mới ghi giá trị này).
- Chỉ số tự động hóa H-P-D-I (W5-10): view `reporting.automation_weekly` đếm bước xử lý theo tuần và theo
  `actor_type`; định nghĩa "bước" ở `docs/du-lieu.md`. Chỉ vai trò `reporting_reader` (Metabase) đọc được,
  không lộ qua PostgREST hay `/api`.
- Service có controller/guard riêng: Keycloak client `dxdesk-automation`, database
  role `ticket_automation`, realm role `ticket-automation`. Không cấp Employee/
  Manager giả cho bot và không nới guard người dùng. Service JWT vẫn kiểm issuer,
  audience, RS256/expiry/sub/azp. Quyền DB service không cấp cho authenticator REST.
- `POST /system/events/:id/process {schema_version:1}` đọc envelope đã lưu, không nhận
  team/status/payload từ webhook. Mutation + inbox + audit/outbox cùng transaction.
  Replay event thành công trả kết quả cũ; `unresolved` có thể thử lại sau sửa rule.
- `POST /system/sla/evaluate {}`; `GET /system/teams`; `POST /system/roster {members}`;
  `GET /system/outbox`; `POST /system/outbox/:id/replay {}` chỉ dùng service guard.
  Giờ đánh giá SLA lấy phía server; không có endpoint cho client đặt breach/clock.

SLA 24/7: nhắc tại `elapsed >= 80%`, breach khi `now > effective_deadline`; trừ pause
đã chốt và waiting đang mở. Breach đã có không reset khi reopen. Ticket kết thúc
không tạo notice mới; cảnh báo 80% lỗi thời được supersede. `response_minutes`
chưa phải cam kết thời gian phản hồi đầu tiên. Hạn gốc không phải hạn sau pause.

Outbox private có lease token, tối đa 8 lần tự claim/failure rồi quarantine; replay
phải do operator có service credentials. ACK chỉ sau inbox durable, completion phải
khớp lease còn hạn. HTTP at-least-once; n8n không giữ DB transaction trong lúc gọi mạng.
Mattermost gửi bot vào private channel có thành viên thật, thông báo chỉ chứa ID/
loại sự kiện. Trước retry có tra tối đa 200 post gần nhất theo correlation ID;
crash giữa POST và ghi nhận DB vẫn có thể trùng thông báo ngoài cửa sổ đối soát.
Không quảng cáo exactly-once delivery giữa hai hệ thống.

Webhook nghiệp vụ chỉ gọi trong mạng Compose, kiểm header secret. Gateway chỉ công
khai hello PoC, có rate limit; `/api/system/*` vẫn xác thực JWT và guard service.
Xem [lệnh vận hành và kiểm thử](../../README.md#tự-động-hóa-và-hàng-đợi) cho setup, replay và profile.

API NestJS/TypeScript. Trình duyệt truy cập cùng origin qua APISIX:
`http://localhost:9080/api`. Vite dev proxy `/api` và `/rest` tới APISIX.
Header: `Authorization: Bearer <Keycloak access token>`.
Keycloak: `http://localhost:8080`, realm `dxdesk`, public client `dxdesk-web`,
Authorization Code + PKCE S256. Giữ token trong bộ nhớ, refresh trước request.
Issuer phải khớp chính xác, audience `dxdesk-api`, thuật toán RS256.

- `GET /api/health`: công khai, `{status:"ok",service:"dx-desk-api",version:"0.5.0"}`.
- `GET /api/me` trả `{id,username,roles:["Employee"|"Agent"|"Manager"],assistant_enabled}`. `assistant_enabled` cho biết hồ sơ `full` đã bật các tính năng trợ lý Desk.
- `GET /api/categories`: `{data:[{id,code,name,description,requirement_fields}]}`.
  `requirement_fields` là mảng đối tượng `{key,label,required,placeholder?,hint?}` — trường động theo loại
  ticket (tuần 3 thêm danh mục `access` "Cấp quyền hệ thống" và `system-error` "Lỗi hệ thống",
  tổng cộng 6 danh mục active).
- `GET /api/categories/:id/articles` (W5-08): `{data:[{id,slug,title,summary,url}]}` — bài Wiki.js gợi ý
  theo bảng tham chiếu `category_articles` (migration 012), sắp theo `sort_order`. `url` ghép từ
  `WIKI_PUBLIC_URL` của API với đường dẫn bài; `null` khi chưa cấu hình Wiki.js. 404 nếu danh mục không tồn tại/không active.
- `POST /api/self-service` (W5-08): `{category_id:uuid,article_id:uuid}` → 201 `{id,category_id,article_id,created_at}`.
  Ghi đúng một lượt "Đã tự xử lý được", **không** tạo ticket. Chủ thể lấy từ JWT; gửi `user_id` bị 400.
  Bài không thuộc gợi ý của danh mục → 422. RLS: mỗi người chỉ đọc lượt của mình, kể cả Agent/Manager;
  số đếm theo tuần (không định danh) ở view `reporting.self_service_weekly` cho Metabase (W5-06, vai trò `reporting_reader`).
- `GET /api/tickets?limit=25&offset=0`: `{data:Ticket[],limit,offset,total}`; bộ lọc `q`, `priority`,
  `sla`, `sort` xem mục "tìm kiếm và lọc danh sách phiếu phía máy chủ" ở đầu tài liệu.
- `GET /api/tickets/:id`: một Ticket, 404 nếu không tồn tại hoặc không có quyền
  (RLS ẩn bản ghi của người khác với Employee).
- `GET /api/tickets/:id/events`: `{data:[{id,ticket_id,actor_id,event_type,payload,created_at,actor_type,actor_name}]}`.
  `event_type` ∈ `created|status_changed|assignment_changed|routing_unresolved|sla_warning|sla_breached`;
  payload status_changed là `{from,to,note}` (có thêm `resolution_note` khi resolved).
- `POST /api/tickets`: `{category_id:uuid,title:string(5..200),description:string(10..5000),
  priority?:"low"|"normal"|"high"|"critical",fields?:object}`. HTTP 201 trả Ticket.
  `fields` phải điền đủ các entry `required:true` của `requirement_fields` danh mục
  (value là chuỗi 1..500 ký tự); key ngoài danh mục bị chặn. Kết quả lưu vào `request_fields`.
- `PATCH /api/tickets/:id/status` (MỚI tuần 3): body `{to, note?, resolution_note?}`
  (`note` tùy cạnh như bên dưới; `resolution_note` bắt buộc khi `to="resolved"`, 5..2000 ký tự).
  **Thay đổi không tương thích #84:** `note` sau trim bắt buộc dài 5..2000 khi chuyển
  theo cạnh hợp lệ sang `cancelled` (mọi vai trò), `in_progress → waiting_user`, hoặc
  `waiting_user → in_progress` do người tạo không có vai trò Agent/Manager thực hiện.
  Staff tiếp tục xử lý không bắt buộc note, kể cả khi đồng thời là người tạo.
  Thiếu/null hoặc lý do 1–4 ký tự trả 422 với thông báo
  “Cần ghi lý do hoặc nội dung trao đổi từ 5 đến 2000 ký tự.”; DTO hiện tại chặn
  chuỗi rỗng/toàn khoảng trắng hoặc dài quá 2000 bằng 400 trước kiểm tra nghiệp vụ.
  Direct PostgREST trả 400, SQLSTATE `45008`. Không đổi trạng thái, phiên bản hay timeline
  khi bị từ chối; lý do hợp lệ được trim và lưu ở `ticket_events.payload.note`.
  Giữ nguyên quy tắc từ chối phê duyệt (`45004`) và mở lại (`45006`/`45007`).
  PostgREST nhận nguyên văn header `X-Status-Note`, không giải mã percent-encoding hay Base64.
  Dùng ASCII trong header; với tiếng Việt có dấu, gửi UTF-8 JSON `note` qua API.
  Fetch dùng ByteString cho header và từ chối ký tự ngoài U+00FF (ví dụ “Sự cố đã tự hết”)
  trước khi gửi mạng. `encodeURIComponent(note)` chỉ lưu chuỗi `%...`, không khôi phục tiếng Việt.
  HTTP 200 trả Ticket sau cập nhật. Toàn bộ kiểm tra + ghi audit `ticket_events`
  (`status_changed`, payload `{from,to,note}`) chạy trong MỘT giao dịch với RLS;
  trigger PostgreSQL kiểm tra lại máy trạng thái + vai trò nên đường ghi thẳng PostgREST
  cũng bị chặn như qua API. Lưu ý: PostgREST không ánh xạ SQLSTATE tự định nghĩa 45xxx nên
  cổng ghi thẳng trả **HTTP 400** kèm `code` = 45001/45002/45003 (API đường chính trả
  403/422 theo bảng lỗi); giao dịch luôn rollback, không phát sinh `ticket_events`.
- `POST /api/tickets/:id/attachments` (MỚI tuần 3, ADR 0007): thân **JSON**
  `{file_name:string(1..255), content_type:<allow-list>, content_base64:<base64>}`,
  sau giải mã phải `> 0` và `<= 10 MiB` (khớp CHECK `attachments.size_bytes`).
  HTTP 201 trả bản ghi metadata (`Attachment`, `scan_status:"clean"`).
  Phiếu `closed`/`cancelled` không nhận upload mới: HTTP 409; `resolved` vẫn được bổ sung tệp.
  Upload đã đặt chỗ metadata thành công (`begin_attachment` đã commit) trước khi phiếu khép lại có thể hoàn tất sau đó;
  không bảo đảm hủy upload đang chạy. Tệp cũ vẫn được liệt kê/tải xuống theo RLS và trạng thái quét.
  JSON/base64 là hợp đồng đã chốt; browser và API buffer tệp trong RAM.
  `content_type` cho phép: `image/png image/jpeg image/gif image/webp application/pdf text/plain`.
  `file_name` chỉ lưu vào cột, KHÔNG dùng làm object key (server sinh `attachments/<ticket>/<uuid>`).

## Luồng quét tệp đính kèm (W3-06, ADR 0007 QĐ-3)

API là nơi sở hữu trần dung lượng và thứ tự an toàn. clamd chạy qua TCP `CLAMD_ADDR`
(mặc định `clamav:3310` trong compose), SeaweedFS filer qua `SEAWEEDFS_ENDPOINT`
(`http://seaweedfs:8888`). Metadata giữ vết intent trước mọi lần PUT:

1. Chặn **trước khi** đụng clamd: allow-list `content_type` (400) + trần 10 MiB trên byte
   đã giải mã (422) + cổng nhìn thấy ticket theo RLS (404 — không quét, không lưu).
2. Stream **toàn bộ** byte vào clamd bằng INSTREAM (`nINSTREAM\n`, mỗi chunk 4-byte
   big-endian độ dài, kết thúc bằng chunk độ dài 0). API chưa ghi Filer; clamd có thể
   dùng tệp tạm nội bộ để quét INSTREAM.
3. `clean` → tạo metadata pending (migration 006) → PUT Filer → hoàn tất clean (201).
4. `infected` → **không** gọi SeaweedFS, INSERT metadata `scan_status='infected'`, trả 422.
5. clamd `timeout/unreachable` → metadata failed, trả 503. Lỗi PUT hoặc hoàn tất DB
   sẽ thử DELETE bù trừ tối đa ba lần rồi đánh dấu failed; DB chưa sẵn sàng thì intent
   vẫn pending. Metadata đã commit giữ object_key để đối soát khi cleanup thất bại.

Hai hàm private.begin_attachment/private.finish_attachment chỉ dùng nội bộ API,
không expose RPC PostgREST. Pending/failed không phải tệp đã sẵn sàng để đọc.
Khi có log "Attachment cleanup requires reconciliation", quản trị đối chiếu
metadata pending/failed với object_key và dọn object còn sót sau khi dịch vụ phục hồi.

Metadata chỉ ghi được qua hàm `private.record_attachment(...)` (SECURITY DEFINER,
migration 004) — `authenticated` không có INSERT trên `attachments` nên không giả mạo
được `scan_status` qua PostgREST.

### Đọc tệp bằng URL ký (W3-06 / M2)

- `GET /api/tickets/:id/attachments`: kiểm ticket theo RLS; trả `{data:[metadata]}`
  gồm các trạng thái quét, không trả object_key. Ticket ngoài quyền → 404.
- `POST /api/attachments/:id/download-url`: cần JWT, kiểm RLS và `clean` → 201
  `{url,expires_at}`; ngoài quyền → 404; pending/infected/failed → 403.
- `GET /api/attachments/:id/content?expires=...&signature=...`: capability HMAC-SHA256
  ràng buộc ID và thời hạn 120 giây. Thiếu/sai/hết hạn/sửa ID/thời hạn → 403;
  metadata không còn clean → 404; Filer lỗi → 503. Không cần JWT trên đường này.
- URL dùng cùng origin APISIX, không phải S3 presigned URL. Chỉ API đọc Filer nội bộ;
  không công bố listener Filer/volume/S3. Phải đổi `ATTACHMENT_SIGNING_KEY` (ít nhất
  32 byte) trước triển khai thật; thay key vô hiệu mọi liên kết đã cấp.
- URL là bearer capability: ai có URL còn hạn có thể tải dù quyền ticket của người
  được cấp vừa đổi. Giới hạn rủi ro bằng TTL 120 giây; metadata clean được kiểm lại
  mỗi lần tải. Không hứa thu hồi tức thời theo user. Access log gateway không ghi
  query/JWT; quyền truy cập error log hạ tầng vẫn phải giới hạn vì request URI có
  thể xuất hiện khi upstream lỗi.
- Đáp ứng luôn `attachment`, `application/octet-stream`, `nosniff`, `no-store` và
  `Referrer-Policy: no-referrer`; không render nội dung theo MIME do client khai.

## Máy trạng thái: 9 giá trị, 17 cạnh (DOCX gốc diễn đạt "8 trạng thái")

> **Cập nhật 02/11/2026 (đối chiếu code `72f72d7`).** Đầu mục này trước đây ghi
> "8 trạng thái (9 giá trị chữ thường)". Cách gọi "8 trạng thái" là diễn đạt của DOCX
> đề án (coi `cancelled` như một cờ khép lại hơn là một trạng thái điều hướng); **code và
> CSDL hiện hành có 9 giá trị `status`** và **17 cạnh chuyển tiếp**. Đếm trực tiếp:
> `TICKET_STATUSES` có 9 phần tử (`apps/api/src/state-machine.ts:7-10`), `TRANSITIONS`
> sinh 3+2+3+3+2+2+2 = 17 cạnh (`state-machine.ts:20-30`), `ROLE_EDGES` có 17 mục
> (`state-machine.ts:52-72`), và INSERT `private.ticket_transitions` có đúng 17 hàng
> (`db/migrations/003_ticket_workflow.sql:97-114`). Đồ thị không đổi; chỉ bỏ nhãn "8" dễ gây
> nhầm. Chạy đơn test đồng bộ API↔DB xác nhận 1:1 (harness chống trôi ghi ở kế hoạch tuần 3).

`new → triaged → assigned → in_progress → waiting_user → resolved → closed`,
nhánh đặc biệt: `new|assigned|in_progress → pending_approval` (duyệt cấp quyền nhạy cảm),
`pending_approval → assigned` (duyệt) hoặc `→ new` (từ chối, chỉ Manager),
`→ cancelled` từ `new|triaged|assigned|waiting_user`; `resolved → in_progress` ( reopen).
`closed`, `cancelled` là trạng thái cuối. Vai trò theo cạnh:

| Cạnh | Ai được đi |
| --- | --- |
| new→triaged, triaged→assigned, assigned→in_progress | Agent, Manager |
| assigned→pending_approval, in_progress→pending_approval, new→pending_approval | Agent, Manager |
| in_progress→waiting_user, in_progress→resolved | Agent, Manager |
| resolved→in_progress | Agent, Manager; requester trong 7 ngày, có lý do 5–2000 ký tự |
| waiting_user→in_progress | Requester (Employee chủ ticket), Agent, Manager |
| new/triaged/assigned/waiting_user→cancelled | Requester (Employee chủ ticket), Agent, Manager |
| pending_approval→assigned (duyệt) | Agent, Manager |
| pending_approval→new (từ chối) | Chỉ Manager |
| resolved→closed (xác nhận đóng) | Chỉ requester chủ ticket |

Người tạo chọn **Chưa khắc phục được** để `resolved → in_progress`, gửi `note` bắt buộc
5–2000 ký tự. Thời hạn 7 ngày lấy từ sự kiện giải quyết gần nhất trong audit, bao gồm
đúng mốc 7 ngày; sửa `updated_at` không làm mới thời hạn. Nếu không có sự kiện giải
quyết thì không mở cửa requester. Giữ `assigned_to`, `assigned_team_id`, `sla_due_at`
và `sla_paused_ms`; kết quả xử lý cũ vẫn có trong timeline, trường `resolution_note`
được xóa để lần giải quyết mới phải có kết quả mới. Sự kiện/outbox dùng luồng hiện có.
Quy tắc được kiểm ở trigger migration 028 cho cả API và PostgREST; REST trực tiếp
phải gửi `X-Status-Note` (dùng ASCII để tương thích HTTP client; nội dung tiếng Việt gửi qua JSON `note` của API).
API trả 422 khi lý do thiếu/quá hạn (DTO sai định dạng có
thể trả 400), REST trả SQLSTATE `45006`/`45007`. Phiếu đã đóng không mở lại được.
API đọc phiếu trả thêm `resolved_at` chỉ đọc, lấy từ audit khi trạng thái là `resolved`.

Ticket mới tạo có `status:"new"`, NGOẠI TRỪ Employee (không phải Agent/Manager) tạo
ticket danh mục `access` → khởi đầu `pending_approval` (RLS INSERT policy `tickets_create_v3`
chỉ mở đúng cửa này). `assigned_to` luôn `null` ở tuần 3.

## Ticket (schema tuần 3)

`id, requester_id, category_id, title, description, priority, status, assigned_to,
created_at, updated_at` + các cột MỚI (migration 003):
`sla_due_at` (timestamptz, = `created_at + sla_policies.resolution_minutes` theo priority,
tính bằng trigger lúc INSERT), `sla_paused_ms` (bigint **miligiây** tạm dừng cộng dồn khi
rời `waiting_user`; ngưỡng hiệu lực cộng thêm `max(0, now-waiting_since)` khi còn chờ;
cờ `sla_breached` do W4-03 dùng), `waiting_since` (timestamptz|null, nội bộ vận hành),

> **Cập nhật 02/11/2026 (đối chiếu code `72f72d7`).** Công thức trần deadline lấy từ trigger
> `private.compute_ticket_sla_due` (`db/migrations/003_ticket_workflow.sql:193-208`:
> `sla_due_at = created_at + make_interval(mins => resolution_minutes)`). Ngưỡng **hiệu lực** =
> `sla_due_at + sla_paused_ms + max(0, now − waiting_since)`; **vi phạm** khi
> `now > ngưỡng hiệu lực` — đúng như `effectiveSlaDeadline` và `isSlaBreached`
> (`apps/api/src/rules.ts:100-110`). `sla_paused_ms` cộng bằng miligiây khi RỜI `waiting_user`
> (`003_ticket_workflow.sql:151-159`, `005_ticket_integrity.sql:110-118`); migration 005
> REVOKE quyền UPDATE các cột SLA khỏi `authenticated` nên client không tự sửa được
> (`005_ticket_integrity.sql:68`). Giá trị `resolution_minutes` theo priority: low 2880,
> normal 1440, high 480, critical 120 (`db/migrations/002_reference_data.sql:8-9`).
> Cờ `sla_breached` vẫn dành cho W4-03; tuần 3 chỉ tính và lưu, chưa bật hiển thị.
`resolution_note` (text|null, 5..2000 khi có giá trị), `request_fields` (jsonb object,
lưu `fields` đã kiểm tra theo danh mục).

## Bàn lỗi Poka-yoke (message tiếng Việt, không lộ SQL)

| Tình huống | HTTP | Message |
| --- | --- | --- |
| Cạnh ngoài máy trạng thái (VD `new→resolved`) | 422 | Chuyển trạng thái không hợp lệ với quy trình xử lý yêu cầu. |
| Trạng thái không tồn tại trong quy trình | 422 | Trạng thái không thuộc quy trình xử lý yêu cầu. |
| Ticket đã `closed`/`cancelled` hoặc đã ở trạng thái đích | 409 | Yêu cầu đã khép lại… / Yêu cầu đã ở trạng thái này… |
| Vai trò không được phép đi cạnh (VD Employee `new→triaged`, Agent `pending_approval→new`) | 403 | Vai trò của bạn không được phép chuyển yêu cầu sang trạng thái này. |
| Chuyển `→ resolved` thiếu/vi phạm `resolution_note` (5..2000) | 422 | Cần ghi chú kết quả xử lý (5–2000 ký tự) trước khi đánh dấu yêu cầu đã xử lý. |
| `priority:"critical"` khi token không có Manager | 403 | Chỉ Manager mới được đặt độ ưu tiên Critical. |
| Thiếu trường `required` theo `requirement_fields` | 422 | Thiếu trường bắt buộc: <labels tiếng Việt, phẩy>. |
| `fields` chứa key ngoài danh mục / value không phải chuỗi 1..500 | 400 | Biểu mẫu chứa trường không thuộc danh mục đã chọn. / Giá trị trường biểu mẫu không hợp lệ (cần chuỗi 1–500 ký tự). |
| Danh mục không tồn tại/không active | 403 | Danh mục không tồn tại hoặc không khả dụng. |
| Body ngoài DTO, enum sai, tiêu đề/mô tả sai độ dài | 400 | (ValidationPipe liệt kê từng trường) |
| RLS từ chối ghi (spoof trạng thái khởi tạo khác `new`/`pending_approval`-access) | 403 | Bạn không có quyền thực hiện thao tác này. |
| Không thấy ticket theo RLS | 404 | Không tìm thấy yêu cầu. |
| Upload mới vào phiếu `closed`/`cancelled` | 409 | Phiếu đã đóng hoặc đã hủy nên không thêm tệp được. |
| Lỗi từ `/rest` (PostgREST) | tùy lỗi | JSON chỉ có `code` và `message`; `details`, `hint` bị bỏ (#90). |
| Tệp đính kèm quá cỡ (> 10 MiB) hoặc rỗng | 422 | Tệp đính kèm rỗng hoặc vượt trần 10 MiB. |
| `content_type` ngoài allow-list (tệp đính kèm) | 400 | Loại tệp không được phép tải lên. |
| clamd báo tệp nhiễm mã độc | 422 | Tệp đính kèm bị đánh dấu mã độc nên đã bị chặn. |
| clamd timeout/không phản hồi, hoặc SeaweedFS lỗi | 503 | Dịch vụ quét virus chưa sẵn sàng. Vui lòng thử lại. / Không lưu được tệp đính kèm. Vui lòng thử lại. |
| Ràng buộc dữ liệu phía DB (CK/NOT NULL/FK) | 400 | Dữ liệu không hợp lệ. Kiểm tra danh mục và các trường bắt buộc. |
| Lỗi nội bộ / DB | 500 / 503 | Không thể xử lý yêu cầu… / Cơ sở dữ liệu chưa sẵn sàng. |

Quy tắc chung: Lỗi: `{statusCode,message}`; message có thể là chuỗi hoặc mảng lỗi validation.
Phân trang limit 1..100, offset 0..100000. Không trả tổng giả.
Không chấp nhận trường ngoài DTO (`requester_id/status/assigned_to/sla_*` do hệ thống kiểm soát).

Employee chỉ đọc dữ liệu của mình; Agent và Manager đọc tất cả yêu cầu.
RLS áp dụng giống nhau qua API và PostgREST; máy trạng thái + vai trò còn được trigger
`private.guard_ticket_update()` thực thi ở mức DB (SQLSTATE 45001/45002/45003 được API
map về các message ở bảng trên). Audit `ticket_events` do PostgreSQL sinh trong cùng giao
dịch, không nhận thẳng từ browser. Schema `private` và tài khoản database không phơi cho web.
Nghiệp vụ còn lại của các tuần sau: phân công `assigned_to`, dashboard, SLA breach flag.

## Bảo vệ dữ liệu ticket (sec-dev)

Migration 005 áp cùng quy tắc tạo ticket cho API và PostgREST: Employee tạo loại
access phải gửi trạng thái pending_approval; các trường theo danh mục phải đầy đủ,
đúng key, đúng kiểu và tối đa 500 ký tự. Trường optional rỗng bị loại sau trim.
PostgREST thiếu trường trả 422; trường sai trả 400; trạng thái khởi tạo sai trả 403.
Các ticket lịch sử được giữ nguyên khi nâng cấp.

SLA/thời gian do trigger quản lý, client không được PATCH trực tiếp. Chỉ được ghi
resolution_note khi chuyển sang resolved; reopen xóa ghi chú hiện tại để lần xử lý
sau bắt buộc có kết quả mới. Event resolved giữ resolution_note của chính lần đó,
không mất lịch sử khi reopen. Màn chi tiết hiển thị trường động và kết quả xử lý.

## Hợp đồng lưu tệp và nghiệm thu

JSON/base64 là hợp đồng đã chọn, không phải giới hạn của lockfile. Browser/API buffer
tệp trong RAM. Unit/integration dùng clamd/Filer giả để thử lỗi; stack CI quét EICAR
68 byte bằng ClamAV thật và đối chiếu bytes SeaweedFS, sau đó browser kiểm upload/
download trên cùng stack. Đọc kết quả artifact của đúng SHA, không suy từ số unit test.

## Dữ liệu liên kết JSON-LD/DCAT (W5-04)

Ngoài tiền tố `/api`, công khai, chỉ `GET`/`HEAD`, không cần `Authorization`:

- `GET /ld/catalog`: `dcat:Catalog` có `dct:title`, `dct:modified` và đúng ba `dcat:Dataset`
  (`#tickets`, `#ticket-events`, `#sla-policies`), mỗi bộ có `dct:license` (CC0 1.0),
  `dct:modified` (`xsd:date`), `dcat:keyword: "Dữ liệu giả lập"` và `dcat:distribution`
  trỏ `/data/synthetic/{code}.json`.
- `GET /ld/services/{code}` (`schema:Service`), `GET /ld/request-types/{code}`
  (`schema:DefinedTerm`), `GET /ld/device-types/{code}` (`schema:Product`): `@id`,
  `schema:name`, `schema:identifier`, thêm `schema:description` khi có.
- `GET /ld/services`, `GET /ld/request-types` và `GET /ld/device-types`: `@graph` của nhóm,
  chỉ gồm tài nguyên đang hoạt động và có URI hợp lệ.
- `@context` nhúng sẵn (`dcat`, `dct`, `schema`, `xsd`), `@id` là IRI tương đối theo origin.
  `Content-Type: application/ld+json; charset=utf-8`, `Cache-Control: public, max-age=300`.
- Mã không khớp `^[a-z][a-z0-9_-]{1,39}$`, mã không tồn tại/ngừng dùng, nhóm hay đường
  dẫn khác dưới `/ld/` trả `404 {"message":"Không tìm thấy tài nguyên dữ liệu liên kết."}`.
  Gateway chỉ nhận `GET`/`HEAD`; phương thức khác không tới API.

## Báo cáo Metabase (W5-06)

`GET /api/analytics/embed` yêu cầu JWT có vai trò `Manager`. Trả `{"url":"…"}`
với chữ ký cho một dashboard, hạn 5 phút, và `Cache-Control: no-store`.
Tài khoản chưa đăng nhập nhận 401, Employee và Agent nhận 403. API trả 503 khi
Metabase chưa được cấu hình trong hồ sơ `full`.

## Đề nghị cấp thiết bị và luồng duyệt (W5-02, migration 018)

**Quản lý trực tiếp** là người có vai trò `Manager` và claim JWT `department` trùng đơn vị của đề nghị.
Đơn vị là thuộc tính người dùng Keycloak `department` (mã chữ thường, số, gạch nối; chỉ quản trị viên
sửa được), đi vào access token qua mapper của client. PostgreSQL đóng dấu `device_requests.department`
từ claim lúc tạo; trình duyệt không gửi được trường này. Tài khoản chưa có đơn vị nhận 422
(SQLSTATE `45014`). Tài khoản demo: `employee.a` và `manager.1` thuộc `phong-hanh-chinh`,
`employee.b` thuộc `phong-ke-toan` (chưa có Manager nên đề nghị ở trạng thái chờ), `agent.*` thuộc `phong-cntt`.

Máy trạng thái chỉ định nghĩa ở PostgreSQL (ứng dụng 2 không có backend riêng):

| Từ | Sang | Ai được làm | Ghi chú |
|---|---|---|---|
| `pending` | `approved` | Manager cùng đơn vị, không phải người đề nghị | ghi chú tùy chọn |
| `pending` | `rejected` | Manager cùng đơn vị, không phải người đề nghị | lý do 5–2000 ký tự |
| `approved` | `preparing` | Agent (IT) | |
| `preparing` | `handed_over` | Agent (IT) | |

- Đổi trạng thái: `POST /rest/rpc/transition_device_request` với `{"p_id","p_to","p_note"}` và token người
  dùng; trả dòng `device_requests` mới. Vai trò `authenticated` không có quyền `UPDATE` trên bảng.
- Lỗi PostgREST mang `code`: `45011` sai thứ tự, `45012` sai vai trò/đơn vị, `45013` thiếu lý do từ chối,
  `45014` thiếu đơn vị; đề nghị không đọc được trả 404 (không lộ sự tồn tại). `/api` ánh xạ các mã này
  sang thông báo tiếng Việt cố định (422/403).
- Quyền đọc (RLS, thay policy "mọi staff" cũ): người đề nghị thấy đề nghị của mình; Manager thấy đề nghị
  của đơn vị mình; Agent chỉ thấy `approved`, `preparing`, `handed_over`.
- Lịch sử: `GET /rest/device_request_events?request_id=eq.<id>` trả `from_status`, `to_status`, `actor_id`,
  `actor_type` (`user|system|ai`), `actor_name`, `note`, `created_at` theo đúng quyền đọc đề nghị;
  chỉ trigger ghi được bảng này.
- `GET/POST /api/device-requests` giữ nguyên; kết quả có thêm `department`, `decided_*`, `prepared_*`,
  `handed_over_*`, `updated_at`. Trạng thái `fulfilled` cũ được chuyển thành `handed_over`.

Thông báo: mỗi bước tạo / duyệt / từ chối / bàn giao ghi một dòng outbox `destination=device_request`
(phong bì chỉ có ID, trạng thái và mã đơn vị). `OutboxDispatcher` gửi tới workflow n8n
`device-request` (`DEVICE_REQUEST_WEBHOOK_URL`), n8n gọi `POST /api/system/device-events/:id/process`
bằng token dịch vụ và nhận ACK `{event_id,result:"notification",request_id,notification:{kind,audience,team_id}}`
(`audience`: `manager` khi có đề nghị, `it` khi đã duyệt, `requester` khi từ chối/bàn giao). Tin Mattermost
chỉ gồm loại sự kiện, mã đề nghị và mã sự kiện. API tra khóa kênh từ đề nghị và lease đang giữ trong
PostgreSQL. Kênh riêng của nhóm IT dùng khóa `device-it`, kênh của quản lý dùng
`device-manager:<department>`, kênh cá nhân dùng `device-requester:<Keycloak-sub>`. Cấu hình ánh xạ trong
`MATTERMOST_TEAM_CHANNELS`. Nếu thiếu kênh, outbox thử lại theo giới hạn hiện hành. Bước "IT chuẩn bị"
không phát thông báo.

## Biên bản bàn giao thiết bị (W5-03, migration 019)

Khi đề nghị sang `handed_over`, API sinh một tệp PDF A4 (PDFKit, phông Noto Sans nhúng) và lưu SeaweedFS tại
`device-handover/<id>.pdf`; `device_requests` có thêm `handover_key`, `handover_size_bytes`,
`handover_generated_at`. Nội dung: mã đề nghị, đơn vị, người nhận, loại và số lượng thiết bị, người duyệt,
người bàn giao, thời điểm duyệt và bàn giao (giờ Việt Nam). Tên người lấy từ `device_request_events`;
biên bản **không** chứa lý do đề nghị hay ghi chú duyệt.

- Sinh tự động: workflow n8n `device-request` gọi `POST /api/system/device-events/:id/process`; với sự kiện
  bàn giao API tạo biên bản trước khi trả ACK. Kho tệp lỗi → 503, outbox thử lại; gọi lặp không sinh lại.
- Khi tự động hóa tắt: lần lấy liên kết đầu tiên của người có quyền sẽ tạo biên bản.
- `POST /api/device-requests/:id/handover-url` (JWT): người đề nghị, người đã duyệt đề nghị và IT nhận
  `{url, expires_at}`; không đọc được đề nghị → 404; chưa bàn giao → 409; kho tệp lỗi → 503.
- `GET /api/device-handovers/:id/content?expires=&signature=`: không cần JWT, chữ ký HMAC hạn 120 giây
  (khóa `ATTACHMENT_SIGNING_KEY`, tiền tố riêng nên không dùng lẫn với tệp đính kèm); trả
  `application/pdf`, `Content-Disposition: attachment`, `Cache-Control: private, no-store`.
- Khóa tệp chỉ ghi được qua hàm `private.set_device_handover` (một lần, đúng mẫu khóa, đề nghị đã bàn giao);
  schema `private` không lộ qua PostgREST nên trình duyệt không tự đặt được.

Hạn chế đã biết: chữ trong PDF hiển thị và in đúng tiếng Việt, nhưng sao chép/tìm kiếm văn bản trong tệp
có thể sai dấu ở một số trình đọc (bảng ToUnicode của phông tập con).
## Trợ lý Desk (W6-03)

### Hội thoại có lịch sử

Kết thúc lượt trả lời dùng `POST /internal/assistant-sessions/:id/turns/:turnId/finish`
trong mạng Compose, nhận `{owner_id,result}` và HMAC `X-DXDesk-Assistant-Proof`
trên `[owner_id,"finish:<session>:<turn>",result]`. Không phụ thuộc thời hạn JWT lúc
bắt đầu stream. Chỉ cập nhật lượt đã tạo, vẫn dùng role `authenticated` và RLS của
chủ sở hữu; không tạo lượt mới hoặc làm mới token người dùng. Route này không được
công bố qua APISIX. Endpoint finish dưới `/api` được giữ cho tương thích và vẫn kiểm JWT.

- `GET /api/assistant-sessions?offset=0` trả `{data,has_more}` theo hoạt động gần nhất, 50 hội thoại/trang.
- `POST /api/assistant-sessions` nhận `{}` và tạo hội thoại riêng của tài khoản JWT.
- `GET /api/assistant-sessions/:id?before=<ordinal>` trả `{session,turns,has_more}`, 40 lượt gần nhất theo thứ tự cũ đến mới.
  GET chỉ đọc dưới owner RLS, không khóa hàng hoặc cập nhật dữ liệu. Lượt `pending` hết lease được chiếu thành `interrupted` với metadata lỗi cố định; các đường ghi vẫn khóa và thu hồi lease hết hạn.
- `GET /api/assistant-sessions/proposals/:id` trả đề xuất pending còn hạn hoặc `status: applied` cùng `result` đã lưu, kể cả quá hạn. Pending hết hạn, cancelled và đề xuất của người khác trả 404.
- `PATCH /api/assistant-sessions/:id` nhận `{title}` từ 1 đến 100 ký tự.
- `DELETE /api/assistant-sessions/:id` trả 204 và xóa cả tin nhắn cùng bộ nhớ hội thoại.
- `POST /api/assistant/chat` tiếp tục hỗ trợ `{question}`. Giao diện có lịch sử gửi
  `{question,session_id,request_id}`; `request_id` là UUID do client tạo để thử lại
  cùng một lượt mà không nhân đôi tin nhắn. Câu hỏi nhận tối đa 8.000 ký tự.
- Luồng NDJSON có thêm sự kiện `turn` với mã lượt, mã hội thoại và tên tự động.
  `done` được gửi sau khi lưu câu trả lời. Dừng hoặc mất kết nối lưu trạng thái
  `interrupted`, lỗi mô hình lưu `error` kèm phần phản hồi đã có.
- Các endpoint `POST /api/assistant-sessions/:id/turns/start` và
  `POST /api/assistant-sessions/:id/turns/:turnId/finish` dành cho dịch vụ trợ lý.
  Chúng yêu cầu JWT và HMAC bằng `ASSISTANT_ACTION_KEY`, ký chủ sở hữu, scope và
  nguyên body JSON. Client web nhận quyền tạo/đổi tên/xóa hội thoại và đọc lịch sử.
- Đề xuất trong hội thoại được lưu kèm công cụ, tham số, hạn 5 phút và trạng thái
  xác nhận. Công cụ ghi ký thêm mã hội thoại, kiểm tra hội thoại còn tồn tại dưới
  cùng khóa giao dịch trước khi tạo dữ liệu và cập nhật trạng thái đề xuất.
- RLS áp dụng chủ sở hữu cho cả Employee, Agent và Manager. Hội thoại của tài khoản
  khác trả 404. GET lịch sử dùng `Cache-Control: no-store`.

- `POST /api/assistant/chat` (JWT) nhận `{question}` và trả NDJSON. Mỗi dòng có
  `type` là `step` (label), `delta` (text), `sources` (items gồm title và URL),
  `proposal` (id, label, fields), `done` hoặc `error` (message).
- `POST /api/assistant/confirm` (JWT) nhận `{id,approve}`. Chỉ tài khoản đã hỏi
  được quyết định một lần trong 5 phút. Việc xác nhận chuyển đúng tham số đã hiển thị
  sang Service Desk API bằng JWT hiện tại và mã đề xuất làm `Idempotency-Key`.
  Với đề xuất hội thoại đã `applied`, xác nhận lại trả 200 và kết quả cũ, không gọi công cụ; hủy trả 409. Sau lỗi xác nhận, web đọc trạng thái từ hội thoại (phân trang đến lượt cũ nếu cần); nếu đọc cũng lỗi thì giữ đề xuất, không suy diễn hết hạn từ 409.
- Trợ lý lấy danh sách công cụ theo JWT từ
  `GET /api/assistant-tools` (`{tools: string[]}`), và gọi
  `POST /api/assistant-tools/{tên_cố_định}` với tham số JSON. Khi danh sách công cụ
  không có quyền ghi, người dùng vẫn có thể tra Wiki và dùng các công cụ chỉ đọc.
  API công cụ kiểm tra RLS, xác nhận chữ ký nội bộ của hành động ghi và lưu mã
  chống tạo trùng cùng giao dịch. Task của Manager có thể đọc theo ID tại
  `GET /api/assistant-tools/tasks/{id}`. Outbox gửi ID của task vào kênh vận hành Mattermost.
- Hai endpoint trợ lý chỉ có upstream khi chạy hồ sơ `full`. Model chat dùng
  `ASSISTANT_CHAT_MODEL` và được tải một lần như model nhúng. Tên mặc định
  `qwen3:4b` là ứng viên để kiểm thử, quyết định mô hình thuộc W6-05.

### Giao diện duyệt đề xuất AI (W6-09)

Giao diện đọc `GET /api/tickets/{id}/ai-suggestion` trong hồ sơ `full`.
Không có đề xuất thì trả 204 hoặc 404. Một đề xuất có `id`, `category_id`,
`team_id`, `priority` và `summary`.

`POST /api/tickets/{id}/ai-suggestion/decision` nhận `{id,action:"ignore"}`
hoặc `{id,action:"accept",values:{category_id,team_id,priority,summary}}`.
Service Desk API chỉ cho Agent/Manager quyết định một lần trên phiên bản phiếu
còn hiệu lực. Danh mục chỉ thay đổi khi giữ được quy tắc phê duyệt và các trường
đã nhập. Đề xuất dùng tóm tắt trích từ phiếu, giới hạn mức ưu tiên thiết lập ở
`low`, `normal` và `high`. Chỉ khi xác nhận mới cập nhật thuộc tính phiếu.
Sau khi xác nhận, giao diện tải lại phiếu và lịch sử để hiển thị
`ai_suggestion_applied` theo `actor_type` do backend ghi.
