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
//
// #83 UI audit with synthetic API/auth fixtures (not stack acceptance): every web route and
// the device app in light and dark at desktop, phone and landscape-phone sizes. Measures text contrast (WCAG 2.1 AA), page
// level horizontal overflow, unnamed controls and page errors; saves screenshots.
// This does not replace keyboard, screen reader or real-browser review.
// Usage: node tools/testing/ui-audit.mjs [report-folder-name]
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const name = process.argv[2] ?? 'ui-audit';
if (!/^[a-z0-9-]+$/.test(name)) throw new Error('Report folder name: lowercase letters, digits, dashes');
const reportDir = resolve(root, '.local/reports', name);
await mkdir(reportDir, { recursive: true });

const me = '00000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002';
const now = Date.now(), iso = offset => new Date(now + offset * 3_600_000).toISOString();
const categories = [{ id: '10000000-0000-4000-8000-000000000001', code: 'vpn', name: 'Mạng và VPN', description: 'Kết nối từ xa.',
  requirement_fields: [{ key: 'client_version', label: 'Phiên bản client VPN', required: true, hint: 'Xem ở mục Giới thiệu.', placeholder: 'OpenVPN 4.2' }] }];
const statuses = ['new', 'assigned', 'in_progress', 'waiting_user', 'pending_approval', 'resolved', 'closed', 'cancelled'];
const priorities = ['low', 'normal', 'high', 'critical'];
const tickets = statuses.map((status, index) => ({
  id: `40000000-0000-4000-8000-00000000000${index + 1}`, requester_id: index % 2 ? other : me, category_id: categories[0].id,
  title: `Phiếu mẫu ${index + 1}: không kết nối được VPN từ nhà`, description: 'Dữ liệu giả lập để rà giao diện. Ứng dụng báo hết thời gian chờ.',
  priority: priorities[index % 4], status, assigned_to: index > 1 ? me : null, assigned_team_id: 't1', team_name: 'Network Team',
  requester_name: 'Nhân viên mẫu', assignee_name: index > 1 ? 'Kỹ thuật viên mẫu' : null, sla_due_at: iso(index % 3 === 0 ? -2 : 20),
  sla_breached: index % 3 === 0, sla_paused_ms: 0, waiting_since: status === 'waiting_user' ? iso(-1) : null, ticket_version: 2,
  created_at: iso(-30), updated_at: iso(-1), request_fields: { client_version: 'OpenVPN 4.2' },
  resolution_note: ['resolved', 'closed'].includes(status) ? 'Đã cập nhật cấu hình.' : null,
  resolved_at: ['resolved', 'closed'].includes(status) ? iso(-3) : null,
}));
const events = [
  { id: 'e1', ticket_id: tickets[2].id, event_type: 'created', actor_id: me, actor_name: 'Nhân viên mẫu', actor_type: 'user', payload: {}, created_at: iso(-30) },
  { id: 'e2', ticket_id: tickets[2].id, event_type: 'status_changed', actor_id: null, actor_type: 'system', payload: { from: 'assigned', to: 'in_progress', note: 'Bắt đầu kiểm tra.' }, created_at: iso(-2) },
];
const devices = ['pending', 'approved', 'preparing', 'handed_over', 'rejected'].map((status, index) => ({
  id: `50000000-0000-4000-8000-00000000000${index + 1}`, requester_id: index % 2 ? other : me, device_type: 'monitor', quantity: 1,
  reason: 'Cần màn hình để đọc tài liệu thiết kế.', status, created_at: iso(-40), department: 'phong-cntt',
}));
devices.push({ ...devices[0], id: '50000000-0000-4000-8000-000000000006', requester_id: other, requester_name: 'Nhân viên mẫu' });
const session = { id: '30000000-0000-4000-8000-000000000001', title: 'Lỗi VPN', created_at: iso(-2), updated_at: iso(-1) };
const turns = [{ id: '30000000-0000-4000-8000-000000000003', ordinal: '1', question: 'Tôi không kết nối được VPN', status: 'complete', created_at: iso(-2),
  answer: '**Thử các bước sau:**\n\n1. Kiểm tra mạng.\n2. Khởi động lại client.', metadata: { steps: ['Đã tìm bài Wiki'], sources: [{ title: 'Hướng dẫn VPN', url: 'http://localhost:18030/vi/vpn' }],
    proposal: { id: '30000000-0000-4000-8000-000000000002', label: 'Tạo phiếu hỗ trợ', status: 'pending', fields: { title: 'Lỗi VPN', description: 'Hết thời gian chờ.', category: 'vpn' }, expires_at: iso(1) } } }];

