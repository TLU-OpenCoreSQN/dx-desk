<!--
SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
SPDX-License-Identifier: Apache-2.0
-->

# Open source license review of libraries and tech stack

> **Follow-up for the current source:** API builds now generate a locked runtime notice inventory and
> include it in the image. Reviewed MIT supplements cover fontkit/dfa/brotli and preserve Brotli's Google
> Apache notice; see [API legal records](../apps/api/legal/README.md). This closes that specific packaging
> gap, not every item below. The original audit remains historical. The contest's technology reference
> includes n8n; the team retains it as an external workflow runtime and discloses its non-OSI license.
> This is not a claim that n8n itself is OSI-approved or a written ruling by the organisers.

Review date: 02/12/2026. Subject: branch `main` at commit `98d590f`.
Purpose: check whether every component DX-Desk uses meets the mandatory requirement of the OLP PMNM 2026 rules
("open source software released under an OSI-approved license") and PoF criteria 2, 4 and 5.
The recorded licenses are listed in [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md); the project's own
copyright statement is in [COPYRIGHT.txt](../COPYRIGHT.txt).

## Table of contents

1. [Conclusion](#1-conclusion)
2. [Scope and method](#2-scope-and-method)
3. [❌ Not meeting the open source criterion](#3--not-meeting-the-open-source-criterion)
4. [⚠️ Needs confirmation or clear disclosure](#4-️-needs-confirmation-or-clear-disclosure)
5. [✅ Passing](#5--passing)
6. [Changes made after the review](#6-changes-made-after-the-review)
7. [Remaining work before submission](#7-remaining-work-before-submission)

## 1. Conclusion

Code written by the team is released under Apache-2.0, every file carries license information per REUSE, and the CI
`reuse lint` job is green. Most bundled libraries and services use licenses on the OSI list.

- **2 components are not open source:** n8n and the Google Gemini API.
- **6 items need confirmation or clear disclosure:** Docker Desktop in the installation guide, the ClamAV virus
  signature database, Mattermost's trademark terms and license, Metabase's OSS/Enterprise split, the Adobe font
  metric files in PDFKit, and the CC-BY-4.0/CC0-1.0 content licenses.
- **Everything else passes:** 12 Docker images (excluding n8n), 838 npm packages across 4 lockfiles, fonts and
  GitHub Actions.

## 2. Scope and method

| Group | Sources checked | Method |
| --- | --- | --- |
| Docker services | `infra/compose/docker-compose.yml`, `infra/compose/tn04.yml`, `.env.example`, three Dockerfiles | List every `image:`/`FROM` and compare with the upstream license of the pinned version |
| npm libraries | `apps/api`, `apps/web`, `apps/device-request`, `tools/testing` (`package-lock.json`) | Read the `license` field of each package, including transitive and dev packages; for packages without one, read the LICENSE file inside the package |
| Files in the repository | `apps/api/assets/fonts/`, `REUSE.toml`, `LICENSES/` | Check the SPDX header of every tracked file; files without a header must be covered by `REUSE.toml` |
| External services | `AI_API_*`, `ASSISTANT_*` variables, ADR 0011, external URLs in code | Search for URLs to external servers in `apps/`, `infra/`, `scripts/`, `config/` |
| CI | `.github/workflows/ci.yml` | List the actions used |

The licenses of Mattermost 12.0.1, Metabase v0.64.3 and n8n 2.44.4 were read directly from the LICENSE file at the
exact version tag on GitHub. Other components were checked against the license published by the upstream project.

## 3. ❌ Not meeting the open source criterion

### 3.1 n8n 2.44.4: the Tier 1 workflow engine

- License: **Sustainable Use License 1.0**; files with `.ee` in their name or folder fall under the n8n Enterprise
  License. Not on the OSI list.
- Main restrictions: use or modification only for internal business, non-commercial or personal purposes;
  redistribution only free of charge for non-commercial purposes.
- Impact: **high.** The brief requires the core platform to include a workflow engine, and n8n fills that role.
  Judges may consider Tier 1 not fully open source.
- Existing mitigation: n8n is not in the repository; only the official image is pulled at runtime; the team's
  workflow JSON is licensed Apache-2.0; workflows use only 5 built-in node types (`webhook`, `httpRequest`, `if`,
  `respondToWebhook`, `scheduleTrigger`), no community nodes or Enterprise features.
- Proposal (choose one):
  1. Replace it with **Kestra** or **Node-RED** (Apache-2.0). Since the workflows are simple, the switch is mostly
     rewriting 4 workflows and the import/publish jobs in compose.
  2. Ask the organisers in the competition's Telegram group, store the answer in the repository (for example in an
     ADR) and link it from `THIRD-PARTY-NOTICES.md`.

### 3.2 Google Gemini API: the default AI model

- Nature: a proprietary cloud service with a closed model; not software.
- Configuration: `AI_API_BASE_URL` points to `generativelanguage.googleapis.com` by default, models
  `gemini-flash-latest` and `gemini-embedding-001` (ADR 0011). Only called in the `full` profile (assistant, ticket
  triage suggestions, Wiki embeddings).
- Impact: **medium to high.** It does not breach the repository's license, but it goes against the brief's "digital
  sovereignty" spirit. The brief's reference solution uses Ollama/vLLM for secure in-house autonomous AI. Ticket data
  and Wiki articles are sent outside the organisation.
- Existing mitigation: code calls a standard OpenAI-compatible API; switching providers only needs `.env` changes.
- Proposal: add back an optional Compose profile running **vLLM** or **Ollama** with open models (for example Qwen for
  chat, bge-m3 for embeddings) and state that Gemini is an alternative for weak machines. If this cannot be done
  before the deadline, prepare an explanation for the presentation and state clearly which data is sent outside.

## 4. ⚠️ Needs confirmation or clear disclosure

| # | Item | Current state | Risk | Action |
| --- | --- | --- | --- | --- |
| 1 | Docker Desktop | The README and `docs/cai-dat.md` used to tell Windows users to install Docker Desktop | Docker Desktop is closed source and paid for larger organisations; it might count as "building with closed source tools" (PoF criterion 4) | Make Docker Engine (on Linux or WSL2) / Podman the main path and Docker Desktop optional. **Done** in this branch: README, README.vi and `docs/cai-dat.md`; `THIRD-PARTY-NOTICES.md` notes installation tools |
| 2 | ClamAV virus signature database (CVD) | `freshclam` in the image downloads it at runtime; neither the repository nor the release contains it | The engine is GPL-2.0, but ClamAV's FAQ and about pages do not state the CVD distribution terms | Find an official ClamAV/Cisco Talos statement of the CVD terms to cite if judges ask |
| 3 | Mattermost Team Edition 12.0.1 | MIT binary, AGPL-3.0 server code, Apache-2.0 webapp (all OSI); the Team Edition image is used | The name "Mattermost" is a trademark; Mattermost, Inc. must approve before the mark is used | Use the name only to describe the component; never use the logo in the interface or slides as the team's brand. License recorded in THIRD-PARTY-NOTICES.md and NOTICE |
| 4 | Metabase v0.64.3 | The `metabase/metabase` image under AGPL-3.0 | The `enterprise/` folder and the `metabase-enterprise` image are under a commercial license | Keep the OSS image and never enable Enterprise features. Recorded in the notices |
| 5 | `.afm` files in PDFKit 0.20.2 | 14 Core14 font metric files state "Copyright Adobe Systems Incorporated. All Rights Reserved." | The terms are not OSI and the package ships no permission text | Low risk: handover PDFs use Noto Sans. Noted in the notices |
| 6 | Content licenses | Wiki articles CC-BY-4.0; synthetic data and CSV CC0-1.0; `caniuse-lite` (dev) CC-BY-4.0 | Not OSI software licenses; OSI has not approved CC0 for source code | Acceptable for documentation and data; never use CC0/CC-BY for code files. `REUSE.toml` declares them correctly |

## 5. ✅ Passing

### 5.1 Docker services

| Component | Version | License |
| --- | --- | --- |
| PostgreSQL | 17.11 | PostgreSQL License |
| PostgREST | v16.4 | MIT |
| Keycloak | 26.8.1 | Apache-2.0 |
| Apache APISIX | 3.19.0-debian | Apache-2.0 |
| SeaweedFS | 3.99 | Apache-2.0 |
| ClamAV (engine) | 1.5.4 | GPL-2.0 |
| Qdrant | v1.20.1 | Apache-2.0 |
| Wiki.js | 2.5.315 | AGPL-3.0 |
| Mattermost Team Edition | 12.0.1 | MIT (binary) / AGPL-3.0 / Apache-2.0 |
| Metabase OSS | v0.64.3 | AGPL-3.0 |
| Node.js (Alpine) | 22.22.0 | MIT |
| nginx (Alpine) | 1.28.0 | BSD-2-Clause |

The GPL/AGPL components run in their own containers, unmodified, and communicate only over the network, so they do
not conflict with the team's Apache-2.0.

### 5.2 npm libraries

Counts rechecked on 05/12/2026 against `main` at `25be2ad`, after both front ends added the self-hosted
fonts `@fontsource/be-vietnam-pro` and `@fontsource/jetbrains-mono` (OFL-1.1) and app 2 added `lucide-react`.

| Lockfile | Packages | License breakdown |
| --- | --- | --- |
| `apps/api` | 159 | MIT 136, ISC 9, BSD-3-Clause 5, Apache-2.0 5, 0BSD 1, undeclared 3 (checked: MIT) |
| `apps/web` | 376 | MIT 338, MPL-2.0 12 (dev), ISC 11, Apache-2.0 7, BSD 4, OFL-1.1 2, MIT-0 1, CC-BY-4.0 1 (dev) |
| `apps/device-request` | 273 | MIT 236, MPL-2.0 12 (dev), ISC 9, Apache-2.0 7, BSD 4, OFL-1.1 2, MIT-0 1, BlueOak-1.0.0 1 (dev), CC-BY-4.0 1 (dev) |
| `tools/testing` | 34 | MIT 27, Apache-2.0 3, ISC 3, BSD-3-Clause 1 |

Notes:

- The three packages without a `license` in the lockfile (`busboy`, `streamsearch`, `png-js`) have a LICENSE file
  stating MIT.
- MPL-2.0 is Lightning CSS and its platform binaries, used only at build time (Tailwind CSS, Vite). MPL-2.0, MIT-0,
  BlueOak-1.0.0 and 0BSD are all on the OSI list.
- No package is under GPL/AGPL, SSPL, BUSL, Commons Clause or a proprietary license.

### 5.3 Other files and tools

- Noto Sans (API), Be Vietnam Pro and JetBrains Mono (web and app 2) fonts: OFL-1.1, on the OSI list, with the text in `LICENSES/OFL-1.1.txt`.
- SPDX headers: every tracked file on `main` either has a header or is covered by `REUSE.toml`; CI `reuse lint` is
  green.
- GitHub Actions: `actions/checkout`, `actions/setup-node`, `actions/upload-artifact` (MIT), `fsfe/reuse-action`.
- The web and app 2 builds generate `dist/THIRD-PARTY-LICENSES.txt` from the LICENSE/NOTICE files of runtime
  dependencies.

## 6. Changes made after the review

`THIRD-PARTY-NOTICES.md` was updated:

- Added an OSI column to the services table; stated the Mattermost (MIT/AGPL-3.0/Apache-2.0) and Metabase (AGPL-3.0,
  no Enterprise) licenses; added a note on the Mattermost trademark.
- Added a section "External services that are not open source software" for the Google Gemini API, listing the data
  sent outside and how to replace it.
- Added the restrictions of the Sustainable Use License and the list of n8n nodes in use.
- Added notes on the ClamAV CVD and on installation tools (Docker Desktop not required).
- Updated React Router 7.18.4 → 7.18.7; added class-validator, class-transformer, reflect-metadata, Express,
  embedded-postgres, yaml, build tools, Lightning CSS, `caniuse-lite`, PDFKit's `.afm` files and the three packages
  without a declared `license`; added a content licenses section.

Licensing and documentation changes made afterwards (branch `docs/license-headers-i18n`):

- Every source file that can carry comments now has the full Apache-2.0 notice under its SPDX lines, with
  `Copyright 2026 TLU-OpenCoreSQN`. Applied migrations and policies under `db/migrations/` and `db/policies/` keep
  only the SPDX lines, because the migration runner checksums each file.
- Added `COPYRIGHT.txt` (covered by `REUSE.toml`) with the project copyright and license, third-party components
  classified as source or binary, files under other licenses and trademark notes.
- The README is now in English by default, with a Vietnamese copy in `README.vi.md`; the other main Markdown files
  were translated to English.
- Docker Engine (Linux or WSL2) is the main installation path; Docker Desktop is optional (item 4.1).

## 7. Remaining work before submission

1. Decide on n8n: replace it with Kestra/Node-RED, or obtain written confirmation from the organisers.
2. Decide on AI: add an open source model profile running in-house, or prepare an explanation for the presentation.
3. ~~Change the README and `docs/cai-dat.md` so Docker Engine/Podman is the main installation path.~~ Done (section 6).
4. Re-check this table at the exact SHA tagged v1.0.0 (per the checklist in [v1.0.0 release](phat-hanh-v1.0.0.md),
   Vietnamese).
