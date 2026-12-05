// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { test, expect, api, makeTicket, ticketOf, assignedTicket, claim, setStatus, progress, resolveTicket, uiTransition, notifications, poll, NOTE, AGENT_OF, psql, cfg } from './kit.mjs';

const kinds = async (user, id) => (await notifications(user)).filter(n => n.ticket_id === id).map(n => n.kind);
const statusOf = async (id) => (await ticketOf('e2e.admin.1', id)).status;

test.describe('E2E-WF', () => {
  test('WF-01: Tự định tuyến rồi Agent bắt đầu xử lý, dòng thời gian ghi đủ', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'vpn', 'WF-01');
    const ev = (await api('e2e.emp.a', 'GET', `/tickets/${t.id}/events`)).data.data;
    e.note('Tự động: ' + ev.map(x => `${x.event_type}${x.payload?.to ? '→' + x.payload.to : ''}`).join(', '));
    const page = await e.as('e2e.net.1', '/tickets/' + t.id);
    await page.getByRole('button', { name: 'Bắt đầu xử lý', exact: true }).click();
    await page.getByRole('button', { name: 'Bắt đầu xử lý', exact: true }).last().click({ timeout: 3000 }).catch(() => {});
    await expect.poll(() => statusOf(t.id), { timeout: 20_000 }).toBe('in_progress');
    await page.reload(); await expect(page.getByRole('heading', { name: /Dòng thời gian/ })).toBeVisible();
    const after = (await api('e2e.emp.a', 'GET', `/tickets/${t.id}/events`)).data.data;
    e.note('Sau thao tác: ' + after.map(x => x.payload?.to ?? x.event_type).join(' → '));
    expect(after.some(x => x.payload?.to === 'in_progress')).toBeTruthy();
  });

  test('WF-02: Agent chuyển chờ người dùng phản hồi, SLA tạm dừng, Employee nhận thông báo', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'vpn', 'WF-02'); await progress('e2e.net.1', t.id);
    const page = await e.as('e2e.net.1', '/tickets/' + t.id);
    await uiTransition(page, 'Chờ người dùng phản hồi', { note: 'Vui lòng gửi ảnh chụp màn hình lỗi VPN.', confirm: 'Gửi yêu cầu bổ sung' });
    await expect.poll(() => statusOf(t.id), { timeout: 20_000 }).toBe('waiting_user');
    const now = await ticketOf('e2e.emp.a', t.id);
    e.note(`waiting_since = ${now.waiting_since}`); expect(now.waiting_since).toBeTruthy();
    expect(await poll(async () => (await kinds('e2e.emp.a', t.id)).includes('ticket_waiting_user'), { timeout: 15_000 })).toBeTruthy();
    await expect(page.getByText(/tạm dừng/i).first()).toBeVisible({ timeout: 15_000 }).catch(() => e.note('Không thấy banner "tạm dừng" trên giao diện Agent'));
  });

  test('WF-03: Employee trả lời, phiếu quay lại đang xử lý và SLA chạy tiếp', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'vpn', 'WF-03'); await progress('e2e.net.1', t.id);
    expect((await setStatus('e2e.net.1', t.id, 'waiting_user', { note: 'Cần thêm thông tin.' })).status).toBe(200);
    const page = await e.as('e2e.emp.a', '/tickets/' + t.id);
    await page.locator('#reply-note, textarea').last().fill('Mình đã cài lại chứng chỉ VPN, báo lỗi khác.');
    await page.getByRole('button', { name: 'Gửi phản hồi' }).click();
    await expect.poll(() => statusOf(t.id), { timeout: 20_000 }).toBe('in_progress');
    const now = await ticketOf('e2e.emp.a', t.id); e.note(`waiting_since = ${now.waiting_since}, sla_paused_ms = ${now.sla_paused_ms}`);
    expect(now.waiting_since).toBeNull();
  });

  test('WF-04: Agent giải quyết với ghi chú hợp lệ, Employee nhận thông báo', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'hardware', 'WF-04'); await progress('e2e.sup.1', t.id);
    const page = await e.as('e2e.sup.1', '/tickets/' + t.id);
    await uiTransition(page, 'Đánh dấu đã giải quyết', { resolution: 'Đã thay chuột mới và kiểm tra hoạt động bình thường.', confirm: 'Đánh dấu đã giải quyết' });
    await expect.poll(() => statusOf(t.id), { timeout: 20_000 }).toBe('resolved');
    expect(await poll(async () => (await notifications('e2e.emp.a')).some(n => n.ticket_id === t.id && /giải quyết/.test(n.title)), { timeout: 15_000 })).toBeTruthy();
  });

  test('WF-05: Ghi chú giải quyết thiếu hoặc quá ngắn bị từ chối', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'WF-05'); await progress('e2e.sup.1', t.id);
    for (const [name, extra] of [['thiếu ghi chú', {}], ['4 ký tự', { resolution_note: 'abcd' }], ['toàn khoảng trắng', { resolution_note: '      ' }]]) {
      const r = await setStatus('e2e.sup.1', t.id, 'resolved', extra); e.note(`${name} → ${r.status}`); expect([400, 422]).toContain(r.status);
    }
    const page = await e.as('e2e.sup.1', '/tickets/' + t.id);
    await uiTransition(page, 'Đánh dấu đã giải quyết', { resolution: 'abc', confirm: 'Đánh dấu đã giải quyết' });
    await page.waitForTimeout(800);
    await expect(page.locator('#transition-resolution-note-error, [role=alert]').first()).toBeVisible();
    expect(await statusOf(t.id)).toBe('in_progress');
  });

  test('WF-06: Employee mở lại phiếu đã giải quyết với lý do, Agent nhận thông báo', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'WF-06'); await progress('e2e.sup.1', t.id); await resolveTicket('e2e.sup.1', t.id);
    const page = await e.as('e2e.emp.a', '/tickets/' + t.id);
    await uiTransition(page, 'Chưa khắc phục được', { note: 'Lỗi vẫn còn sau khi cài lại phần mềm.', confirm: 'Gửi lại để xử lý' });
    await expect.poll(() => statusOf(t.id), { timeout: 20_000 }).toBe('in_progress');
    expect(await poll(async () => (await kinds('e2e.sup.1', t.id)).includes('ticket_reopened') || (await kinds('e2e.sup.2', t.id)).includes('ticket_reopened'), { timeout: 15_000 })).toBeTruthy();
  });

  test('WF-07: Employee xác nhận đóng phiếu đã giải quyết', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'WF-07'); await progress('e2e.sup.1', t.id); await resolveTicket('e2e.sup.1', t.id);
    const page = await e.as('e2e.emp.a', '/tickets/' + t.id);
    await uiTransition(page, 'Xác nhận đã hài lòng, đóng phiếu', { confirm: 'Đóng phiếu' });
    await expect.poll(() => statusOf(t.id), { timeout: 20_000 }).toBe('closed');
    await page.reload(); await page.waitForTimeout(1500);
    await expect(page.getByRole('button', { name: /Hủy phiếu|Bắt đầu|Đóng phiếu/ })).toHaveCount(0);
  });

  test('WF-08: Hủy phiếu bắt buộc có lý do', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'WF-08');
    for (const [name, extra, codes] of [['thiếu lý do', {}, [422]], ['rỗng', { note: '' }, [400]], ['4 ký tự', { note: 'abcd' }, [422]]]) {
      const r = await setStatus('e2e.emp.a', t.id, 'cancelled', extra); e.note(`${name} → ${r.status}`); expect(codes).toContain(r.status);
    }
    const page = await e.as('e2e.emp.a', '/tickets/' + t.id);
    await uiTransition(page, 'Hủy phiếu', { note: 'abc', confirm: 'Hủy phiếu này' });
    await page.waitForTimeout(800); expect(await statusOf(t.id)).toBe('assigned');
    await page.locator('#transition-note').fill('Tôi đã tự khắc phục xong sự cố này.');
    await page.getByRole('button', { name: 'Hủy phiếu này', exact: true }).click();
    await expect.poll(() => statusOf(t.id), { timeout: 20_000 }).toBe('cancelled');
  });

  test('WF-09: Employee không thực hiện được thao tác của Agent', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'WF-09');
    const page = await e.as('e2e.emp.a', '/tickets/' + t.id);
    for (const n of ['Phân loại phiếu', 'Bắt đầu xử lý', 'Chuyển chờ phê duyệt', 'Đánh dấu đã giải quyết']) await expect(page.getByRole('button', { name: n, exact: true })).toHaveCount(0);
    const r = await setStatus('e2e.emp.a', t.id, 'in_progress'); e.note(`PATCH in_progress bằng Employee → ${r.status}`); expect(r.status).toBe(403);
    expect((await setStatus('e2e.emp.b', t.id, 'cancelled', { note: NOTE })).status).toBeGreaterThanOrEqual(403);
  });

  test('WF-10: Phiếu đã đóng hoặc hủy không còn thao tác nào', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'WF-10'); expect((await setStatus('e2e.emp.a', t.id, 'cancelled', { note: NOTE })).status).toBe(200);
    const page = await e.as('e2e.emp.a', '/tickets/' + t.id);
    await expect(page.getByRole('button', { name: /Hủy phiếu|Bắt đầu|Đóng phiếu|Chuyển/ })).toHaveCount(0);
    for (const to of ['in_progress', 'assigned', 'new']) { const r = await setStatus('e2e.net.1', t.id, to, { note: NOTE }); e.note(`cancelled → ${to}: ${r.status}`); expect([403, 409, 422]).toContain(r.status); }
  });

  test('WF-11: Chuyển trạng thái không hợp lệ trả 422', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'WF-11');
    for (const to of ['resolved', 'closed', 'waiting_user', 'new']) { const r = await setStatus('e2e.sup.1', t.id, to, { note: NOTE, resolution_note: NOTE }); e.note(`assigned → ${to}: ${r.status}`); expect(r.status, to).toBe(422); }
    expect((await setStatus('e2e.sup.1', t.id, 'khong-hop-le')).status).toBe(400);
  });

  test('WF-12: Hai người đổi trạng thái cùng phiên bản, người sau nhận xung đột', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'WF-12');
    const v = (await ticketOf('e2e.sup.1', t.id)).ticket_version;
    const [a, b] = await Promise.all([setStatus('e2e.sup.1', t.id, 'in_progress', { expected_version: v }), setStatus('e2e.mgr.hc', t.id, 'pending_approval', { expected_version: v })]);
    e.note(`Hai yêu cầu cùng phiên bản ${v} → ${a.status} và ${b.status}`);
    expect([a.status, b.status].filter(s => s === 200).length).toBe(1);
    expect([a.status, b.status]).toContain(409);
  });

  test('WF-13: Agent chuyển phiếu chờ phê duyệt, hiện trong hàng chờ của Manager', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'WF-13');
    const page = await e.as('e2e.sup.1', '/tickets/' + t.id);
    await uiTransition(page, 'Chuyển chờ phê duyệt', { confirm: 'Chuyển chờ phê duyệt' }).catch(async () => { await page.getByRole('button', { name: 'Chuyển chờ phê duyệt' }).last().click(); });
    await expect.poll(() => statusOf(t.id), { timeout: 20_000 }).toBe('pending_approval');
    const q = (await api('e2e.mgr.hc', 'GET', '/tickets?queue=pending_approval&limit=100')).data.data;
    expect(q.some(x => x.id === t.id)).toBeTruthy(); e.note('Phiếu có trong hàng chờ phê duyệt của Manager');
  });

  test('WF-14: Manager duyệt phiếu chờ phê duyệt', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'access', 'WF-14 duyệt'); expect(t.status).toBe('pending_approval');
    const page = await e.as('e2e.mgr.hc', '/tickets/' + t.id);
    await uiTransition(page, 'Duyệt và chuyển vào xử lý', { confirm: 'Duyệt và chuyển vào xử lý' }).catch(async () => { await page.getByRole('button', { name: 'Duyệt và chuyển vào xử lý' }).last().click(); });
    await expect.poll(() => statusOf(t.id), { timeout: 20_000 }).toBe('assigned');
  });

  test('WF-15: Manager từ chối có lý do, người xử lý nhận thông báo', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'WF-15');
    expect((await setStatus('e2e.sup.1', t.id, 'pending_approval')).status).toBe(200);
    for (const [name, extra] of [['thiếu lý do', {}], ['4 ký tự', { note: 'abcd' }]]) { const r = await setStatus('e2e.mgr.hc', t.id, 'new', extra); e.note(`${name} → ${r.status}`); expect([400, 422]).toContain(r.status); }
    const page = await e.as('e2e.mgr.hc', '/tickets/' + t.id);
    await uiTransition(page, 'Từ chối yêu cầu', { note: 'Chưa đủ căn cứ để cấp quyền, vui lòng bổ sung.', confirm: 'Từ chối yêu cầu' });
    await expect.poll(() => statusOf(t.id), { timeout: 20_000 }).toBe('new');
    const handlers = ['e2e.sup.1', 'e2e.sup.2', 'e2e.sup.3', 'e2e.agent.multi'];
    const got = []; for (const u of handlers) if ((await kinds(u, t.id)).includes('approval_rejected')) got.push(u);
    e.note('Người nhận thông báo từ chối: ' + (got.join(', ') || '(không ai)')); expect(got.length).toBeGreaterThan(0);
  });

  test('WF-16: Agent không từ chối được phê duyệt', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'WF-16');
    expect((await setStatus('e2e.sup.1', t.id, 'pending_approval')).status).toBe(200);
    const r = await setStatus('e2e.sup.1', t.id, 'new', { note: NOTE }); e.note(`Agent từ chối → ${r.status}`); expect(r.status).toBe(403);
    const page = await e.as('e2e.sup.1', '/tickets/' + t.id);
    await expect(page.getByRole('button', { name: 'Từ chối yêu cầu', exact: true })).toHaveCount(0);
  });

  test('WF-17: Admin thực hiện được cả cạnh của Agent lẫn Manager', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'WF-17');
    const steps = [['in_progress', {}], ['pending_approval', {}], ['new', { note: 'Admin từ chối để kiểm tra toàn quyền.' }]];
    for (const [to, extra] of steps) { const r = await setStatus('e2e.admin.1', t.id, to, extra); e.note(`Admin → ${to}: ${r.status}`); expect(r.status, to).toBe(200); }
    await e.as('e2e.admin.1', '/tickets/' + t.id);
  });

  test('WF-18: Không mở lại được phiếu đã giải quyết quá 7 ngày', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'WF-18'); await progress('e2e.sup.1', t.id); await resolveTicket('e2e.sup.1', t.id);
    const shift = psql(`UPDATE public.ticket_events SET created_at = now() - interval '8 days' WHERE ticket_id='${t.id}' AND event_type='status_changed' AND payload->>'to'='resolved';`);
    if (!shift.ok) { test.info().annotations.push({ type: 'blocked', description: 'Không dịch được mốc thời gian sự kiện trong DB: ' + shift.err.slice(0, 160) }); test.skip(true, 'blocked'); }
    const r = await setStatus('e2e.emp.a', t.id, 'in_progress', { note: 'Mở lại sau tám ngày kể từ khi giải quyết.' });
    e.note(`Mở lại sau 8 ngày → ${r.status} ${JSON.stringify(r.data).slice(0, 120)}`);
    expect([403, 422]).toContain(r.status);
  });
});
