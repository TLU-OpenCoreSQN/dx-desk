# 0008. Keycloak SSO for Wiki.js, Mattermost Team Edition and Metabase OSS

> Update 30/10/2026: there is an isolated PoC `infra/compose/tn04.yml` and
> `tools/testing/tn04-runtime.mjs`: Wiki.js 2.5.315 bootstrap and the Keycloak module in the image; Mattermost
> Team Edition 12.0.1 login/webhook; Metabase OSS 0.64.3 internal login.
> See the artifacts of the 3 TN-04 jobs for the SHA on which the runtime passed. Do not call this full
> Wiki.js SSO or a dashboard with data permissions; product integration still belongs to week 4.
> Superset uses Flask-AppBuilder `AUTH_OAUTH` with a Keycloak provider (correcting
> `AUTH_OIDC` in the log below). The 27/10 findings are kept as history.

- Status: QĐ-2 decided from official documentation; Mattermost Team Edition 12.0.1 has run for real in CI and on the dev machine (see "Week 4 update" below). On 27/10 there was no runtime trial — that part is kept as history.
- Date: 27/10/2026
- Recorded by: TV1 (Platform and DevOps)
- Plan code: W3-08, TN-04, QĐ-2

## Week 5 update (04/11/2026) — Wiki.js SSO on the product stack (W5-08)

The "still open" Wiki.js part has been completed on the dev machine; QĐ-2 is **unchanged**.

- Wiki.js 2.5.315 + its own PostgreSQL are in the `full`/`demo-light` profiles; the `wikijs` client exists in both
  realms and is updated by `scripts/setup-wiki.mjs` through the admin API (secret from `.env`).
- Wiki.js's **Generic OIDC** strategy is used instead of the "Keycloak" module: only OIDC has `mapGroups`,
  so the `dxdesk_roles` claim (realm role mapper) assigns the `Employee`/`Agent`/`Manager` groups at every sign-in.
  The browser uses Keycloak's public URL while token/userinfo calls go to `http://keycloak:8080` inside the
  compose network; the issuer is fixed through `KC_HOSTNAME`.
- `wikijs` tokens do not carry the `dxdesk-api` audience, so the API/PostgREST reject them
  (checked by `tools/testing/check-config.mjs`).
- Runtime verification: `node tools/testing/week5-wiki.mjs` — guests are blocked, sign-in uses a real
  Authorization Code flow through Keycloak, all 6 pages are readable, Employees cannot open the editor, Agents can.
- Known limitation: a guest opening a page directly sees Wiki.js's 403 page and must press Sign in once
  (Wiki.js 2.5 only redirects to the sign-in page from the home page); afterwards they return to the same page.

## Week 4 update (03/11/2026) — Mattermost has run at runtime

The "awaiting Docker/CI" statements about Mattermost in this ADR have been verified; decision QĐ-2 is **unchanged**.

