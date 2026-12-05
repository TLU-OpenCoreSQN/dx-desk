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
// W6-06: chọn danh sách tài khoản và địa chỉ quản trị theo chế độ triển khai, tạo tài khoản thử public.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { DEMO_ACCOUNTS, PUBLIC_TEST_ACCOUNTS, isPublic, keycloakAdminUrl, rosterAccounts, webPublicUrl } from '../scripts/accounts.mjs';
import { PUBLIC_ACCOUNTS_FILE, accountRepresentation, setupPublicAccounts, testPassword } from '../scripts/setup-public-accounts.mjs';
import { verifyPublicMetabase } from '../scripts/public-metabase.mjs';

const local = { KEYCLOAK_PUBLIC_URL: 'http://localhost:8080/', APISIX_PORT: '9080' };
const pub = { DXDESK_DEPLOYMENT: 'public', KEYCLOAK_PUBLIC_URL: 'https://sso.example.org', KEYCLOAK_PORT: '18080',
  DXDESK_PUBLIC_URL: 'https://desk.example.org/' };

test('local giữ tài khoản demo và địa chỉ Keycloak cấu hình', () => {
  assert.equal(isPublic(local), false);
  assert.equal(rosterAccounts(local), DEMO_ACCOUNTS);
  assert.equal(keycloakAdminUrl(local), 'http://localhost:8080');
  assert.equal(webPublicUrl(local), 'http://localhost:9080');
  assert.equal(webPublicUrl({ ...local, DXDESK_PUBLIC_URL: 'http://127.0.0.1:19080' }), 'http://127.0.0.1:19080');
});

test('public dùng tài khoản thử, Admin API qua loopback, không bao giờ qua tên miền public', () => {
  assert.equal(isPublic(pub), true);
  assert.equal(rosterAccounts(pub), PUBLIC_TEST_ACCOUNTS);
  assert.equal(keycloakAdminUrl(pub), 'http://127.0.0.1:18080');
  assert.equal(keycloakAdminUrl({ ...pub, KEYCLOAK_PORT: '' }), 'http://127.0.0.1:8080');
  assert.equal(webPublicUrl(pub), 'https://desk.example.org');
  assert.throws(() => webPublicUrl({ ...pub, DXDESK_PUBLIC_URL: '' }), /DXDESK_PUBLIC_URL/);
});

test('tài khoản thử phủ đủ ba vai trò và không trùng tài khoản demo', () => {
  assert.deepEqual(Object.values(PUBLIC_TEST_ACCOUNTS).map(item => item.role).sort(), ['Agent', 'Employee', 'Manager']);
  for (const username of Object.keys(PUBLIC_TEST_ACCOUNTS)) assert.equal(Object.hasOwn(DEMO_ACCOUNTS, username), false);
});

test('mật khẩu thử ngẫu nhiên, đủ dài, credential không tạm thời', () => {
  const values = new Set(Array.from({ length: 50 }, testPassword));
  assert.equal(values.size, 50);
  for (const value of values) assert.match(value, /^[A-Za-z0-9_-]{24}$/);
  const body = accountRepresentation('giamkhao.nhanvien', PUBLIC_TEST_ACCOUNTS['giamkhao.nhanvien'], 'p');
  assert.deepEqual(body.credentials, [{ type: 'password', value: 'p', temporary: false }]);
  assert.deepEqual(body.attributes, { department: ['phong-hanh-chinh'] });
  assert.equal(body.enabled, true);
});

function fakeAdmin(existing = []) {
  const users = new Map(existing.map(name => [name, { id: 'id-' + name, username: name }]));
  const calls = [];
  const admin = async (path, method = 'GET', body) => {
    calls.push({ path, method, body });
    if (path.startsWith('/users?exact=true&username=')) {
      const user = users.get(decodeURIComponent(path.split('=').at(-1)));
      return user ? [user] : [];
    }
    if (path === '/users' && method === 'POST') { users.set(body.username, { id: 'id-' + body.username, username: body.username }); return null; }
    if (path.startsWith('/roles/')) return { name: path.slice(7) };
    if (path.endsWith('/role-mappings/realm') && method === 'POST') return null;
    throw new Error('unexpected ' + method + ' ' + path);
  };
  return { admin, calls };
}

