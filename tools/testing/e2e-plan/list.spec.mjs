// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { test, expect, api, makeTicket, PRE, cfg, poll , openFilters } from './kit.mjs';

const mine = async user => (await api(user, 'GET', '/my-requests?limit=100')).data?.data ?? [];
const titleOf = x => x.title ?? x.name;

test.describe('E2E-LS', () => {
  test('LS-01: "Phiếu của tôi" chỉ có phiếu và đề nghị của chính mình', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'software', 'LS-01 của EA');
    const page = await e.as('e2e.emp.a', '/phieu-cua-toi');
    await expect(page.getByText(t.title).first()).toBeVisible();
    const list = await mine('e2e.emp.a');
    expect(list.length).toBeGreaterThan(0);
    e.note(`EA có ${list.length} mục; tất cả của EA: ${list.every(x => !x.requester_id || x.requester_id === t.requester_id)}`);
    expect(list.every(x => !x.requester_id || x.requester_id === t.requester_id)).toBeTruthy();
  });

  test('LS-02: Hai Employee không thấy phiếu của nhau', async ({ e }) => {
    const a = await makeTicket('e2e.emp.a', 'software', 'LS-02 EA');
    const b = await makeTicket('e2e.emp.b', 'software', 'LS-02 EB');
    const la = (await mine('e2e.emp.a')).map(titleOf), lb = (await mine('e2e.emp.b')).map(titleOf);
    expect(la).toContain(a.title); expect(la).not.toContain(b.title);
    expect(lb).toContain(b.title); expect(lb).not.toContain(a.title);
    const page = await e.as('e2e.emp.b', '/phieu-cua-toi');
    await expect(page.getByText(b.title).first()).toBeVisible();
    await expect(page.getByText(a.title)).toHaveCount(0);
    e.note('Danh sách của EA và EB tách biệt hoàn toàn (API và giao diện)');
  });

  for (const [id, user] of [['LS-03a', 'e2e.net.1'], ['LS-03b', 'e2e.mgr.hc'], ['LS-03c', 'e2e.admin.1']]) {
    test(`${id}: ${user} thấy toàn bộ phiếu ở Danh sách phiếu`, async ({ e }) => {
      const a = await makeTicket('e2e.emp.a', 'software', 'LS-03'); const b = await makeTicket('e2e.emp.b', 'hardware', 'LS-03');
      const r = await api(user, 'GET', '/tickets?limit=100&sort=newest');
      const titles = (r.data?.data ?? []).map(x => x.title);
      expect(titles).toContain(a.title); expect(titles).toContain(b.title);
      const page = await e.as(user, '/tickets');
      await expect(page.getByRole('heading', { name: 'Danh sách phiếu', level: 1 })).toBeVisible();
      await expect.poll(() => page.locator('main tbody tr').count(), { timeout: 20_000 }).toBeGreaterThan(0);
      e.note(`API trả ${r.data.data.length} phiếu, gồm cả phiếu của EA và EB`);
    });
  }

  test('LS-04: Tìm kiếm theo tiêu đề, mã phiếu, người yêu cầu', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'vpn', 'LS-04 tìm kiếm duy nhất' + Date.now() % 1e6);
    const key = t.title.split(' ').slice(-1)[0];
    for (const [name, q] of [['tiêu đề', key], ['mã phiếu', t.id.slice(0, 8)], ['người yêu cầu', 'e2e.emp.a']]) {
      const r = await api('e2e.net.1', 'GET', `/tickets?limit=100&q=${encodeURIComponent(q)}`);
      const hit = (r.data?.data ?? []).some(x => x.id === t.id);
      e.note(`Tìm theo ${name} ("${q}") → ${hit ? 'thấy' : 'KHÔNG thấy'}`);
      expect(hit, name).toBeTruthy();
    }
    expect(((await api('e2e.net.1', 'GET', '/tickets?q=khong-ton-tai-' + Date.now())).data?.data ?? []).length).toBe(0);
    await poll(async () => (await api('e2e.net.1', 'GET', `/tickets/${t.id}`)).data?.status === 'assigned', { timeout: 40_000 });
    const page = await e.as('e2e.net.1', '/work-queue');
    await page.getByRole('button', { name: /Nhóm của tôi · Chưa nhận/ }).click(); await page.waitForTimeout(1500);
    await openFilters(page); await page.getByPlaceholder(/Tìm tiêu đề/).fill(key);
    await page.waitForTimeout(2500);
    await expect(page.getByText(t.title).first()).toBeVisible();
    await openFilters(page); await page.getByPlaceholder(/Tìm tiêu đề/).fill('khong-ton-tai-xyz-123');
    await page.waitForTimeout(2000);
    await expect(page.getByText(t.title)).toHaveCount(0);
  });

  test('LS-05: Lọc theo trạng thái, ưu tiên, SLA và sắp xếp', async ({ e }) => {
    const t = await makeTicket('e2e.mgr.hc', 'software', 'LS-05 ưu tiên cao', { priority: 'high' });
    const q = async s => ((await api('e2e.net.1', 'GET', '/tickets?limit=100&' + s)).data?.data ?? []);
    const byPriority = await q('priority=high'); expect(byPriority.every(x => x.priority === 'high')).toBeTruthy(); expect(byPriority.some(x => x.id === t.id)).toBeTruthy();
    const byStatus = await q('status=pending_approval'); expect(byStatus.length).toBeGreaterThan(0); expect(byStatus.every(x => x.status === 'pending_approval')).toBeTruthy();
    for (const s of ['sla=breached', 'sla=at_risk', 'sort=sla_due', 'sort=newest']) { const r = await api('e2e.net.1', 'GET', '/tickets?limit=5&' + s); expect(r.status, s).toBe(200); }
    e.note(`priority=high: ${byPriority.length} phiếu; status=pending_approval: ${byStatus.length} phiếu; các bộ lọc sla/sort đều 200`);
    const page = await e.as('e2e.net.1', '/work-queue'); await expect(page.getByText(/quá hạn SLA/).first()).toBeVisible();
  });

  test('LS-06: Ký tự đặc biệt trong ô tìm kiếm không gây lỗi', async ({ e }) => {
    for (const q of ['%', '_', '\\', "'", '"; DROP TABLE tickets; --', '%_\\\'']) {
      const r = await api('e2e.net.1', 'GET', '/tickets?limit=5&q=' + encodeURIComponent(q));
      e.note(`q=${JSON.stringify(q)} → ${r.status}`);
      expect(r.status, q).toBe(200);
    }
    const all = (await api('e2e.net.1', 'GET', '/tickets?limit=100&q=' + encodeURIComponent('%'))).data.data;
    const every = (await api('e2e.net.1', 'GET', '/tickets?limit=100')).data.data;
    e.note(`q="%" trả ${all.length} dòng / tổng ${every.length} — "%" được hiểu là ký tự thường`);
    expect(all.length).toBeLessThan(every.length);
  });

  test('LS-07: Phân trang danh sách', async ({ e }) => {
    const page = await e.as('e2e.net.1', '/tickets');
    const first = await page.locator('main tbody tr').first().innerText();
    const rows1 = await page.locator('main tbody tr').count();
    await page.getByRole('button', { name: 'Trang sau' }).click(); await page.waitForTimeout(2000);
    const second = await page.locator('main tbody tr').first().innerText();
    e.note(`Trang 1: ${rows1} dòng; dòng đầu trang 2 khác trang 1: ${first !== second}`);
    expect(second).not.toBe(first);
    await page.getByRole('button', { name: 'Trang trước' }).click(); await page.waitForTimeout(1500);
    expect(await page.locator('main tbody tr').first().innerText()).toBe(first);
    const r1 = (await api('e2e.net.1', 'GET', '/tickets?limit=25&offset=0')).data, r2 = (await api('e2e.net.1', 'GET', '/tickets?limit=25&offset=25')).data;
    expect(r1.data.some(x => r2.data.some(y => y.id === x.id))).toBeFalsy();
  });

  test('LS-08: Chi tiết phiếu hiện đầy đủ thông tin', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'vpn', 'LS-08 chi tiết');
    await poll(async () => (await api('e2e.emp.a', 'GET', `/tickets/${t.id}`)).data?.status === 'assigned', { timeout: 40_000 });
    const page = await e.as('e2e.emp.a', '/tickets/' + t.id);
    await expect(page.locator('main')).toContainText('Network Team', { timeout: 20_000 });
    const text = await page.locator('main').innerText();
    for (const part of [t.title, 'Mô tả sự cố', 'Tiến trình xử lý phiếu', 'Dòng thời gian', 'OpenVPN 4.2', 'Connection timeout', 'Network Team'])
      { e.note(`${text.includes(part) ? '✓' : '✗'} ${part}`); expect(text, part).toContain(part); }
    expect(text).toMatch(/Thời hạn xử lý|SLA/);
  });

  test('LS-09: Dòng thời gian có đủ sự kiện theo thứ tự', async ({ e }) => {
    // Dùng 5 phiếu: thứ tự các sự kiện cùng mốc thời gian có thể thay đổi giữa các phiếu.
    const tickets = await Promise.all([1, 2, 3, 4, 5].map(i => makeTicket('e2e.emp.a', 'software', 'LS-09 timeline ' + i)));
    for (const x of tickets) await poll(async () => (await api('e2e.emp.a', 'GET', `/tickets/${x.id}`)).data?.status === 'assigned', { timeout: 60_000 });
    const all = [];
    for (const x of tickets) all.push((await api('e2e.emp.a', 'GET', `/tickets/${x.id}/events`)).data?.data ?? []);
    const t = tickets[0]; const ev = all[0];
    const chainOf = list => { let cur = 'new'; const bad = []; for (const y of list.filter(z => z.event_type === 'status_changed')) { if (y.payload.from !== cur) bad.push(`${y.payload.from}→${y.payload.to}`); cur = y.payload.to; } return bad; };
    const brokenTickets = all.filter(list => chainOf(list).length).length;
    e.note(`Số phiếu có dòng thời gian sai thứ tự chuyển trạng thái: ${brokenTickets}/5`);
    e.note('Sự kiện: ' + ev.map(x => x.event_type).join(' → '));
    expect(ev.length).toBeGreaterThanOrEqual(3);
    expect(ev[0].event_type).toBe('created');
    const times = ev.map(x => +new Date(x.created_at)); expect([...times].sort((a, b) => a - b)).toEqual(times);
    // Chuỗi chuyển trạng thái phải liền mạch: mỗi sự kiện bắt đầu từ trạng thái mà sự kiện trước đã chuyển tới.
    e.note('Ví dụ chuỗi trả về: ' + ev.filter(x => x.event_type === 'status_changed').map(x => `${x.payload.from}→${x.payload.to}`).join(', '));
    expect(brokenTickets, 'dòng thời gian phải theo đúng thứ tự chuyển trạng thái (các sự kiện cùng mốc thời gian bị đảo thứ tự)').toBe(0);
    const page = await e.as('e2e.emp.a', '/tickets/' + t.id);
    await expect(page.getByRole('heading', { name: /Dòng thời gian/ })).toBeVisible();
  });

  test('LS-10: Mở phiếu không tồn tại', async ({ e }) => {
    const page = await e.as('e2e.emp.a', '/tickets/00000000-0000-4000-8000-000000000000');
    const text = await page.locator('main').innerText();
    e.note(text.replace(/\s+/g, ' ').slice(0, 140));
    expect(text).toMatch(/không tìm thấy|không có quyền|không tồn tại/i);
    const r = await api('e2e.emp.a', 'GET', '/tickets/00000000-0000-4000-8000-000000000000'); expect([403, 404]).toContain(r.status);
    const bad = await api('e2e.emp.a', 'GET', '/tickets/khong-phai-uuid'); expect([400, 404]).toContain(bad.status);
  });
});