- **Runtime in CI.** Run [41427289265](https://github.com/TLU-OpenCoreSQN/dx-desk/actions/runs/41427289265) on `main` (SHA `6a4f5a7`, PR #14) was fully green, including:
  - [TN-04 runtime (mattermost)](https://github.com/TLU-OpenCoreSQN/dx-desk/actions/runs/41427289265/job/125216859343): the isolated PoC `infra/compose/tn04.yml`, internal account sign-in and webhook.
  - [week 3 stack and browser OTP acceptance](https://github.com/TLU-OpenCoreSQN/dx-desk/actions/runs/41427289265/job/125216859310), step "Outbox, Mattermost, claim race và phục hồi n8n" (`tools/testing/week4-stack.mjs`): the test *Mattermost receives the routed ticket in its private team channel* on the full stack, `demo-light` profile.
- **Product integration (W4-04, PR #12).** The `mattermost` + `mattermost-db` services are in the `full` and `demo-light` profiles, port `127.0.0.1:18065`. `scripts/setup-automation.mjs` creates a bot and a private channel for each IT team and generates passwords and tokens into `.env` (never into git). Business users do not sign in to Mattermost with Keycloak; the bot uses a personal access token — exactly the QĐ-2 fallback.
- **License confirmation for the pinned image** `mattermost/mattermost-team-edition:12.0.1`:
  - `LICENSE.txt` at tag [`v12.0.1`](https://github.com/mattermost/mattermost/blob/v12.0.1/LICENSE.txt): the compiled release published by Mattermost, Inc. is licensed under **MIT** (details in `MIT-COMPILED-LICENSE.md` shipped with the compiled release); the source code is under AGPL-3.0 or a commercial license; Admin Tools and configuration files are under Apache-2.0. The name "Mattermost" is a trademark and needs permission for uses beyond description.
  - Direct inspection of the image on the dev machine (03/11, digest `sha256:8ca1050cb8a2…cf31b`): the `/mattermost` folder contains `MIT-COMPILED-LICENSE.md` (MIT, "Copyright (c) 2016-present Mattermost, Inc.") and no `ENTERPRISE-EDITION-LICENSE.txt`; the running container's `/api/v4/config/client` API returns `Version=12.0.1`, `BuildEnterpriseReady=false` — it is indeed Team Edition, not the Enterprise binary.
  - DX-Desk only runs the official image as an independent service, communicating through the REST API, without modifying or repackaging Mattermost code, so no AGPL obligation arises. This matches the Mattermost row in [`THIRD-PARTY-NOTICES.md`](../../THIRD-PARTY-NOTICES.md) ("Team Edition, not replaced by Enterprise").
  - SSO (SAML/OIDC) is still only available in paid plans or the Entry mode of the Enterprise binary, so the pending item "upgrade the Mattermost decision if Entry allows free SAML" is **closed**: the team does not switch to the Enterprise binary.
- **Demo script.** Scene 1 demonstrates SSO on DX-Desk (and Wiki.js once the `wikijs` client is in the realm); Mattermost appears only in the ticket notification scene, without Keycloak sign-in. See the week 4 demo script (`docs/archive/demo-tuan-4.md` at tag `v1.0.0`, Vietnamese).
- Still open (not about Mattermost): ~~the `wikijs` client in the realm and Wiki.js SSO on the product stack~~ (done in week 5, see above); RAM of the three applications — Mattermost figures for the `demo-light` profile are in [tai-nguyen.md](../tai-nguyen.md).

## Context

The implementation plan (section 5.2 W3-08, TN-04) brings three "off-the-shelf" applications into DX-OS Tier 3: Wiki.js (operations documentation), Mattermost (ticket notifications for Agents/Managers), Metabase (SLA reports). Question QĐ-2: can each application use single sign-on through Keycloak (OIDC) in its **free edition**; if not, the fallback recorded in the plan is used. TN-04 principle: conclusions are drawn only from the publisher's official documentation, never from third-party blogs. The development machine has no Docker, so everything below is documentary verification, not runtime verification — runtime items are all marked "awaiting Docker/CI".

At heart this is a licensing question: all three applications are open-core, and mature SSO features usually sit in paid plans.

## Verification results from official sources

### Wiki.js — free OIDC: PASS

- The official repository `requarks/wiki` is labelled **AGPL-3.0** (GitHub API, 27/10/2026); the source is released with the latest stable tag `v2.5.315`; that tag's tree contains the OIDC icon and strategy in the free core (`client/static/svg/auth-icon-oidc.svg`, `auth-icon-keycloak.svg` — Wiki.js even ships a Keycloak icon for the sign-in page).
- The 3.0 development branch (`scarlett`) has a standalone OIDC authentication module, with no "edition" split in the same repository: `backend/modules/authentication/oidc/` (alongside `saml`, `ldap`, `local`, `entra`…). No authentication module split into a paid repository was found in the official documentation.
- Conclusion: **Keycloak SSO through OIDC works in the free edition**. A `wikijs` client must be added to the realm (week 4, TV1) and OIDC configured to point at the `dxdesk` realm's `.well-known/openid-configuration`. Note: the authentication strategy documentation (docs.requarks.io/auth) is rendered with JavaScript, so it could not be quoted verbatim this week; the evidence comes from the official code repository — enough for the conclusion "available in the free edition", while the exact configuration steps await running the container.

### Mattermost Team Edition — SSO is not part of the open source edition: FAIL, use the fallback

- The official "Editions and Offerings" page describes Team Edition as the MIT-licensed open source edition for cases where single sign-on is not required — https://docs.mattermost.com/product-overview/editions-and-offerings.
- The SAML and OpenID Connect guides on docs.mattermost.com all state they are available on the Entry, Professional, Enterprise and Enterprise Advanced plans; the official pricing page (mattermost.com/pricing, 27/10/2026) lists SSO/OIDC and AD/LDAP from Professional upwards, while "Entry" is a free mode of the commercial **Enterprise Edition** binary (described on the self-hosted subscriptions page as functionally equivalent to the open source Team Edition) — i.e. not the Team Edition image the plan chose. The two sources conflict/are ambiguous (the docs mention "Entry", pricing starts at Professional) — that conflict is itself a licensing risk signal, exactly the kind of risk the plan wants to avoid when committing to the judges.
- Conclusion: **do not rely on Mattermost Team Edition SAML/OIDC** for demo SSO. Apply the fallback agreed in the plan: Mattermost is only a **ticket notification bot channel** — the bot uses a personal access token / webhook (available in the free edition), and users do not sign in to Mattermost with Keycloak within the project's commitments. If real chat SSO is needed later, the only paths are the Enterprise binary in Entry mode (licensing risk) or a different chat application — recorded as tracked debt, not part of the M2 commitment.

### Metabase OSS — OIDC is a paid feature: FAIL, use the fallback

- The official "OIDC-based authentication" page (metabase.com/docs/latest/people-and-groups/authenticating-with-oidc): "OIDC authentication is only available on Pro and Enterprise plans."
- The open source "Authentication" page in the `metabase/metabase` repository (docs/people-and-groups/start.md): SSO for Open Source/Starter covers only **Google Sign-in and LDAP**; JWT, OIDC and SAML are in Pro/Enterprise. Google Sign-in in the free edition is limited to Google Workspace domains and is not generic OIDC, so it does not plug straight into the `dxdesk` Keycloak realm as an arbitrary IdP.
- Conclusion: **Metabase OSS cannot do standard OIDC Keycloak SSO for free**. Fallback per the plan: Metabase runs with internal accounts for the demo; business dashboards are exposed through **linked/embedded questions with shared tokens** (available in the open source edition), and Metabase sign-in does not go through Keycloak. Alternative if the judging criteria require SSO for every application: **Apache Superset** (Apache 2.0 open source, supporting OIDC through Flask-AppBuilder `AUTH_OIDC` in the official superset.apache.org documentation) — not evaluated in detail, recorded as a second-level fallback awaiting a Docker PoC.

## Decision (QĐ-2)

| Application | Keycloak SSO in the free edition? | Decision for the demo |
|---|---|---|
| Wiki.js | Yes (OIDC in the AGPL core) | Connect Keycloak SSO in week 4 (add the `wikijs` client to the realm) |
| Mattermost Team Edition | Uncertain; per the documentation not part of the open source edition | Use only as a ticket notification bot channel (free API token), no SSO promised |
| Metabase OSS | No (OIDC only in Pro/Enterprise) | Internal accounts + embedded dashboards/shared tokens; Superset as a second-level fallback if SSO is mandatory |

The decision does not touch `infra/compose/docker-compose.yml` yet: the three applications will be added atomically in week 4 with their OIDC/account configuration, to avoid changing Tier 1 before Docker verification is available.

## Options considered

| Option | Pros | Cons | Conclusion |
|---|---|---|---|
| All three with Keycloak SSO | Looks best on a slide | Two of the three need paid plans according to the official documentation | Rejected |
| Decide from the documentation, fall back per the plan (above) | No license violation; the demo still has all 3 applications at the committed level; risks are stated clearly | The "SSO across Tier 3" story is only true for Wiki.js | **Chosen** |
| Switch to Mattermost EE "Entry" binary + build our own SSO layer in front of Metabase | Saves hardware | Ambiguous licensing conflict; a home-made reverse-proxy layer is beyond the scope of a 3-student team | Rejected |

## Result

- The documentary record is complete, with sources for every finding (above). No runtime verification: no Docker on the machine; all actual OIDC configuration (the `wikijs` client, Wiki.js's Keycloak sign-in screen, the Mattermost bot token, the Metabase admin page) is **awaiting Docker/CI**.
- The harness `tools/testing/check-config.mjs` PASSES (the current realm's clients are unchanged; the `wikijs` client is not added yet because the application is not running).

## Consequences

- The M2/TN-04 criterion is met at the level of "conclusion backed by documentary evidence + agreed fallback", in the spirit of the plan; it does not wrongly conclude that "the whole stack has SSO".
- Next (week 4, needs Docker): add the `wikijs` realm client; trial Wiki.js + OIDC; reconfirm Mattermost's licensing status once the real image is built (if Entry allows free SAML, upgrade the Mattermost decision — recorded in a new ADR replacing 0008); measure the RAM of the three applications for TN-05.

## Official references

- Wiki.js repository (AGPL-3.0; tag v2.5.315; OIDC module in the core): https://github.com/requarks/wiki
- Mattermost — Editions and Offerings: https://docs.mattermost.com/product-overview/editions-and-offerings
- Mattermost — OpenID Connect Single Sign-On: https://docs.mattermost.com/administration-guide/onboard/sso-openidconnect
- Mattermost — SAML Single Sign-On: https://docs.mattermost.com/administration-guide/onboard/sso-saml
- Mattermost — Self-hosted subscriptions (Entry is the free commercial EE): https://docs.mattermost.com/product-overview/self-hosted-subscriptions
- Mattermost pricing (SSO/OIDC from Professional): https://mattermost.com/pricing/
- Metabase — OIDC-based authentication: https://www.metabase.com/docs/latest/people-and-groups/authenticating-with-oidc
- Metabase — start.md in the official repository (SSO for Open Source/Starter): https://github.com/metabase/metabase/blob/master/docs/people-and-groups/start.md
- Metabase — Google Sign-In: https://www.metabase.com/docs/latest/people-and-groups/google-sign-in
- Apache Superset — OIDC (second-level fallback for the reporting layer): https://superset.apache.org/docs/security/
