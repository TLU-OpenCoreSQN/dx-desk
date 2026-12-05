# 0010. Where the Internet version of DX-Desk runs

- Status: **Decided** 12/11/2026 — the supervisor approved option A (rent a VPS) and its cost; the domain is chosen after renting the VPS
- Date: 04/11/2026 (proposed), 12/11/2026 (decided)
- Recorded by: TV1 (Nguyên, platform)
- Plan code: QĐ-7 (issue #36), input for W6-06

## Context

Judges review the repository on 7–9/12, the demo is on 10/12 and awards are announced on 11/12/2026. The brief
encourages products running on the Internet; the week 6 done criterion is that someone outside the team can reach
the Internet version and sign in with a test account. Constraints:

- **RAM.** The `demo-light` profile measured in W4-09 is about 3 GiB of containers ([tai-nguyen.md](../tai-nguyen.md)).
  Week 5 added Wiki.js + its database (W5-08), Metabase (W5-06) and app 2 (W5-01).
  The estimate after week 5 is in *Resource estimate*.
- **Domain and HTTPS.** Keycloak needs a stable HTTPS URL for the issuer and redirect URIs
  (`KEYCLOAK_PUBLIC_URL`, `WIKI_PUBLIC_URL`, clients `dxdesk-web`, `wikijs`).
- **Stable** at least until 11/12/2026; a cost the team can bear; no breach of the competition rules.

## Resource estimate (Internet profile)

| Component | Estimated RAM | Source |
|---|---|---|
| Week 5 `demo-light` (Tier 1, API, web, n8n, Mattermost, Wiki.js + DB, app 2) | ~3.2 GiB | Measured 17/11, three runs (12/11 without app 2: ~3.0 GiB) |
| Metabase OSS + its own PostgreSQL (`full` profile) | ~1.4 GiB | Measured 12/11 and 17/11, [tai-nguyen.md](../tai-nguyen.md) |
| App 2 (Nginx serving an SPA, sharing API/PostgREST) | ~20 MiB | W5-01, measured 17/11 |
| **Total without Ollama** | **~4.6 GiB** | `full` measured 17/11 (empty Ollama ~15 MiB) |
| Ollama + 1.5–4B model (scene 4) | +2–4 GiB, CPU heavy | ADR 0005, awaiting W6-05 |

Disk: images + volumes currently take about 10–15 GB; reserve 40 GB or more (Gói 8's 60 GB is enough without
downloading models). CPU: 2 vCPU is enough for a demo without a model; a local model needs 4 vCPU or more and is
still slow.

**Proposal for Ollama:** do not run a model on the Internet server. Scene 4 (AI assistant) is demonstrated on the
team's machine in the local version; the Internet version disables the `full` profile. An 8 GB RAM server is then
enough, leaving about 3 GB for the operating system and load peaks.

## Options considered

Prices checked on the providers' **official pages** on 04/11/2026 (see Sources). Prices may change; whoever rents
the server checks them once more when ordering.

| Plan (04/11/2026) | Configuration | Price/month | Notes |
|---|---|---|---|
| BizFly Cloud — VPS Gói 8 | 4 vCPU, 8 GB RAM, 60 GB SSD, 100 Mbps | 460,000 VND excl. VAT (~506,000 VND incl. 10% VAT) | Domestic, local payment |
| BizFly Cloud — VPS Gói 5 | 2 vCPU, 8 GB RAM, 40 GB SSD | 340,000 VND excl. VAT | Enough RAM but tight CPU, small disk |
| Hetzner — CX33 | 4 vCPU, 8 GB, 80 GB NVMe, 20 TB | €8.99 excl. VAT, incl. IPv4 | Page says **temporarily out of stock**; the Arm CAX21 plan is unusable because images such as ClamAV/n8n need amd64 |

| Option | Cost until 11/12 | Pros | Cons / risks | Conclusion |
|---|---|---|---|---|
| A. Rent a 4 vCPU / 8 GB VPS (BizFly VPS Gói 8) | 16/11–11/12 billed as 2 months: ~1.01 million VND incl. VAT + domain | Public IP, full control of configuration, runs 24/7, can be set up the same day | Costs money (foreign VPSs also need an international card); the team runs server security itself | **Chosen** (12/11) |
| B. Ask for a university machine (through the university IT centre) | 0 VND | No cost | Unknown lead time; may have no public IP/port 443; depends on other people's schedules close to W6-06 | **Rejected** (12/11): DX-Desk serves enterprises only and is no longer related to the university IT centre; the W4-10 meeting was cancelled |
| C. Tunnel from a team machine (named Cloudflare Tunnel, needs a domain on Cloudflare DNS) | 0 VND + domain | No public IP needed; HTTPS issued by Cloudflare | The machine must stay on throughout 7–11/12; a power/network outage takes the Internet version down; Quick Tunnel (`trycloudflare.com`) changes URL on every run and is not meant for production, so it cannot work with a fixed Keycloak issuer | **Fallback** (assumption G6) |

## Decision

1. Rent **one VPS with 4 vCPU / 8 GB RAM / 60 GB SSD** (BizFly Cloud VPS Gói 8, amd64), Ubuntu LTS, running the
   `demo-light` profile (no Ollama) from 16/11 to the end of 11/12/2026.
2. **Domain** (chosen after renting the VPS, in W6-06): the team's own domain (preferably `.id.vn` if a member
   qualifies for it free of charge under VNNIC's programme — the current conditions must be rechecked; otherwise buy a
   domain that is cheap in its first year). Three subdomains: `desk.` (APISIX), `sso.` (Keycloak), `wiki.` (Wiki.js).