const analyticsSummary={id:'ui-sql',generated_at:iso(0),scope:'system',contains_synthetic:true,analysis_available:true,
 comparison:{latest_week:'2026-11-23',previous_week:'2026-11-16',latest_tickets:50,previous_tickets:40,change:10,change_percent:25},
 facts:[{id:'tickets.open',label:'Phiếu đang mở',value:50,unit:'phiếu'},
 {id:'volume.change_percent',label:'Thay đổi số phiếu giữa hai tuần hoàn chỉnh',value:25,unit:'%'},
 {id:'team.0.unclaimed',label:'Nhóm hỗ trợ thiết bị và mạng nội bộ: phiếu chờ nhận',value:12,unit:'phiếu'}]};
const analyticsAnalysis={snapshot:analyticsSummary,status:'complete',cached:false,generated_at:iso(0),analysis:{
 summary:{text:'Cần chú ý hàng chờ để tránh kéo dài thời gian tiếp nhận.',evidence_ids:['tickets.open','team.0.unclaimed']},
 trends:[{title:'Lưu lượng phiếu đang tăng',text:'Lượng phiếu tăng so với tuần hoàn chỉnh liền trước; cần theo dõi thêm trước khi kết luận nguyên nhân.',evidence_ids:['volume.change_percent']}],
 recommendations:[{title:'Ưu tiên tiếp nhận phiếu',text:'Rà lại phân công và năng lực trực của nhóm hỗ trợ, sau đó kiểm tra hàng chờ chưa có người nhận.',priority:'high',evidence_ids:['team.0.unclaimed']}]}};
function api(path) {
  if (path === '/api/analytics/summary') return analyticsSummary;
  if (path === '/api/analytics/analysis') return analyticsAnalysis;
  if (path === '/api/analytics/embed') return {url:'about:blank'};
  if (path === '/api/health') return { status: 'ok', service: 'dx-desk-api', version: '1.0.0' };
  if (path === '/api/me') return { id: me, username: 'manager.fixture', roles: ['Manager', 'Agent', 'Employee'], assistant_enabled: true };
  if (path === '/api/categories') return { data: categories };
  if (path.endsWith('/articles')) return { data: [{ id: 'a1', slug: 'vpn', title: 'Xử lý lỗi VPN', summary: 'Các bước kiểm tra cơ bản.', url: null }] };
  if (path === '/api/teams') return { data: [{ id: 't1', name: 'Network Team', active: true, members: [{ user_id: me, display_name: 'Kỹ thuật viên mẫu', active: true }] }] };
  if (path === '/api/assistant-sessions') return { data: [session], has_more: false };
  if (path === '/api/assistant-sessions/' + session.id) return { session, turns, has_more: false };
  if (path.endsWith('/attachments')) return { data: [{ id: 'f1', ticket_id: tickets[2].id, file_name: 'anh-loi.png', content_type: 'image/png', size_bytes: 2048, scan_status: 'clean', created_at: iso(-29) }] };
  if (path.endsWith('/events')) return { data: events };
  if (path.endsWith('/ai-suggestion')) return null;
  const ticket = tickets.find(row => path === '/api/tickets/' + row.id);
  if (ticket) return ticket;
  if (path === '/api/tickets') return { data: tickets, limit: 25, offset: 0, total: tickets.length };
  if (path === '/api/requests' || path === '/api/my-requests') {
    const mine = row => path !== '/api/my-requests' || row.requester_id === me;
    const data = [
      ...tickets.filter(mine).map(row => ({ ...row, kind: 'ticket', category_name: categories[0].name, device_type: null, quantity: null })),
      ...devices.filter(mine).map(row => ({ ...row, kind: 'device', title: null, priority: null, category_name: null, updated_at: row.created_at })),
    ].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
    return { data, limit: 25, offset: 0, total: data.length };
  }
  if (path === '/api/device-requests/approvals') {
    const data = devices.filter(row => row.status === 'pending' && row.department === 'phong-cntt' && row.requester_id !== me);
    return { data, limit: 25, offset: 0, total: data.length };
  }
  if (path === '/api/device-requests') return { data: devices, limit: 25, offset: 0, total: devices.length };
  return null;
}

