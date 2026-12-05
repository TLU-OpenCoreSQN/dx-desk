// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { test, expect, api, makeDevice, deviceTransition, notifications, poll, cfg, PRE } from './kit.mjs';

const get = async (user, id) => ((await api(user, 'GET', '/device-requests?limit=100')).data?.data ?? []).find(x => x.id === id);
const decide = (user, id, to, note) => api(user, 'POST', `/device-requests/${id}/decision`, { to, expected_status: 'pending', ...(note ? { note } : {}) });
const gotKind = async (users, requestId, kind) => { const got = []; for (const u of users) if ((await notifications(u)).some(n => n.request_id === requestId && n.kind === kind)) got.push(u); return got; };
const SUP = ['e2e.sup.1', 'e2e.sup.2', 'e2e.sup.3', 'e2e.agent.multi'];

test.describe('E2E-DEV', () => {
  test('DEV-01: Employee tạo đề nghị laptop trên giao diện', async ({ e }) => {
    const reason = `${PRE} DEV-01 cấp laptop cho nhân viên mới ${Date.now() % 1e8}`;
    const page = await e.as('e2e.emp.a', '/device-requests');
    await page.getByRole('button', { name: 'Gửi yêu cầu mới' }).first().click();
    await page.getByRole('radio', { name: /Laptop/ }).check({ force: true });
    await page.locator('#device-reason').fill(reason);
    await page.getByRole('button', { name: 'Gửi yêu cầu thiết bị' }).click();
    const found = await poll(async () => ((await api('e2e.emp.a', 'GET', '/device-requests?limit=100')).data?.data ?? []).find(x => x.reason === reason), { timeout: 15_000 });
    expect(found, 'đề nghị được tạo').toBeTruthy();
    e.note(`Trạng thái ${found.status}, đơn vị ${found.department}, số lượng ${found.quantity}`);
    expect(found.status).toBe('pending'); expect(found.department).toBe('phong-hanh-chinh');
    await page.waitForTimeout(1500);
    await expect(page.getByRole('list').getByText('Laptop').first()).toBeVisible();
  });

  test('DEV-02: Loại "Thiết bị khác" bắt buộc có tên (2–120 ký tự)', async ({ e }) => {
    const base = { device_type: 'other', reason: `${PRE} DEV-02 thiết bị khác ${Date.now() % 1e8}`, quantity: 1 };
    for (const [name, extra, ok] of [['không tên', {}, false], ['tên 1 ký tự', { device_name: 'a' }, false], ['tên 2 ký tự', { device_name: 'Hộp' }, true], ['tên 121 ký tự', { device_name: 'a'.repeat(121) }, false], ['tên 120 ký tự', { device_name: 'b'.repeat(120) }, true]]) {
      const r = await api('e2e.emp.a', 'POST', '/device-requests', { ...base, ...extra }); e.note(`${name} → ${r.status}`); expect(r.status === 201, name).toBe(ok);
    }
    const page = await e.as('e2e.emp.a', '/device-requests'); await page.getByRole('button', { name: 'Gửi yêu cầu mới' }).first().click();
    await page.getByRole('radio', { name: /khác/i }).check({ force: true }); await page.waitForTimeout(500);
    await expect(page.locator('input[name="device-name"], #device-name').first()).toBeVisible();
  });

  test('DEV-03: Biên số lượng 0/1/10/11 và lý do 9/10 ký tự', async ({ e }) => {
    const mk = (quantity, reason) => api('e2e.emp.a', 'POST', '/device-requests', { device_type: 'mouse', reason, quantity });
    for (const [name, p, ok] of [['số lượng 0', mk(0, PRE + ' DEV-03 sl0 đủ dài'), false], ['số lượng 1', mk(1, PRE + ' DEV-03 sl1 đủ dài'), true], ['số lượng 10', mk(10, PRE + ' DEV-03 sl10 đủ dài'), true],
      ['số lượng 11', mk(11, PRE + ' DEV-03 sl11 đủ dài'), false], ['lý do 9', mk(1, 'r'.repeat(9)), false], ['lý do 10', mk(1, 'r'.repeat(10)), true]]) {
      const r = await p; e.note(`${name} → ${r.status}`); expect(r.status === 201, name).toBe(ok);
    }
  });

  test('DEV-04: Manager cùng đơn vị duyệt đề nghị trên giao diện; IT Support và người gửi được báo', async ({ e }) => {
    const d = await makeDevice('e2e.emp.a', 'monitor', 'DEV-04 duyệt');
    const page = await e.as('e2e.mgr.hc', '/approvals?loai=device');
    const card = page.locator('li, article, div').filter({ hasText: d.reason }).filter({ has: page.getByRole('button', { name: 'Duyệt yêu cầu' }) }).last();
    // Hàng chờ phân trang, cũ nhất trước: đề nghị mới có thể nằm ở các trang sau.
    let pages = 1;
    for (; pages < 8; pages++) {
      await page.waitForTimeout(1500);
      if (await card.isVisible().catch(() => false)) break;
      const next = page.getByRole('button', { name: /Trang sau|Sau$/ }).first();
      if (!(await next.count()) || (await next.isDisabled())) break;
      await next.click();
    }
    e.note(`Đề nghị mới nằm ở trang ${pages} của hàng chờ duyệt thiết bị (hàng chờ sắp cũ nhất trước, không có ô tìm kiếm)`);
    await expect(card).toBeVisible({ timeout: 20_000 });
    await card.getByRole('button', { name: 'Duyệt yêu cầu' }).click();
    const confirm = page.getByRole('button', { name: /Duyệt yêu cầu|Xác nhận/ }).last();
    if (await page.getByRole('dialog').count()) await page.getByRole('dialog').getByRole('button', { name: /Duyệt|Xác nhận/ }).last().click().catch(() => {});
    await expect.poll(async () => (await get('e2e.emp.a', d.id))?.status, { timeout: 20_000 }).toBe('approved');
    const sup = await poll(async () => (await gotKind(SUP, d.id, 'device_approved')).length === SUP.length, { timeout: 15_000 });
    e.note(`IT Support nhận đủ: ${sup}; người gửi nhận: ${(await gotKind(['e2e.emp.a'], d.id, 'device_approved')).length === 1}`);
    expect(sup).toBeTruthy(); expect((await gotKind(['e2e.emp.a'], d.id, 'device_approved')).length).toBe(1);
  });

  test('DEV-05: Manager khác đơn vị không thấy và không duyệt được', async ({ e }) => {
    const d = await makeDevice('e2e.emp.a', 'keyboard', 'DEV-05');
    const list = (await api('e2e.mgr.kt', 'GET', '/device-requests/approvals?limit=100')).data?.data ?? [];
    e.note(`Manager Kế toán thấy ${list.length} đề nghị chờ duyệt, có đề nghị của Hành chính: ${list.some(x => x.id === d.id)}`);
    expect(list.some(x => x.id === d.id)).toBeFalsy();
    const r = await decide('e2e.mgr.kt', d.id, 'approved'); e.note(`Duyệt chéo đơn vị → ${r.status}`); expect([403, 404, 409, 422]).toContain(r.status);
    expect((await get('e2e.emp.a', d.id)).status).toBe('pending');
    await e.as('e2e.mgr.kt', '/approvals?loai=device');
  });

  test('DEV-06: Từ chối bắt buộc lý do 5–2000 ký tự; người gửi nhận thông báo', async ({ e }) => {
    const d = await makeDevice('e2e.emp.a', 'mouse', 'DEV-06');
    for (const [name, note] of [['thiếu lý do', undefined], ['4 ký tự', 'abcd']]) { const r = await decide('e2e.mgr.hc', d.id, 'rejected', note); e.note(`${name} → ${r.status}`); expect([400, 422]).toContain(r.status); }
    const ok = await decide('e2e.mgr.hc', d.id, 'rejected', 'Thiết bị này không nằm trong định mức.'); e.note(`Lý do hợp lệ → ${ok.status}`); expect([200, 201]).toContain(ok.status);
    expect(await poll(async () => (await gotKind(['e2e.emp.a'], d.id, 'device_rejected')).length === 1, { timeout: 15_000 })).toBeTruthy();
    const page = await e.as('e2e.emp.a', '/phieu-cua-toi'); await page.getByRole('button', { name: 'Thiết bị', exact: true }).click(); await page.waitForTimeout(1500);
  });

  test('DEV-07: Manager không tự duyệt đề nghị của chính mình', async ({ e }) => {
    const d = await makeDevice('e2e.mgr.hc', 'laptop', 'DEV-07 tự duyệt');
    const r = await decide('e2e.mgr.hc', d.id, 'approved'); e.note(`Tự duyệt → ${r.status} ${JSON.stringify(r.data).slice(0, 100)}`);
    expect([403, 409, 422]).toContain(r.status);
    expect((await get('e2e.mgr.hc', d.id)).status).toBe('pending');
  });

  test('DEV-08: IT chuẩn bị rồi bàn giao; người gửi nhận thông báo đã bàn giao', async ({ e }) => {
    const d = await makeDevice('e2e.emp.a', 'laptop', 'DEV-08 bàn giao'); expect((await decide('e2e.mgr.hc', d.id, 'approved')).status).toBeLessThan(300);
    const bad = await deviceTransition('e2e.emp.a', d.id, 'preparing'); e.note(`Employee chuẩn bị → ${bad.status}`); expect(bad.status).toBeGreaterThanOrEqual(400);
    const skip = await deviceTransition('e2e.sup.1', d.id, 'handed_over'); e.note(`Bỏ qua bước chuẩn bị → ${skip.status}`); expect(skip.status).toBeGreaterThanOrEqual(400);
    const p = await deviceTransition('e2e.sup.1', d.id, 'preparing'); e.note(`Chuẩn bị → ${p.status}`); expect(p.status).toBeLessThan(300);
    const h = await deviceTransition('e2e.sup.1', d.id, 'handed_over'); e.note(`Bàn giao → ${h.status}`); expect(h.status).toBeLessThan(300);
    expect((await get('e2e.emp.a', d.id)).status).toBe('handed_over');
    expect(await poll(async () => (await gotKind(['e2e.emp.a'], d.id, 'device_handed_over')).length === 1, { timeout: 15_000 })).toBeTruthy();
    await e.as('e2e.emp.a', '/phieu-cua-toi');
  });

  test('DEV-09: Tải biên bản bàn giao PDF; người khác không tải được', async ({ e }) => {
    const d = await makeDevice('e2e.emp.a', 'laptop', 'DEV-09 biên bản'); await decide('e2e.mgr.hc', d.id, 'approved');
    await deviceTransition('e2e.sup.1', d.id, 'preparing'); await deviceTransition('e2e.sup.1', d.id, 'handed_over');
    const r = await api('e2e.emp.a', 'POST', `/device-requests/${d.id}/handover-url`, {}); e.note(`Xin liên kết biên bản → ${r.status}`); expect(r.status).toBeLessThan(300);
    const pdf = await fetch(cfg.base + (r.data.url ?? r.data.download_url)); const bytes = Buffer.from(await pdf.arrayBuffer());
    e.note(`Tải biên bản: ${pdf.status}, ${pdf.headers.get('content-type')}, ${bytes.length} byte, đầu tệp ${bytes.subarray(0, 5).toString()}`);
    expect(pdf.status).toBe(200); expect(bytes.subarray(0, 4).toString()).toBe('%PDF');
    const other = await api('e2e.emp.b', 'POST', `/device-requests/${d.id}/handover-url`, {}); e.note(`Người khác xin liên kết → ${other.status}`); expect([403, 404]).toContain(other.status);
  });

  test('DEV-10: Employee và Agent không duyệt được đề nghị', async ({ e }) => {
    const d = await makeDevice('e2e.emp.a', 'monitor', 'DEV-10');
    for (const u of ['e2e.emp.a', 'e2e.emp.b', 'e2e.net.1', 'e2e.sup.1']) { const r = await decide(u, d.id, 'approved'); e.note(`${u} duyệt → ${r.status}`); expect([403, 404], u).toContain(r.status); }
    const page = await e.as('e2e.sup.1', '/approvals?loai=device'); await expect(page.getByRole('heading', { name: 'Phê duyệt phiếu', level: 1 })).toHaveCount(0);
  });

  test('DEV-11: Admin duyệt đề nghị cùng đơn vị; ghi nhận hành vi khi khác đơn vị', async ({ e }) => {
    const same = await makeDevice('e2e.emp.c', 'mouse', 'DEV-11 cùng đơn vị');
    const r1 = await decide('e2e.admin.1', same.id, 'approved'); e.note(`Admin duyệt đề nghị cùng đơn vị (phong-cntt) → ${r1.status}`); expect([200, 201]).toContain(r1.status);
    const cross = await makeDevice('e2e.emp.a', 'mouse', 'DEV-11 khác đơn vị');
    const r2 = await decide('e2e.admin.1', cross.id, 'approved'); e.note(`Ghi nhận: Admin duyệt đề nghị khác đơn vị (phong-hanh-chinh) → ${r2.status}`);
    await e.as('e2e.admin.1', '/approvals?loai=device');
  });

  test('DEV-12: Đề nghị đã duyệt hoặc từ chối không quyết định lại được', async ({ e }) => {
    const a = await makeDevice('e2e.emp.a', 'keyboard', 'DEV-12a'); await decide('e2e.mgr.hc', a.id, 'approved');
    const b = await makeDevice('e2e.emp.a', 'keyboard', 'DEV-12b'); await decide('e2e.mgr.hc', b.id, 'rejected', 'Từ chối để kiểm thử quyết định lại.');
    for (const [name, id] of [['đã duyệt', a.id], ['đã từ chối', b.id]]) for (const to of ['approved', 'rejected']) {
      const r = await decide('e2e.mgr.hc', id, to, 'Lý do kiểm thử quyết định lại.'); e.note(`${name} → ${to}: ${r.status}`); expect([409, 422], `${name}/${to}`).toContain(r.status);
    }
  });
});
