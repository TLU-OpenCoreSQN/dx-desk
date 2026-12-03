# DX-Desk Web

User interface of **DX-Desk**, the internal IT request desk built on the **DX-OS Open-Core** platform following the
H-P-D-I model (TLU-OpenCoreSQN). The interface itself is in Vietnamese.

## Tech stack

- **React 18** + **TypeScript** (strict mode)
- **Vite 7** (dev server on port `5173`, proxies `/api` and `/rest` to `http://localhost:9080`)
- **Tailwind CSS 4** with the theme tokens described in [DESIGN.md](../../DESIGN.md); Be Vietnam Pro font
  self-hosted, no external font loading
- **React Router 7** (client-side routing)
- **keycloak-js** (OIDC Authorization Code + PKCE S256, no tokens in localStorage/sessionStorage, automatic
  `updateToken(30)` refresh)
- **Vitest** + **@testing-library/react** (unit and integration tests for auth, the API client, form validation and
  role permissions)
- **nginx Alpine** (production server on port 80 with SPA fallback and the `/healthz` health check)

## Environment variables

Copy `.env.example` to `.env` if you need to customise:

| Variable | Default | Meaning |
|---|---|---|
| `VITE_KEYCLOAK_URL` | `http://localhost:8080` | Keycloak OIDC server URL |
| `VITE_KEYCLOAK_REALM` | `dxdesk` | Authentication realm |
| `VITE_KEYCLOAK_CLIENT_ID` | `dxdesk-web` | Public client ID (PKCE S256) |
| `VITE_API_BASE_URL` | `/api` | API base path (same origin through APISIX) |
| `VITE_PROXY_TARGET` | `http://localhost:9080` | APISIX address for the dev proxy |

## Installation and development

```bash
cd apps/web

# Install the exact dependencies from package-lock.json
npm ci

# Start the development server (port 5173)
npm run dev

# Run the automated tests
npm test

# Type-check and build for production
npm run build
```

## Module structure (W6-11)

```text
src/modules/
  types.ts, access.ts      # manifest types and role rules (Employee < Agent < Manager)
  registry.ts              # module registry, builds routes and Sidebar entries
  config.ts                # reads /config/modules.json at run time
  ModuleContext.tsx        # ModuleProvider, useModules, useModuleEnabled
  core/ desk/ devices/ data/
    manifest.ts            # code, name, icon, minimum role, pages and menu entries
    pages/                 # pages of the module
```

To add a page, put the file in the module's `pages/` and declare it in `manifest.ts`; do not edit `App.tsx` or
`Sidebar.tsx`. The default `public/config/modules.json` enables all four modules; when running with Compose,
`config/doanh-nghiep/modules.json` is mounted over it (see `docs/cai-dat.md`).

## Production Docker image

The Docker image uses a multi-stage build (`node:22.22.0-alpine` + `nginx:1.28.0-alpine`):

```bash
# Build the Docker image
docker build -t dx-desk-web:0.1.0 .

# Test the static web alone (this port has no API gateway)
docker run -d --name dx-desk-web -p 127.0.0.1:8081:80 dx-desk-web:0.1.0

# Container health check
curl http://localhost:8081/healthz
```

## Features delivered in week 2

1. **Signed-out home page**:
   - Shows the service information and the API connection status (`/api/health`).
   - Explicit sign-in button through Keycloak SSO.
   - Still renders correctly when the Keycloak server is temporarily unavailable.

2. **OIDC authentication and session management**:
   - Authorization Code flow with PKCE S256.
   - Access and refresh tokens are never written to persistent storage; they live in memory only.
   - Calls `updateToken(30)` before every business API request.
   - Shows the user name and role (`Employee`, `Agent`, `Manager`).
   - Safe sign-out that returns to the same origin (`window.location.origin`).

3. **Ticket list**:
   - Loads real data through `GET /api/tickets?limit=25&offset=0`.
   - Standard pagination (previous / next page) with correct empty, loading and error states.
   - Never generates fake data or invented statistics.

4. **Create ticket**:
   - Loads the real categories from `GET /api/categories`.
   - Strict validation: title 5..200 characters, description 10..5000 characters.
   - Priorities: `low`, `normal`, `high`, `critical`.
   - `critical` is restricted to users with the `Manager` role.

5. **Ticket detail and events**:
   - Loads details through `GET /api/tickets/:id`.
   - Shows the real event timeline through `GET /api/tickets/:id/events`.
   - Explains planned features (status changes, conversation, attachments) instead of showing buttons that do
     nothing.

6. **Device request (fallback proof)**:
   - Loads real requests through `GET /api/device-requests?limit=25&offset=0`.
   - Sends new requests through `POST /api/device-requests` with `{device_type, reason, quantity}`.
   - Never sends status or permission fields to the server, as required by the back-end contract.

Later weeks added status changes, attachments, the work queue, approvals, reports and the AI assistant; see the
[CHANGELOG](../../CHANGELOG.md).

## Notes and license

Current tests and limits: [week 2 report](../../docs/archive/bao-cao-kiem-thu-tuan-2.md) (Vietnamese).
UI tests based on fixtures do not replace acceptance on a real Keycloak/APISIX.
Tailwind 4 needs a modern browser: Chrome 111+, Safari 16.4+, Firefox 128+.
See the [Tailwind upgrade guide](https://tailwindcss.com/docs/upgrade-guide).

The source code is distributed under the [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) license.
Every source file carries the SPDX header and Apache License notice required by the project's REUSE setup.
