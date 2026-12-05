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
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { setupChannelsAndRoster } from '../scripts/setup-automation.mjs';

async function bootstrapFixture(t, tokenState) {
  const directory = await mkdtemp(join(tmpdir(), 'dxdesk-mattermost-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const env = {
    AUTOMATION_ENABLED: 'true', KEYCLOAK_PUBLIC_URL: 'http://localhost:8080', KEYCLOAK_REALM: 'dxdesk',
    KEYCLOAK_ADMIN: 'fixture-admin', KEYCLOAK_ADMIN_PASSWORD: 'fixture-password',
    AUTOMATION_CLIENT_ID: 'dxdesk-automation', AUTOMATION_CLIENT_SECRET: 'fixture-client-secret',
    APISIX_PORT: '9080', MATTERMOST_PORT: '18065', MATTERMOST_ADMIN_PASSWORD: 'fixture-admin-password',
    MATTERMOST_DEMO_PASSWORD: 'fixture-demo-password', MATTERMOST_BOT_TOKEN: 'stored-bot-token',
  };
  await writeFile(join(directory, '.env'), 'MATTERMOST_BOT_TOKEN=stored-bot-token\n');
  const roles = { 'employee.a': 'Employee', 'employee.b': 'Employee', 'agent.1': 'Agent', 'agent.2': 'Agent', 'manager.1': 'Manager' };
  const users = Object.entries(roles).map(([username, role]) => ({
    id: username, username, role, enabled: true, attributes: { department: ['test-department'] },
  }));
  const requests = [];
  const channels = new Map();
  let createdTokens = 0;
  const reply = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json', ...headers },
  });
  t.mock.method(console, 'log', () => {});
  t.mock.method(globalThis, 'fetch', async (input, options = {}) => {
    const url = new URL(input);
    const method = options.method || 'GET';
    const path = url.pathname;
    requests.push({ path, method });
    if (path.endsWith('/protocol/openid-connect/token')) return reply({ access_token: 'fixture-identity-token' });
    if (path === '/api/system/teams') return reply({ data: [] });
    if (path === '/api/system/roster') return reply({});
    if (path === '/admin/realms/dxdesk/users') return reply(users.filter(user => user.username === url.searchParams.get('username')));
    if (path.endsWith('/role-mappings/realm/composite')) {
      const user = users.find(user => path.includes('/users/' + user.id + '/'));
      return reply([{ name: user.role }]);
    }
    if (path === '/api/v4/users' && method === 'POST') return reply({}, 403);
    if (path === '/api/v4/users/login') return reply({}, 200, { token: 'fixture-session' });
    if (path === '/api/v4/users/logout') return reply({});
    if (path === '/api/v4/teams/name/dxdesk') return reply({ id: 'fixture-team' });
    if (path.startsWith('/api/v4/users/username/')) {
      const username = decodeURIComponent(path.split('/').at(-1));
      return reply({ id: username === 'dxdesk-notifier' ? 'fixture-bot' : username });
    }
    if (path === '/api/v4/users/me') {
      if (options.headers?.Authorization === 'Bearer stored-bot-token') {
        if (tokenState === 'unavailable') return reply({}, 503);
        if (tokenState === 'invalid') return reply({}, 401);
        return reply({ id: tokenState === 'wrong-user' ? 'other-user' : 'fixture-bot', is_bot: tokenState !== 'wrong-user' });
      }
      return reply({ id: 'fixture-admin' });
    }
    if (path === '/api/v4/users/fixture-bot/tokens') {
      createdTokens++;
      return reply({ token: 'replacement-bot-token', user_id: 'fixture-bot' }, 201);
    }
    if (path.startsWith('/api/v4/teams/fixture-team/channels/name/')) {
      const name = path.split('/').at(-1);
      return channels.has(name) ? reply(channels.get(name)) : reply({}, 404);
    }
    if (path === '/api/v4/channels' && method === 'POST') {
      const body = JSON.parse(options.body);
      const channel = { ...body, id: 'channel-' + channels.size };
      channels.set(body.name, channel);
      return reply(channel, 201);
    }
    if (/^\/api\/v4\/(channels|teams)\/.+\/members$/.test(path)) return reply(method === 'GET' ? [] : {});
    throw new Error('Unexpected bootstrap request: ' + method + ' ' + path);
  });
  return { directory, env, requests, createdTokens: () => createdTokens };
}

for (const tokenState of ['invalid', 'wrong-user', 'valid', 'unavailable']) {
  test(`Mattermost bootstrap handles stored bot tokens: ${tokenState}`, async t => {
    const fixture = await bootstrapFixture(t, tokenState);
    if (tokenState === 'unavailable') {
      await assert.rejects(setupChannelsAndRoster(fixture.directory, fixture.env), /503/);
      assert.equal(fixture.createdTokens(), 0, 'A temporary outage must not rotate credentials');
      assert.equal(fixture.env.MATTERMOST_BOT_TOKEN, 'stored-bot-token');
      assert.equal(parseEnv(await readFile(join(fixture.directory, '.env'), 'utf8')).MATTERMOST_BOT_TOKEN, 'stored-bot-token');
      return;
    }
    await setupChannelsAndRoster(fixture.directory, fixture.env);
    const replace = tokenState !== 'valid';
    assert.equal(fixture.createdTokens(), replace ? 1 : 0);
    const expected = replace ? 'replacement-bot-token' : 'stored-bot-token';
    assert.equal(fixture.env.MATTERMOST_BOT_TOKEN, expected);
    assert.equal(parseEnv(await readFile(join(fixture.directory, '.env'), 'utf8')).MATTERMOST_BOT_TOKEN, expected);
    assert.ok(fixture.requests.some(request => request.path === '/api/v4/users/me'));
  });
}
