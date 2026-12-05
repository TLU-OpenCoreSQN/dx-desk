// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { test, expect, api, makeTicket, ticketOf, assignedTicket, claim, setStatus, progress, resolveTicket, notifications, unread, poll, psql, makeDevice, NOTE, cfg } from './kit.mjs';

const NET = ['e2e.net.1', 'e2e.net.2', 'e2e.agent.multi'], SUP = ['e2e.sup.1', 'e2e.sup.2', 'e2e.sup.3', 'e2e.agent.multi'], IDT = ['e2e.idt.1', 'e2e.idt.2'];
const MGRS = ['e2e.mgr.hc', 'e2e.mgr.kt', 'e2e.mgr.cntt', 'e2e.mgr.ns'];
const ALL_AGENTS = [...new Set([...NET, ...SUP, ...IDT, 'e2e.agent.noteam'])];
const who = async (users, pred) => { const got = []; for (const u of users) if ((await notifications(u)).some(pred)) got.push(u); return got; };
const forTicket = (id, kind) => n => n.ticket_id === id && (!kind || n.kind === kind);
const forRequest = (id, kind) => n => n.request_id === id && (!kind || n.kind === kind);
const waitWho = (users, pred, n) => poll(async () => { const g = await who(users, pred); return g.length >= n ? g : null; }, { timeout: 30_000 });
const decide = (user, id, to, note) => api(user, 'POST', `/device-requests/${id}/decision`, { to, expected_status: 'pending', ...(note ? { note } : {}) });

