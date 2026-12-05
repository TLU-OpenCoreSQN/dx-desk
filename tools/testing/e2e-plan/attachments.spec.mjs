// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { test, expect, api, makeTicket, assignedTicket, setStatus, NOTE, cfg, tokenFor } from './kit.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
const PDF = Buffer.from('%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF');
const EICAR = Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');
const upload = (user, id, name, type, buf) => api(user, 'POST', `/tickets/${id}/attachments`, { file_name: name, content_type: type, content_base64: Buffer.from(buf).toString('base64') });
const listOf = async (user, id) => (await api(user, 'GET', `/tickets/${id}/attachments`)).data?.data ?? [];

test.describe('E2E-ATT', () => {
  test('ATT-01: Đính ảnh, PDF, TXT hợp lệ; xem và tải về đúng nội dung', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'software', 'ATT-01');
    for (const [name, type, buf] of [['anh.png', 'image/png', PNG], ['anh.jpg', 'image/jpeg', JPEG], ['tai-lieu.pdf', 'application/pdf', PDF], ['ghi-chu.txt', 'text/plain', Buffer.from('Nội dung kiểm thử')]]) {
      const r = await upload('e2e.emp.a', t.id, name, type, buf); e.note(`${name} → ${r.status}`); expect(r.status, name).toBe(201);
    }
    const list = await listOf('e2e.emp.a', t.id); expect(list.length).toBe(4);
    const png = list.find(x => x.file_name === 'anh.png');
    const url = await api('e2e.emp.a', 'POST', `/attachments/${png.id}/download-url`, {});
    const got = await fetch(cfg.base + url.data.url); const bytes = Buffer.from(await got.arrayBuffer());
    e.note(`Tải về ${got.status}, ${bytes.length} byte (gốc ${PNG.length})`); expect(got.status).toBe(200); expect(bytes.equals(PNG)).toBeTruthy();
    const page = await e.as('e2e.emp.a', '/tickets/' + t.id); await expect(page.getByText('tai-lieu.pdf').first()).toBeVisible();
  });

  test('ATT-01b: Tải tệp lên bằng giao diện', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'software', 'ATT-01 giao diện');
    const page = await e.as('e2e.emp.a', '/tickets/' + t.id);
    await page.locator('#attachment-upload').setInputFiles({ name: 'bang-chung.png', mimeType: 'image/png', buffer: PNG });
    await page.getByRole('button', { name: 'Tải tệp lên phiếu này' }).click();
    await expect.poll(async () => (await listOf('e2e.emp.a', t.id)).some(x => x.file_name === 'bang-chung.png'), { timeout: 30_000 }).toBeTruthy();
    await page.reload(); await expect(page.getByText('bang-chung.png').first()).toBeVisible({ timeout: 20_000 });
  });

  test('ATT-02: Tệp .exe và .svg bị từ chối', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'software', 'ATT-02');
    for (const [name, type] of [['virus.exe', 'application/x-msdownload'], ['hinh.svg', 'image/svg+xml'], ['trang.html', 'text/html'], ['ma.js', 'application/javascript']]) {
      const r = await upload('e2e.emp.a', t.id, name, type, Buffer.from('x')); e.note(`${name} → ${r.status} ${r.data?.message ?? ''}`); expect(r.status, name).toBe(400);
    }
    expect((await listOf('e2e.emp.a', t.id)).length).toBe(0);
  });

  test('ATT-03: Biên kích thước 0 byte / đúng 10 MiB / vượt 1 byte', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'software', 'ATT-03');
    const empty = await upload('e2e.emp.a', t.id, 'rong.txt', 'text/plain', Buffer.alloc(0)); e.note(`0 byte → ${empty.status}`); expect([400, 422]).toContain(empty.status);
    const max = 10485760;
    const ok = await upload('e2e.emp.a', t.id, 'dung-gioi-han.txt', 'text/plain', Buffer.alloc(max, 97)); e.note(`${max} byte → ${ok.status}`); expect(ok.status).toBe(201);
    const over = await upload('e2e.emp.a', t.id, 'vuot-gioi-han.txt', 'text/plain', Buffer.alloc(max + 1, 97)); e.note(`${max + 1} byte → ${over.status}`); expect([413, 422, 400]).toContain(over.status);
  });

  test('ATT-04: Tệp EICAR bị chặn do quét virus, tệp sạch tải được ngay sau', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'software', 'ATT-04');
    const bad = await upload('e2e.emp.a', t.id, 'eicar.txt', 'text/plain', EICAR); e.note(`EICAR → ${bad.status} ${bad.data?.message ?? ''}`);
    expect(bad.status).toBeGreaterThanOrEqual(400);
    const good = await upload('e2e.emp.a', t.id, 'sach.txt', 'text/plain', Buffer.from('tệp sạch')); e.note(`Tệp sạch → ${good.status}`); expect(good.status).toBe(201);
    const names = (await listOf('e2e.emp.a', t.id)).filter(x => x.scan_status === 'clean' || !x.scan_status).map(x => x.file_name);
    expect(names).toContain('sach.txt'); expect(names).not.toContain('eicar.txt');
  });

  test('ATT-05: Phiếu đã hủy không nhận tệp, ẩn nút tải lên', async ({ e }) => {
    const t = await assignedTicket('e2e.emp.a', 'software', 'ATT-05');
    expect((await setStatus('e2e.emp.a', t.id, 'cancelled', { note: NOTE })).status).toBe(200);
    const r = await upload('e2e.emp.a', t.id, 'sau-khi-huy.txt', 'text/plain', Buffer.from('x')); e.note(`Tải lên sau khi hủy → ${r.status}`); expect(r.status).toBe(409);
    const page = await e.as('e2e.emp.a', '/tickets/' + t.id); await page.waitForTimeout(1500);
    await expect(page.locator('#attachment-upload')).toHaveCount(0);
  });

  test('ATT-06: Người khác không tải được tệp của phiếu không phải của mình', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'software', 'ATT-06'); expect((await upload('e2e.emp.a', t.id, 'rieng-tu.txt', 'text/plain', Buffer.from('bí mật'))).status).toBe(201);
    const att = (await listOf('e2e.emp.a', t.id))[0];
    const list = await api('e2e.emp.b', 'GET', `/tickets/${t.id}/attachments`); e.note(`EB liệt kê tệp → ${list.status}, ${list.data?.data?.length ?? 0} tệp`);
    expect(list.status === 200 ? list.data.data.length : 0).toBe(0);
    const dl = await api('e2e.emp.b', 'POST', `/attachments/${att.id}/download-url`, {}); e.note(`EB xin liên kết tải → ${dl.status}`); expect([403, 404]).toContain(dl.status);
    const up = await upload('e2e.emp.b', t.id, 'xen-vao.txt', 'text/plain', Buffer.from('x')); expect([403, 404]).toContain(up.status);
  });

  test('ATT-07: Tên tệp tiếng Việt, ký tự đặc biệt, độ dài 255 và 256', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'software', 'ATT-07');
    for (const [name, ok] of [['Báo cáo lỗi – số 1.txt', true], ["tệp 'nháy' \"kép\".txt", true], ['a'.repeat(251) + '.txt', true], ['a'.repeat(252) + '.txt', false]]) {
      const r = await upload('e2e.emp.a', t.id, name, 'text/plain', Buffer.from('x')); e.note(`tên dài ${name.length} → ${r.status}`); expect(r.status === 201, `${name.length} ký tự`).toBe(ok);
    }
    const names = (await listOf('e2e.emp.a', t.id)).map(x => x.file_name); expect(names).toContain('Báo cáo lỗi – số 1.txt');
    const page = await e.as('e2e.emp.a', '/tickets/' + t.id); await expect(page.getByText('Báo cáo lỗi – số 1.txt').first()).toBeVisible();
  });

  test('ATT-08: Liên kết tải có chữ ký không dùng được khi bị sửa hoặc hết hạn', async ({ e }) => {
    const t = await makeTicket('e2e.emp.a', 'software', 'ATT-08'); await upload('e2e.emp.a', t.id, 'ky.txt', 'text/plain', Buffer.from('nội dung ký'));
    const att = (await listOf('e2e.emp.a', t.id))[0];
    const url = (await api('e2e.emp.a', 'POST', `/attachments/${att.id}/download-url`, {})).data.url;
    expect((await fetch(cfg.base + url)).status).toBe(200);
    const u = new URL(cfg.base + url);
    const expired = new URL(u); expired.searchParams.set('expires', String(Math.floor(Date.now() / 1000) - 60));
    const forged = new URL(u); forged.searchParams.set('signature', 'a'.repeat(64));
    const nosig = new URL(u); nosig.searchParams.delete('signature');
    for (const [name, link] of [['hết hạn', expired], ['chữ ký giả', forged], ['thiếu chữ ký', nosig]]) {
      const r = await fetch(link); e.note(`${name} → ${r.status}`); expect([400, 401, 403, 404, 410], name).toContain(r.status);
    }
  });
});
