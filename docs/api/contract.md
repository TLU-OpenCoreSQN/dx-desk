# API contract (weeks 3–4 onwards)

The product returns fixed Vietnamese error messages; they are quoted verbatim below with an English translation.

## Table of contents

1. [Server-side ticket search and filters (unreleased)](#1-server-side-ticket-search-and-filters-unreleased)
2. [Week 4 additions (0.3.0)](#2-week-4-additions-030)
3. [Base API](#3-base-api)
4. [Attachment scanning flow (W3-06, ADR 0007 QĐ-3)](#4-attachment-scanning-flow-w3-06-adr-0007-qđ-3)
5. [State machine: 9 values, 17 edges](#5-state-machine-9-values-17-edges)
6. [Ticket (week 3 schema)](#6-ticket-week-3-schema)
7. [Poka-yoke error table](#7-poka-yoke-error-table)
8. [Ticket data protection (sec-dev)](#8-ticket-data-protection-sec-dev)
9. [File storage contract and acceptance](#9-file-storage-contract-and-acceptance)
10. [JSON-LD/DCAT linked data (W5-04)](#10-json-lddcat-linked-data-w5-04)
11. [Metabase reports (W5-06)](#11-metabase-reports-w5-06)
12. [Device requests and approval flow (W5-02, migration 018)](#12-device-requests-and-approval-flow-w5-02-migration-018)
13. [Device handover records (W5-03, migration 019)](#13-device-handover-records-w5-03-migration-019)
14. [Desk assistant (W6-03)](#14-desk-assistant-w6-03)
15. [My requests: tickets and device requests together](#15-my-requests-tickets-and-device-requests-together)

## 1. Server-side ticket search and filters (unreleased)

`GET /tickets` accepts four more parameters that combine with `queue`, `status`, `team_id`, `assignee_id`
and `limit/offset` below. `total` is always counted after filtering, so pagination and the "needs attention"
count are correct over all data, not only the 25 rows of the current page. RLS is unchanged: search never
returns tickets the caller cannot read.

- `q` (string, up to 200 characters): case-insensitive search in title, description, ticket code, assignee
  name, team name and requester name. User `%`, `_`, `\` characters are escaped (`ESCAPE '\'`) and never act as
  wildcards. An empty or whitespace-only string is ignored.
- `priority=low|normal|high|critical`.
- `sla=breached|at_risk`: `breached` means already breached (flag `sla_breached`) or still open with the effective
  deadline passed; `at_risk` means still running (not paused, not finished) and ≥ 80% of the SLA window used.
  Effective deadline = `sla_due_at + sla_paused_ms` (+ the current waiting time if `waiting_user`), the same
  convention as `apps/web/src/lib/sla.ts`.
- `sort=newest|sla_due`: `newest` (default) puts the newest first; `sla_due` puts urgent work first in the order
  overdue → nearly overdue → running → paused → no SLA → finished, then nearest effective deadline, then priority.
- Values outside the allowed lists (for example `sort=oldest`, `sla=late`, `priority=urgent`) or a `q` longer than
  200 characters return 400 with a fixed Vietnamese message.

## 2. Week 4 additions (0.3.0)

- `GET /tickets` accepts `queue=my_open|team_unassigned|team_assigned|pending_approval`,
  `status`, `team_id`, `assignee_id` or `assignee=me`, `limit/offset`; it also returns `total`.
  Filters use an allow-list and parameterised queries. Without a queue the old RLS scope applies.
  `my_open` is tickets assigned to the current staff member; for an Employee it is the tickets they created.
- `GET /teams` for Agent/Manager only: `{data:[{id,name,active,members:[{user_id,display_name,active}]}]}`.
  Queues do not widen RLS; Employees cannot read teams/rosters or staff queues.
- `POST /tickets/:id/claim {}`: only an Agent who is an active member of the team; the ticket must be
  `assigned`. The assignee comes from the JWT; a retry by the same Agent returns 200, and if someone else won
  first → 409.
- `PATCH /tickets/:id/status` adds an optional `expected_version`. When present, a version mismatch returns 409
  before the transition; old clients keep working. Approving `pending_approval→assigned` attaches a valid team in
  the same transaction. A Manager rejecting `→new` needs a note of 5–2000 characters; direct PostgREST uses the
  `X-Status-Note` header with the same limit, and the audit keeps this content.
  Existing Agent/Manager permissions and the 17-edge graph are unchanged.
- Tickets also return `ticket_version`, `assigned_team_id`, `team_name`, `assignee_name`,
  `requester_name`, `sla_breached/sla_breached_at`. Missing names are shown as the ID; identities are never made
  up. The version changes with status/assignment/result, not with breach bookkeeping. Events gain
  `actor_type=user|system` and `actor_name`.
  From migration 017 (W5-10) `actor_type` also accepts `ai` for steps performed by AI (only W6-08 writes this value).
- H-P-D-I automation metric (W5-10): the view `reporting.automation_weekly` counts processing steps per week and
  per `actor_type`; "step" is defined in `docs/du-lieu.md`. Only the `reporting_reader` role (Metabase) can read
  it; it is not exposed through PostgREST or `/api`.
- Services have their own controller/guard: Keycloak client `dxdesk-automation`, database role
  `ticket_automation`, realm role `ticket-automation`. Bots are never given fake Employee/Manager roles and user
  guards are never relaxed. Service JWTs are still checked for issuer, audience, RS256/expiry/sub/azp. Service DB
  permissions are not granted to the REST authenticator.
- `POST /system/events/:id/process {schema_version:1}` reads the stored envelope and does not accept
  team/status/payload from the webhook. Mutation + inbox + audit/outbox run in the same transaction.
  Replaying a successful event returns the old result; `unresolved` can be retried after fixing the rule.
- `POST /system/sla/evaluate {}`; `GET /system/teams`; `POST /system/roster {members}`;
  `GET /system/outbox`; `POST /system/outbox/:id/replay {}` use the service guard only.
  SLA evaluation time comes from the server; there is no endpoint for clients to set breach/clock.

SLA 24/7: reminder at `elapsed >= 80%`, breach when `now > effective_deadline`; excluding closed pauses and an
open wait. An existing breach is not reset on reopen. Finished tickets create no new notices; a stale 80% warning
is superseded. `response_minutes` is not yet a first-response time commitment. The original deadline is not the
deadline after pauses.

The private outbox has a lease token, at most 8 automatic claims/failures before quarantine; replay must be done
by an operator with service credentials. ACK only after a durable inbox; completion must match an unexpired lease.
HTTP is at-least-once; n8n never holds a DB transaction during network calls.
Mattermost posts as a bot into a private channel with real members; notifications contain only IDs/event kind.
Before a retry, up to 200 recent posts are checked by correlation ID; a crash between the POST and the DB record
can still duplicate a notification outside the reconciliation window.
Exactly-once delivery between the two systems is never advertised.

Business webhooks are only called inside the Compose network and check a secret header. The gateway publishes only
the hello PoC, with a rate limit; `/api/system/*` still authenticates the JWT and the service guard.
See [operations and test commands](../../README.md#72-automation-and-queues) for setup, replay and profiles.

## 3. Base API

NestJS/TypeScript API. The browser accesses it on the same origin through APISIX:
`http://localhost:9080/api`. Vite dev proxies `/api` and `/rest` to APISIX.
Header: `Authorization: Bearer <Keycloak access token>`.
Keycloak: `http://localhost:8080`, realm `dxdesk`, public client `dxdesk-web`,
Authorization Code + PKCE S256. Keep tokens in memory and refresh before requests.
The issuer must match exactly, audience `dxdesk-api`, algorithm RS256.

- `GET /api/health`: public, `{status:"ok",service:"dx-desk-api",version:"1.0.0"}`.
- `GET /api/me` returns `{id,username,roles:["Employee"|"Agent"|"Manager"|"Admin"],assistant_enabled}`. `assistant_enabled` tells whether the `full` profile has enabled the Desk assistant features.
- `GET /api/categories`: `{data:[{id,code,name,description,requirement_fields}]}`.
  `requirement_fields` is an array of objects `{key,label,required,placeholder?,hint?}` — dynamic fields per ticket
  type (week 3 added the categories `access` "Cấp quyền hệ thống" (system access) and `system-error` "Lỗi hệ thống"
  (system error), 6 active categories in total).
- `GET /api/categories/:id/articles` (W5-08): `{data:[{id,slug,title,summary,url}]}` — suggested Wiki.js articles
  from the reference table `category_articles` (migration 012), ordered by `sort_order`. `url` joins the API's
  `WIKI_PUBLIC_URL` with the article path; `null` when Wiki.js is not configured. 404 if the category does not exist/is not active.
- `POST /api/self-service` (W5-08): `{category_id:uuid,article_id:uuid}` → 201 `{id,category_id,article_id,created_at}`.
  Records exactly one "solved it myself" event and does **not** create a ticket. The subject comes from the JWT;
  sending `user_id` returns 400. An article not suggested for the category → 422. RLS: everyone reads only their
  own records, Agents/Managers included; weekly (non-identifying) counts are in the view
  `reporting.self_service_weekly` for Metabase (W5-06, role `reporting_reader`).
- `GET /api/tickets?limit=25&offset=0`: `{data:Ticket[],limit,offset,total}`; for the `q`, `priority`,
  `sla`, `sort` filters see [section 1](#1-server-side-ticket-search-and-filters-unreleased). Also accepts
  `category_id` (UUID) and `created_from`/`created_to` (see [Created-date filters](#created-date-filters)).
- `GET /api/tickets/:id`: one Ticket, 404 if it does not exist or you lack permission
  (RLS hides other people's records from Employees).
- `GET /api/tickets/:id/events`: `{data:[{id,ticket_id,actor_id,event_type,payload,created_at,actor_type,actor_name}]}`.
  `event_type` ∈ `created|status_changed|assignment_changed|routing_unresolved|sla_warning|sla_breached`;
  the status_changed payload is `{from,to,note}` (plus `resolution_note` when resolved).
- `POST /api/tickets`: `{category_id:uuid,title:string(5..200),description:string(10..5000),
  priority?:"low"|"normal"|"high"|"critical",fields?:object}`. HTTP 201 returns the Ticket.
  `fields` must fill every `required:true` entry of the category's `requirement_fields`
  (value is a string of 1..500 characters); keys outside the category are rejected. The result is stored in
  `request_fields`.
- `PATCH /api/tickets/:id/status` (NEW in week 3): body `{to, note?, resolution_note?}`
  (`note` depends on the edge as below; `resolution_note` is required when `to="resolved"`, 5..2000 characters).
  **Breaking change #84:** `note`, after trimming, must be 5..2000 characters long when moving along a valid edge
  to `cancelled` (any role), `in_progress → waiting_user`, or `waiting_user → in_progress` performed by a
  requester without the Agent/Manager role.
  Staff continuing work need no note, even when they are also the requester.
  A missing/null reason or one of 1–4 characters returns 422 with the message
  “Cần ghi lý do hoặc nội dung trao đổi từ 5 đến 2000 ký tự.” (a reason or reply of 5 to 2000 characters is
  required); the current DTO blocks empty/whitespace-only strings or strings longer than 2000 with 400 before the
  business check. Direct PostgREST returns 400, SQLSTATE `45008`. A rejected request changes neither status,
  version nor timeline; a valid reason is trimmed and stored in `ticket_events.payload.note`.
  The rules for rejecting approval (`45004`) and reopening (`45006`/`45007`) are unchanged.
  PostgREST takes the `X-Status-Note` header verbatim and does not decode percent-encoding or Base64.
  Use ASCII in the header; for Vietnamese text with diacritics, send the UTF-8 JSON `note` through the API.
  Fetch uses ByteString for headers and rejects characters above U+00FF (for example “Sự cố đã tự hết”)
  before sending. `encodeURIComponent(note)` only stores the `%...` string and does not restore the Vietnamese text.
  HTTP 200 returns the updated Ticket. All checks + the `ticket_events` audit write
  (`status_changed`, payload `{from,to,note}`) run in ONE transaction with RLS;
  a PostgreSQL trigger re-checks the state machine + role, so writing directly through PostgREST is blocked just
  like through the API. Note: PostgREST does not map the custom SQLSTATEs 45xxx, so the direct-write path returns
  **HTTP 400** with `code` = 45001/45002/45003 (the main API path returns 403/422 per the error table); the
  transaction always rolls back and no `ticket_events` are produced.
- `POST /api/tickets/:id/attachments` (NEW in week 3, ADR 0007): **JSON** body
  `{file_name:string(1..255), content_type:<allow-list>, content_base64:<base64>}`,
  which after decoding must be `> 0` and `<= 10 MiB` (matching the CHECK on `attachments.size_bytes`).
  HTTP 201 returns the metadata record (`Attachment`, `scan_status:"clean"`).
  `closed`/`cancelled` tickets accept no new uploads: HTTP 409; `resolved` tickets still accept extra files.
  An upload whose metadata reservation succeeded (`begin_attachment` committed) before the ticket closed may
  complete afterwards; cancelling an upload in progress is not guaranteed. Old files are still listed/downloadable
  according to RLS and scan status.
  JSON/base64 is the agreed contract; the browser and API buffer the file in RAM.
  Allowed `content_type`: `image/png image/jpeg image/gif image/webp application/pdf text/plain`.
  `file_name` is only stored in a column and is NOT used as the object key (the server generates
  `attachments/<ticket>/<uuid>`).

## 4. Attachment scanning flow (W3-06, ADR 0007 QĐ-3)

The API owns the size cap and the safety ordering. clamd runs over TCP `CLAMD_ADDR`
(default `clamav:3310` in compose), the SeaweedFS filer over `SEAWEEDFS_ENDPOINT`
(`http://seaweedfs:8888`). Metadata keeps a trace of the intent before every PUT:

1. Block **before** touching clamd: `content_type` allow-list (400) + the 10 MiB cap on decoded bytes (422) +
   the gate that the ticket is visible under RLS (404 — no scan, no storage).
2. Stream **all** bytes into clamd with INSTREAM (`nINSTREAM\n`, each chunk prefixed by a 4-byte big-endian
   length, terminated by a zero-length chunk). The API has not written to the Filer yet; clamd may use an internal
   temporary file for INSTREAM scanning.
3. `clean` → create pending metadata (migration 006) → PUT to the Filer → complete as clean (201).
4. `infected` → **no** SeaweedFS call, INSERT metadata `scan_status='infected'`, return 422.
5. clamd `timeout/unreachable` → metadata failed, return 503. A failed PUT or DB completion tries a compensating
   DELETE up to three times, then marks it failed; if the DB is not ready the intent stays pending. Committed
   metadata keeps the object_key for reconciliation when cleanup fails.

The two functions private.begin_attachment/private.finish_attachment are internal to the API and are not exposed
as PostgREST RPC. Pending/failed is not a file ready to read.
When the log "Attachment cleanup requires reconciliation" appears, an administrator compares pending/failed
metadata with the object_key and cleans up leftover objects after the service recovers.

Metadata can only be written through `private.record_attachment(...)` (SECURITY DEFINER, migration 004) —
`authenticated` has no INSERT on `attachments`, so `scan_status` cannot be forged through PostgREST.

### 4.1 Reading files through signed URLs (W3-06 / M2)

- `GET /api/tickets/:id/attachments`: checks the ticket under RLS; returns `{data:[metadata]}` including all scan
  statuses, without object_key. A ticket outside your permissions → 404.
- `POST /api/attachments/:id/download-url`: needs a JWT, checks RLS and `clean` → 201
  `{url,expires_at}`; outside your permissions → 404; pending/infected/failed → 403.
- `GET /api/attachments/:id/content?expires=...&signature=...`: an HMAC-SHA256 capability bound to the ID and a
  120-second lifetime. Missing/wrong/expired/altered ID/lifetime → 403; metadata no longer clean → 404; Filer
  error → 503. No JWT is needed on this path.
- The URL uses the same APISIX origin and is not an S3 presigned URL. Only the API reads the internal Filer;
  no Filer/volume/S3 listener is published. `ATTACHMENT_SIGNING_KEY` (at least 32 bytes) must be changed before a
  real deployment; changing the key invalidates every issued link.
- The URL is a bearer capability: anyone with an unexpired URL can download, even if the grantee's ticket
  permissions have just changed. The risk is limited by the 120-second TTL; clean metadata is checked again on
  each download. Immediate per-user revocation is not promised. The gateway access log does not record the
  query/JWT; access to the infrastructure error log must still be restricted, because the request URI may appear
  when an upstream fails.
- Responses are always `attachment`, `application/octet-stream`, `nosniff`, `no-store` and
  `Referrer-Policy: no-referrer`; content is never rendered according to the client-declared MIME type.

## 5. State machine: 9 values, 17 edges

The original DOCX describes "8 states".

> **Update 02/11/2026 (checked against code `72f72d7`).** This heading used to say
> "8 states (9 lowercase values)". "8 states" is the wording of the project DOCX (treating `cancelled` as a
> closing flag rather than a navigable state); **the current code and database have 9 `status` values** and
> **17 transition edges**. Direct count: `TICKET_STATUSES` has 9 elements (`apps/api/src/state-machine.ts:7-10`),
> `TRANSITIONS` produces 3+2+3+3+2+2+2 = 17 edges (`state-machine.ts:20-30`), `ROLE_EDGES` has 17 entries
> (`state-machine.ts:52-72`), and the INSERT into `private.ticket_transitions` has exactly 17 rows
> (`db/migrations/003_ticket_workflow.sql:97-114`). The graph is unchanged; only the misleading "8" label was
> dropped. A single API↔DB sync test confirms the 1:1 match (the anti-drift harness is noted in the week 3 plan).
> Line numbers refer to that commit.

`new → triaged → assigned → in_progress → waiting_user → resolved → closed`,
special branches: `new|assigned|in_progress → pending_approval` (approval of sensitive access),
`pending_approval → assigned` (approve) or `→ new` (reject, Manager only),
`→ cancelled` from `new|triaged|assigned|waiting_user`; `resolved → in_progress` (reopen).
`closed` and `cancelled` are final states. Roles per edge:

| Edge | Who may take it |
| --- | --- |
| new→triaged, triaged→assigned, assigned→in_progress | Agent, Manager |
| assigned→pending_approval, in_progress→pending_approval, new→pending_approval | Agent, Manager |
| in_progress→waiting_user, in_progress→resolved | Agent, Manager |
| resolved→in_progress | Agent, Manager; requester within 7 days, with a reason of 5–2000 characters |
| waiting_user→in_progress | Requester (Employee who owns the ticket), Agent, Manager |
| new/triaged/assigned/waiting_user→cancelled | Requester (Employee who owns the ticket), Agent, Manager |
| pending_approval→assigned (approve) | Agent, Manager |
| pending_approval→new (reject) | Manager only |
| resolved→closed (confirm closing) | Only the requester who owns the ticket |

The requester chooses **Chưa khắc phục được** (not fixed yet) to move `resolved → in_progress`, sending a required
`note` of 5–2000 characters. The 7-day window starts from the latest resolution event in the audit, including the
exact 7-day mark; editing `updated_at` does not renew it. Without a resolution event the requester path is closed.
`assigned_to`, `assigned_team_id`, `sla_due_at` and `sla_paused_ms` are kept; the old result stays in the timeline
and the `resolution_note` field is cleared so the next resolution must record a new result. Events/outbox use the
existing flow. The rule is enforced by the migration 028 trigger for both API and PostgREST; direct REST must send
`X-Status-Note` (use ASCII for HTTP client compatibility; send Vietnamese text through the API's JSON `note`).
The API returns 422 when the reason is missing or the window has passed (a malformed DTO may return 400); REST
returns SQLSTATE `45006`/`45007`. A closed ticket cannot be reopened.
The ticket read API also returns a read-only `resolved_at`, taken from the audit when the status is `resolved`.

A newly created ticket has `status:"new"`, EXCEPT when an Employee (not an Agent/Manager) creates a ticket in the
`access` category → it starts as `pending_approval` (the RLS INSERT policy `tickets_create_v3` opens exactly this
path). `assigned_to` is always `null` in week 3.

## 6. Ticket (week 3 schema)

`id, requester_id, category_id, title, description, priority, status, assigned_to,
created_at, updated_at` + NEW columns (migration 003):
`sla_due_at` (timestamptz, = `created_at + sla_policies.resolution_minutes` by priority,
computed by a trigger on INSERT), `sla_paused_ms` (bigint, accumulated pause in **milliseconds** when leaving
`waiting_user`; the effective threshold adds `max(0, now-waiting_since)` while still waiting;
flag `sla_breached` used by W4-03), `waiting_since` (timestamptz|null, operational internal),

> **Update 02/11/2026 (checked against code `72f72d7`).** The deadline formula comes from the trigger
> `private.compute_ticket_sla_due` (`db/migrations/003_ticket_workflow.sql:193-208`:
> `sla_due_at = created_at + make_interval(mins => resolution_minutes)`). The **effective** threshold =
> `sla_due_at + sla_paused_ms + max(0, now − waiting_since)`; a **breach** happens when
> `now > effective threshold` — exactly like `effectiveSlaDeadline` and `isSlaBreached`
> (`apps/api/src/rules.ts:100-110`). `sla_paused_ms` is added in milliseconds when LEAVING `waiting_user`
> (`003_ticket_workflow.sql:151-159`, `005_ticket_integrity.sql:110-118`); migration 005
> REVOKEs UPDATE on the SLA columns from `authenticated`, so clients cannot edit them
> (`005_ticket_integrity.sql:68`). `resolution_minutes` by priority: low 2880,
> normal 1440, high 480, critical 120 (`db/migrations/002_reference_data.sql:8-9`).
> The `sla_breached` flag is reserved for W4-03; week 3 only computes and stores it, without displaying it.

`resolution_note` (text|null, 5..2000 when set), `request_fields` (jsonb object storing the `fields` validated
against the category).

## 7. Poka-yoke error table

Messages are returned in Vietnamese and never expose SQL.

| Situation | HTTP | Message (verbatim) | English meaning |
| --- | --- | --- | --- |
| Edge outside the state machine (e.g. `new→resolved`) | 422 | Chuyển trạng thái không hợp lệ với quy trình xử lý yêu cầu. | Invalid transition for the request workflow. |
| Status does not exist in the workflow | 422 | Trạng thái không thuộc quy trình xử lý yêu cầu. | Status is not part of the request workflow. |
| Ticket already `closed`/`cancelled` or already in the target status | 409 | Yêu cầu đã khép lại… / Yêu cầu đã ở trạng thái này… | The request is already closed… / already in this status… |
| Role not allowed on the edge (e.g. Employee `new→triaged`, Agent `pending_approval→new`) | 403 | Vai trò của bạn không được phép chuyển yêu cầu sang trạng thái này. | Your role may not move the request to this status. |
| `→ resolved` with a missing/invalid `resolution_note` (5..2000) | 422 | Cần ghi chú kết quả xử lý (5–2000 ký tự) trước khi đánh dấu yêu cầu đã xử lý. | A resolution note (5–2000 characters) is required before marking the request resolved. |
| `priority:"critical"` when the token has no Manager role | 403 | Chỉ Manager mới được đặt độ ưu tiên Critical. | Only Managers may set Critical priority. |
| Missing `required` fields per `requirement_fields` | 422 | Thiếu trường bắt buộc: <Vietnamese labels, comma separated>. | Missing required fields: … |
| `fields` contains a key outside the category / a value that is not a 1..500 string | 400 | Biểu mẫu chứa trường không thuộc danh mục đã chọn. / Giá trị trường biểu mẫu không hợp lệ (cần chuỗi 1–500 ký tự). | The form contains a field outside the chosen category. / Invalid form field value (a 1–500 character string is required). |
| Category does not exist/is not active | 403 | Danh mục không tồn tại hoặc không khả dụng. | The category does not exist or is unavailable. |
| Body outside the DTO, wrong enum, wrong title/description length | 400 | (ValidationPipe lists each field) | |
| RLS rejects the write (spoofed initial status other than `new`/`pending_approval`-access) | 403 | Bạn không có quyền thực hiện thao tác này. | You do not have permission to perform this action. |
| Ticket not visible under RLS | 404 | Không tìm thấy yêu cầu. | Request not found. |
| New upload to a `closed`/`cancelled` ticket | 409 | Phiếu đã đóng hoặc đã hủy nên không thêm tệp được. | The ticket is closed or cancelled, so no files can be added. |
| Error from `/rest` (PostgREST) | depends | JSON with only `code` and `message`; `details` and `hint` are dropped (#90). | |
| Attachment too large (> 10 MiB) or empty | 422 | Tệp đính kèm rỗng hoặc vượt trần 10 MiB. | The attachment is empty or exceeds the 10 MiB cap. |
| `content_type` outside the allow-list (attachments) | 400 | Loại tệp không được phép tải lên. | This file type may not be uploaded. |
| clamd reports the file as infected | 422 | Tệp đính kèm bị đánh dấu mã độc nên đã bị chặn. | The attachment was flagged as malware and blocked. |
| clamd timeout/no response, or SeaweedFS error | 503 | Dịch vụ quét virus chưa sẵn sàng. Vui lòng thử lại. / Không lưu được tệp đính kèm. Vui lòng thử lại. | The virus scanning service is not ready. Please try again. / Could not store the attachment. Please try again. |
| Account service (Keycloak) for `/api/employee-imports/*` not configured or not responding / other upstream error | 503 / 502 | Chưa cấu hình dịch vụ nhập nhân viên (EMPLOYEE_IMPORT_CLIENT_SECRET). / Không nhận được phản hồi từ dịch vụ tài khoản… / Dịch vụ tài khoản báo lỗi HTTP … | The employee import service is not configured. / No response from the account service… / The account service returned HTTP … |
| Database constraint (CK/NOT NULL/FK) | 400 | Dữ liệu không hợp lệ. Kiểm tra danh mục và các trường bắt buộc. | Invalid data. Check the category and required fields. |
| Internal / DB error | 500 / 503 | Không thể xử lý yêu cầu… / Cơ sở dữ liệu chưa sẵn sàng. | Cannot process the request… / The database is not ready. |

General rules: errors are `{statusCode,message}`; message may be a string or an array of validation errors.
Pagination limit 1..100, offset 0..100000. No fake totals.
Fields outside the DTO are not accepted (`requester_id/status/assigned_to/sla_*` are controlled by the system).

Employees read only their own data; Agents and Managers read all requests.
RLS applies the same way through the API and PostgREST; the state machine + roles are also enforced at the DB level
by the trigger `private.guard_ticket_update()` (SQLSTATE 45001/45002/45003 are mapped by the API to the messages
in the table above). The `ticket_events` audit is produced by PostgreSQL in the same transaction and is never
accepted directly from the browser. The `private` schema and database accounts are not exposed to the web.
Business work left for later weeks: `assigned_to` assignment, dashboard, SLA breach flag.

## 8. Ticket data protection (sec-dev)

Migration 005 applies the same ticket creation rules to the API and PostgREST: an Employee creating an access
ticket must send the pending_approval status; category fields must be complete, with the right keys, the right type
and at most 500 characters. Empty optional fields are dropped after trimming.
PostgREST returns 422 for missing fields, 400 for wrong fields and 403 for a wrong initial status.
Historical tickets are kept unchanged on upgrade.

SLA/time are managed by triggers and clients cannot PATCH them directly. `resolution_note` can only be written when
moving to resolved; reopening clears the current note so the next resolution must record a new result. The
resolved event keeps that resolution's own resolution_note, so history is not lost on reopen. The detail screen
shows the dynamic fields and the result.

## 9. File storage contract and acceptance

JSON/base64 is the chosen contract, not a limitation of the lockfile. The browser/API buffer the file in RAM.
Unit/integration tests use fake clamd/Filer to exercise errors; the CI stack scans the 68-byte EICAR file with real
ClamAV and compares SeaweedFS bytes, then the browser checks upload/download on the same stack. Read the artifact
results for the exact SHA; do not infer them from unit test counts.

## 10. JSON-LD/DCAT linked data (W5-04)

Outside the `/api` prefix, public, `GET`/`HEAD` only, no `Authorization` needed:

- `GET /ld/catalog`: a `dcat:Catalog` with `dct:title`, `dct:modified` and exactly three `dcat:Dataset`
  (`#tickets`, `#ticket-events`, `#sla-policies`), each with `dct:license` (CC0 1.0),
  `dct:modified` (`xsd:date`), `dcat:keyword: "Dữ liệu giả lập"` (synthetic data) and a `dcat:distribution`
  pointing to `/data/synthetic/{code}.json`.
- `GET /ld/services/{code}` (`schema:Service`), `GET /ld/request-types/{code}`
  (`schema:DefinedTerm`), `GET /ld/device-types/{code}` (`schema:Product`): `@id`,
  `schema:name`, `schema:identifier`, plus `schema:description` when present.
- `GET /ld/services`, `GET /ld/request-types` and `GET /ld/device-types`: the group's `@graph`,
  containing only active resources with a valid URI.
- `@context` is embedded (`dcat`, `dct`, `schema`, `xsd`); `@id` is an IRI relative to the origin.
  `Content-Type: application/ld+json; charset=utf-8`, `Cache-Control: public, max-age=300`.
- A code that does not match `^[a-z][a-z0-9_-]{1,39}$`, a code that does not exist/is retired, or any other group or
  path under `/ld/` returns `404 {"message":"Không tìm thấy tài nguyên dữ liệu liên kết."}` (linked data resource
  not found). The gateway accepts only `GET`/`HEAD`; other methods never reach the API.

## 11. Metabase reports (W5-06)

`GET /api/analytics/embed` requires a JWT with the `Manager` role. It returns `{"url":"…"}`
signed for one dashboard, valid for 5 minutes, with `Cache-Control: no-store`.
Unauthenticated calls get 401; Employees and Agents get 403. The API returns 503 when Metabase is not configured
in the `full` profile.

### Operations report overview

`GET /api/analytics/overview` (every profile) backs the filtered **Báo cáo vận hành** panel. Manager JWT only
(401 without authentication, 403 for Employee/Agent), `Cache-Control: no-store`. It runs under the caller's RLS
and returns counts only, no personal identifiers.

- Filters: `created_from`, `created_to` (see [Created-date filters](#created-date-filters)), `category_id`, `team_id`,
  `priority`, `status`. Date filters also apply to the `devices` block; the others apply to tickets only.
- Response: `{generated_at, filters, totals:{total,open,resolved,cancelled,breached,at_risk,avg_resolution_hours},
  devices:{total,pending,approved,rejected,fulfilling}, by_status, by_priority, by_category, by_team}`; every `by_*`
  is `[{key,count}]` sorted by count. `resolved` counts `resolved`+`closed`; `fulfilling` counts `preparing`+`handed_over`;
  `avg_resolution_hours` measures creation to the latest change to `resolved` (null without data).

### AI interpretation of SQL reports

Full-profile Managers can call `GET /api/analytics/summary` and `POST /api/analytics/analysis`.
Both require a Manager JWT (401 without authentication, 403 for Employee/Agent) and return
`Cache-Control: no-store`. The scope is **the whole system**, matching the existing Metabase dashboard,
not the manager's department. Migration 039 exposes only aggregates through a Manager-guarded, fixed-search-path
security-definer RPC; it does not grant reporting view/table access to authenticated users.

The summary contains an immutable data fingerprint, SQL timestamp, synthetic-data flag, eight completed weeks
in Asia/Ho_Chi_Minh and named numeric facts. SQL computes the last completed week versus its predecessor,
including absolute/percentage changes. A zero baseline yields a null percentage, never infinity. Current-week
activity stays out of that comparison. Existing overview, first-resolution hours, historical SLA breaches and
status-change-only automation definitions are preserved. Top categories/teams and up to twenty-four device/status
groups are included; these are a current snapshot, not a measured time trend.

Analysis takes **no client metrics or custom prompt**: the API obtains a fresh snapshot itself. Only aggregate
numbers, canonical meanings and evidence IDs go to the configured OpenAI-compatible chat gateway. Ticket text,
request fields, user identities, category labels and team labels are not sent. It uses the existing
`AI_API_BASE_URL`, `AI_API_KEY` and `ASSISTANT_CHAT_MODEL`, without embeddings or new dependencies.
The response contains `snapshot`, `analysis`, `generated_at`, `status` and `cached`.
The analysis has a summary, trends and prioritized recommendations, each referencing non-null SQL facts.
Qualitative text is validated without numeric literals; the UI inserts exact numbers from the referenced facts.
The API completes a missing previous-week automation citation from non-null SQL facts when the text claims a change; it never fabricates a baseline. Each item has at most eight evidence facts.
Evidence validates the source of the numbers, not a guarantee that every qualitative interpretation is correct.
Managers should review the suggestions. The model cannot execute custom SQL, workflows or ticket actions.

Empty ticket/device data returns `insufficient_data` without calling the provider. Invalid configuration,
authentication, timeout or invalid model output yields a safe 503; the SQL/Metabase reports remain available.
Provider output is bounded and validated; one format repair is allowed within a shared two-minute timeout.
The dedicated authenticated gateway route allows one hundred and thirty-five seconds for this response; other API routes retain
their existing timeouts. The web allows one hundred and forty-five seconds, covering SQL and the model deadline.
Identical snapshots share in-flight work and reuse successful results for two minutes. Each API process permits
two concurrent analyses and four new analyses per manager per minute (429 on excess); cache hits are free of
additional provider calls. These limits/cache are local to the API process, not a distributed quota.
The web requests analysis only on demand and displays the analysis time. SQL snapshot timestamps and
synthetic-data flags remain available in the API response.
Reloading the report fetches new SQL data and clears the old AI result.

## 12. Device requests and approval flow (W5-02, migration 018)

The **direct manager** is a user with the `Manager` role whose JWT claim `department` matches the request's
department. The department is the Keycloak user attribute `department` (lowercase letters, digits, hyphens;
editable by administrators only), carried into the access token by the client's mapper. PostgreSQL stamps
`device_requests.department` from the claim at creation; the browser cannot send this field. Accounts without a
department get 422 (SQLSTATE `45014`). Demo accounts: `employee.a` and `manager.1` belong to `phong-hanh-chinh`,
`employee.b` to `phong-ke-toan` (no Manager yet, so its requests stay pending), `agent.*` to `phong-cntt`.

The state machine is defined only in PostgreSQL (app 2 has no backend of its own):

| From | To | Who | Notes |
|---|---|---|---|
| `pending` | `approved` | Manager of the same department, not the requester | optional note |
| `pending` | `rejected` | Manager of the same department, not the requester | reason of 5–2000 characters |
| `approved` | `preparing` | Agent (IT) | |
| `preparing` | `handed_over` | Agent (IT) | |

- Change status: `POST /rest/rpc/transition_device_request` with `{"p_id","p_to","p_note"}` and the user's token;
  returns the new `device_requests` row. The `authenticated` role has no `UPDATE` permission on the table.
- PostgREST errors carry a `code`: `45011` wrong order, `45012` wrong role/department, `45013` missing rejection
  reason, `45014` missing department; an unreadable request returns 404 (its existence is not revealed). `/api`
  maps these codes to fixed Vietnamese messages (422/403).
- Read permission (RLS, replacing the old "all staff" policy): requesters see their own requests; Managers see
  their department's requests; Agents see only `approved`, `preparing`, `handed_over`.
- History: `GET /rest/device_request_events?request_id=eq.<id>` returns `from_status`, `to_status`, `actor_id`,
  `actor_type` (`user|system|ai`), `actor_name`, `note`, `created_at` under the same read permissions as the
  request; only triggers can write this table.
- `GET/POST /api/device-requests` are unchanged; results also include `department`, `decided_*`, `prepared_*`,
  `handed_over_*`, `updated_at`. The old `fulfilled` status was converted to `handed_over`.
  `GET` now returns `{data,total,limit,offset}` and accepts `q` (reason, device name/type, id), `status`,
  `device_type`, `department` (case-insensitive partial match) and `created_from`/`created_to`
  (see [Created-date filters](#created-date-filters)); RLS still decides which rows are counted.
- `device_name` (migration 040): the specific device for `device_type=other`, 2–120 characters, trimmed. It is
  required when creating an `other` request (`POST /api/device-requests` returns 400, `POST /rest/device_requests`
  is rejected by a check) and is `null` for every other type: the API ignores it, PostgreSQL rejects it. Requests
  created before migration 040 may be `other` with `device_name: null` and still move through every status. The
  handover PDF prints it after the device type.

Notifications: each create / approve / reject / handover step writes an outbox row `destination=device_request`
(the envelope has only the ID, status and department code). `OutboxDispatcher` sends it to the n8n workflow
`device-request` (`DEVICE_REQUEST_WEBHOOK_URL`); n8n calls `POST /api/system/device-events/:id/process`
with the service token and receives the ACK `{event_id,result:"notification",request_id,notification:{kind,audience,team_id}}`
(`audience`: `manager` for a new request, `it` once approved, `requester` on rejection/handover). Mattermost
messages contain only the event kind, request ID and event ID. The API looks up the channel key from the request
and the lease held in PostgreSQL. The IT team's private channel uses the key `device-it`, the manager channel
`device-manager:<department>`, the personal channel `device-requester:<Keycloak-sub>`. The mapping is configured in
`MATTERMOST_TEAM_CHANNELS`. If a channel is missing, the outbox retries within the current limits. The "IT
preparing" step sends no notification.

## 13. Device handover records (W5-03, migration 019)

When a request moves to `handed_over`, the API generates an A4 PDF (PDFKit, embedded Noto Sans font) and stores it in
SeaweedFS at `device-handover/<id>.pdf`; `device_requests` gains `handover_key`, `handover_size_bytes`,
`handover_generated_at`. Content: request ID, department, recipient, device type and quantity, approver,
handover agent, approval and handover times (Vietnam time). Names come from `device_request_events`;
the record does **not** contain the request reason or approval notes.

- Automatic generation: the n8n workflow `device-request` calls `POST /api/system/device-events/:id/process`; for
  the handover event the API creates the record before returning the ACK. File storage error → 503 and the outbox
  retries; repeated calls do not regenerate it.
- When automation is off: the first link request by an authorised person creates the record.
- `POST /api/device-requests/:id/handover-url` (JWT): the requester, the approver of the request and IT receive
  `{url, expires_at}`; request not readable → 404; not handed over yet → 409; file storage error → 503.
- `GET /api/device-handovers/:id/content?expires=&signature=`: no JWT needed, HMAC signature valid for 120 seconds
  (key `ATTACHMENT_SIGNING_KEY`, with its own prefix so it cannot be mixed up with attachments); returns
  `application/pdf`, `Content-Disposition: attachment`, `Cache-Control: private, no-store`.
- The file key can only be written through `private.set_device_handover` (once, matching the key pattern, request
  already handed over); the `private` schema is not exposed through PostgREST, so the browser cannot set it.

Known limitation: Vietnamese text in the PDF displays and prints correctly, but copying/searching text in the file
may lose diacritics in some readers (ToUnicode table of the subset font).

## 14. Desk assistant (W6-03)

### 14.1 Conversations with history

Finishing a turn uses `POST /internal/assistant-sessions/:id/turns/:turnId/finish`
inside the Compose network, accepting `{owner_id,result}` and the HMAC `X-DXDesk-Assistant-Proof`
over `[owner_id,"finish:<session>:<turn>",result]`. It does not depend on the JWT lifetime at the start of the
stream. It only updates an existing turn, still using the `authenticated` role and the owner's RLS; it never
creates new turns or refreshes user tokens. This route is not published through APISIX. The finish endpoint under
`/api` is kept for compatibility and still checks the JWT.

- `GET /api/assistant-sessions?offset=0` returns `{data,has_more,default_agent_mode}` by most recent activity, 50 conversations per page; each row includes its mode and active turn ID.
- `POST /api/assistant-sessions` accepts `{}` or `{agent_mode}` and creates a conversation owned by the JWT account.
  The default comes from the owner's saved preference, otherwise `autonomous`. For Employee this delegates only personal ticket creation.
- `GET /api/assistant-sessions/:id?before=<ordinal>` returns `{session,turns,has_more}`, the 40 most recent turns from oldest to newest.
  The GET only reads under owner RLS and neither locks rows nor updates data. A `pending` turn whose lease has expired is projected as `interrupted` with fixed error metadata; write paths still lock and reclaim expired leases.
- `GET /api/assistant-sessions/proposals/:id` returns an unexpired pending proposal or `status: applied` with the stored `result`, even after expiry. Expired pending, cancelled and other people's proposals return 404.
- `PATCH /api/assistant-sessions/:id` accepts `{title}` of 1 to 100 characters or `{agent_mode}`.
  A mode change is rejected while a turn is pending. Employee may select `confirm` or personal `autonomous`, never staff `assist`.
- `DELETE /api/assistant-sessions/:id` returns 204 and deletes the messages and the conversation memory.
- `POST /api/assistant/chat` still supports `{question}`. The history-aware interface sends
  `{question,session_id,request_id}`; `request_id` is a client-generated UUID for retrying the same turn without
  duplicating messages. Questions accept up to 8,000 characters.
- The NDJSON stream adds a `turn` event with the turn ID, conversation ID and automatic title.
  `done` is sent after the answer is stored. Explicit Stop stores the status `interrupted`;
  losing a browser connection does not stop a session-owned background run. A model error stores `error` with the partial answer.
- The endpoints `POST /api/assistant-sessions/:id/turns/start` and
  `POST /api/assistant-sessions/:id/turns/:turnId/finish` are for the assistant service.
  They require a JWT and an HMAC with `ASSISTANT_ACTION_KEY`, signing the owner, scope and the whole JSON body.
  The web client may create/rename/delete conversations and read history.
- Proposals in a conversation are stored with the tool, parameters, a 5-minute expiry and the confirmation status.
  Write tools additionally sign the conversation ID and check that the conversation still exists under the same
  transaction lock before creating data and updating the proposal status.
- RLS applies ownership to Employees, Agents and Managers alike. Another account's conversation returns 404.
  History GETs use `Cache-Control: no-store`.

- `POST /api/assistant/chat` (JWT) accepts `{question}` and returns NDJSON. Each line has a
  `type` of `step` (label), `delta` (text), `sources` (items with title and URL),
  `proposal` (id, label, fields), `done` or `error` (message).
- `POST /api/assistant/confirm` (JWT) accepts `{id,approve}`. Only the account that asked may decide, once, within
  5 minutes. Confirmation passes exactly the displayed parameters to the Service Desk API with the current JWT and
  the proposal ID as the `Idempotency-Key`.
  For a conversation proposal that is already `applied`, confirming again returns 200 with the old result without
  calling the tool; cancelling returns 409. After a confirmation error, the web app reads the status from the
  conversation (paging back to older turns if needed); if reading also fails it keeps the proposal and does not
  infer expiry from a 409.
- The assistant gets the tool list for the JWT from
  `GET /api/assistant-tools` (`{tools: string[]}`) and calls
  `POST /api/assistant-tools/{fixed_name}` with JSON parameters. When the tool list has no write permission, the
  user can still search the Wiki and use read-only tools.
  The tools API checks RLS, verifies the internal signature of write actions and stores an anti-duplication key in
  the same transaction. A Manager's task can be read by ID at
  `GET /api/assistant-tools/tasks/{id}`. The outbox sends the task ID to the Mattermost operations channel.
- The two assistant endpoints only have an upstream when running the `full` profile. The chat model uses
  `ASSISTANT_CHAT_MODEL` and is loaded once like the embedding model. The default name
  `qwen3:4b` is a candidate for testing; the model decision belongs to W6-05.

### 14.2 Role-scoped Agent tools (#119)

The catalogue is returned for the verified JWT, and each API call rechecks permissions under `Database.asUser`.
Employee receives `ticket_categories`, `ticket_statistics`, `similar_tickets`, `list_tickets`, `get_ticket`,
`list_device_requests`, `get_device_request`, `create_ticket`, `reply_ticket` and `create_device_request`.
All records/history are limited by owner RLS; `mine`/`mine_open` select the requester for Employee, the assignee for
staff. Employee cannot invoke staff reference/report/task tools, approve, claim, reassign or change device states.
The same signed execution mode applies to employee comments and device creation, including Full access.

`reply_ticket` accepts `id`, string `expected_version` and `message` (5–2,000 characters); it requires a fresh detail
read. The existing requester/assignee/manager RPC checks ownership, nonterminal status and version while locked.
It adds an audited comment and advances the version, without silently changing ticket status or request fields.

`create_device_request` accepts three strings: `device_type` (`laptop|monitor|keyboard|mouse|other`),
`quantity` (1–10), and `reason` (10–2,000 characters), plus an optional `device_name` (up to 120 characters) that is
required, at least 2 characters, when `device_type` is `other`. Requester and department come from the authenticated identity;
clients cannot override them or supply an approved status. Creation and the action receipt are one transaction,
retries return the same pending request, and the initial event is attributed to AI acting for the owner. Missing
input is collected in the same conversation; the Agent never treats creation as approval or handover.

Agent/Manager additionally receive `agent_reference`, paginated ticket/device-request lists and details,
`search_knowledge`, owner-scoped investigation tasks and operational aggregates. `claim_ticket` is Agent-only,
`assign_ticket` and `create_task` are Manager-only. Replies and state transitions still require the account's current
record, workflow and department permissions. Manager is a business role, never a Keycloak/database administrator.

Read tools use `POST /api/assistant-tools/read/{tool}`; `ticket_categories` uses
`POST /api/assistant-tools/ticket_categories` with `{}`. Pagination uses string `offset` and `limit` (maximum 50),
and returns `total`/`next_offset`; empty filters are empty strings. Detail reads return current versions and allowed
transitions. Every update must read again after a successful write.

`create_ticket` accepts `category`, `title`, `description` and an optional string `fields` containing a JSON object
of actual category-form values. The live form's required fields are mandatory: missing fields return 422 and roll
back both the ticket and action audit. Placeholder values are rejected. The requester is always the JWT identity.
The Agent asks a concrete Vietnamese question with work state `needs_input`; later messages supply the missing
values in the same work record, including after F5. Continuing a completed personal creation returns the existing
ticket rather than creating a duplicate.

Full access records a plan for Employee as well as staff. Requested comments and device requests continue after
the first completed action, retain their target and receipt through checkpoints, and are not repeated on “làm tiếp”.

`confirm` finalizes one signed preview and waits for the owner. Staff `assist` delegates only requested claims and
replies; staff `autonomous` delegates all requested actions already allowed by the account. Automatic proposals are
signed with owner, kind, action ID, exact parameters, session and mode; the API checks the current saved mode and
checkpointed `executing` phase before applying. A mode never grants another role or bypasses RLS. This optional
delegation reflects the product owner's later Full access instruction; always-confirm remains selectable.

Session NDJSON includes `phase`, `plan`, `input_required` and `heartbeat` events. Signed internal checkpoints persist
progress/actions/work and renew a five-minute lease while a run is alive. `/api/assistant/stop` accepts
`{session_id,request_id}` and only the owner can stop that run. Up to two runs execute for at most eight minutes each;
staff delegated runs allow 60 tool calls and 20 writes. The action ID is idempotent, and the durable journal survives
lost responses, reload and continuation. This worker is not a restart-resumable distributed queue.

Migrations are keyed by complete filename, not numeric prefix. The independently introduced
`032_employee_imports.sql` and `032_role_scoped_agent.sql` are retained byte-for-byte, including for existing volumes.
Migration 036 adds a provisioner-only overload so imported Agent accounts retain assignment eligibility; neither
Employee nor an ordinary staff JWT can write this trusted projection.

### 14.3 AI suggestion review interface (W6-09)

The interface reads `GET /api/tickets/{id}/ai-suggestion` in the `full` profile.
Without a suggestion it returns 204 or 404. A suggestion has `id`, `category_id`,
`team_id`, `priority` and `summary`.

`POST /api/tickets/{id}/ai-suggestion/decision` accepts `{id,action:"ignore"}`
or `{id,action:"accept",values:{category_id,team_id,priority,summary}}`.
The Service Desk API lets an Agent/Manager decide only once on the current ticket version.
The category only changes when the approval rules and the entered fields can be kept. Suggestions use a summary
extracted from the ticket, and the priority they can set is limited to `low`, `normal` and `high`. Ticket
attributes are updated only on confirmation.
After confirming, the interface reloads the ticket and history to show `ai_suggestion_applied` with the
`actor_type` written by the backend.

## 15. My requests: tickets and device requests together

`GET /api/my-requests` (JWT) backs the **Phiếu của tôi** (my requests) page: support tickets and device requests
that **the caller submitted**, newest first, in one paginated list. Every role, Agent and Manager included, sees
only their own items here, even where RLS lets them read more (a Manager's department requests, an Agent's
queue). Staff use the **Tất cả / Hỗ trợ / Thiết bị** buttons on `/tickets` for their broader support/device lists. The query
still runs through `db.asUser`, so RLS applies on top.

- Parameters: `limit` (1..100, default 25), `offset`, `kind=ticket|device` (optional; any other value returns 400).
  Optional filters: `q` (title, id, category name, device name/type), `status` (value of the item's own state
  machine), `priority` and `category_id` (match tickets only), `device_type` (matches device requests only),
  `created_from`/`created_to` (see [Created-date filters](#created-date-filters)).
- Response: `{ data, total, limit, offset }`; `total` is counted after every filter.
- Each item is a summary: `kind`, `id`, `status`, `created_at`, `updated_at`; tickets also carry `title`,
  `priority`, `category_name`; device requests carry `device_type`, `device_name`, `quantity` (the other fields
  are `null`).
  `status` keeps the value of its own state machine (ticket or device request). Details stay on
  `GET /api/tickets/:id` and the device request pages.

`GET /api/requests` accepts the same pagination, type and filter parameters for Agents and Managers and combines their
permitted ticket/device summaries without the personal requester filter. Both source tables still use RLS;
ordinary Employees receive 403. This endpoint does not change the personal scope of `/api/my-requests`.

Manager device approval endpoints:

- `GET /api/device-requests/approvals?limit=25&offset=0`: pending requests in the caller's JWT department,
  excluding their own requests, with `{data,total,limit,offset}` and a requester name from permitted audit events.
  Optional filters: `q` (reason, device name/type, id, requester name), `device_type`, `created_from`/`created_to`.

### Created-date filters

`created_from` and `created_to` take `YYYY-MM-DD` and are evaluated in Vietnam time (`Asia/Ho_Chi_Minh`):
from 00:00 of `created_from` up to, but excluding, 00:00 of the day after `created_to`. A wrong format is rejected by
validation (400); a well-formed but impossible date such as `2026-02-31` also returns 400 with the generic invalid-data
message (SQLSTATE `22007`/`22008` are mapped, never passed through).
- `POST /api/device-requests/:id/decision`: `{to:"approved"|"rejected",expected_status:"pending",note?:string}`.
  The existing `transition_device_request` RPC locks the row, checks department/self-approval and writes audit
  and outbox. Rejection requires a 5–2,000 character reason. An obsolete/concurrent decision returns 409;
  a different department or role never gains approval rights through this API.

## 16. Employee CSV import

`GET /api/me` sets `employee_import_enabled` for Agents, Managers and explicitly delegated `employee-import`
administrators. Ordinary Employee tokens receive 403 from every `/api/employee-imports` endpoint. Technicians
can import `Employee` rows; Managers and explicitly delegated import administrators can import `Employee`,
`Agent` and `Manager`. Role scope is checked again against the current JWT at confirmation. Invalid or
out-of-scope rows are never provisioned.

- `POST /api/employee-imports/preview`: `{file_name,csv}` (UTF-8 CSV, 1 MiB, at most 500 people). Returns 202 and
  a persisted job; validates against live Keycloak accounts/teams without writing identities.
- `GET /api/employee-imports` lists the caller's 20 latest jobs. `GET /api/employee-imports/:id` returns only
  that caller's job, with per-row/per-step results. Another caller's job returns 404.
- `POST /api/employee-imports/:id/confirm`: `{skip_invalid:boolean}`. Returns 202. Only a ready job can start;
  repeated confirmations do not replay completed account creation. Errors require an explicit skip-invalid
  choice to process other rows.

The dedicated server-side `dxdesk-employee-import` client requires `EMPLOYEE_IMPORT_CLIENT_SECRET` and bootstrap
via `setup-employee-import.mjs` or `dxdesk.mjs up`. Invitation emails require Keycloak SMTP. An invitation failure
after account creation is `partial`, not `success`; uncertain remote writes are `unknown`. Passwords, service
credentials and tokens are never returned in job reports. Web entry: `/nhap-nhan-vien`.
Account-service failures on the employee directory endpoints keep their fixed Vietnamese message instead of a
generic 500: missing `EMPLOYEE_IMPORT_CLIENT_SECRET` or no response → 503; Keycloak 400/404/409/429 pass through;
other Keycloak errors → 502.

## Admin role

`Admin` is a full-access realm role: the API (`validateClaims`) and the web client treat an Admin token as also holding
Employee, Agent and Manager, so every ticket, approval, Critical-priority and report right applies, plus account
administration (`/api/employee-imports/*`) for every role, including granting `Admin`. Manager and the `employee-import`
permission cannot create, edit, disable or reset the password of an `Admin` (403), and nobody can disable their own
account. Device approval still follows the direct-manager rule (same department, not the requester).

`POST /api/employee-imports/employees/:id/temporary-password` takes an optional `{password}` (12–128 printable ASCII,
no spaces). Without it the account is reset to the team's default password (12 characters, so it meets the public
realm's `length(12)` policy) and the response returns it as `{password}`. A password Keycloak rejects under the realm
password policy returns 400 (`Mật khẩu tạm không đạt chính sách mật khẩu…`).
Either way the password is temporary: Keycloak requires `UPDATE_PASSWORD` at the next sign-in, and the reset also marks
the email verified and drops `VERIFY_EMAIL` so environments without SMTP are not blocked. Creating an account or changing
its role sends an `account_changed` notification to Admins. Demo account:
`admin.1` (local realm files only). Existing Keycloak volumes get the role by running `node scripts/setup-employee-import.mjs`.

## In-app notifications (migration 042)

Notifications are written by PostgreSQL triggers on `ticket_events` and `device_request_events` (same transaction as the
action) and read through RLS on `public.notifications`; read state is per user in `public.notification_reads`. Targets are
either one user (requester, assignee, active team members) or an audience role (`Manager`, optionally per department, and
`Admin`). Admin receives only direct and `Admin`-audience notifications. Whoever performs an action never receives its
notification. Entries older than 30 days are hidden. Titles are fixed templates; `subject` is the ticket title or device.

- `GET /api/notifications?unread=1&group=ticket|sla|device|account&limit&offset` → `{data:[{id,kind,title,subject,ticket_id,request_id,created_at,read,read_at}],total,limit,offset}`
- `GET /api/notifications/unread-count` → `{count}`
- `POST /api/notifications/:id/read` → `{id,read:true}`, idempotent; 404 when the notification does not exist, has
  expired or is not visible to the caller under RLS.
- `POST /api/notifications/read-all` → `{marked}`, the number of visible notifications newly marked as read.

Expired notifications (older than 30 days, already invisible) are deleted on later writes (migration 044): each new
notification removes at most 100 expired rows with `SKIP LOCKED`, so concurrent writers never wait on each other; their
read receipts go with them.

Recipients: new ticket routed to a team → team members; assigned → assignee and requester; status change → requester
(`waiting_user` asks for a reply); reopen or approval rejected → handlers; `pending_approval` → Managers; SLA 80% → handlers and
Managers; SLA breach → handlers, Managers and Admin; device request created → Managers of the same department; approved → IT
(support team) and requester; rejected or handed over → requester; account created/role changed → Admin.
