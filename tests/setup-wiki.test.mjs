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
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadArticles, parseArticle, wikiClient, wikiEnabled, WIKI_GROUPS } from '../scripts/setup-wiki.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Khớp đường dẫn/tiêu đề/tóm tắt với DB sau toàn bộ migration được kiểm ở apps/api/test/integration.mjs
// (PostgreSQL thật), không đoán bằng cách phân tích SQL của từng migration.
test('W5-08 six CC BY 4.0 knowledge articles with unique support paths', async () => {
  const all = await loadArticles(root);
  // Trang chủ (path home) là trang mục lục của Wiki.js, không phải bài gợi ý theo danh mục.
  assert.equal(all.filter(article => article.path === 'home').length, 1, 'Wiki.js has a home page for /');
  const articles = all.filter(article => article.path !== 'home');
  assert.equal(articles.length, 6);
  const paths = articles.map(article => article.path);
  assert.equal(new Set(paths).size, paths.length, 'paths are unique');
  for (const path of paths) assert.match(path, /^ho-tro\/[a-z-]+$/);
  for (const article of articles) {
    assert.ok(article.content.includes('CC BY 4.0'), `${article.path} carries attribution`);
    assert.ok(article.tags.length > 0 && article.title.length > 3);
  }
  const reuse = await readFile(resolve(root, 'REUSE.toml'), 'utf8');
  for (const article of articles) assert.ok(reuse.includes(`"docs/wiki/${article.path.split('/').pop()}.md"`));
  assert.ok(reuse.includes('"docs/wiki/home.md"'));
  const home = all.find(article => article.path === 'home');
  for (const article of articles) assert.ok(home.content.includes(`](/${article.path})`), `home links ${article.path}`);
});

test('W5-08 front matter parser rejects missing metadata and unsafe paths', () => {
  const article = parseArticle('---\ntitle: VPN\ndescription: d\npath: ho-tro/vpn\ntags: [a, b]\n---\n# Body\n');
  assert.deepEqual(article.tags, ['a', 'b']);
  assert.ok(article.content.startsWith('# Body'));
  assert.throws(() => parseArticle('# no front matter'));
  assert.throws(() => parseArticle('---\ntitle: x\ndescription: d\npath: ../admin\n---\nx'));
  assert.throws(() => parseArticle('---\ntitle: x\npath: ho-tro/x\n---\nx'));
});

test('W5-08 wikijs client is confidential, callback-only and never carries the API audience', () => {
  const client = wikiClient({ WIKI_PUBLIC_URL: 'https://wiki.example.edu.vn/', WIKI_CLIENT_SECRET: 's' });
  assert.equal(client.publicClient, false);
  assert.equal(client.directAccessGrantsEnabled, false);
  assert.deepEqual(client.redirectUris, ['https://wiki.example.edu.vn/login/keycloak/callback']);
  assert.ok(!client.protocolMappers.some(mapper => mapper.config['included.client.audience']));
  assert.equal(client.protocolMappers[0].config['access.token.claim'], 'false');
  assert.ok(!WIKI_GROUPS.Employee.includes('write:pages') && WIKI_GROUPS.Agent.includes('write:pages'));
});

test('W5-08 Wiki.js is enabled only for product profiles', () => {
  assert.equal(wikiEnabled({ COMPOSE_PROFILES: 'demo-light' }), true);
  assert.equal(wikiEnabled({ COMPOSE_PROFILES: 'benchmark, full' }), true);
  assert.equal(wikiEnabled({ COMPOSE_PROFILES: '' }), false);
  assert.equal(wikiEnabled({}), false);
});
