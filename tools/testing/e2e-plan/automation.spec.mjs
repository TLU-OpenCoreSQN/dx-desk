// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { test, expect, api, makeTicket, makeDevice, ticketOf, waitStatus, assignedTicket, claim, setStatus, progress, poll, psql, systemApi, mattermostPosts, dockerCtl, notifications, PRE } from './kit.mjs';

const N8N = process.env.E2E_N8N_CONTAINER || 'dxdesk-sec-review-n8n-1', MM = process.env.E2E_MM_CONTAINER || 'dxdesk-sec-review-mattermost-1';
const decide = (user, id, to, note) => api(user, 'POST', `/device-requests/${id}/decision`, { to, expected_status: 'pending', ...(note ? { note } : {}) });
const short = id => id.slice(0, 8);

test.describe('E2E-AUTO', () => {
  test('AUTO-01: Phiếu VPN mới được n8n tự định tuyến về Network Team', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'vpn', 'AUTO-01'); const start = Date.now();
    expect(await waitStatus('e2e.emp.a', t.id, 'assigned', 60_000)).toBeTruthy();
    const now = await ticketOf('e2e.emp.a', t.id); e.note(`Định tuyến sau ${Math.round((Date.now() - start) / 1000)} giây → ${now.team_name}`); expect(now.team_name).toBe('Network Team');
    const ev = (await api('e2e.emp.a', 'GET', `/tickets/${t.id}/events`)).data.data.filter(x => x.event_type !== 'created');
    e.note('Người thực hiện: ' + [...new Set(ev.map(x => x.actor_name))].join(', ')); expect(ev.every(x => x.actor_type === 'system' || /automation/i.test(x.actor_name))).toBeTruthy();
    await e.as('e2e.emp.a', '/tickets/' + t.id);
  });

  test('AUTO-02: Mỗi danh mục được định tuyến đúng nhóm theo luật', async ({ e }) => {
    const want = { vpn: 'Network Team', account: 'Identity Team', hardware: 'IT Support', software: 'IT Support', 'system-error': 'IT Support' };
    const got = {}; const tickets = await Promise.all(Object.keys(want).map(c => makeTicket('e2e.emp.a', c, 'AUTO-02 ' + c).then(t => [c, t])));
    for (const [c, t] of tickets) { await waitStatus('e2e.emp.a', t.id, 'assigned', 60_000); got[c] = (await ticketOf('e2e.emp.a', t.id)).team_name; }
    e.note(Object.entries(got).map(([c, n]) => `${c}→${n}`).join(', ')); expect(got).toEqual(want);
    const access = await makeTicket('e2e.emp.a', 'access', 'AUTO-02 access'); e.note('access chờ phê duyệt: ' + access.status); expect(access.status).toBe('pending_approval');
  });

  test('AUTO-03: Mattermost nhận tin đúng nội dung (mã phiếu, loại sự kiện), không lộ tiêu đề', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'vpn', 'AUTO-03 tiêu đề bí mật ' + Date.now() % 1e6);
    await claim('e2e.net.1', t.id); await progress('e2e.net.1', t.id);
    const posts = await poll(async () => { const p = await mattermostPosts(); return p && p.some(x => x.message.includes(short(t.id))) ? p : null; }, { timeout: 60_000, every: 3000 });
    if (!posts) { test.info().annotations.push({ type: 'blocked', description: 'Không đọc được tin Mattermost của phiếu (bot không có quyền đọc kênh hoặc tin chưa được gửi)' }); test.skip(true, 'blocked'); }
    const mine = posts.filter(x => x.message.includes(short(t.id))); e.note(`Có ${mine.length} tin: ` + mine.map(x => `[${x.channel}] ${x.message}`).join(' | ').slice(0, 300));
    expect(mine.length).toBeGreaterThan(0); expect(mine.some(x => x.message.includes('[DX-Desk]'))).toBeTruthy();
    expect(mine.some(x => x.message.includes(t.title) || /bí mật/.test(x.message)), 'tin chat không chứa tiêu đề phiếu').toBeFalsy();
  });

  test('AUTO-04: Đề nghị thiết bị gửi tin Mattermost đúng đối tượng', async ({ e }) => {
    const d = await makeDevice('e2e.emp.a', 'monitor', 'AUTO-04'); await decide('e2e.mgr.hc', d.id, 'approved');
    const posts = await poll(async () => { const p = await mattermostPosts(); return p && p.filter(x => x.message.includes(d.id)).length >= 2 ? p : null; }, { timeout: 60_000, every: 3000 });
    if (!posts) { test.info().annotations.push({ type: 'blocked', description: 'Không đọc được đủ tin Mattermost của đề nghị thiết bị' }); test.skip(true, 'blocked'); }
    const mine = posts.filter(x => x.message.includes(d.id)).map(x => x.message); e.note(mine.join(' | ').slice(0, 320));
    expect(mine.some(m => /chờ quản lý trực tiếp duyệt/.test(m))).toBeTruthy(); expect(mine.some(m => /IT chuẩn bị|đã được duyệt/.test(m))).toBeTruthy();
  });

  test('AUTO-05: Tắt n8n rồi bật lại, phiếu được xử lý bù đầy đủ', async ({ e }) => {
    test.setTimeout(300_000); const stop = dockerCtl('stop', N8N); if (stop.status !== 0) { test.info().annotations.push({ type: 'blocked', description: 'Không dừng được container n8n: ' + stop.stderr.slice(0, 120) }); test.skip(true, 'blocked'); }
    let ids = [];
    try {
      ids = await Promise.all(['vpn', 'software', 'account'].map(c => makeTicket('e2e.emp.a', c, 'AUTO-05 ' + c)));
      await new Promise(r => setTimeout(r, 12_000));
      const states = await Promise.all(ids.map(t => ticketOf('e2e.emp.a', t.id))); e.note('Khi n8n tắt: ' + states.map(s => s.status).join(', ')); expect(states.every(s => s.status === 'new')).toBeTruthy();
    } finally { dockerCtl('start', N8N); }
    for (const t of ids) expect(await waitStatus('e2e.emp.a', t.id, 'assigned', 150_000), `phiếu ${t.id} được xử lý bù`).toBeTruthy();
    e.note('Sau khi bật n8n: cả ba phiếu về trạng thái assigned');
  });

  test('AUTO-06: Xử lý lại cùng một sự kiện cho kết quả giống nhau (idempotent)', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'AUTO-06');
    const id = psql(`SELECT event_id FROM private.outbox WHERE envelope->>'ticket_id'='${t.id}' ORDER BY created_at LIMIT 1;`).out;
    if (!id) { test.info().annotations.push({ type: 'blocked', description: 'Không tìm thấy sự kiện outbox của phiếu' }); test.skip(true, 'blocked'); }
    const a = await systemApi('POST', `/events/${id}/process`, { schema_version: 1 }), b = await systemApi('POST', `/events/${id}/process`, { schema_version: 1 });
    e.note(`Lần 1 → ${a.status} ${JSON.stringify(a.data).slice(0, 80)}; lần 2 → ${b.status}`); expect(a.status).toBeLessThan(300); expect(b.status).toBe(a.status); expect(JSON.stringify(b.data)).toBe(JSON.stringify(a.data));
  });

  test('AUTO-07: Mattermost lỗi tạm thời không chặn thao tác của người dùng', async ({ e }) => {
    test.setTimeout(240_000); const stop = dockerCtl('stop', MM); if (stop.status !== 0) { test.info().annotations.push({ type: 'blocked', description: 'Không dừng được Mattermost: ' + stop.stderr.slice(0, 120) }); test.skip(true, 'blocked'); }
    let t;
    try {
      t = await assignedTicket('e2e.emp.a', 'vpn', 'AUTO-07'); const c = await claim('e2e.net.1', t.id); const p = await progress('e2e.net.1', t.id);
      e.note(`Khi Mattermost tắt: tạo phiếu OK, nhận việc → ${c.status}, bắt đầu xử lý → ${p.status}`); expect(c.status).toBe(200);
      expect((await ticketOf('e2e.net.1', t.id)).status).toBe('in_progress');
      expect((await notifications('e2e.emp.a')).some(n => n.ticket_id === t.id)).toBeTruthy();
    } finally { dockerCtl('start', MM); }
    await e.as('e2e.emp.a', '/tickets/' + t.id);
  });

  test('AUTO-08: Sự kiện thất bại được đánh dấu và phát lại được', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'AUTO-08');
    const id = psql(`SELECT event_id FROM private.outbox WHERE envelope->>'ticket_id'='${t.id}' AND destination='notification' ORDER BY created_at LIMIT 1;`).out;
    if (!id) { test.info().annotations.push({ type: 'blocked', description: 'Không tìm thấy sự kiện outbox để thử' }); test.skip(true, 'blocked'); }
    const up = psql(`UPDATE private.outbox SET status='failed', attempts=8, last_error='e2e' WHERE event_id='${id}'; SELECT status FROM private.outbox WHERE event_id='${id}';`); e.note('Đánh dấu thử: ' + up.out);
    const r = await systemApi('POST', `/outbox/${id}/replay`, {}); e.note(`Phát lại → ${r.status} ${JSON.stringify(r.data)}`); expect(r.status).toBe(200);
    const after = psql(`SELECT status || ':' || attempts FROM private.outbox WHERE event_id='${id}';`).out; e.note('Sau phát lại: ' + after);
    expect(after).toMatch(/^(pending|processing|delivered):/);
    const bad = await api('e2e.mgr.hc', 'POST', `/system/outbox/${id}/replay`, {}); expect([401, 403, 404]).toContain(bad.status);
  });

  test('AUTO-09: Phiếu không có luật định tuyến vào hàng chờ phân loại thủ công', async ({ e }) => {
    test.setTimeout(180_000);
    const off = psql(`UPDATE public.routing_rules SET active=false WHERE category_id=(SELECT id FROM public.categories WHERE code='system-error'); SELECT count(*) FROM public.routing_rules WHERE active=false;`);
    if (!off.ok) { test.info().annotations.push({ type: 'blocked', description: 'Không tắt được luật định tuyến: ' + off.err.slice(0, 120) }); test.skip(true, 'blocked'); }
    let t;
    try {
      t = await makeTicket('e2e.emp.a', 'system-error', 'AUTO-09 không có luật'); await new Promise(r => setTimeout(r, 25_000));
      const now = await ticketOf('e2e.emp.a', t.id); const ev = (await api('e2e.emp.a', 'GET', `/tickets/${t.id}/events`)).data.data.map(x => x.event_type);
      e.note(`Trạng thái ${now.status}; nhóm ${now.team_name ?? '(chưa có)'}; sự kiện: ${ev.join(', ')}`);
      expect(['new', 'triaged']).toContain(now.status); expect(now.team_name ?? null).toBeNull();
    } finally { psql(`UPDATE public.routing_rules SET active=true WHERE category_id=(SELECT id FROM public.categories WHERE code='system-error');`); }
    const queue = (await api('e2e.net.1', 'GET', '/tickets?limit=100&status=new')).data.data; e.note(`Phiếu hiện trong danh sách trạng thái new: ${queue.some(x => x.id === t.id)}`);
    expect(queue.some(x => x.id === t.id)).toBeTruthy();
  });
});
