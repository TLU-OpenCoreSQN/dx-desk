// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { test, expect, api, makeTicket, category, ticketOf, waitStatus, poll, PRE, FIELDS, cfg } from './kit.mjs';

const uniq = id => `${PRE} ${id} ${Date.now() % 1e8}`;
const body = page => page.locator('body').innerText();

/** Điền biểu mẫu tạo phiếu trên giao diện. */
async function fillTicket(page, code, { title, description = 'Mô tả sự cố dùng cho kiểm thử giao diện tự động.', fields = FIELDS[code], priority }) {
  const label = (await page.locator('#ticket-category option').allTextContents()).find(t => t.includes(`(${code})`));
  await page.selectOption('#ticket-category', { label });
  await page.waitForTimeout(500);
  for (const [key, value] of Object.entries(fields ?? {})) {
    const el = page.locator(`[name="${key}"]`).first();
    if (!(await el.count())) continue;
    const tag = await el.evaluate(n => n.tagName);
    if (tag === 'SELECT') await el.selectOption({ index: 1 }); else await el.fill(String(value));
  }
  if (title !== undefined) await page.locator('#ticket-title').fill(title);
  await page.locator('#ticket-description').fill(description);
  if (priority) await page.getByRole('button', { name: new RegExp('^' + priority) }).click();
}
const find = async (user, title) => poll(async () => (await api(user, 'GET', '/my-requests?limit=100')).data?.data?.find(x => (x.title ?? x.name) === title), { timeout: 15_000 });

