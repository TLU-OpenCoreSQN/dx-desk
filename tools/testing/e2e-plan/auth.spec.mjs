// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { test, expect, cfg, api, tokenFor, tokenStatus, makeTicket, loginForm } from './kit.mjs';

const body = page => page.locator('body').innerText();
const DENIED = /dành cho|không có quyền|Không tìm thấy trang|không được phép|Bạn chưa được cấp/i;

test.describe('E2E-AUTH', () => {
  test('AUTH-01: Khách xem được trang chủ và danh mục dữ liệu', async ({ e }) => {
    for (const path of ['/', '/du-lieu']) {
      const page = await e.anon(path);
      expect(page.url().startsWith(cfg.base), `${path} không bị chuyển sang Keycloak`).toBeTruthy();
      expect((await body(page)).length).toBeGreaterThan(50);
      e.note(`${path}: tải được, URL ${page.url().replace(cfg.base, '') || '/'}`);
    }
  });

  test('AUTH-02: Khách bị chặn ở các trang cần đăng nhập', async ({ e }) => {
    for (const path of ['/phieu-cua-toi', '/tickets', '/approvals', '/nhap-nhan-vien', '/thong-bao']) {
      const page = await e.anon(path);
      const text = await body(page);
      const blocked = page.url().includes(':28080') || /đăng nhập|SSO/i.test(text) || DENIED.test(text);
      e.note(`${path}: ${blocked ? 'bị chặn/yêu cầu đăng nhập' : 'KHÔNG bị chặn'} → ${page.url().replace(cfg.base, '')}`);
      expect(blocked, `${path} phải yêu cầu đăng nhập`).toBeTruthy();
    }
  });

  for (const [id, user, label] of [['AUTH-03a', 'e2e.emp.a', 'Nhân viên'], ['AUTH-03b', 'e2e.net.1', 'Kỹ thuật viên'], ['AUTH-03c', 'e2e.mgr.hc', 'Quản lý'], ['AUTH-03d', 'e2e.admin.1', 'Quản trị viên']]) {
    test(`${id}: Đăng nhập ${user} thấy đúng tên và nhãn vai trò`, async ({ e }) => {
      const page = await e.anon('/');
      await loginForm(page, user, cfg.password);
      await expect(page.getByRole('button', { name: /Đăng xuất/ })).toBeVisible({ timeout: 30_000 });
      const bar = page.locator('header.dx-app-header');
      await expect(bar).toContainText(user, { timeout: 15_000 });
      await expect(bar).toContainText(label);
      const header = await bar.innerText();
      e.note(`Header: ${header.replace(/\s+/g, ' ').slice(0, 160)}`);
    });
  }

  test('AUTH-04: Sai mật khẩu bị từ chối', async ({ e }) => {
    const page = await e.anon('/');
    await loginForm(page, 'e2e.emp.a', 'sai-mat-khau-123');
    await expect(page.getByText(/Invalid username or password|không hợp lệ/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Đăng xuất/ })).toHaveCount(0);
  });

  test('AUTH-05: Tài khoản bị vô hiệu hóa không đăng nhập được', async ({ e }) => {
    const r = await tokenStatus('e2e.disabled');
    e.note(`Keycloak trả ${r.status} ${r.body.error_description ?? ''}`);
    expect(r.status).not.toBe(200);
    const page = await e.anon('/');
    await loginForm(page, 'e2e.disabled', cfg.password);
    await expect(page.getByRole('button', { name: /Đăng xuất/ })).toHaveCount(0);
  });

  test('AUTH-06: Tài khoản không có vai trò nghiệp vụ không dùng được hệ thống', async ({ e }) => {
    const me = await api('e2e.noroles', 'GET', '/me');
    const tickets = await api('e2e.noroles', 'GET', '/tickets');
    e.note(`/api/me → ${me.status}; /api/tickets → ${tickets.status}`);
    expect([401, 403]).toContain(me.status);
    expect([401, 403]).toContain(tickets.status);
    const page = await e.anon('/');
    await loginForm(page, 'e2e.noroles', cfg.password);
    await page.waitForTimeout(3000);
    e.note('Giao diện sau đăng nhập: ' + (await body(page)).replace(/\s+/g, ' ').slice(0, 200));
  });

  test('AUTH-07: Đăng xuất làm mất phiên', async ({ e }) => {
    // Phiên riêng: đăng xuất kết thúc phiên SSO nên không dùng phiên dùng chung của các testcase khác.
    const page = await e.anon('/');
    await loginForm(page, 'e2e.emp.d', cfg.password);
    await expect(page.getByRole('button', { name: /Đăng xuất/ })).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: /Đăng xuất/ }).click();
    await page.waitForURL(/\/(realms|$)|localhost:9080\/?$/, { timeout: 20_000 }).catch(() => {});
    await page.goto(cfg.base + '/phieu-cua-toi');
    await page.waitForLoadState('networkidle').catch(() => {});
    const text = await body(page);
    e.note('Sau đăng xuất mở /phieu-cua-toi → ' + page.url().replace(cfg.base, '') + ' | ' + text.replace(/\s+/g, ' ').slice(0, 120));
    await expect(page.getByRole('button', { name: /Đăng xuất/ })).toHaveCount(0);
  });

  test('AUTH-08: Xóa lưu trữ trình duyệt rồi tải lại vẫn khôi phục phiên (SSO) hoặc yêu cầu đăng nhập, không lỗi trắng trang', async ({ e }) => {
    const page = await e.as('e2e.emp.c', '/phieu-cua-toi');
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.reload(); await page.waitForLoadState('networkidle').catch(() => {});
    const text = await body(page);
    expect(text.length).toBeGreaterThan(30);
    e.note('Sau xóa storage: ' + (text.includes('Đăng xuất') ? 'phiên khôi phục' : 'yêu cầu đăng nhập lại'));
  });

  test('AUTH-09: Employee mở trực tiếp trang vai trò cao bị chặn', async ({ e }) => {
    let page;
    for (const path of ['/work-queue', '/approvals', '/bao-cao', '/nhap-nhan-vien']) {
      page = await e.as('e2e.emp.a', path);
      const text = await body(page);
      e.note(`${path}: ${DENIED.test(text) ? 'bị chặn' : 'KHÔNG bị chặn'} — ${text.replace(/\s+/g, ' ').slice(0, 90)}`);
      expect(DENIED.test(text), `${path}`).toBeTruthy();
      await expect(page.getByRole('heading', { name: /Bảng việc kỹ thuật viên|Phê duyệt phiếu|Báo cáo vận hành|Nhập nhân viên/ })).toHaveCount(0);
    }
  });

  test('AUTH-10: Agent bị chặn ở Phê duyệt phiếu và Báo cáo, menu không hiện hai mục', async ({ e }) => {
    for (const path of ['/approvals', '/bao-cao']) {
      const page = await e.as('e2e.net.1', path);
      expect(DENIED.test(await body(page)), path).toBeTruthy();
    }
    const nav = await (await e.as('e2e.net.1', '/')).locator('aside').first().innerText();
    expect(nav).not.toMatch(/Phê duyệt phiếu|Báo cáo vận hành/);
    expect(nav).toMatch(/Bảng việc kỹ thuật viên/);
  });

  test('AUTH-11: Manager vào được Phê duyệt, Báo cáo, Bảng việc', async ({ e }) => {
    for (const [path, h] of [['/approvals', 'Phê duyệt phiếu'], ['/bao-cao', 'Báo cáo vận hành'], ['/work-queue', 'Bảng việc kỹ thuật viên']]) {
      const page = await e.as('e2e.mgr.hc', path);
      await expect(page.getByRole('heading', { name: h, level: 1 })).toBeVisible();
    }
  });

  test('AUTH-12: Admin vào được mọi trang của Employee, Agent, Manager', async ({ e }) => {
    let page;
    for (const [path, h] of [['/phieu-cua-toi', 'Phiếu của tôi'], ['/gui-yeu-cau', 'Gửi yêu cầu'], ['/work-queue', 'Bảng việc kỹ thuật viên'],
      ['/approvals', 'Phê duyệt phiếu'], ['/bao-cao', 'Báo cáo vận hành'], ['/nhap-nhan-vien', 'Nhập nhân viên'], ['/tro-ly', 'Trợ lý AI'], ['/thong-bao', 'Thông báo']]) {
      page = await e.as('e2e.admin.1', path);
      await expect(page.getByRole('heading', { name: h, level: 1 }), path).toBeVisible();
    }
  });

  test('AUTH-13: Menu của Employee không có nhóm Vận hành & Quản lý', async ({ e }) => {
    const page = await e.as('e2e.emp.a', '/');
    const nav = await page.locator('aside').first().innerText();
    expect(nav).toContain('Phiếu của tôi');
    expect(nav).not.toMatch(/Vận hành & Quản lý|Danh sách phiếu|Bảng việc|Phê duyệt|Báo cáo vận hành|Nhập nhân viên/);
  });

  test('AUTH-14: Employee khác mở URL chi tiết phiếu của người kia', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'software', 'AUTH-14 cách ly');
    const page = await e.as('e2e.emp.b', '/tickets/' + t.id);
    const text = await body(page);
    expect(text).not.toContain(t.title);
    e.note(`EB mở phiếu của EA → ${text.replace(/\s+/g, ' ').slice(0, 120)}`);
  });

  test('AUTH-15: API từ chối đọc phiếu của người khác', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'software', 'AUTH-15 API');
    const r = await api('e2e.emp.b', 'GET', '/tickets/' + t.id);
    e.note(`GET /tickets/:id bằng EB → ${r.status}`);
    expect([403, 404]).toContain(r.status);
    const list = await api('e2e.emp.b', 'GET', '/tickets');
    expect((list.data?.data ?? []).some(x => x.id === t.id)).toBeFalsy();
  });

  test('AUTH-16: JWT sai chữ ký hoặc không có token bị từ chối ở cổng', async ({ e }) => {
    const good = await tokenFor('e2e.emp.a');
    const [h, p, s] = good.split('.');
    const forged = `${h}.${Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, 'base64url')), realm_access: { roles: ['Manager'] } })).toString('base64url')}.${s}`;
    for (const [name, token] of [['không token', null], ['rác', 'abc.def.ghi'], ['sửa payload', forged]]) {
      const r = await fetch(cfg.base + '/api/me', { headers: token ? { Authorization: 'Bearer ' + token } : {} });
      e.note(`${name} → ${r.status}`);
      expect(r.status).toBe(401);
    }
  });
});
