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
import { readFile, writeFile, mkdir, mkdtemp, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { spawnSync } from 'node:child_process';
import { checkSecrets, effectiveEnvironment, isSecretKey } from '../scripts/check-secrets.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const exampleText = await readFile(resolve(root, '.env.example'), 'utf8');
const example = parseEnv(exampleText);
function publicEnv() {
  const env = Object.assign({}, example, { DXDESK_DEPLOYMENT: 'public' });
  for (const key of Object.keys(env)) {
    if (isSecretKey(key) && env[key]) env[key] = 'unique-production-credential-' + key.toLowerCase();
    if (['KEYCLOAK_PUBLIC_URL', 'WEB_KEYCLOAK_URL', 'DXDESK_PUBLIC_URL', 'WIKI_PUBLIC_URL', 'METABASE_PUBLIC_URL'].includes(key)) env[key] = 'https://service.example.org';
  }
  return env;
}

test('local example and absent deployment default are accepted', () => {
  assert.equal(checkSecrets(example, example).deployment, 'local');
  const env = Object.assign({}, example); delete env.DXDESK_DEPLOYMENT;
  assert.equal(checkSecrets(env, example).deployment, 'local');
});
test('custom public secrets pass preflight, not deployment readiness; generated blanks allowed', () => {
  assert.deepEqual(checkSecrets(publicEnv(), example), { deployment: 'public', deployReady: false });
});
test('segment detection distinguishes secrets from Keycloak settings and public kid', () => {
  for (const key of ['KEYCLOAK_VERSION', 'KEYCLOAK_REALM', 'KEYCLOAK_ADMIN', 'GATEWAY_SIGNING_KID', 'MONKEY']) assert.equal(isSecretKey(key), false);
  for (const key of ['KEYCLOAK_ADMIN_PASSWORD', 'API_KEY', 'TOKEN', 'client_secret']) assert.equal(isSecretKey(key), true);
});
test('public rejects example and case-insensitive markers without printing values', () => {
  for (const value of [example.POSTGRES_PASSWORD.toUpperCase(), 'private_DeV_value', 'private_CHANGE_ME', 'private_Change_Before_Deploy']) {
    const env = publicEnv(); env.POSTGRES_PASSWORD = value;
    assert.throws(() => checkSecrets(env, example), error => error.message.includes('POSTGRES_PASSWORD') && !error.message.includes(value));
  }
  const env = publicEnv(); env.EXTRA_TOKEN = 'same-custom-example';
  assert.throws(() => checkSecrets(env, { EXTRA_TOKEN: 'SAME-CUSTOM-EXAMPLE' }), /EXTRA_TOKEN/);
});
test('all static secrets must be present, nonempty and non-whitespace in public', () => {
  for (const key of Object.keys(example).filter(key => isSecretKey(key) && example[key])) {
    for (const value of [undefined, '', '   ']) {
      const env = publicEnv(); env[key] = value;
      assert.throws(() => checkSecrets(env, example), new RegExp(key));
    }
  }
});
test('local browser URLs require loopback; public external URLs require HTTPS', () => {
  for (const key of ['KEYCLOAK_PUBLIC_URL', 'WEB_KEYCLOAK_URL', 'DXDESK_PUBLIC_URL', 'WIKI_PUBLIC_URL', 'METABASE_PUBLIC_URL']) {
    for (const value of ['https://remote.example.org', 'http://localhost.evil.example']) {
      assert.throws(() => checkSecrets(Object.assign({}, example, { [key]: value }), example), new RegExp(key));
    }
    for (const value of ['http://remote.example.org', 'not-a-url', 'https://user:password@remote.example.org', 'https:/remote.example.org', 'https:///remote.example.org', 'https://@remote.example.org', 'https://remote.example.org\\@localhost', 'ftp://localhost']) {
      const env = publicEnv(); env[key] = value;
      assert.throws(() => checkSecrets(env, example), error => error.message.includes(key) && !error.message.includes(value));
    }
    for (const value of ['http://localhost:8080', 'http://127.0.0.1:8080', 'http://[::1]:8080']) {
      assert.doesNotThrow(() => checkSecrets(Object.assign({}, example, { [key]: value }), example));
    }
  }
});
test('DXDESK_PUBLIC_URL defaults to APISIX only in local; public requires it', () => {
  assert.equal(example.DXDESK_PUBLIC_URL, '');
  assert.doesNotThrow(() => checkSecrets({ ...example, APISIX_PORT: '19080' }, example));
  for (const value of [undefined, '']) {
    const env = publicEnv(); env.DXDESK_PUBLIC_URL = value;
    assert.throws(() => checkSecrets(env, example), /DXDESK_PUBLIC_URL: invalid browser URL/);
  }
});
test('Wiki and Metabase URL validation follows active profiles including shell selection', () => {
  const env = publicEnv(); env.COMPOSE_PROFILES = ''; env.WIKI_PUBLIC_URL = 'invalid'; env.METABASE_PUBLIC_URL = 'invalid';
  assert.doesNotThrow(() => checkSecrets(env, example));
  env.COMPOSE_PROFILES = 'demo-light';
  assert.throws(() => checkSecrets(env, example), /WIKI_PUBLIC_URL/);
  env.WIKI_PUBLIC_URL = 'https://wiki.example.org';
  assert.doesNotThrow(() => checkSecrets(env, example));
  for (const profile of ['full', 'demo-light, full']) {
    assert.throws(() => checkSecrets(effectiveEnvironment(env, example, { COMPOSE_PROFILES: profile }), example), /METABASE_PUBLIC_URL/);
  }
});
test('shell precedence includes empty values and unknown secret keys without copying unrelated environment', () => {
  const env = effectiveEnvironment(publicEnv(), example, { POSTGRES_PASSWORD: '', EXTRA_TOKEN: 'change_me', UNRELATED: 'private' });
  assert.equal(env.POSTGRES_PASSWORD, ''); assert.equal(env.UNRELATED, undefined);
  assert.throws(() => checkSecrets(env, example), /POSTGRES_PASSWORD/);
  assert.throws(() => checkSecrets(env, example), /EXTRA_TOKEN/);
  assert.equal(effectiveEnvironment(example, example, { DXDESK_DEPLOYMENT: 'public' }).DXDESK_DEPLOYMENT, 'public');
});
test('invalid deployment and unresolved Compose secret interpolation fail closed', () => {
  assert.throws(() => checkSecrets(Object.assign({}, example, { DXDESK_DEPLOYMENT: '' }), example), /DXDESK_DEPLOYMENT/);
  for (const value of ['${OTHER_PASSWORD}', '$OTHER_PASSWORD', '$$literal']) {
    assert.throws(() => checkSecrets(Object.assign(publicEnv(), { POSTGRES_PASSWORD: value }), example), /POSTGRES_PASSWORD/);
  }
});

const generatedSecrets = ['AUTOMATION_CLIENT_SECRET', 'AUTOMATION_WEBHOOK_KEY',
  'MATTERMOST_ADMIN_PASSWORD', 'MATTERMOST_DEMO_PASSWORD',
  'WIKI_DB_PASSWORD', 'WIKI_ADMIN_PASSWORD', 'WIKI_CLIENT_SECRET', 'ASSISTANT_ACTION_KEY',
  'METABASE_DB_PASSWORD', 'METABASE_REPORTING_PASSWORD', 'METABASE_ADMIN_PASSWORD', 'METABASE_EMBED_SECRET'];
test('generated secrets reject only blank shell overrides, without mutation or values in errors', () => {
  for (const key of generatedSecrets) {
    for (const value of ['', ' \t ']) {
      const file = Object.freeze({ ...example, [key]: 'file-secret-must-not-leak' });
      const shell = Object.freeze({ [key]: value });
      assert.throws(() => effectiveEnvironment(file, example, shell), {
        message: `Secret preflight failed:\n${key}: empty shell override of generated secret is forbidden`,
      });
      assert.doesNotThrow(() => checkSecrets(effectiveEnvironment({ ...example, [key]: value }, example, {}), example));
    }
    assert.equal(effectiveEnvironment(example, example, { [key]: 'valid-shell-secret' })[key], 'valid-shell-secret');
  }
  for (const key of ['AI_API_KEY', 'MATTERMOST_BOT_TOKEN', 'WIKI_INDEX_TOKEN']) {
    assert.doesNotThrow(() => checkSecrets(effectiveEnvironment(example, example, { [key]: '' }), example));
  }
});
test('local standard, full and demo-light remain valid; wildcard file and shell selections fail', () => {
  for (const profile of ['', 'standard', 'full', 'demo-light']) {
    assert.equal(checkSecrets(effectiveEnvironment({ ...example, COMPOSE_PROFILES: profile }, example, {}), example).deployment, 'local');
    assert.equal(checkSecrets(effectiveEnvironment(example, example, { COMPOSE_PROFILES: profile }), example).deployment, 'local');
  }
  for (const profile of ['*', 'demo-light, *', ' *, full']) {
    for (const env of [effectiveEnvironment({ ...example, COMPOSE_PROFILES: profile }, example, {}),
      effectiveEnvironment({ ...example, COMPOSE_PROFILES: 'full' }, example, { COMPOSE_PROFILES: profile })]) {
      assert.throws(() => checkSecrets(env, example), {
        message: 'Secret preflight failed:\nCOMPOSE_PROFILES: wildcard is unsupported by bootstrap',
      });
    }
  }
});

// Copy only runner source and its static relative imports; never read root .env.
async function copyModule(source, destination, seen = new Set()) {
  if (seen.has(source)) return;
  seen.add(source);
  const text = await readFile(source, 'utf8');
  const target = resolve(destination, relative(root, source));
  await mkdir(dirname(target), { recursive: true }); await writeFile(target, text);
  for (const match of text.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
    await copyModule(resolve(dirname(source), match[1]), destination, seen);
  }
}
async function snapshot(dir, prefix = '') {
  const result = {};
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const name = prefix + entry.name;
    if (entry.isDirectory()) Object.assign(result, await snapshot(resolve(dir, entry.name), name + '/'));
    else result[name] = await readFile(resolve(dir, entry.name), 'utf8');
  }
  return result;
}
const generatedOverrideScenarios = generatedSecrets.flatMap(key => ['', ' \t '].map(value => ({
  name: `${key} ${value ? 'whitespace' : 'empty'} shell override`, key, value,
})));
for (const scenario of ['invalid public', 'public without desk URL', 'shell secret override', 'shell URL override', 'shell deployment override', 'shell profile override', 'file wildcard', 'shell wildcard', ...generatedOverrideScenarios.map(item => item.name)]) {
  test(`isolated up: ${scenario} stops before Docker or any file change`, async () => {
    const dir = await mkdtemp(resolve(tmpdir(), 'dxdesk-preflight-'));
    try {
      await copyModule(resolve(root, 'scripts/dxdesk.mjs'), dir);
      await writeFile(resolve(dir, '.env.example'), exampleText);
      let env = publicEnv();
      const shell = Object.create(null);
      // Minimal OS environment only; no developer secrets or Node preload options.
      for (const key of ['SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'HOME']) if (process.env[key]) shell[key] = process.env[key];
      if (scenario === 'invalid public') env = Object.assign({}, example, { DXDESK_DEPLOYMENT: 'public' });
      if (scenario === 'public without desk URL') env.DXDESK_PUBLIC_URL = '';
      if (scenario === 'shell secret override') shell.POSTGRES_PASSWORD = 'private_CHANGE_ME';
      if (scenario === 'shell URL override') { env = Object.assign({}, example); shell.WEB_KEYCLOAK_URL = 'https://remote.example.org'; }
      if (scenario === 'shell deployment override') { env = Object.assign({}, example); shell.DXDESK_DEPLOYMENT = 'public'; }
      if (scenario === 'shell profile override') { env.COMPOSE_PROFILES = ''; env.METABASE_PUBLIC_URL = 'invalid'; shell.COMPOSE_PROFILES = 'full'; }
      const generatedOverride = generatedOverrideScenarios.find(item => item.name === scenario);
      if (generatedOverride) {
        env = { ...example, [generatedOverride.key]: 'file-secret-must-not-leak' };
        shell[generatedOverride.key] = generatedOverride.value;
      }
      if (scenario === 'file wildcard') env = { ...example, COMPOSE_PROFILES: '*' };
      if (scenario === 'shell wildcard') { env = { ...example, COMPOSE_PROFILES: 'demo-light' }; shell.COMPOSE_PROFILES = 'demo-light, *'; }
      await writeFile(resolve(dir, '.env'), Object.entries(env).map(([key, value]) => `${key}=${value}`).join('\n') + '\n');
      // Portable fake Docker at the spawn boundary: no real executable can run,
      // even on Windows where extensionless executable shims are not portable.
      const preload = resolve(dir, 'fake-docker.cjs');
      await writeFile(preload, `const cp = require('node:child_process');
const fs = require('node:fs');
cp.spawnSync = (command) => { fs.writeFileSync(${JSON.stringify(resolve(dir, 'docker-called'))}, command); return { status: 97 }; };
require('node:module').syncBuiltinESMExports();\n`);
      const before = await snapshot(dir);
      const result = spawnSync(process.execPath, ['--require', preload, resolve(dir, 'scripts/dxdesk.mjs'), 'up'], { cwd: dir, env: shell, encoding: 'utf8', timeout: 15000 });
      assert.ifError(result.error);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /Secret preflight failed/);
      if (scenario === 'public without desk URL') assert.match(result.stderr, /DXDESK_PUBLIC_URL/);
      if (generatedOverride) assert.ok(result.stderr.includes(`${generatedOverride.key}: empty shell override of generated secret is forbidden`));
      if (scenario.includes('wildcard')) assert.match(result.stderr, /COMPOSE_PROFILES: wildcard is unsupported by bootstrap/);
      assert.deepEqual(await snapshot(dir), before, 'no .env, generated file, or Docker marker changes');
      for (const [key, value] of Object.entries(env)) if (isSecretKey(key) && value) assert.ok(!result.stderr.includes(value));
      assert.ok(!result.stderr.includes('private_CHANGE_ME'));
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
}
