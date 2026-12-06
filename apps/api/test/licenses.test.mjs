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
import { mkdtemp, mkdir, writeFile, readFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { generateNotices } from '../scripts/licenses.mjs';

async function fixture(t, entries) {
  const root = await mkdtemp(join(tmpdir(), 'dxdesk-licenses-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'legal'));
  await writeFile(join(root, 'legal/supplements.json'), '[]');
  await writeFile(join(root, 'package-lock.json'), JSON.stringify({ packages: entries }));
  return root;
}
async function pkg(root, path, files = { LICENSE: 'Original copyright and permission notice' }) {
  const directory = join(root, path);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, 'package.json'), JSON.stringify({ name: path.split('node_modules/').at(-1), version: '1.0.0', license: 'MIT' }));
  for (const [name, text] of Object.entries(files)) await writeFile(join(directory, name), text);
}

test('inventory includes locked runtime peers/nested packages, excludes dev and absent optional packages', async t => {
  const root = await fixture(t, {
    '': {}, 'node_modules/parent': { version: '1.0.0' },
    'node_modules/parent/node_modules/peer': { version: '1.0.0', peer: true },
    'node_modules/dev': { version: '1.0.0', dev: true },
    'node_modules/platform-only': { version: '1.0.0', optional: true },
  });
  await pkg(root, 'node_modules/parent'); await pkg(root, 'node_modules/parent/node_modules/peer');
  const first = await generateNotices(root), text = await readFile(first.output, 'utf8');
  assert.equal(first.packages, 2); assert.match(text, /peer 1.0.0/); assert.doesNotMatch(text, /dev 1.0.0/);
  assert.equal(await readFile((await generateNotices(root)).output, 'utf8'), text, 'output is reproducible');
});

test('a README with complete MIT permission text is preserved', async t => {
  const root = await fixture(t, { 'node_modules/readme-license': { version: '1.0.0' } });
  const text = await readFile(new URL('../../../LICENSES/MIT.txt', import.meta.url), 'utf8');
  await pkg(root, 'node_modules/readme-license', { 'README.md': text });
  assert.ok((await readFile((await generateNotices(root)).output, 'utf8')).includes(text));
});

test('a license name or link alone fails and removes stale build output', async t => {
  const root = await fixture(t, { 'node_modules/incomplete': { version: '1.0.0' } });
  await pkg(root, 'node_modules/incomplete', { 'README.md': '## License\nMIT' });
  await mkdir(join(root, 'dist')); await writeFile(join(root, 'dist/THIRD-PARTY-LICENSES.txt'), 'stale');
  await assert.rejects(generateNotices(root), /Missing license\/notice/);
  await assert.rejects(access(join(root, 'dist/THIRD-PARTY-LICENSES.txt')), { code: 'ENOENT' });
});

test('reviewed supplements preserve attribution and mixed-license texts, bound to version and archive', async t => {
  const root = await fixture(t, { 'node_modules/reviewed': { version: '1.0.0', integrity: 'sha512-reviewed' } });
  await pkg(root, 'node_modules/reviewed', { 'README.md': 'MIT' });
  const text = 'Copyright Original Author\nMIT permission\nCopyright Google\nApache License';
  await writeFile(join(root, 'legal/notice.txt'), text);
  const supplement = { name: 'reviewed', version: '1.0.0', integrity: 'sha512-reviewed', sources: ['https://example.test/pinned-revision'], files: [{ path: 'notice.txt', sha256: createHash('sha256').update(text).digest('hex') }] };
  const save = () => writeFile(join(root, 'legal/supplements.json'), JSON.stringify([supplement]));
  await save(); assert.ok((await readFile((await generateNotices(root)).output, 'utf8')).includes(text));
  supplement.version = '2.0.0'; await save(); await assert.rejects(generateNotices(root), /Missing license\/notice/);
  supplement.version = '1.0.0'; supplement.integrity = 'sha512-other'; await save();
  await assert.rejects(generateNotices(root), /integrity differs/);
  supplement.integrity = 'sha512-reviewed'; await save(); await writeFile(join(root, 'legal/notice.txt'), 'tampered');
  await assert.rejects(generateNotices(root), /checksum mismatch/);
});

test('missing required packages and mismatched installed versions fail before distribution', async t => {
  const root = await fixture(t, { 'node_modules/required': { version: '2.0.0' } });
  await assert.rejects(generateNotices(root), { code: 'ENOENT' });
  await pkg(root, 'node_modules/required'); await assert.rejects(generateNotices(root), /differs from lockfile/);
});
