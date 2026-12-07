# DX-Desk

**English** | [Tiếng Việt](README.vi.md)

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
[![REUSE compliant](https://img.shields.io/badge/REUSE-compliant-green.svg)](https://reuse.software/)
[![CI](https://github.com/TLU-OpenCoreSQN/dx-desk/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/TLU-OpenCoreSQN/dx-desk/actions/workflows/ci.yml)

DX-Desk is an internal IT service desk that receives, routes and automates IT requests. It is built on a
DX-OS Open-Core platform and follows the H-P-D-I model (Human, Process, Data, Intelligence).

> **Version: 1.0.0.** Source, checksums, release notes and verification evidence are published on the
> [v1.0.0 release page](https://github.com/TLU-OpenCoreSQN/dx-desk/releases/tag/v1.0.0).
> See the [CHANGELOG](CHANGELOG.md), [release checklist](docs/phat-hanh-v1.0.0.md) and documented implementation limits below.

> **Live trial:** <https://desk.nvquyen.id.vn>, the internet deployment described in
> [ADR 0010](docs/adr/0010-noi-chay-ban-internet.md). The demo accounts in this README do not exist there; trial
> accounts are issued separately by the team. The trial may lag behind `main`: its running version is shown at
> [`/api/health`](https://desk.nvquyen.id.vn/api/health).

## Table of contents

1. [Overview](#1-overview)
2. [Features](#2-features)
3. [Architecture](#3-architecture)
   1. [The three DX-OS layers](#31-the-three-dx-os-layers)
   2. [Tier 1 services](#32-tier-1-services)
   3. [Tech stack](#33-tech-stack)
4. [Requirements](#4-requirements)
5. [Getting started](#5-getting-started)
   1. [Linux, macOS or WSL2](#51-linux-macos-or-wsl2)
   2. [Windows PowerShell](#52-windows-powershell)
   3. [Profiles and settings](#53-profiles-and-settings)
   4. [Everyday commands](#54-everyday-commands)
6. [Using DX-Desk](#6-using-dx-desk)
   1. [Web addresses](#61-web-addresses)
   2. [Demo accounts](#62-demo-accounts)
   3. [Quick checks](#63-quick-checks)
7. [Testing](#7-testing)
   1. [Unit and integration tests](#71-unit-and-integration-tests)
   2. [Automation and queues](#72-automation-and-queues)
   3. [Auto test and manual test results](#73-auto-test-and-manual-test-results)
8. [Project Structure](#8-project-structure)
9. [Documentation](#9-documentation)
10. [License and copyright](#10-license-and-copyright)
11. [Contributing](#11-contributing)
12. [Authors](#12-authors)
13. [Contact](#13-contact)

## 1. Overview

Employees report IT problems or ask for devices in one place. Agents pick up, route and resolve tickets
with SLA tracking. Managers approve sensitive work and follow operations through dashboards. Workflow
automation and an AI assistant take over repetitive steps, while every decision stays under role-based
access control enforced inside the database.

The project uses a headless shared platform (Tier 1), shared H-P-D-I capabilities and interfaces (Tier 2),
and IT/device domain scenarios (Tier 3). Core services expose APIs/protocols. Portal and device application
requests enter through the API gateway; technical administration consoles are separate from end-user work.

## 2. Features

| Axis | What DX-Desk provides |
|---|---|
| **H — Human** | Single sign-on with Keycloak and optional OTP; Employee, Agent, Manager and Admin roles; self-service knowledge base (Wiki.js); private support channel in Mattermost; voice input and read-aloud in the AI assistant |
| **P — Process** | Ticket state machine enforced in both the API and PostgreSQL; SLA timers, reminders and pause; auto-routing (for example VPN issues); manager approval queue; device request flow (request → manager approval → IT preparation → handover with a PDF record); outbox with retry to n8n workflows |
| **D — Data** | PostgreSQL row-level security for every request; malware-scanned attachments stored in SeaweedFS with short-lived signed download URLs; Metabase dashboards for managers; public reference data as JSON-LD/DCAT at `/ld/*`; synthetic data generator |
| **I — Intelligence** | AI assistant with retrieval over Wiki articles (Qdrant), saved conversations, ticket triage suggestions; role-scoped API Agent with multi-step work, follow-up context and background jobs; three execution modes, including Full access within the signed-in role |

Enterprise-specific settings (modules, categories, workflows, assistant topics) live in versioned
configuration under `config/doanh-nghiep`. Existing settings can be adapted without changing the platform;
new domain behaviour may still require application code.

## 3. Architecture

![DX-Desk Architecture](./docs/images/architecture.png)

The diagram shows logical responsibilities, not three separate deployments. For the image build and
deployment flow, see [container images](docs/container-images.md). The SVG source remains editable in
diagrams.net: [architecture.svg](docs/images/architecture.svg).

### 3.1 The three DX-OS layers

| Layer | Responsibility | Components in this repository |
|---|---|---|
| Tier 1 — headless core services | Identity, gateway, structured/unstructured data, scanning and workflow execution | Keycloak, APISIX, PostgreSQL/PostgREST, SeaweedFS, ClamAV, n8n and Qdrant; services expose APIs/protocols, with technical administration separate from end-user work |
| Tier 2 — shared H-P-D-I capabilities and user experience | Workspace, knowledge, collaboration, shared process APIs, SQL/BI and AI assistance | DX-Desk portal and shared NestJS APIs; Wiki.js, Mattermost, Metabase; role-scoped Agent, Wiki indexer and reusable configuration |
| Tier 3 — domain scenarios | IT support and device-request business rules that use the shared capabilities | Ticket categories, routing/SLA/approval rules and the device preparation/handover flow in the existing apps and `config/doanh-nghiep`; no extra Tier 3 service is deployed |

One application can implement shared capabilities and domain-specific screens. A frontend is not
automatically Tier 3, and a backend is not automatically Tier 2. Database RLS remains the final permission
boundary regardless of the layer using it.

Portal/device request path: browser → APISIX (`:9080`) → `/api/*` application services, `/rest/*` PostgREST,
`/webhook/*` n8n, `/*` web. Most API routes use NestJS; chat/confirmation/stop and AI report analysis use
the assistant service. APISIX validates JWTs itself. The API and PostgREST connect with restricted
roles (`NOBYPASSRLS`), so PostgreSQL row-level security is the final authorization boundary even for direct
REST calls. Details: [docs/kien-truc.md](docs/kien-truc.md).

**Current scope:** reporting uses PostgreSQL views, not a separate historical lakehouse; the public
JSON-LD/DCAT catalogue is not an NGSI-LD broker or sensor/digital-twin integration. Audit and SQL provide
traceability within the implemented flows, not a complete data-lineage platform. CI, Compose restart
policies and backup/restore are present; an automatic GitOps reconciler and multi-host HA are not.
Chat/embedding models are external API services. These are implementation limits, not additional
components hidden from the diagram.

### 3.2 Tier 1 services

| Service | Role | Access from the host |
|---|---|---|
| Keycloak | Identity, SSO, OTP | http://localhost:8080 |
| Apache APISIX | API gateway (single entry point) | http://localhost:9080 |
| PostgreSQL + PostgREST | Structured data and REST API | through APISIX: `/rest/` |
| SeaweedFS | S3-compatible file storage | internal network only |
| ClamAV | Malware scanning of uploads | internal network only |
| n8n | Workflow automation | through APISIX: `/webhook/` |

Additional services in the `demo-light` and `full` profiles:

| Service | Role | Access from the host | Profile |
|---|---|---|---|
| Mattermost Team Edition | Notifications for the support team | http://localhost:18065 | `demo-light`, `full` |
| Wiki.js | Self-service knowledge base | http://localhost:18030 | `demo-light`, `full` |
| Metabase OSS | Manager dashboards | http://localhost:18031 | `full` |
| Qdrant + assistant | Vector index and AI assistant | internal network only | `full` |

### 3.3 Tech stack

| Area | Technology |
|---|---|
| Web front end | React 18, TypeScript, Vite, Tailwind CSS 4, keycloak-js |
| API | NestJS 11 (TypeScript), node-postgres, jose, PDFKit |
| Data | PostgreSQL 17 with row-level security, PostgREST, SeaweedFS (S3) |
| Security | Keycloak (OIDC, PKCE, OTP), Apache APISIX (JWT, rate limits), ClamAV |
| Automation | Transactional outbox, n8n workflows, Mattermost |
| AI | OpenAI-compatible model API (Google Gemini by default), Qdrant |
| Operations | Docker Compose, Node.js runner (`scripts/dxdesk.mjs`), GNU Make, GitHub Actions, REUSE |

All components are open source except n8n (fair-code, not OSI-approved) and the default Google Gemini API.
See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) and the
[license review](docs/ra-soat-giay-phep.md).

## 4. Requirements

- Docker Engine with Docker Compose v2 (the configuration is tested with Compose 2.40.3).
- Node.js 22.12 or newer for the cross-platform runner. GNU Make is an optional front end to the same runner.
- Git.
- A demo machine with 16 GB RAM. Measured so far: each profile uses about 3 GiB of container memory
  (the AI model runs through a third-party API and uses no local memory). Per-service figures:
  [docs/tai-nguyen.md](docs/tai-nguyen.md).
- For the `full` profile, an `AI_API_KEY` for an OpenAI-compatible model provider
  ([ADR 0011](docs/adr/0011-mo-hinh-ai-qua-api-ben-thu-ba.md)).

## 5. Getting started

### 5.1 Linux, macOS or WSL2

```bash
git clone --branch v1.0.0 https://github.com/TLU-OpenCoreSQN/dx-desk.git
cd dx-desk
cp .env.example .env     # local configuration; for the Internet version see section 5.3
make up                  # start the stack and wait until every service is healthy
make ps                  # show service status
```

On first start ClamAV needs a few minutes to download its virus signature database.

### 5.2 Windows PowerShell

The recommended, fully open source setup is to install Docker Engine inside a WSL2 Linux distribution and run
the commands from section 5.1 there. Docker Desktop with Linux containers also works, but it is proprietary
software and is not required. With Docker available from PowerShell:

```powershell
Copy-Item .env.example .env
node scripts/dxdesk.mjs up
node scripts/dxdesk.mjs verify
```

### 5.3 Profiles and settings

- `COMPOSE_PROFILES` selects the services: the default stack (Tier 1 only), `demo-light` (adds automation,
  Mattermost and Wiki.js) or `full` (adds Metabase, Qdrant and the AI assistant). `.env.example` uses `full`.
- `DXDESK_DEPLOYMENT=local` (default) allows only loopback hosts in browser URLs. `up` checks secrets and URLs
  before any bootstrap write or Docker call; shell variables take precedence over `.env`, as in Compose.
- `DXDESK_DEPLOYMENT=public` is the Internet version behind an HTTPS reverse proxy
  ([ADR 0010](docs/adr/0010-noi-chay-ban-internet.md)). The preflight rejects sample or missing static secrets and
  plain-HTTP non-local URLs, and `DXDESK_PUBLIC_URL` is required. `up` then adds
  `infra/compose/compose-public.yml` (Keycloak in `start` mode, admin console on loopback only), imports a realm
  without demo accounts and with password grant disabled, and creates one test account per role with random
  passwords in `.local/tai-khoan-thu.csv`; `verify` runs `scripts/public-smoke.mjs`. The demo accounts in this
  README do not exist there. Follow [operations](docs/van-hanh.md#37-deploying-the-internet-version-w6-06) for DNS,
  the proxy and the firewall.
- Changing `.env` does not rotate passwords already stored in existing volumes.

### Run versioned GHCR images

[Container build and publication guide](docs/container-images.md) covers the API, web, device app and AI Agent. The Agent and Wiki indexer share a packaged image and do not mount application source. Leave `DXDESK_IMAGE_TAG` empty for source builds; set an existing published version/SHA for prebuilt images. The workflow creates no GitHub Release.

The four packages are public under [TLU-OpenCoreSQN Packages](https://github.com/orgs/TLU-OpenCoreSQN/packages):

| Component | Public package |
|---|---|
| API | [dx-desk-api](https://github.com/orgs/TLU-OpenCoreSQN/packages/container/package/dx-desk-api) |
| Portal | [dx-desk-web](https://github.com/orgs/TLU-OpenCoreSQN/packages/container/package/dx-desk-web) |
| Device app | [dx-desk-device-request](https://github.com/orgs/TLU-OpenCoreSQN/packages/container/package/dx-desk-device-request) |
| Agent / Wiki indexer | [dx-desk-assistant](https://github.com/orgs/TLU-OpenCoreSQN/packages/container/package/dx-desk-assistant) |

Use the `v1.0.0` source checkout with image tag `1.0.0`: set `DXDESK_IMAGE_TAG=1.0.0` in `.env`,
then run `node scripts/dxdesk.mjs up`. All four images must be available before deployment. The
[release evidence](https://github.com/TLU-OpenCoreSQN/dx-desk/releases/download/v1.0.0/release-evidence.json)
records the exact source SHA, CI runs, image digests and anonymous pull results. Earlier image snapshots
remain separate versions; existing tags are not rewritten.

### 5.4 Everyday commands

| Command | Effect |
|---|---|
| `make down` | Stop the stack and keep data |
| `make reset` | Delete all data and rebuild from scratch |
| `make logs SERVICE=keycloak` | Follow the logs of one service |
| `make backup` / `make restore BACKUP=<dir>` | Back up and restore all databases and files ([details](docs/cai-dat.md#11-backup-and-restore-w7-01)) |
| `node scripts/dxdesk.mjs config validate` | Validate the enterprise configuration |
| `node scripts/dxdesk.mjs import-nhan-vien <csv>` | Import employees from CSV into Keycloak (dry run by default; add `--thuc-hien` to write) |

## 6. Using DX-Desk

### 6.1 Web addresses

| Address | What you get |
|---|---|
| http://localhost:9080 | DX-Desk web: create and follow IT tickets, work queue (`/work-queue`), approvals (`/approvals`), AI assistant (`/tro-ly`), reports (`/bao-cao`), open data (`/du-lieu`) |
| http://localhost:9080/thiet-bi/ | Second app, "Device request": shares the sign-in and calls PostgREST directly with the user's token |
| http://localhost:18030 | Wiki.js knowledge base |
| http://localhost:18065 | Mattermost support channel |
| https://desk.nvquyen.id.vn | Public trial of the DX-Desk web (internet deployment, separate trial accounts) |

The user interface is in Vietnamese. Portal/device application requests go through APISIX; identity,
knowledge, collaboration and BI services use their configured addresses. Employees see only their own
data, Agents and Managers see support data, and only Managers may set the `critical` priority.

### 6.2 Demo accounts

For development only: `employee.a`, `employee.b`, `agent.1`, `agent.2`, `manager.1`, all with the password
`DxDesk@2026`. The Keycloak admin account is in `.env`. Mattermost accounts use a separate generated password
(`MATTERMOST_DEMO_PASSWORD` in `.env`).

### 6.3 Quick checks

```bash
# API gateway is alive
curl http://localhost:9080/healthz

# Sample n8n workflow (imported automatically by make up)
curl http://localhost:9080/webhook/dxdesk-hello

# Get a token for a demo user, then call PostgREST through APISIX
TOKEN=$(curl -s -X POST http://localhost:8080/realms/dxdesk/protocol/openid-connect/token \
  -d grant_type=password -d client_id=dxdesk-web \
  -d username=employee.a -d password='DxDesk@2026' | python3 -c 'import sys,json;print(json.load(sys.stdin)["access_token"])')
curl -H "Authorization: Bearer $TOKEN" http://localhost:9080/rest/
```

## 7. Testing

### 7.1 Unit and integration tests

```sh
npm ci --prefix apps/api
npm test --prefix apps/api
npm ci --prefix apps/web
npm run build --prefix apps/web
npm test --prefix apps/web
npm ci --prefix tools/testing
npm run integration --prefix tools/testing
```

Integration tests use a portable PostgreSQL and a real PostgREST binary and need no Docker. The full
acceptance test for Keycloak, APISIX and n8n needs Docker: `node scripts/stack-test.mjs --restart-n8n`.
Standalone secret checks without Docker: `node --test tests/check-secrets.test.mjs`. Contrast and layout
audit on fixture data: `npm run ui-audit --prefix tools/testing` (design rules in [DESIGN.md](DESIGN.md)).
Per-service memory: `node scripts/benchmark-stack.mjs`, results in [docs/tai-nguyen.md](docs/tai-nguyen.md).

### 7.2 Automation and queues

`node scripts/dxdesk.mjs up` generates local secrets, configures the automation client, the Keycloak roster
and a private Mattermost channel. Agents use `/work-queue`, Managers use `/approvals`.

```sh
node tools/testing/week4-stack.mjs
node tools/testing/week4-browser.mjs
node scripts/replay-outbox.mjs status
node scripts/replay-outbox.mjs <event-uuid>
node scripts/seed-synthetic.mjs --help
node scripts/benchmark-stack.mjs --profile=demo-light --project=dx-desk --duration=30 --interval=1000
```

The stack acceptance tests stop and restart n8n and temporarily change the SLA policy to create a one-minute
SLA ticket, then restore the policy. Never run two of them against the same stack at once. The seed script
defaults to a dry run; applying it needs a demo or test database and a real identity map.

### 7.3 Auto test and manual test results

| Test group | Scope | Results and evidence |
|---|---|---|
| **Auto test — unit and integration** | API, web, device requests, AI Agent; PostgreSQL/PostgREST RLS and state machine | Tests are versioned with the source and run automatically in CI: [source and coverage](docs/ket-qua-kiem-thu.md#1-auto-test--bộ-kiểm-thử-trong-source) |
| **Auto test — system and UI** | Desktop/mobile browsers, stack, OTP, workflows, both clean-install profiles and upstream services | Verification scripts are versioned with the source: [source and coverage](docs/ket-qua-kiem-thu.md#1-auto-test--bộ-kiểm-thử-trong-source) |
| **Manual test — Excel testcase catalogue** | 201 cases across 17 functional groups, with steps and expected results | Reference results from the 2026-12-05 report: **196 passed · 4 failed · 1 blocked (97.51%)**; [summary tables](docs/ket-qua-kiem-thu.md#2-manual-test--bộ-testcase-excel-và-kết-quả-tham-chiếu) |

**CI at the `v1.0.0` tag (`1a52203`): 16/16 jobs succeeded** — [logs and artifacts](https://github.com/TLU-OpenCoreSQN/dx-desk/actions/runs/47613321502).
The Excel report records these figures as a Playwright run on `b096450` with **5 uncommitted files**, before the release.
They are reference results for the testcase catalogue, not confirmation of an independent manual run on `v1.0.0`.
See the [detailed report and non-passing cases](docs/ket-qua-kiem-thu.md). Only the summary is published; the Excel file is not uploaded to Git.

<a id="8-repository-layout"></a>

## 8. Project Structure

```text
dx-desk/
├── apps/
│   ├── web/
│   │   └── src/
│   │       ├── modules/          # core, desk, devices, data; routes and page manifests
│   │       ├── components/       # shared UI, ticket forms and workflow controls
│   │       └── test/             # frontend tests
│   ├── api/
│   │   ├── src/                  # NestJS, auth, DB access, outbox, files and AI tools
│   │   ├── legal/                # runtime notices and Adobe metric permission
│   │   ├── scripts/              # offline runtime-license inventory
│   │   └── test/                 # API and business-rule tests
│   ├── assistant/                # chat, session context, policy, model client, Wiki index
│   └── device-request/           # second React application at /thiet-bi/
├── config/
│   ├── schema.json               # enterprise configuration schema
│   ├── doanh-nghiep/             # categories, teams, SLA, modules and assistant topics
│   │   └── workflows/            # reviewed n8n workflow JSON
│   └── evaluation/               # independent AI evaluation cases
├── db/
│   ├── migrations/               # ordered, checksummed schema changes
│   └── policies/                 # PostgreSQL row-level security policies
├── infra/
│   ├── compose/                  # full stack and separate proof-of-concept stack
│   ├── apisix/                   # gateway routes and templates
│   ├── keycloak/                 # realm template and OTP overlay
│   ├── n8n/                      # workflow validation and publishing
│   └── postgres/                 # database and migration bootstrap
├── scripts/                      # runner, configuration, backup, seed and import tools
├── tests/                        # runner and infrastructure unit tests
├── tools/testing/                # integration, browser, UI audit and acceptance harnesses
├── docs/
│   ├── adr/                      # architecture decisions
│   ├── api/                      # API contract and OpenAPI
│   ├── images/                   # screenshots with declared licenses
│   ├── legal/                    # font-metric and ClamAV license evidence
│   └── wiki/                     # source knowledge articles
├── .github/workflows/            # GitHub Actions CI and versioned GHCR images
├── .env.example                  # public configuration template; no real API keys
├── REUSE.toml                    # license declarations for non-commentable files
└── LICENSE                       # Apache License 2.0
```

## 9. Documentation

The main documents in `docs/` are in English. Older weekly plans, reports and demo scripts (Vietnamese) are no
longer in the tree; they remain in Git history under `docs/archive/` at tag `v1.0.0`.

| Document | Topic |
|---|---|
| [docs/README.md](docs/README.md) | Index of all documentation |
| [docs/kien-truc.md](docs/kien-truc.md) | Architecture, H-P-D-I mapping, Zero Trust, ticket flow, AI |
| [docs/cai-dat.md](docs/cai-dat.md) | Installation, testing, troubleshooting |
| [docs/van-hanh.md](docs/van-hanh.md) | Operations: start/stop, configuration, logs, backup/restore |
| [docs/huong-dan-su-dung.md](docs/huong-dan-su-dung.md) | User guide for each role |
| [docs/api/contract.md](docs/api/contract.md), [docs/api/openapi.yaml](docs/api/openapi.yaml) | API contract and OpenAPI |
| [docs/adr/README.md](docs/adr/README.md) | Architecture decision records |
| [CHANGELOG.md](CHANGELOG.md) | Release history |

## 10. License and copyright

DX-Desk is free and open source software released under the [Apache License 2.0](LICENSE).
Copyright © 2026 TLU-OpenCoreSQN. Every source file carries its copyright and license in a header that follows
the [REUSE](https://reuse.software/) specification; a few fonts, knowledge articles and synthetic data files
use OFL-1.1, CC-BY-4.0 or CC0-1.0 as listed in [COPYRIGHT.txt](COPYRIGHT.txt) and [REUSE.toml](REUSE.toml).
Third-party components keep their own licenses: see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
API builds also generate `dist/THIRD-PARTY-LICENSES.txt`, which is included in the API image. Its
[reviewed supplements](apps/api/legal/README.md) retain the upstream attribution for packages whose
archives omit complete license texts. Frontend bundles include their own `THIRD-PARTY-LICENSES.txt`.
Adobe Core14 metric permissions and the embedded GPL v2 license of the inspected ClamAV databases are
recorded in [data licensing](docs/legal/data-licensing.md); font/signature data retain their separate terms.

## 11. Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report bugs and suggest features through
[GitHub Issues](https://github.com/TLU-OpenCoreSQN/dx-desk/issues).

## 12. Authors

DX-Desk is developed by **[TLU-OpenCoreSQN](https://github.com/TLU-OpenCoreSQN)**.

| Author | GitHub | Email |
|---|---|---|
| Nguyen Phu Nguyen | [@Enrique-Nguyen](https://github.com/Enrique-Nguyen) | [nguyenphunguyen2005@gmail.com](mailto:nguyenphunguyen2005@gmail.com) |
| Nguyen Van Quyen | [@itsthquyen](https://github.com/itsthquyen) | [quyen5848@gmail.com](mailto:quyen5848@gmail.com) |
| Nguyen Van Sec | [@vansec0812](https://github.com/vansec0812) | [vanlibglibg@gmail.com](mailto:vanlibglibg@gmail.com) |

## 13. Contact

- Project questions, bug reports and feature requests: [GitHub Issues](https://github.com/TLU-OpenCoreSQN/dx-desk/issues).
- Direct contact: use the team members' email addresses in the Authors table above.
- Development and pull requests: see [CONTRIBUTING.md](CONTRIBUTING.md).
