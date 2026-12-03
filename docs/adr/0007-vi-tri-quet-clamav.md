# 0007. Where ClamAV scans attachments

> Update 30/10/2026: the trial log below is kept. The current version uses the internal Filer HTTP port
> 8888, JSON/base64 buffered in RAM and a pending intent before the PUT (006).
> The HMAC-signed read path through the API (007) has a 120-second TTL and is not an S3 presigned GET;
> see the API contract and ADR 0009. Real ClamAV/EICAR passed in CI on PR #4; week 3 CI added
> browser OTP/upload/download. Arguments about the lockfile are not to be taken as a technical limit.

- Status: Decided (QĐ-3) — awaiting runtime verification with EICAR on the Docker stack
- Date: 27/10/2026
- Recorded by: TV1 (Platform and DevOps)
- Plan code: W3-06, TN-03, QĐ-3

## Context

Week 3 adds ticket attachment uploads: binary objects live in SeaweedFS (S3), metadata lives in the `attachments` table (`db/migrations/001_schema.sql`): `size_bytes` capped at 10 MiB, `object_key`, `content_type` and `scan_status` with four values `pending / clean / infected / failed` — the design reserved a place for scan results from week 2. ClamAV (`clamav/clamav:1.5.4`) is a mandatory Tier 1 service in `infra/compose/docker-compose.yml`, but nothing called it yet.

Competition requirement (section 5.2 W3-06, M2 criterion 3): "Uploading the EICAR file is blocked; a valid file can only be opened through a signed URL". TN-03 must answer where the virus scan goes — at the APISIX gateway, in a service in front of SeaweedFS, or inside the Service Desk API.

Constraints:

- G4: one 16 GB demo machine runs all of Tier 1 (7+ services). clamd keeps the virus database resident in RAM between scans (official ClamAV documentation: "clamd is a multi-threaded daemon..." — its serving model loads the DB once and scans many files, so each clamd process is a large resident RAM cost). Exactly ONE clamd instance is allowed.
- Configuration is source code reviewed through pull requests (ADR 0001): APISIX runs standalone, without the Admin API, with everything in `infra/apisix/apisix.yaml`.
- A team of 3, deadline 06/12/2026; options that can be verified with EICAR in CI are preferred.

## Official documentation basis

