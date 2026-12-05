// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
//
// Bộ công cụ cho kế hoạch E2E (docs/ke-hoach-e2e.md): đăng nhập theo tài khoản e2e.*, gọi API, chụp ảnh bằng chứng
// cho mỗi testcase. Chỉ chạy với địa chỉ localhost; không có mật khẩu mặc định.
import { test as base, expect } from '@playwright/test';
import { mkdir, writeFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const SHOTS = resolve(ROOT, '.local/reports/e2e-shots');
const STATES = resolve(ROOT, '.local/e2e-state');

function local(value, name) {
  const url = new URL(value ?? '');
  if (!['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error(`${name} phải là localhost`);
  return url.origin;
}
export const cfg = {
  get base() { return local(process.env.E2E_BASE_URL, 'E2E_BASE_URL'); },
  get kc() { return local(process.env.KEYCLOAK_PUBLIC_URL, 'KEYCLOAK_PUBLIC_URL'); },
  get realm() { return process.env.KEYCLOAK_REALM || 'dxdesk'; },
  get password() { if (!process.env.E2E_PASSWORD) throw new Error('Thiếu E2E_PASSWORD'); return process.env.E2E_PASSWORD; },
};
export const PRE = '[E2E]';
/** Chờ khung ứng dụng dựng xong (không dùng networkidle vì trang có thăm dò định kỳ). */
export async function ready(page) {
  await page.waitForLoadState('domcontentloaded');
  await page.locator('header.dx-app-header').waitFor({ timeout: 20_000 }).catch(() => {});
  await page.waitForTimeout(700);
}
export { expect };

const tokens = new Map();
export async function tokenFor(user, password = cfg.password) {
  const hit = tokens.get(user + password);
  if (hit && Date.now() - hit.at < 8 * 60_000) return hit.token;
  const r = await fetch(`${cfg.kc}/realms/${cfg.realm}/protocol/openid-connect/token`, {
    method: 'POST', body: new URLSearchParams({ grant_type: 'password', client_id: 'dxdesk-web', username: user, password }),
  });
  const data = await r.json().catch(() => ({}));
  if (r.status !== 200) return null;
  tokens.set(user + password, { token: data.access_token, at: Date.now() });
  return data.access_token;
}
export async function tokenStatus(user, password = cfg.password) {
  const r = await fetch(`${cfg.kc}/realms/${cfg.realm}/protocol/openid-connect/token`, {
    method: 'POST', body: new URLSearchParams({ grant_type: 'password', client_id: 'dxdesk-web', username: user, password }),
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
export async function api(user, method, path, body, headers = {}) {
  const token = user ? await tokenFor(user) : null;
  const r = await fetch(cfg.base + '/api' + path, {
    method, headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  let data = null; try { data = await r.json(); } catch { /* không phải JSON */ }
  return { status: r.status, data, headers: r.headers };
}
export async function poll(fn, { timeout = 30_000, every = 1000 } = {}) {
  const end = Date.now() + timeout; let last;
  while (Date.now() < end) { last = await fn(); if (last) return last; await new Promise(r => setTimeout(r, every)); }
  return last;
}

let categories;
export async function category(code) {
  categories ??= (await api('e2e.emp.a', 'GET', '/categories')).data.data;
  return categories.find(c => c.code === code);
}
export const FIELDS = {
  vpn: { client_version: 'OpenVPN 4.2', error_message: 'Connection timeout' },
  account: { account_name: 'e2e.user', issue_type: 'Quên mật khẩu' },
  hardware: { device_code: 'TS-0001', location: 'Tầng 3' },
  software: { software_name: 'Chrome' },
  access: { system_name: 'ERP', permission_level: 'Đọc', valid_until: '2027-12-31' },
  'system-error': { system_name: 'ERP', error_message: 'Lỗi 500' },
};
export async function makeTicket(user, code, title, extra = {}) {
  const c = await category(code);
  const r = await api(user, 'POST', '/tickets', { category_id: c.id, title: `${PRE} ${title}`.slice(0, 200),
    description: 'Dữ liệu kiểm thử tự động theo kế hoạch E2E.', priority: 'normal', fields: FIELDS[code], ...extra });
  if (r.status !== 201) throw new Error(`Tạo phiếu ${code} lỗi ${r.status}: ${JSON.stringify(r.data)}`);
  return r.data;
}
export const ticketOf = async (user, id) => (await api(user, 'GET', `/tickets/${id}`)).data;
export async function waitStatus(user, id, status, timeout = 45_000) {
  return poll(async () => ((await ticketOf(user, id))?.status === status ? true : false), { timeout });
}
export async function notifications(user, params = '') { return (await api(user, 'GET', '/notifications?limit=100' + params)).data?.data ?? []; }
export async function unread(user) { return (await api(user, 'GET', '/notifications/unread-count')).data?.count ?? 0; }

export async function loginForm(page, user, password) {
  await page.goto(cfg.base);
  await page.getByRole('button', { name: 'Đăng nhập hệ thống (SSO)', exact: true }).click();
  await page.locator('#username').fill(user);
  await page.locator('#password').fill(password);
  await page.locator('#kc-login').click();
}
export async function stateFile(browser, user) {
  const file = resolve(STATES, user + '.json');
  const fresh = await stat(file).then(s => Date.now() - s.mtimeMs < 9 * 60_000).catch(() => false);
  if (fresh) return file;
  await mkdir(STATES, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await loginForm(page, user, cfg.password);
  await expect(page.getByRole('button', { name: /Đăng xuất/ })).toBeVisible({ timeout: 30_000 });
  await ctx.storageState({ path: file });
  await ctx.close();
  return file;
}

const card = (id, title, notes, status) => `<html><body style="font-family:Segoe UI,Arial;margin:0;background:#f4f6f8"><div style="max-width:980px;margin:24px auto;background:#fff;border:1px solid #cfd6dd;border-radius:8px">
<div style="padding:14px 20px;background:${status === 'failed' ? '#b42318' : '#0b6b3a'};color:#fff;font-size:18px;font-weight:600">${id} — ${status === 'failed' ? 'LỖI' : 'ĐẠT'}</div>
<div style="padding:16px 20px;font-size:15px"><b>${title}</b><ul style="line-height:1.6">${notes.map(n => `<li>${n.replace(/</g, '&lt;')}</li>`).join('') || '<li>(không có ghi chú)</li>'}</ul></div></div></body></html>`;

export const test = base.extend({
  e: async ({ browser }, use, info) => {
    const id = (info.title.match(/^([A-Z0-9]+-\d+[a-z]?)/) ?? [])[1] ?? 'X-00';
    const notes = []; const pages = []; const contexts = [];
    const e = {
      id, notes,
      note: m => { notes.push(String(m)); },
      /** Mở trang đã đăng nhập bằng tài khoản `user` (mặc định viewport desktop). */
      async as(user, path = '/', opts = {}) {
        const ctx = await browser.newContext({ storageState: await stateFile(browser, user), viewport: opts.viewport ?? { width: 1440, height: 900 }, serviceWorkers: 'block' });
        contexts.push(ctx);
        const page = await ctx.newPage();
        const errors = []; page.on('pageerror', x => errors.push(x.message)); page.errors = errors;
        page.on('dialog', d => d.accept());
        pages.push(page);
        await page.goto(cfg.base + path);
        await ready(page);
        return page;
      },
      anon: async (path = '/') => {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' }); contexts.push(ctx);
        const page = await ctx.newPage(); pages.push(page); await page.goto(cfg.base + path); await ready(page); return page;
      },
      track: page => { pages.push(page); return page; },
    };
    await use(e);
    await mkdir(SHOTS, { recursive: true });
    const file = resolve(SHOTS, id + '.png');
    const status = info.status === 'passed' || info.status === 'skipped' ? 'passed' : 'failed';
    try {
      const live = [...pages].reverse().find(p => !p.isClosed());
      if (live) await live.screenshot({ path: file, fullPage: false });
      else {
        const ctx = await browser.newContext({ viewport: { width: 1000, height: 560 } });
        const p = await ctx.newPage(); await p.setContent(card(id, info.title.replace(/^[A-Z0-9]+-\d+[a-z]?:?\s*/, ''), notes, status)); await p.screenshot({ path: file }); await ctx.close();
      }
      await info.attach('evidence', { path: file, contentType: 'image/png' });
    } catch { /* ảnh là bằng chứng bổ sung, không làm hỏng kết quả */ }
    if (notes.length) await info.attach('notes', { body: notes.join('\n'), contentType: 'text/plain' });
    for (const c of contexts) await c.close().catch(() => {});
  },
});

export const claim = (user, id) => api(user, 'POST', `/tickets/${id}/claim`, {});
export const setStatus = (user, id, to, extra = {}) => api(user, 'PATCH', `/tickets/${id}/status`, { to, ...extra });
export const NOTE = 'Ghi chú kiểm thử tự động theo kế hoạch E2E.';
/** Tạo phiếu theo nhóm xử lý và chờ tự định tuyến tới `assigned`. */
export async function assignedTicket(owner, code, title, extra = {}) {
  const t = await makeTicket(owner, code, title, extra);
  if (!(await waitStatus(owner, t.id, 'assigned', 60_000))) throw new Error(`Phiếu ${t.id} chưa tới assigned`);
  return t;
}
export const AGENT_OF = { vpn: 'e2e.net.1', hardware: 'e2e.sup.1', software: 'e2e.sup.1', 'system-error': 'e2e.sup.1', account: 'e2e.idt.1', access: 'e2e.idt.1' };
/** Đưa phiếu `assigned` sang `in_progress` / `resolved` bằng API (tiền điều kiện cho ca giao diện). */
export async function progress(agent, id) { const r = await setStatus(agent, id, 'in_progress'); if (r.status !== 200) throw new Error('in_progress ' + r.status + JSON.stringify(r.data)); return r.data; }
export async function resolveTicket(agent, id) { const r = await setStatus(agent, id, 'resolved', { resolution_note: 'Đã khắc phục sự cố theo kiểm thử E2E.' }); if (r.status !== 200) throw new Error('resolved ' + r.status + JSON.stringify(r.data)); return r.data; }

/** Thao tác chuyển trạng thái trên giao diện chi tiết phiếu. */
export async function uiTransition(page, edgeButton, { note, resolution, confirm }) {
  await page.getByRole('button', { name: edgeButton, exact: true }).click();
  if (resolution !== undefined) await page.locator('#transition-resolution-note').fill(resolution);
  if (note !== undefined) await page.locator('#transition-note').fill(note);
  await page.getByRole('button', { name: confirm, exact: true }).click();
}
import { spawnSync } from 'node:child_process';
/** Chạy SQL trên PostgreSQL của stack thử (chỉ dùng để dựng tiền điều kiện cho dữ liệu [E2E]). */
export function psql(sql) {
  const r = spawnSync('docker', ['exec', '-i', process.env.E2E_PG_CONTAINER || 'dxdesk-sec-review-postgres-1', 'sh', '-c', 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -At'], { input: sql, encoding: 'utf8' });
  return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

/** SQL bỏ qua trigger (chỉ để dựng tiền điều kiện cho dữ liệu [E2E], ví dụ dịch mốc SLA). */
export const psqlBypass = sql => psql('SET session_replication_role = replica;\n' + sql);
import { readFileSync } from 'node:fs';
/** Token dịch vụ tự động hóa (client_credentials) từ .env cục bộ; bí mật không bao giờ được ghi ra log. */
export async function serviceToken() {
  const env = Object.fromEntries(readFileSync(resolve(ROOT, '.env'), 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^["']|["']$/g, '')]));
  const r = await fetch(`${cfg.kc}/realms/${cfg.realm}/protocol/openid-connect/token`, { method: 'POST',
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: env.AUTOMATION_CLIENT_ID || 'dxdesk-automation', client_secret: env.AUTOMATION_CLIENT_SECRET }) });
  return r.status === 200 ? (await r.json()).access_token : null;
}
export async function systemApi(method, path, body) {
  const token = await serviceToken(); if (!token) return { status: 0, data: null };
  const r = await fetch(cfg.base + '/api/system' + path, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => null) };
}

/** Gọi PostgREST qua cổng (đường /rest), dùng cho ứng dụng thiết bị. */
export async function rest(user, method, path, body) {
  const token = await tokenFor(user);
  const r = await fetch(cfg.base + '/rest' + path, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Accept: 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => null) };
}
export const deviceTransition = (user, id, to, note) => rest(user, 'POST', '/rpc/transition_device_request', { p_id: id, p_to: to, ...(note ? { p_note: note } : {}) });
export async function makeDevice(user, type = 'laptop', reason, quantity = 1) {
  const r = await api(user, 'POST', '/device-requests', { device_type: type, reason: `${PRE} ${reason} ${Date.now() % 1e8}`, quantity });
  if (r.status !== 201) throw new Error('Tạo đề nghị thiết bị lỗi ' + r.status + JSON.stringify(r.data));
  return r.data;
}

function dotenv() { return Object.fromEntries(readFileSync(resolve(ROOT, '.env'), 'utf8').split(/\r?\n/).filter(l => /^[A-Z0-9_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^["']|["']$/g, '')])); }
export const envValue = name => dotenv()[name];
/** Đọc tin gần đây trong các kênh Mattermost mà bot nhìn thấy (không in token). */
export async function mattermostPosts(limit = 80) {
  const env = dotenv(); const base = `http://localhost:${env.MATTERMOST_PORT || 18065}`; const h = { Authorization: 'Bearer ' + env.MATTERMOST_BOT_TOKEN };
  const get = async p => { const r = await fetch(base + '/api/v4' + p, { headers: h }); return r.status === 200 ? r.json() : null; };
  const teams = await get('/users/me/teams'); if (!teams) return null;
  const posts = [];
  for (const t of teams) for (const c of (await get(`/users/me/teams/${t.id}/channels`)) ?? []) {
    const data = await get(`/channels/${c.id}/posts?per_page=${limit}`); if (!data) continue;
    for (const id of data.order) posts.push({ channel: c.name, message: data.posts[id].message, at: data.posts[id].create_at });
  }
  return posts;
}
export const dockerCtl = (verb, name) => spawnSync('docker', [verb, name], { encoding: 'utf8' });

import { createHmac, randomUUID } from 'node:crypto';
export const subjectOf = jwt => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url')).sub;
export const assistantProof = (owner, scope, body) => createHmac('sha256', envValue('ASSISTANT_ACTION_KEY')).update(JSON.stringify([owner, scope, body])).digest('hex');
export { randomUUID };

/** Mở thẻ "Bộ lọc" (mặc định đóng) trước khi thao tác với các ô lọc. */
export async function openFilters(page) {
  const toggle = page.getByRole('button', { name: /^Bộ lọc/ }).first();
  if ((await toggle.count()) && (await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}
