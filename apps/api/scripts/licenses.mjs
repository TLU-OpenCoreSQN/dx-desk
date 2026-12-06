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

import { readFile, readdir, mkdir, writeFile, rm } from 'node:fs/promises';
import { resolve, dirname, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

const defaultRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const licenseFile = /^(licen[cs]e|notice|copying)([.-]|$)/i;
const completeMit = /Permission is hereby granted, free of charge[\s\S]*The above copyright notice and this permission notice[\s\S]*THE SOFTWARE IS PROVIDED[\s\S]*IN NO EVENT SHALL[\s\S]*USE OR OTHER DEALINGS IN THE SOFTWARE/i;

/** Offline: enumerate production/peer packages in the lockfile, not dev dependencies or a guessed graph. */
export async function generateNotices(root = defaultRoot) {
  const output = resolve(root, 'dist/THIRD-PARTY-LICENSES.txt');
  // An interrupted/failed review must not leave an apparently current notice behind.
  await rm(output, { force: true });
  const lock = JSON.parse(await readFile(resolve(root, 'package-lock.json'), 'utf8'));
  const supplements = JSON.parse(await readFile(resolve(root, 'legal/supplements.json'), 'utf8'));
  const sections = [];
  for (const [relative, entry] of Object.entries(lock.packages).sort(([a], [b]) => a.localeCompare(b, 'en'))) {
    if (!relative || entry.dev) continue;
    const directory = resolve(root, relative);
    if (!relative.startsWith('node_modules/') || !directory.startsWith(resolve(root, 'node_modules') + sep)) {
      throw new Error(`Unsupported runtime package path: ${relative}`);
    }
    let pkg;
    try { pkg = JSON.parse(await readFile(resolve(directory, 'package.json'), 'utf8')); }
    catch (error) { if (entry.optional && error.code === 'ENOENT') continue; throw error; }
    const name = relative.split('node_modules/').at(-1);
    if (pkg.name !== name || pkg.version !== entry.version) throw new Error(`Installed package differs from lockfile: ${relative}`);
    const notices = [];
    const files = (await readdir(directory, { withFileTypes: true })).filter(f => f.isFile()).map(f => f.name).sort();
    for (const file of files.filter(f => licenseFile.test(f))) notices.push(`${file}\n${await readFile(resolve(directory, file), 'utf8')}`);
    // Some MIT packages put their complete permission notice in README rather than LICENSE.
    if (!notices.length) {
      for (const file of files.filter(f => /^readme([.-]|$)/i.test(f))) {
        const text = await readFile(resolve(directory, file), 'utf8');
        if (completeMit.test(text.replace(/\s+/g, ' '))) notices.push(`${file}\n${text}`);
      }
    }
    const supplement = supplements.find(s => s.name === name && s.version === pkg.version);
    if (supplement) {
      if (supplement.integrity !== entry.integrity) throw new Error(`Supplement integrity differs from lockfile: ${name}`);
      for (const file of supplement.files) {
        const path = resolve(root, 'legal', file.path);
        if (!path.startsWith(resolve(root, 'legal') + sep)) throw new Error(`Invalid supplement path: ${file.path}`);
        const text = await readFile(path, 'utf8');
        if (createHash('sha256').update(text).digest('hex') !== file.sha256) throw new Error(`Supplement checksum mismatch: ${file.path}`);
        notices.push(`Reviewed supplement: ${file.path}\nSources: ${supplement.sources.join('\n')}\n${text}`);
      }
    }
    if (!notices.length) throw new Error(`Missing license/notice for ${name}@${pkg.version}; review before distribution`);
    sections.push(`${name} ${pkg.version} (${pkg.license ?? 'see notices'})\nInstalled path: ${relative}\n${notices.join('\n\n')}`);
  }
  if (!sections.length) throw new Error('No runtime packages found in lockfile');
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, 'DX-Desk API — third-party runtime licenses and notices\n' +
    'Team code: Apache-2.0 (see LICENSE). Dependencies retain the following terms.\n' +
    'Generated offline from the locked, installed production packages and reviewed supplements.\n\n' + sections.join('\n\n' + '='.repeat(72) + '\n\n') + '\n');
  return { output, packages: sections.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = await generateNotices();
  console.log(`Preserved API runtime notices for ${result.packages} packages.`);
}