const routes = [
  ['home', '/'], ['tickets', '/tickets'], ['ticket-detail', '/tickets/' + tickets[2].id], ['ticket-waiting', '/tickets/' + tickets[3].id],
  ['ticket-new', '/tickets/new'], ['work-queue', '/work-queue'], ['approvals', '/approvals'], ['assistant', '/tro-ly?chat=' + session.id],
  ['devices', '/device-requests'], ['data', '/du-lieu'], ['analytics', '/bao-cao'], ['not-found', '/khong-ton-tai'],
];
const sizes = [['desktop', 1440, 1000], ['phone', 375, 812], ['landscape', 812, 375]];

async function freePort() {
  const probe = createServer();
  await new Promise(r => probe.listen(0, '127.0.0.1', r));
  const { port } = probe.address();
  await new Promise(r => probe.close(r));
  return port;
}
const servers = [];
async function serve(app, base = '/') {
  const port = await freePort(), origin = `http://127.0.0.1:${port}`;
  const directory = resolve(root, 'apps', app);
  servers.push(spawn(process.execPath, [resolve(directory, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: directory, windowsHide: true, stdio: 'ignore' }));
  for (let n = 0; ; n++) {
    try { if ((await fetch(origin + base)).ok) return origin; } catch { /* starting */ }
    if (n > 100) throw new Error(`Vite did not start for ${app}`);
    await new Promise(r => setTimeout(r, 200));
  }
}

// Runs in the page. Text over images/gradients cannot be measured and is reported separately.
function inspect() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const rgba = color => {
    context.clearRect(0, 0, 1, 1); context.fillStyle = '#000'; context.fillStyle = color; context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255];
  };
  const over = (top, bottom) => [0, 1, 2].map(i => top[i] * top[3] + bottom[i] * (1 - top[3])).concat(1);
  const luminance = ([r, g, b]) => {
    const [x, y, z] = [r, g, b].map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * x + 0.7152 * y + 0.0722 * z;
  };
  const failures = [], unmeasured = [];
  for (const element of document.querySelectorAll('body *')) {
    const text = [...element.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
    if (!text || element.closest('[aria-hidden="true"], :disabled, [aria-disabled="true"], option, svg, .sr-only')) continue;
    const box = element.getBoundingClientRect();
    if (box.width <= 1 || box.height <= 1) continue;
    const layers = []; let opacity = 1, image = false, hidden = false;
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.visibility === 'hidden' || style.display === 'none') hidden = true;
      opacity *= Number(style.opacity);
      if (style.backgroundImage !== 'none') image = true;
      const background = rgba(style.backgroundColor);
      if (background[3] > 0) { layers.push(background); if (background[3] === 1) break; }
    }
    if (hidden || opacity === 0) continue;
    if (image) { unmeasured.push(text.slice(0, 60)); continue; }
    let background = [255, 255, 255, 1];
    for (const layer of layers.reverse()) background = over(layer, background);
    const style = getComputedStyle(element);
    const foreground = rgba(style.color);
    foreground[3] *= opacity;
    const [light, dark] = [luminance(over(foreground, background)), luminance(background)].sort((a, b) => b - a);
    const ratio = (light + 0.05) / (dark + 0.05);
    const size = parseFloat(style.fontSize), large = size >= 24 || size >= 18.66 && Number(style.fontWeight) >= 700;
    if (ratio < (large ? 3 : 4.5) - 0.005) failures.push({ text: text.slice(0, 60), ratio: Math.round(ratio * 100) / 100, size,
      classes: String(element.getAttribute('class') ?? '').slice(0, 160) });
  }
  const unnamed = [...document.querySelectorAll('button, a[href]')].filter(el => el.getClientRects().length &&
    !(el.textContent.trim() || el.getAttribute('aria-label')?.trim() || el.getAttribute('aria-labelledby') || el.getAttribute('title')?.trim() ||
      el.querySelector('img[alt]:not([alt=""])'))).map(el => el.outerHTML.slice(0, 160));
  return { failures, unnamed, unmeasured, overflow: document.documentElement.scrollWidth - innerWidth };
}

