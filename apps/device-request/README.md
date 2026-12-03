# Device request (app 2)

The second application on DX-Desk's Tier 1, built to prove the shared platform: it has **no back end of its own** and
uses only the existing Keycloak + APISIX + PostgREST + RLS. The user interface is in Vietnamese
("Xin cấp thiết bị").

- React 18 + TypeScript + Vite 7 + Tailwind 4, served by nginx under `/thiet-bi/` behind APISIX.
- Sign-in: public Keycloak client `dxdesk-device` (Authorization Code + PKCE S256), same realm and same session as
  DX-Desk. Tokens are kept in memory only.
- Data: `GET/POST /rest/device_requests`, `POST /rest/rpc/transition_device_request`,
  `GET /rest/device_request_events` with the user's token. PostgreSQL decides who can see and do what
  (migration 018, policy 003); `src/workflow.ts` only chooses which buttons to show.
- Handover record (W5-03): the "Tải biên bản (PDF)" (download record) button calls
  `POST /api/device-requests/:id/handover-url` of the shared Service Desk API to get a signed URL; this is the app's
  only `/api` call.

| Role | Screens |
|---|---|
| Everyone with a department | Request form (type, quantity, reason) and their own requests |
| Manager | Approval queue of their department: approve / reject (reason required) |
| Agent (IT) | Approved requests: start preparing → confirm handover |

## Commands

```sh
npm ci --prefix apps/device-request
npm run dev --prefix apps/device-request     # http://localhost:5174/thiet-bi/ (needs a running stack)
npm run build --prefix apps/device-request   # tsc + vite build + THIRD-PARTY-LICENSES.txt
npm test --prefix apps/device-request        # vitest
```

Environment variables: see `.env.example`. Approval flow and error codes: `docs/api/contract.md`.
