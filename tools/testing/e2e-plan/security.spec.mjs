// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { test, expect, api, rest, makeTicket, assignedTicket, tokenFor, category, FIELDS, cfg, PRE, psql } from './kit.mjs';

test.describe('E2E-SEC', () => {
  test('SEC-01: HTML và script trong tiêu đề, mô tả, lý do được hiển thị như văn bản', async ({ e }) => {
    const c = await category('software'); const payload = '<img src=x onerror="window.__pwn=1"><script>window.__pwn=1</script>';
    const r = await api('e2e.emp.a', 'POST', '/tickets', { category_id: c.id, title: `${PRE} SEC-01 ${payload}`.slice(0, 200), description: `Mô tả ${payload} đủ dài để hợp lệ`, priority: 'low', fields: { software_name: payload } });
    expect(r.status).toBe(201);
    for (const path of ['/tickets/' + r.data.id, '/phieu-cua-toi']) { const page = await e.as('e2e.emp.a', path); await page.waitForTimeout(1500); expect(await page.evaluate(() => window.__pwn), path).toBeUndefined(); }
    const page = await e.as('e2e.net.1', '/tickets/' + r.data.id); expect(await page.evaluate(() => window.__pwn)).toBeUndefined();
    e.note('Không có script nào chạy ở trang Employee, danh sách và trang Agent');
  });

  test('SEC-02: SQL injection trong ô tìm kiếm và trường nhập không gây lỗi hay lộ dữ liệu', async ({ e }) => {
    const baseline = (await api('e2e.net.1', 'GET', '/tickets?limit=100')).data.total ?? 0;
    for (const q of ["' OR '1'='1", "'; DROP TABLE public.tickets; --", "%' OR 1=1 --", '" OR ""="']) {
      const r = await api('e2e.net.1', 'GET', '/tickets?limit=100&q=' + encodeURIComponent(q)); e.note(`q=${q} → ${r.status}, ${r.data?.data?.length ?? 0} dòng`);
      expect(r.status).toBe(200); expect((r.data?.data ?? []).length).toBeLessThan(5);
    }
    const c = await category('software'); const t = await api('e2e.emp.a', 'POST', '/tickets', { category_id: c.id, title: `${PRE} SEC-02 '; DROP TABLE x;--`, description: "Mô tả ' OR 1=1 -- đủ dài", priority: 'low', fields: { software_name: "'); DELETE FROM tickets;--" } });
    expect(t.status).toBe(201);
    const after = (await api('e2e.net.1', 'GET', '/tickets?limit=1')).data.total ?? 0; e.note(`Tổng số phiếu trước/sau: ${baseline} → ${after}`); expect(after).toBeGreaterThanOrEqual(baseline);
  });

  test('SEC-03: Gọi thẳng PostgREST để đổi chủ phiếu, người phụ trách, mức Critical bị chặn', async ({ e }) => {
    const c = await category('software'); const t = await makeTicket('e2e.emp.a', 'software', 'SEC-03');
    const ins = await rest('e2e.emp.a', 'POST', '/tickets', { category_id: c.id, title: PRE + ' SEC-03 critical', description: 'Chèn trực tiếp mức critical và chủ khác', priority: 'critical', requester_id: '00000000-0000-4000-8000-000000000001', assigned_to: '00000000-0000-4000-8000-000000000002', request_fields: FIELDS.software });
    e.note(`INSERT trực tiếp (critical + requester_id giả) → ${ins.status} ${JSON.stringify(ins.data).slice(0, 100)}`); expect(ins.status).toBeGreaterThanOrEqual(400);
    for (const [name, body] of [['requester_id', { requester_id: '00000000-0000-4000-8000-000000000001' }], ['assigned_to', { assigned_to: '00000000-0000-4000-8000-000000000002' }], ['priority', { priority: 'critical' }], ['sla_due_at', { sla_due_at: '2099-01-01T00:00:00Z' }]]) {
      const r = await rest('e2e.emp.a', 'PATCH', `/tickets?id=eq.${t.id}`, body); e.note(`PATCH ${name} → ${r.status}`); expect(r.status, name).toBeGreaterThanOrEqual(400);
    }
    const now = await api('e2e.emp.a', 'GET', '/tickets/' + t.id); expect(now.data.priority).toBe('normal');
  });

  test('SEC-04: Sửa trạng thái phiếu trực tiếp qua PostgREST bị chặn', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'SEC-04');
    for (const [user, to] of [['e2e.emp.a', 'closed'], ['e2e.emp.a', 'resolved'], ['e2e.net.1', 'resolved']]) {
      const r = await rest(user, 'PATCH', `/tickets?id=eq.${t.id}`, { status: to }); e.note(`${user} PATCH status=${to} → ${r.status} ${JSON.stringify(r.data).slice(0, 80)}`); expect(r.status, `${user} → ${to}`).toBeGreaterThanOrEqual(400);
    }
    expect((await api('e2e.admin.1', 'GET', '/tickets/' + t.id)).data.status).toBe('assigned');
  });

  test('SEC-05: Cổng trả header bảo mật cơ bản', async ({ e }) => {
    const r = await fetch(cfg.base + '/'); const h = Object.fromEntries(r.headers.entries());
    const want = ['x-content-type-options', 'x-frame-options', 'content-security-policy', 'referrer-policy'];
    const csp = h['content-security-policy'] ?? h['content-security-policy-report-only'];
    e.note('Header có: ' + want.map(k => `${k}=${h[k] ? 'có' : k === 'content-security-policy' && csp ? 'có (chế độ chỉ báo cáo — Report-Only, chưa chặn)' : 'THIẾU'}`).join(', ')); expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['x-frame-options'] || /frame-ancestors/.test(csp ?? '')).toBeTruthy(); expect(csp, 'có chính sách CSP (kể cả Report-Only)').toBeTruthy();
    e.note('CSP đang ở chế độ ' + (h['content-security-policy'] ? 'chặn (enforce)' : 'Report-Only: trình duyệt chỉ báo cáo vi phạm, chưa chặn'));
    const api_ = await fetch(cfg.base + '/api/me'); expect(api_.status).toBe(401);
    const page = await e.anon('/');
  });

  test('SEC-06: Giới hạn tần suất trả 429 khi vượt ngưỡng', async ({ e }) => {
    const token = await tokenFor('e2e.emp.d'); const codes = [];
    await Promise.all(Array.from({ length: 160 }, async () => { const r = await fetch(cfg.base + '/api/health'); codes.push(r.status); }));
    const rl = codes.filter(c => c === 429).length; e.note(`160 yêu cầu /api/health liên tiếp: ${rl} lần 429`);
    const rest429 = []; await Promise.all(Array.from({ length: 160 }, async () => { const r = await fetch(cfg.base + '/api/me', { headers: { Authorization: 'Bearer ' + token } }); rest429.push(r.status); }));
    e.note(`160 yêu cầu /api/me liên tiếp: ${rest429.filter(c => c === 429).length} lần 429`);
    expect(rl + rest429.filter(c => c === 429).length, 'có giới hạn tần suất').toBeGreaterThan(0);
    await new Promise(r => setTimeout(r, 65_000));
    expect((await api('e2e.emp.d', 'GET', '/me')).status).toBe(200);
  });

  test('SEC-07: Token vai trò thấp gọi endpoint vai trò cao bị 403', async ({ e }) => {
    const cases = [['GET', '/employee-imports/employees'], ['POST', '/employee-imports/preview', { file_name: 'x.csv', csv: 'tai_khoan,ho_ten,email,vai_tro,nhom_xu_ly\nx,X,x@x.vn,Employee,' }], ['GET', '/analytics/summary'], ['GET', '/analytics/embed'], ['POST', '/analytics/analysis'], ['GET', '/requests?limit=5']];
    for (const [m, p, body] of cases) { const r = await api('e2e.emp.a', m, p, m === 'POST' ? (body ?? {}) : undefined); e.note(`Employee ${m} ${p} → ${r.status}`); expect(r.status, p).toBe(403); }
    for (const [m, p] of [['GET', '/analytics/summary'], ['GET', '/analytics/embed']]) { const r = await api('e2e.net.1', m, p); e.note(`Agent ${m} ${p} → ${r.status}`); expect(r.status, p).toBe(403); }
    const sys = await api('e2e.admin.1', 'POST', '/system/sla/evaluate', {}); e.note(`Admin gọi endpoint dịch vụ /system → ${sys.status}`); expect([401, 403]).toContain(sys.status);
  });

  test('SEC-08: Manager không nâng quyền thành Admin qua API', async ({ e }) => {
    const rec = ((await api('e2e.mgr.hc', 'GET', '/employee-imports/employees?search=e2e.emp.f')).data.data)[0];
    const to = async role => api('e2e.mgr.hc', 'PATCH', '/employee-imports/employees/' + rec.id, { fullName: rec.fullName, email: rec.email, department: rec.department, role, teams: [], enabled: true });
    const r = await to('Admin'); e.note(`Đổi sang Admin → ${r.status}`); expect(r.status).toBe(403);
    const me = ((await api('e2e.mgr.hc', 'GET', '/employee-imports/employees?search=e2e.mgr.hc')).data.data)[0];
    const self = await api('e2e.mgr.hc', 'PATCH', '/employee-imports/employees/' + me.id, { fullName: me.fullName, email: me.email, department: me.department, role: 'Admin', teams: [], enabled: true }); e.note(`Tự nâng quyền → ${self.status}`); expect(self.status).toBe(403);
    expect((await api('e2e.mgr.hc', 'GET', '/me')).data.roles).not.toContain('Admin');
    const header = await api('e2e.mgr.hc', 'GET', '/me', undefined, { 'X-Roles': 'Admin' }); expect(header.data.roles).not.toContain('Admin');
  });

  test('SEC-09: Nhật ký không chứa mật khẩu hoặc token', async ({ e }) => {
    const { spawnSync } = await import('node:child_process');
    const logs = ['dxdesk-sec-review-api-1', 'dxdesk-sec-review-keycloak-1', 'dxdesk-sec-review-apisix-1'].map(n => spawnSync('docker', ['logs', '--tail', '2000', n], { encoding: 'utf8' })).map(r => (r.stdout || '') + (r.stderr || '')).join('\n');
    const patterns = { 'mật khẩu e2e': new RegExp(cfg.password.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'mật khẩu mặc định': /DXDesk@2026!/, 'JWT': /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/, 'Authorization Bearer': /Authorization: Bearer [A-Za-z0-9]/i };
    const found = Object.entries(patterns).filter(([, re]) => re.test(logs)).map(([k]) => k); e.note(`Đã quét ${logs.length} ký tự log; phát hiện: ${found.join(', ') || 'không'}`); expect(found).toEqual([]);
  });

  test('SEC-10: Khi API sập, giao diện không lộ chi tiết nội bộ', async ({ e }) => {
    const page = await e.as('e2e.emp.a', '/phieu-cua-toi');
    await page.route('**/api/**', r => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ statusCode: 500, message: 'Internal server error' }) }));
    await page.reload(); await page.waitForTimeout(3500);
    const text = await page.locator('body').innerText(); e.note('Giao diện khi API lỗi: ' + text.replace(/\s+/g, ' ').slice(0, 160));
    expect(text).not.toMatch(/stack|at \w+\.\w+ \(|SQLSTATE|pg_|postgres|ECONNREFUSED|node_modules/i);
    const real = await fetch(cfg.base + '/api/tickets/khong-hop-le', { headers: { Authorization: 'Bearer ' + (await tokenFor('e2e.emp.a')) } }); const body = await real.text();
    expect(body).not.toMatch(/SQLSTATE|stack|at \w+\.\w+ \(|pg_catalog|select .* from/i); e.note('Lỗi thật của API ' + real.status + ': ' + body.slice(0, 100));
  });
});
