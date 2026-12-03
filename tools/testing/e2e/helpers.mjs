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

import { test as runner, expect } from '@playwright/test';
import { createHmac } from 'node:crypto';

// No .env loading, default password, automatic stack startup or cleanup writes.
function localOrigin(value, name) {
  let url;
  try { url = new URL(value); } catch { throw new Error(`${name} must be an explicit localhost HTTP(S) origin`); }
  if (!['http:', 'https:'].includes(url.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
      url.username || url.password || url.pathname !== '/' || url.search || url.hash)
    throw new Error(`${name} must be a localhost HTTP(S) origin without credentials or path`);
  return url.origin;
}
export function settings(assistant = false) {
  if (process.env.E2E_ALLOW_DEMO_WRITES !== 'true') throw new Error('E2E requires E2E_ALLOW_DEMO_WRITES=true for a disposable local demo stack');
  const base = localOrigin(process.env.E2E_BASE_URL, 'E2E_BASE_URL');
  const keycloak = localOrigin(process.env.KEYCLOAK_PUBLIC_URL, 'KEYCLOAK_PUBLIC_URL');
  if (!process.env.DEMO_USER_PASSWORD?.trim()) throw new Error('DEMO_USER_PASSWORD is required (no default)');
  if (!process.env.KEYCLOAK_REALM?.trim()) throw new Error('KEYCLOAK_REALM is required');
  if (assistant && !process.env.ASSISTANT_ACTION_KEY?.trim()) throw new Error('ASSISTANT_ACTION_KEY is required for the local full-profile stack');
  return { base, keycloak, password: process.env.DEMO_USER_PASSWORD, realm: process.env.KEYCLOAK_REALM };
}
export const test = runner.extend({
  demoGuard: [async ({}, use) => { settings(); await use(); }, { auto: true }],
});
export { expect };
async function request(url, options) {
  try { return await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(15_000) }); }
  catch { throw new Error('Local demo request failed (network, redirect or timeout); details redacted'); }
}
export async function token(username = 'employee.a') {
  const config = settings();
  const response = await request(`${config.keycloak}/realms/${encodeURIComponent(config.realm)}/protocol/openid-connect/token`, {
    method: 'POST', body: new URLSearchParams({ grant_type: 'password', client_id: 'dxdesk-web', username, password: config.password }),
  });
  if (response.status !== 200) throw new Error(`Demo authentication failed (HTTP ${response.status})`);
  const data = await response.json();
  if (typeof data.access_token !== 'string') throw new Error('Demo authentication returned no token');
  return data.access_token;
}
export async function api(identity, path, body, method = body === undefined ? 'GET' : 'POST', headers = {}) {
  const { base } = settings();
  if (!path.startsWith('/') || path.includes('..')) throw new Error('Invalid local API path');
  const response = await request(base + '/api' + path, {
    method, headers: { Authorization: 'Bearer ' + identity, ...headers, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, data: await response.json().catch(() => null) };
}
export async function createVpnTicket(identity, title) {
  const created = await api(identity, '/tickets', {
    category_id: '10000000-0000-4000-8000-000000000001',
    title: `[SYNTHETIC E2E] ${title} ${Date.now()}`, description: 'Dữ liệu giả lập cho kiểm thử E2E.',
    fields: { client_version: 'OpenVPN Connect 4.2', error_message: 'Connection timeout' },
  });
  expect(created.status).toBe(201);
  if (process.env.AUTOMATION_ENABLED !== 'false') {
    await expect.poll(async () => (await api(identity, `/tickets/${created.data.id}`)).data?.status, { timeout: 60_000 }).toBe('assigned');
  }
  return created.data;
}
export async function login(page, username = 'employee.a') {
  const config = settings();
  // Block redirects to non-local services before sending browser credentials.
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url());
    return [config.base, config.keycloak].includes(url.origin) ? route.continue() : route.abort();
  });
  await page.goto(config.base);
  await page.getByRole('button', { name: 'Đăng nhập hệ thống (SSO)', exact: true }).click();
  await page.locator('#username').fill(username);
  await page.locator('#password').fill(config.password);
  await page.locator('#kc-login').click();
  await expect(page.getByRole('button', { name: /Đăng xuất/ })).toBeVisible();
}
export const subject = jwt => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url')).sub;
export function proof(owner, scope, body) {
  settings(true);
  return createHmac('sha256', process.env.ASSISTANT_ACTION_KEY).update(JSON.stringify([owner, scope, body])).digest('hex');
}
