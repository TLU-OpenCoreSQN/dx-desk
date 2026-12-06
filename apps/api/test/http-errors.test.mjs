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
// Real Nest/Express HTTP parser and filter; database startup is stubbed, no stack services.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../dist/app.js';
import { Database } from '../dist/database.js';
import { JwtGuard } from '../dist/auth.js';

test('HTTP JSON errors retain client status, hide parser details and stop before guards/database', async t => {
  const previous = {};
  for (const [name, value] of Object.entries({
    DATABASE_URL: 'postgres://unused:unused@127.0.0.1:1/unused',
    OIDC_ISSUER: 'http://127.0.0.1:1/realms/unused',
    OIDC_AUDIENCE: 'dxdesk-api',
    OIDC_JWKS_URL: 'http://127.0.0.1:1/jwks',
  })) {
    previous[name] = process.env[name];
    process.env[name] = value;
  }
  t.after(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  t.mock.method(Database.prototype, 'onModuleInit', async () => {});
  const guard = t.mock.method(JwtGuard.prototype, 'canActivate');
  const app = await createApp();
  t.after(() => app.close());
  const db = app.get(Database);
  t.mock.method(db.pool, 'query', () => assert.fail('Invalid JSON must not query the database'));
  t.mock.method(db, 'asUser', () => assert.fail('Invalid JSON must not start a user transaction'));
  await app.listen(0, '127.0.0.1');
  const endpoint = `${await app.getUrl()}/api/tickets`;

  for (const body of ['{"private":"parser-input-must-not-appear",', '"parser-input-must-not-appear"']) {
    const response = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
    });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
      message: 'Nội dung JSON không hợp lệ.', error: 'Bad Request', statusCode: 400,
    });
  }
  const response = await fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content_base64: 'x'.repeat(16 * 1024 * 1024) }),
  });
  assert.equal(response.status, 413);
  assert.deepEqual(await response.json(), {
    message: 'Nội dung yêu cầu vượt quá giới hạn 16 MiB.', error: 'Payload Too Large', statusCode: 413,
  });
  assert.equal(guard.mock.calls.length, 0, 'Parser errors must stop before authentication/controller work');

  const unauthorized = await fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
  });
  assert.equal(unauthorized.status, 401, 'A valid JSON body still follows the usual JWT guard');
  assert.equal(guard.mock.calls.length, 1);
});

test('Employee directory without EMPLOYEE_IMPORT_CLIENT_SECRET returns 503 with its fixed message, not a generic 500', async t => {
  const previous = {};
  for (const [name, value] of Object.entries({
    DATABASE_URL: 'postgres://unused:unused@127.0.0.1:1/unused',
    OIDC_ISSUER: 'http://127.0.0.1:1/realms/unused',
    OIDC_AUDIENCE: 'dxdesk-api',
    OIDC_JWKS_URL: 'http://127.0.0.1:1/jwks',
    EMPLOYEE_IMPORT_KEYCLOAK_URL: 'http://127.0.0.1:1',
    EMPLOYEE_IMPORT_CLIENT_SECRET: '',
  })) {
    previous[name] = process.env[name];
    process.env[name] = value;
  }
  t.after(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  t.mock.method(Database.prototype, 'onModuleInit', async () => {});
  t.mock.method(JwtGuard.prototype, 'canActivate', context => {
    context.switchToHttp().getRequest().claims = { sub: '00000000-0000-4000-8000-000000000001', realm_access: { roles: ['Manager'] } };
    return true;
  });
  const app = await createApp();
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  const response = await fetch(`${await app.getUrl()}/api/employee-imports/employees`);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    statusCode: 503, message: 'Chưa cấu hình dịch vụ nhập nhân viên (EMPLOYEE_IMPORT_CLIENT_SECRET).',
  });
});
