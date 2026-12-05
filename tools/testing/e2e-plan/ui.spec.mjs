// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { test, expect, cfg, makeTicket } from './kit.mjs';

const body = page => page.locator('body').innerText();

test.describe('E2E-UI', () => {
  for (const [id, user, hrefs, absent] of [['UI-01a', 'e2e.emp.a', ['/gui-yeu-cau', '/phieu-cua-toi'], ['/work-queue', '/approvals']],
    ['UI-01b', 'e2e.net.1', ['/work-queue'], ['/approvals']], ['UI-01c', 'e2e.mgr.hc', ['/approvals'], []], ['UI-01d', 'e2e.admin.1', ['/work-queue', '/approvals', '/nhap-nhan-vien'], []]]) {
    test(`${id}: Trang chủ của ${user} có lối tắt đúng vai trò`, async ({ e }) => {
      const page = await e.as(user, '/');
      await expect(page.getByRole('heading', { level: 1 })).toContainText(user);
      const links = await page.locator('main a, aside a').evaluateAll(a => a.map(x => x.getAttribute('href')));
      for (const h of hrefs) { e.note(`${links.includes(h) ? '✓' : '✗'} có lối tắt ${h}`); expect(links, h).toContain(h); }
      for (const h of absent) expect(links, 'không được có ' + h).not.toContain(h);
    });
  }

  test('UI-02: Chế độ tối đổi màu toàn trang và được giữ sau khi tải lại', async ({ e }) => {
    const page = await e.as('e2e.emp.a', '/');
    const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const before = await bg();
    await page.getByRole('button', { name: 'Chế độ tối' }).click(); await page.waitForTimeout(600);
    const dark = await bg(); e.note(`Nền ${before} → ${dark}`);
    expect(dark).not.toBe(before);
    await page.reload(); await page.waitForTimeout(1500);
    expect(await bg()).toBe(dark);
    await page.getByRole('button', { name: /Chế độ sáng|Chế độ tối/ }).click(); await page.waitForTimeout(500);
  });

  test('UI-03: Giao diện điện thoại 390×844 không vỡ bố cục', async ({ e }) => {
    const page = await e.as('e2e.emp.a', '/phieu-cua-toi', { viewport: { width: 390, height: 844 } });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    e.note(`Tràn ngang: ${overflow}px`);
    expect(overflow).toBeLessThanOrEqual(2);
    await page.getByRole('button', { name: 'Mở menu điều hướng' }).click(); await page.waitForTimeout(600);
    await expect(page.getByRole('link', { name: 'Phiếu của tôi' }).first()).toBeVisible();
  });

  test('UI-04: Thu gọn và mở thanh bên', async ({ e }) => {
    const page = await e.as('e2e.emp.a', '/');
    const width = () => page.locator('aside').first().evaluate(n => Math.round(n.getBoundingClientRect().width));
    const w0 = await width();
    await page.getByRole('button', { name: 'Thu gọn thanh bên' }).click(); await page.waitForTimeout(600);
    const w1 = await width(); e.note(`Chiều rộng ${w0}px → ${w1}px`);
    expect(w1).toBeLessThan(w0);
    await page.getByRole('link', { name: 'Phiếu của tôi' }).first().click().catch(() => {}); await page.waitForTimeout(1200);
    e.note(`Sau chuyển trang: ${await width()}px`);
    await page.getByRole('button', { name: /Mở rộng thanh bên|Thu gọn thanh bên/ }).first().click().catch(() => {});
  });

  test('UI-05: Breadcrumb ở trang chi tiết phiếu đưa về được trang trước', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'software', 'UI-05');
    const page = await e.as('e2e.emp.a', '/tickets/' + t.id);
    const crumb = page.locator('header.dx-app-header nav');
    await expect(crumb).toContainText('Trang chủ');
    e.note('Breadcrumb: ' + (await crumb.innerText()).replace(/\s+/g, ' '));
    await crumb.getByRole('link', { name: 'Trang chủ' }).click(); await page.waitForTimeout(1200);
    expect(new URL(page.url()).pathname).toBe('/');
  });

  test('UI-06: Chỉ báo dịch vụ hiện Hoạt động, và Mất kết nối khi API không phản hồi', async ({ e }) => {
    const page = await e.as('e2e.emp.a', '/');
    await expect(page.locator('header.dx-app-header')).toContainText(/Hoạt động/);
    await page.route('**/api/health**', r => r.abort('failed'));
    await page.reload(); await page.waitForTimeout(3500);
    await expect(page.locator('header.dx-app-header')).toContainText(/Mất kết nối/);
    e.note('Header đổi sang "Mất kết nối" khi /api/health lỗi');
  });

  test('UI-07: Địa chỉ không tồn tại hiện trang 404 thân thiện', async ({ e }) => {
    const page = await e.as('e2e.emp.a', '/khong-ton-tai-xyz');
    const text = await body(page);
    e.note(text.replace(/\s+/g, ' ').slice(0, 160));
    expect(text).toMatch(/Không tìm thấy|404/);
    await expect(page.getByRole('link', { name: /Trang chủ|Về trang chủ/ }).first()).toBeVisible();
  });

  test('UI-08: Bàn phím — Tab di chuyển focus, Esc đóng danh sách thông báo', async ({ e }) => {
    const page = await e.as('e2e.emp.a', '/');
    for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
    const tag = await page.evaluate(() => document.activeElement?.tagName);
    e.note(`Phần tử đang focus sau 4 lần Tab: ${tag}`);
    expect(tag).not.toBe('BODY');
    await page.getByRole('button', { name: /^Thông báo/ }).click();
    await expect(page.getByRole('dialog', { name: 'Danh sách thông báo' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Danh sách thông báo' })).toHaveCount(0);
  });

  test('UI-09: Duyệt các trang chính không phát sinh lỗi JavaScript', async ({ e }) => {
    const page = await e.as('e2e.emp.a', '/');
    const errors = []; page.on('pageerror', x => errors.push(x.message));
    const consoleErrors = []; page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 140)); });
    for (const path of ['/gui-yeu-cau', '/phieu-cua-toi', '/tickets/new', '/thong-bao', '/device-requests', '/tro-ly', '/du-lieu']) {
      await page.goto(cfg.base + path); await page.waitForTimeout(1800);
    }
    e.note(`Lỗi JavaScript chưa bắt: ${errors.length}; console.error: ${consoleErrors.length}`);
    for (const c of [...new Set(consoleErrors)].slice(0, 5)) e.note('console.error: ' + c);
    expect(errors, errors.join(' | ')).toEqual([]);
  });
});
