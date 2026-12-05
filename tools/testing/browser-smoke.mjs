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
// UI acceptance with explicit HTTP/auth fixtures. This is NOT Keycloak/stack acceptance.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { createServer as createHttpServer } from 'node:http';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const reportDir = resolve(root, '.local/reports');
await mkdir(reportDir, { recursive: true });
const probe = createServer();
await new Promise(r => probe.listen(0, '127.0.0.1', r));
const port = probe.address().port;
await new Promise(r => probe.close(r));
const origin = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, [resolve(root, 'apps/web/node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  cwd: resolve(root, 'apps/web'), windowsHide: true, stdio: 'ignore',
});
const report = { started_at: new Date().toISOString(), mode: 'browser UI with explicit fixtures; no real SSO', checks: [], passed: false };
let browser;
async function check(name, operation) {
  try { await operation(); report.checks.push({ name, passed: true }); console.log(`PASS ${name}`); }
  catch (error) { report.checks.push({ name, passed: false, error: error.message }); throw error; }
}
try {
  for (let n = 0; ; n++) {
    try { if ((await fetch(origin)).ok) break; } catch { /* server starting */ }
    if (n > 50) throw new Error('Vite did not start');
    await new Promise(r => setTimeout(r, 200));
  }
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  // All non-Vite traffic is denied unless an explicit API/auth fixture handles it.
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('http://localhost:8080/**', route => route.abort());
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { message: 'Offline fixture' } }));
  await check('Desktop offline: honest status, disabled login, no horizontal overflow', async () => {
    await page.goto(origin);
    await page.getByText('Dịch vụ đăng nhập đang tạm thời gián đoạn.').waitFor();
    // Token thiết kế phải thực sự nạp (một @import đặt sai chỗ bị bỏ qua lặng lẽ, jsdom không phát hiện được).
    const theme = await page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      return { primary: root.getPropertyValue('--color-primary').trim(), font: root.fontFamily };
    });
    assert.equal(theme.primary, '#1d4ed8', 'thiếu token --color-primary: tokens.css chưa được nạp');
    assert.match(theme.font, /Be Vietnam Pro/, 'phông chữ chính phải là Be Vietnam Pro');
    assert.equal(await page.getByRole('button', { name: 'Đăng nhập hệ thống (SSO)', exact: true }).isDisabled(), true);
    // Trạng thái máy chủ chỉ còn ở thanh đầu trang (Trang chủ không lặp lại widget sức khỏe dịch vụ).
    await page.getByRole('banner').getByText('Mất kết nối', { exact: true }).waitFor();
    assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1, 'màn hình chưa đăng nhập có đúng một h1');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: resolve(reportDir, 'web-desktop-offline.png'), fullPage: true });
  });
  await check('Module config without headers times out and public routes remain usable', async () => {
    await page.route('**/config/modules.json', () => {});
    try {
      await page.goto(origin);
      await page.getByRole('navigation', { name: 'Điều hướng chính' }).waitFor({ timeout: 12000 });
      assert.equal(await page.getByText('Đang tải cấu hình module...').count(), 0);
      // The public catalogue no longer has a sidebar item after the navigation
      // consolidation. Exercise its public route while module config is stalled.
      await page.goto(origin+'/du-lieu');
      await page.getByRole('heading', { name: 'Danh mục dữ liệu DX-Desk' }).waitFor();
      await page.screenshot({ path: resolve(reportDir, 'web-config-header-timeout.png'), fullPage: true });
    } finally {
      await page.unroute('**/config/modules.json');
    }
  });
  await check('Module config HTTP 200 with an unfinished body also times out', async () => {
    const stalledBody = createHttpServer((request, response) => {
      response.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      response.write('{"enabled":');
      request.on('error', () => {});
    });
    await new Promise(resolve => stalledBody.listen(0, '127.0.0.1', resolve));
    await page.route('**/config/modules.json', route => route.continue({
      url: `http://127.0.0.1:${stalledBody.address().port}/config/modules.json`,
    }));
    try {
      await page.goto(origin);
      await page.getByRole('navigation', { name: 'Điều hướng chính' }).waitFor({ timeout: 12000 });
      assert.equal(await page.getByText('Đang tải cấu hình module...').count(), 0);
      await page.screenshot({ path: resolve(reportDir, 'web-config-body-timeout.png'), fullPage: true });
    } finally {
      await page.unroute('**/config/modules.json');
      stalledBody.closeAllConnections();
      await new Promise(resolve => stalledBody.close(resolve));
    }
  });
  await page.goto(origin);
  await page.getByRole('navigation', { name: 'Điều hướng chính' }).waitFor();
  await check('Mobile menu: open, Escape closes and restores focus', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    const trigger = page.getByRole('button', { name: 'Mở menu điều hướng' });
    await trigger.click();
    await page.getByRole('dialog', { name: 'Menu điều hướng' }).waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    assert.equal(await trigger.evaluate(el => el === document.activeElement), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: resolve(reportDir, 'web-mobile-offline.png'), fullPage: true });
    await trigger.click();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await page.setViewportSize({ width: 390, height: 844 });
  });
  await check('W5-07: guest opens public catalog and inspects JSON-LD on mobile', async () => {
    await page.goto(origin + '/du-lieu');
    await page.getByRole('heading', { name: 'Danh mục dữ liệu DX-Desk' }).waitFor();
    const catalog = await page.request.get(origin + '/ld/catalog');
    assert.match(catalog.headers()['content-type'], /^application\/ld\+json/);
    assert.equal((await catalog.json())['dcat:dataset'].length, 3);
    const download = await page.request.get(origin + '/data/synthetic/tickets.json');
    const sample = await download.json();
    assert.equal(sample.synthetic, true);
    assert.ok(sample.data.every(ticket => !Object.hasOwn(ticket, 'requester_id')));
    await page.getByRole('region', { name: 'Dịch vụ', exact: true }).getByRole('button', { name: 'Kết nối VPN' }).click();
    const resource = page.getByRole('region', { name: 'JSON-LD Kết nối VPN' });
    await resource.getByText(/"schema:identifier": "vpn"/).waitFor();
    assert.equal(await resource.getByRole('textbox', { name: 'URI tài nguyên' }).inputValue(), origin + '/ld/services/vpn');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: resolve(reportDir, 'web-mobile-data-catalog.png'), fullPage: true });
  });

  // Replace only the development module at the browser boundary; no fixture ships in the app.
  await page.route('**/src/services/keycloak.ts*', route => route.fulfill({ contentType: 'text/javascript', body: `
    let token = 'browser-fixture'; const listeners = new Set();
    export const initKeycloak = async () => true;
    export const isIdentityServerOffline = () => false;
    export const getAccessToken = () => token;
    export const ensureFreshToken = async () => !!token;
    export const onSessionLost = f => { listeners.add(f); return () => listeners.delete(f); };
    export const expireSession = () => { token = null; listeners.forEach(f => f()); };
    export const login = async () => {};
    export const logout = async () => expireSession();
    export const parseTokenRoles = () => ['Employee'];
    export const getParsedUsername = () => 'employee.fixture';
    export const getParsedSubject = () => '00000000-0000-4000-8000-000000000001';
  ` }));
  await page.unroute('**/api/**');
  // requirement_fields khớp với danh mục 'vpn' trong db/migrations/003_ticket_workflow.sql.
  const category = {
    id: '10000000-0000-4000-8000-000000000001', code: 'vpn', name: 'Mạng và VPN',
    requirement_fields: [
      { key: 'client_version', label: 'Phiên bản client VPN', required: true },
      { key: 'error_message', label: 'Dòng lỗi hiển thị', required: true },
      { key: 'device_os', label: 'Hệ điều hành', required: false },
    ],
  };
  const categories = [category];
  const tickets = [], devices = [], writes = [];
  let rejectSession = false;
  await page.route('**/api/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    let json, status = 200;
    if (rejectSession && path !== '/api/health') { status = 401; json = { message: 'Expired fixture' }; }
    else if (path === '/api/health') json = { status: 'ok', service: 'dx-desk-api', version: '0.5.0' };
    else if (path === '/api/me') json = { id: '00000000-0000-4000-8000-000000000001', username: 'employee.fixture', roles: ['Employee'], assistant_enabled: true };
    else if (path === '/api/categories') json = { data: categories };
    else if (request.method() === 'POST') {
      const body = request.postDataJSON(); writes.push({ path, body }); status = 201;
      json = { ...body, id: `00000000-0000-4000-8000-00000000000${writes.length + 1}`, requester_id: '00000000-0000-4000-8000-000000000001', assigned_to: null,
        status: path === '/api/tickets' ? 'new' : 'pending', created_at: '2026-10-21T02:00:00Z', updated_at: '2026-10-21T02:00:00Z' };
      (path === '/api/tickets' ? tickets : devices).push(json);
    } else if (path.endsWith('/attachments')) json = { data: [] };
    else if (path.endsWith('/events')) json = { data: [{ id: 'event-fixture', ticket_id: tickets[0].id, event_type: 'created', actor_id: tickets[0].requester_id, payload: {}, created_at: tickets[0].created_at }] };
    else if (path.startsWith('/api/tickets/')) json = tickets.find(row => path.endsWith(row.id));
    else json = { data: path === '/api/tickets' ? tickets : devices, limit: 25, offset: 0 };
    await route.fulfill({ status, json: json ?? {} });
  });
  await check('Runtime modules hide disabled device routes and restore them after reload', async () => {
    await page.route('**/config/modules.json', route => route.fulfill({ json: { enabled: ['core', 'desk', 'data'] } }));
    try {
      await page.goto(origin + '/device-requests');
      await page.getByRole('heading', { level: 1, name: 'Không tìm thấy trang yêu cầu' }).waitFor();
      assert.equal(await page.getByRole('link', { name: 'Yêu cầu cấp thiết bị', exact: true }).count(), 0);
      assert.equal(await page.getByRole('link', { name: 'Xin cấp thiết bị (ứng dụng 2)', exact: true }).count(), 0);
      await page.screenshot({ path: resolve(reportDir, 'web-module-devices-disabled.png'), fullPage: true });
    } finally {
      await page.unroute('**/config/modules.json');
    }
    await page.goto(origin + '/device-requests');
    await page.getByRole('button', { name: 'Gửi yêu cầu mới', exact: true }).waitFor();
  });
  await check('Enterprise category and required asset field appear from runtime API data without rebuilding', async () => {
    const peripheral = { id: '10000000-0000-4000-8000-000000000099', code: 'peripheral', name: 'Cấp thiết bị ngoại vi',
      requirement_fields: [{ key: 'asset_code', label: 'Mã tài sản', required: true }] };
    categories.push(peripheral);
    try {
      await page.goto(origin + '/tickets/new');
      await page.getByRole('combobox', { name: 'Danh mục sự cố' }).selectOption(peripheral.id);
      await page.getByLabel(/Tiêu đề/).fill('Cấp bàn phím cho máy văn phòng');
      await page.getByLabel(/Mô tả/).fill('Bàn phím cần được thay thế cho máy thử nghiệm.');
      // Nút Gửi luôn bấm được; bấm khi thiếu trường thì hiện tóm tắt lỗi thay vì gửi.
      await page.getByRole('button', { name: /Gửi phiếu/ }).click();
      const summary = page.locator('#missing-fields-summary');
      await summary.getByRole('link', { name: 'Mã tài sản' }).waitFor();
      assert.equal(writes.length, 0);
      const fields = page.getByRole('group', { name: 'Thông tin bổ sung theo danh mục' });
      await fields.getByLabel(/Mã tài sản/).fill('PC-TEST-01');
      await summary.waitFor({ state: 'detached' });
      assert.equal(writes.length, 0);
      await page.screenshot({ path: resolve(reportDir, 'web-enterprise-category.png'), fullPage: true });
    } finally {
      categories.pop();
      await page.evaluate(() => localStorage.clear());
    }
  });
  await check('Employee ticket form: Poka-yoke theo danh mục, no Critical, exact create payload', async () => {
    await page.goto(origin + '/tickets/new');
    await page.getByRole('combobox', { name: 'Danh mục sự cố' }).selectOption(category.id);
    const submit = page.getByRole('button', { name: /Gửi phiếu/ });
    // Trường động theo danh mục phải nằm trong fieldset có legend (nhóm có tên cho trình đọc màn hình).
    const categoryFields = page.getByRole('group', { name: 'Thông tin bổ sung theo danh mục' });
    await categoryFields.waitFor();
    assert.equal(await page.getByRole('button', { name: /Khẩn cấp/ }).isDisabled(), true);
    // Không khóa nút Gửi (aria-disabled che lỗi với người dùng bàn phím); tóm tắt lỗi chỉ hiện sau lần bấm đầu.
    assert.equal(await submit.isEnabled(), true);
    assert.equal(await submit.getAttribute('aria-disabled'), null);
    const summary = page.locator('#missing-fields-summary');
    assert.equal(await summary.count(), 0, 'chưa bấm Gửi thì chưa hiện tóm tắt lỗi');
    await page.getByLabel(/Tiêu đề/).fill('VPN');
    await submit.click();
    await summary.waitFor();
    assert.equal(await summary.getAttribute('role'), 'alert');
    assert.equal(await summary.evaluate(el => el === document.activeElement), true, 'tóm tắt lỗi nhận tiêu điểm');
    await page.getByText(/Tiêu đề.*quá ngắn/i).first().waitFor();
    assert.equal(writes.length, 0);
    await page.getByLabel(/Tiêu đề/).fill('Lỗi VPN tại phòng làm việc');
    await page.getByLabel(/Mô tả/).fill('VPN bị ngắt khi đăng nhập vào mạng nội bộ.');
    // Liên kết trong tóm tắt đưa tiêu điểm tới đúng ô còn thiếu của danh mục.
    await summary.getByRole('link', { name: /Phiên bản client VPN/ }).click();
    assert.equal(await categoryFields.getByLabel(/Phiên bản client VPN/).evaluate(el => el === document.activeElement), true);
    await page.keyboard.type('OpenVPN 4.2');
    await categoryFields.getByLabel(/Dòng lỗi hiển thị/).fill('Kết nối bị ngắt sau 30 giây');
    await summary.waitFor({ state: 'detached' });
    await page.screenshot({ path: resolve(reportDir, 'web-mobile-ticket-form.png'), fullPage: true });
    await submit.click();
    await page.getByText(/Tạo phiếu.*thành công|gửi phiếu.*thành công/i).first().waitFor();
    assert.deepEqual(Object.keys(writes[0].body).sort(), ['category_id', 'description', 'fields', 'priority', 'title']);
    assert.deepEqual(writes[0].body.fields, {
      client_version: 'OpenVPN 4.2', error_message: 'Kết nối bị ngắt sau 30 giây',
    }, 'chỉ gửi trường đã điền, trường tùy chọn bỏ trống không gửi');
    assert.equal(writes[0].body.title, 'Lỗi VPN tại phòng làm việc');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: resolve(reportDir, 'web-mobile-ticket-created.png'), fullPage: true });
  });
  await check('Ticket detail and event history render from HTTP response', async () => {
    await page.getByRole('link', { name: 'Xem chi tiết phiếu' }).click();
    await page.getByRole('heading', { name: tickets[0].title }).waitFor();
    // Trang chi tiết chủ đích lặp nhãn trạng thái: thẻ đầu phiếu và header của
    // panel "Thao tác" sticky, nên kiểm tra đúng một badge trong thẻ đầu phiếu.
    const ticketCard = page.locator('h1').locator('xpath=ancestor::header[1]');
    assert.equal(await ticketCard.getByText('Mới tạo', { exact: true }).count(), 1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: resolve(reportDir, 'web-mobile-ticket-detail.png'), fullPage: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({ path: resolve(reportDir, 'web-desktop-ticket.png'), fullPage: true });
  });
  await check('Device form submits only allowed fields', async () => {
    await page.getByRole('link', { name: 'Yêu cầu cấp thiết bị', exact: true }).click();
    await page.getByRole('button', { name: 'Gửi yêu cầu mới' }).click();
    // Radio sr-only nằm dưới thẻ chọn: bấm vào thẻ (label) như người dùng, rồi xác nhận radio đã chọn.
    const deviceTypes = page.getByRole('group', { name: /Loại thiết bị/ });
    await deviceTypes.getByText('Màn hình máy tính (Monitor)', { exact: true }).click();
    assert.equal(await deviceTypes.getByRole('radio', { name: /Màn hình máy tính/ }).isChecked(), true,
      'thẻ radio phải chọn được loại thiết bị monitor');
    await page.getByLabel(/Số lượng/).fill('2');
    await page.getByLabel(/Lý do đề xuất/).fill('Cần màn hình để đọc bản thiết kế và tài liệu.');
    await page.getByRole('button', { name: 'Gửi yêu cầu thiết bị' }).click();
    await page.getByText(/Đã gửi yêu cầu cấp thiết bị thành công/).waitFor();
    assert.deepEqual(Object.keys(writes[1].body).sort(), ['device_type', 'quantity', 'reason']);
    assert.equal(writes[1].body.device_type, 'monitor');
    assert.equal(writes[1].body.quantity, 2);
  });
  await check('#85: terminal tickets hide uploads, retain safe downloads; resolved permits upload', async () => {
    const ticket = { ...tickets[0] };
    const attachment = { id: '20000000-0000-4000-8000-000000000001', ticket_id: ticket.id,
      file_name: 'synthetic.txt', content_type: 'text/plain', size_bytes: 9, scan_status: 'clean', created_at: ticket.created_at };
    let uploads = 0, downloads = 0;
    const pattern = '**/api/**';
    const handler = async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === `/api/tickets/${ticket.id}`) return route.fulfill({ json: ticket });
      if (path === `/api/tickets/${ticket.id}/attachments`) {
        if (route.request().method() === 'POST') {
          uploads++;
          assert.equal(ticket.status, 'resolved');
          assert.equal(route.request().postDataJSON().file_name, 'resolved.txt');
          return route.fulfill({ status: 201, json: attachment });
        }
        return route.fulfill({ json: { data: [attachment] } });
      }
      if (path === `/api/attachments/${attachment.id}/download-url`) {
        downloads++;
        return route.fulfill({ json: { url: origin + '/fixture-download' } });
      }
      return route.fallback();
    };
    await page.route(pattern, handler);
    await page.route('**/fixture-download', route => route.fulfill({ contentType: 'text/plain', headers: { 'Content-Disposition': 'attachment; filename="synthetic.txt"' }, body: 'synthetic' }));
    try {
      for (const status of ['closed', 'cancelled']) {
        ticket.status = status;
        await page.goto(origin + '/tickets/' + ticket.id);
        await page.getByText('Phiếu đã đóng hoặc đã hủy, không thể bổ sung tệp đính kèm. Bạn vẫn có thể tải xuống các tệp an toàn đã có.').waitFor();
        assert.equal(await page.locator('#attachment-upload').count(), 0);
        assert.equal(await page.getByText('Bổ sung tệp', { exact: true }).count(), 0);
        const download = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Tải xuống synthetic.txt' }).click();
        assert.equal((await download).suggestedFilename(), 'synthetic.txt');
        await page.screenshot({ path: resolve(reportDir, `web-85-${status}.png`), fullPage: true });
      }
      assert.equal(uploads, 0);
      assert.equal(downloads, 2);
      ticket.status = 'resolved';
      await page.goto(origin + '/tickets/' + ticket.id);
      await page.locator('#attachment-upload').setInputFiles({ name: 'resolved.txt', mimeType: 'text/plain', buffer: Buffer.from('synthetic') });
      await page.getByRole('button', { name: 'Tải tệp lên phiếu này' }).click();
      await page.getByText('Đã tải lên resolved.txt.', { exact: true }).waitFor({ state: 'attached' });
      assert.equal(uploads, 1);
      await page.screenshot({ path: resolve(reportDir, 'web-85-resolved.png'), fullPage: true });
    } finally {
      await page.unroute(pattern, handler);
      await page.unroute('**/fixture-download');
    }
  });
  await check('#84: cancellation reason validates before sending one trimmed payload', async () => {
    const ticket = { ...tickets[0], status: 'new', ticket_version: 7 };
    const changes = [];
    const handler = async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === `/api/tickets/${ticket.id}`) return route.fulfill({ json: ticket });
      if (path === `/api/tickets/${ticket.id}/status`) {
        const body = route.request().postDataJSON(); changes.push(body);
        ticket.status = body.to;
        return route.fulfill({ json: ticket });
      }
      return route.fallback();
    };
    await page.route('**/api/**', handler);
    try {
      await page.goto(origin + '/tickets/' + ticket.id);
      await page.getByRole('button', { name: 'Hủy phiếu', exact: true }).click();
      const note = page.getByLabel(/Lý do hủy/);
      for (const invalid of ['', '    ', 'abcd']) {
        await note.fill(invalid);
        await page.getByRole('button', { name: 'Hủy phiếu này', exact: true }).click();
        await page.getByText('Lý do hủy cần ít nhất 5 ký tự.', { exact: true }).waitFor();
        assert.equal(await note.getAttribute('aria-invalid'), 'true');
        assert.equal(await note.evaluate(el => el === document.activeElement), true);
        assert.equal(changes.length, 0);
      }
      await note.fill('  Sự cố đã tự hết sau khi khởi động lại  ');
      await page.getByRole('button', { name: 'Hủy phiếu này', exact: true }).click();
      await page.getByText('Phiếu đã đóng hoặc đã hủy, không thể bổ sung tệp đính kèm. Bạn vẫn có thể tải xuống các tệp an toàn đã có.').waitFor();
      assert.deepEqual(changes, [{ to: 'cancelled', expected_version: 7, note: 'Sự cố đã tự hết sau khi khởi động lại' }]);
      await page.screenshot({ path: resolve(reportDir, 'web-84-reason.png'), fullPage: true });
    } finally { await page.unroute('**/api/**', handler); }
  });
  await check('#79: lost confirm response reloads authoritative applied result without a second confirmation', async () => {
    const session = { id: '30000000-0000-4000-8000-000000000001', title: 'Synthetic confirm recovery',agent_mode:'confirm', created_at: tickets[0].created_at, updated_at: tickets[0].created_at };
    const proposal = { id: '30000000-0000-4000-8000-000000000002', label: 'Tạo phiếu hỗ trợ', tool: 'create_ticket', status: 'pending',
      fields: { title: 'Synthetic VPN fixture', description: 'Không gọi mô hình hoặc stack.', category: 'vpn' }, expires_at: new Date(Date.now() + 300000).toISOString() };
    const turn = { id: '30000000-0000-4000-8000-000000000003', ordinal: '1', question: 'Tạo phiếu VPN', answer: 'Đề xuất tạo phiếu.',
      status: 'complete', created_at: session.created_at, metadata: { steps: [], sources: [], proposal } };
    let confirmations = 0, readsAfterApply = 0;
    const handler = async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/assistant-sessions') return route.fulfill({ json: { data: [session], has_more: false } });
      if (path === '/api/assistant-sessions/' + session.id) {
        if (proposal.status === 'applied') readsAfterApply++;
        return route.fulfill({ json: { session, turns: [turn], has_more: false } });
      }
      if (path === '/api/assistant/confirm') {
        confirmations++;
        assert.deepEqual(route.request().postDataJSON(), { id: proposal.id, approve: true });
        proposal.status = 'applied';
        proposal.result = { id: proposal.id, ticket_id: tickets[0].id };
        return route.abort('connectionreset');
      }
      if (path.startsWith('/api/assistant')) throw new Error('Unexpected assistant request in isolated fixture');
      return route.fallback();
    };
    await page.route('**/api/**', handler);
    try {
      await page.goto(origin + '/tro-ly?chat=' + session.id);
      await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
      const link = page.getByRole('link', { name: 'Xem phiếu vừa tạo' });
      await link.waitFor();
      assert.equal(await link.count(), 1);
      assert.equal(await link.getAttribute('href'), '/tickets/' + tickets[0].id);
      assert.equal(confirmations, 1);
      assert.equal(readsAfterApply, 1);
      assert.equal(await page.getByRole('button', { name: 'Xác nhận', exact: true }).count(), 0);
      assert.equal(await page.getByText('Đề xuất đã hết hạn.', { exact: true }).count(), 0);
      await page.getByText('Đã tạo phiếu.', { exact: true }).waitFor();
      await page.screenshot({ path: resolve(reportDir, 'web-79-confirm-reconciled.png'), fullPage: true });
    } finally { await page.unroute('**/api/**', handler); }
  });
  await page.goto(origin + '/device-requests');
  await page.getByRole('button', { name: 'Làm mới', exact: true }).waitFor();
  await check('HTTP 401 clears visible protected data and identity', async () => {
    rejectSession = true;
    await page.getByRole('button', { name: 'Làm mới', exact: true }).click();
    await page.getByRole('heading', { level: 1, name: 'Yêu cầu đăng nhập' }).waitFor();
    assert.equal(await page.getByText('employee.fixture', { exact: true }).count(), 0);
    assert.equal(await page.getByText(devices[0].reason, { exact: true }).count(), 0);
  });
  await check('No uncaught browser errors', async () => assert.deepEqual(pageErrors, []));
  report.passed = true;
} catch (error) { console.error(error); process.exitCode = 1; }
finally {
  await browser?.close(); server.kill();
  report.finished_at = new Date().toISOString();
  await writeFile(resolve(reportDir, 'browser.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('Evidence: .local/reports/browser.json and web-*.png');
}