3. **HTTPS:** a Caddy reverse proxy in front of APISIX/Keycloak/Wiki.js, with auto-renewing Let's Encrypt
   certificates (details belong to W6-06; a separate ADR if a different choice is made).
4. **Fallback:** a named Cloudflare Tunnel from a member's machine, using the same domain (moving DNS to
   Cloudflare). If neither is stable during judging: demonstrate the local version and only point to the Internet
   version by link.
5. Option B is not used (see the table above).

## Consequences

- W6-06 needs to: move `KEYCLOAK_PUBLIC_URL`, `WIKI_PUBLIC_URL` and the redirect URIs of `dxdesk-web`/`wikijs`
  to HTTPS; drop Keycloak's `start-dev` mode; change all sample passwords in `.env`.
  `setup-automation.mjs` currently only works with a local Keycloak (`localDemo`), so the roster/Mattermost
  bootstrap on the server must be configured explicitly; `setup-wiki.mjs` works with any Keycloak given admin
  credentials.
- Metabase (W5-06) is currently only in the `full` profile, so `demo-light` on the VPS has no `/bao-cao`
  dashboard. W6-06 picks one of two: add Metabase to the Internet profile (still without Ollama), or only
  demonstrate the dashboard in the local version. RAM figures from 12/11 and 17/11 are in [tai-nguyen.md](../tai-nguyen.md).
- Only ports 80/443 are open (plus SSH with keys); service ports stay bound to `127.0.0.1` as in the current compose.
- Test accounts for the judges: created separately, never using the sample passwords from the README.
- Whoever rents the server keeps the invoices.

## Tracking

- [x] Check prices on the official BizFly Cloud and Hetzner pages (04/11/2026).
- [x] Option B: rejected on 12/11/2026 because the scope changed to enterprises.
- [x] The supervisor approved option A and its cost (12/11/2026).
- [x] Change the ADR status to **Decided** and update the ADR table.
- [ ] Update issue #36 once the VPS rental and domain steps are confirmed.
- [ ] Rent the VPS (recheck the price when ordering), with working SSH key access — deadline 16/11 so W6-06 can start.
- [x] Server: a Google Cloud VM (asia-southeast1, e2-standard-4: 4 vCPU / 16 GB, 50 GB disk, Ubuntu 24.04) paid from
  the free-trial credit instead of BizFly, so no team cost; static IP, only 22/80/443 open (W6-06).
- [x] Domain `nvquyen.id.vn` (team member's `.id.vn`): `desk.`, `sso.`, `wiki.` subdomains; HTTPS by Caddy (W6-06).
- [x] Public bootstrap: realm without demo accounts, one test account per role, Admin API only on loopback,
  `public-smoke.mjs` ([van-hanh.md §3.7](../van-hanh.md#37-deploying-the-internet-version-w6-06)).

## Sources

- Cloudflare Quick Tunnels (no account needed, no uptime guarantee, for testing only):
  https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/
- BizFly Cloud price list (official, prices excl. VAT): https://bizflycloud.vn/cloud-server/bang-gia
- Hetzner Cost-Optimized price list (official, incl. IPv4): https://www.hetzner.com/cloud/cost-optimized/
