// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
//
// Copyright 2026 TLU-OpenCoreSQN
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy at http://www.apache.org/licenses/LICENSE-2.0
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const json = path => JSON.parse(read(path));

test('application manifests/locks, health and OpenAPI use the same release version', () => {
  const version = json('apps/api/package.json').version;
  for (const app of ['api', 'web', 'device-request']) {
    assert.equal(json(`apps/${app}/package.json`).version, version);
    const lock = json(`apps/${app}/package-lock.json`);
    assert.equal(lock.version, version); assert.equal(lock.packages[''].version, version);
  }
  assert.equal(read('apps/api/src/controllers.ts').match(/service: 'dx-desk-api', version: '([^']+)'/)[1], version);
  assert.equal(read('docs/api/openapi.yaml').match(/^  version: (.+)$/m)[1], version);
});

test('PDFKit metric permission is complete, pinned and packaged alongside the original data', () => {
  const text = read('apps/api/legal/adobe-core14-AFM.txt');
  assert.equal(text, read('LICENSES/APAFML.txt'));
  assert.match(text, /AFM files are not distributed without this file/);
  assert.match(text, /this paragraph is not modified/);
  const entry = json('apps/api/legal/supplements.json').find(e => e.name === 'pdfkit');
  const locked = json('apps/api/package-lock.json').packages['node_modules/pdfkit'];
  assert.equal(entry.version, locked.version); assert.equal(entry.integrity, locked.integrity);
  assert.equal(entry.files[0].sha256, createHash('sha256').update(text).digest('hex'));
  assert.match(read('apps/api/Dockerfile'), /COPY --chown=node:node legal\/adobe-core14-AFM\.txt \.\/node_modules\/pdfkit\/js\/data\/ADOBE-AFM-LICENSE\.txt/);
});

test('all three recorded ClamAV archives bind to the preserved embedded GPL v2 COPYING', () => {
  const copying = read('docs/legal/clamav-cvd-COPYING.txt');
  assert.equal(copying, read('LICENSES/GPL-2.0-only.txt'));
  assert.match(copying, /GNU GENERAL PUBLIC LICENSE/); assert.match(copying, /Version 2, June 1991/);
  const hash = createHash('sha256').update(copying).digest('hex');
  const evidence = json('docs/legal/clamav-cvd-evidence.json');
  assert.deepEqual(evidence.databases.map(d => d.file).sort(), ['bytecode.cvd', 'daily.cld', 'main.cvd']);
  for (const database of evidence.databases) {
    assert.equal(database.embeddedLicense, 'COPYING'); assert.equal(database.licenseSha256, hash);
    assert.equal(database.license, 'GPL-2.0-only'); assert.match(database.sha256, /^[a-f0-9]{64}$/);
    assert.ok(database.info.includes('Verification OK.'));
  }
});
