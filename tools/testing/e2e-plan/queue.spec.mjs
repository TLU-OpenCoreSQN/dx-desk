// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { test, expect, api, makeTicket, ticketOf, assignedTicket, claim, setStatus, notifications, poll, NOTE, psqlBypass , openFilters } from './kit.mjs';

const TEAM = { network: '30000000-0000-4000-8000-000000000001', identity: '30000000-0000-4000-8000-000000000002', support: '30000000-0000-4000-8000-000000000003' };
const count = async (user, qs) => { const r = await api(user, 'GET', '/tickets?limit=1&' + qs); return r.data?.total ?? r.data?.data?.length ?? 0; };

test.describe('E2E-Q', () => {
  test('Q-01: Các tab Đang phụ trách / Chưa nhận / Đã nhận khớp số liệu API', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'vpn', 'Q-01');
    const page = await e.as('e2e.net.1', '/work-queue');
    const tab = async label => (await page.getByRole('button', { name: label }).first().innerText()).replace(/\s+/g, ' ');
    await expect.poll(async () => /\d/.test(await tab('Chưa nhận')) && /\d/.test(await tab('Đã nhận')), { timeout: 20_000 }).toBeTruthy();
    const aria = [await tab('Đang phụ trách'), await tab('Chưa nhận'), await tab('Đã nhận')];
    e.note('Tab: ' + JSON.stringify(aria));
    const n = label => Number((aria.find(x => x.includes(label)) ?? '').match(/(\d+)/)?.[1]);
    const unassigned = (await api('e2e.net.1', 'GET', `/tickets?queue=team_unassigned&limit=100&team_id=${TEAM.network}`)).data.data;
    e.note(`Chưa nhận: giao diện ${n('Nhóm của tôi · Chưa nhận')} — API ${unassigned.length}`);
    expect(unassigned.some(x => x.id === t.id)).toBeTruthy();
    expect(n('Nhóm của tôi · Chưa nhận')).toBeGreaterThan(0);
    expect(n('Đang phụ trách')).toBe((await api('e2e.net.1', 'GET', '/tickets?queue=my_open&limit=100')).data.data.length);
  });

  test('Q-02: Agent nhận việc trên giao diện, phiếu sang Đang phụ trách và Employee được báo', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'vpn', 'Q-02');
    const page = await e.as('e2e.net.2', '/work-queue');
    await page.getByRole('button', { name: /Nhóm của tôi · Chưa nhận/ }).click(); await page.waitForTimeout(1200);
    await openFilters(page); await page.getByPlaceholder(/Tìm tiêu đề/).fill(t.title.split(' ').slice(-2).join(' ')); await page.waitForTimeout(2000);
    await page.getByRole('button', { name: 'Nhận xử lý' }).first().click();
    await expect.poll(async () => (await ticketOf('e2e.net.2', t.id)).assignee_name, { timeout: 20_000 }).toBeTruthy();
    const now = await ticketOf('e2e.net.2', t.id); e.note(`Người phụ trách: ${now.assignee_name}; trạng thái ${now.status}`);
    await page.getByRole('button', { name: /^Đang phụ trách/ }).click(); await page.waitForTimeout(1500);
    await expect(page.getByText(t.title).first()).toBeVisible();
    expect(await poll(async () => (await notifications('e2e.emp.a')).some(n => n.ticket_id === t.id && n.kind === 'ticket_assigned_requester'), { timeout: 15_000 })).toBeTruthy();
  });

  test('Q-03: Hai Agent cùng nhận một phiếu, chỉ một người thắng', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'Q-03');
    const [a, b] = await Promise.all([claim('e2e.sup.1', t.id), claim('e2e.sup.2', t.id)]);
    e.note(`sup.1 → ${a.status}, sup.2 → ${b.status}`);
    expect([a.status, b.status].filter(s => s === 200).length).toBe(1);
    expect([a.status, b.status].find(s => s !== 200)).toBeGreaterThanOrEqual(400);
    const loser = a.status === 200 ? 'e2e.sup.2' : 'e2e.sup.1';
    const page = await e.as(loser, '/work-queue'); await page.waitForTimeout(500);
  });

  test('Q-04: Agent không nhận được phiếu của nhóm khác', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'hardware', 'Q-04');
    const r = await claim('e2e.net.1', t.id); e.note(`Network Team nhận phiếu của IT Support → ${r.status}`);
    expect([403, 404, 409, 422]).toContain(r.status);
    const unassigned = (await api('e2e.net.1', 'GET', `/tickets?queue=team_unassigned&limit=100`)).data.data;
    expect(unassigned.some(x => x.id === t.id)).toBeFalsy();
    const page = await e.as('e2e.net.1', '/work-queue'); await page.getByRole('button', { name: /Nhóm của tôi · Chưa nhận/ }).click(); await page.waitForTimeout(1200);
    await expect(page.getByText(t.title)).toHaveCount(0);
  });

  test('Q-05: Chuyển giữa bảng danh sách và Kanban cùng dữ liệu', async ({ e }) => {
    const page = await e.as('e2e.net.1', '/work-queue');
    await page.getByRole('button', { name: 'Kanban luồng việc' }).click(); await page.waitForTimeout(2000);
    const text = await page.locator('main').innerText();
    e.note('Kanban: ' + text.replace(/\s+/g, ' ').slice(0, 200));
    expect(text).toMatch(/Chưa nhận|Đã phân công|Đang xử lý|Chờ/);
    await page.getByRole('button', { name: 'Bảng danh sách' }).click(); await page.waitForTimeout(1500);
    await expect(page.getByRole('button', { name: /^Đang phụ trách/ })).toBeVisible();
  });

  test('Q-06: Agent nhiều nhóm xem được từng nhóm riêng', async ({ e }) => {
    const nu = await assignedTicket('e2e.emp.a', 'vpn', 'Q-06 net'); const su = await assignedTicket('e2e.emp.a', 'software', 'Q-06 sup');
    const get = async team => (await api('e2e.agent.multi', 'GET', `/tickets?queue=team_unassigned&limit=100&team_id=${team}`)).data.data.map(x => x.id);
    const net = await get(TEAM.network), sup = await get(TEAM.support), idt = await get(TEAM.identity);
    e.note(`Network ${net.length}, Support ${sup.length}, Identity ${idt.length}`);
    expect(net).toContain(nu.id); expect(net).not.toContain(su.id);
    expect(sup).toContain(su.id); expect(sup).not.toContain(nu.id);
    const page = await e.as('e2e.agent.multi', '/work-queue'); await page.getByRole('button', { name: /Nhóm của tôi · Chưa nhận/ }).click(); await page.waitForTimeout(1500);
    await expect(page.locator('select').first()).toBeVisible();
  });

  test('Q-07: Phiếu quá hạn và sắp quá hạn SLA được xếp lên đầu', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'vpn', 'Q-07 gần hạn');
    const shift = psqlBypass(`UPDATE public.tickets SET created_at = now() - interval '20 hours', sla_due_at = now() + interval '4 hours' WHERE id='${t.id}';`);
    if (!shift.ok) { test.info().annotations.push({ type: 'blocked', description: 'Không dựng được phiếu gần hạn: ' + shift.err.slice(0, 160) }); test.skip(true, 'blocked'); }
    const list = (await api('e2e.net.1', 'GET', '/tickets?queue=team_unassigned&sort=sla_due&limit=100')).data.data;
    const now = Date.now(); const ratio = x => (now - +new Date(x.created_at) - Number(x.sla_paused_ms || 0)) / Math.max(1, +new Date(x.sla_due_at) - +new Date(x.created_at));
    const risky = x => x.sla_breached || (!x.waiting_since && ratio(x) >= 0.8);
    const pos = list.findIndex(x => x.id === t.id); const before = list.slice(0, pos); const wrong = before.filter(x => !risky(x));
    e.note(`Phiếu sắp quá hạn (đã dùng ~83% SLA) ở vị trí ${pos + 1}/${list.length}; phiếu đứng trước: ${before.length}, trong đó không phải quá hạn/sắp quá hạn: ${wrong.length}`);
    expect(pos).toBeGreaterThanOrEqual(0); expect(wrong.map(x => x.id), 'phiếu quá hạn/sắp quá hạn phải đứng trước phiếu bình thường').toEqual([]);
    const firstSafe = list.findIndex(x => !risky(x)); if (firstSafe >= 0) expect(pos, 'đứng trước mọi phiếu bình thường').toBeLessThan(firstSafe);
    const page = await e.as('e2e.net.1', '/work-queue'); await page.getByRole('button', { name: /Nhóm của tôi · Chưa nhận/ }).click(); await page.waitForTimeout(1500);
    await expect(page.getByText(/sắp quá hạn/).first()).toBeVisible();
  });

  test('Q-08: Manager thấy hàng chờ phê duyệt và mở được chi tiết', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'access', 'Q-08');
    const page = await e.as('e2e.mgr.hc', '/approvals');
    await expect(page.getByRole('heading', { name: 'Phê duyệt phiếu', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Hỗ trợ', exact: true }).click().catch(() => {}); await page.waitForTimeout(1500);
    await openFilters(page); await page.getByPlaceholder(/Tìm trong hàng đợi/).fill(t.title.split(' ').slice(-2).join(' ')); await page.waitForTimeout(2000);
    await expect(page.getByText(t.title).first()).toBeVisible();
    await page.getByText(t.title).first().click(); await page.waitForTimeout(1500);
    e.note('Mở chi tiết: ' + page.url().replace(/^https?:\/\/[^/]+/, ''));
  });

  test('Q-09: Manager duyệt một phiếu và từ chối một phiếu, người liên quan được báo', async ({ e }) => {
    const ok = await makeTicket('e2e.emp.a', 'access', 'Q-09 duyệt'), no = await makeTicket('e2e.emp.a', 'access', 'Q-09 từ chối');
    expect((await setStatus('e2e.mgr.hc', ok.id, 'assigned')).status).toBe(200);
    expect((await setStatus('e2e.mgr.hc', no.id, 'new', { note: 'Không đủ căn cứ để cấp quyền này.' })).status).toBe(200);
    const both = await Promise.all([ticketOf('e2e.emp.a', ok.id), ticketOf('e2e.emp.a', no.id)]);
    e.note(`Duyệt → ${both[0].status}; từ chối → ${both[1].status}`);
    expect(both.map(x => x.status)).toEqual(['assigned', 'new']);
    expect(await poll(async () => (await notifications('e2e.emp.a')).some(n => n.ticket_id === ok.id), { timeout: 15_000 })).toBeTruthy();
    await e.as('e2e.mgr.hc', '/approvals');
  });

  test('Q-10: Employee và Agent không vào được trang phê duyệt', async ({ e }) => {
    for (const u of ['e2e.emp.a', 'e2e.net.1']) {
      const page = await e.as(u, '/approvals');
      await expect(page.getByRole('heading', { name: 'Phê duyệt phiếu', level: 1 })).toHaveCount(0);
      expect((await api(u, 'GET', '/tickets?queue=pending_approval')).status).toBeGreaterThanOrEqual(200);
    }
    const r = await api('e2e.emp.a', 'GET', '/tickets?queue=pending_approval'); e.note(`Employee gọi hàng chờ phê duyệt → ${r.status}`);
    expect([403, 422, 400]).toContain(r.status);
  });

  test('Q-11: Manager và Agent cùng quyết định một phiếu, chỉ một bên được áp dụng', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'Q-11');
    expect((await setStatus('e2e.sup.1', t.id, 'pending_approval')).status).toBe(200);
    const [a, b] = await Promise.all([setStatus('e2e.mgr.hc', t.id, 'assigned'), setStatus('e2e.sup.2', t.id, 'assigned')]);
    e.note(`Manager → ${a.status}; Agent → ${b.status}`);
    expect([a.status, b.status].filter(s => s === 200).length).toBe(1);
    expect([a.status, b.status].find(s => s !== 200)).toBeGreaterThanOrEqual(400);
  });
});
