# Versioned container images

DX-Desk builds four application images: `dx-desk-api`, `dx-desk-web`, `dx-desk-device-request` and
`dx-desk-assistant`, under `ghcr.io/tlu-opencoresqn/`. The assistant image contains both the role-scoped
Agent service and the Wiki indexer; Compose starts them as separate processes from the same published image.
No application source directory is mounted into either process. The editable assistant topic configuration
remains in `config/doanh-nghiep/assistant.json`.

For v1.0.0, use the source tag `v1.0.0` and image tag `1.0.0`. Exact-SHA CI, digest and anonymous-pull
results are attached to the [release](https://github.com/TLU-OpenCoreSQN/dx-desk/releases/tag/v1.0.0) as
`release-evidence.json`. The workflow is available on the default branch. Existing packages are listed under
[organisation packages](https://github.com/orgs/TLU-OpenCoreSQN/packages) and linked to `dx-desk` by their OCI
source label. Image publication and GitHub Releases are separate operations.

## Build, CI and publication

```mermaid
flowchart LR
  Source["Source commit on main"] --> CI["CI on the exact SHA"]
  CI --> Gate{"CI succeeded?"}
  Gate -->|yes| Publish["Version tag or manual image version"]
  Publish --> Registry["GHCR: API, web, device-request, assistant"]
  Registry --> Apps["Compose: API and two web apps"]
  Registry --> AI["Compose: Agent and Wiki indexer"]
  Config["Local .env and enterprise configuration"] --> Apps
  Config --> AI
```

- Pull requests build and smoke-test all four images without publishing or registry credentials.
- Pushing a `vX.Y.Z` (or SemVer prerelease) tag publishes that version only if its commit belongs to
  `main` and the **push CI on main for that exact SHA** succeeded. An unrelated green commit is insufficient.
- **Without creating a release or tag**, open Actions → **Container images** → **Run workflow**, select
  `main` and enter an image version such as `0.5.1-rc.1`. The example is an image version, not a declaration
  of a new project release. Select an unused version appropriate to the source being published.
- Images receive `X.Y.Z` and `sha-<full 40-character commit SHA>` tags. No `latest` tag is generated.
  OCI labels record the source repository, revision, version and the team's Apache-2.0 license.
  SBOM and build provenance are attached by BuildKit.
- A version already associated with another SHA is rejected. Retrying the same version/SHA skips images
  already published successfully. A failed matrix job may leave a partial set: wait for all four jobs
  before deploying that version.
- Actions are pinned to reviewed commit SHAs. Publication uses the repository's automatic `GITHUB_TOKEN`
  with `packages: write`; no personal registry password or application API key is required.

### First publication: package visibility

GitHub creates new packages as private by default, even for a public source repository.
The existing four packages have already been made public. For a newly named package, after its first
successful publication an organisation owner or package administrator must open it under
[organisation packages](https://github.com/orgs/TLU-OpenCoreSQN/packages), then
**Package settings → Change visibility → Public**. The source label links each package to this repository.
If organisation policy prevents package creation or public visibility, the owner must change that policy.
Do not mark the distribution public until anonymous pulls actually succeed.

See [GitHub's container registry documentation](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry).
The workflow does not use an undocumented API to change package visibility.

## Run images without rebuilding

Keep the deployment checkout at the same source SHA as the images: it supplies migrations, workflows, realm,
gateway and enterprise configuration. In a fresh checkout:

1. Copy `.env.example` to `.env`.
2. Configure secrets and URLs as described in [installation](cai-dat.md). Set `COMPOSE_PROFILES=full`
   to run the Agent, indexer, Qdrant and the remaining full-profile services.
3. Set `DXDESK_IMAGE_TAG` to an existing image version **without the leading v**, or to
   `sha-<full SHA>`. Leave `DXDESK_IMAGE_NAMESPACE=tlu-opencoresqn`.
4. Run `node scripts/dxdesk.mjs up`.

The runner selects `infra/compose/compose-images.yml`, pulls all application images and uses `--no-build`.
Upstream services still use their pinned official images. Published images currently target **Linux amd64**.
For a different architecture, use the source build and check every upstream image's platform support.

Both frontends read public OIDC settings at container start:
`KEYCLOAK_URL`, `KEYCLOAK_REALM`, `KEYCLOAK_CLIENT_ID`. Compose obtains these from the existing
`WEB_KEYCLOAK_URL`, `KEYCLOAK_REALM` and client settings. A small uncached `runtime-config.js` is generated
before Nginx starts. Reusing a GHCR image on another domain therefore needs no Vite rebuild.
The generated file contains only those three public settings; keys and passwords are never serialized.

Chat and embedding models remain external API services. Configure `AI_API_BASE_URL`, `AI_API_KEY`,
`ASSISTANT_CHAT_MODEL`, and, when different, `ASSISTANT_EMBED_API_BASE_URL`, `ASSISTANT_EMBED_API_KEY`,
`ASSISTANT_EMBED_MODEL` in the private `.env`. Publishing the Agent does not publish credentials, model
weights, chat history or the vector database. Chats and jobs remain in PostgreSQL; vectors remain in Qdrant.
An unavailable provider does not become a working AI model merely because the container is healthy.

n8n remains the external workflow runtime, using its pinned official image and existing JSON workflows.
It is not copied into the team's GHCR images. Its Sustainable Use License is disclosed in
[third-party notices](../THIRD-PARTY-NOTICES.md); packaging does not change that license.

### Return to a source build

Clear `DXDESK_IMAGE_TAG` in `.env` (and any shell override), then run `node scripts/dxdesk.mjs up`.
This selects the existing source Dockerfiles and rebuilds all application services, including the Agent.
Persistent volumes and business permissions are unchanged. Back up the deployment before an upgrade;
rolling an image back does not roll database migrations back.

## Verify the published source and images

Read the `org.opencontainers.image.revision` label and compare it to the intended full source SHA.
Use `docker buildx imagetools inspect` to record each registry digest. To verify public access, pull each
image from a Docker configuration with no GHCR login. The workflow's summary records the exact-SHA CI link
and each published image digest.

Local packaging checks, after building the four images:

```sh
node tools/testing/image-smoke.mjs api <api-image>
node tools/testing/image-smoke.mjs web <web-image>
node tools/testing/image-smoke.mjs device-request <device-image>
node tools/testing/image-smoke.mjs assistant <assistant-image>
```

These checks validate packaged code and license files, non-root Node services, startup without source mounts,
runtime OIDC changes and rejection of unsafe public configuration. Full clean-install and browser checks run
separately in CI. The logical application architecture remains the one in the README; the diagram above
describes only build and distribution.
