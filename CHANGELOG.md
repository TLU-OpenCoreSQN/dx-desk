# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[SemVer](https://semver.org/). User-interface labels are quoted in Vietnamese, as they appear in the product.

## [Unreleased]

- API builds now preserve a complete inventory of locked runtime dependency notices in the packaged image,
  with reviewed version/integrity-bound MIT supplements for fontkit/dfa/brotli and the Google Apache notice
  for Brotli's decoder. Missing notices and changed supplements fail the offline build. README translations
  and the editable architecture diagram distinguish headless Tier 1 services, shared H-P-D-I interfaces and
  capabilities in Tier 2, and existing IT/device domain scenarios in Tier 3; current data/GitOps limits and
  public snapshot image links are explicit. No business workflow, release version or existing image tag changes.

- Package the role-scoped AI Agent and Wiki indexer in an application image with a default topic policy;
  configurable topics remain editable through a configuration mount, without mounting application source.
  Added versioned GHCR builds for API, portal, device app and Agent, with exact-main-SHA CI gating, immutable
  version checks, OCI source labels, SBOM and provenance. PRs build/smoke-test without publishing. Manual
  image versions and future version tags do not create GitHub Releases. Existing CI actions are pinned by SHA.
- Reusable frontend images load public OIDC settings at container start. The optional image Compose overlay
  and runner support published versions/full SHA tags while retaining source builds by default, including
  backup/restore configuration. Images ship the team license and existing dependency notices. README and
  installation docs describe build/publication, package visibility and the distribution architecture.

- CI acceptance now checks the complete set of 14 RLS-protected domain tables. Migration 043 adds the
  missing FORCE RLS setting to notifications and per-user read receipts without changing migration 042.
  Real PostgreSQL/PostgREST tests cover notification recipients, departments, expiry and read ownership.
  Browser fixtures include the password-change export and open queue filters before searching; the E2E
  report utility now carries its source license header.

### Changed
- The signed-in home page shows role-scoped work to handle, current-month personal request counts, recent personal
  requests, status notifications and upcoming SLA deadlines. Empty, loading and partial-error states are explicit;
  existing paginated APIs, permissions and SLA rules remain the source of the displayed data. The layout stacks on
  narrow screens and supports both themes; no ticket, device or approval workflow is changed.
- **Thiết bị khác (Other)** device requests now ask for the specific device name (2–120 characters) in the portal
  form, app 2 and the AI assistant. Migration 040 adds `device_requests.device_name`: required when creating an
  `other` request, rejected for other types; older unnamed requests keep working. Lists, approvals and the handover
  PDF show the name.
- Ticket and device request forms opened from **Gửi yêu cầu** keep that sidebar item highlighted, show the
  breadcrumb Trang chủ → Gửi yêu cầu → form, and have a **Về Gửi yêu cầu** link. Pages can declare a flow
  `parent` in their module manifest; it is ignored when the parent's module is disabled.
- Employees no longer see the **Mở ứng dụng cấp phát (tab mới)** button on the device request page, and the
  assistant no longer points them to `/thiet-bi/`: they submit and follow device requests inside the portal
  (**Gửi yêu cầu**, **Phiếu của tôi**). Agents and Managers keep the button under **Danh sách phiếu** → **Thiết bị**,
  as ADR 0004 describes. App 2 itself, its OIDC client and the TN-01 browser check (now opening `/thiet-bi/`
  directly) are unchanged.
- Operational reports add on-demand AI interpretation for Managers: trends, evidence-linked observations and
  improvement suggestions. SQL remains the source of every displayed metric, including completed-week deltas.
  Only aggregates reach the configured chat gateway; no ticket text or employee identities are shared. Provider
  failures leave the SQL/Metabase dashboard usable. Migration 039 exposes a guarded, read-only Manager snapshot.
- Technicians and Managers can access employee CSV import. Technicians cannot provision a higher role;
  current role scope is checked again at confirmation and existing delegated import administrators retain access.
- Staff manage support tickets and device requests with shared All/Support/Device segmented filters. Managers
  use corresponding approval screens with department, self-approval and concurrency checks. Personal requests,
  existing submission links and optional modules remain supported.
- Added a reproducible review dataset with complete VPN lifecycle metrics and device states. The VPN report
  keeps the latest complete scenario after unrelated synthetic imports and displays six measurements without notes.
