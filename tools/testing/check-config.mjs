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

import { readFile, access, readdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { loadConfig } from '../../scripts/enterprise-config.mjs';
import { validateWorkflowDirectory } from '../../infra/n8n/validate-workflows.mjs';
import { supportPolicy } from '../../apps/assistant/policy.mjs';
import { contentSecurityPolicy, renderGateway } from '../../scripts/render-gateway.mjs';
import { generateKeyPairSync } from 'node:crypto';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = path => readFile(resolve(root, path), 'utf8');
const compose = parse(await read('infra/compose/docker-compose.yml'));
const routes = parse(await read('infra/apisix/apisix.yaml'));
const realm = JSON.parse(await read('infra/keycloak/realm-dxdesk.json'));
const env = await read('.env.example');
const variables = new Set([...env.matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map(match => match[1]));
for (const match of (await read('infra/compose/docker-compose.yml')).matchAll(/\$\{([A-Z][A-Z0-9_]*)\}/g)) {
  assert.ok(variables.has(match[1]), `Missing env example: ${match[1]}`);
}
for (const route of routes.routes) {
  for (const host of Object.keys(route.upstream?.nodes ?? {})) {
    assert.ok(compose.services[host.split(':')[0]], `Route ${route.id} references missing service ${host}`);
  }
}
assert.ok((await read('infra/apisix/apisix.yaml')).trimEnd().endsWith('#END'));
assert.equal(routes.routes.find(route => route.id === 'n8n-webhook').uri, '/webhook/dxdesk-hello',
  'Only the hello fixture may be exposed anonymously to n8n');
assert.ok(routes.routes.find(route => route.id === 'api-health').plugins['limit-req'],
  'The public database probe must be rate limited');
// W5-04: JSON-LD công khai chỉ đọc, có giới hạn tần suất, đi tới API trước route web.
const linkedData = routes.routes.find(route => route.id === 'linked-data');
assert.ok(linkedData, 'Missing /ld/* route');
assert.equal(linkedData.uri, '/ld/*');
assert.deepEqual(linkedData.methods, ['GET', 'HEAD'], '/ld/* must be read-only');
assert.ok(linkedData.plugins['limit-req'], '/ld/* must be rate limited');
assert.ok(!linkedData.plugins['openid-connect'], '/ld/* is public');
assert.deepEqual(Object.keys(linkedData.upstream.nodes), ['api:3000']);
assert.ok(linkedData.priority > (routes.routes.find(route => route.id === 'web').priority ?? 0));
const filerPort = compose.services.seaweedfs.command.find(arg => arg.startsWith('-filer.port='));
assert.ok(filerPort, 'Declare the Filer listener explicitly');
assert.equal(new URL(compose.services.api.environment.SEAWEEDFS_ENDPOINT).port, filerPort.split('=')[1],
  'API must use the deployed Filer listener');
assert.equal(compose.services.api.depends_on.seaweedfs.condition, 'service_healthy');
const otp = parse(await read('infra/keycloak/compose-otp.yml'));
const otpSource = otp.services.keycloak.volumes[0].split(':')[0];
await access(resolve(root, 'infra/compose', otpSource));
assert.equal(resolve(root, 'infra/compose', otpSource), resolve(root, 'infra/keycloak/realm-dxdesk-otp.json'),
  'OTP overlay paths are relative to the first Compose file');
for (const clientId of ['dxdesk-web', 'dxdesk-device']) {
  const client = realm.clients.find(client => client.clientId === clientId);
  assert.ok(client.protocolMappers.some(mapper => mapper.config['included.client.audience'] === 'dxdesk-api'));
  assert.ok(client.protocolMappers.some(mapper => mapper.config['claim.value'] === 'authenticated'));
}
// W5-01: ứng dụng 2 là client công khai PKCE, chỉ nhận redirect dưới /thiet-bi/, đứng sau APISIX cùng origin.
for (const realmPath of ['infra/keycloak/realm-dxdesk.json', 'infra/keycloak/realm-dxdesk-otp.json']) {
  const document = JSON.parse(await read(realmPath));
  const device = document.clients.find(client => client.clientId === 'dxdesk-device');
  assert.ok(device.publicClient && !device.secret && !device.directAccessGrantsEnabled, `${realmPath}: dxdesk-device is a public code-flow client`);
  assert.equal(device.attributes['pkce.code.challenge.method'], 'S256');
  assert.ok(device.redirectUris.every(uri => uri.endsWith('/thiet-bi/*')), `${realmPath}: redirects stay under /thiet-bi/`);
  assert.ok(device.protocolMappers.some(mapper => mapper.config['claim.name'] === 'department'));
  assert.ok(!document.clients.some(client => client.clientId === 'appsmith'), `${realmPath}: the Appsmith trial client is retired`);
}
{
  const gateway = parse(await read('infra/apisix/apisix.yaml'));
  const route = gateway.routes.find(item => item.id === 'device-request');
  assert.deepEqual(route.uris, ['/thiet-bi', '/thiet-bi/*']);
  assert.deepEqual(route.upstream.nodes, { 'device-request:80': 1 });
  assert.ok(route.priority > gateway.routes.find(item => item.id === 'web').priority, 'App 2 route wins over the SPA catch-all');
  assert.ok(!compose.services['device-request'].ports, 'App 2 is reachable only through APISIX');
  assert.equal(compose.services.apisix.depends_on['device-request'].condition, 'service_healthy');
}
// W5-02: đơn vị (department) đi trong access token của ứng dụng người dùng; chỉ quản trị viên sửa được.
for (const realmPath of ['infra/keycloak/realm-dxdesk.json', 'infra/keycloak/realm-dxdesk-otp.json']) {
  const document = JSON.parse(await read(realmPath));
  const web = document.clients.find(client => client.clientId === 'dxdesk-web');
  const mapper = web.protocolMappers.find(item => item.config['claim.name'] === 'department');
  assert.ok(mapper && mapper.protocolMapper === 'oidc-usermodel-attribute-mapper' && mapper.config['access.token.claim'] === 'true'
    && mapper.config.multivalued === 'false', `${realmPath}: dxdesk-web must carry a single-valued department claim`);
  const profile = JSON.parse(document.components['org.keycloak.userprofile.UserProfileProvider'][0].config['kc.user.profile.config'][0]);
  assert.deepEqual(profile.attributes.find(attribute => attribute.name === 'department').permissions.edit, ['admin'],
    `${realmPath}: users must not edit their own department`);
  for (const user of document.users) {
    assert.match(user.attributes?.department?.[0] ?? '', /^[a-z0-9]+(-[a-z0-9]+)*$/, `${realmPath}: ${user.username} needs a department`);
  }
  const unit = name => document.users.find(user => user.username === name).attributes.department[0];
  assert.equal(unit('manager.1'), unit('employee.a'), `${realmPath}: demo manager approves employee.a`);
  assert.notEqual(unit('manager.1'), unit('employee.b'), `${realmPath}: employee.b shows the manager scope`);
}
// W5-08: Wiki.js chỉ dùng client riêng, không mang audience API, có claim vai trò cho mapGroups.
for (const realmPath of ['infra/keycloak/realm-dxdesk.json', 'infra/keycloak/realm-dxdesk-otp.json']) {
  const wiki = JSON.parse(await read(realmPath)).clients.find(client => client.clientId === 'wikijs');
  assert.ok(wiki && !wiki.publicClient && !wiki.directAccessGrantsEnabled, `${realmPath}: wikijs must be a confidential code-flow client`);
  assert.ok(wiki.redirectUris.every(uri => uri.endsWith('/login/keycloak/callback')), `${realmPath}: wikijs redirect must be the OIDC callback`);
  assert.ok(!wiki.protocolMappers.some(mapper => mapper.config['included.client.audience'] === 'dxdesk-api'),
    `${realmPath}: Wiki.js tokens must never be accepted by the API`);
  assert.ok(wiki.protocolMappers.some(mapper => mapper.config['claim.name'] === 'dxdesk_roles'));
}
for (const service of ['wiki-db', 'wikijs']) {
  assert.deepEqual(compose.services[service].profiles, ['full', 'demo-light'], `${service} belongs to product profiles`);
}
assert.ok(compose.services.wikijs.ports.every(port => port.startsWith('127.0.0.1:')), 'Wiki.js binds to loopback only');
assert.ok(!compose.services['wiki-db'].ports, 'Wiki database is not published');
for (const path of ['infra/compose/docker-compose.yml', '.github/workflows/ci.yml', 'docs/api/openapi.yaml']) {
  parse(await read(path));
}
for (const app of ['web', 'api']) {
  const pkg = JSON.parse(await read(`apps/${app}/package.json`));
  const lock = JSON.parse(await read(`apps/${app}/package-lock.json`));
  assert.ok(pkg.scripts.build && pkg.scripts.test);
  assert.equal(pkg.version, lock.packages[''].version);
  assert.deepEqual(pkg.dependencies, lock.packages[''].dependencies, `${app} dependency lock mismatch`);
  assert.deepEqual(pkg.devDependencies, lock.packages[''].devDependencies, `${app} dev dependency lock mismatch`);
}
// Hai ứng dụng giao diện dùng chung một hợp đồng token và một cấu hình Tailwind (bản sao giống hệt).
assert.equal(await read('apps/device-request/src/styles/tokens.css'), await read('apps/web/src/styles/tokens.css'),
  'apps/device-request/src/styles/tokens.css must match apps/web/src/styles/tokens.css');
assert.equal(await read('apps/device-request/tailwind.config.js'), await read('apps/web/tailwind.config.js'),
  'apps/device-request/tailwind.config.js must match apps/web/tailwind.config.js');
const enterprise = await loadConfig();
assert.deepEqual(JSON.parse(await read('config/doanh-nghiep/modules.json')), enterprise.modules,
  'modules.json must be the projection of cau-hinh.json');
await validateWorkflowDirectory(resolve(root, 'config/doanh-nghiep/workflows'));
assert.ok(compose.services.web.volumes.includes('../../config/doanh-nghiep:/etc/dxdesk/enterprise:ro'));
assert.ok((await read('apps/web/nginx.conf')).includes('alias /etc/dxdesk/enterprise/modules.json;'));
for (const service of ['n8n-import', 'n8n-publish']) {
  assert.ok(compose.services[service].volumes.includes('../../config/doanh-nghiep/workflows:/import/workflows:ro'));
}
const topicIds = new Set([...supportPolicy.topics.map(topic => topic.id), 'greeting', 'clarify', 'out_of_scope']);
const evaluation = JSON.parse(await read('config/doanh-nghiep/assistant-evaluation.json'));
assert.ok(Array.isArray(evaluation) && evaluation.length >= 20, 'Assistant topic evaluation needs at least 20 cases');
assert.equal(new Set(evaluation.map(item => item.id)).size, evaluation.length, 'Duplicate assistant evaluation ID');
for (const item of evaluation) {
  assert.ok(typeof item.id === 'string' && item.id && typeof item.question === 'string' && item.question.trim() && topicIds.has(item.topic), 'Invalid assistant evaluation case');
}
const answerEvaluation = JSON.parse(await read('config/doanh-nghiep/assistant-answer-evaluation.json'));
assert.ok(Array.isArray(answerEvaluation) && answerEvaluation.length >= 10, 'Assistant answer evaluation needs at least 10 cases');
assert.equal(new Set(answerEvaluation.map(item => item.id)).size, answerEvaluation.length, 'Duplicate assistant answer evaluation ID');
for (const item of answerEvaluation) {
  assert.ok(typeof item.id === 'string' && item.id && typeof item.question === 'string' && item.question.trim(), 'Invalid answer evaluation question');
  for (const field of ['must', 'must_not']) {
    assert.ok(Array.isArray(item[field]) && item[field].every(p => typeof p === 'string' && p), 'Invalid answer evaluation checks');
    item[field].forEach(pattern => new RegExp(pattern, 'iu'));
  }
  if (item.roles) assert.ok(item.roles.every(role => ['Employee', 'Agent', 'Manager'].includes(role)), 'Invalid answer evaluation role');
}
assert.ok(compose.services.assistant.volumes.includes('../../config/doanh-nghiep/assistant.json:/config/doanh-nghiep/assistant.json:ro'));
// #90: only loopback ports are published, images are pinned and the gateway sets security headers.
for (const path of ['infra/compose/docker-compose.yml', 'infra/compose/tn04.yml', 'infra/keycloak/compose-otp.yml']) {
  for (const [name, service] of Object.entries(parse(await read(path), { merge: true }).services)) {
    for (const port of service.ports ?? []) {
      assert.ok(String(port).startsWith('127.0.0.1:'), `${path}: ${name} publishes ${port} beyond loopback`);
    }
    assert.ok(!service.network_mode, `${path}: ${name} must not use host networking`);
    if (!service.image) continue;
    // "${VAR}" needs a value in .env.example; "${VAR:-default}" and literal tags are checked directly.
    const image = service.image.replace(/\$\{([A-Z0-9_]+)(?::-([^}]*))?\}/g,
      (_, key, fallback) => new RegExp(`^${key}=([^\\r\\n#]+)`, 'm').exec(env)?.[1].trim() ?? fallback ?? '');
    const tag = image.includes('@sha256:') ? 'digest' : /:([^/:]+)$/.exec(image)?.[1] ?? '';
    assert.ok(tag && tag !== 'latest' && /\d|digest/.test(tag), `${path}: ${name} image is not pinned (${image})`);
  }
}
for (const app of ['api', 'web', 'device-request']) {
  const dockerfile = await read(`apps/${app}/Dockerfile`);
  const stages = new Set([...dockerfile.matchAll(/^FROM\s+\S+\s+AS\s+(\S+)/gim)].map(match => match[1]));
  for (const [, base] of dockerfile.matchAll(/^FROM\s+(\S+)/gim)) {
    assert.ok(stages.has(base) || /:(?!latest)[^:/]*\d/.test(base), `apps/${app}/Dockerfile: unpinned base ${base}`);
  }
}
{
  const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const rendered = parse(renderGateway(await read('infra/apisix/apisix.yaml'),
    { keys: [{ ...publicKey.export({ format: 'jwk' }), use: 'sig', alg: 'RS256' }] },
    'https://id.example.test/realms/dxdesk', 'dxdesk-api', undefined, 'https://bi.example.test/embed'), { merge: true });
  const headers = rendered.global_rules[0].plugins['response-rewrite'].headers.set;
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['X-Frame-Options'], 'DENY');
  assert.match(headers['Permissions-Policy'], /microphone=\(self\)/, 'voice input (#97) needs the microphone');
  assert.equal(headers['Content-Security-Policy-Report-Only'],
    contentSecurityPolicy('https://id.example.test/realms/dxdesk', 'https://bi.example.test'));
  assert.match(headers['Content-Security-Policy-Report-Only'], /frame-ancestors 'none'/);
  assert.ok(!('Strict-Transport-Security' in headers), 'HSTS is set by the HTTPS proxy only');
  assert.equal(compose.services.postgrest.environment.PGRST_CLIENT_ERROR_VERBOSITY, 'minimal');
}
// #83: style bị DESIGN.md cấm không được quay lại. Token dùng chung đã so khớp ở trên (styles/tokens.css).
{
  const rules = [
    ['arbitrary color variable (use a theme class)', /\[(?:color:)?var\(--color-/],
    ['gradient', /bg-gradient|bg-linear-|linear-gradient|radial-gradient/],
    ['glass effect', /backdrop-blur|backdrop-filter/],
    ['large radius', /(?<![\w-])rounded(?:-[trbl]{1,2})?-(?:2xl|3xl)(?![\w-])/],
    ['shadow outside the two tokens', /(?<![\w-])shadow-(?:2xs|xs|sm|md|lg|xl|2xl|inner|\[)/],
    ['decorative sparkle icon', /\bSparkles\b/],
  ];
  const violations = [];
  for (const app of ['apps/web/src', 'apps/device-request/src']) {
    for (const entry of await readdir(resolve(root, app), { recursive: true })) {
      const file = `${app}/${entry.replaceAll('\\', '/')}`;
      if (!/\.(tsx?|css)$/.test(file) || file.includes('/test/')) continue;
      (await read(file)).split('\n').forEach((line, index) => {
        for (const [name, pattern] of rules) if (pattern.test(line)) violations.push(`${file}:${index + 1} ${name}`);
      });
    }
  }
  assert.deepEqual(violations, [], 'DESIGN.md violations:\n' + violations.join('\n'));
  const tokens = await read('apps/web/src/styles/tokens.css');
  for (const name of ['--shadow-raised', '--shadow-overlay'])
    assert.equal(tokens.split(name + ':').length - 1, 2, `${name} must be defined for light and dark themes`);
}
console.log('PASS no decorative styles outside DESIGN.md (#83)');
console.log('PASS loopback-only ports, pinned images, gateway security headers, minimal REST errors');
console.log('PASS config references, shared UI tokens, enterprise schema/projection/workflows, assistant topics, env completeness, Keycloak audiences, YAML and package locks');
