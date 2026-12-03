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
//
// #90: derive a hardened realm for an Internet deployment from the local demo realm.
// The demo realm is never modified, so local acceptance scripts keep their accounts
// and password grant. This does NOT make `dxdesk.mjs up` support public mode.
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const PUBLIC_REALM_POLICY = {
  sslRequired: 'external',
  registrationAllowed: false,
  resetPasswordAllowed: false,
  passwordPolicy: 'length(12) and notUsername(undefined) and notEmail(undefined)',
  bruteForceProtected: true,
  permanentLockout: false,
  failureFactor: 10,
  waitIncrementSeconds: 60,
  maxFailureWaitSeconds: 900,
  // Revoked roles stay usable until the access token expires (accepted risk, see docs/van-hanh.md).
  accessTokenLifespan: 900,
  ssoSessionIdleTimeout: 1800,
  ssoSessionMaxLifespan: 36000,
};

function publicOrigin(value, name) {
  let url;
  try { url = new URL(value); } catch { throw new Error(`${name} must be an https origin`); }
  const local = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(url.hostname) || url.hostname.endsWith('.localhost');
  if (url.protocol !== 'https:' || local || url.hostname.includes('*') || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) {
    throw new Error(`${name} must be an https origin on a public host, without path or credentials`);
  }
  return url.origin;
}

// Redirects per known client. An unknown client with redirects fails closed.
const redirects = {
  'dxdesk-web': (web) => ({ redirectUris: [`${web}/*`], webOrigins: ['+'] }),
  'dxdesk-device': (web) => ({ redirectUris: [`${web}/thiet-bi/*`], webOrigins: ['+'], logout: `${web}/*` }),
  wikijs: (_web, wiki) => ({ redirectUris: [`${wiki}/login/keycloak/callback`], webOrigins: [wiki], logout: `${wiki}/*` }),
};

export function renderPublicRealm(realm, { webOrigin, wikiOrigin }) {
  const web = publicOrigin(webOrigin, 'webOrigin');
  const wiki = publicOrigin(wikiOrigin, 'wikiOrigin');
  const result = structuredClone(realm);
  Object.assign(result, PUBLIC_REALM_POLICY);
  // Real accounts are created by an administrator; no demo identity or password is imported.
  result.users = [];
  for (const client of result.clients ?? []) {
    if (client.secret) throw new Error(`${client.clientId}: do not keep a client secret in the realm file`);
    if (!client.bearerOnly) client.directAccessGrantsEnabled = false;
    if (!client.redirectUris) continue;
    const target = redirects[client.clientId]?.(web, wiki);
    if (!target) throw new Error(`${client.clientId}: no public redirect rule`);
    client.redirectUris = target.redirectUris;
    client.webOrigins = target.webOrigins;
    if (target.logout) client.attributes = { ...client.attributes, 'post.logout.redirect.uris': target.logout };
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [webOrigin, wikiOrigin, output] = process.argv.slice(2);
  if (!output) {
    console.error('Usage: node scripts/render-public-realm.mjs <web-https-origin> <wiki-https-origin> <output.json>');
    process.exit(1);
  }
  const source = new URL('../infra/keycloak/realm-dxdesk.json', import.meta.url);
  const rendered = renderPublicRealm(JSON.parse(await readFile(source, 'utf8')), { webOrigin, wikiOrigin });
  // "wx": never overwrite an existing file, in particular not the demo realm.
  await writeFile(resolve(output), JSON.stringify(rendered, null, 2) + '\n', { flag: 'wx' });
  console.log('Public realm written. Review it before importing; it contains no users.');
}