test.describe('E2E-TK', () => {
  test('TK-01: Employee tạo phiếu VPN trên giao diện, tự định tuyến về Network Team', async ({ e }) => {
    const title = uniq('TK-01');
    const page = await e.as('e2e.emp.a', '/tickets/new');
    await fillTicket(page, 'vpn', { title });
    await page.getByRole('button', { name: 'Gửi phiếu hỗ trợ' }).click();
    const found = await find('e2e.emp.a', title);
    expect(found, 'phiếu xuất hiện trong "Phiếu của tôi" (API)').toBeTruthy();
    e.note(`Phiếu ${found.id} đã tạo`);
    expect(await waitStatus('e2e.emp.a', found.id, 'assigned')).toBeTruthy();
    const t = await ticketOf('e2e.emp.a', found.id);
    e.note(`Trạng thái ${t.status}, nhóm ${t.team_name}`);
    expect(t.team_name).toBe('Network Team');
    await page.goto(cfg.base + '/phieu-cua-toi'); await page.waitForTimeout(2500);
    await expect(page.getByText(title).first()).toBeVisible();
  });

  const routing = [['account', 'Identity Team'], ['hardware', 'IT Support'], ['software', 'IT Support'], ['access', 'Identity Team'], ['system-error', 'IT Support']];
  for (const [i, [code, team]] of routing.entries()) {
    test(`TK-02${'abcde'[i]}: Tạo phiếu danh mục ${code} và định tuyến về ${team}`, async ({ e }) => {
      const t = await makeTicket('e2e.emp.a', code, `TK-02 ${code}`);
      e.note(`Tạo ${code}: trạng thái ban đầu ${t.status}`);
      if (code === 'access') { expect(t.status).toBe('pending_approval'); e.note('Phiếu cấp quyền chờ duyệt, chưa định tuyến (đúng quy tắc)'); return; }
      expect(await waitStatus('e2e.emp.a', t.id, 'assigned')).toBeTruthy();
      const now = await ticketOf('e2e.emp.a', t.id);
      e.note(`Nhóm xử lý: ${now.team_name}`);
      expect(now.team_name).toBe(team);
      await e.as('e2e.emp.a', '/tickets/' + t.id);
    });
  }

  test('TK-03: Bỏ trống trường bắt buộc báo lỗi tiếng Việt, không tạo phiếu', async ({ e }) => {
    const page = await e.as('e2e.emp.a', '/tickets/new');
    let created = 0; page.on('request', r => { if (r.method() === 'POST' && /\/api\/tickets$/.test(r.url())) created++; });
    for (const [code, expect_] of [['vpn', /Phiên bản client VPN/], ['hardware', /Mã thiết bị|Mã tài sản/i], ['software', /Tên phần mềm/], ['account', /Tên tài khoản/], ['system-error', /Tên hệ thống|Hệ thống/i], ['access', /Hệ thống|Mức quyền/i]]) {
      await fillTicket(page, code, { title: undefined, fields: {} });
      await page.getByRole('button', { name: 'Gửi phiếu hỗ trợ' }).click();
      await page.waitForTimeout(500);
      const text = await body(page);
      e.note(`${code}: ${/Vui lòng nhập/.test(text) ? 'báo lỗi trường bắt buộc' : 'KHÔNG báo lỗi'}`);
      expect(text).toMatch(/Vui lòng nhập/); expect(text).toMatch(expect_);
    }
    expect(created, 'không có POST tạo phiếu nào').toBe(0);
  });

  test('TK-04: Biên độ dài tiêu đề và mô tả', async ({ e }) => {
    const c = await category('software');
    const send = (title, description) => api('e2e.emp.a', 'POST', '/tickets', { category_id: c.id, title, description, priority: 'low', fields: FIELDS.software });
    const t5 = '1'.repeat(5), d10 = 'm'.repeat(10);
    const cases = [['tiêu đề 4', send('a'.repeat(4), d10), false], ['tiêu đề 5', send(PRE + ' TK-04 ' .padEnd(5, 'x').slice(0, 5), d10), true],
      ['tiêu đề 200', send(PRE.padEnd(200, 'x'), d10), true], ['tiêu đề 201', send(PRE.padEnd(201, 'x'), d10), false],
      ['mô tả 9', send(t5 + 'tk4a', 'm'.repeat(9)), false], ['mô tả 10', send(t5 + 'tk4b', d10), true],
      ['mô tả 5000', send(t5 + 'tk4c', 'm'.repeat(5000)), true], ['mô tả 5001', send(t5 + 'tk4d', 'm'.repeat(5001)), false]];
    for (const [name, pending, ok] of cases) {
      const r = await pending; e.note(`${name} → ${r.status}`);
      expect(r.status === 201, name).toBe(ok);
      if (!ok) expect([400, 422]).toContain(r.status);
    }
  });

  test('TK-05: Ký tự đặc biệt, khoảng trắng, XSS', async ({ e }) => {
    const c = await category('software');
    const mk = title => api('e2e.emp.a', 'POST', '/tickets', { category_id: c.id, title, description: 'Kiểm tra ký tự đặc biệt trong tiêu đề phiếu.', priority: 'low', fields: FIELDS.software });
    const blank = await mk('          '); e.note(`tiêu đề toàn khoảng trắng → ${blank.status}`); expect(blank.status).not.toBe(201);
    const padded = await mk(`   ${PRE} TK-05 pad   `); e.note(`khoảng trắng hai đầu → ${padded.status}, lưu "${padded.data?.title}"`);
    expect(padded.status).toBe(201); expect(padded.data.title).toBe(padded.data.title.trim());
    const xss = await mk(`${PRE} TK-05 <script>window.__xss=1</script> <img src=x onerror="window.__xss=1">`);
    expect(xss.status).toBe(201);
    const sql = await mk(`${PRE} TK-05 ' OR 1=1 --`); expect(sql.status).toBe(201);
    const emoji = await mk(`${PRE} TK-05 🚀 tiếng Việt có dấu`); expect(emoji.status).toBe(201);
    const page = await e.as('e2e.emp.a', '/tickets/' + xss.data.id);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('<script>');
    expect(await page.evaluate(() => window.__xss), 'không thực thi script').toBeUndefined();
    e.note('Tiêu đề có thẻ <script> hiển thị như văn bản, không thực thi');
  });

  test('TK-06: Employee không chọn được mức Khẩn cấp trên giao diện', async ({ e }) => {
    const page = await e.as('e2e.emp.a', '/tickets/new');
    const btn = page.getByRole('button', { name: /^Khẩn cấp/ });
    await expect(btn).toBeDisabled();
    await expect(page.getByText(/chỉ dành riêng cho tài khoản Quản lý|Chỉ tài khoản Quản lý/)).toBeVisible();
    const c = await category('software');
    const r = await api('e2e.emp.a', 'POST', '/tickets', { category_id: c.id, title: uniq('TK-06'), description: 'Thử đặt mức critical bằng API.', priority: 'critical', fields: FIELDS.software });
    e.note(`API đặt critical bằng Employee → ${r.status}`); expect(r.status).toBe(403);
  });

  for (const [id, user] of [['TK-07a', 'e2e.mgr.hc'], ['TK-07b', 'e2e.admin.1']]) {
    test(`${id}: ${user} tạo phiếu Critical, SLA 120 phút`, async ({ e }) => {
      const t = await makeTicket(user, 'software', 'TK-07 critical', { priority: 'critical' });
      const mins = (new Date(t.sla_due_at) - new Date(t.created_at)) / 60000;
      e.note(`Mức ${t.priority}, hạn SLA sau ${Math.round(mins)} phút`);
      expect(t.priority).toBe('critical'); expect(Math.round(mins)).toBe(120);
      await e.as(user, '/tickets/' + t.id);
    });
  }

  test('TK-08: Employee xin cấp quyền → chờ phê duyệt ngay', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'access', 'TK-08 cấp quyền');
    expect(t.status).toBe('pending_approval'); e.note('Trạng thái pending_approval');
    const page = await e.as('e2e.emp.a', '/tickets/' + t.id);
    await expect(page.getByText(/Chờ phê duyệt|chờ duyệt/i).first()).toBeVisible();
  });

  test('TK-09: Agent tạo phiếu cấp quyền không cần duyệt', async ({ e }) => {
    const t = await makeTicket('e2e.net.1', 'access', 'TK-09 agent cấp quyền');
    e.note(`Trạng thái ban đầu: ${t.status}`);
    expect(t.status).toBe('new');
  });

  test('TK-10: Bản nháp được khôi phục sau khi tải lại trang', async ({ e }) => {
    const page = await e.as('e2e.emp.c', '/tickets/new');
    const title = uniq('TK-10 nháp');
    await fillTicket(page, 'software', { title, fields: { software_name: 'Excel' } });
    await page.waitForTimeout(2500);
    await page.reload(); await page.waitForTimeout(2500);
    const restored = await page.locator('#ticket-title').inputValue();
    e.note(`Sau tải lại, ô tiêu đề = "${restored}"`);
    expect(restored).toBe(title);
  });

  test('TK-11: Bấm gửi hai lần liên tiếp chỉ tạo một phiếu', async ({ e }) => {
    const title = uniq('TK-11');
    const page = await e.as('e2e.emp.e', '/tickets/new');
    await fillTicket(page, 'software', { title, fields: { software_name: 'Word' } });
    const btn = page.getByRole('button', { name: 'Gửi phiếu hỗ trợ' });
    await btn.click();
    await btn.click({ force: true, timeout: 800 }).catch(() => {});
    await btn.click({ force: true, timeout: 800 }).catch(() => {});
    await poll(async () => ((await api('e2e.emp.e', 'GET', '/my-requests?limit=100')).data?.data ?? []).some(x => (x.title ?? x.name) === title), { timeout: 25_000 });
    await page.waitForTimeout(4000);
    const same = ((await api('e2e.emp.e', 'GET', '/my-requests?limit=100')).data?.data ?? []).filter(x => (x.title ?? x.name) === title);
    e.note(`Số phiếu tạo ra: ${same.length}`);
    expect(same.length).toBe(1);
  });

  test('TK-12: "Đã tự xử lý được" không tạo phiếu và ghi nhận tự phục vụ', async ({ e }) => {
    const page = await e.as('e2e.emp.f', '/tickets/new');
    const label = (await page.locator('#ticket-category option').allTextContents()).find(t => t.includes('(vpn)'));
    await page.selectOption('#ticket-category', { label }); await page.waitForTimeout(1500);
    const before = ((await api('e2e.emp.f', 'GET', '/my-requests?limit=100')).data?.data ?? []).length;
    let sent; page.on('response', r => { if (/self-service/.test(r.url()) && r.request().method() === 'POST') sent = r.status(); });
    await page.getByRole('button', { name: 'Đã tự xử lý được' }).first().click();
    await page.waitForTimeout(2500);
    const after = ((await api('e2e.emp.f', 'GET', '/my-requests?limit=100')).data?.data ?? []).length;
    e.note(`POST self-service → ${sent}; số phiếu ${before} → ${after}`);
    expect(after).toBe(before); expect(sent).toBeGreaterThanOrEqual(200); expect(sent).toBeLessThan(300);
  });

  test('TK-13: Khi API lỗi, hiện thông báo tiếng Việt và giữ dữ liệu đã nhập', async ({ e }) => {
    const page = await e.as('e2e.emp.c', '/tickets/new');
    const title = uniq('TK-13');
    await fillTicket(page, 'software', { title, fields: { software_name: 'Teams' } });
    await page.route('**/api/tickets', route => route.request().method() === 'POST' ? route.abort('failed') : route.continue());
    await page.getByRole('button', { name: 'Gửi phiếu hỗ trợ' }).click();
    await page.waitForTimeout(2500);
    const text = await body(page);
    e.note('Thông báo: ' + (text.match(/(Không thể|không thể|Không gửi|lỗi)[^\n]{0,80}/i)?.[0] ?? '(không thấy thông báo lỗi)'));
    expect(await page.locator('#ticket-title').inputValue()).toBe(title);
    expect(text).toMatch(/Không|lỗi|thất bại|thử lại/i);
  });
});
