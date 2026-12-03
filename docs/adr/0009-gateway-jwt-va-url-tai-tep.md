# 0009. JWT at APISIX and file download capabilities through the API

- Date: 30/10/2026. Status: implemented, accepted with the gateway container.
- Scope: W3-06, W3-07; supplements ADR 0007.

`openid-connect` at APISIX uses a PEM public key generated from Keycloak's RS256 JWKS.
`dxdesk.mjs up` loads the exact public issuer and audience from `.env`, writes the generated configuration
`infra/apisix/runtime.yaml` and restarts the gateway. The template is still reviewed in git; the runtime file
contains no private key/client secret. This avoids calling the public `localhost` JWKS from inside the container
(the cause of CI #15) without relaxing the issuer.
The API/PostgREST still verify the token, and RLS protects each row/column.

The plugin enables bearer_only, RS256 only, rejects alg none/unsupported algorithms, and requires issuer and
audience verification on `/api/*` and `/rest/*`. Health and signed file content are the two specific exceptions.
A wrong audience returns 403 from the plugin; a missing/forged/expired/wrong-issuer token → 401.
Rate limit 30 req/s + burst 10 on both data paths. Gateway body 20 MiB, API parser 16 MiB, file business rule
10 MiB. The access log drops the query and Authorization.

When rotating keys: run `node scripts/dxdesk.mjs up` again to sync both PostgREST and the gateway. If the JWKS has
several RS256 signing keys, set `GATEWAY_SIGNING_KID` in `.env` to pick the active key and run up; the runner
refuses to pick one implicitly. During the key switch window, old tokens may be rejected by the gateway and users
need to sign in again. Automatic multi-key rotation does not exist yet; zero-downtime rotation is not advertised.

File downloads use an HMAC capability from the API instead of exposing S3/Filer to the browser. The URL-issuing
endpoint checks JWT/RLS and clean status; the reading endpoint checks the signature/120-second TTL and clean status
once more, then streams from the Filer. Only `api_login` can call the internal metadata read function of migration
007; anon/authenticated cannot call it and PostgREST does not expose the private schema.
Bearer URLs cannot be revoked per user immediately; changing the signing key revokes all of them.

Verification: `node tools/testing/gateway-test.mjs` uses a real APISIX 3.19.0, an HTTP upstream and an RSA
fixture to check signature, expiry, issuer, audience, 429, 413 and the content route exception. Integration tests
check ownership/clean/altered signatures/TTL/bytes. The CI stack checks real Keycloak and ClamAV/SeaweedFS; the
browser checks PKCE+OTP and the ticket workflow.

Sources: [APISIX plugin at tag 3.19.0](https://github.com/apache/apisix/blob/3.19.0/docs/en/latest/plugins/openid-connect.md),
[implementation at the same tag](https://github.com/apache/apisix/blob/3.19.0/apisix/plugins/openid-connect.lua).