- #117: the Internet deployment template publishes Metabase over HTTPS for the full profile. Public verification
  checks HSTS/readiness and the signed populated dashboard without logging its URL. Added an idempotent daily-backup
  cron installer for 03:00 Vietnam (UTC/Vietnam system time), preserving unrelated jobs, and an upgrade/acceptance
  guide that keeps the VM's existing secrets, accounts and volumes.
- Role-scoped API agents for technicians and managers can retrieve permitted tickets, histories, attachment metadata,
  device requests, reference data and complete operational aggregates. Confirmed actions support claiming, replies,
  state transitions and manager assignment while retaining RLS, department checks and separation of duties.
  Action IDs prevent duplicate effects; stale versions fail, comments advance revisions, and audit distinguishes AI
  from the delegating user. Added real-database permission tests and opt-in live Claude/browser acceptance.
  Staff can select a Vietnamese execution mode per conversation: always confirm, automatic claims/replies, or
  automatic permitted actions. Modes remain role-bound, signed and revocable; invalid transitions are rejected before proposing.
  Session chat runs are server-owned and survive navigation, F5 and tab closure, including delegated automatic
  actions. Owner-scoped checkpoints restore progress/results; explicit Stop remains available after reopening.
  Returning prioritizes active conversations. Messages have copy/edit-and-resend controls, known screen links use Vietnamese names, and interrupted
  requests can be continued. Delegated modes complete multiple requested actions before the final Vietnamese review,
  with a 60-tool/20-write bound and fresh versions after each write. Durable action journals preserve committed work;
  “làm tiếp” restores the original request and skips completed transitions. Full mode no longer asks for repeated
  confirmation of delegated actions, and newly created staff chats inherit the selected mode. Internal action JSON
  is excluded from conversation memory and rendered answers, including copy/read-aloud of old responses.
  The UI names autonomous mode “Toàn quyền (Full access)”; opening an older confirmation chat no longer resets
  the saved mode for new chats. Delegated commands accept following the discussed plan; read-only requests cannot
  fall back to manual confirmation cards, and old manual previews do not silently execute when modes change.
  Full access now persists an explicit work plan, continues after premature model summaries and displays completed,
  pending and blocked work. Mode preferences are stored per account under RLS (migration 035); new staff chats
  default to Full access; Employee has personal automatic ticket creation or an explicit confirmation option.
  Employee tools cannot grant staff approval/assignment powers. Live category forms require real user input instead
  of placeholder values. Missing input retains the draft and asks a concrete Vietnamese question across turns/F5.
  Textual clarifications survive the plan guard; empty provider replies cannot silently finish a creation request.
  Continued personal creation returns the existing ticket, and answers use verified resource IDs. Repeated requests
  reconcile earlier manual actions.
- #119: Employee can read their own ticket/device details and history, add comments with current-version checks,
  and create pending device requests from chat. Personal Full access plans and executes multiple requested actions,
  retains missing input and never grants approval/assignment rights. Creation/replies are signed, idempotent and
  audited as AI acting for the owner. Migration 037 extends only the action ledger policy and creation audit stamp.
  Browser fixtures now use the public catalogue route after main removed its sidebar item and explicitly select
  confirmation mode when testing confirmation recovery.
- #115: both READMEs include a commented project tree and the reviewed component architecture PNG, with
  the SVG source retained. The diagram follows the reference layout; embedded technology logos have license
  and copyright notices. No UI screenshot gallery or additional product features were added.
- AI assistant supports a separate embeddings endpoint/key from chat, so a gateway that offers only chat can still be
  used while Wiki retrieval (RAG) keeps working; keys are never forwarded between the two endpoints. Qdrant separates
  indexes by endpoint and embedding model and keeps the old collection on upgrade; added key-isolation tests and a
  guide for switching providers.
- AI assistant keeps the DX-Desk identity, uses product rules/knowledge and short answer examples; asks again when data
  is missing and never takes instructions found in Wiki articles or history as rules. Temperature 0, honours
  Retry-After on 429/503 and can be stopped while waiting for a retry. Added answer evaluation for permissions, SLA and
  unknown information; removed the "Các bước xử lý" (processing steps) block, also from old history, while keeping
  Thinking and the references.
