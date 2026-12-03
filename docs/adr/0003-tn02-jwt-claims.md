# 0003. TN-02 — JWT claims inside NestJS transactions

- Status: portable TN-02 passed 8/8 integration tests on 21/10/2026; awaiting full-stack acceptance.
- Date: 21/10/2026.
- Owner: Quyền (TV2), with support from Séc.
- Code: W2-07, TN-02.

## Question

Can the NestJS API use the same RLS as PostgREST when writing to PostgreSQL?

## Implementation

The API verifies the RS256 signature with JWKS, the issuer, audience `dxdesk-api`, expiry,
a UUID `sub`, the database role `authenticated` and the business roles.
One connection is borrowed from the pool for the whole transaction:

```sql
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', $1, true);
-- Queries with positional parameters.
COMMIT;
```

`set_config(..., true)` is equivalent to SET LOCAL but allows the JSON to be parameterised.
Any error causes a ROLLBACK. If the rollback fails, the connection is removed from the pool.
Session-level SET is never used. No business query runs outside a transaction.

PostgREST verifies the signature and audience, then runs `private.check_request` to check the issuer,
identity and required expiry. The extra exp check makes the API and PostgREST reject expired tokens
consistently, even if the PostgREST library allows some clock skew.
`nbf`, if present, must be a number and already in effect; roles must be an array of strings
on both access paths. An object with a Manager key is not accepted in place of the roles array.

## Reproducible trial

```sh
npm ci --prefix apps/api
npm run build --prefix apps/api
npm ci --prefix tools/testing
npm run integration --prefix tools/testing
```

The harness creates an independent portable PostgreSQL 17.10, the official PostgREST 16.4 (SHA-256
verified), a test RSA JWKS and the real NestJS application over HTTP.
No mock database, mock PostgREST or skipped authentication is used.
JWTs are signed with a fixture key, not tokens from a real Keycloak.

Cases: two Employees see only their own data on both paths; staff can read; Critical is Manager-only; forged
owner/status are blocked; audit is generated automatically; rollback keeps no record; 24 interleaved requests
through a 2-connection pool never mix claims; tokens with a wrong signature/issuer/audience or expired are rejected.

## Limits and further acceptance

Actual result: 8/8 tests passed, covering RLS on both access paths, invalid tokens, forged owner prevention,
audit, rollback and the concurrent pool.
The shared RLS approach is kept. This TN-02 run used fixture JWTs and does not confirm a real Keycloak sign-in.
The additional test `tools/testing/native-sso.mjs` passed 10/10 on 21/10/2026 with a real Keycloak 26.8.1:
browser PKCE sign-in, creating tickets/devices, the same token checking RLS on API/PostgREST, refresh and logout.
The two test suites complement each other and do not replace each other's scope.

Compose pins PostgreSQL 17.11; the portable test build is 17.10.
The machine has no Docker yet, so the end-to-end Keycloak/APISIX path is not verified.
The native harness uses a Vite proxy straight to NestJS and does not start APISIX/n8n.
Run `node scripts/stack-test.mjs --restart-n8n` after `make up` to close this criterion.
CI has a separate stack job; its result counts as a pass only after GitHub actually runs it.

If TN-02 fails in the target environment and cannot be fixed in time, the fallback from the slides is to check
permissions in the API, keep RLS for PostgREST and document the cause. The fallback is not enabled because a
single source of permission rules must be kept.

Reference: [PostgREST transactions](https://postgrest.org/en/stable/references/transactions.html).
