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

import { execFileSync, spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const [component, image] = process.argv.slice(2);
if (!['api','web','device-request','assistant'].includes(component) || !image || image.startsWith('-')) throw new Error('Usage: image-smoke.mjs <component> <image>');
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore','pipe','pipe'] }).trim();
const inspect = JSON.parse(docker('image', 'inspect', image))[0];
assert.equal(inspect.Os, 'linux');
if (['api','assistant'].includes(component)) {
  assert.equal(inspect.Config.User, 'node');
  const checks = component === 'api'
    ? "assert.ok(fs.existsSync('dist/main.js')); assert.ok(fs.existsSync('assets/fonts')); const notices=fs.readFileSync('dist/THIRD-PARTY-LICENSES.txt','utf8'); for(const name of ['fontkit 2.0.4','dfa 1.2.0','brotli 1.3.3']) assert.ok(notices.includes(name)); assert.match(notices,/Permission is hereby granted, free of charge/); assert.match(notices,/Copyright 2013 Google Inc/); assert.match(notices,/Apache License/); const afm=fs.readFileSync('node_modules/pdfkit/js/data/ADOBE-AFM-LICENSE.txt','utf8'); assert.ok(notices.includes(afm)); assert.match(afm,/AFM files are not distributed without this file/); assert.equal(fs.readdirSync('node_modules/pdfkit/js/data').filter(f=>f.endsWith('.afm')).length,14);"
    : "assert.ok(fs.existsSync('start.mjs')); assert.ok(fs.existsSync('index-wiki.mjs')); assert.equal(fs.readdirSync('.').some(f=>f.endsWith('.test.mjs')),false);";
  docker('run','--rm','--entrypoint','node',image,'-e', "const fs=require('node:fs'),assert=require('node:assert/strict'); assert.match(fs.readFileSync('LICENSE','utf8'),/Apache License/); " + checks);
}
if (component !== 'api') {
  const frontend = component !== 'assistant';
  const prefix = component === 'device-request' ? '/thiet-bi' : '';
  const name = 'dxdesk-image-smoke-' + randomUUID().slice(0,8);
  try {
    docker('run', '-d', '--name', name, '-p', '127.0.0.1::' + (frontend ? '80' : '3000'),
      ...(frontend ? ['-e','KEYCLOAK_URL=https://identity.example.test:9443/auth', '-e','KEYCLOAK_REALM=demo-tenant','-e','KEYCLOAK_CLIENT_ID=demo-client','-e','UNRELATED_SECRET=not-for-the-browser'] : []), image);
    const address = docker('port', name, frontend ? '80' : '3000').split('\n')[0];
    const base = 'http://' + address;
    let ready = false;
    for (let n=0;n<60;n++) {
      try { if ((await fetch(base + '/healthz')).ok) { ready=true; break; } } catch {}
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    assert.ok(ready, 'packaged service starts without mounting source');
    if (frontend) {
      const response = await fetch(base + prefix + '/runtime-config.js');
      assert.ok(response.ok);
      assert.match(response.headers.get('cache-control'), /no-store/);
      const source = await response.text();
      const settings = JSON.parse(source.replace(/^window\.__DXDESK_CONFIG__ = /, '').replace(/;\s*$/, ''));
      assert.deepEqual(settings, {keycloakUrl:'https://identity.example.test:9443/auth',keycloakRealm:'demo-tenant',keycloakClientId:'demo-client'});
      assert.equal(source.includes('not-for-the-browser'),false);
      assert.match(await (await fetch(base + prefix + '/LICENSE')).text(), /Apache License/);
      assert.match(await (await fetch(base + prefix + '/deep-link')).text(), /runtime-config.js/);
    }
    assert.equal(JSON.parse(docker('inspect', name))[0].Mounts.length, 0);
  } finally { docker('rm','-f',name); }
  if (frontend) {
    for (const invalid of ['https://example.test/"</script>', 'https://example.test/\\attack', 'not-a-url']) {
      const result = spawnSync('docker', ['run','--rm','-e','KEYCLOAK_URL='+invalid,image], {encoding:'utf8'});
      assert.notEqual(result.status, 0, 'invalid public config fails startup');
    }
  }
}
console.log('PASS packaged image: ' + component);
