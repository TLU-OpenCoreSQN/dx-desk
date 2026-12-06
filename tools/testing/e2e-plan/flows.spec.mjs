// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { test, expect, api, makeTicket, makeDevice, ticketOf, assignedTicket, waitStatus, claim, setStatus, progress, resolveTicket, uiTransition, notifications, poll, systemApi, serviceToken, mattermostPosts, dockerCtl, category, FIELDS, cfg, PRE, deviceTransition, psql, tokenFor , openFilters } from './kit.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const statusOf = async id => (await ticketOf('e2e.admin.1', id)).status;
const has = async (user, pred) => (await notifications(user)).some(pred);
const decide = (user, id, to, note) => api(user, 'POST', `/device-requests/${id}/decision`, { to, expected_status: 'pending', ...(note ? { note } : {}) });
const sel = async (page, code) => page.selectOption('#ticket-category', { label: (await page.locator('#ticket-category option').allTextContents()).find(t => t.includes(`(${code})`)) });

test.describe('E2E-FLOW', () => {
  test.setTimeout(300_000);

  test('FLOW-01: Vòng đời đầy đủ một phiếu VPN từ tạo đến đóng, qua nhiều lần mở lại', async ({ e }) => {
    const title = `${PRE} FLOW-01 ${Date.now() % 1e8}`;
    // 1. Employee tạo phiếu kèm ảnh trên giao diện
    const emp = await e.as('e2e.emp.a', '/tickets/new'); await sel(emp, 'vpn'); await emp.waitForTimeout(500);
    await emp.locator('[name="client_version"]').fill('OpenVPN 4.2'); await emp.locator('[name="error_message"]').fill('Connection timeout');
    await emp.locator('#ticket-title').fill(title); await emp.locator('#ticket-description').fill('Không kết nối được VPN từ nhà, báo lỗi timeout liên tục từ sáng nay.');
    await emp.locator('#ticket-attachment').setInputFiles({ name: 'loi-vpn.png', mimeType: 'image/png', buffer: PNG });
    await emp.getByRole('button', { name: 'Gửi phiếu hỗ trợ' }).click();
    const t = await poll(async () => ((await api('e2e.emp.a', 'GET', '/my-requests?limit=100')).data?.data ?? []).find(x => (x.title ?? x.name) === title), { timeout: 30_000 }); expect(t, 'phiếu được tạo').toBeTruthy(); e.note('1. Tạo phiếu ' + t.id.slice(0, 8));
    // 2. Tự định tuyến, thành viên Network Team được báo
    expect(await waitStatus('e2e.emp.a', t.id, 'assigned', 60_000)).toBeTruthy(); expect((await ticketOf('e2e.emp.a', t.id)).team_name).toBe('Network Team');
    expect(await poll(() => has('e2e.net.2', n => n.ticket_id === t.id && n.kind === 'ticket_routed'), { timeout: 20_000 })).toBeTruthy(); e.note('2. Định tuyến về Network Team, thành viên nhóm được báo');
    expect(((await api('e2e.emp.a', 'GET', `/tickets/${t.id}/attachments`)).data.data ?? []).length, 'ảnh đính kèm khi tạo').toBeGreaterThan(0);
    // 3. Agent nhận việc trên giao diện, bắt đầu xử lý
    const q = await e.as('e2e.net.1', '/work-queue'); await q.getByRole('button', { name: /Nhóm của tôi · Chưa nhận/ }).click(); await q.waitForTimeout(1200);
    await openFilters(q); await q.getByPlaceholder(/Tìm tiêu đề/).fill(title.split(' ').slice(-1)[0]); await q.waitForTimeout(2000); await q.getByRole('button', { name: 'Nhận xử lý' }).first().click();
    await expect.poll(async () => (await ticketOf('e2e.net.1', t.id)).assignee_name, { timeout: 20_000 }).toBeTruthy(); e.note('3. Agent nhận việc');
    const ag = await e.as('e2e.net.1', '/tickets/' + t.id); await uiTransition(ag, 'Bắt đầu xử lý', { confirm: 'Bắt đầu xử lý' }).catch(() => ag.getByRole('button', { name: 'Bắt đầu xử lý' }).last().click());
    await expect.poll(() => statusOf(t.id), { timeout: 20_000 }).toBe('in_progress');
    // 4. Hỏi bổ sung, Employee trả lời
    await uiTransition(ag, 'Chờ người dùng phản hồi', { note: 'Vui lòng cho biết bạn đang dùng mạng nào?', confirm: 'Gửi yêu cầu bổ sung' });
    await expect.poll(() => statusOf(t.id), { timeout: 20_000 }).toBe('waiting_user'); expect(await poll(() => has('e2e.emp.a', n => n.ticket_id === t.id && n.kind === 'ticket_waiting_user'), { timeout: 20_000 })).toBeTruthy();
    const empPage = await e.as('e2e.emp.a', '/tickets/' + t.id); await empPage.locator('textarea').last().fill('Mình dùng WiFi nhà, đã thử đổi sang 4G vẫn lỗi.'); await empPage.getByRole('button', { name: 'Gửi phản hồi' }).click();
    await expect.poll(() => statusOf(t.id), { timeout: 20_000 }).toBe('in_progress'); e.note('4. Hỏi bổ sung và Employee trả lời');
    // 5. Giải quyết, Employee mở lại, giải quyết lần hai, đóng
    await resolveTicket('e2e.net.1', t.id);
    const re = await e.as('e2e.emp.a', '/tickets/' + t.id); await uiTransition(re, 'Chưa khắc phục được', { note: 'Vẫn lỗi sau khi thử cách hướng dẫn.', confirm: 'Gửi lại để xử lý' });
    await expect.poll(() => statusOf(t.id), { timeout: 20_000 }).toBe('in_progress'); expect(await poll(() => has('e2e.net.1', n => n.ticket_id === t.id && n.kind === 'ticket_reopened'), { timeout: 20_000 })).toBeTruthy();
    await resolveTicket('e2e.net.1', t.id);
    const fin = await e.as('e2e.emp.a', '/tickets/' + t.id); await uiTransition(fin, 'Xác nhận đã hài lòng, đóng phiếu', { confirm: 'Đóng phiếu' });
    await expect.poll(() => statusOf(t.id), { timeout: 20_000 }).toBe('closed'); e.note('5. Giải quyết → mở lại → giải quyết lần hai → đóng');
    const ev = (await api('e2e.emp.a', 'GET', `/tickets/${t.id}/events`)).data.data; const to = ev.filter(x => x.event_type === 'status_changed').map(x => x.payload.to);
    e.note('Dòng thời gian: ' + to.join(' → ')); for (const s of ['assigned', 'in_progress', 'waiting_user', 'resolved', 'closed']) expect(to, s).toContain(s); expect(to.filter(s => s === 'resolved').length).toBe(2);
    const posts = await mattermostPosts(); if (posts) { const n = posts.filter(p => p.message.includes(t.id.slice(0, 8))).length; e.note(`Mattermost có ${n} tin về phiếu`); expect(n).toBeGreaterThan(0); }
  });

  test('FLOW-02: Xin cấp quyền: Manager từ chối có lý do, rồi duyệt phiếu khác, nhóm Identity xử lý đến khi đóng', async ({ e }) => {
    const a = await makeTicket('e2e.emp.a', 'access', 'FLOW-02 sẽ bị từ chối'); expect(a.status).toBe('pending_approval');
    const mgr = await e.as('e2e.mgr.hc', '/tickets/' + a.id); await uiTransition(mgr, 'Từ chối yêu cầu', { note: 'Chưa có xác nhận của trưởng phòng, vui lòng bổ sung.', confirm: 'Từ chối yêu cầu' });
    await expect.poll(() => statusOf(a.id), { timeout: 20_000 }).toBe('new'); e.note('Manager từ chối: phiếu về trạng thái new');
    const reason = (await api('e2e.emp.a', 'GET', `/tickets/${a.id}/events`)).data.data.find(x => x.payload?.to === 'new')?.payload?.note; e.note(`Lý do người gửi đọc được: "${reason}"`); expect(reason).toMatch(/trưởng phòng/);
    expect((await setStatus('e2e.net.1', a.id, 'new', { note: 'x'.repeat(10) })).status, 'Agent không từ chối được').toBeGreaterThanOrEqual(400);
    const b = await makeTicket('e2e.emp.a', 'access', 'FLOW-02 sẽ được duyệt'); const ap = await e.as('e2e.mgr.hc', '/tickets/' + b.id);
    await uiTransition(ap, 'Duyệt và chuyển vào xử lý', { confirm: 'Duyệt và chuyển vào xử lý' }).catch(() => ap.getByRole('button', { name: 'Duyệt và chuyển vào xử lý' }).last().click());
    await expect.poll(() => statusOf(b.id), { timeout: 20_000 }).toBe('assigned'); expect((await ticketOf('e2e.emp.a', b.id)).team_name).toBe('Identity Team');
    expect((await claim('e2e.idt.1', b.id)).status).toBe(200); await progress('e2e.idt.1', b.id); await resolveTicket('e2e.idt.1', b.id);
    expect((await setStatus('e2e.emp.a', b.id, 'closed')).status).toBe(200); e.note('Phiếu được duyệt → Identity Team xử lý → đóng'); expect(await statusOf(b.id)).toBe('closed');
    await e.as('e2e.emp.a', '/tickets/' + b.id);
  });

  test('FLOW-03: Đề nghị laptop: duyệt, IT chuẩn bị, bàn giao, người gửi tải biên bản PDF', async ({ e }) => {
    const reason = `${PRE} FLOW-03 laptop cho nhân viên mới ${Date.now() % 1e8}`;
    const page = await e.as('e2e.emp.a', '/device-requests'); await page.getByRole('button', { name: 'Gửi yêu cầu mới' }).first().click(); await page.getByRole('radio', { name: /Laptop/ }).check({ force: true });
    await page.locator('#device-reason').fill(reason); await page.getByRole('button', { name: 'Gửi yêu cầu thiết bị' }).click();
    const d = await poll(async () => ((await api('e2e.emp.a', 'GET', '/device-requests?limit=100')).data?.data ?? []).find(x => x.reason === reason), { timeout: 20_000 }); expect(d).toBeTruthy();
    expect(await poll(() => has('e2e.mgr.hc', n => n.request_id === d.id && n.kind === 'device_created'), { timeout: 20_000 })).toBeTruthy(); expect(await has('e2e.emp.b', n => n.request_id === d.id)).toBeFalsy();
    expect([200, 201]).toContain((await decide('e2e.mgr.hc', d.id, 'approved')).status);
    expect(await poll(() => has('e2e.sup.1', n => n.request_id === d.id && n.kind === 'device_approved'), { timeout: 20_000 })).toBeTruthy();
    expect((await deviceTransition('e2e.sup.1', d.id, 'preparing')).status).toBeLessThan(300); expect((await deviceTransition('e2e.sup.1', d.id, 'handed_over')).status).toBeLessThan(300);
    expect(await poll(() => has('e2e.emp.a', n => n.request_id === d.id && n.kind === 'device_handed_over'), { timeout: 20_000 })).toBeTruthy();
    const url = await api('e2e.emp.a', 'POST', `/device-requests/${d.id}/handover-url`, {}); const pdf = await fetch(cfg.base + url.data.url); const bytes = Buffer.from(await pdf.arrayBuffer());
    e.note(`Biên bản: ${pdf.status}, ${bytes.length} byte, ${bytes.subarray(0, 4)}`); expect(bytes.subarray(0, 4).toString()).toBe('%PDF');
    expect((await api('e2e.emp.b', 'POST', `/device-requests/${d.id}/handover-url`, {})).status, 'người khác không tải được').toBeGreaterThanOrEqual(400);
    await e.as('e2e.emp.a', '/phieu-cua-toi');
  });

  test('FLOW-04: Tự xử lý qua bài hướng dẫn: không có phiếu, số tự phục vụ tăng 1', async ({ e }) => {
    const n = () => Number(psql('SELECT count(*) FROM public.self_service_resolutions;').out); const before = n(), mine = ((await api('e2e.emp.d', 'GET', '/my-requests?limit=100')).data.data ?? []).length;
    const page = await e.as('e2e.emp.d', '/tickets/new'); await sel(page, 'vpn'); await page.waitForTimeout(1500); await expect(page.getByText(/Thử tự xử lý trước/)).toBeVisible();
    await page.getByRole('button', { name: 'Đã tự xử lý được' }).first().click(); await page.waitForTimeout(2500);
    e.note(`Tự phục vụ ${before} → ${n()}; số phiếu ${mine} → ${((await api('e2e.emp.d', 'GET', '/my-requests?limit=100')).data.data ?? []).length}`);
    expect(n()).toBe(before + 1); expect(((await api('e2e.emp.d', 'GET', '/my-requests?limit=100')).data.data ?? []).length).toBe(mine);
  });

  test('FLOW-05: Chat với trợ lý lỗi VPN → đề xuất tạo phiếu → xác nhận → mở phiếu', async ({ e }) => {
    const sid = (await api('e2e.emp.f', 'POST', '/assistant-sessions', { agent_mode: 'confirm' })).data.id; const page = await e.as('e2e.emp.f', `/tro-ly?chat=${sid}`);
    const before = ((await api('e2e.emp.f', 'GET', '/my-requests?limit=100')).data.data ?? []).length;
    await page.getByPlaceholder(/Nhập câu hỏi/).fill(`Hãy tạo phiếu hỗ trợ ngay, không cần hỏi thêm: danh mục Kết nối VPN, phiên bản client OpenVPN 4.2, dòng lỗi "Connection timeout", tiêu đề "${PRE} FLOW-05 ${Date.now() % 1e6}".`); await page.getByRole('button', { name: 'Gửi câu hỏi' }).click();
    await page.getByRole('button', { name: 'Xác nhận', exact: true }).waitFor({ timeout: 170_000 }); await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    const link = page.getByRole('link', { name: 'Xem phiếu vừa tạo' }); await expect(link).toBeVisible({ timeout: 60_000 }); await link.click(); await page.waitForURL(/\/tickets\//, { timeout: 20_000 });
    const after = ((await api('e2e.emp.f', 'GET', '/my-requests?limit=100')).data.data ?? []).length; e.note(`Số phiếu ${before} → ${after}; mở ${page.url().replace(cfg.base, '')}`); expect(after).toBe(before + 1);
    const t = (await api('e2e.emp.f', 'GET', '/tickets/' + page.url().split('/').pop())).data; expect(t.id).toBeTruthy(); expect(await waitStatus('e2e.emp.f', t.id, 'assigned', 60_000)).toBeTruthy();
  });

  test('FLOW-06: Admin nhập 3 tài khoản mới, đặt lại mật khẩu, người mới đăng nhập, đổi mật khẩu và tạo phiếu', async ({ e }) => {
    const run = Date.now() % 1e8, users = [1, 2, 3].map(i => `e2e.flow6.${run}.${i}`); const HEADER = 'tai_khoan,ho_ten,email,vai_tro,nhom_xu_ly,don_vi';
    const csv = [HEADER, ...users.map(u => `${u},Nhân Viên Mới,${u.replace(/\./g, '-')}@dxdesk.local,Employee,,phong-hanh-chinh`)].join('\n');
    const pre = await api('e2e.admin.1', 'POST', '/employee-imports/preview', { file_name: 'flow6.csv', csv }); const id = pre.data.id;
    await poll(async () => (await api('e2e.admin.1', 'GET', '/employee-imports/' + id)).data?.state === 'ready', { timeout: 30_000 });
    await api('e2e.admin.1', 'POST', `/employee-imports/${id}/confirm`, { skip_invalid: false }); await poll(async () => (await api('e2e.admin.1', 'GET', '/employee-imports/' + id)).data?.state === 'completed', { timeout: 120_000, every: 2000 });
    const rec = async u => ((await api('e2e.admin.1', 'GET', '/employee-imports/employees?search=' + u)).data.data).find(x => x.username === u); const target = await rec(users[0]); expect(target).toBeTruthy();
    expect((await api('e2e.admin.1', 'POST', `/employee-imports/employees/${target.id}/temporary-password`, {})).data.password).toBe('DXDesk@2026!');
    const page = await e.anon('/'); const { loginForm } = await import('./kit.mjs'); await loginForm(page, users[0], 'DXDesk@2026!');
    await page.locator('#password-new').fill('MoiTao@2026'); await page.locator('#password-confirm').fill('MoiTao@2026'); await page.locator('input[type=submit], button[type=submit]').first().click();
    await expect(page.getByRole('button', { name: /Đăng xuất/ })).toBeVisible({ timeout: 30_000 });
    await page.goto(cfg.base + '/tickets/new'); await page.waitForTimeout(1500); await sel(page, 'software'); await page.waitForTimeout(500); const title = `${PRE} FLOW-06 ${run}`;
    await page.locator('[name="software_name"]').fill('Chrome'); await page.locator('#ticket-title').fill(title); await page.locator('#ticket-description').fill('Người dùng mới tạo phiếu đầu tiên sau khi được cấp tài khoản.');
    await page.getByRole('button', { name: 'Gửi phiếu hỗ trợ' }).click(); await page.waitForTimeout(4000);
    const tok = await fetch(`${cfg.kc}/realms/${cfg.realm}/protocol/openid-connect/token`, { method: 'POST', body: new URLSearchParams({ grant_type: 'password', client_id: 'dxdesk-web', username: users[0], password: 'MoiTao@2026' }) }).then(r => r.json());
    const mine = await fetch(cfg.base + '/api/my-requests?limit=20', { headers: { Authorization: 'Bearer ' + tok.access_token } }).then(r => r.json()); e.note(`Người mới có ${mine.data.length} phiếu`); expect(mine.data.some(x => (x.title ?? x.name) === title)).toBeTruthy();
    expect(await poll(() => has('e2e.admin.1', n => n.kind === 'account_changed' && /3 tài khoản/.test(n.title)), { timeout: 30_000 }), 'Admin được báo đã nhập 3 tài khoản').toBeTruthy();
    for (const u of users) { const r = await rec(u); if (r) await api('e2e.admin.1', 'DELETE', '/employee-imports/employees/' + r.id); }
  });

  test('FLOW-07: Admin toàn quyền: duyệt, xử lý phiếu, đặt Critical, xem báo cáo, duyệt thiết bị cùng đơn vị', async ({ e }) => {
    const a = await makeTicket('e2e.emp.a', 'access', 'FLOW-07 duyệt'); expect((await setStatus('e2e.admin.1', a.id, 'assigned')).status).toBe(200);
    const b = await assignedTicket('e2e.emp.a', 'software', 'FLOW-07 xử lý'); for (const to of ['in_progress']) expect((await setStatus('e2e.admin.1', b.id, to)).status).toBe(200);
    expect((await resolveTicket('e2e.admin.1', b.id)).status).toBe('resolved');
    const c = await makeTicket('e2e.admin.1', 'software', 'FLOW-07 critical', { priority: 'critical' }); expect(c.priority).toBe('critical');
    const embed = await api('e2e.admin.1', 'GET', '/analytics/embed'); expect(embed.status).toBe(200);
    const d = await makeDevice('e2e.emp.c', 'mouse', 'FLOW-07 thiết bị'); expect([200, 201]).toContain((await decide('e2e.admin.1', d.id, 'approved')).status);
    e.note('Admin: duyệt phiếu, chuyển trạng thái, giải quyết, tạo Critical, xem báo cáo, duyệt thiết bị cùng đơn vị — đều thành công');
    for (const [p, h] of [['/approvals', 'Phê duyệt phiếu'], ['/bao-cao', 'Báo cáo vận hành'], ['/work-queue', 'Bảng việc kỹ thuật viên'], ['/nhap-nhan-vien', 'Nhập nhân viên']]) { const page = await e.as('e2e.admin.1', p); await expect(page.getByRole('heading', { name: h, level: 1 })).toBeVisible(); }
  });

  test('FLOW-08: Employee khác dùng URL, ID tệp, ID thông báo của người kia ở mọi màn', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'software', 'FLOW-08'); await api('e2e.emp.a', 'POST', `/tickets/${t.id}/attachments`, { file_name: 'rieng-tu.txt', content_type: 'text/plain', content_base64: Buffer.from('bí mật').toString('base64') });
    const att = ((await api('e2e.emp.a', 'GET', `/tickets/${t.id}/attachments`)).data.data ?? [])[0]; const d = await makeDevice('e2e.emp.a', 'monitor', 'FLOW-08 riêng tư');
    await poll(async () => (await notifications('e2e.emp.a')).some(n => n.ticket_id === t.id), { timeout: 30_000 }); const note = (await notifications('e2e.emp.a')).find(n => n.ticket_id === t.id);
    const checks = [['GET /tickets/:id', await api('e2e.emp.b', 'GET', '/tickets/' + t.id)], ['GET events', await api('e2e.emp.b', 'GET', `/tickets/${t.id}/events`)], ['POST status', await setStatus('e2e.emp.b', t.id, 'cancelled', { note: 'Kẻ lạ hủy phiếu' })],
      ['GET attachments', await api('e2e.emp.b', 'GET', `/tickets/${t.id}/attachments`)], ['POST download-url', await api('e2e.emp.b', 'POST', `/attachments/${att.id}/download-url`, {})], ['POST upload', await api('e2e.emp.b', 'POST', `/tickets/${t.id}/attachments`, { file_name: 'x.txt', content_type: 'text/plain', content_base64: 'eA==' })],
      ['POST handover-url', await api('e2e.emp.b', 'POST', `/device-requests/${d.id}/handover-url`, {})], ['POST notification read', await api('e2e.emp.b', 'POST', `/notifications/${note.id}/read`, {})]];
    for (const [name, r] of checks) { const leaked = r.status < 300 && JSON.stringify(r.data ?? '').length > 5 && !/"data":\[\]/.test(JSON.stringify(r.data)); e.note(`${name} → ${r.status}${leaked && name !== 'POST notification read' ? ' (CÓ DỮ LIỆU)' : ''}`); if (name !== 'POST notification read') expect(leaked, name).toBeFalsy(); }
    expect((await ticketOf('e2e.emp.a', t.id)).status).not.toBe('cancelled');
    expect((await notifications('e2e.emp.a')).find(n => n.id === note.id).read, 'EB không đánh dấu đã đọc thay EA').toBe(false);
    for (const p of [`/tickets/${t.id}`, '/phieu-cua-toi', '/thong-bao']) { const page = await e.as('e2e.emp.b', p); await page.waitForTimeout(1500); expect(await page.locator('body').innerText()).not.toContain(t.title); }
  });

  test('FLOW-09: Manager xem báo cáo sau các luồng trên, số liệu tăng đúng', async ({ e }) => {
    const flat = o => { const out = {}; (function w(x, p) { if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) w(v, p + '.' + k); else if (typeof x === 'number') out[p] = x; })(o, ''); return out; };
    const a = flat((await api('e2e.mgr.hc', 'GET', '/analytics/summary')).data); await makeTicket('e2e.emp.a', 'vpn', 'FLOW-09 a'); await makeTicket('e2e.emp.a', 'hardware', 'FLOW-09 b'); await makeDevice('e2e.emp.a', 'mouse', 'FLOW-09');
    await new Promise(r => setTimeout(r, 4000)); const b = flat((await api('e2e.mgr.hc', 'GET', '/analytics/summary')).data);
    const grew = Object.keys(b).filter(k => b[k] > (a[k] ?? 0)); e.note(`Chỉ số tăng: ${grew.length} (ví dụ ${grew.slice(0, 4).map(k => `${k}: ${a[k]}→${b[k]}`).join('; ')})`); expect(grew.length).toBeGreaterThan(0);
    const page = await e.as('e2e.mgr.hc', '/bao-cao'); await expect(page.getByRole('heading', { name: 'Báo cáo vận hành', level: 1 })).toBeVisible(); await page.waitForTimeout(6000);
  });

  test('FLOW-10: Tắt n8n, tạo phiếu và đề nghị, bật lại: xử lý bù, thông báo đủ', async ({ e }) => {
    test.setTimeout(420_000); const stop = dockerCtl('stop', process.env.E2E_N8N_CONTAINER || 'dxdesk-sec-review-n8n-1'); if (stop.status !== 0) { test.info().annotations.push({ type: 'blocked', description: 'Không dừng được n8n' }); test.skip(true, 'blocked'); }
    let ids = [], dev;
    try { ids = await Promise.all(['vpn', 'hardware'].map(c => makeTicket('e2e.emp.a', c, 'FLOW-10 ' + c))); dev = await makeDevice('e2e.emp.a', 'keyboard', 'FLOW-10'); await new Promise(r => setTimeout(r, 15_000)); expect((await ticketOf('e2e.emp.a', ids[0].id)).status).toBe('new'); }
    finally { dockerCtl('start', process.env.E2E_N8N_CONTAINER || 'dxdesk-sec-review-n8n-1'); }
    for (const t of ids) expect(await waitStatus('e2e.emp.a', t.id, 'assigned', 200_000)).toBeTruthy();
    expect(await poll(() => has('e2e.net.2', n => n.ticket_id === ids[0].id && n.kind === 'ticket_routed'), { timeout: 30_000 })).toBeTruthy(); expect(await poll(() => has('e2e.sup.2', n => n.ticket_id === ids[1].id && n.kind === 'ticket_routed'), { timeout: 30_000 })).toBeTruthy();
    expect(await has('e2e.mgr.hc', n => n.request_id === dev.id && n.kind === 'device_created')).toBeTruthy();
    const posts = await poll(async () => { const p = await mattermostPosts(); return p && p.some(x => x.message.includes(dev.id)) ? p : null; }, { timeout: 120_000, every: 5000 });
    e.note(`Phiếu được xử lý bù; thông báo trong ứng dụng đủ; Mattermost nhận tin đề nghị thiết bị: ${posts ? 'có' : 'chưa thấy'}`); expect(posts, 'tin Mattermost được gửi bù').toBeTruthy();
  });
});
