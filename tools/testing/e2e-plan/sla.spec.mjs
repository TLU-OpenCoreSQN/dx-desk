// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { test, expect, api, makeTicket, ticketOf, assignedTicket, setStatus, progress, notifications, poll, psqlBypass, systemApi, serviceToken } from './kit.mjs';

const hours = t => Math.round((new Date(t.sla_due_at) - new Date(t.created_at)) / 3600000 * 100) / 100;

test.describe('E2E-SLA', () => {
  test('SLA-01: Hạn SLA theo từng mức ưu tiên (48h/24h/8h/2h)', async ({ e }) => {
    const out = [];
    for (const [priority, user, expected] of [['low', 'e2e.emp.a', 48], ['normal', 'e2e.emp.a', 24], ['high', 'e2e.emp.a', 8], ['critical', 'e2e.mgr.hc', 2]]) {
      const t = await makeTicket(user, 'software', `SLA-01 ${priority}`, { priority }); const h = hours(t);
      out.push(`${priority}: ${h}h (mong đợi ${expected}h)`); expect(h, priority).toBe(expected);
    }
    e.note(out.join('; '));
  });

  test('SLA-02: Chờ phản hồi làm tạm dừng đồng hồ SLA, tiếp tục khi người dùng trả lời', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'vpn', 'SLA-02'); await progress('e2e.net.1', t.id);
    const before = await ticketOf('e2e.net.1', t.id);
    expect((await setStatus('e2e.net.1', t.id, 'waiting_user', { note: 'Cần thêm thông tin từ bạn.' })).status).toBe(200);
    const waiting = await ticketOf('e2e.net.1', t.id);
    expect(waiting.waiting_since).toBeTruthy();
    const page = await e.as('e2e.net.1', '/tickets/' + t.id);
    const banner = await page.getByText(/SLA tạm dừng/).first().waitFor({ state: 'visible', timeout: 12_000 }).then(() => true).catch(() => false);
    e.note(`Banner tạm dừng trên giao diện: ${banner ? 'có' : 'KHÔNG thấy'}`);
    expect(banner, 'giao diện phải báo SLA đang tạm dừng').toBeTruthy();
    await new Promise(r => setTimeout(r, 4000));
    expect((await setStatus('e2e.emp.a', t.id, 'in_progress', { note: 'Đã bổ sung thông tin theo yêu cầu.' })).status).toBe(200);
    const after = await ticketOf('e2e.net.1', t.id);
    e.note(`Hạn SLA: ${before.sla_due_at} → ${after.sla_due_at}; tạm dừng ${after.sla_paused_ms} ms`);
    expect(Number(after.sla_paused_ms)).toBeGreaterThanOrEqual(3000);
    expect(after.waiting_since).toBeNull();
  });

  async function nearDue(title, createdAgoH, dueInH) {
    const t = await assignedTicket('e2e.emp.a', 'vpn', title);
    const s = psqlBypass(`UPDATE public.tickets SET created_at = now() - interval '${createdAgoH} hours', sla_due_at = now() + interval '${dueInH} hours' WHERE id='${t.id}';`);
    if (!s.ok) { test.info().annotations.push({ type: 'blocked', description: 'Không dựng được mốc SLA: ' + s.err.slice(0, 150) }); test.skip(true, 'blocked'); }
    return t;
  }
  const handlers = ['e2e.net.1', 'e2e.net.2', 'e2e.agent.multi'];
  const gotKind = async (users, id, kind) => { const got = []; for (const u of users) if ((await notifications(u)).some(n => n.ticket_id === id && n.kind === kind)) got.push(u); return got; };

  test('SLA-03: Phiếu dùng ≥80% SLA sinh cảnh báo, Agent và Manager nhận thông báo', async ({ e }) => {
    if (!(await serviceToken())) { test.info().annotations.push({ type: 'blocked', description: 'Không lấy được token dịch vụ tự động hóa' }); test.skip(true, 'blocked'); }
    const t = await nearDue('SLA-03', 20, 4);
    const r = await systemApi('POST', '/sla/evaluate', {}); e.note(`sla/evaluate → ${r.status}, đưa vào hàng đợi ${r.data?.queued}`);
    expect(r.status).toBe(200);
    expect(await poll(async () => (await gotKind(handlers, t.id, 'sla_warning')).length > 0, { timeout: 20_000 })).toBeTruthy();
    e.note('Agent nhận: ' + (await gotKind(handlers, t.id, 'sla_warning')).join(', '));
    expect((await gotKind(['e2e.mgr.hc', 'e2e.mgr.kt'], t.id, 'sla_warning')).length).toBeGreaterThan(0);
    expect(await gotKind(['e2e.admin.1'], t.id, 'sla_warning'), 'Admin không nhận cảnh báo 80%').toEqual([]);
    expect(await gotKind(['e2e.sup.1', 'e2e.idt.1'], t.id, 'sla_warning'), 'nhóm khác không nhận').toEqual([]);
    await e.as('e2e.net.1', '/tickets/' + t.id);
  });

  test('SLA-04: Phiếu quá hạn sinh sự kiện quá hạn; Agent, Manager, Admin nhận thông báo; cờ quá hạn giữ nguyên', async ({ e }) => {
    if (!(await serviceToken())) { test.info().annotations.push({ type: 'blocked', description: 'Không lấy được token dịch vụ tự động hóa' }); test.skip(true, 'blocked'); }
    const t = await nearDue('SLA-04', 30, -6);
    const r = await systemApi('POST', '/sla/evaluate', {}); expect(r.status).toBe(200);
    expect(await poll(async () => (await ticketOf('e2e.admin.1', t.id)).sla_breached === true, { timeout: 20_000 })).toBeTruthy();
    expect(await poll(async () => (await gotKind(handlers, t.id, 'sla_breached')).length > 0, { timeout: 20_000 })).toBeTruthy();
    expect((await gotKind(['e2e.mgr.hc', 'e2e.mgr.kt'], t.id, 'sla_breached')).length).toBeGreaterThan(0);
    const adminGot = await poll(async () => (await gotKind(['e2e.admin.1', 'e2e.admin.2'], t.id, 'sla_breached')).length > 0, { timeout: 20_000 });
    e.note(`Admin nhận thông báo quá hạn: ${adminGot ? 'có' : 'KHÔNG'}`); expect(adminGot).toBeTruthy();
    const flag = (await ticketOf('e2e.admin.1', t.id)).sla_breached_at; await systemApi('POST', '/sla/evaluate', {});
    expect((await ticketOf('e2e.admin.1', t.id)).sla_breached_at).toBe(flag); e.note('Cờ quá hạn không bị đặt lại sau lần đánh giá thứ hai');
    await e.as('e2e.mgr.hc', '/tickets/' + t.id);
  });

  test('SLA-05: Bộ lọc quá hạn và sắp quá hạn khớp trạng thái thực', async ({ e }) => {
    const t = await nearDue('SLA-05', 20, 4);
    const risk = (await api('e2e.net.1', 'GET', '/tickets?sla=at_risk&limit=100')).data.data;
    const breached = (await api('e2e.net.1', 'GET', '/tickets?sla=breached&limit=100')).data.data;
    e.note(`at_risk=${risk.length}, breached=${breached.length}; phiếu thử trong at_risk: ${risk.some(x => x.id === t.id)}`);
    expect(risk.some(x => x.id === t.id)).toBeTruthy();
    expect(breached.every(x => x.sla_breached || new Date(x.sla_due_at) < new Date())).toBeTruthy();
    const page = await e.as('e2e.net.1', '/work-queue'); await expect(page.getByText(/sắp quá hạn/).first()).toBeVisible();
  });
});