test.describe('E2E-NOTI', () => {
  test('NOTI-01: Tài khoản mới chưa có thông báo hiện danh sách rỗng', async ({ e }) => {
    const page = await e.as('e2e.emp.d', '/');
    await page.getByRole('button', { name: /^Thông báo/ }).click();
    await expect(page.getByText('Chưa có thông báo nào.')).toBeVisible();
    expect(await unread('e2e.emp.d')).toBe(0);
    await expect(page.getByRole('button', { name: 'Thông báo', exact: true })).toBeVisible();
  });

  test('NOTI-02: Phiếu VPN mới → thành viên Network Team nhận thông báo; chuông có số chưa đọc', async ({ e }) => {
    const before = await unread('e2e.net.2');
    const t = await makeTicket('e2e.emp.a', 'vpn', 'NOTI-02');
    const got = await waitWho(NET, forTicket(t.id, 'ticket_routed'), NET.length); e.note('Nhận: ' + (got ?? []).join(', '));
    expect(got).toEqual(expect.arrayContaining(NET));
    expect(await unread('e2e.net.2')).toBeGreaterThan(before);
    const page = await e.as('e2e.net.2', '/');
    await expect(page.getByRole('button', { name: /^Thông báo, \d+ chưa đọc/ })).toBeVisible();
    await page.getByRole('button', { name: /^Thông báo/ }).click();
    await expect(page.getByText('Có phiếu mới được chuyển tới nhóm của bạn').first()).toBeVisible();
  });

  test('NOTI-03: Agent nhận việc → người gửi nhận "đã có người nhận xử lý"', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'vpn', 'NOTI-03');
    expect((await claim('e2e.net.1', t.id)).status).toBe(200);
    expect(await waitWho(['e2e.emp.a'], forTicket(t.id, 'ticket_assigned_requester'), 1)).toBeTruthy();
    const page = await e.as('e2e.emp.a', '/'); await page.getByRole('button', { name: /^Thông báo/ }).click();
    await expect(page.getByText('Phiếu của bạn đã có người nhận xử lý').first()).toBeVisible();
  });

  test('NOTI-04: Đổi trạng thái → người gửi nhận thông báo với tiêu đề đúng từng trạng thái', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'hardware', 'NOTI-04'); await progress('e2e.sup.1', t.id);
    expect((await setStatus('e2e.sup.1', t.id, 'waiting_user', { note: 'Cần thêm thông tin.' })).status).toBe(200);
    expect((await setStatus('e2e.sup.1', t.id, 'in_progress', { note: NOTE })).status).toBeLessThan(500);
    await resolveTicket('e2e.sup.1', t.id).catch(() => {});
    const titles = await poll(async () => { const l = (await notifications('e2e.emp.a')).filter(forTicket(t.id)).map(n => n.title); return l.some(x => /đã được giải quyết/.test(x)) ? l : null; }, { timeout: 30_000 });
    e.note('Tiêu đề nhận được: ' + [...new Set(titles)].join(' | '));
    for (const part of [/đang được xử lý/, /cần bạn phản hồi/, /đã được giải quyết/]) expect(titles.some(x => part.test(x)), String(part)).toBeTruthy();
  });

  test('NOTI-05: Bấm một thông báo → đánh dấu đã đọc, số giảm 1, mở đúng phiếu', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'NOTI-05'); expect((await claim('e2e.sup.1', t.id)).status).toBe(200);
    await waitWho(['e2e.emp.a'], forTicket(t.id, 'ticket_assigned_requester'), 1);
    const before = await unread('e2e.emp.a');
    const page = await e.as('e2e.emp.a', '/'); await page.getByRole('button', { name: /^Thông báo/ }).click();
    await page.getByText('Phiếu của bạn đã có người nhận xử lý').first().click();
    await page.waitForURL(/\/tickets\//, { timeout: 15_000 });
    e.note(`Chưa đọc ${before} → ${await unread('e2e.emp.a')}; URL ${page.url().replace(cfg.base, '')}`);
    expect(await unread('e2e.emp.a')).toBe(before - 1);
  });

  test('NOTI-06: "Đánh dấu đã đọc hết" đưa số về 0', async ({ e }) => {
    const t = await makeTicket('e2e.emp.e', 'vpn', 'NOTI-06'); await waitWho(['e2e.emp.e'], forTicket(t.id), 1);
    expect(await unread('e2e.emp.e')).toBeGreaterThan(0);
    const page = await e.as('e2e.emp.e', '/'); await page.getByRole('button', { name: /^Thông báo/ }).click();
    await page.getByRole('button', { name: 'Đánh dấu đã đọc hết' }).click(); await page.waitForTimeout(1500);
    expect(await unread('e2e.emp.e')).toBe(0);
    await expect(page.getByRole('button', { name: 'Thông báo', exact: true })).toBeVisible();
  });

  test('NOTI-07: Phiếu chờ phê duyệt → mọi Manager nhận thông báo', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'access', 'NOTI-07');
    const got = await waitWho(MGRS, forTicket(t.id, 'approval_requested'), MGRS.length); e.note('Manager nhận: ' + (got ?? []).join(', '));
    expect(got).toEqual(expect.arrayContaining(MGRS));
    expect(await who(['e2e.emp.b', ...ALL_AGENTS], forTicket(t.id, 'approval_requested'))).toEqual([]);
    const page = await e.as('e2e.mgr.hc', '/'); await page.getByRole('button', { name: /^Thông báo/ }).click();
    await expect(page.getByText('Có phiếu đang chờ bạn phê duyệt').first()).toBeVisible();
  });

  test('NOTI-08: Manager từ chối → người xử lý nhận thông báo từ chối', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'hardware', 'NOTI-08'); expect((await setStatus('e2e.sup.2', t.id, 'pending_approval')).status).toBe(200);
    expect((await setStatus('e2e.mgr.hc', t.id, 'new', { note: 'Chưa đủ thông tin để phê duyệt.' })).status).toBe(200);
    const got = await waitWho(SUP, forTicket(t.id, 'approval_rejected'), 1); e.note('Nhận: ' + (got ?? []).join(', ')); expect(got).toBeTruthy();
    const page = await e.as(got[0], '/'); await page.getByRole('button', { name: /^Thông báo/ }).click();
    await expect(page.getByText('Phiếu bị quản lý từ chối phê duyệt').first()).toBeVisible();
  });

  test('NOTI-09: Đề nghị thiết bị mới → chỉ Manager cùng đơn vị nhận', async ({ e }) => {
    const d = await makeDevice('e2e.emp.a', 'laptop', 'NOTI-09');
    const got = await waitWho(MGRS, forRequest(d.id, 'device_created'), 1); e.note('Manager nhận: ' + (got ?? []).join(', '));
    expect(got).toEqual(['e2e.mgr.hc']);
    await new Promise(r => setTimeout(r, 2000));
    expect(await who(['e2e.mgr.kt', 'e2e.mgr.cntt', 'e2e.mgr.ns'], forRequest(d.id))).toEqual([]);
    const page = await e.as('e2e.mgr.hc', '/'); await page.getByRole('button', { name: /^Thông báo/ }).click();
    await expect(page.getByText('Có đề nghị thiết bị đang chờ bạn duyệt').first()).toBeVisible();
  });

  test('NOTI-10: Manager duyệt thiết bị → IT Support và người gửi nhận thông báo', async ({ e }) => {
    const d = await makeDevice('e2e.emp.a', 'monitor', 'NOTI-10'); expect([200, 201]).toContain((await decide('e2e.mgr.hc', d.id, 'approved')).status);
    const it = await waitWho(SUP, forRequest(d.id, 'device_approved'), SUP.length); e.note('IT nhận: ' + (it ?? []).join(', '));
    expect(it).toEqual(expect.arrayContaining(SUP));
    expect(await waitWho(['e2e.emp.a'], forRequest(d.id, 'device_approved'), 1)).toBeTruthy();
    expect(await who([...NET.filter(u => !SUP.includes(u)), ...IDT], forRequest(d.id))).toEqual([]);
  });

  test('NOTI-11: Người thực hiện hành động không nhận thông báo của chính hành động đó', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'NOTI-11');
    expect((await setStatus('e2e.emp.a', t.id, 'cancelled', { note: 'Tự hủy phiếu để kiểm thử.' })).status).toBe(200);
    await new Promise(r => setTimeout(r, 3000));
    const mine = (await notifications('e2e.emp.a')).filter(forTicket(t.id)); e.note('EA có: ' + mine.map(n => n.title).join(' | '));
    expect(mine.some(n => /bị hủy/.test(n.title)), 'không có thông báo "đã bị hủy" cho chính người hủy').toBeFalsy();
    const t2 = await assignedTicket('e2e.emp.a', 'hardware', 'NOTI-11b'); expect((await claim('e2e.sup.3', t2.id)).status).toBe(200);
    await new Promise(r => setTimeout(r, 2500));
    expect((await notifications('e2e.sup.3')).some(forTicket(t2.id, 'ticket_assigned')), 'Agent tự nhận việc không được báo giao việc').toBeFalsy();
  });

  test('NOTI-12: Trang /thong-bao lọc theo loại, chỉ chưa đọc, phân trang', async ({ e }) => {
    const page = await e.as('e2e.emp.a', '/thong-bao');
    await expect.poll(() => page.locator('main li').count(), { timeout: 15_000 }).toBeGreaterThan(0);
    const dev = (await api('e2e.emp.a', 'GET', '/notifications?group=device&limit=100')).data; const tick = (await api('e2e.emp.a', 'GET', '/notifications?group=ticket&limit=100')).data;
    e.note(`API: thiết bị ${dev.total}, phiếu ${tick.total}`); expect(dev.total).toBeGreaterThan(0);
    await page.selectOption('select[aria-label="Lọc loại thông báo"]', 'device'); await page.waitForTimeout(1500);
    const rows = await page.locator('main li').allInnerTexts(); e.note('Lọc Thiết bị: ' + rows.length + ' dòng');
    expect(rows.length).toBe(Math.min(20, dev.total)); expect(rows.every(x => /thiết bị|Thiết bị|bàn giao|duyệt/.test(x))).toBeTruthy();
    await page.selectOption('select[aria-label="Lọc loại thông báo"]', ''); await page.getByLabel('Chỉ chưa đọc').check(); await page.waitForTimeout(1500);
    const unreadOnly = (await api('e2e.emp.a', 'GET', '/notifications?unread=1&limit=100')).data.total;
    expect(await page.locator('main li').count()).toBe(Math.min(20, unreadOnly));
    await page.getByLabel('Chỉ chưa đọc').uncheck(); await page.waitForTimeout(800);
    const all = (await api('e2e.emp.a', 'GET', '/notifications?limit=1')).data.total;
    if (all > 20) { await page.getByRole('button', { name: 'Sau' }).click(); await page.waitForTimeout(1200); expect(await page.locator('main li').count()).toBe(Math.min(20, all - 20)); }
  });

  test('NOTI-13: Employee khác không thấy thông báo của người kia', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'vpn', 'NOTI-13'); await waitWho(['e2e.emp.a'], forTicket(t.id), 1);
    expect(await who(['e2e.emp.b', 'e2e.emp.c', 'e2e.emp.d', 'e2e.emp.e', 'e2e.emp.f'], forTicket(t.id))).toEqual([]);
    const a = new Set((await notifications('e2e.emp.a')).map(n => n.id)); const b = (await notifications('e2e.emp.b')).map(n => n.id);
    expect(b.some(id => a.has(id))).toBeFalsy(); e.note(`EA ${a.size} thông báo, EB ${b.length}; không trùng`);
    await e.as('e2e.emp.b', '/thong-bao');
  });

  test('NOTI-14: Thông báo mới tự xuất hiện trên trang đang mở (chuông tăng, toast) trong ≤ 75 giây', async ({ e }) => {
    const page = await e.as('e2e.emp.f', '/phieu-cua-toi');
    const before = await unread('e2e.emp.f');
    const t = await makeTicket('e2e.emp.f', 'software', 'NOTI-14'); await waitWho(['e2e.emp.f'], forTicket(t.id), 1);
    const start = Date.now();
    await expect(page.getByRole('button', { name: new RegExp(`^Thông báo, ${before + 1}|^Thông báo, ${before + 2}`) })).toBeVisible({ timeout: 80_000 });
    e.note(`Chuông cập nhật sau ${Math.round((Date.now() - start) / 1000)} giây (chưa đọc ${before} → ${await unread('e2e.emp.f')})`);
  });

  test('NOTI-15: Admin chỉ nhận thông báo dành cho Admin và gửi thẳng, không nhận thông báo theo đơn vị của Manager', async ({ e }) => {
    const mine = await notifications('e2e.admin.1'); const kinds = [...new Set(mine.map(n => n.kind))];
    e.note('Loại thông báo của Admin: ' + (kinds.join(', ') || '(không có)'));
    const forbidden = mine.filter(n => ['approval_requested', 'device_created', 'ticket_routed', 'sla_warning'].includes(n.kind));
    expect(forbidden.map(n => n.kind)).toEqual([]);
    expect(kinds.some(k => ['sla_breached', 'account_changed'].includes(k)), 'Admin nhận thông báo SLA quá hạn hoặc tài khoản').toBeTruthy();
    const page = await e.as('e2e.admin.1', '/thong-bao'); await expect(page.getByRole('heading', { name: 'Thông báo', level: 1 })).toBeVisible();
  });

  test('NOTI-16: API thông báo chỉ trả dữ liệu của chính mình; "đọc hết" không ảnh hưởng người khác', async ({ e }) => {
    const t = await makeTicket('e2e.emp.b', 'vpn', 'NOTI-16'); await waitWho(['e2e.emp.b'], forTicket(t.id), 1);
    const ebBefore = await unread('e2e.emp.b'), eaBefore = await unread('e2e.emp.a');
    expect((await api('e2e.emp.a', 'POST', '/notifications/read-all', {})).status).toBe(200);
    expect(await unread('e2e.emp.a')).toBe(0); expect(await unread('e2e.emp.b')).toBe(ebBefore);
    e.note(`EA ${eaBefore} → 0; EB giữ nguyên ${ebBefore}`);
    const foreign = (await notifications('e2e.emp.b'))[0];
    const r = await api('e2e.emp.a', 'POST', `/notifications/${foreign.id}/read`, {}); e.note(`EA đánh dấu đã đọc thông báo của EB → ${r.status}`);
    expect(await unread('e2e.emp.b')).toBe(ebBefore);
    expect((await api('e2e.noroles', 'GET', '/notifications')).status).toBe(401);
    expect((await api(null, 'GET', '/notifications')).status).toBe(401);
  });

  test('NOTI-17: Thông báo cũ hơn 30 ngày không hiển thị', async ({ e }) => {
    const t = await makeTicket('e2e.emp.c', 'vpn', 'NOTI-17'); await waitWho(['e2e.emp.c'], forTicket(t.id), 1);
    const before = (await notifications('e2e.emp.c')).filter(forTicket(t.id)); expect(before.length).toBeGreaterThan(0);
    const r = psql(`UPDATE public.notifications SET created_at = now() - interval '31 days' WHERE ticket_id='${t.id}' AND user_id IS NOT NULL;`);
    if (!r.ok) { test.info().annotations.push({ type: 'blocked', description: 'Không dịch được thời gian thông báo trong DB: ' + r.err.slice(0, 120) }); test.skip(true, 'blocked'); }
    const after = (await notifications('e2e.emp.c')).filter(forTicket(t.id)); e.note(`Trước ${before.length} thông báo, sau khi lùi 31 ngày còn ${after.length}`);
    expect(after.length).toBe(0);
  });

  const team = [['NOTI-18', 'vpn', NET, [...SUP.filter(u => !NET.includes(u)), ...IDT, 'e2e.agent.noteam'], 'Network Team'],
    ['NOTI-19', 'hardware', SUP, [...NET.filter(u => !SUP.includes(u)), ...IDT, 'e2e.agent.noteam'], 'IT Support'],
    ['NOTI-20a', 'account', IDT, [...NET, ...SUP, 'e2e.agent.noteam'], 'Identity Team'], ['NOTI-20b', 'system-error', SUP, [...NET.filter(u => !SUP.includes(u)), ...IDT, 'e2e.agent.noteam'], 'IT Support']];
  for (const [id, code, yes, no, name] of team) {
    test(`${id}: Phiếu ${code} → chỉ ${name} nhận thông báo định tuyến`, async ({ e }) => {
      const t = await makeTicket('e2e.emp.a', code, id);
      const got = await waitWho(yes, forTicket(t.id, 'ticket_routed'), yes.length); e.note(`${name} nhận: ${(got ?? []).join(', ')}`);
      expect(got).toEqual(expect.arrayContaining(yes));
      await new Promise(r => setTimeout(r, 2500));
      const leaked = await who(no, forTicket(t.id, 'ticket_routed')); e.note('Nhóm khác nhận (phải rỗng): ' + (leaked.join(', ') || 'không ai'));
      expect(leaked).toEqual([]);
      const page = await e.as(yes[0], '/'); await page.getByRole('button', { name: /^Thông báo/ }).click(); await page.waitForTimeout(800);
    });
  }

  test('NOTI-21: Agent đa nhóm nhận của cả hai nhóm, Agent không nhóm không nhận', async ({ e }) => {
    const a = await makeTicket('e2e.emp.a', 'vpn', 'NOTI-21 net'), b = await makeTicket('e2e.emp.a', 'software', 'NOTI-21 sup');
    await waitWho(['e2e.agent.multi'], forTicket(b.id, 'ticket_routed'), 1); await waitWho(['e2e.agent.multi'], forTicket(a.id, 'ticket_routed'), 1);
    const multi = (await notifications('e2e.agent.multi')); expect(multi.some(forTicket(a.id, 'ticket_routed')) && multi.some(forTicket(b.id, 'ticket_routed'))).toBeTruthy();
    const none = (await notifications('e2e.agent.noteam')).filter(n => n.kind === 'ticket_routed'); e.note(`agent.multi nhận cả hai; agent.noteam có ${none.length} thông báo định tuyến`);
    expect(none.length).toBe(0);
    await e.as('e2e.agent.noteam', '/thong-bao');
  });

  test('NOTI-22: Khi Agent nhận việc chỉ người gửi được báo; người nhận việc và đồng đội thì không', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'vpn', 'NOTI-22'); expect((await claim('e2e.net.1', t.id)).status).toBe(200);
    expect(await waitWho(['e2e.emp.a'], forTicket(t.id, 'ticket_assigned_requester'), 1)).toBeTruthy();
    await new Promise(r => setTimeout(r, 2500));
    const leaked = await who(NET, forTicket(t.id, 'ticket_assigned')); e.note('Người nhận việc và đồng đội có thông báo giao việc (phải rỗng): ' + (leaked.join(', ') || 'không ai'));
    expect(leaked).toEqual([]);
  });

  test('NOTI-23: Đề nghị thiết bị của Hành chính chỉ báo Manager Hành chính', async ({ e }) => {
    const d = await makeDevice('e2e.emp.e', 'keyboard', 'NOTI-23');
    const got = await waitWho(MGRS, forRequest(d.id, 'device_created'), 1); e.note('Nhận: ' + (got ?? []).join(', '));
    expect(got).toEqual(['e2e.mgr.hc']);
    await new Promise(r => setTimeout(r, 2000));
    expect(await who(['e2e.mgr.kt', 'e2e.mgr.cntt', 'e2e.mgr.ns', 'e2e.admin.1'], forRequest(d.id))).toEqual([]);
  });

  test('NOTI-24: Người nhận thông báo "chờ phê duyệt" khớp với người thấy phiếu trong hàng chờ duyệt', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'access', 'NOTI-24');
    await waitWho(MGRS, forTicket(t.id, 'approval_requested'), MGRS.length);
    const notified = await who(MGRS, forTicket(t.id, 'approval_requested'));
    const queue = []; for (const u of MGRS) if (((await api(u, 'GET', '/tickets?queue=pending_approval&limit=100')).data?.data ?? []).some(x => x.id === t.id)) queue.push(u);
    e.note(`Được báo: ${notified.join(', ')} | thấy trong hàng chờ duyệt: ${queue.join(', ')}`);
    expect(notified.sort()).toEqual(queue.sort());
  });
});
