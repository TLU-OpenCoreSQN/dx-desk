# Changelog

Versions follow [SemVer](https://semver.org/). This log describes shipped behaviour; detailed changes are
available in the linked source comparison. User-facing labels remain in Vietnamese.

## [Unreleased]

No changes recorded after v1.0.0.

## [1.0.0] - 2026-12-06

### Added

- Role-scoped AI Agent for support staff and managers, plus personal ticket/device tools for employees.
  Multi-step plans use current permissions, row versions, idempotent action records and auditable human
  delegation. Full access remains confined to the signed-in role; it grants no infrastructure access.
- Durable conversations and background turns that survive navigation, reload and tab closure; follow-up
  context, missing-input drafts, copy/edit-and-resend, stop/continue and Vietnamese execution modes.
- Topic-guided Wiki RAG, separate chat/embedding endpoints and keys, voice input/read-aloud and provider
  retry/error handling. Business-data tools can work independently of the Wiki embedding provider.
- On-demand AI analysis of operational aggregates for managers. SQL computes metrics and week comparisons;
  the model provides interpretation and suggestions, not authoritative arithmetic.
- Role-based home dashboard, personal request summaries, notifications and upcoming SLA work; common
  support/device list and approval filters; delegated employee CSV import with role limits.
- Cross-service backup/restore with a SHA-256 manifest and retention; public-deployment templates, HTTPS
  proxy settings, secret/URL preflight and daily-backup scheduling.
- Packaged API, portal, device app and Agent/Wiki-index images. Version/SHA tags, exact-main-SHA CI gate,
  SBOM/provenance and immutable-version checks support GHCR delivery. Frontend OIDC settings are loaded
  at container start without putting secrets in the browser.

### Changed

- Shared enterprise configuration covers modules, forms/categories, teams, routing, SLA and assistant
  topics. Existing supported settings can change without editing platform code; new domains may need code.
- Ticket filtering, search, urgency and SLA sorting run on the server over the complete readable set.
- Device requests support a required name for the Other device type; handover PDFs retain Vietnamese
  Noto Sans fonts and names. Employees submit/follow requests inside the portal.
- Requester reopen is limited to seven days after resolution and preserves the original assignee/SLA.
  Cancellation, requests for information and requester replies require trimmed reasons of 5–2000 characters.
- Portal and device app share an accessible light/dark design system, table/Kanban views, responsive
  layouts and clearer form/action states. Home-page changes preserve existing workflow rules.
- Project/API/OpenAPI versions are 1.0.0. README translations, repository tree and editable architecture
  distinguish headless Tier 1, shared H-P-D-I Tier 2 capabilities and existing Tier 3 domain scenarios.

### Fixed and secured

- Confirmation recovery, repeated-action reconciliation, stale-version protection, continued plans and
  missing-input context; model summaries cannot replace the API's verified action results.
- Internal tool/action JSON is excluded from displayed answers and conversation memory. Known application
  links use human-readable Vietnamese labels; knowledge/history cannot grant tool permissions.
- Row-level-security coverage includes notifications/read receipts and the complete domain-table set.
  Employees retain owner scope; department/assignment/self-approval restrictions remain enforced.
- Closed/cancelled tickets reject new attachments while valid downloads preserve permissions and scan
  checks. Health/readiness, public-mode backup behaviour and runtime configuration validation were hardened.
- Runtime dependency security updates and regression checks cover gateway JWT/rate/body limits,
  database state transitions, attachment scanning, browser flows and clean installation of both profiles.

### Licensing and distribution

- API builds generate notices for locked runtime packages, including reviewed MIT supplements for
  fontkit/dfa/brotli and the original Google Apache notice for Brotli's decoder.
- Adobe Core14 metrics retain APAFML permission and original copyrights; the full permission accompanies
  the AFMs in the API image and notice inventory. PDFKit code remains MIT; visible fonts remain OFL-1.1.
- GPL v2 COPYING was extracted from main/daily/bytecode signature archives and recorded with verification
  and hashes. ClamAV signature data is downloaded upstream, not bundled into the team's source/images.
- Source distribution is a .tar.gz archive with SHA-256, release notes and machine-readable evidence.
  Existing releases/tags remain intact. Local .env, keys, model weights, chats and runtime data are excluded.

### Upgrade and scope

- Back up databases/files and preserve the deployment's private .env before upgrading from v0.5.0.
  Use the matching v1.0.0 checkout and image tag 1.0.0. The runner applies pending immutable migrations;
  rolling images back does not reverse database migrations. Recheck custom clients for required reasons.
- n8n remains a separate fair-code workflow runtime with its own disclosed license. Model APIs are
  external services requiring network access, credentials and quota; inference configuration is not
  model-weight training. Computer use is not implemented.
- Reporting currently uses PostgreSQL views. A separate historical lakehouse, OT/digital-twin ingestion,
  full lineage platform, automatic GitOps reconciliation and multi-host HA are outside this release.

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

[Unreleased]: https://github.com/TLU-OpenCoreSQN/dx-desk/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/TLU-OpenCoreSQN/dx-desk/compare/v0.5.0...v1.0.0
[0.5.0]: https://github.com/TLU-OpenCoreSQN/dx-desk/compare/v0.1.0...v0.5.0
[0.1.0]: https://github.com/TLU-OpenCoreSQN/dx-desk/releases/tag/v0.1.0
