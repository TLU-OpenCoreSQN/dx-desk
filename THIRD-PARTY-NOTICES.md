# Third-party components

The components below are used as official Docker images. They run as separate services and communicate over the
network. This repository does not contain, modify or bundle their source code. Versions are pinned in `.env.example`.

The "OSI" column shows whether the license is on the [OSI list](https://opensource.org/licenses). The full review,
including items that still need confirmation, is in [docs/ra-soat-giay-phep.md](docs/ra-soat-giay-phep.md).
A summary of copyright and licensing for the whole project is in [COPYRIGHT.txt](COPYRIGHT.txt).

| Component | Version | License | OSI | Role |
|---|---|---|---|---|
| Keycloak | 26.8.1 | Apache-2.0 | Yes | Identity, SSO, OTP |
| Apache APISIX | 3.19.0 (`-debian`) | Apache-2.0 | Yes | API gateway |
| PostgreSQL | 17.11 | PostgreSQL License | Yes | Structured data |
| PostgREST | 16.4 | MIT | Yes | REST API generated from the database |
| SeaweedFS | 3.99 | Apache-2.0 | Yes | File storage, S3 API |
| ClamAV | 1.5.4 | GPL-2.0 (engine) | Yes | Malware scanning in a separate container; see the note on the signature database |
| n8n | 2.44.4 | Sustainable Use License 1.0; `.ee` files under the n8n Enterprise License | **No** | Workflow automation; see the note on n8n |
| Mattermost Team Edition | 12.0.1 | Compiled binary: MIT; server source: AGPL-3.0; webapp, templates, i18n: Apache-2.0 ([LICENSE.txt](https://github.com/mattermost/mattermost/blob/v12.0.1/LICENSE.txt)) | Yes | Support team notifications, `full`/`demo-light` profiles (W4-04); `mattermost-team-edition` image, not Enterprise |
| Wiki.js | 2.5.315 | [AGPL-3.0](https://github.com/requarks/wiki/blob/v2.5.315/LICENSE) | Yes | Self-service knowledge base, `full`/`demo-light` profiles (W5-08); official image, unmodified, accessed through GraphQL |
| Metabase OSS | v0.64.3 | AGPL-3.0 for code outside the `enterprise/` directory and for the `metabase/metabase` image ([LICENSE.txt](https://github.com/metabase/metabase/blob/v0.64.3/LICENSE.txt)) | Yes | Manager dashboards, `full` profile (W5-06); the `metabase-enterprise` image (commercial license) is not used |
| Qdrant | v1.20.1 | [Apache-2.0](https://github.com/qdrant/qdrant/blob/v1.20.1/LICENSE) | Yes | Vector index for Wiki articles, `full` profile (W6-01) |

The AGPL/GPL components (Wiki.js, Metabase, the Mattermost server, ClamAV) run in their own containers, are not
modified and are not linked with the team's code, so they do not affect the Apache-2.0 license of DX-Desk. If their
code is ever modified and offered to users over a network, the modified source must be published under AGPL-3.0.

The name and logo "Mattermost" are trademarks of Mattermost, Inc.; this repository mentions the name only to
describe the component it uses.

## External service that is not open source

| Service | Default configuration | Terms | Scope |
|---|---|---|---|
| Google Gemini API (OpenAI-compatible endpoint) | `AI_API_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/`, models `gemini-flash-latest` and `gemini-embedding-001` | Proprietary cloud service, under the terms of the team's API plan | AI assistant, ticket triage suggestions, Wiki embeddings (`full` profile, ADR 0011) |

The repository neither contains nor distributes the provider's models or SDK; the code calls a standard
OpenAI-compatible API (`apps/assistant/llm.mjs`, `apps/api/src/ticket-ai-suggestion.ts`). When the assistant is
enabled, questions, tickets and Wiki articles are sent to the provider. `AI_API_BASE_URL` can point to an open source
OpenAI-compatible model server (for example vLLM or Ollama) without code changes; Compose does not ship such a
service yet. The default and `demo-light` profiles never call this service.

## Build/runtime images and proof-of-concept

The images below are also pinned in `infra/compose/tn04.yml`, `.env.example` or a Dockerfile. The TN-04
proof-of-concept (`tn04.yml`) runs separately with the same Wiki.js, Mattermost and Metabase versions as above.

| Image / version | Upstream license metadata | Scope |
|---|---|---|
| `node:22.22.0-alpine` | Node.js MIT and the notices of bundled components | Web build, API runtime, AI assistant and Wiki indexing |
| `nginx:1.28.0-alpine` | nginx BSD-2-Clause and the notices of bundled components | Static web server |
| `postgres:17.11-alpine` | PostgreSQL License and the notices of bundled components | Databases of DX-Desk, Mattermost, Wiki.js, Metabase and the PoC |

An image tag does not replace the notices inside the image or the license of each Alpine/Debian package and
dependency. When distributing or modifying a third-party component, keep its source/license records for that exact
version; do not assume that running it in a separate container settles every license obligation.

## Note on n8n

n8n uses a fair-code license (Sustainable Use License) that is **not on the OSI list**: it may be used or modified
only for internal business, non-commercial or personal purposes, and redistributed only free of charge for
non-commercial purposes. n8n is therefore kept out of the repository and only pulled at run time:
`docker-compose.yml` pulls the pinned official image, while the workflow JSON files designed by the team are
Apache-2.0 and imported automatically at start-up. The workflows use only built-in nodes (`webhook`, `httpRequest`,
`if`, `respondToWebhook`, `scheduleTrigger`), no community nodes and no Enterprise features.
No written confirmation from the competition organisers about this use is stored in the repository yet.
Neither this notices file nor CI counts as such a confirmation.
Fallback if it must be replaced: Node-RED or Kestra (Apache-2.0).

## Note on ClamAV

ClamAV (GPL-2.0) runs in its own container and talks only over the internal network; it is not linked with the
team's code. FreshClam downloads official signature databases at runtime into the ClamAV volume. The inspected
main.cvd 63, daily.cld 28202 and bytecode.cvd 339 each contain the same complete GPL version 2 `COPYING` file;
verification output, archive/license SHA-256 and the verbatim text are preserved in
[data licensing evidence](docs/legal/data-licensing.md). This conclusion is based on the databases themselves,
not the engine license. No signature archive is bundled in the source release or four application images.
Future updates and third-party feeds require their own provenance/license check.

## Note on installation tools

Building needs only open source tools: Docker Engine and Docker Compose v2 (Apache-2.0), Node.js (MIT), GNU Make
(GPL-3.0, optional), Git (GPL-2.0). Docker Desktop is proprietary software; it is only one optional way to get
Docker Engine on Windows/macOS and is not required.

The licenses of the pinned versions must be reviewed again before every release.

## Application images

The four team images include a full Apache-2.0 `LICENSE` for the team code. API runtime dependencies retain
their own licenses in `node_modules`. API builds additionally generate `dist/THIRD-PARTY-LICENSES.txt`
offline from the locked production packages, including present optional and runtime peer dependencies;
the file is copied into the image with `dist/`. Reviewed, version/integrity-bound supplements provide
the complete MIT text and author attribution for `fontkit@2.0.4`, `dfa@1.2.0` and `brotli@1.3.3`, and
preserve the Google Apache-2.0 notice/text for Brotli's decoder. Sources and checksums are in
[apps/api/legal](apps/api/legal/README.md). A package without a shipped or version-reviewed notice,
a mismatched archive integrity or a changed supplement checksum fails the build. These supplements do not
modify upstream package sources or relicense upstream works. Core14/CVD distribution is documented in
[data licensing](docs/legal/data-licensing.md). Both SPAs ship `THIRD-PARTY-LICENSES.txt` with the compiled assets. The
Agent/Wiki-index image uses Node built-in modules and contains no separate npm dependency tree. Upstream
services, including n8n, retain their original licenses and are pulled separately. Model API credentials and
weights are not part of the images. See [container packaging](docs/container-images.md).

## npm libraries

The web app and the API use npm libraries in addition to the Docker services above. Exact versions, transitive
dependencies and integrity hashes are recorded in `apps/*/package-lock.json` and `tools/testing/package-lock.json`.
Metadata checked against the lockfiles on `main` on 2 December 2026.

API runtime (`apps/api`):

- NestJS 11.2.7 (`@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, pulling in Express 5.2.1): MIT.
- class-validator 0.14.2, class-transformer 0.5.1, pg 8.16.3, jose 6.1.0: MIT.
- RxJS 7.8.2, reflect-metadata 0.2.2: Apache-2.0.
- PDFKit 0.20.2 (handover records): MIT for its code. Its 14 Adobe Core14 font-metric files (`js/data/*.afm`)
  are separately licensed as font data under **APAFML**, not MIT. The unmodified Adobe permission paragraph is
  included in the API notice inventory and placed beside the metrics in the runtime image as
  `ADOBE-AFM-LICENSE.txt`. Original metric copyrights/trademarks are retained. APAFML is not claimed to be an
  OSI-approved software license; sources and exact-version records are in
  [API legal records](apps/api/legal/README.md) and [data licensing](docs/legal/data-licensing.md).
  The visible handover fonts remain Noto Sans (OFL-1.1); no Adobe font outline is distributed.
- Three transitive packages, `busboy` 1.6.0, `streamsearch` 1.1.0 (through `@nestjs/platform-express` → Multer)
  and `png-js` 2.0.0 (through PDFKit), do not declare a `license` field in the lockfile; the LICENSE file in each
  package says MIT.
- Noto Sans Regular/Bold fonts (W5-03): SIL Open Font License 1.1, © 2022 The Noto Project Authors. The original
  `.ttf` files come from the npm package `@expo-google-fonts/noto-sans` 0.4.2, unmodified, and are stored in
  `apps/api/assets/fonts/` with `OFL.txt`; handover PDFs embed a subset of the font. License text:
  `LICENSES/OFL-1.1.txt`.

Web runtime (`apps/web`) and app 2 (`apps/device-request`):

- React/React DOM 18.3.1, React Router (`react-router-dom`/`react-router`) 7.18.7: MIT.
- keycloak-js 26.2.4: Apache-2.0.
- lucide-react 0.453.0: ISC.
- react-markdown 10.1.0 and remark-gfm 4.0.1: MIT; render Markdown in AI conversations.
- Be Vietnam Pro font (web interface, 11/2026): SIL Open Font License 1.1, © 2021 The Be Vietnam Pro Project
  Authors. Self-hosted through the npm package `@fontsource/be-vietnam-pro` 5.3.0 in `apps/web` and
  `apps/device-request`, not loaded from a CDN. License text: `LICENSES/OFL-1.1.txt`; each build copies the package
  LICENSE into `dist/THIRD-PARTY-LICENSES.txt`.
- JetBrains Mono font (monospace text): SIL Open Font License 1.1, © 2020 The JetBrains Mono Project Authors.
  Self-hosted through the npm package `@fontsource/jetbrains-mono` 5.3.0 in `apps/web` and `apps/device-request`.
  License text: `LICENSES/OFL-1.1.txt`; copied into `dist/THIRD-PARTY-LICENSES.txt` like Be Vietnam Pro.
- App 2 (`apps/device-request`, W5-01) uses React/React DOM 18.3.1, keycloak-js 26.2.4, lucide-react 0.453.0 and the
  two self-hosted fonts above, the same versions as the web app; it does not use React Router or the Markdown
  libraries. Its build also writes `dist/THIRD-PARTY-LICENSES.txt`.

Build and test tools (not included in runtime images):

- TypeScript (Apache-2.0); Vite 7.3.7, Vitest 4.1.12, Tailwind CSS 4.3.3, PostCSS, jsdom, Testing Library: MIT.
- Lightning CSS 1.32.0 (transitive through Tailwind CSS and Vite): MPL-2.0. `caniuse-lite` (transitive through
  browserslist): CC-BY-4.0 data.
- jsonld 9.0.0 (Digital Bazaar): BSD-3-Clause; API devDependency for the W5-04 JSON-LD tests.
- Playwright and @playwright/test 1.62.1 (Microsoft): Apache-2.0; browser tests in `tools/testing`.
- embedded-postgres 17.10.0-beta.17: MIT; downloads PostgreSQL binaries (PostgreSQL License) for integration tests
  without Docker in `tools/testing`.
- Ajv 8.20.0: MIT; yaml 2.9.1: ISC; JSON Schema and enterprise configuration checks (W6-12) in `tools/testing`.

Every npm license listed above is on the OSI list, except the CC-BY-4.0 data of `caniuse-lite` (a content license,
used only at build time).

The web build writes `dist/THIRD-PARTY-LICENSES.txt` from the LICENSE/NOTICE files of the whole installed runtime
dependency tree and ships it with the static assets. The API Docker image keeps the LICENSE files in its production
`node_modules` tree. The license of the team's code does not replace the licenses of these libraries. Development
and test tools are recorded separately in the lockfiles.

## Content that is not source code

- The technology logos in `docs/images/architecture.svg` and its PNG export come from Simple Icons 16.39.0
  ([source package](https://www.npmjs.com/package/simple-icons/v/16.39.0)); the Docker and Vite marks use
  [13.21.0](https://www.npmjs.com/package/simple-icons/v/13.21.0). Both versions are released under CC0-1.0.
  Only the selected SVG paths are embedded; the npm package is not an application dependency. The diagram's
  layout is Apache-2.0. Product names and logos identify integrations and remain their owners' trademarks.
- Wiki knowledge articles in `docs/wiki/`: CC-BY-4.0.
- Synthetic data (`apps/web/public/data/synthetic/`) and sample employee CSV files (`config/doanh-nghiep/*.csv`):
  CC0-1.0.

These are content licenses and are not used for code files. The per-file assignment is recorded in `REUSE.toml`.
