// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { test, expect, api, makeTicket, cfg, assignedTicket } from './kit.mjs';

test.describe('E2E-DATA', () => {
  test('DATA-01: Manager mở báo cáo vận hành, Metabase nhúng hiển thị', async ({ e }) => {
    const embed = await api('e2e.mgr.hc', 'GET', '/analytics/embed'); e.note(`/analytics/embed → ${embed.status}`); expect(embed.status).toBe(200); expect(embed.data.url).toMatch(/^https?:\/\//);
    const page = await e.as('e2e.mgr.hc', '/bao-cao'); await expect(page.getByRole('heading', { name: 'Báo cáo vận hành', level: 1 })).toBeVisible();
    await page.waitForTimeout(6000);
    const frame = page.locator('iframe').first(); await expect(frame).toBeVisible({ timeout: 20_000 }); e.note('iframe Metabase: ' + (await frame.getAttribute('src'))?.replace(/\?.*/, '').slice(0, 80));
    const inner = await page.frameLocator('iframe').first().locator('body').innerText({ timeout: 20_000 }).catch(() => ''); e.note('Nội dung trong khung: ' + inner.replace(/\s+/g, ' ').slice(0, 120));
    expect(inner.length).toBeGreaterThan(10);
  });

  test('DATA-02: Employee và Agent không xem được báo cáo', async ({ e }) => {
    for (const u of ['e2e.emp.a', 'e2e.net.1']) for (const p of ['/analytics/embed', '/analytics/summary']) { const r = await api(u, 'GET', p); e.note(`${u} GET ${p} → ${r.status}`); expect(r.status, `${u} ${p}`).toBe(403); }
    expect((await api(null, 'GET', '/analytics/summary')).status).toBe(401);
    const page = await e.as('e2e.net.1', '/bao-cao'); await expect(page.getByRole('heading', { name: 'Báo cáo vận hành', level: 1 })).toHaveCount(0);
  });

  test('DATA-03: Số liệu tổng hợp tăng đúng sau khi tạo phiếu', async ({ e }) => {
    const total = async () => { const s = (await api('e2e.mgr.hc', 'GET', '/analytics/summary')).data; return { s, n: JSON.stringify(s) }; };
    const a = await total(); e.note('Cấu trúc: ' + Object.keys(a.s ?? {}).join(', '));
    const flat = obj => { const out = []; (function walk(x, p) { if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, p + '.' + k); else if (typeof x === 'number') out.push([p, x]); })(obj, ''); return out; };
    const before = flat(a.s); expect(before.length).toBeGreaterThan(0);
    await makeTicket('e2e.emp.a', 'vpn', 'DATA-03 a'); await makeTicket('e2e.emp.a', 'software', 'DATA-03 b');
    const b = await total(); const after = flat(b.s);
    const grew = after.filter(([k, v]) => (before.find(x => x[0] === k)?.[1] ?? 0) < v); e.note(`Chỉ số tăng: ${grew.slice(0, 6).map(([k, v]) => `${k}=${v}`).join(', ')}`);
    expect(grew.length).toBeGreaterThan(0);
    await e.as('e2e.mgr.hc', '/bao-cao');
  });

  test('DATA-04: Phân tích số liệu bằng AI trả kết quả có cấu trúc', async ({ e }) => {
    test.setTimeout(420_000);
    const r = await api('e2e.mgr.hc', 'POST', '/analytics/analysis', {}); e.note(`/analytics/analysis → ${r.status}; khóa: ${Object.keys(r.data ?? {}).join(', ')}`);
    expect([200, 429, 503]).toContain(r.status);
    if (r.status === 200) { expect(typeof r.data).toBe('object'); expect(JSON.stringify(r.data).length).toBeGreaterThan(50); }
    const emp = await api('e2e.emp.a', 'POST', '/analytics/analysis', {}); expect(emp.status).toBe(403);
    const page = await e.as('e2e.mgr.hc', '/bao-cao'); await expect(page.getByRole('button', { name: 'Phân tích số liệu' })).toBeVisible();
  });

  test('DATA-05: Danh mục dữ liệu công khai, JSON-LD hợp lệ', async ({ e }) => {
    const page = await e.anon('/du-lieu'); await page.waitForTimeout(2500);
    const text = await page.locator('body').innerText(); e.note('Trang /du-lieu: ' + text.replace(/\s+/g, ' ').slice(0, 120)); expect(text.length).toBeGreaterThan(80);
    const r = await fetch(cfg.base + '/ld/catalog'); const j = await r.json(); e.note(`/ld/catalog → ${r.status} ${r.headers.get('content-type')}`);
    expect(r.status).toBe(200); expect(r.headers.get('content-type')).toMatch(/ld\+json|json/); expect(j['@context'] ?? j['@graph'] ?? j['@type']).toBeTruthy();
  });

  test('DATA-06: /ld/* chỉ đọc', async ({ e }) => {
    const get = await fetch(cfg.base + '/ld/catalog'); expect(get.status).toBe(200);
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) { const r = await fetch(cfg.base + '/ld/catalog', { method, headers: { 'Content-Type': 'application/json' }, body: method === 'DELETE' ? undefined : '{}' }); e.note(`${method} /ld/catalog → ${r.status}`); expect([401, 403, 404, 405]).toContain(r.status); }
  });

  test('DATA-07: Số liệu tổng hợp không lộ danh tính cá nhân', async ({ e }) => {
    const s = JSON.stringify((await api('e2e.mgr.hc', 'GET', '/analytics/summary')).data);
    const leaks = [/e2e\.[a-z]+/i, /@dxdesk\.local/, /"email"/i, /requester_id/, /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}/].filter(re => re.test(s));
    e.note(`Kích thước phản hồi ${s.length} ký tự; mẫu nhận dạng cá nhân tìm thấy: ${leaks.length}`); expect(leaks.map(String)).toEqual([]);
    await e.as('e2e.mgr.hc', '/bao-cao');
  });
});
