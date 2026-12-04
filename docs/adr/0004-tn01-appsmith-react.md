# 0004. TN-01 / QĐ-1 — The device request app uses React

- Status: Accepted through the W5-01 review. React has been implemented as a separate app 2.
- Date: 21/10/2026.
- Owner per the plan: Séc (TV3), with support from Quyền.
- Code: W2-09, TN-01, QĐ-1.

## Criteria

Appsmith Community must sign in with Keycloak, call APISIX/PostgREST with the user's own token, have RLS block
other people's data, and export its configuration as JSON.
A shared account must never stand in for the user's identity.

## Documentary evidence

On 21/10/2026 the [official OIDC documentation](https://docs.appsmith.com/getting-started/setup/instance-configuration/authentication/openid-connect-oidc)
was labelled Enterprise. The [plan features page](https://www.appsmith.com/pricing)
places SAML/OIDC SSO in Enterprise. This does not meet the plan's requirement of native OIDC integration on
Community.

This is a documentation assessment, **not the result of a runtime Appsmith sign-in trial**.
The machine has no Docker; there is no fake Appsmith export and no claim that Appsmith RLS passed.
It must not be generalised to say that every form of Appsmith custom auth is impossible.

## Implementation decision

Apply the fallback stated on slide 16: a "Xin cấp thiết bị" (device request) page in the same React application
and Keycloak session as DX-Desk. It uses the `/api/device-requests` API with the same RLS as PostgREST. The
minimal skeleton lets users create and view their own requests. The approval/fulfilment workflow belongs to
week 5 and is not implemented in week 2.

This part reuses Tier 1's Keycloak, APISIX and PostgreSQL and builds no separate sign-in system or data store.
Backend tests verify that Employee B cannot read A's requests. The native SSO harness on 21/10/2026 created a
`pending` device request through the browser with a real Keycloak and checked API/PostgREST permissions of two
Employees and staff. Acceptance through APISIX/containers and a runtime Appsmith trial have not been done.

## Consequences

No Enterprise plan or shared login is needed. The team loses the Appsmith low-code evidence and must present the
chosen fallback honestly.
The sample Appsmith client is kept in the realm so it can be re-evaluated; its client secret is never put in the
frontend.

## W5-01 update (13/11/2026): separate app 2

Week 5 split the device page into a separate React application `apps/device-request` to show that Tier 1 is a
shared platform, in line with the original TN-01 criteria:

- **No backend of its own.** The browser calls PostgREST through APISIX (`/rest/device_requests`,
  `/rest/rpc/transition_device_request`) with the user's own token; no service account.
  Approval rules and read permissions live in PostgreSQL (migration 018, policy 003).
- **Its own OIDC client** `dxdesk-device` (public, PKCE S256, redirects only under `/thiet-bi/`), in the same realm.
  Because the Keycloak session is shared, someone already signed in to DX-Desk does not sign in again for app 2.
- **Same origin** `http://localhost:9080/thiet-bi/` behind APISIX: no new port, no CORS needed.
- A fresh realm no longer includes the trial `appsmith` client. On a running realm, an administrator confirms the client is no longer used before removing it.
- The `/device-requests` page in `apps/web` and `/api/device-requests` are kept for compatibility.
  The sidebar has one device entry. From that page, an explicitly labelled link opens app 2 in a new tab,
  preserving the portal context. App 2 links back to `/device-requests`, including during sign-in and errors.
  It remains a separate Tier 3 application demonstrating reuse of the platform, with its own OIDC client and
  direct PostgREST integration; the navigation change does not merge the two applications.

A runtime Appsmith trial has still not been done and is no longer planned.

## Navigation update (04/12/2026): one entry point for requests

Employees no longer have a separate device menu entry. **Gửi yêu cầu** (`/gui-yeu-cau`) asks first whether they
want to report an issue (ticket) or request a new device, and **Phiếu của tôi** (`/phieu-cua-toi`,
`GET /api/my-requests`) lists both kinds together. The `/device-requests` page stays in the sidebar as
**Yêu cầu thiết bị** for Agents and Managers, who handle the requests, and still links to app 2. The data model,
the device request state machine, the separate app `apps/device-request` and its OIDC client are unchanged, so the
TN-01 evidence above still holds.