- #84 (not compatible with old clients): a reason/message of 5–2000 characters after trimming is now required when
  cancelling along a valid edge, when requesting more information, and when a non-staff requester replies. Staff
  continuing their work are exempt. The API returns 422 for a missing/null or too short reason; the DTO still returns
  400 for empty/too long. PostgREST returns 400/45008. Rejection error 45004 and reopen error 45006 are kept;
  Vietnamese text goes in the JSON `note`, and the `X-Status-Note` header is not decoded from percent-encoding/Base64.
- ADR 0011: local Ollama removed; AI models (assistant chat with tools, ticket triage suggestions, Wiki embeddings) are
  called through a third-party OpenAI-compatible API, Google Gemini by default (`gemini-flash-latest`,
  `gemini-embedding-001`). Configured with `AI_API_BASE_URL`, `AI_API_KEY`, `ASSISTANT_CHAT_MODEL`,
  `ASSISTANT_EMBED_MODEL`; client in `apps/assistant/llm.mjs`.
- Minimal enterprise UI (`docs/archive/de-xuat-thiet-ke-toi-gian-doanh-nghiep.md`, phases 1–3): three-layer tokens
  shared by both apps (`src/styles/tokens.css`, `check-config` checks they are identical), flat surfaces with 1px
  borders, a minimum font size of 12px, radii of 4/6/8px and no more infinitely repeating effects; the device app uses
  Be Vietnam Pro, JetBrains Mono and lucide-react like DX-Desk. The ticket list, agent work queue and approvals use a
  semantic `<table>` with an SLA deadline column; approvals are decided directly in the quick-view panel; the home page
  depends on the role; ticket creation reports missing fields only after pressing Send, with an error summary leading
  to the field to fix; UUIDs and technical keys are no longer shown to users.
- User-facing changes in the enterprise UI: in **Phê duyệt phiếu hỗ trợ** (approvals) a Manager clicks the ticket
  title to open the quick-view panel before **Duyệt phiếu**/**Từ chối phiếu** (approve/reject; previously the buttons
  sat on the ticket card); the approvals page has a search box and an SLA filter that run on the server. The
  **Gửi phiếu hỗ trợ** (send ticket) button is no longer disabled when required fields are missing. The ticket list
  and work queue have two views, **Bảng danh sách** (table) and **Kanban luồng việc** (workflow kanban), with the
  option **Tách làn khẩn cấp** (separate urgent lane); the ticket history can be sorted
  **Cũ nhất trước**/**Mới nhất trước** (oldest/newest first). The claim button is renamed **Nhận xử lý**;
  **Xem chi tiết phiếu** (view ticket) after creation is a link.
- `GET /api/tickets` accepts `q`, `priority`, `sla=breached|at_risk`, `sort=newest|sla_due`; search, filtering and
  "urgent first" now run on the server over all data (previously only within the 25 tickets of the current page), and
  `total` counts after filtering. The ticket list and the agent work queue use these parameters (search, priority,
  status, SLA filter/sort and the "needs attention" counter over the whole queue); changing a filter always returns to
  page 1.
- Dark mode restored for DX-Desk and the device app (**Chế độ tối** button in the header, `aria-pressed`): follows
  the operating system by default, the choice is stored in `dx-desk-theme` (the old format is still read), and
  `public/theme-init.js` sets the `.dark` class before the first paint so there is no white flash. The dark palette in
  `tokens.css` meets WCAG 2.1 AA; primary-coloured text uses `primary-ink` and text on solid status backgrounds uses
  `on-status`. The accent colour/UI style customisation is not restored.