let browser;
const results = [];
try {
  const origin = await serve('web'), deviceOrigin = await serve('device-request', '/thiet-bi/');
  browser = await chromium.launch({ headless: true });
  for (const mode of ['light', 'dark']) {
    for (const [size, width, height] of sizes) {
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', colorScheme: mode });
      await context.addInitScript(value => localStorage.setItem('dx-desk-theme', JSON.stringify({ mode: value })), mode);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      await page.route('**/src/services/keycloak.ts*', route => route.fulfill({ contentType: 'text/javascript', body: `
        export const initKeycloak = async () => true; export const isIdentityServerOffline = () => false;
        export const getAccessToken = () => 'ui-fixture'; export const ensureFreshToken = async () => true;
        export const onSessionLost = () => () => {}; export const expireSession = () => {};
        export const login = async () => {}; export const logout = async () => {};
        export const changePassword = async () => {};
        export const parseTokenRoles = () => ['Manager','Agent','Employee'];
        export const getParsedUsername = () => 'manager.fixture'; export const getParsedSubject = () => '${me}';` }));
      await page.route(url => url.origin === origin && url.pathname.startsWith('/api/'), route => {
        const json = api(new URL(route.request().url()).pathname);
        return json === null ? route.fulfill({ status: 204 }) : route.fulfill({ json });
      });
      for (const [label, path] of routes) {
        await page.goto(origin + path);
        await page.waitForLoadState('networkidle');
        await page.getByRole('heading').first().waitFor({ timeout: 15000 });
        if (label === 'analytics') {
          await page.getByRole('button',{name:'Phân tích số liệu'}).click();
          await page.getByRole('heading',{name:'Nhận định tổng quan'}).waitFor();
          await page.getByText('Số liệu làm căn cứ',{exact:true}).click();
        }
        await page.evaluate(([dark]) => document.documentElement.classList.toggle('dark', dark), [mode === 'dark']);
        await page.waitForTimeout(150);
        await page.screenshot({ path: resolve(reportDir, `${label}-${mode}-${size}.png`), fullPage: true });
        results.push({ route: label, mode, size, ...(await page.evaluate(inspect)), errors: errors.splice(0) });
      }
      // Application 2 (/thiet-bi/) talks to PostgREST directly.
      await page.unrouteAll();
      await page.route('**/*', route => new URL(route.request().url()).origin === deviceOrigin ? route.continue() : route.abort());
      await page.route('**/src/keycloak.ts*', route => route.fulfill({ contentType: 'text/javascript', body: `
        export const keycloak = {}; export const initKeycloak = async () => true;
        export const currentUser = () => ({ id: '${me}', name: 'manager.fixture', department: 'phong-cntt', roles: ['Manager','Agent','Employee'] });
        export const accessToken = async () => 'ui-fixture'; export const logout = async () => {};` }));
      await page.route(url => url.origin === deviceOrigin && url.pathname.startsWith('/rest/'), route => {
        const url = new URL(route.request().url());
        const requester = url.searchParams.get('requester_id') ?? '';
        const rows = url.pathname === '/rest/device_requests'
          ? devices.filter(row => requester.startsWith('neq.') ? row.requester_id !== me : row.requester_id === me) : [];
        return route.fulfill({ json: rows });
      });
      await page.goto(deviceOrigin + '/thiet-bi/');
      await page.waitForLoadState('networkidle');
      await page.getByRole('heading').first().waitFor({ timeout: 15000 });
      await page.waitForTimeout(150);
      await page.screenshot({ path: resolve(reportDir, `device-app-${mode}-${size}.png`), fullPage: true });
      results.push({ route: 'device-app', mode, size, ...(await page.evaluate(inspect)), errors: errors.splice(0) });
      await context.close();
    }
  }
} finally {
  await browser?.close();
  for (const server of servers) server.kill();
}
const total = key => results.reduce((sum, row) => sum + (key === 'overflow' ? Number(row.overflow > 0) : row[key].length), 0);
const summary = { pages: results.length, contrastFailures: total('failures'), unnamedControls: total('unnamed'),
  pagesWithHorizontalOverflow: total('overflow'), pageErrors: total('errors'), unmeasuredText: total('unmeasured') };
await writeFile(resolve(reportDir, 'audit.json'), JSON.stringify({ summary, results }, null, 2) + '\n');
console.log(JSON.stringify(summary));
const distinct = new Map();
for (const row of results) for (const failure of row.failures) {
  const key = `${row.mode} ${failure.ratio} "${failure.text}" [${failure.classes}]`;
  distinct.set(key, [...(distinct.get(key) ?? []), `${row.route}/${row.size}`]);
}
console.log([...distinct].slice(0, 40).map(([key, where]) => `${key} @ ${where[0]} (x${where.length})`).join('\n'));
for (const row of results) {
  if (row.overflow > 0) console.log(`OVERFLOW ${row.route} ${row.mode} ${row.size} +${row.overflow}px`);
  for (const item of row.unnamed) console.log(`UNNAMED ${row.route} ${row.size}: ${item}`);
  for (const item of row.errors) console.log(`ERROR ${row.route}: ${item}`);
}
// Exit code reflects the automated criteria only.
if (summary.contrastFailures || summary.unnamedControls || summary.pagesWithHorizontalOverflow || summary.pageErrors) process.exitCode = 1;
