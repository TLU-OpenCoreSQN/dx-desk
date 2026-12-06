<!--
SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
SPDX-License-Identifier: Apache-2.0
-->

# v1.0.0 license and redistribution review

Distribution decisions for DX-Desk 1.0.0. Per-file declarations are in [REUSE.toml](../REUSE.toml),
complete texts in [LICENSES](../LICENSES), attribution in [COPYRIGHT.txt](../COPYRIGHT.txt), and
versions in [THIRD-PARTY-NOTICES](../THIRD-PARTY-NOTICES.md). Final SHA and checks are recorded in
[release evidence](https://github.com/TLU-OpenCoreSQN/dx-desk/releases/download/v1.0.0/release-evidence.json).

## Team source and assets

- Team code is Apache-2.0 with copyright/SPDX headers; non-commentable files have REUSE declarations.
  The full license and project copyright record accompany the source.
- Wiki content is CC-BY-4.0; designated synthetic data/CSV are CC0-1.0; Noto Sans, Be Vietnam Pro and
  JetBrains Mono retain OFL-1.1. Embedded architecture icons retain their CC0 attribution.
- Data/font/content terms are distinct from the software license and do not relicense dependencies.

## Runtime package notices

API builds enumerate locked production packages, including present optional/runtime peer dependencies,
preserve shipped notices or complete MIT README notices, and fail on an unreviewed missing notice.
Generated dist/THIRD-PARTY-LICENSES.txt is included in the runtime image. Frontends generate their own
notice files. Dependency code is not patched; the source archive excludes node_modules/build caches.

Exact-version/integrity-bound supplements cover fontkit 2.0.4, dfa 1.2.0 and brotli 1.3.3, where archives
declare MIT without the full text. Supplemental attribution names the upstream author without inventing
a year; it is not described as a LICENSE originally present in those archives. Brotli's Google 2013
Apache notice and complete license are retained. Sources/hashes: [API legal records](../apps/api/legal/README.md).

## Resolved: PDFKit Core14 metric data

PDFKit 0.20.2 code is MIT. Its 14 Adobe metric files are font data under the separate **APAFML** permission.
Redistribution requires retained copyrights, an accompanying unchanged permission paragraph and notices
of modifications. DX-Desk leaves the AFMs unchanged. The permission is in the API inventory and beside
the AFMs in the image as ADOBE-AFM-LICENSE.txt. Handover output still embeds Noto Sans (OFL-1.1);
no Adobe font outlines are shipped.

The earlier unknown-permission/missing-notice finding is closed by source-linked permission and packaging.
APAFML is not claimed to be an OSI-approved software license.
[Data licensing](legal/data-licensing.md) links SPDX, Adobe-derived PDFBox and Fedora references.

## Resolved: official ClamAV signature archives

Inspected main.cvd 63, daily.cld 28202 and bytecode.cvd 339 contain the same complete GNU GPL version 2
COPYING and passed sigtool verification. Archive/license hashes and version metadata are preserved in
[the evidence](legal/clamav-cvd-evidence.json), with the [verbatim COPYING](legal/clamav-cvd-COPYING.txt).
This is evidence from those archives, not an inference from the engine. Check future updates and third-party
feeds on their own terms.

FreshClam continues downloading official data into the isolated ClamAV volume. No signature archives are
bundled with the source tarball or four app images. This closes the missing database-license evidence finding.

## Separately licensed services and deployment tools

- Official PostgreSQL, PostgREST, Keycloak, APISIX, SeaweedFS, ClamAV, Qdrant, Wiki.js, Mattermost Team Edition
  and Metabase OSS retain their upstream terms/editions. Team application images do not repackage those
  service images. Preserve applicable notices/source obligations when modifying or redistributing them.
- n8n uses Sustainable Use License, **not OSI-approved**. The team retains the external runtime referenced
  by the contest and discloses its terms; team workflow JSON is Apache-2.0. This is not an organiser ruling
  or a change to n8n's license. No Enterprise features/community nodes are bundled.
- Chat/embedding providers are external services with their own account terms. DX-Desk does not distribute
  their model weights. Endpoints are configurable; keys/history/vectors are excluded from releases/images.
- Docker Engine/Compose, Node.js and Git provide the open source build path. GNU Make is optional.
  Docker Desktop is an optional proprietary convenience, not a build requirement.

## Release verification

Exact-SHA CI must pass REUSE, runtime npm audit, builds/tests, RLS/gateway/browser/stack checks and both
clean-install profiles. Image smoke checks verify project/dependency notices, accompanying AFM permission,
non-root Node runtime and frontend configuration. Release assets record actual results; an old green commit
or static badge is insufficient. This is evidence of reviewed scope, not a claim that every upstream asset
or external provider is OSI-approved.
