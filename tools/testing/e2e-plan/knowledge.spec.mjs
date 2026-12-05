// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { test, expect, api, category, makeTicket, psql, cfg, PRE, FIELDS } from './kit.mjs';

const CODES = ['vpn', 'account', 'hardware', 'software', 'access', 'system-error'];
const articles = async code => (await api('e2e.emp.a', 'GET', `/categories/${(await category(code)).id}/articles`)).data;

test.describe('E2E-KB', () => {
  test('KB-01: Chọn danh mục hiện bài gợi ý đúng danh mục, mở được bài viết', async ({ e }) => {
    const page = await e.as('e2e.emp.a', '/tickets/new'); const results = [];
    for (const code of CODES) {
      const list = (await articles(code))?.data ?? await articles(code); const n = Array.isArray(list) ? list.length : 0; results.push(`${code}: ${n} bài`);
      const label = (await page.locator('#ticket-category option').allTextContents()).find(t => t.includes(`(${code})`));
      await page.selectOption('#ticket-category', { label }); await page.waitForTimeout(900);
      if (n) { const first = list[0]; await expect(page.getByText(first.title).first(), `${code} hiện bài "${first.title}"`).toBeVisible(); }
    }
    e.note(results.join('; ')); expect(results.some(r => !r.endsWith(' 0 bài'))).toBeTruthy();
    const label = (await page.locator('#ticket-category option').allTextContents()).find(t => t.includes('(vpn)')); await page.selectOption('#ticket-category', { label }); await page.waitForTimeout(900);
    const link = page.locator('a[href*="wiki"], a[href*="18030"], a[href^="http"]').filter({ hasText: /VPN|vpn/ }).first();
    if (await link.count()) { const href = await link.getAttribute('href'); e.note('Liên kết bài viết: ' + href); expect(href).toBeTruthy(); }
  });

  test('KB-02: "Đã tự xử lý được" ghi nhận tự phục vụ, không tạo phiếu', async ({ e }) => {
    const count = () => Number(psql('SELECT count(*) FROM public.self_service_resolutions;').out);
    const tickets = async () => ((await api('e2e.emp.d', 'GET', '/my-requests?limit=100')).data?.data ?? []).length;
    const before = count(), tBefore = await tickets();
    const page = await e.as('e2e.emp.d', '/tickets/new'); const label = (await page.locator('#ticket-category option').allTextContents()).find(t => t.includes('(vpn)'));
    await page.selectOption('#ticket-category', { label }); await page.waitForTimeout(1200);
    await page.getByRole('button', { name: 'Đã tự xử lý được' }).first().click(); await page.waitForTimeout(2500);
    e.note(`Số bản ghi tự phục vụ ${before} → ${count()}; số phiếu ${tBefore} → ${await tickets()}`);
    expect(count()).toBe(before + 1); expect(await tickets()).toBe(tBefore);
  });

  test('KB-03: Danh mục không có bài gợi ý vẫn tạo phiếu bình thường', async ({ e }) => {
    let empty; for (const code of CODES) { const list = (await articles(code)); if (!(Array.isArray(list) ? list : list?.data ?? []).length) { empty = code; break; } }
    if (!empty) { e.note('Mọi danh mục đều có bài gợi ý; kiểm tra mở trang tạo phiếu không lỗi'); const p = await e.as('e2e.emp.a', '/tickets/new'); await expect(p.locator('#ticket-category')).toBeVisible(); return; }
    const t = await makeTicket('e2e.emp.a', empty, 'KB-03 không có gợi ý'); e.note(`Danh mục ${empty} không có bài; tạo phiếu → ${t.status}`); expect(t.id).toBeTruthy();
    await e.as('e2e.emp.a', '/tickets/' + t.id);
  });

  test('KB-04: Trang Wiki.js hiển thị, có bài về VPN', async ({ e }) => {
    const base = `http://localhost:${envPort()}`;
    const r = await fetch(base + '/'); e.note(`Wiki ${base} → ${r.status}`); expect(r.status).toBeLessThan(400);
    const page = await e.anon('/'); await page.goto(base + '/'); await page.waitForTimeout(3000);
    const text = await page.locator('body').innerText(); e.note('Trang Wiki: ' + text.replace(/\s+/g, ' ').slice(0, 140)); expect(text.length).toBeGreaterThan(20);
    const logged = await e.as('e2e.emp.a', '/'); await logged.goto(base + '/ho-tro/vpn'); await logged.waitForTimeout(3000);
    if (/LOGIN AS|Unauthorized/i.test(await logged.locator('body').innerText())) {
      await logged.getByText(/LOGIN AS/i).first().click(); await logged.waitForTimeout(3000);
      if (await logged.locator('#username').count()) { await logged.locator('#username').fill('e2e.emp.a'); await logged.locator('#password').fill(cfg.password); await logged.locator('#kc-login').click(); }
      else { const strat = logged.getByText(/Keycloak|DX-Desk|SSO/i).first(); if (await strat.count()) { await strat.click(); await logged.waitForTimeout(3000); if (await logged.locator('#username').count()) { await logged.locator('#username').fill('e2e.emp.a'); await logged.locator('#password').fill(cfg.password); await logged.locator('#kc-login').click(); } } }
      await logged.waitForTimeout(4000); await logged.goto(base + '/ho-tro/vpn'); await logged.waitForTimeout(3000);
    }
    const article = await logged.locator('body').innerText(); e.note('Bài /ho-tro/vpn (đã đăng nhập SSO): ' + article.replace(/\s+/g, ' ').slice(0, 160));
    expect(article).toMatch(/VPN/); expect(article).not.toMatch(/Sign in to your account/);
    const vpn = await fetch(`${base}/graphql`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: '{ pages { list { path title } } }' }) }).then(x => x.json()).catch(() => null);
    const pages = vpn?.data?.pages?.list ?? []; e.note(`Wiki có ${pages.length} trang; có VPN: ${pages.some(p => /vpn/i.test(p.title + p.path))}`);
    if (pages.length) expect(pages.some(p => /vpn/i.test(p.title + p.path))).toBeTruthy();
  });
});
import { envValue } from './kit.mjs';
function envPort() { return envValue('WIKI_PORT') || 18030; }