test('local không chạm Keycloak, không tạo tệp', async () => {
  const dir = await mkdtemp(resolve(tmpdir(), 'dxdesk-public-'));
  try {
    const { admin, calls } = fakeAdmin();
    assert.deepEqual(await setupPublicAccounts(dir, local, { admin }), { created: [] });
    assert.equal(calls.length, 0);
    await assert.rejects(stat(resolve(dir, PUBLIC_ACCOUNTS_FILE)));
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('public tạo tài khoản còn thiếu, gán vai trò, ghi mật khẩu vào tệp, chạy lại không đổi gì', async () => {
  const dir = await mkdtemp(resolve(tmpdir(), 'dxdesk-public-'));
  const logs = []; const log = console.log; console.log = line => logs.push(String(line));
  try {
    let n = 0;
    const password = () => 'secret-' + (++n);
    const { admin, calls } = fakeAdmin(['giamkhao.kythuat']);
    const result = await setupPublicAccounts(dir, pub, { admin, password });
    assert.deepEqual(result.created, ['giamkhao.nhanvien', 'giamkhao.quanly']);
    const mappings = calls.filter(call => call.path.endsWith('/role-mappings/realm'));
    assert.deepEqual(mappings.map(call => [call.path, call.body]), [
      ['/users/id-giamkhao.nhanvien/role-mappings/realm', [{ name: 'Employee' }]],
      ['/users/id-giamkhao.quanly/role-mappings/realm', [{ name: 'Manager' }]],
    ]);
    const file = resolve(dir, PUBLIC_ACCOUNTS_FILE);
    assert.equal(await readFile(file, 'utf8'),
      'username,role,password\ngiamkhao.nhanvien,Employee,secret-1\ngiamkhao.quanly,Manager,secret-2\n');
    if (process.platform !== 'win32') assert.equal((await stat(file)).mode & 0o777, 0o600);

    const again = await setupPublicAccounts(dir, pub, { admin, password });
    assert.deepEqual(again.created, []);
    assert.equal(n, 2, 'không sinh mật khẩu mới cho tài khoản đã có');
    assert.ok(logs.every(line => !line.includes('secret-')), 'không in mật khẩu ra log');
  } finally {
    console.log = log;
    await rm(dir, { recursive: true, force: true });
  }
});

const reports = { METABASE_PUBLIC_URL: 'https://bao-cao.example.org', METABASE_DASHBOARD_ID: '7', METABASE_EMBED_SECRET: 'ab'.repeat(32) };
const jsonResponse = (body, status = 200, hsts = 'max-age=31536000') => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json', ...(hsts && { 'Strict-Transport-Security': hsts }) },
});
test('public full probes HTTPS readiness and the signed dashboard without admin credentials', async () => {
  const calls = [];
  await verifyPublicMetabase(reports, { now: () => 1800000000000, fetcher: async (url, init) => {
    calls.push({ url, init });
    assert.equal(url.origin, reports.METABASE_PUBLIC_URL);
    assert.equal(init.redirect, 'manual');
    assert.equal(init.headers, undefined);
    return url.pathname === '/api/health' ? jsonResponse({ status: 'ok' }) : jsonResponse({ dashcards: [{ card: { id: 1 } }] });
  } });
  assert.equal(calls.length, 2);
  const token = calls[1].url.pathname.split('/').at(-1);
  const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url'));
  assert.deepEqual(claims, { resource: { dashboard: 7 }, params: {}, exp: 1800000120 });
});
test('public report probe rejects bad URLs/configuration before contacting a host', async () => {
  for (const url of ['http://bao-cao.example.org', 'https://user:secret@bao-cao.example.org', 'https://localhost', 'https://bao-cao.example.org/path', 'https://bao-cao.example.org?token=secret'])
    await assert.rejects(verifyPublicMetabase({ ...reports, METABASE_PUBLIC_URL: url }, { fetcher: () => assert.fail('must not fetch') }), /origin HTTPS/);
  await assert.rejects(verifyPublicMetabase({ ...reports, METABASE_EMBED_SECRET: '' }), /khóa nhúng/);
});
test('public report probe fails on redirects, missing HSTS, unhealthy JSON and unavailable charts', async () => {
  for (const response of [jsonResponse({}, 302), jsonResponse({ status: 'ok' }, 200, ''), jsonResponse({ status: 'ok' }, 200, 'max-age=0'), jsonResponse({ status: 'starting' }), new Response('<html>login</html>')])
    await assert.rejects(verifyPublicMetabase(reports, { fetcher: async () => response }));
  for (const response of [jsonResponse({}, 403), jsonResponse({ dashcards: [] }), new Response('invalid')]) {
    let n = 0;
    await assert.rejects(verifyPublicMetabase(reports, { fetcher: async () => n++ ? response : jsonResponse({ status: 'ok' }) }));
  }
});
test('public report probe never exposes signed URLs or upstream errors in reports', async () => {
  let n = 0;
  await assert.rejects(verifyPublicMetabase(reports, { fetcher: async url => {
    if (!n++) return jsonResponse({ status: 'ok' });
    throw new Error('Secret URL ' + url);
  } }), error => {
    assert.match(error.message, /Không kết nối được Metabase/);
    assert.doesNotMatch(error.message, /Secret URL|eyJ|ab{10}/);
    return true;
  });
});
