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
// W6-06 (ADR 0010): kiểm thử nhanh bản Internet qua đúng các tên miền HTTPS mà giám khảo dùng.
// Không đăng nhập bằng mật khẩu (realm public tắt password grant): chỉ kiểm tra lớp vỏ (HTTPS, HSTS,
// chuyển hướng, trang quản trị bị chặn), API từ chối khách vô danh, token dịch vụ đi qua cổng public,
// và danh sách tài khoản (không còn tài khoản demo, đủ tài khoản thử). Không in bí mật nào.
// Chạy trên máy chủ: node scripts/dxdesk.mjs verify (DXDESK_DEPLOYMENT=public).
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { DEMO_ACCOUNTS, PUBLIC_TEST_ACCOUNTS, isPublic, keycloakAdminUrl, webPublicUrl } from './accounts.mjs';
import { adminApi } from './setup-directory.mjs';
import { wikiEnabled } from './setup-wiki.mjs';
import { metabaseEnabled } from './setup-metabase.mjs';
import { verifyPublicMetabase } from './public-metabase.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const env = parseEnv(await readFile(resolve(root, '.env'), 'utf8'));
if (process.env.DXDESK_DEPLOYMENT !== undefined) env.DXDESK_DEPLOYMENT = process.env.DXDESK_DEPLOYMENT;
if (!isPublic(env)) {
  console.error('public-smoke chỉ dành cho DXDESK_DEPLOYMENT=public; bản local dùng scripts/stack-test.mjs.');
  process.exit(1);
}
const desk = webPublicUrl(env);
const sso = String(env.KEYCLOAK_PUBLIC_URL).replace(/\/+$/, '');
const issuer = `${sso}/realms/${env.KEYCLOAK_REALM}`;
const report = { started_at: new Date().toISOString(), desk, sso, checks: [], passed: false };

const get = (url, init = {}) => fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000), ...init });
async function check(name, operation) {
  try { await operation(); report.checks.push({ name, passed: true }); console.log(`PASS ${name}`); }
  catch (error) { report.checks.push({ name, passed: false, error: error.message }); console.error(`FAIL ${name}: ${error.message}`); }
}

await check('desk HTTPS + HSTS + header bảo mật', async () => {
  const response = await get(desk + '/');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('strict-transport-security') ?? '', /max-age=\d+/);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
});
await check('HTTP chuyển sang HTTPS', async () => {
  const response = await get(desk.replace(/^https:/, 'http:') + '/');
  assert.ok([301, 302, 307, 308].includes(response.status), `HTTP ${response.status}`);
  assert.ok((response.headers.get('location') ?? '').startsWith('https://'));
});
await check('API health', async () => {
  const response = await get(desk + '/api/health');
  assert.equal(response.status, 200);
});
await check('API từ chối khách vô danh', async () => {
  for (const path of ['/api/tickets', '/rest/tickets', '/api/analytics/embed']) assert.equal((await get(desk + path)).status, 401, path);
});
await check('issuer Keycloak đúng tên miền public', async () => {
  const response = await get(issuer + '/.well-known/openid-configuration');
  assert.equal(response.status, 200);
  assert.equal((await response.json()).issuer, issuer);
});
await check('trang quản trị và realm master không ra Internet', async () => {
  for (const path of ['/admin/', '/admin/master/console/', '/realms/master/.well-known/openid-configuration', '/'])
    assert.equal((await get(sso + path)).status, 404, path);
});
await check('password grant bị tắt', async () => {
  const response = await get(issuer + '/protocol/openid-connect/token', {
    method: 'POST', body: new URLSearchParams({ grant_type: 'password', client_id: 'dxdesk-web', username: 'khong-ton-tai', password: 'x' }),
  });
  assert.notEqual(response.status, 200);
  assert.equal((await response.json()).error, 'unauthorized_client');
});
if (wikiEnabled(env)) await check('Wiki.js HTTPS', async () => {
  const response = await get(String(env.WIKI_PUBLIC_URL).replace(/\/+$/, '') + '/healthz');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('strict-transport-security') ?? '', /max-age=\d+/);
});
if (metabaseEnabled(env)) await check('Metabase HTTPS, HSTS và dashboard nhúng (full)', () => verifyPublicMetabase(env));
if (env.AUTOMATION_ENABLED === 'true' && env.AUTOMATION_CLIENT_SECRET) await check('token dịch vụ qua cổng public', async () => {
  // Lấy token qua địa chỉ loopback như mọi script máy chủ; issuer vẫn là tên miền public (KC_HOSTNAME),
  // nên APISIX chấp nhận nó là bằng chứng cấu hình issuer/JWKS khớp nhau.
  const token = await fetch(keycloakAdminUrl(env) + `/realms/${env.KEYCLOAK_REALM}/protocol/openid-connect/token`, {
    method: 'POST', signal: AbortSignal.timeout(15000),
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: env.AUTOMATION_CLIENT_ID, client_secret: env.AUTOMATION_CLIENT_SECRET }),
  });
  assert.equal(token.status, 200, 'client_credentials');
  const { access_token } = await token.json();
  assert.equal(JSON.parse(Buffer.from(access_token.split('.')[1], 'base64url')).iss, issuer);
  const response = await get(desk + '/api/system/outbox', { headers: { Authorization: 'Bearer ' + access_token } });
  assert.equal(response.status, 200);
});
await check('không có tài khoản demo, đủ tài khoản thử', async () => {
  const admin = await adminApi(env);
  for (const username of Object.keys(DEMO_ACCOUNTS))
    assert.equal((await admin('/users?exact=true&username=' + encodeURIComponent(username))).length, 0, `còn ${username}`);
  for (const [username, account] of Object.entries(PUBLIC_TEST_ACCOUNTS)) {
    const [user] = await admin('/users?exact=true&username=' + encodeURIComponent(username));
    assert.ok(user?.enabled, `thiếu ${username}`);
    const roles = (await admin('/users/' + user.id + '/role-mappings/realm')).map(role => role.name);
    assert.ok(roles.includes(account.role), `${username} thiếu vai trò ${account.role}`);
  }
});

report.passed = report.checks.every(item => item.passed);
report.finished_at = new Date().toISOString();
await mkdir(resolve(root, '.local/reports'), { recursive: true });
await writeFile(resolve(root, '.local/reports/public-smoke.json'), JSON.stringify(report, null, 2) + '\n');
console.log(report.passed ? 'Public smoke: PASS' : 'Public smoke: FAIL (.local/reports/public-smoke.json)');
process.exitCode = report.passed ? 0 : 1;
