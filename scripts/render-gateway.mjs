// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
//
// Copyright 2026 TLU-OpenCoreSQN (https://github.com/TLU-OpenCoreSQN/dx-desk)
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import { createPublicKey } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// Report-only policy. Keycloak serves sign-in/token calls on its own origin; the
// analytics page frames the Metabase dashboard.
export function contentSecurityPolicy(issuer, metabaseUrl = 'http://localhost:18031') {
  const keycloak = new URL(issuer).origin;
  const metabase = new URL(metabaseUrl).origin;
  return [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:", "font-src 'self' data:", `connect-src 'self' ${keycloak}`,
    `frame-src ${keycloak} ${metabase}`, "object-src 'none'", "base-uri 'self'",
    `form-action 'self' ${keycloak}`, "frame-ancestors 'none'",
  ].join('; ');
}

export function renderGateway(template, jwks, issuer, audience, kid, metabaseUrl) {
  const keys = jwks.keys?.filter(key => key.kty === 'RSA' && key.use === 'sig'
    && key.alg === 'RS256' && (!kid || key.kid === kid)) ?? [];
  if (keys.length !== 1) throw new Error('Select exactly one RS256 signing key with GATEWAY_SIGNING_KID when rotating keys.');
  const pem = createPublicKey({ key: keys[0], format: 'jwk' }).export({ type: 'spki', format: 'pem' });
  return template.replaceAll('__DXDESK_PUBLIC_KEY__', JSON.stringify(pem))
    .replaceAll('__DXDESK_ISSUER__', JSON.stringify(issuer))
    .replaceAll('__DXDESK_CSP__', () => JSON.stringify(contentSecurityPolicy(issuer, metabaseUrl)))
    .replaceAll('__DXDESK_AUDIENCE__', JSON.stringify(audience));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [template, jwks, issuer, audience, output] = process.argv.slice(2);
  if (!output) throw new Error('Usage: render-gateway.mjs template jwks issuer audience output');
  await writeFile(output, renderGateway(await readFile(template, 'utf8'), JSON.parse(await readFile(jwks, 'utf8')),
    issuer, audience, process.env.GATEWAY_SIGNING_KID, process.env.METABASE_PUBLIC_URL || undefined));
}
