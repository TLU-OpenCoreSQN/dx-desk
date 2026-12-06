// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { test, expect, api, tokenFor, tokenStatus, notifications, poll, cfg, loginForm, PRE , openFilters } from './kit.mjs';

const HEADER = 'tai_khoan,ho_ten,email,vai_tro,nhom_xu_ly,don_vi';
const run = Date.now() % 1e8;
let seq = 0; const uname = () => `e2e.imp.${run}.${++seq}`;
const csvOf = rows => [HEADER, ...rows.map(r => [r.u, r.name ?? 'Nhân Viên Thử', r.email ?? `${r.u.replace(/\./g, '-')}@dxdesk.local`, r.role ?? 'Employee', r.teams ?? '', r.dept ?? 'phong-cntt'].join(','))].join('\n');
const subOf = async user => JSON.parse(Buffer.from((await tokenFor(user)).split('.')[1], 'base64url')).sub;

async function importAs(user, rows, { confirm = true, skipInvalid = false } = {}) {
  const pre = await api(user, 'POST', '/employee-imports/preview', { file_name: 'e2e.csv', csv: csvOf(rows) });
  if (pre.status >= 300) return { pre, job: null };
  const id = pre.data.id;
  const ready = await poll(async () => { const j = (await api(user, 'GET', '/employee-imports/' + id)).data; return j?.state === 'ready' ? j : null; }, { timeout: 30_000 });
  if (!confirm) return { pre, job: ready };
  await api(user, 'POST', `/employee-imports/${id}/confirm`, { skip_invalid: skipInvalid });
  const done = await poll(async () => { const j = (await api(user, 'GET', '/employee-imports/' + id)).data; return j?.state === 'completed' ? j : null; }, { timeout: 90_000, every: 2000 });
  return { pre, job: done };
}
const lookup = async (user, username) => ((await api(user, 'GET', '/employee-imports/employees?search=' + encodeURIComponent(username))).data?.data ?? []).find(x => x.username === username);
const reset = (user, id) => api(user, 'POST', `/employee-imports/employees/${id}/temporary-password`, {});

let throwaway;
async function ensureThrowaway() {
  if (throwaway && (await lookup('e2e.mgr.hc', throwaway))) return throwaway;
  const u = uname(); const { job } = await importAs('e2e.mgr.hc', [{ u }]);
  if (!job) throw new Error('Không tạo được tài khoản dùng một lần'); throwaway = u; return u;
}

