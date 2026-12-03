# 0001. APISIX in standalone mode

- Status: Decided
- Date: 19/10/2026
- Recorded by: TV1 (Platform and DevOps)

## Context

Apache APISIX is the API gateway and the single entry point of Tier 1 (`http://localhost:9080`). Every call to PostgREST (`/rest/`) and to n8n webhooks (`/webhook/`) goes through it.

APISIX can store route and plugin configuration in two ways:

- **Traditional mode**: configuration lives in etcd and is changed through the Admin API or the APISIX Dashboard.
- **Standalone mode**: configuration is read from a YAML file, without etcd.

Project constraints:

- The implementation plan requires APISIX routes and plugins to be exported to files and kept in the repository (PoF criterion: configuration as code).
- Someone outside the team must be able to build the system on a clean machine with `cp .env.example .env && make up`, without editing any other file by hand.
- Tier 1 already has 7 services; the team has only 3 people and the submission deadline is 06/12/2026.

## Decision

Run APISIX in standalone mode with `config_provider: yaml`.

- `infra/apisix/config.yaml`: `deployment.role: data_plane`, `config_provider: yaml`.
- `infra/apisix/apisix.yaml`: all routes and plugins. The file must end with the line `#END`.
- Both files are bind-mounted read-only into the `apisix` container (`infra/compose/docker-compose.yml`). The image version is pinned through `APISIX_VERSION` (currently `3.19.0-debian`).
- No etcd, no Admin API.

## Options considered

| Option | Pros | Cons | Conclusion |
|---|---|---|---|
| Traditional (etcd + Admin API) | Routes can be edited at runtime; Dashboard available | Extra etcd service; configuration lives in a database rather than the repository; a route-loading step is needed after `make up` | Rejected |
| Standalone (YAML) | No extra service; routes are a file reviewed through pull requests; `make reset` returns exactly to the repository state | No Admin API or Dashboard; changing routes means editing the file | Chosen |

## Result

- Tier 1 runs with 7 healthy services (commit `9b1f401`), including `apisix`.
- Three routes exist: `healthz` (plugin `mocking`, used for the healthcheck), `rest` (rewrites `/rest/*` to `postgrest:3000`), `n8n-webhook` (`/webhook/*` to `n8n:5678`).
- The container healthcheck calls `/healthz` through bash's `/dev/tcp`, because the APISIX image has no `curl`.

## Consequences

- **Route changes follow the normal process**: edit `infra/apisix/apisix.yaml`, open a pull request, CI checks it. Nobody can edit routes directly in a running environment.
- **Work item W3-07** (openid-connect, rate limiting, logging) is also an edit to `apisix.yaml` and needs no Admin API.
- **No Dashboard**: the team has no UI to view or edit routes and must read the YAML file directly.
- **Invalid YAML breaks the whole gateway** rather than a single route; the file must be checked before merging (see the follow-up below).
- **No shared configuration across several APISIX nodes**: acceptable because the competition product runs a single node. Scaling out later requires revisiting this decision in a new ADR.
- **Token verification is not at APISIX yet**: APISIX currently only routes and passes the token through unchanged; PostgREST verifies the signature itself (see `scripts/sync-jwks.sh`). Moving this into APISIX belongs to W3-07, not to this decision.

## Follow-up / not yet verified

- ~~Add an `apisix.yaml` syntax check to CI.~~ Done: the job `kiểm tra apisix.yaml` runs `scripts/check-apisix.sh`, loading the file with the exact APISIX image from `.env.example`. Tested locally with four broken files: a missing `#END`, invalid YAML syntax and a non-existent plugin are blocked; an invalid `upstream.type` value is still accepted by APISIX (it only errors when a real request hits the route), so this check does not catch that kind of error.

## Configuration reload trial (20/10/2026)

Environment: Docker Desktop on Windows 11, APISIX 3.19.0, `apisix.yaml` bind-mounted read-only. Each attempt added or removed a temporary route `/reload-test` (plugin `mocking`) and then called `GET http://localhost:9080/reload-test`, without restarting the container.

| How the file was changed | Result | Time to take effect |
|---|---|---|
| Overwrite in place (same inode) | Route appears; log shows `config file ... apisix.yaml reloaded` | about 0.5 seconds |
| Remove the route by overwriting in place | Back to 404 | about 0.6 seconds |
| Write a temporary file and rename it over the original (new inode, as many editors do) | Route appears | about 1 second |
| Remove the route by replacing the file as above | Back to 404 | about 1 second |

Conclusion: edits to `infra/apisix/apisix.yaml` take effect after about one second without `docker compose restart apisix`, even when the editor replaces the file with a new inode. Only one temporary route was tested; Linux and macOS were not tested, nor was a file with syntax errors. After the trial, `apisix.yaml` was restored to the repository content (`git diff` empty).
