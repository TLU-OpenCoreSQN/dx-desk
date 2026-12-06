# Changelog

This file records notable DX-Desk changes by release. Entries follow
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and version numbers use
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-06

Role-scoped AI Agents, shared service workflows and operational reporting for the DX-OS Open-Core platform.

### Added

- Role-scoped API Agents for staff and personal ticket/device tools for employees, with multi-step plans,
  missing-input requests and selectable confirmation or Full access within the signed-in role.
- Persistent conversations, saved context, rename/delete, copy/edit-and-resend, stop/continue and background
  turns that survive navigation, reload and tab closure.
- Wiki-based retrieval with Qdrant, configurable chat/embedding connections, voice input and read-aloud.
- AI interpretation of operational reports using SQL-calculated metrics and week comparisons.
- Role-based home dashboard, personal request summaries, notifications and upcoming SLA work.
- Application Admin permissions, employee-directory administration and delegated employee CSV import.
- Cross-service backup/restore with a SHA-256 manifest, retention and daily-backup scheduling.
- Public-deployment templates, HTTPS proxy configuration and secret/URL preflight checks.
- Four application images for the API, portal, device app and Agent/Wiki indexer, published to GHCR with
  version/SHA tags, SBOM, provenance and an exact-source CI gate.
- Locked runtime dependency notices, MIT supplements for fontkit/dfa/brotli and the original Google Apache
  notice for Brotli's decoder in API distribution.
- Adobe Core14 AFM permission alongside the metrics and in the API notice inventory. PDFKit code remains
  MIT; the embedded Noto Sans fonts retain OFL-1.1.
- Embedded GPL v2 COPYING, version/hash evidence and verification of the inspected ClamAV signature archives.
  Signature databases are downloaded upstream, not bundled into the team's source/application images.

### Changed

- Shared enterprise configuration covers modules, categories/forms, teams, routing, SLA and assistant topics.
- Ticket search, filtering, urgency and SLA sorting run on the server over the complete readable set.
- Support/device lists and approval filters share consistent interfaces, table/Kanban views and responsive
  light/dark layouts.
- Other device requests require a device name; handover PDFs retain Vietnamese fonts and names.
- Frontend OIDC settings are loaded at container startup, allowing one image to support different origins.
- Application manifests, API health and OpenAPI versions are aligned to 1.0.0.

### Fixed

- Multi-step Agent continuation, missing-input context, confirmation recovery and repeated-action reconciliation.
- Stale-resource handling and action summaries: verified API results remain authoritative.
- Internal tool/result JSON is excluded from displayed answers and conversation memory; application links
  use readable screen names.
- Closed/cancelled tickets reject new attachments while permitted downloads retain authorization and scan checks.
- Health/readiness checks, public-mode backup handling and runtime configuration validation.

### Security

- Extended RLS coverage to notifications/read receipts and the complete domain-table set.
- Enforced owner, department, assignment, self-approval and workflow restrictions on delegated Agent actions.
- Updated runtime dependencies and regression checks for gateway JWT/rate/body limits, state transitions,
  file scanning, browser flows and clean installation of both deployment profiles.

### Removed

- The local Ollama service and model-download step from the full Compose profile. Inference uses configurable
  external model APIs.

### Breaking Changes

- Requesters can reopen a resolved ticket only within seven days of its latest resolution. Reopening keeps
  the original assignee, team and SLA deadline; staff retain their existing processing permissions.
- Cancellation, requests for information and requester replies require a trimmed reason of 5–2,000 characters.
  Custom clients must satisfy the current validation rules.

### Migration Guide

1. Back up databases/files and preserve the deployment's private `.env` before upgrading from v0.5.0.
2. Check out `v1.0.0` and merge required configuration from `.env.example` without committing real secrets.
3. Build from source, or set `DXDESK_IMAGE_TAG=1.0.0` for the matching published images, then run
   `node scripts/dxdesk.mjs up`. The runner applies pending immutable migrations.
