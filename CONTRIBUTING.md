# Contributing guide

This guide is for team members who change DX-Desk code, configuration or documentation.
For installation and operations see the [README](README.md) and [docs/cai-dat.md](docs/cai-dat.md);
the documentation index is [docs/README.md](docs/README.md).

## Table of contents

1. [Setting up](#1-setting-up)
2. [Workflow](#2-workflow)
3. [Commit messages](#3-commit-messages)
4. [Tests before opening a pull request](#4-tests-before-opening-a-pull-request)
5. [Mandatory technical rules](#5-mandatory-technical-rules)
6. [License headers](#6-license-headers)
7. [Documentation](#7-documentation)
8. [Definition of done](#8-definition-of-done)

## 1. Setting up

- Git, Docker Engine with Compose v2, Node.js `>=22.12`.
- GNU Make is optional. On Windows use `node scripts/dxdesk.mjs <command>`, which runs the same runner as `make`.
- To run the local check gates: `reuse` (`pip install reuse`) and `shellcheck`.

First start of the stack:

```sh
cp .env.example .env
node scripts/dxdesk.mjs up       # or: make up
node scripts/dxdesk.mjs verify   # checks Keycloak, APISIX, API, PostgREST, n8n
```

Test accounts and passwords are in the README. There is no `package.json` at the repository root:
each package has its own lockfile, so run npm with `--prefix` (for example `npm ci --prefix apps/api`).

## 2. Workflow

1. **Issue.** Every piece of work is an Issue, created from the *Planned task* template (code `W<week>-<number>`,
   for example `W6-15`) or the *Bug report* template. Add the week label and the space label (H, P, D, I,
   platform, PoF).
2. **Development branch.** Each member works on their own `develop-<name>` branch
   (for example `develop-secnv`). Sync with `main` before starting, then develop, fix, build and test on
   that branch. Never rename or delete someone else's branch.
3. **Commit** following [Commit messages](#3-commit-messages). Squash small fixes to the same feature
   before handing over.
4. **Hand-over branch.** Publish `feature/<feature-name>` only when the feature is complete, builds and passes
   its tests. Do not push unfinished work to a feature branch. For further changes go back to
   `develop-<name>`, test, then update the feature branch with commits of the right scope.
5. **Pull request** into `main` using the template, with `Closes #<number>`. At least one reviewer and a green
   CI are required. `main` is the integration branch; never push to it directly.

CI runs for every pull request and on pushes to `main`, `feature/**` and the `develop-*` branches declared in
[.github/workflows/ci.yml](.github/workflows/ci.yml). A green build or a ticked checkbox is not acceptance:
in the pull request, record the SHA you ran and the evidence (commands, results, reports in `.local/reports/`
or CI artifacts).

## 3. Commit messages

Follow [Conventional Commits](https://www.conventionalcommits.org/). The team writes commit messages in
Vietnamese:

```text
<type>(<scope>): <short description, lower case, no final period>

- What changed and why, one point per line.
- Which documents/tests were updated.
```

- Types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`.
- Scope is the affected area: `web`, `api`, `db`, `infra`, `config`, `scripts`, `docs`…;
  join several areas with a comma, for example `feat(web,config): …`.
- Put the task code at the end of the subject line when there is one, for example `(W6-15)`.
- Each commit is one meaningful change, together with its tests and documentation.

## 4. Tests before opening a pull request

Run the commands for the parts you changed; CI runs everything again.

| Changed | Command |
|---|---|
| Anything | `reuse lint` |
| `apps/api` | `npm ci --prefix apps/api && npm test --prefix apps/api` |
| `apps/web`, `apps/device-request` | `npm ci --prefix apps/<app> && npm run build --prefix apps/<app> && npm test --prefix apps/<app>` |
| `db/` (migrations, policies), state machine | build `apps/api`, then `npm ci --prefix tools/testing && npm run integration --prefix tools/testing`; `node tools/testing/migration-test.mjs` (needs `psql`) |
| `config/` | `node scripts/dxdesk.mjs config validate`, `npm run check --prefix tools/testing` |
| `infra/compose`, `.env.example` | `docker compose --env-file .env -f infra/compose/docker-compose.yml [--profile full\|demo-light] config -q` |
| `infra/apisix` | `sh scripts/check-apisix.sh`, `node tools/testing/gateway-test.mjs` |
| `scripts/*.sh`, `infra/postgres/init/*.sh` | `shellcheck` |
| New dependency | `npm audit --omit=dev --audit-level=high` in that package |
| Flows on a real stack | `node scripts/dxdesk.mjs verify`; automation: `node tools/testing/week4-stack.mjs` |

`make test` builds and runs the unit tests of all three applications.

Notes:

- Stack acceptance tests change shared state (they restart n8n and temporarily change the SLA policy).
  Never run two of them against the same stack at once.
- `make reset` deletes all volumes and data.

## 5. Mandatory technical rules

- **Never edit an applied migration.** Applied migrations are checksummed in `migration_meta.applied`.
  To change the schema, add a new file with the next number in `db/migrations/` (policies in `db/policies/`).
- **Authorization lives in PostgreSQL RLS**, not in application code. The API reaches the database through
  `Database.asUser` / `asAutomation` (`apps/api/src/database.ts`); never add a path that bypasses RLS.
- **The ticket state machine exists twice** and both copies must match 1:1: `apps/api/src/state-machine.ts`
  and the `private.ticket_transitions` table in the migrations. Change one, change the other; the integration
  tests fail when they diverge.
- **Error messages** returned to users are fixed Vietnamese sentences (mapped in `apps/api/src/app.ts`).
  Raw PostgreSQL messages or SQL must never reach the client.
- **Gateway:** edit `infra/apisix/apisix.yaml`. `runtime.yaml` is generated by `scripts/render-gateway.mjs`;
  never edit it by hand.
- **Mattermost notifications** carry only the event kind and IDs; no titles, descriptions, requester data
  or links.
- **Docker images** are pinned in `.env.example`; never use `latest`.
- **Secrets:** never commit real values. `.env.example` holds sample values only.

## 6. License headers

Every new source file starts with the SPDX lines followed by the Apache License 2.0 notice, in the comment
syntax of its language. TypeScript and JavaScript example:

```text
// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
//
// Copyright 2026 TLU-OpenCoreSQN (https://github.com/TLU-OpenCoreSQN/dx-desk)
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
```

Use `#` for shell, YAML, Makefile, Dockerfile and `.env` files, `/* … */` (with ` * ` lines) for CSS and
`<!-- … -->` for HTML. Copy the header from an existing file of the same type.

- **Exception — database migrations and policies** (`db/migrations/*.sql`, `db/policies/*.sql`) carry only the
  two SPDX lines (`-- SPDX-FileCopyrightText: …`, `-- SPDX-License-Identifier: Apache-2.0`). The migration
  runner checksums the whole file, so the header of an applied file must never change.
- JSON, Markdown, `.gitkeep`, `.gitignore`, `LICENSE`, `COPYRIGHT.txt`… are declared in [REUSE.toml](REUSE.toml)
  and need no header.
- Other files that cannot carry a comment (images, CSV…) or that use a license other than Apache-2.0
  (wiki articles CC BY 4.0, data CC0-1.0) must be added to `REUSE.toml`.
- New third-party components go into [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) and
  [COPYRIGHT.txt](COPYRIGHT.txt). Check their license against the [OSI list](https://opensource.org/licenses).
- Check with `reuse lint`.

## 7. Documentation

Documentation is written in English, except `README.vi.md` (the Vietnamese README) and the knowledge articles
in `docs/wiki/`, which are user content. Update documentation in the same pull request as the code:

- Installation or operations changes: `README.md`, `README.vi.md`, `docs/cai-dat.md`.
- API changes: `docs/api/contract.md` and `docs/api/openapi.yaml`.
- Changes that users or operators notice: add a line to the `[Unreleased]` section of
  [CHANGELOG.md](CHANGELOG.md) (groups Added / Changed / Fixed…, starting with the task code).
- Architecture decisions: create `docs/adr/NNNN-name.md` from the [template](docs/adr/0000-mau.md), next number.
- Naming and diagram conventions in `docs/`: see [docs/README.md](docs/README.md#5-conventions).

## 8. Definition of done

- [ ] Code merged into `main` through an approved pull request, CI green.
- [ ] New files carry the license header or are declared in `REUSE.toml`.
- [ ] Runs on a clean machine with `cp .env.example .env && make up`, without editing any other file by hand.
- [ ] New business rules have automated tests.
- [ ] README, `docs/`, OpenAPI and CHANGELOG updated where needed.
