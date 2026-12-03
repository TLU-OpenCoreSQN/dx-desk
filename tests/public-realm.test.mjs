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

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { renderPublicRealm } from '../scripts/render-public-realm.mjs';

const source = JSON.parse(await readFile(new URL('../infra/keycloak/realm-dxdesk.json', import.meta.url), 'utf8'));
const origins = { webOrigin: 'https://desk.example.org', wikiOrigin: 'https://wiki.example.org' };

test('#90: public realm drops demo accounts and password grant, and hardens sign-in', () => {
  const before = structuredClone(source);
  const realm = renderPublicRealm(source, origins);
  assert.deepEqual(source, before, 'the demo realm object is not modified');
  assert.deepEqual(realm.users, []);
  assert.doesNotMatch(JSON.stringify(realm), /DxDesk@2026|localhost|127\.0\.0\.1/);
  assert.equal(realm.sslRequired, 'external');
  assert.equal(realm.registrationAllowed, false);
  assert.equal(realm.bruteForceProtected, true);
  assert.match(realm.passwordPolicy, /length\(12\).*notUsername/);
  assert.equal(realm.accessTokenLifespan, 900);
  assert.ok(realm.ssoSessionIdleTimeout > 0 && realm.ssoSessionMaxLifespan >= realm.ssoSessionIdleTimeout);
  for (const client of realm.clients) assert.ok(!client.directAccessGrantsEnabled, client.clientId);
  const client = id => realm.clients.find(item => item.clientId === id);
  assert.deepEqual(client('dxdesk-web').redirectUris, ['https://desk.example.org/*']);
  assert.deepEqual(client('dxdesk-device').redirectUris, ['https://desk.example.org/thiet-bi/*']);
  assert.deepEqual(client('wikijs').redirectUris, ['https://wiki.example.org/login/keycloak/callback']);
  assert.deepEqual(realm.roles, source.roles);
  assert.deepEqual(realm.components, source.components);
});

test('#90: public realm rejects unsafe origins, unknown clients and embedded secrets', () => {
  for (const bad of ['http://desk.example.org', 'https://localhost', 'https://127.0.0.1', 'https://app.localhost',
    'https://*.example.org', 'https://desk.example.org/path', 'https://user:pw@desk.example.org', 'not-a-url', undefined]) {
    assert.throws(() => renderPublicRealm(source, { ...origins, webOrigin: bad }), /webOrigin/, String(bad));
    assert.throws(() => renderPublicRealm(source, { ...origins, wikiOrigin: bad }), /wikiOrigin/, String(bad));
  }
  const unknown = structuredClone(source);
  unknown.clients.push({ clientId: 'new-app', redirectUris: ['http://localhost:1/*'] });
  assert.throws(() => renderPublicRealm(unknown, origins), /new-app/);
  const secret = structuredClone(source);
  secret.clients[0].secret = 'x';
  assert.throws(() => renderPublicRealm(secret, origins), /client secret/);
});