4. Review the API validation changes above. Configure supported chat/embedding endpoints and recreate the
   relevant containers as described in the [installation guide](docs/cai-dat.md#13-ai-assistant-full-profile).

Rolling back an image does not reverse database migrations. Changing `.env` does not rotate credentials
already stored in existing volumes.

### Documentation

- English/Vietnamese READMEs with project structure, editable architecture, source-build instructions and
  public package links.
- Updated API/OpenAPI, operations, user and license guides.
- Versioned source `.tar.gz`, SHA256SUMS, release notes, checklist and verification evidence on the
  [v1.0.0 release page](https://github.com/TLU-OpenCoreSQN/dx-desk/releases/tag/v1.0.0).

### Known Limitations

- Chat/embedding require external service credentials, network access and quota; topic configuration/RAG
  does not train model weights. Computer use is not implemented.
- Saved work can be continued after a worker-process interruption; jobs are not automatically resumed by a
  distributed queue. Full access remains confined to the user's business permissions.
- Reporting uses PostgreSQL views. Historical lakehouse, OT/digital-twin ingestion, complete lineage,
  automatic GitOps reconciliation and multi-host HA are outside this release.
- n8n retains its separate fair-code license; external providers and other dependencies retain their own terms.

## [0.5.0] - 2026-11-17

Knowledge self-service, device-request approval/handover and operational dashboards.

### Added

- Wiki.js 2.5.315 with Keycloak SSO, six CC-BY-4.0 knowledge articles, a home index and automatic setup.
- Category-based article suggestions, owner-scoped self-service records and weekly self-service reporting.
- Weekly automation metrics distinguishing human, system and AI processing steps.
- A second React application at `/thiet-bi/`, sharing the Keycloak session and calling PostgREST through APISIX.
- Device request approval, preparation and handover, with department/requester/IT permissions, event history
  and outbox notifications containing IDs only.
- PDF handover records with embedded Noto Sans, stored in SeaweedFS and downloaded through short-lived signed URLs.
- Public JSON-LD/DCAT catalogue and service/request/device reference resources at `/ld/*`, with read-only
  gateway routes and rate limits.
- A 6–8-week synthetic data generator with a VPN scenario, KPI self-checks and a CC0-1.0 data declaration.
- Metabase OSS v0.64.3 in the full profile, with a signed embedded Manager dashboard at `/bao-cao`.
- Integration and stack checks for Wiki, device workflows, linked data and Metabase reporting.

### Changed

- Reusable web components, lazy-loaded pages, skeleton states and recovery when an outdated application chunk
  is unavailable after deployment.
- Per-user ticket drafts and URL-synchronized search/filter/page settings.
- Consistent device-app styling, a shared light/dark preference and a numbered request-progress indicator.
- Knowledge articles and sample-data assumptions aligned with an enterprise support scenario.

### Fixed

- Default Wiki entry page replaced with the knowledge index.
- Dark-mode status text and accent/border colors adjusted for readable contrast.

### Removed

- The experimental Appsmith identity client; the device application uses its own Keycloak PKCE client.

### Documentation

- Updated API, setup, architecture decisions and third-party notices for Wiki, collaboration and BI services.
- Device/knowledge/reporting demo instructions and synthetic-data assumptions.
- Historical container-memory measurements with the device application: peaks of 3.22 GiB for demo-light
  and 4.60 GiB for full, measured on the development machine.

## [0.1.0] - 2026-11-02

Initial platform, ticket processing and workflow automation.

### Added

- Apache-2.0 project source, REUSE declarations, contribution guidelines, issue/PR templates and architecture decisions.
- Docker Compose services for Keycloak, APISIX, PostgreSQL/PostgREST, SeaweedFS, ClamAV and n8n.
- Keycloak realm with Employee, Agent and Manager roles, sample users and OIDC clients.
- NestJS/TypeScript API, React/Vite/Tailwind portal, PKCE sign-in and ticket list/create/detail screens.
- Business schema/reference data, PostgreSQL RLS, transaction-local claims and checksummed migrations.
- Ticket state machine, required category fields, role-based controls, resolution history and SLA tracking.
- ClamAV-scanned attachments in SeaweedFS with HMAC-signed download URLs valid for 120 seconds.
- Durable event outbox with leases, retries, quarantine and replay; team routing, version-aware ticket claims,
  SLA reminders and private Mattermost notifications through n8n workflows.
- Agent work queue, Manager approval queue and protected service-automation endpoints.
- Synthetic-data and resource-measurement tools, configurable light/dark UI and responsive ticket pages.
- Shared Node/Make operations runner and CI for builds, RLS/state-machine integration, real-stack/browser OTP,
  malware scanning, second-start persistence and runtime proofs of concept.

### Fixed

- Initial ticket state, category fields, SLA and resolution integrity enforced through both API and PostgREST.
- Filer listener, upload intent tracking and compensating deletion after failed uploads.
- OTP mounts, native SSO test data and browser checks for dynamic fields/device selection.
- APISIX upstream refresh after `up`, avoiding stale API container addresses.
- Client 4xx responses preserved; oversized uploads blocked at both gateway and API.
- Theme, responsive layout and accessible interface controls.

### Security

- JWT signature/issuer/audience/expiry checks at the gateway and API; restricted database roles and safe SQL quoting.
- JWKS synchronized before PostgREST startup, with matching issuer/expiry validation in its pre-request checks.
- body-parser/multer dependency patches and production dependency audit in CI.
- Business webhooks restricted to the Compose network and a shared secret; only the sample hello webhook is public.

[1.0.0]: https://github.com/TLU-OpenCoreSQN/dx-desk/compare/v0.5.0...v1.0.0
[0.5.0]: https://github.com/TLU-OpenCoreSQN/dx-desk/compare/v0.1.0...v0.5.0
[0.1.0]: https://github.com/TLU-OpenCoreSQN/dx-desk/releases/tag/v0.1.0
