# Installation and testing (weeks 2–3)

## Table of contents

1. [Full stack with Docker](#1-full-stack-with-docker)
2. [Developing individual apps](#2-developing-individual-apps)
3. [TN-02 tests without Docker](#3-tn-02-tests-without-docker)
4. [Browser UI tests](#4-browser-ui-tests)
5. [Verifying the migration runner](#5-verifying-the-migration-runner)
6. [Native SSO tests (when Docker is unavailable)](#6-native-sso-tests-when-docker-is-unavailable)
7. [Enabling OTP for demos (W3-07)](#7-enabling-otp-for-demos-w3-07)
8. [Following request logs through APISIX](#8-following-request-logs-through-apisix)
9. [Metabase reports (W5-06)](#9-metabase-reports-w5-06)
10. [Migrations and upgrades](#10-migrations-and-upgrades)
11. [Backup and restore (W7-01)](#11-backup-and-restore-w7-01)
12. [Troubleshooting](#12-troubleshooting)
13. [AI assistant (`full` profile)](#13-ai-assistant-full-profile)

## 1. Full stack with Docker

Install Docker Engine + Compose v2 (open source): natively on Linux, or inside a WSL2 distribution on Windows.
Docker Desktop (proprietary, paid for larger organisations) or Podman with Compose also work but are optional.
Internet access is needed to pull images.
Node.js >=22.12 is needed for the cross-platform scripts; GNU Make is optional.

If you have a `.env` from an older version, add `ATTACHMENT_SIGNING_KEY` with at least 32 random bytes
before using file downloads; the new template has a development-only value. Run `up` through Node/Make
to sync JWKS and generate `infra/apisix/runtime.yaml`; do not copy the template into the runtime
configuration by hand. Key rotation is covered in ADR 0009. Week 3 acceptance is in [archive/hoan-thien-tuan-3.md](archive/hoan-thien-tuan-3.md) (Vietnamese).

```powershell
Copy-Item .env.example .env
node scripts/dxdesk.mjs up
node scripts/dxdesk.mjs ps
node scripts/dxdesk.mjs verify
```

On Linux/macOS with GNU Make:

```sh
cp .env.example .env
make up
make test-stack
```

Open `http://localhost:9080` for the web app and `http://localhost:8080` for Keycloak administration.
Dev users: `employee.a`, `employee.b`, `agent.1`, `manager.1`, password `DxDesk@2026`.
The Keycloak admin comes from `.env`. These are sample accounts for local demos.
The web app signs in through a Keycloak redirect; it never accepts passwords in its own forms.

### 1.1 User departments (W5-02)

The device request approval flow finds the direct manager through the Keycloak attribute `department`
(lowercase letters, digits, hyphens). `make up` runs `scripts/setup-directory.mjs`: it declares the attribute in
the user profile (editable by administrators only), adds a mapper that puts the `department` claim into
`dxdesk-web` access tokens, and assigns departments to demo accounts that have none: `employee.a`, `manager.1` →
`phong-hanh-chinh`; `employee.b` → `phong-ke-toan`; `agent.*` → `phong-cntt`. The script is safe to re-run and
never overwrites a department assigned by hand.

To assign a department to another account: Keycloak Admin → realm `dxdesk` → Users → pick the user → field
**Đơn vị** (department). The user must sign in again so the new token carries the claim. A department needs at
least one `Manager` account with the same code before new requests have an approver. Acceptance on a stack with
`AUTOMATION_ENABLED=true`: `node tools/testing/week5-device.mjs` (report in `.local/reports/week5-device.json`).

### 1.2 App 2 "Xin cấp thiết bị" (device request, W5-01)

`make up` also builds the `device-request` container (Nginx serving an SPA, no published port) and the APISIX
route `/thiet-bi/*`. Open **http://localhost:9080/thiet-bi/** or, as Agent/Manager, choose
**Mở ứng dụng cấp phát (tab mới)** under **Danh sách phiếu** → **Thiết bị**. Employees submit device requests inside
the portal (**Gửi yêu cầu** → **Xin cấp thiết bị mới**) and do not get this button. The portal stays open in its original tab;
if you are signed in to DX-Desk you are not asked to sign in again. The Keycloak client
`dxdesk-device` is created by the realm JSON (fresh install) or by `scripts/setup-directory.mjs` (existing realm).

Try the flow: `employee.a` sends a request → `manager.1` approves → `agent.1` prepares and hands over.
Standalone development: `npm ci --prefix apps/device-request && npm run dev --prefix apps/device-request`
(port 5174, path `/thiet-bi/`, proxies `/rest` to the running stack on port 9080).

### 1.3 Enabling and disabling UI modules (W6-11)

The DX-Desk interface is split into four modules: `core` (home page, always on), `desk` (tickets, work queue,
approvals), `devices` (device requests and the link to app 2) and `data` (data catalogue, reports).
The source of truth is `modules.enabled` in `config/doanh-nghiep/cau-hinh.json`. The `config apply` command
generates `config/doanh-nghiep/modules.json`; do not edit this projection on its own. The `web` container mounts
the configuration folder at `/etc/dxdesk/enterprise`, outside the web root; Nginx publishes only `modules.json`
at `/config/modules.json` and never the enterprise configuration or workflows. The browser reads it at page load:

```json
{ "enabled": ["core", "desk", "devices", "data"] }
```

Remove a code from the source list, run `config apply` and reload the page: that module's menu entries, home
page shortcuts and routes disappear, without rebuilding the image or restarting the container. If the file is
missing or malformed, or the request/body takes longer than 5 seconds, the interface falls back to enabling all
modules instead of spinning forever. Disabling a module only hides the interface; data access is still decided
by RLS.

Each module is declared in `apps/web/src/modules/<code>/manifest.ts` (code, name, icon, path, minimum Keycloak
role). The menu shows only entries for the right role; higher roles include lower ones
(Employee < Agent < Manager).

### 1.4 Enterprise configuration (W6-12)

Install the schema-checking dependency and check the configuration source; validation needs no `.env` or DB:

```bash
npm ci --prefix tools/testing
node scripts/dxdesk.mjs config validate
```

`config/schema.json` defines version 1: `teams`, `categories`/`requirement_fields`, `routing`,
`sla_policies` by priority and `modules.enabled`. Dynamic fields currently support strings; each field may also
declare a `placeholder` (example in the input box) and a `hint` (explanatory line), up to 200 characters each, so
the ticket form guides users in the enterprise's own terms. The `core` module must be kept; duplicate codes,
unknown fields, JSON with duplicate keys and invalid policies are rejected. Offline validation does not yet
confirm references to teams/categories that exist in the DB; that check runs during apply.

Once a test stack is up, an authorised administrator applies the configuration with the PostgreSQL admin
account in `.env`; this command **writes configuration to the DB**, so do not run it on operational data
without approval:

```bash
node scripts/dxdesk.mjs config apply
```

You can pass a JSON path after `validate`/`apply`; the default file is `config/doanh-nghiep/cau-hinh.json`.
Keep one source of truth when managing deployments. `node scripts/dxdesk.mjs config` without a subcommand
still only checks Compose, as before.

Apply upserts by business code in one transaction and never deletes entries missing from the JSON; disabling
must be explicit. New SLAs apply to new tickets and never rewrite historical clocks. Running it twice does not
change the row version if the content is unchanged. Normal application permissions cannot apply configuration.

The `.config-apply.lock` lock is held from before the DB write until the projection is published; a competing
command stops before writing. If the process dies, check the PID in the file and make sure it has stopped before
an administrator deals with the lock; never delete an existing lock automatically. The DB and the filesystem share
no transaction: a publish failure after commit reports `CONFIG_PROJECTION_FAILED` and keeps the old projection
while the rename has not succeeded; fix the permissions or mount and run the same configuration again to recover
idempotently. Never use a migration rollback to fix a projection error.

TN-07 acceptance: add the category `peripheral` named "Cấp thiết bị ngoại vi" (peripheral provisioning), a
required field `asset_code`, routing to an active team and a changed policy; validate/apply, reload the form and
create a new ticket. Check that a missing field is blocked, routing/deadline are correct, a second apply creates
no duplicates and old tickets keep their deadline. The harness `node tools/testing/enterprise-config.mjs` runs on
a throwaway PostgreSQL, never the current DB; the separate browser fixture must not be called full
Compose/PostgREST acceptance.

### 1.5 Enterprise workflows (W6-13)

The single workflow source lives in `config/doanh-nghiep/workflows/`. Both the importer and the publisher mount
it at `/import/workflows`; existing workflow IDs are unchanged. Check all JSON, unique IDs and structure before
`up`/`n8n-reload` changes the service:

```bash
node infra/n8n/validate-workflows.mjs
node scripts/dxdesk.mjs n8n-reload
```

Run `n8n-reload` only on a stack you are allowed to change; preflight errors happen before n8n is stopped. The
publisher still enables only the hello workflow when automation is off, and never deletes workflows missing from
the folder. Check restarts on a real stack with `node scripts/stack-test.mjs --restart-n8n`; unit tests do not
replace this evidence.

### 1.6 Week 6 AI evaluation kit (W6-05, W6-08, W6-14)

`config/evaluation/assistant-questions.json` has 10 general core questions and 5 extended ones; two of them are
fixed VPN flows that only grade the flow and do not count towards the 8/10 model threshold. `ticket-triage.json`
has 20 synthetic Vietnamese tickets with labels/rubric; the labels need confirmation by an independent reviewer
before acceptance.

```bash
node tools/testing/week6-evaluate.mjs --help
node tools/testing/week6-evaluate.mjs --timeout-ms 3000
```

> The tool uses the third-party API of [ADR 0011](adr/0011-mo-hinh-ai-qua-api-ben-thu-ba.md). Set `AI_API_KEY`
> as an environment variable (never on the command line). Generating answers sends synthetic data outside and
> uses up quota.

By default it only runs GET preflight: it checks the gateway, token roles and that the model is listed by the
API's `/models`; it neither generates answers nor confirms actions. A missing runtime/token returns a non-zero
exit and `completed:false`; a missing machine is never counted as a pass. Tokens for the three test users come
from the environment variables `WEEK6_EMPLOYEE_TOKEN`, `WEEK6_AGENT_TOKEN`, `WEEK6_MANAGER_TOKEN`, never from
the command line, Git files, chat or screenshots.

Use `--run-assistant`/`--run-triage` only on an authorised synthetic environment; see `--help` for supplying the
model, the runner, the data version and an absolute output path whose parent folder exists. The runner never
switches the model on the gateway: each round must configure the model on the server and record the
model/digest for comparison; `--gateway-model` is the operator's statement, not protocol evidence.

The report has raw answers, the public trace, TTFT measured from the first content delta, the model digest,
SHA/hash of the configuration and host RAM samples. Copy reviewTemplate to a file outside the repository; a
reviewer other than the runner fills in correct/incorrect, privacy/consent, facts/summary and notes; use
`--score`/`--reviews` to grade offline. Never turn keyword matches into a no-hallucination verdict by yourself.
Model score ≥8/10 and category ≥16/20 are computed per round; any permission/confirmation error fails. Standalone
triage only calls classification and trims strings like the API does; it does not replace DB/audit/proposal
approval acceptance. Host RAM does not replace container/WSL RAM; full-stack peak, OOM, the 16 GB machine and
QĐ-5 still need their own measurements and confirmation.

### 1.7 Importing employees from CSV (W6-15)

A new enterprise provisions accounts in bulk with `scripts/import-nhan-vien.mjs`. The CSV file (UTF-8, comma
separated) has the header `tai_khoan,ho_ten,email,vai_tro,nhom_xu_ly` and an optional `don_vi` column:

| Column | Meaning |
| --- | --- |
| `tai_khoan` | Keycloak username: lowercase letters without diacritics, digits, `.`, `-`, `_` |
| `ho_ten` | Full name; the first word becomes the family name (`lastName`), the rest the given name (`firstName`) |
| `email` | Unique within the file and not used by another Keycloak account |
| `vai_tro` | `Employee`, `Agent` or `Manager` (realm role) |
| `nhom_xu_ly` | Team name (for example `Network Team`) or UUID; several teams separated by `;`. Agent and Manager only |
| `don_vi` | Department code (W5-02), for example `phong-ke-toan`; assigned only when the account has no department yet |

Template: `config/doanh-nghiep/nhan-vien.mau.csv`. The file `config/doanh-nghiep/nhan-vien.gia-lap-50.csv` is
**synthetic data** for 50 people (40 Employee, 7 Agent, 3 Manager, emails `@gia-lap.dxdesk.local`) to try on the
demo stack.

```sh
# 1. Check the file, no stack needed
node scripts/dxdesk.mjs import-nhan-vien config/doanh-nghiep/nhan-vien.gia-lap-50.csv --offline
# 2. Dry run: compare with Keycloak and the team list, print a plan per row, write nothing
node scripts/dxdesk.mjs import-nhan-vien config/doanh-nghiep/nhan-vien.gia-lap-50.csv
# 3. Real run; temporary passwords of new users are written to a file OUTSIDE the repository
node scripts/dxdesk.mjs import-nhan-vien config/doanh-nghiep/nhan-vien.gia-lap-50.csv \
  --thuc-hien --xuat-mat-khau ../mat-khau-tam.csv
# Or: make import-nhan-vien CSV=config/doanh-nghiep/nhan-vien.gia-lap-50.csv NV_ARGS="--thuc-hien --xuat-mat-khau ../mk.csv"
```

In a real run each new user gets a random 20-character temporary password (CSPRNG), a `temporary` credential and
the required action `UPDATE_PASSWORD`, so the first sign-in must change the password. Passwords are never printed;
`--xuat-mat-khau` (export passwords) is required when there are users to create, and the file must be outside the
repository, must not exist beforehand and is created with mode 600. Hand each password over privately, then
delete the file. Agents/Managers with `nhom_xu_ly` are added to teams through `POST /api/system/roster` with the
`dxdesk-automation` service token (needs `AUTOMATION_ENABLED=true` and `AUTOMATION_CLIENT_SECRET` in `.env`),
in batches of at most 100 people. The roster only adds or updates; it never removes existing team members.
Keycloak details come from `.env` (`KEYCLOAK_PUBLIC_URL`, `KEYCLOAK_REALM`, `KEYCLOAK_ADMIN`,
`KEYCLOAK_ADMIN_PASSWORD`); environment variables with the same names override `.env`, and `DXDESK_GATEWAY_URL`
changes the gateway address (default `http://localhost:$APISIX_PORT`).

Safe to re-run: existing accounts are not recreated and their passwords are not changed; only missing roles or
team memberships are added. Errors are reported per row: missing columns, malformed username/email, wrong role,
an Employee with a team, a team that does not exist or is inactive, a duplicate username or email within the file,
an email that belongs to another Keycloak account, an account that already has a different DX-Desk role (the
script never changes roles; fix it by hand in Keycloak Admin). A dry run with error rows exits with code 1; a real
run refuses to write while error rows remain, unless `--bo-qua-dong-loi` (skip error rows) is added to write only
the valid rows. New users must sign in again for their token to carry the role; Agents see their team's queue as
soon as the roster is written.

To add an existing agent to a team by hand (without CSV): get the user `id` in Keycloak Admin → Users and the
team `id` from `GET /api/system/teams`, then call the roster with the service token:

```sh
TOKEN=$(curl -s -d grant_type=client_credentials -d client_id=dxdesk-automation \
  -d client_secret="$AUTOMATION_CLIENT_SECRET" \
  http://localhost:8080/realms/dxdesk/protocol/openid-connect/token | jq -r .access_token)
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:9080/api/system/teams | jq '.data[] | {id, name}'
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"members":[{"team_id":"<team id>","user_id":"<Keycloak id>","display_name":"Full name","active":true}]}' \
  http://localhost:9080/api/system/roster
```

Alternatives built into Keycloak (no script, and they do not add people to teams):

- **Partial import**: Keycloak Admin → realm `dxdesk` → Realm settings → Action → **Partial import**, choose a
  JSON file shaped like `{"users":[{"username":"...","email":"...","firstName":"...","lastName":"...","enabled":true,
  "realmRoles":["Employee"],"requiredActions":["UPDATE_PASSWORD"],"credentials":[{"type":"password",
  "value":"...","temporary":true}]}]}`, and choose *Skip* for duplicates. You must generate the temporary passwords
  and keep the file private yourself.
- **LDAP/Active Directory sync**: Realm settings → User federation → Add LDAP providers, enter the server URL, Bind
  DN and Users DN; mode `READ_ONLY` or `UNSYNCED`; add a *role-ldap-mapper* or *group-ldap-mapper* to map AD groups
  to `Employee`/`Agent`/`Manager`, then *Sync all users*. AD manages passwords, so no temporary password is needed.
  Teams are still assigned through the roster as above.

### 1.8 Wiki.js knowledge base (W5-08)

The `demo-light` and `full` profiles include Wiki.js 2.5.315 at `http://localhost:18030` (change with `WIKI_PORT`,
`WIKI_PUBLIC_URL`) and a separate PostgreSQL that is not published to the host. `up` generates
`WIKI_DB_PASSWORD`, `WIKI_ADMIN_PASSWORD`, `WIKI_CLIENT_SECRET` into `.env`, then `scripts/setup-wiki.mjs`:

- creates/updates the Keycloak client `wikijs` (confidential, only the `/login/keycloak/callback` callback,
  claim `dxdesk_roles`, without the `dxdesk-api` audience);
- completes the first-time setup, enables OIDC + `autoLogin` and blocks guests from reading pages;
- creates Wiki groups named after the roles: `Employee` read/comment only, `Agent`/`Manager` edit pages;
- loads the 6 pages in `docs/wiki/*.md` (CC BY 4.0); re-running only updates pages whose content changed.

The first time a user opens a page they see the Wiki.js "Unauthorized" page; pressing **Đăng nhập** (sign in) goes
straight to Keycloak (no password prompt if a session exists) and returns to the same page.
Local administration: `http://localhost:18030/login?all=1`, account `wiki.admin@dxdesk.local`,
password `WIKI_ADMIN_PASSWORD` from `.env`. Acceptance: `node tools/testing/week5-wiki.mjs`.

The first ClamAV start has to download the virus signature database; wait a few minutes for the healthcheck.
If Docker is not running, the command must fail; a local web build is never treated as the full stack.

## 2. Developing individual apps

```sh
npm ci --prefix apps/api
npm run build --prefix apps/api
npm test --prefix apps/api
npm ci --prefix apps/web
npm run dev --prefix apps/web
```

Web dev runs at `http://localhost:5173` and proxies the API through APISIX on 9080.
Vite variables are in `apps/web/.env.example`; tokens are kept in memory only.
The API needs `DATABASE_URL`, `OIDC_ISSUER`, `OIDC_JWKS_URL`, `OIDC_AUDIENCE`.
Never run the API as the database superuser. Docker provides this configuration out of the box.

## 3. TN-02 tests without Docker

```sh
npm ci --prefix apps/api
npm run build --prefix apps/api
npm ci --prefix tools/testing
npm run integration --prefix tools/testing
```

The harness uses portable PostgreSQL 17.10 and downloads the official PostgREST 16.4, checking its SHA-256.
It runs on Windows x64/Linux x64; on other OSes set `TEST_POSTGREST_BIN`.
Lifecycle scripts of the embedded-postgres package must be allowed.
The isolated database lives under `.local/pg-test-*` and never touches a database in use.
Processes are stopped after the tests. The portable build differs by patch version from the PostgreSQL 17.11
image; run the Docker acceptance as well before a release.

Results are stored in `.local/reports/integration.json` and `integration.tap`.

## 4. Browser UI tests

```sh
npm ci --prefix apps/web
npm ci --prefix tools/testing
# Run inside tools/testing:
npx playwright install chromium
npm run browser
```

The harness starts/stops Vite itself and uses authentication and HTTP fixtures inside the browser, without putting
fixtures into the application. It checks desktop 1440 px, mobile 390 px, forms, Critical permissions and clearing
the data UI after a 401. Reports and screenshots go to `.local/reports`.
This is a fixture UI test; real native SSO has its own harness below, and the APISIX path still needs acceptance
on the Docker stack.

## 5. Verifying the migration runner

```sh
# Needs psql and sh on PATH; Linux CI installs postgresql-client.
node tools/testing/migration-test.mjs
```

The test creates its own cluster and checks the first/second run, data preservation, rejection of changed
checksums and DDL/ledger rollback when a SQL file fails. On 21/10/2026 it passed 4/4 on Windows with portable
PostgreSQL 17.10, psql 17.10 and Git Bash. psql lives in `.local/bin/psql-17.10/pgsql/bin` and is added to PATH
only for the test process.
Client source: [EDB archive](https://www.enterprisedb.com/download-postgresql-binaries),
linked from [PostgreSQL](https://www.postgresql.org/download/windows/).
The download manifest keeps the URL/ETag/ZIP CRC/SHA-256 locally; a local SHA is not a publisher signature.
When running the stack a second time, use `node scripts/stack-test.mjs --verify-preserved`
to check that the tickets and audit from the previous acceptance run are still there.

## 6. Native SSO tests (when Docker is unavailable)

The harness `tools/testing/native-sso.mjs` passed 10/10 checks on 21/10/2026.
It uses Keycloak 26.8.1 + JDK 25, a separate PostgreSQL, NestJS, PostgREST and real Chromium.
Web dev uses a Vite proxy straight to the API, so it does not replace APISIX/n8n acceptance.
Use a dedicated Keycloak distribution for tests only; the realm is copied into the import folder.
Download the official ZIP and compare the release SHA-256 before extracting; never use a Keycloak installation
that holds operational configuration/data. Install dependencies, build API/web and install Chromium as described
above before running. On this Windows machine, use `npm.cmd` instead of `npm`, because PATH prefers the
`C:/Windows/System32/npm` launcher, which makes the command hang.

```powershell
$env:TEST_KEYCLOAK_HOME = (Resolve-Path .local/bin/keycloak-26.8.1).Path
$env:TEST_JAVA_HOME = 'C:/Program Files/Java/jdk-25'
$env:TEST_POSTGREST_BIN = (Resolve-Path .local/bin/postgrest-v16.4-win32/postgrest.exe).Path
node tools/testing/native-sso.mjs
```

Port 5173 must be free to match the redirect URI declared in the realm. Other ports are allocated automatically
and bound to loopback only. The harness stops its processes and databases when it finishes and stores a report
without tokens in `.local/reports/native-sso.json`.
The checks cover real PKCE, ticket/audit, roles/RLS, creating a device request in the browser and read
permissions on API/PostgREST, no horizontal overflow on mobile, refresh/logout.
The screenshots `native-sso-ticket.png` and `native-sso-device-mobile.png` show the real flow, unlike the
`web-*` fixture screenshots. The harness uses the demo accounts in the realm and a separate test database under
`.local/sso-test-*`, never an operational database.
See the [official Keycloak native guide](https://www.keycloak.org/getting-started/getting-started-zip).

## 7. Enabling OTP for demos (W3-07)

By default the realm `infra/keycloak/realm-dxdesk.json` does NOT enable OTP: the harness
`tools/testing/native-sso.mjs` and CI acceptance sign in with the password grant (direct access); adding
`CONFIGURE_TOTP` to the `requiredActions` of the 4 demo users in the standard realm would break those flows. OTP is
therefore an optional profile, enabled for demos and disabled when running the harnesses.

Option 1 — enable/disable on a running stack with `kcadm.sh` (recommended; keeps data):

```sh
set -a; . ./.env; set +a
docker compose --env-file .env -f infra/compose/docker-compose.yml exec keycloak \
  /opt/keycloak/bin/kcadm.sh config credentials --server http://127.0.0.1:8080 \
  --realm master --user "$KEYCLOAK_ADMIN" --password "$KEYCLOAK_ADMIN_PASSWORD"

# Look up the demo user's id (the UUID in the output):
docker compose --env-file .env -f infra/compose/docker-compose.yml exec keycloak \
  /opt/keycloak/bin/kcadm.sh get users -r dxdesk -q username=employee.a

# Enable CONFIGURE_TOTP (replace <ID> with the UUID; the Keycloak REST API also accepts the username here):
docker compose --env-file .env -f infra/compose/docker-compose.yml exec keycloak \
  /opt/keycloak/bin/kcadm.sh update users/<ID> -r dxdesk -s 'requiredActions=["CONFIGURE_TOTP"]'

# Remove the enrolment requirement; this does not delete an OTP credential already configured:
#   ... update users/<ID> -r dxdesk -s 'requiredActions=[]'
```

On that user's next browser sign-in, Keycloak starts with a screen for scanning the QR code with an authenticator
app before letting them into the application; later sign-ins ask for a 6-digit TOTP code (30-second period,
HmacSHA1 — declared in both realm files). To reset a user who has already scanned the QR code, delete the user's
TOTP in the Admin Console (Credentials section) and start again.

Option 2 — a clean machine/CI with OTP enabled for all 4 users: the alternative realm
`infra/keycloak/realm-dxdesk-otp.json` (a copy of the standard realm with `requiredActions` added), loaded through
an overlay compose file:

```sh
docker compose --env-file .env \
  -f infra/compose/docker-compose.yml \
  -f infra/keycloak/compose-otp.yml up -d
```

Note: import only creates the realm when it does not exist yet (see [Migrations and upgrades](#10-migrations-and-upgrades)),
so this option is for a clean machine or after `down -v`; for a running stack use option 1.

M2 acceptance item 1 ("SSO + OTP sign-in, create a VPN ticket with a screenshot"): enable OTP for `employee.a`
with option 1, sign in to the web app through Keycloak in a browser, scan the QR code with any TOTP app
(FreeOTP/Authenticator), enter the code, create a VPN ticket with a screenshot attached, and check that the ticket
is in the `new` state and has a `ticket_events` record. To show the harness is not broken: disable the OTP
credential of the test account in the Admin Console (or use another user without OTP) and run
`node tools/testing/native-sso.mjs`. Removing requiredActions alone does not disable a registered TOTP.
The commands above have not been run for real — the development machine has no Docker yet, so all
`docker compose exec ... kcadm.sh` commands are **awaiting verification on Docker/CI**; the syntax follows the
Keycloak 26 kcadm documentation.

## 8. Following request logs through APISIX

- `docker compose --env-file .env -f infra/compose/docker-compose.yml logs apisix` — APISIX error/runtime logs
  (the image writes error.log to stdout; there is no curl in the container).
- `docker compose ... exec apisix cat /usr/local/apisix/logs/access.log` — the default APISIX access log records
  every request through the gateway (with its request id); no logging plugin is needed.
- The `/api/*` route has `limit-req` (30 req/second/source, burst 10, returns 429).
  APISIX checks JWTs with `openid-connect` for `/api/*` and `/rest/*`: RS256, public keys synced from JWKS,
  issuer and audience `dxdesk-api` (ADR 0009).
  The API and PostgREST also verify the signature themselves. `/api/health` has its own public route.
  The rate limit configuration is not runtime acceptance of 429.

## 9. Metabase reports (W5-06)

Set `COMPOSE_PROFILES=full` in `.env`, then run `make up` (or `node scripts/dxdesk.mjs up`).
The runner creates the Metabase internal account, configures a read-only PostgreSQL source and loads the
dashboard and questions from `infra/metabase/dashboard.mjs`. Metabase has its own database for configuration and
runs at `http://localhost:18031`. Passwords and signing keys live in `.env`.
The dashboard for Managers is at `/bao-cao`. The OSS edition uses signed embed URLs valid for 5 minutes, per
[ADR 0008](adr/0008-sso-keycloak-cho-ung-dung-co-san.md).

Reports are aggregated in the Vietnam time zone. The manual rate is provisionally the number of `status_changed`
events performed by people divided by the total number of status change events in the week.
Self-service counts come from the W5-08 view. VPN measurements only appear after the scenario has been loaded into
the demo DB according to the [data card](data/README.md).
The VPN card displays only six measurements computed from stored tickets and resolution events. A later
unrelated synthetic import does not hide the most recent complete VPN scenario. Historical fixtures may only
be loaded into a `dxdesk_demo*` or `dxdesk_test*` database; do not bypass that guard to populate a live `dxdesk`
database. See [the data card](data/README.md) for the review dataset and its fixed reference time.

### AI interpretation in operational reports

In the full profile, Managers can open **Báo cáo vận hành** and select **Phân tích số liệu**.
It uses the same server-side chat connection as the assistant: `AI_API_BASE_URL`, `AI_API_KEY` and
`ASSISTANT_CHAT_MODEL` in the ignored local `.env`. No embedding provider is required for reports.
Run the normal migration/upgrade procedure to apply migration 039, then rebuild/restart the API and web.
No additional provider subscription, container or JavaScript dependency is introduced.
If the gateway key expires, update it locally and restart the API; the SQL cards and Metabase still work.
Only aggregate statistics are sent to the configured gateway. See [API contract](api/contract.md#ai-interpretation-of-sql-reports)
for access scope, metric definitions, limits and failure behavior. Do not commit keys or provider responses.

## 10. Migrations and upgrades

Migrations have checksums and the ledger `migration_meta.applied`, and each file is applied atomically.
Never edit a file that has already run in a shared environment; add a new migration instead.
`node scripts/dxdesk.mjs migrate` applies changes and reloads the PostgREST schema.
Do not use `make reset` to update the schema, because it deletes data.

When upgrading from the old Tier 1 skeleton, add the new variables from `.env.example` to `.env`.
The runner creates `api_login` for an old database if it is missing. The Keycloak realm is imported only when the
realm does not exist: for an old realm, add the audience mapper `dxdesk-api` to the `dxdesk-web` client in the
Admin Console, or deliberately import into a new demo database.
Never delete the Keycloak volume just to update configuration.

## 11. Backup and restore (W7-01)

### 11.1 Scope

| Included in the backup | How it is taken |
|---|---|
| DX-Desk database (tickets, history, outbox, device requests, assistant conversations), Keycloak (users, OTP, clients), n8n (workflows, execution history) | `pg_dump -Fc --create` inside the `postgres` container |
| PostgreSQL roles of the main cluster (`api_login`, `authenticator`, `ticket_automation`…) with password hashes | `pg_dumpall --roles-only` |
| Mattermost, Wiki.js, Metabase (when the profile runs these services) | `pg_dump` inside each application's own database container |
| Attachments and PDF records in SeaweedFS | archive of the `seaweedfs-data` volume; writing services are paused during the same backup window so the databases match the files |

Not included in the backup, and limits on restore:

- **`.env` and all secrets** (download URL signing key, n8n encryption key, Mattermost bot token, database
  passwords). Keep a separate copy of `.env` somewhere safe, apart from the backup folder. A restore must use the
  **same `.env`** as the backup. With a different `.env`: database role passwords revert to the old values, n8n
  cannot decrypt credentials and old download URLs stop working.
- The assistant's Qdrant index: rebuilt from Wiki.js on `up` (`wiki-index`).
- ClamAV virus signatures: downloaded again when the container starts.
- Files uploaded in Mattermost (volume `mattermost-data`): DX-Desk only sends text notifications, never files.
- Backups sit on the same machine as the stack: losing the machine loses the backups too. Copy the backup folder to
  another machine (see the schedule below).

### 11.2 Backup

```sh
node scripts/dxdesk.mjs backup     # or: make backup
```

- **Location:** each run creates a folder `dxdesk-<UTC timestamp>` in `BACKUP_DIR` (default `.local/backups`, already in `.gitignore`). The folder has a `manifest.json` with the SHA-256 of each file, the commit and the PostgreSQL/SeaweedFS versions.
- **Retention:** keeps the newest `BACKUP_KEEP` complete backups (default 7) and deletes older ones.
- **Space check:** before running, the command compares free space with the data size plus 20% and 256 MiB. If there is not enough, it stops without writing anything.
- **Log:** the result of each run (success or failure) is appended to `BACKUP_DIR/backup.log`. A failure midway deletes the incomplete folder.
- **Maintenance window:** the API, PostgREST, Keycloak, n8n, Wiki.js, Mattermost, Metabase and running AI processes are paused before the database dumps. During the backup nobody can sign in, create tickets or upload files; schedule it for a quiet time. Services that were running are started again even if a dump fails.
- **No overlap:** a lock per Compose project stops two backup/restore commands from running at the same time. A backup name clash within the same second reports an error and keeps the existing backup. If the process was killed, make sure no command is still running before removing the lock folder named in the error.
- **Restore:** checks that every database for the profile, the roles and SeaweedFS are present; database names must match `.env`. It verifies checksums and test-reads every dump/archive before stopping or deleting data. A SQL error while restoring roles stops the restore before any database is dropped.

Backups contain all user data and database password hashes, so they must be stored where only operators can read
them.

Daily schedule on an Ubuntu VPS (ADR 0010), running at 02:15 and then copying to another machine:

```sh
crontab -e
15 2 * * * cd /opt/dx-desk && /usr/bin/node scripts/dxdesk.mjs backup >> .local/backups/cron.log 2>&1 && rsync -a --delete .local/backups/ sao-luu@<other-machine>:/srv/dxdesk-backups/
```

On Windows (dev machine), run in PowerShell:

```powershell
schtasks /Create /SC DAILY /ST 02:15 /TN "DX-Desk backup" /TR "cmd /c cd /d D:\path\to\dx-desk && node scripts\dxdesk.mjs backup >> .local\backups\cron.log 2>&1"
```

Every week, read the last line of `backup.log` and test-restore one backup as described below.

### 11.3 Restore

The restore command **deletes and replaces** all databases and attachments of the current Compose project:

```sh
node scripts/dxdesk.mjs restore .local/backups/dxdesk-20261128T074943Z --xac-nhan
node scripts/dxdesk.mjs up
# or: make restore BACKUP=.local/backups/dxdesk-20261128T074943Z && make up
```

What the command does:

1. Verifies the SHA-256 of every file against the manifest and checks that the PostgreSQL major version matches the stack. A corrupt file stops it before anything is deleted.
2. Stops every service and starts only the database containers again.
3. Recreates the roles, then for each database: `DROP DATABASE … WITH (FORCE)` and `pg_restore --create --exit-on-error`.
4. Replaces the SeaweedFS volume content with the archive.
5. Runs `up` to start the remaining services. `up` does not change `.env` when the secrets already exist.

Rehearse in an isolated environment without touching running data. Stop the main stack with `down` to free the
ports; this keeps the volumes. Then restore into a different Compose project:

```sh
node scripts/dxdesk.mjs down
COMPOSE_PROJECT_NAME=dxdesk-restore node scripts/dxdesk.mjs restore <folder> --xac-nhan
COMPOSE_PROJECT_NAME=dxdesk-restore node scripts/dxdesk.mjs up
COMPOSE_PROJECT_NAME=dxdesk-restore node scripts/dxdesk.mjs verify
docker compose -p dxdesk-restore --env-file .env -f infra/compose/docker-compose.yml down -v   # deletes only the rehearsal project
node scripts/dxdesk.mjs up
```

Rehearsal result on 28/11/2026 (commit `a96cc05` plus the W7-01 changes, `full` profile):

- Backup: 3.3 MiB, 40–45 seconds.
- Restore: 74 seconds.
- Compared with the original stack: 11 tables across 6 databases had matching row counts (68 tickets, 373 events, 20 files, 57 Keycloak users, 367 Mattermost posts…).
- 3 attachments downloaded through the API had the same SHA-256 as the originals.
- `agent.1` could sign in, and `verify` passed 15/15.

## 12. Troubleshooting

- **Old volumes out of step with `.env` or the current realm.** The realm is imported only when it is created;
  a Keycloak volume from before week 3 may lack the `api-audience` mapper of `dxdesk-web` (APISIX returns 403
  "required audience claim not present"). Likewise, a Mattermost volume keeps the old admin password/bot token if
  `.env` was regenerated. The cleanest fix on a dev machine is `make reset` (deletes data); otherwise fix the mapper
  in Keycloak by hand, reset the password with `mmctl --local user change-password`, then remove
  `MATTERMOST_BOT_TOKEN` from `.env` so `up` issues a new token. Passwords of the demo users
  (`agent.1`, `manager.1`…) need no manual fix: every `up` tries to sign in with `MATTERMOST_DEMO_PASSWORD` and
  resets it only when rejected.

- `401` after sign-in: check that the token issuer matches `KEYCLOAK_PUBLIC_URL/realms/dxdesk`, the audience
  includes `dxdesk-api` and JWKS has been synced; never print tokens in reports.
- `403` when creating Critical: only Managers may. Employees/Agents must pick another level.
- `404` on a ticket: the record does not exist or you have no read permission.
- Database not ready: check the postgres logs, the migration checksums and the API role.
- Keycloak already has an old realm: importing a new file does not update an existing realm.
- Web cannot connect: confirm `node scripts/dxdesk.mjs ps`, the Keycloak URL and port 9080.
- No `make` on Windows: use the Node commands above.
- npm 11.2 fails with `edgesOut` when updating dependencies: use `npx --yes npm@11 install`
  to run a newer npm 11 temporarily. `npm ci` from the lockfile has been verified on this machine.
- Windows reports EPERM on `.node` libraries: stop the project's Vite/test watchers before `npm ci`.

`node scripts/dxdesk.mjs down` stops the stack and keeps the volumes.
Development ports bind to localhost. For Internet deployment, use the existing public deployment overlay,
HTTPS proxy and secret/URL preflight described in [operations](van-hanh.md#37-deploying-the-internet-version-w6-06).
Do not expose the development configuration directly.

## 13. AI assistant (`full` profile)

### 13.1 Semantic Wiki index (W6-01)

The `full` profile runs Qdrant and the `wiki-index` process inside the Compose network. The AI model runs at a
third-party provider through a standard OpenAI-compatible API, Google Gemini by default
([ADR 0011](adr/0011-mo-hinh-ai-qua-api-ben-thu-ba.md)); no model download is needed.
Choose `COMPOSE_PROFILES=full` and put the API key in `.env` (never commit it), then run `make up`:

```sh
AI_API_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
AI_API_KEY=<Gemini API key>
ASSISTANT_CHAT_MODEL=gemini-flash-latest
ASSISTANT_EMBED_MODEL=gemini-embedding-001
```

Switch to another provider that offers both chat and embeddings with the four variables above. If the gateway
only has chat, keep embeddings on a separate provider. Example local configuration (replace the placeholders,
never commit keys):

```sh
AI_API_BASE_URL=https://your-approved-gateway.example/v1/
AI_API_KEY=<chat gateway key>
ASSISTANT_CHAT_MODEL=<model ID you have called successfully>
ASSISTANT_EMBED_API_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
ASSISTANT_EMBED_API_KEY=<Gemini key for embeddings>
ASSISTANT_EMBED_MODEL=gemini-embedding-001
```

Leave the two `ASSISTANT_EMBED_API_*` variables empty to share the chat endpoint/key as before.
If the embeddings endpoint is different, you must set its own key; the client never forwards the chat key there.
Get the list with `GET <base-url>/models`, then try chat streaming, tool calls and classification JSON: a model
that appears in the list may still be disabled by the provider. Never put keys in URLs, the frontend or logs. If
the gateway is already OpenAI-compatible, connect directly; 9router is optional for protocol translation/managing
several providers and is not a model training tool.

Changing the embeddings endpoint or model creates a separate Qdrant index and reloads the six Wiki pages;
the old collection is kept. When upgrading from collection hashing by model only, wait for the new index to sync
before accepting search. Changing the chat model or rotating keys does not change the index if the embeddings
configuration stays the same. After editing `.env`, recreate `assistant`, `wiki-index` and `api` so the containers
pick up the new variables; a plain `restart` does not reload environment variables.
Reload the gateway after the API is recreated to refresh upstreams:

```sh
docker compose --env-file .env -f infra/compose/docker-compose.yml --profile full up -d --no-deps api wiki-index assistant
docker compose --env-file .env -f infra/compose/docker-compose.yml --profile full exec -T apisix apisix reload
```

Check index sync:

```sh
docker compose --env-file .env -f infra/compose/docker-compose.yml logs wiki-index
```

The content of the six support pages is sent to the provider for embedding; assistant questions and ticket
titles/descriptions (for triage suggestions) are sent too. Use only synthetic data in demos.

The process reads the six published support pages through the Wiki.js GraphQL API, checks for changes every
60 seconds and replaces old chunks in Qdrant. Hidden or deleted pages disappear from search results.
`make up` issues a Wiki key for a group limited to these six paths in the `full` profile.
Wiki.js 2.5 requires page-level manage permission for the API to read source content.
If the key expires, run `make up` again. Qdrant and the sync process have internal addresses only.

### 13.2 Scene 4 with the IT assistant (W6-03, W6-04, W6-09)

The `/tro-ly` screen stores each account's own conversations in PostgreSQL.
Choose **Cuộc trò chuyện mới** (new conversation) to start a new context. The list on the left lets you reopen,
rename and delete conversations. Deleting a conversation deletes all its messages and memory.
Reloading the page or signing in again restores the saved history.
On phones, the **Mở lịch sử hội thoại** (open conversation history) button opens this list.

On each follow-up, the server reads the history of the selected conversation only. When the history exceeds
about 48,000 characters, older turns are summarised into the conversation's memory while the most recent turns
stay in the prompt. The full history can still be loaded with **Tải tin nhắn cũ** (load older messages).
If summarising fails or is empty, the assistant still answers from the recent turns and the saved memory; the next
turn tries to summarise the original history again. Overlong summaries are capped at 12,000 characters.
Results are stored through a signed internal service channel and still follow owner permissions; a user token
that expires during an answer does not lose the answer or lock the conversation.

**Support topics:** configured in `config/doanh-nghiep/assistant.json`: network/VPN, accounts/permissions,
software, devices, ticket process and IT reports. The classifier uses the examples in the configuration, the
current conversation context and the configured chat model; out-of-scope questions are redirected to IT support.
The identity is **Trợ lý AI của DX-Desk** (the DX-Desk AI assistant); standalone self-introduction questions have
a fixed answer even when the provider is unavailable. `answer_rules` limits scope/answer style; `system_facts` is
product knowledge checked against the source (permissions, screens, 7-day reopening, SLA, devices);
`answer_examples` are short sample answers that admit unknown information. When business rules change, update the
facts and the evaluation set in the same PR. Real permissions are still checked by the API/DB; AI answers grant no
permissions. The Wiki currently has only network, account and software pages. Questions about ticket/report/device
rules use the reviewed facts and do not attach unrelated Wiki pages. When adding a new Wiki topic, update the
knowledge routing in `apps/assistant/chat.mjs` together with the page and the evaluation set.

This is inference/knowledge configuration, not retraining model weights. After changing it:

```sh
node --test apps/assistant/*.test.mjs
node tools/testing/assistant-topics.mjs
node tools/testing/assistant-answer-quality.mjs
```

The last two commands need a local key and call the real API. The 26-question classification set is in
`config/doanh-nghiep/assistant-evaluation.json`; the 12 independent answer scenarios in
`config/doanh-nghiep/assistant-answer-evaluation.json` check identity, product rules, unknown information,
figures without tools, permissions and fake instructions inside Wiki/history. The quality runner uses synthetic
data and creates no application data; it stores answers for reviewers in
`.local/reports/assistant-answer-quality.json`. Automated string checks do not replace a content review.
Restart the assistant service after changing the configuration.

Chat/classification use temperature 0 to reduce variation. When the provider returns 429/503, the client honours
`Retry-After` up to a 30-second wait per attempt; if the provider asks for a longer wait, it reports busy instead of
retrying early. **Dừng trả lời** (stop answering) also cancels the retry wait. Do not run both evaluation sets at
the same time with the same key; the answer runner spaces calls 4.5 seconds apart, which can be raised with
`DXDESK_ANSWER_DELAY_MS` (0–60000). These limits do not prevent provider quota from being used.

**Voice:** in the AI assistant, press **Nhập giọng nói** (voice input), allow the microphone and speak Vietnamese.
The prompt goes into the input box and is sent only when you press send. **Tạm dừng micro** (pause microphone)
keeps what was captured for editing; **Tiếp tục nói** (continue speaking) appends to the current content;
**Kết thúc** (finish) closes voice input. Press **Nghe câu trả lời** (listen to the answer) under a reply to have it
read aloud, with separate pause/resume/stop buttons. The microphone stops while a reply is read or a prompt is sent
so the reading is not captured. Changing conversation/leaving the page also stops voice. While waiting the screen
shows **Thinking**; the stop button works even while the conversation is being created. Received replies and
history are kept by the conversation mechanism.

Voice input uses the [browser's Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API),
which may send audio to the browser's service. It starts only after the microphone button is pressed and
permission is granted; DX-Desk stores no audio. It needs a supporting browser and HTTPS/localhost. If unsupported
or the microphone is denied, typing still works. Read-aloud uses voices available on the device; without a
Vietnamese voice the browser picks the default voice. No extra speech service key is needed.
The **Dừng trả lời** button keeps what was received and lets you keep sending. A conversation processes one turn at
a time. After a process failure, the pending turn is reopened after the 5-minute lease.
A message accepts at most 8,000 characters. Enter sends and Shift+Enter adds a new line.

Acceptance for create/rename/delete, continuous context, reloads and isolation between accounts:

```sh
node tools/testing/assistant-conversations.mjs
```

In the `full` profile, with `AI_API_KEY` set and the Wiki index ready, open **Trợ lý AI** from the Desk menu.
Enable Mattermost and the demo outbox to check the manager's task notifications.

```sh
npm ci --prefix tools/testing
npx --prefix tools/testing playwright install chromium
node tools/testing/week6-assistant.mjs
```

The acceptance run creates tickets and tasks on the demo stack. The Employee asks about VPN, tries cancelling and
confirms a ticket. The Manager compares the number of VPN tickets across two matching time ranges and confirms the
task. The Agent opens the new ticket, edits the proposal and checks the history.

## Versioned application images (GHCR)

For deployment without local application compilation, follow [container-images.md](container-images.md).
Set `DXDESK_IMAGE_TAG` only after all four images of that version are published. The standard runner uses the
image overlay and `--no-build`; leaving the tag empty keeps the default source build. Both paths package the
Agent and Wiki indexer, preserve the private `.env`, and apply the existing migrations. No new release is created.