- APISIX: blocks large bodies by default — the Apache APISIX security-threat-model documentation describes the nginx-level `client_max_body_size`, with the project shipping 1m (1 MiB). The 10 MiB attachment cap from `attachments.size_bytes` EXCEEDS this default: scanning at the gateway would require raising the gateway's own nginx body limit (the official `client-control` plugin only sets the max body size and does not scan content). Searching the Plugin Hub and the official plugin documentation (apisix.apache.org, 27/10/2026): no virus/clamd scanning plugin is listed; doing it at the gateway means writing a custom Lua plugin (lua-resty + chunked INSTREAM) — beyond what a student project without Docker on its machine can verify.
- ClamAV: the ClamD Protocol documentation (docs.clamav.net) states that path-based scan commands are resolved by clamd, not by the client; a remote TCP client wanting to scan its local files streams the contents with INSTREAM, and the total streamed size must not exceed `StreamMaxLength` in clamd.conf. In other words: scanning BY PATH requires clamd to open the file (a volume shared between containers), whereas scanning BY STREAM needs only TCP 3310 inside the compose network — the file need not exist anywhere. GitHub Cisco-Talos/clamav (issue #1424) confirms that clamd writes INSTREAM data to a temporary file and then scans it — acceptable for files ≤ 10 MiB.
- SeaweedFS: the maintainer confirmed full support for presigned requests in an official repository discussion (seaweedfs/discussions/4401) — time-limited signed URLs for upload/download are usable; a prerequisite for "a valid file can only be opened through a signed URL".

## Decision

**Option (c) is chosen: the Service Desk API scans through clamd TCP (INSTREAM) before writing the file to SeaweedFS.**

Agreed flow (code in `apps/api`, implemented by TV2; the infrastructure wiring is already in the repository):

1. The browser calls `POST /api/tickets/:id/attachments` through APISIX with the JSON body `{file_name, content_type, content_base64}` (binary file ≤ 10 MiB per the CHECK on `attachments.size_bytes`; base64 inflates by ~1.33 times, so the JSON reaches ~13.98 MB). Correction during W3-06 implementation: the gateway does **not** forward without limit — APISIX ships `client_max_body_size: 1m`, so `infra/apisix/config.yaml` must raise it to `20m`, otherwise valid files are blocked with 413 before clamd can scan them. The API still owns the business size cap (10 MiB of decoded bytes) and the safety ordering.
2. The API receives the JSON/base64 in RAM, decodes the Buffer and sends it chunk by chunk via INSTREAM/TCP
   to clamd:3310. This is not streaming upload from the browser; the engine may use its own temporary file.
3. clamd reports clean → write the pending intent to the DB first, PUT to the Filer HTTP port 8888
   with a server-generated object_key, then complete the metadata as clean (migration 006).
   EICAR is an infected result and never takes the clean branch. If the PUT/DB fails, try a compensating DELETE;
   pending/failed metadata keeps the key for reconciliation while the service cannot complete cleanup.
4. clamd reports infected → the API returns 422 with a Vietnamese error code, **does not write to SeaweedFS**, and writes an audit record `scan_status='infected'` (the object does not exist, so it cannot be "opened through a signed URL").
5. clamd does not answer/errors → 503 + `scan_status='failed'`; the file is never served without a clean result.
6. Reading files: the API only issues short-lived presigned GET URLs to people permitted by RLS; SeaweedFS publishes no port to the host.

Wiring in the repository (changed this week): `infra/compose/docker-compose.yml` — the `api` service has `depends_on: clamav (service_healthy)` and the variable `CLAMD_ADDR: "clamav:3310"`; the `clamav` service is annotated as listening on TCP 3310 inside the internal network only, without a published host port. `infra/apisix/apisix.yaml` — the `/api/*` route still declares no `methods` so upload/PATCH traffic passes; the gateway takes on no scanning work.

## Options considered

| Option | Pros | Cons | Conclusion |
|---|---|---|---|
| (a) APISIX plugin scanning the request body | Blocks earliest, single entry point | No official ClamAV plugin (Plugin Hub 27/10/2026); APISIX's default 1 MiB body cap must be raised for 10 MiB files, putting all upload traffic on the gateway; a custom Lua plugin cannot be verified locally (no Docker); goes against the "thin gateway" philosophy of ADR 0001 | Rejected |
| (b) Scanning service in front of SeaweedFS | Clear separation of responsibilities | Path scanning forces clamd and the SeaweedFS volume onto the same host (shared volume + race condition: the object is written before clamd scans it); a reverse-proxy "in front" breaks presigned upload — the browser signs directly with SeaweedFS without passing through the proxy; adds a new service to Tier 1 and resident RAM for an intermediate layer, violating G4 | Rejected |
| (c) API scans through clamd TCP before writing | The file stays in the API's authenticated + RLS data flow; INSTREAM needs no shared volume (one clamd, no overlapping mounts); `scan_status` is written exactly as the state machine (`pending→clean/infected/failed`) already in the schema; EICAR is verified with a single API call in CI | The API takes on some infrastructure logic (light, a clamd TCP client of a few dozen lines); synchronous scanning makes upload requests slower (acceptable at 10 MiB, the default `StreamMaxLength` is much larger) | **Chosen** |

## Result

- The decision is written as code: compose (CLAMD_ADDR, depends_on, internal clamd comment), apisix.yaml (the W3-07 audit header states that the gateway does not scan). The development machine has no Docker yet, so:
  - `node -e "yaml.parse(...)"` (package `yaml` 2.9.1 in `tools/testing/node_modules`) on the 4 YAML files — OK, the `#END` marker is still on the last line of `apisix.yaml`.
  - `node tools/testing/check-config.mjs` — PASS (service references in routes, all `${}` variables present in `.env.example`, realm + package lock).
  - `scripts/check-apisix.sh` (loading with the real APISIX image) and `docker compose config -q` — **awaiting CI/Docker**.
- EICAR verification (clamd scanning the 68-byte EICAR string through the same INSTREAM flow the API uses) — **awaiting CI/Docker**.

## Consequences

- Easier: M2 acceptance item 3 needs only one API call + one presigned GET; a single clamd fits the G4 budget.
- Required at the gateway (correction during implementation): although scanning is in the API, the request body still **passes through APISIX's nginx**, and APISIX ships `client_max_body_size: 1m` (security-threat-model documentation). A 10 MiB file in base64 is ~13.98 MB of JSON, so `infra/apisix/config.yaml` must raise it to `20m`; otherwise valid files are blocked with 413 before reaching clamd. This value is only truly verified with the APISIX image in CI (`scripts/check-apisix.sh` loads `config.yaml` too and fails when the log contains `[error]`) — the development machine has no Docker.
- Harder: the API must turn clamd timeouts into 503 + `failed` (poka-yoke); the API's multipart cap must be 10 MiB to match the DB CHECK; it is not yet verified that the `clamav/clamav:1.5.4` image defaults to `TCPAddr 0.0.0.0` in the docker network — if not, clamd configuration environment variables must be added in week 4 (`awaiting Docker`).
- Next: TV2 HAS written the endpoint `POST /api/tickets/:id/attachments` (clamd INSTREAM client via `CLAMD_ADDR`, PUT to the SeaweedFS filer via `SEAWEEDFS_ENDPOINT`, metadata written through `private.record_attachment` in migration 004 — mapping clean→201, infected→422 (no SeaweedFS write), timeout/error→503); unit tests + 10 integration tests are green with FAKE clamd/SeaweedFS on REAL PostgreSQL, but the real ClamAV engine has NOT run yet — **still awaiting CI/Docker**: verifying the 68-byte EICAR on a real `clamd:3310`, issuing presigned GETs (W3 checklist), and measuring clamd's actual RAM on the demo machine for the TN-05 record.

## Official references

- Apache APISIX — Security Threat Model (default `client_max_body_size` 1m): https://apisix.apache.org/docs/apisix/security-threat-model/
- Apache APISIX — client-control plugin (body limit only, no virus scanning) and Plugin Hub: https://apisix.apache.org/docs/apisix/plugins/client-control/ , https://apisix.apache.org/plugins/
- ClamAV — ClamD Protocol (paths opened by clamd; TCP clients stream content with INSTREAM; `StreamMaxLength` cap): https://docs.clamav.net/manual/Usage/ClamdProtocol.html
- ClamAV — Scanning: https://docs.clamav.net/manual/Usage/Scanning.html
- Cisco-Talos/clamav issue #1424 (INSTREAM writes a temporary file, then scans): https://github.com/Cisco-Talos/clamav/issues/1424
- SeaweedFS — presigned request support (maintainer's answer): https://github.com/seaweedfs/seaweedfs/discussions/4401