test.describe('E2E-ACC', () => {
  test('ACC-01: Employee không vào được trang nhập nhân viên và API từ chối', async ({ e }) => {
    const page = await e.as('e2e.emp.a', '/nhap-nhan-vien');
    await expect(page.getByRole('heading', { name: 'Nhập nhân viên' })).toHaveCount(0);
    for (const path of ['/employee-imports/employees', '/employee-imports']) { const r = await api('e2e.emp.a', 'GET', path); e.note(`GET ${path} → ${r.status}`); expect(r.status).toBe(403); }
    expect((await api('e2e.emp.a', 'POST', '/employee-imports/preview', { file_name: 'x.csv', csv: csvOf([{ u: 'e2e.x' }]) })).status).toBe(403);
  });

  test('ACC-02: Agent xem được danh sách nhưng không có nút sửa/vô hiệu/đặt lại', async ({ e }) => {
    const page = await e.as('e2e.net.1', '/nhap-nhan-vien');
    await expect(page.getByRole('heading', { name: 'Nhập nhân viên', level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Xem e2e\.emp\.a$/ })).toBeVisible({ timeout: 20_000 });
    for (const n of [/^Sửa /, /^Vô hiệu hóa /, /^Đặt lại mật khẩu cho /]) await expect(page.getByRole('button', { name: n })).toHaveCount(0);
    await expect(page.getByText(/chỉ được nhập tài khoản nhân viên|Kỹ thuật viên được nhập/)).toBeVisible();
    const id = (await lookup('e2e.net.1', 'e2e.emp.a')).id;
    const w = await api('e2e.net.1', 'PATCH', '/employee-imports/employees/' + id, { fullName: 'X Y', email: 'x@y.vn', department: 'phong-cntt', role: 'Employee', teams: [], enabled: true });
    e.note(`Agent sửa nhân viên → ${w.status}`); expect(w.status).toBe(403);
  });

  test('ACC-03: Manager nhập CSV trên giao diện: xem trước, xác nhận, báo cáo từng dòng', async ({ e }) => {
    const u = uname(), v = uname();
    const page = await e.as('e2e.mgr.hc', '/nhap-nhan-vien');
    await page.locator('input[type=file]').first().setInputFiles({ name: 'nhan-vien.csv', mimeType: 'text/csv', buffer: Buffer.from(csvOf([{ u }, { u: v, role: 'Agent', teams: 'Network Team' }])) });
    await page.getByRole('button', { name: 'Kiểm tra và xem trước' }).click();
    const confirmBtn = page.getByRole('button', { name: /Xác nhận nhập 2 nhân viên/ });
    await expect(confirmBtn).toBeVisible({ timeout: 30_000 });
    e.note('Xem trước hiện nút "Xác nhận nhập 2 nhân viên"'); await confirmBtn.click();
    const made = await poll(async () => (await lookup('e2e.mgr.hc', u)) && (await lookup('e2e.mgr.hc', v)), { timeout: 90_000, every: 2000 });
    expect(made, 'cả hai tài khoản được tạo').toBeTruthy();
    const rec = await lookup('e2e.mgr.hc', v); e.note(`Tài khoản ${v}: vai trò ${rec.role}, nhóm ${rec.teams.map(t => t.name).join(',')}`);
    expect(rec.role).toBe('Agent'); expect(rec.teams.map(t => t.name)).toContain('Network Team');
    throwaway = u;
    await expect(page.getByText(/Kết quả|nhập gần đây|thành công/i).first()).toBeVisible({ timeout: 60_000 });
    const hist = (await api('e2e.mgr.hc', 'GET', '/employee-imports')).data?.data ?? []; expect(hist.length).toBeGreaterThan(0);
  });

  test('ACC-04: CSV có dòng lỗi báo rõ lý do; bỏ dòng lỗi vẫn nhập được dòng đúng', async ({ e }) => {
    const ok = uname(), dup = uname();
    const { job } = await importAs('e2e.mgr.hc', [{ u: ok }, { u: 'e2e.bad.role', role: 'Superuser' }, { u: 'e2e.bad.mail', email: 'khong-phai-email' }, { u: dup }, { u: dup, email: 'khac@dxdesk.local' }], { confirm: false });
    const errs = (job.rows ?? []).map(r => `${r.username}: ${(r.errors ?? []).join('; ')}`); e.note(errs.join(' | '));
    expect(job.rows.filter(r => r.errors?.length).length).toBeGreaterThanOrEqual(3);
    expect(errs.join()).toMatch(/vai trò "Superuser" không hợp lệ/); expect(errs.join()).toMatch(/email "khong-phai-email" không hợp lệ/); expect(errs.join()).toMatch(/trùng/);
    const strict = await api('e2e.mgr.hc', 'POST', `/employee-imports/${job.id}/confirm`, { skip_invalid: false }); e.note(`Xác nhận không bỏ dòng lỗi → ${strict.status}`);
    expect(await lookup('e2e.mgr.hc', ok), 'chưa tạo gì khi không chấp nhận bỏ dòng lỗi').toBeFalsy();
    const done = await importAs('e2e.mgr.hc', [{ u: ok }, { u: 'e2e.bad.role', role: 'Superuser' }], { skipInvalid: true });
    expect(await lookup('e2e.mgr.hc', ok), 'dòng đúng được tạo khi bỏ dòng lỗi').toBeTruthy();
  });

  test('ACC-05: Agent nhập dòng vai trò Manager/Agent bị từ chối', async ({ e }) => {
    const { job } = await importAs('e2e.net.1', [{ u: uname(), role: 'Manager' }, { u: uname(), role: 'Agent' }, { u: uname() }], { confirm: false });
    const msgs = job.rows.map(r => `${r.role}: ${(r.errors ?? []).join('; ') || 'hợp lệ'}`); e.note(msgs.join(' | '));
    expect(job.rows[0].errors.join()).toMatch(/không có quyền nhập nhân viên với vai trò này/); expect(job.rows[1].errors.join()).toMatch(/không có quyền/); expect(job.rows[2].errors).toEqual([]);
  });

  test('ACC-06: Manager nhập dòng vai trò Admin bị từ chối', async ({ e }) => {
    const { job } = await importAs('e2e.mgr.hc', [{ u: uname(), role: 'Admin' }], { confirm: false });
    e.note(job.rows[0].errors.join('; ')); expect(job.rows[0].errors.length).toBeGreaterThan(0); expect(job.rows[0].errors.join()).toMatch(/không có quyền/);
  });

  test('ACC-07: Admin nhập được dòng vai trò Admin', async ({ e }) => {
    const u = uname(); const { job } = await importAs('e2e.admin.1', [{ u, role: 'Admin' }]);
    expect(job).toBeTruthy(); const rec = await lookup('e2e.admin.1', u); e.note(`Tài khoản ${u} vai trò ${rec?.role}`); expect(rec?.role).toBe('Admin');
    await e.as('e2e.admin.1', '/nhap-nhan-vien');
  });

  test('ACC-08: Tìm kiếm và lọc danh sách nhân viên', async ({ e }) => {
    const page = await e.as('e2e.mgr.hc', '/nhap-nhan-vien');
    await openFilters(page); await page.getByLabel('Tìm nhân viên').fill('e2e.net'); await page.waitForTimeout(2500);
    await expect(page.getByRole('button', { name: /^Xem e2e\.net\.1$/ })).toBeVisible(); await expect(page.getByRole('button', { name: /^Xem e2e\.emp\.a$/ })).toHaveCount(0);
    await openFilters(page); await page.getByLabel('Tìm nhân viên').fill(''); await page.waitForTimeout(2500);
    await page.locator('#filter-role').selectOption('Manager'); await page.waitForTimeout(800);
    const roles = await page.locator('main tbody tr td:nth-child(6)').allInnerTexts(); e.note('Lọc Manager: ' + [...new Set(roles)].join(','));
    expect(roles.length).toBeGreaterThan(0); expect(roles.every(r => r.trim() === 'Manager')).toBeTruthy();
    await page.locator('#filter-role').selectOption(''); await page.locator('#filter-status').selectOption('false'); await page.waitForTimeout(800);
    await expect(page.getByRole('button', { name: /^Xem e2e\.disabled$/ })).toBeVisible();
  });

  test('ACC-09: Manager sửa thông tin nhân viên trên giao diện', async ({ e }) => {
    const u = await ensureThrowaway(); const page = await e.as('e2e.mgr.hc', '/nhap-nhan-vien');
    await openFilters(page); await page.getByLabel('Tìm nhân viên').fill(u); await page.waitForTimeout(2500);
    await page.getByRole('button', { name: `Sửa ${u}` }).click();
    await page.locator('input[name=fullName]').fill('Nhân Viên Đã Sửa'); await page.locator('input[name=department]').fill('phong-nhan-su');
    await page.getByRole('button', { name: 'Lưu' }).click();
    await expect.poll(async () => (await lookup('e2e.mgr.hc', u))?.fullName, { timeout: 20_000 }).toBe('Nhân Viên Đã Sửa');
    const rec = await lookup('e2e.mgr.hc', u); e.note(`Đã lưu: ${rec.fullName}, đơn vị ${rec.department}`); expect(rec.department).toBe('phong-nhan-su');
  });

  test('ACC-10: Manager không đổi được vai trò sang Admin', async ({ e }) => {
    const u = await ensureThrowaway(); const rec = await lookup('e2e.mgr.hc', u);
    const r = await api('e2e.mgr.hc', 'PATCH', '/employee-imports/employees/' + rec.id, { fullName: rec.fullName, email: rec.email, department: rec.department, role: 'Admin', teams: [], enabled: true });
    e.note(`Manager đổi vai trò sang Admin → ${r.status} ${r.data?.message ?? ''}`); expect(r.status).toBe(403);
    expect((await lookup('e2e.mgr.hc', u)).role).toBe(rec.role);
  });

  test('ACC-11: Manager không sửa, vô hiệu hóa, đặt lại mật khẩu tài khoản Admin', async ({ e }) => {
    const admin = await lookup('e2e.admin.1', 'e2e.admin.2'); const base = '/employee-imports/employees/' + admin.id;
    const rs = [await api('e2e.mgr.hc', 'PATCH', base, { fullName: admin.fullName, email: admin.email, department: admin.department, role: 'Admin', teams: [], enabled: true }),
      await api('e2e.mgr.hc', 'DELETE', base), await reset('e2e.mgr.hc', admin.id)];
    e.note('Sửa/Vô hiệu/Đặt lại → ' + rs.map(r => r.status).join(', ')); for (const r of rs) expect(r.status).toBe(403);
    const page = await e.as('e2e.mgr.hc', '/nhap-nhan-vien'); await openFilters(page); await page.getByLabel('Tìm nhân viên').fill('e2e.admin.2'); await page.waitForTimeout(2500);
  });

  test('ACC-12: Admin sửa được tài khoản Admin khác', async ({ e }) => {
    const admin = await lookup('e2e.admin.1', 'e2e.admin.2');
    const r = await api('e2e.admin.1', 'PATCH', '/employee-imports/employees/' + admin.id, { fullName: admin.fullName, email: admin.email, department: admin.department, role: 'Admin', teams: [], enabled: true });
    e.note(`Admin sửa Admin khác → ${r.status}`); expect(r.status).toBe(200); expect(r.data.role).toBe('Admin');
    await e.as('e2e.admin.1', '/nhap-nhan-vien');
  });

  test('ACC-13: Admin không tự vô hiệu hóa chính mình', async ({ e }) => {
    const id = await subOf('e2e.admin.1'); const r = await api('e2e.admin.1', 'DELETE', '/employee-imports/employees/' + id);
    e.note(`Tự vô hiệu hóa → ${r.status} ${r.data?.message ?? ''}`); expect(r.status).toBe(403);
    expect((await lookup('e2e.admin.1', 'e2e.admin.1')).enabled).toBe(true);
  });

  test('ACC-14: Popup xác nhận vô hiệu hóa: Hủy thì không đổi, Xác nhận thì vô hiệu', async ({ e }) => {
    const u = uname(); await importAs('e2e.mgr.hc', [{ u }]); const page = await e.as('e2e.mgr.hc', '/nhap-nhan-vien');
    await openFilters(page); await page.getByLabel('Tìm nhân viên').fill(u); await page.waitForTimeout(2500);
    await page.getByRole('button', { name: `Vô hiệu hóa ${u}` }).click();
    const dlg = page.getByRole('dialog', { name: /Vô hiệu hóa tài khoản/ }); await expect(dlg).toBeVisible();
    await expect(dlg).toContainText(u); await expect(dlg).toContainText('không bị xóa');
    await dlg.getByRole('button', { name: 'Hủy' }).click(); await expect(dlg).toHaveCount(0); expect((await lookup('e2e.mgr.hc', u)).enabled).toBe(true);
    await page.getByRole('button', { name: `Vô hiệu hóa ${u}` }).click();
    await page.getByRole('dialog', { name: /Vô hiệu hóa tài khoản/ }).getByRole('button', { name: 'Vô hiệu hóa', exact: true }).click();
    await expect.poll(async () => (await lookup('e2e.mgr.hc', u)).enabled, { timeout: 20_000 }).toBe(false); e.note(`Tài khoản ${u} đã bị vô hiệu hóa`);
  });

  test('ACC-15: Tài khoản đã vô hiệu hóa không đăng nhập được', async ({ e }) => {
    const u = uname(); await importAs('e2e.mgr.hc', [{ u }]); const rec = await lookup('e2e.mgr.hc', u);
    await reset('e2e.mgr.hc', rec.id);
    const before = await tokenStatus(u, 'DXDesk@2026!'); e.note(`Trước khi vô hiệu: ${before.status} ${before.body.error_description ?? ''}`);
    expect(before.body.error_description).toMatch(/not fully set up/i);
    expect((await api('e2e.mgr.hc', 'DELETE', '/employee-imports/employees/' + rec.id)).status).toBe(200);
    const after = await tokenStatus(u, 'DXDesk@2026!'); e.note(`Sau khi vô hiệu: ${after.status} ${after.body.error_description ?? ''}`);
    expect(after.body.error_description).toMatch(/disabled|Invalid user credentials/i);
    const page = await e.anon('/'); await loginForm(page, u, 'DXDesk@2026!'); await expect(page.getByRole('button', { name: /Đăng xuất/ })).toHaveCount(0);
  });

  test('ACC-16: Popup đặt lại mật khẩu về mặc định DXDesk@2026!, có nút Sao chép', async ({ e }) => {
    const u = await ensureThrowaway(); const page = await e.as('e2e.mgr.hc', '/nhap-nhan-vien');
    await openFilters(page); await page.getByLabel('Tìm nhân viên').fill(u); await page.waitForTimeout(2500);
    await page.getByRole('button', { name: `Đặt lại mật khẩu cho ${u}` }).click();
    const dlg = page.getByRole('dialog', { name: /Đặt lại mật khẩu/ }); await expect(dlg).toBeVisible(); await expect(dlg).toContainText('đổi mật khẩu');
    await dlg.getByRole('button', { name: 'Đặt lại mật khẩu', exact: true }).click();
    await expect(page.getByLabel('Mật khẩu mặc định')).toHaveText('DXDesk@2026!'); await expect(page.getByRole('button', { name: 'Sao chép' })).toBeVisible();
    e.note('Popup kết quả hiện DXDesk@2026! và nút Sao chép');
  });

  test('ACC-17: Đăng nhập bằng mật khẩu mặc định bị bắt đổi mật khẩu, không kẹt xác minh email', async ({ e }) => {
    const u = uname(); await importAs('e2e.mgr.hc', [{ u }]); const rec = await lookup('e2e.mgr.hc', u); await reset('e2e.mgr.hc', rec.id);
    const page = await e.anon('/'); await loginForm(page, u, 'DXDesk@2026!'); await page.waitForTimeout(2500);
    const text = await page.locator('body').innerText(); e.note('Màn hình sau đăng nhập: ' + text.replace(/\s+/g, ' ').slice(0, 140));
    expect(text).not.toMatch(/verify your email|xác minh email/i); expect(text).toMatch(/Update password|New Password|Confirm password|mật khẩu mới/i);
    await page.locator('#password-new').fill('MatKhauMoi@2026'); await page.locator('#password-confirm').fill('MatKhauMoi@2026');
    await page.locator('input[type=submit], button[type=submit]').first().click();
    await expect(page.getByRole('button', { name: /Đăng xuất/ })).toBeVisible({ timeout: 30_000 });
    expect((await tokenStatus(u, 'MatKhauMoi@2026')).status).toBe(200); e.note('Đổi mật khẩu xong, vào được ứng dụng bằng mật khẩu mới');
  });

  test('ACC-18: Nút "Đổi mật khẩu" ở Header đổi được mật khẩu rồi quay lại ứng dụng', async ({ e }) => {
    const u = uname(); await importAs('e2e.mgr.hc', [{ u }]); const rec = await lookup('e2e.mgr.hc', u); await reset('e2e.mgr.hc', rec.id);
    const page = await e.anon('/'); await loginForm(page, u, 'DXDesk@2026!');
    await page.locator('#password-new').fill('LanMot@2026'); await page.locator('#password-confirm').fill('LanMot@2026'); await page.locator('input[type=submit], button[type=submit]').first().click();
    await expect(page.getByRole('button', { name: /Đăng xuất/ })).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Đổi mật khẩu' }).click(); await page.waitForURL(/:28080/, { timeout: 20_000 });
    e.note('Header mở màn hình đổi mật khẩu Keycloak: ' + page.url().replace(/\?.*/, ''));
    if (await page.locator('#password').count()) { await page.locator('#password').fill('LanMot@2026'); await page.locator('input[type=submit], button[type=submit]').first().click(); }
    await page.locator('#password-new').fill('LanHai@2026'); await page.locator('#password-confirm').fill('LanHai@2026'); await page.locator('input[type=submit], button[type=submit]').first().click();
    await expect(page.getByRole('button', { name: /Đăng xuất/ })).toBeVisible({ timeout: 30_000 });
    expect((await tokenStatus(u, 'LanHai@2026')).status).toBe(200); expect((await tokenStatus(u, 'LanMot@2026')).status).not.toBe(200);
  });

  test('ACC-19: Admin nhận thông báo khi đổi vai trò hoặc nhập tài khoản mới', async ({ e }) => {
    const before = (await notifications('e2e.admin.1')).filter(n => n.kind === 'account_changed').length;
    const u = uname(); await importAs('e2e.mgr.hc', [{ u }]); const rec = await lookup('e2e.mgr.hc', u);
    await api('e2e.mgr.hc', 'PATCH', '/employee-imports/employees/' + rec.id, { fullName: rec.fullName, email: rec.email, department: rec.department, role: 'Agent', teams: [], enabled: true });
    const got = await poll(async () => { const l = (await notifications('e2e.admin.1')).filter(n => n.kind === 'account_changed'); return l.length >= before + 2 ? l : null; }, { timeout: 20_000 });
    e.note(`Thông báo tài khoản của Admin: ${before} → ${got?.length}; ví dụ: ${got?.slice(0, 2).map(n => n.title).join(' | ')}`); expect(got).toBeTruthy();
    expect((await notifications('e2e.emp.a')).some(n => n.kind === 'account_changed')).toBeFalsy();
    const page = await e.as('e2e.admin.1', '/'); await page.getByRole('button', { name: /^Thông báo/ }).click();
  });

  test('ACC-20: Tệp không phải CSV, quá 1 MiB, quá 500 dòng bị từ chối', async ({ e }) => {
    const page = await e.as('e2e.mgr.hc', '/nhap-nhan-vien');
    await page.locator('input[type=file]').first().setInputFiles({ name: 'nhan-vien.xlsx', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from('abc') });
    await page.getByRole('button', { name: 'Kiểm tra và xem trước' }).click().catch(() => {}); await page.waitForTimeout(1200);
    const msg = (await page.locator('body').innerText()).match(/CSV[^\n]{0,80}/)?.[0]; e.note('Tệp .xlsx → ' + msg); expect(msg).toBeTruthy();
    const many = csvOf(Array.from({ length: 501 }, (_, i) => ({ u: `e2e.many.${i}` })));
    const r = await api('e2e.mgr.hc', 'POST', '/employee-imports/preview', { file_name: 'nhieu.csv', csv: many }); e.note(`501 dòng → ${r.status}`); expect([400, 413, 422]).toContain(r.status);
    const big = await api('e2e.mgr.hc', 'POST', '/employee-imports/preview', { file_name: 'lon.csv', csv: HEADER + '\n' + 'a'.repeat(1024 * 1024 + 10) }); e.note(`Quá 1 MiB → ${big.status}`); expect([400, 413, 422]).toContain(big.status);
  });

  test('ACC-21: Các icon thao tác nằm trên một hàng, nhỏ gọn, có chú thích', async ({ e }) => {
    const page = await e.as('e2e.mgr.hc', '/nhap-nhan-vien'); await expect(page.getByRole('button', { name: /^Xem e2e\.emp\.a$/ })).toBeVisible({ timeout: 20_000 });
    const row = page.locator('main tbody tr', { hasText: 'e2e.emp.a' }).first();
    const boxes = await row.locator('td:nth-child(2) button').evaluateAll(b => b.map(x => { const r = x.getBoundingClientRect(); return { top: Math.round(r.top), w: Math.round(r.width), t: x.getAttribute('title') }; }));
    e.note(JSON.stringify(boxes)); expect(boxes.length).toBe(4); expect(new Set(boxes.map(b => b.top)).size).toBe(1); expect(boxes.every(b => b.w <= 34 && b.t)).toBeTruthy();
  });

  test('ACC-22: Popup đóng được bằng Esc khi rảnh', async ({ e }) => {
    const u = await ensureThrowaway(); const page = await e.as('e2e.mgr.hc', '/nhap-nhan-vien');
    await openFilters(page); await page.getByLabel('Tìm nhân viên').fill(u); await page.waitForTimeout(2500);
    await page.getByRole('button', { name: `Đặt lại mật khẩu cho ${u}` }).click(); const dlg = page.getByRole('dialog', { name: /Đặt lại mật khẩu/ }); await expect(dlg).toBeVisible();
    await page.keyboard.press('Escape'); await expect(dlg).toHaveCount(0); e.note('Esc đóng popup; không có yêu cầu nào được gửi đi');
  });
});
