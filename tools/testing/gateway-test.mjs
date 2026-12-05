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
// Real APISIX, isolated signing fixtures and HTTP upstream; no application data.
import { generateKeyPairSync, sign } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { renderGateway } from '../../scripts/render-gateway.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const dir = resolve(root, '.local/gateway-test');
await mkdir(dir, { recursive: true });
await mkdir(resolve(root,'.local/reports'), {recursive:true});
const name = `dxdesk-gateway-test-${process.pid}`;
const issuer = 'https://test.invalid/realms/fixture';
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'gateway-fixture', alg: 'RS256', use: 'sig' };
const upstream = createServer((request, response) => {
  const reply=()=>{response.setHeader('Content-Type', 'application/json'); response.end('{"upstream":true}');};
  if(request.url==='/api/analytics/analysis')setTimeout(reply,7000);
  else reply();
});
upstream.listen(0, '0.0.0.0'); await once(upstream, 'listening');
const probe = createServer(); probe.listen(0, '127.0.0.1'); await once(probe, 'listening');
const port = probe.address().port; await new Promise(r => probe.close(r));
const template = (await readFile(resolve(root, 'infra/apisix/apisix.yaml'), 'utf8'))
  .replace(/"(?:api:3000|postgrest:3000|web:80|device-request:80|n8n:5678)"/g, `"host.docker.internal:${upstream.address().port}"`)
  .replace('"assistant:3000"', `"host.docker.internal:${upstream.address().port}"`);
