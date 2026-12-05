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

import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
const { IMAGE, IMAGE_VERSION, SOURCE_SHA, GITHUB_OUTPUT, GITHUB_TOKEN, OWNER_TYPE } = process.env;
if (!/^ghcr[.]io\/[a-z0-9._-]+\/dx-desk-(api|web|device-request|assistant)$/.test(IMAGE ?? '') || !/^[0-9a-f]{40}$/.test(SOURCE_SHA ?? '')) throw new Error('Invalid image metadata');
const { imageVersion } = await import('./image-version.mjs');
imageVersion(IMAGE_VERSION);
if (!GITHUB_TOKEN || !['Organization','User'].includes(OWNER_TYPE)) throw new Error('Missing package credentials or owner type');
const [, namespace, name] = IMAGE.split('/');
const ownerPath = OWNER_TYPE === 'Organization' ? 'orgs' : 'users';
let found = false;
for (let page = 1; ; page++) {
  if (page > 100) throw new Error('Too many package versions to verify safely');
  const response = await fetch(`https://api.github.com/${ownerPath}/${namespace}/packages/container/${name}/versions?per_page=100&page=${page}`, {
    headers: {Authorization:'Bearer '+GITHUB_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},
    signal:AbortSignal.timeout(30000),
  });
  if (response.status === 404) break;
  if (!response.ok) throw new Error('Cannot verify package versions: HTTP '+response.status);
  const versions = await response.json();
  found = versions.some(item => item.metadata?.container?.tags?.includes(IMAGE_VERSION));
  if (found || versions.length < 100) break;
}
if (found) {
  const existing = spawnSync('docker', ['buildx', 'imagetools', 'inspect', '--raw', IMAGE + ':' + IMAGE_VERSION], { encoding: 'utf8' });
  if (existing.error || existing.status !== 0) throw new Error('Cannot read existing image manifest');
  const revision = JSON.parse(existing.stdout).annotations?.['org.opencontainers.image.revision'];
  if (revision !== SOURCE_SHA) throw new Error('This image version already exists with a different or unknown source SHA. Choose another image version.');
}
appendFileSync(GITHUB_OUTPUT, 'exists=' + found + '\n');