### Removed
- UI customisation: the 10 accent colour presets (#87) and the `clear`/`classic`/`modern` styles; only light/dark mode
  remains and the primary colour is fixed (ADR 0012). Users who picked another accent colour see the default colour
  again; their earlier light/dark choice is kept. `ui-audit` no longer checks presets.
- The `ollama` service, the `ollama-data` volume, the variables `OLLAMA_VERSION`/`OLLAMA_PORT`/`ASSISTANT_OLLAMA_URL`
  and `scripts/benchmark.mjs` (it only measured Ollama).

### Fixed
- W6-06: the Keycloak healthcheck now requires HTTP 200 from `/health/ready`; it used to match the nested
  "Graceful Shutdown" `UP` while Keycloak was still initialising, so `up --wait` continued too early (seen with
  `start` mode as a 503 in the bootstrap). `backup`/`restore` use the public overlay, so restarting the services
  after a backup no longer recreates Keycloak in `start-dev`.
- #114: narrow requests to recall saved IT details use the current conversation without loading Wiki/tools.
  Stopping generation preserves the interrupted answer without a false provider error; the input waits until
  conversation creation/history loading finishes so a draft cannot be lost. Removed the idle Enter hint and
  updated regression tests and browser runners for Thinking and hidden internal processing steps.
- #83 after merging the enterprise UI: queue tabs widened the page on phones again (the #99 fix was lost) and the last
  step of a device request overflowed when a phone was turned sideways; `ui-audit` is back to 0 overflowing pages.
  Components use theme classes again instead of `[var(--color-…)]`; shadows only come from `shadow-raised`/
  `shadow-overlay`, which have their own dark-mode values; `check-config` checks the forbidden styles again on the
  shared `tokens.css`. `DESIGN.md` updated for the new token system, ADR 0012. The `week4-browser` acceptance test
  follows the queue table and quick-view panel and finds tickets by title so it does not depend on tickets left over
  from an earlier run.
- Web: upgraded `react-router-dom` 7.18.4 → 7.18.7 (with `react-router` 7.18.7) to fix GHSA-2rq8-3rm6-2w8f and
  GHSA-qhgm-jj2j-75wj; `npm audit --omit=dev --audit-level=high` in the web CI job no longer blocks `main`.
- Ticket detail page: the status change form (reject, cancel, …) no longer closes by itself when the user opens it
  before the initial effect of the action block has finished; the form resets only when the ticket or status really
  changes. This caused the flaky CI job `build và test ứng dụng (web)` on `main`; a test reproduces this exact order.
- Category-specific fields on the detail page and the queue preview show Vietnamese labels (category label, then the
  fallback label) instead of technical keys such as `client_version`; restored `lib/requestFields.ts`, lost in a merge.
- Assistant: the topic classifier accepts exactly one `{"topic":"..."}` object inside the model's prose or code block;
  ambiguous output still fails closed as before.
- `up`: checks secrets against the effective environment (shell overrides) but no longer writes shell values such as
  `COMPOSE_PROFILES` or CI secrets into `.env`.
- #82: GET on a conversation no longer takes the write lock or updates a turn whose lease expired; it only shows
  "interrupted" and keeps the lock for write paths.
- #79: confirming an already applied conversation proposal again returns the earlier result, even after expiry, without
  creating another ticket/outbox event; cancelling returns 409. The web app resyncs state after a confirmation error,
  including old turns outside the first page, and keeps the proposal if reloading fails.
- #85: hides and blocks new uploads when a ticket is `closed`/`cancelled`, keeps uploads for `resolved` and downloads
  of earlier files according to permissions/scan status. Shows HTTP 409 when the ticket is closed; an upload whose
  metadata was reserved before closing/cancelling can still complete afterwards.
- #83: the web app and the device app use theme tokens instead of `[var(--...)]`; removed gradients, frosted glass,
  sparkle icons and large radii; two shadow levels only; fixed hard-to-read green/red buttons in dark mode; added
  `DESIGN.md` (pending approval), `ui-audit` and style checks in CI.
- #81 (follow-up): the assistant screen stops polling when the pending turn returns 401 or 404.
- W6 evaluation tools moved from Ollama to an OpenAI-compatible API (ADR 0011): option `--ai-base-url` replaces
  `--ollama`, and the key is read only from `AI_API_KEY`.
- #102: backup reports completion only after writers have resumed and APISIX has reloaded its upstreams, so the API no
  longer returns 502 because the gateway kept an old IP. Resume errors are logged separately, the completed archive is
  kept and an error code is returned instead of an early OK.
- #100: `up` stops n8n before import/publish so activated workflows are reloaded; `n8n-reload` and the restart
  acceptance test no longer start dependencies again. The OTP acceptance test refreshes the admin token, records the
  clean-up state of test accounts and reports the HTTP code when the upstream does not return JSON.
- #99: queue tabs with counters no longer widen the page on phones; the tab strip keeps its own scroll area and
  accessible names for screen readers, checked after the counters have loaded.
- #98: migration 029 adds hints/placeholders to category fields on new installs and upgrades while keeping values an
  enterprise has customised; checks that applying the configuration a first and second time does not replace sample
  data.
- #78: chat results are saved with an internal service signature bound to the owner/turn, still under RLS; an access
  token that expires during an answer no longer loses the result or locks the conversation.
- #81: the assistant screen retries loading a pending turn after network errors with increasing back-off; it re-enables
  the input when the turn completes and cancels requests/timers when leaving the page.
- #80: long conversations keep answering when the summary fails or is empty, using the most recent context window;
  the history and the previous checkpoint are kept for recovery on the next turn, and overly long summaries are
  truncated instead of locking the conversation.
- W7-01 (#89): backup and restore can no longer run at the same time, and backups with the same name are not deleted;
  writers are paused so databases and files are consistent; the restore plan and archive are checked before any data
  is deleted, and the run stops when an SQL role fails.
- #74: the assistant no longer mistakes how-to questions or requests to postpone creating a ticket/task for proposals
  to write data.
- Ticket list: the sticky table header no longer covers the newest ticket.
- #86: `up` resets the Mattermost password of an existing demo user when it does not match `MATTERMOST_DEMO_PASSWORD`
  (previously only newly created users got the `.env` password); `week4-stack` checks that `agent.1` can sign in.
- #87: accent colour presets meet WCAG 2.1 AA in both light and dark mode: orange/yellow/green/brown primary buttons are
  darker so white text reaches ≥ 4.5:1, each preset has its own accent text colour (previously text on a tinted
  background kept the default blue), and hover in dark mode gets darker instead of lighter.

### Added
- W6-06 (ADR 0010): `DXDESK_DEPLOYMENT=public` is no longer blocked. `dxdesk.mjs up` adds the
  `compose-public.yml` overlay (Keycloak `start` behind an HTTPS proxy, admin console on loopback only), imports the
  public realm (no demo accounts, password grant off) and creates three test accounts, one per role, with random
  passwords in `.local/tai-khoan-thu.csv`. Bootstrap scripts call the Keycloak Admin API through `127.0.0.1` in
  public mode. New `DXDESK_PUBLIC_URL`, Caddy template `infra/proxy/Caddyfile.example`, APISIX `real-ip` for
  per-client rate limiting behind the proxy, and `verify` runs `scripts/public-smoke.mjs` in public mode.
- #90 (hardening, not yet accepted on APISIX/a real server): security headers at the gateway with a report-only CSP;
  minimal PostgREST errors (`details`/`hint` removed, so clients reading these two fields no longer receive them);
  automatic checks of loopback ports and pinned images; a tool to create a public realm and an HTTPS reverse proxy
  template.
- #90 (secret preflight): `DXDESK_DEPLOYMENT=local|public`, secret/URL checks with shell variables taking precedence,
  run before any bootstrap/Docker write in `up`; tests for the guard and an isolated runner. Public is still blocked
  even with valid secrets because the localDemo bootstrap is not public-safe; Internet hardening awaits a team
  decision. Passwords in existing volumes are not rotated automatically. CI runs these tests too.
- W7-03/04 (#91, #92): role-based user guide with demo screenshots, operations and architecture documents; a
  sequential regression runner that records SHA/host/results and filters secrets; CI fresh installs of
  `full`/`demo-light`, checks reopening tickets and the Wiki; acceptance test of CSV import into Keycloak with
  single-use users. v1.0.0 not tagged yet.
- #88: the requester can report "Chưa khắc phục được" (not fixed yet) within 7 days of the latest resolution, with a
  reason of 5–2000 characters; the assigned agent and SLA are kept, timeline/outbox entries are written, and the rule
  is enforced in both the API and PostgreSQL through migration 028.
- #97: an orientation layer for the AI assistant with 6 IT topics, configuration/examples and an independent
  evaluation set; contextual follow-up questions and controlled out-of-scope answers.
- #97: Vietnamese voice input and read-aloud of answers with pause/resume, keeping the prompt when switching modes;
  the waiting state shows Thinking and can be stopped from the preparation step.
- W7-01: `node scripts/dxdesk.mjs backup` / `restore <directory> --xac-nhan` (`make backup`, `make restore`) back up
  the DX-Desk, Keycloak, n8n, Mattermost, Wiki.js and Metabase databases together with PostgreSQL roles and the
  SeaweedFS volume; SHA-256 manifest, free-space check before writing, keeps `BACKUP_KEEP` copies (default 7) in
  `BACKUP_DIR`, log file `backup.log`. Runbook, cron/Task Scheduler schedule and restore limits in `docs/cai-dat.md`;
  tests in `tests/backup.test.mjs`.
- #74: the AI assistant stores conversations per user in PostgreSQL; create, rename, delete and continue chatting
  after reloading the page. Context is kept across turns with summary memory, history pagination, stopping a
  response in progress and Markdown rendering. Proposals to create tickets/tasks still require confirmation and are
  saved with the conversation.
- W6-15: `scripts/import-nhan-vien.mjs` (command `node scripts/dxdesk.mjs import-nhan-vien`,
  `make import-nhan-vien`) imports employees from CSV into Keycloak — dry run by default; `--thuc-hien` creates users
  with a random temporary password that must be changed on first sign-in, assigns realm roles and adds Agents/Managers
  to groups through `POST /api/system/roster`; re-running creates no duplicates and errors are reported per line.
  Sample file `config/doanh-nghiep/nhan-vien.mau.csv`, 50 synthetic employees in `nhan-vien.gia-lap-50.csv`, tests in
  `tests/import-nhan-vien.test.mjs`.

## [0.5.0] - 2026-11-17

### Added
- W5-08: Wiki.js 2.5.315 in the `full`/`demo-light` profiles, signing in with Keycloak (client `wikijs`, OIDC, groups by
  role), configured automatically by `scripts/setup-wiki.mjs`; 6 knowledge articles under CC BY 4.0 and an index home
  page (`docs/wiki/home.md`, avoiding the "Welcome to your wiki" screen at `/`) in `docs/wiki/`.
- W5-08: migration 012 — knowledge articles, category → article mapping, "Đã tự xử lý được" (solved it myself)
  records (RLS: only the owner can read) and the view `reporting.self_service_weekly` for Metabase; endpoints
  `GET /api/categories/:id/articles`, `POST /api/self-service`; the ticket form suggests articles by category.
- W5-10: migration 017 — `ticket_events.actor_type` also accepts `ai`; view `reporting.automation_weekly` (weekly
  processing steps by human/system/AI, share of manual actions) granted to `reporting_reader`; the Metabase dashboard
  gets the card "Bước xử lý theo tác nhân theo tuần (H-P-D-I)" (processing steps by actor per week).
- W5-02: migration 018 + policy 003 — device request approval flow `pending → approved → preparing → handed_over`
  (or `rejected`) through the RPC `transition_device_request`; the direct manager is a Manager of the same department
  (Keycloak attribute `department` in the JWT, `scripts/setup-directory.mjs`); RLS by requester / department / IT;
  history in `device_request_events`; outbox + n8n workflow `device-request` notify Mattermost with IDs only.
- W5-01: app 2 "Xin cấp thiết bị" (Device request, `apps/device-request`, React) at `/thiet-bi/` — request form,
  manager approval screen, IT queue, history; calls PostgREST through APISIX with the user's token, Keycloak client
  `dxdesk-device` (PKCE), shares the session with DX-Desk; removed the experimental `appsmith` client.
- W5-03: migration 019 — PDF device handover record (PDFKit, embedded Noto Sans font) generated at handover, stored in
  SeaweedFS, downloaded through a 120-second signed URL via `POST /api/device-requests/:id/handover-url`; button
  "Tải biên bản (PDF)" (download record) in app 2.
- W5-04: real JSON-LD/DCAT from the Service Desk API at `/ld/catalog`, `/ld/services/{code}`,
  `/ld/request-types/{code}`, `/ld/device-types/{code}` (public, `GET`/`HEAD` only, `application/ld+json`);
  migration 020 adds the reference tables `private.device_types`, `private.linked_datasets` and two
  `SECURITY DEFINER` functions granted only to `api_login`; APISIX route `linked-data` with rate limiting. Static
  samples remain only as a fallback without a stack.
- W5-04 tests: unit tests use `jsonld` (BSD-3-Clause, devDependency) to `expand()` resources, integration with a real
  PostgreSQL, and `gateway-test.mjs` checks that `/ld/catalog` needs no token and is rate limited.
- Tests: W5-08 integration (API + real PostgREST), `tests/setup-wiki.test.mjs`, stack acceptance
  `tools/testing/week5-wiki.mjs`.
- W5-05/06/07 (#38): synthetic data generator for 6–8 weeks with a VPN scenario and self-checking KPIs (CC0-1.0 data,
  migration 013); Metabase OSS v0.64.3 in the `full` profile with a signed embedded Manager dashboard at `/bao-cao`;
  public data catalogue page showing JSON-LD and DCAT; acceptance test `tools/testing/week5-metabase.mjs`.

### Changed
- Web UI: the detail and create-ticket pages are split into child components sharing `Button`/`FormField`; added
  `Toast`, `Modal`, `Skeleton`; pages load lazily (skeleton in the content area, and a "Không thể tải trang" (cannot
  load page) screen when an old chunk no longer exists after an update).
- The create-ticket page saves a draft in the browser per user (saved when leaving the page, cleared when the ticket is
  sent or the user signs out); the ticket list syncs keyword, filters and page number with the URL.
- App 2 "Xin cấp thiết bị": UI aligned with DX-Desk, a light/dark toggle sharing the same setting, and a numbered
  progress bar.
- Dark mode: status text colours in app 2 and tint/accent border colours in the web app follow the background for
  sufficient contrast.
- W5-11 (#39): 6 Wiki.js knowledge articles and documents aligned with an enterprise setting (the LMS article became
  "Phần mềm nghiệp vụ nội bộ", internal business software), migration 016.

### Documentation (week 5)
- QĐ-7: ADR 0010 decided on 12 Nov where the Internet version runs — a rented 4 vCPU/8 GB VPS with Cloudflare Tunnel as
  fallback; the domain name is chosen after renting the VPS.
- W4-10 cancelled (12 Nov): DX-Desk serves enterprises only, so the university IT centre is not surveyed. The survey
  document became `docs/tham-so-du-lieu-gia-lap.md`, keeping the team's assumed parameters.
- `THIRD-PARTY-NOTICES.md`: Wiki.js, Mattermost Team Edition and Metabase OSS moved from the PoC section to product
  components.
- ADR 0008, `cai-dat.md`, `tai-nguyen.md`, the API contract/OpenAPI and demo scene 1 updated for W5-08.
- W5-09: week 5 demo script, scenes 1–3 with app 2 (`docs/archive/demo-tuan-5.md`): SSO into `/thiet-bi/`, request → approval →
  handover with a PDF record, the `/bao-cao` report and the `/du-lieu` catalogue.
- W5-09: memory measured again three times with app 2 (`demo-light` 3.22 GiB, `full` 4.60 GiB peak, app 2 ~20 MiB) in
  `tai-nguyen.md`; ADR 0010 estimates updated.

### Documentation
- W4-09: memory per service for the `demo-light` and `full` profiles on a 16 GB development machine (provisional
  figures), input to TN-05 round 2 (`docs/tai-nguyen.md`).
- W4-04: ADR 0008 records that Mattermost Team Edition 12.0.1 ran in CI and the image license check result; week 4 demo
  script (`docs/archive/demo-tuan-4.md`).
- W4-10: the team's assumed parameters for the data generator (now in `docs/tham-so-du-lieu-gia-lap.md`).

## [0.1.0] - 2026-11-02

### Added
- W2-06: seven business tables, reference data, shared RLS, ticket creation audit, migration ledger/checksums.
- W2-07: NestJS/TypeScript API, Keycloak JWT/JWKS, transaction claims and TN-02 tests on a real PostgreSQL/PostgREST.
- W2-08: React/Vite/Tailwind web app, OIDC PKCE, request list/create/detail and a minimal device request page.
- APISIX routes for web/API, audience mapper, application Dockerfiles and Windows operation commands through Node.
- Stack acceptance script, n8n restart check and the TN-05 Ollama memory/speed measurement tool.
- ADR 0002–0006, OpenAPI, data/installation/demo documents and the week 2 plan with checklists.
- Real CI build/test for API/web, the TN-02 job and stack acceptance. CI results must be produced on GitHub after
  pushing.
- W3-01/02/09: 8-state ticket state machine with `PATCH /api/tickets/:id/status`, poka-yoke rules (Critical for
  Managers only, access to pending_approval, required fields by category, resolution note) in both API and database;
  RLS/state machine tests in CI.
- W3-03: `sla_due_at` stored at creation, time waiting for the user accumulated, reopen keeps the original deadline.
- W3-04/05: create-ticket form with dynamic fields by category and attachments; detail screen with a timeline, the
  resolution and status buttons by role.
- W3-06: attachments are scanned by ClamAV before being stored in SeaweedFS, downloaded through HMAC-signed URLs valid
  for 120 seconds (ADR 0007, 0009); migrations 004, 006, 007.
- W3-07: APISIX verifies RS256 JWT/issuer/audience with the public key synced from Keycloak, rate limits for `/api` and
  `/rest`; optional OTP realm.
- W3-08: TN-04 PoC for Wiki.js, Mattermost Team Edition and Metabase OSS (ADR 0008), with its own runtime CI job.
- 12 CI jobs, including real stack acceptance with browser OTP, EICAR and a second start with `make up`.
- W4: durable event outbox with leases, up to 8 attempts before quarantine, replay with `scripts/replay-outbox.mjs`;
  n8n workflows `ticket-events`/`ticket-sla` (#12).
- W4: automatic routing by team, roster synced from Keycloak, Agents claim tickets with `POST /tickets/:id/claim`,
  `expected_version` prevents lost updates; migrations 008–011 (#12).
- W4: SLA reminder at 80% and `sla_breached` marking, notifications in the support team's private Mattermost channel
  (#12).
- W4: Agent work queue `/work-queue` and Manager approval queue `/approvals`; service endpoints `/system/*` use the
  `dxdesk-automation` client and a dedicated guard (#12).
- W4: synthetic data seed `scripts/seed-synthetic.mjs` (dry run by default) and resource measurement
  `scripts/benchmark-stack.mjs`; tests `week4-stack`/`week4-browser` (#12).
- New web UI: header/sidebar, ticket list and detail pages, customisable light/dark theme.

### Fixed
- After review: protected the initial state, dynamic fields, SLA and resolution on both API and PostgREST; every
  resolve note is kept and shown on the detail page.
- Fixed the Filer listener, upload intent written before PUT and compensating DELETE on errors; real ClamAV/SeaweedFS
  acceptance added to the stack test.
- Shared runner for Make/Node, fixed the OTP mount and native SSO test data.
- Patched body-parser/multer through lockfile overrides; production audit added to CI. See docs/archive/sec-dev-fixes.md.
- JWKS fetched before PostgREST starts; role/database information quoted with psql variables.
- issuer/exp checked in the PostgREST pre-request to match the API.
- APISIX restarted after every `up` so the gateway does not keep the old IP of the api container (CI flake #10).
- Client 4xx error codes are kept instead of returning 500, and oversized files are blocked at both the gateway and
  the API (#12).
- The gateway exposes only the PoC hello webhook; business webhooks are called only inside the Compose network and
  check a secret (#12).
- Theme, responsive layout and accessible controls (aria) in the web app (#12).
- Browser smoke test matched to the new UI: dynamic fields by category, submit button, device type selection (#13).

### Initial platform
- Repository skeleton: Apache-2.0 license, REUSE, README, CONTRIBUTING, Issue and pull request templates.
- Tier 1 Docker Compose: Keycloak, APISIX (standalone), PostgreSQL, PostgREST, SeaweedFS, ClamAV, n8n; `Makefile` with
  `make up`, `down`, `reset`.
- Keycloak realm `dxdesk` with the three roles Employee/Agent/Manager, sample users and three clients.
- Sample n8n workflow imported automatically at start-up.
- GitHub Actions: `reuse lint` and Docker Compose checks.
- `scripts/check-apisix.sh` and the CI job `kiểm tra apisix.yaml`: loads `apisix.yaml` with the APISIX image and fails
  on a missing `#END`, syntax errors, route schema errors or routes that are not loaded.
- ADR 0001 (APISIX standalone).

[Unreleased]: https://github.com/TLU-OpenCoreSQN/dx-desk/compare/v0.5.0...HEAD
[0.5.0]: https://github.com/TLU-OpenCoreSQN/dx-desk/compare/v0.1.0...v0.5.0
[0.1.0]: https://github.com/TLU-OpenCoreSQN/dx-desk/releases/tag/v0.1.0