const routes = resolve(dir, 'apisix.yaml');
await writeFile(routes, renderGateway(template, { keys: [jwk] }, issuer, 'dxdesk-api'));
const version = /^APISIX_VERSION=(.+)$/m.exec(await readFile(resolve(root, '.env.example'), 'utf8'))[1].trim();
function docker(args, mustPass = true) {
  const result = spawnSync('docker', args, { windowsHide: true, encoding: 'utf8', timeout: 60000 });
  if (mustPass) assert.equal(result.status, 0, result.stderr || result.error?.message);
  return result.stdout;
}
function jwt(overrides = {}, key = privateKey) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const input = encode({ alg: 'RS256', kid: jwk.kid }) + '.' + encode({
    iss: issuer, aud: 'dxdesk-api', sub: 'test', iat: Math.floor(Date.now()/1000), exp: Math.floor(Date.now()/1000)+300, ...overrides,
  });
  return input + '.' + sign('RSA-SHA256', Buffer.from(input), key).toString('base64url');
}
const checks = [];
async function check(name, operation) { await operation(); checks.push(name); console.log('PASS ' + name); }
const base = `http://127.0.0.1:${port}`;
async function call(path, token, options = {}) {
  return fetch(base + path, { ...options, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
    signal: AbortSignal.timeout(20000) });
}
try {
  docker(['run', '-d', '--name', name, '--add-host=host.docker.internal:host-gateway', '-p', `127.0.0.1:${port}:9080`,
    '-v', `${resolve(root, 'infra/apisix/config.yaml')}:/usr/local/apisix/conf/config.yaml:ro`,
    '-v', `${routes}:/usr/local/apisix/conf/apisix.yaml:ro`, `apache/apisix:${version}`]);
  let ready = false;
  for (let n = 0; n < 40; n++) {
    try { if ((await call('/healthz')).ok) { ready = true; break; } } catch { /* starting */ }
    await new Promise(r => setTimeout(r, 500));
  }
  assert.ok(ready, docker(['logs', '--tail', '30', name], false));
  await check('public health works without JWT', async () => assert.equal((await call('/api/health')).status, 200));
  await check('#90 security headers cover public, authenticated and rejected responses without HSTS', async () => {
    for (const response of [await call('/healthz'), await call('/'), await call('/api/me', jwt()), await call('/api/me')]) {
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(response.headers.get('x-frame-options'), 'DENY');
      assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
      assert.match(response.headers.get('permissions-policy') ?? '', /microphone=\(self\)/);
      assert.match(response.headers.get('content-security-policy-report-only') ?? '', /frame-ancestors 'none'/);
      assert.equal(response.headers.get('strict-transport-security'), null);
    }
  });
  await check('assistant chat and confirmation both require an authenticated user', async () => {
    for (const path of ['/api/assistant/chat', '/api/assistant/confirm']) {
      assert.equal((await call(path, undefined, { method:'POST' })).status, 401);
      assert.equal((await call(path, jwt(), { method:'POST' })).status, 200);
    }
  });
  await check('analytics analysis keeps JWT verification and waits for a slow model beyond the ordinary API timeout',async()=>{
    assert.equal((await call('/api/analytics/analysis',undefined,{method:'POST'})).status,401);
    const response=await call('/api/analytics/analysis',jwt(),{method:'POST'});
    assert.equal(response.status,200);assert.deepEqual(await response.json(),{upstream:true});
  });
  for (const path of ['/api/me', '/rest/categories']) {
    await check(`${path}: valid JWT reaches upstream; invalid claims/signature rejected at gateway`, async () => {
      assert.equal((await call(path, jwt())).status, 200);
      const alien = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
      for (const [token, expected] of [[undefined,401], [jwt({}, alien),401], [jwt({ exp: 1 }),401],
        [jwt({ iss: 'https://wrong.invalid' }),401], [jwt({ aud: 'wrong' }),403]]) {
        assert.equal((await call(path, token)).status, expected);
      }
    });
  }
  await new Promise(r => setTimeout(r, 1200));
  await check('API and REST have runtime rate limits', async () => {
    for (const path of ['/api/me', '/rest/categories']) {
      // Reuse a session token so synchronous signing cannot throttle the test burst.
      const burstToken = jwt();
      const statuses = await Promise.all(Array.from({ length: 70 }, async () => (await call(path, burstToken)).status));
      assert.ok(statuses.includes(429), `${path} must reject burst traffic`);
      assert.ok(statuses.every(code => [200,429].includes(code)));
      await new Promise(r => setTimeout(r, 1200));
    }
  });
  await check('public DB health and the hello PoC are rate limited', async () => {
    for (const path of ['/api/health', '/webhook/dxdesk-hello']) {
      const statuses = await Promise.all(Array.from({length: 25}, async () => (await call(path)).status));
      assert.ok(statuses.includes(200), `${path} must remain usable for probes`);
      assert.ok(statuses.includes(429), `${path} must throttle an anonymous burst`);
      assert.ok(statuses.every(status => [200,429].includes(status)));
      await new Promise(resolve => setTimeout(resolve, 1500));
    }
  });
  await check('W5-04 /ld/* is public read-only JSON-LD reaching the API, rate limited', async () => {
    const catalog = await call('/ld/catalog');
    assert.equal(catalog.status, 200, '/ld/catalog must not require a JWT');
    assert.deepEqual(await catalog.json(), { upstream: true });
    assert.equal((await call('/ld/services/vpn', jwt({ aud: 'wrong' }))).status, 200, 'JWT is ignored on public JSON-LD');
    const statuses = await Promise.all(Array.from({ length: 70 }, async () => (await call('/ld/catalog')).status));
    assert.ok(statuses.includes(200) && statuses.includes(429), '/ld/* must throttle an anonymous burst');
    assert.ok(statuses.every(status => [200, 429].includes(status)));
    await new Promise(resolve => setTimeout(resolve, 1500));
  });
  await check('gateway accepts 14 MiB JSON envelope and rejects bodies over 20 MiB', async () => {
    for (const [size, expected] of [[14,200], [21,413]]) {
      const result = await call('/api/probe', jwt(), { method: 'POST', body: 'x'.repeat(size*1024*1024) });
      assert.equal(result.status, expected); await result.body?.cancel();
    }
  });
  await check('only content route bypasses JWT for signed capabilities', async () => {
    assert.equal((await call('/api/attachments/10000000-0000-4000-8000-000000000001/content')).status, 200);
    assert.equal((await call('/api/attachments/10000000-0000-4000-8000-000000000001/download-url')).status, 401);
    // W5-03: chỉ đường dẫn nội dung biên bản (có chữ ký) qua cổng không cần JWT.
    assert.equal((await call('/api/device-handovers/10000000-0000-4000-8000-000000000001/content')).status, 200);
    assert.equal((await call('/api/device-requests/10000000-0000-4000-8000-000000000001/handover-url')).status, 401);
    assert.equal((await call('/api/device-handovers/10000000-0000-4000-8000-000000000001/other')).status, 401);
  });
  const logs = docker(['logs', name], false);
  assert.doesNotMatch(logs, /failed to (check|parse|read).*schema/);
  await writeFile(resolve(root, '.local/reports/gateway.json'), JSON.stringify({ passed: true, checks, version }, null, 2));
} finally {
  docker(['rm', '-f', name], false);
  await new Promise(r => upstream.close(r));
}
