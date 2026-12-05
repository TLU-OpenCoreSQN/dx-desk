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

import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

// Read-only probe of the same HTTPS origin used by the Manager iframe. The short-lived
// signed URL stays in memory; neither provider response bodies nor URLs enter reports.
export async function verifyPublicMetabase(env, { fetcher = fetch, now = Date.now } = {}) {
  const base = URL.parse(env.METABASE_PUBLIC_URL ?? '');
  assert.ok(base && base.protocol === 'https:' && !base.username && !base.password &&
    !base.search && !base.hash && base.pathname === '/' &&
    !['localhost', '127.0.0.1', '[::1]'].includes(base.hostname),
  'METABASE_PUBLIC_URL phải là origin HTTPS public, không chứa thông tin đăng nhập.');
  const dashboard = Number(env.METABASE_DASHBOARD_ID);
  assert.ok(Number.isSafeInteger(dashboard) && dashboard > 0 && /^[a-f0-9]{64}$/i.test(env.METABASE_EMBED_SECRET ?? ''),
    'Metabase chưa có dashboard hoặc khóa nhúng hợp lệ; chạy lại up với hồ sơ full.');
  const get = async path => {
    try {
      return await fetcher(new URL(path, base), { redirect: 'manual', signal: AbortSignal.timeout(15_000) });
    } catch {
      // Network exceptions may contain the signed URL. Never surface the original error.
      throw new Error('Không kết nối được Metabase qua HTTPS; kiểm tra DNS, chứng chỉ và Caddy.');
    }
  };
  const health = await get('/api/health');
  assert.ok(health.status === 200, 'Metabase HTTPS health không trả HTTP 200.');
  const age = health.headers.get('strict-transport-security')?.match(/(?:^|;)\s*max-age=(\d+)(?:\s*;|\s*$)/i)?.[1];
  assert.ok(Number(age) > 0, 'Metabase HTTPS thiếu HSTS hợp lệ.');
  const json = async response => {
    try { return await response.json(); } catch { throw new Error('Metabase không trả JSON hợp lệ.'); }
  };
  assert.ok((await json(health))?.status === 'ok', 'Metabase chưa sẵn sàng (health status khác ok).');
  const payload = [JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
    JSON.stringify({ resource: { dashboard }, params: {}, exp: Math.floor(now() / 1000) + 120 })]
    .map(value => Buffer.from(value).toString('base64url')).join('.');
  const token = payload + '.' + createHmac('sha256', env.METABASE_EMBED_SECRET).update(payload).digest('base64url');
  const response = await get('/api/embed/dashboard/' + token);
  assert.ok(response.status === 200, 'Dashboard nhúng Metabase không trả HTTP 200.');
  const embedded = await json(response);
  assert.ok(Array.isArray(embedded?.dashcards) && embedded.dashcards.some(card => card.card?.id),
    'Dashboard nhúng Metabase chưa có biểu đồ dữ liệu.');
}
