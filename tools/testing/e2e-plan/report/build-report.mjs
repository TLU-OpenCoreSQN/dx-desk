// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
//
// Sinh báo cáo Excel từ kết quả E2E: node tools/testing/e2e-plan/report/build-report.mjs
// Đầu vào: docs/ke-hoach-e2e.md (testcase), .local/reports/e2e-results.json, .local/reports/e2e-shots/*.png, ./bugs.mjs
import ExcelJS from 'exceljs';
import { chromium } from '../../node_modules/@playwright/test/index.mjs';
import { readFileSync, existsSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { BUGS } from './bugs.mjs';
import { STEPS } from './steps.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const REPORTS = resolve(ROOT, '.local/reports');
const today = new Date();
const stamp = today.toISOString().slice(0, 10);
const OUT = resolve(REPORTS, `BaoCao-E2E-DXDesk-${stamp}.xlsx`);
const run = (cmd, args) => (spawnSync(cmd, args, { encoding: 'utf8', cwd: ROOT }).stdout || '').trim();

const MODULES = { AUTH: 'Xác thực và phân quyền', UI: 'Khung giao diện', TK: 'Tạo phiếu', LS: 'Danh sách và chi tiết phiếu', WF: 'Máy trạng thái phiếu',
  Q: 'Hàng đợi và phê duyệt', SLA: 'SLA', ATT: 'Tệp đính kèm', KB: 'Tri thức và tự phục vụ', DEV: 'Thiết bị', NOTI: 'Thông báo', ACC: 'Tài khoản và mật khẩu',
  AST: 'Trợ lý AI', AUTO: 'Tự động hóa', DATA: 'Báo cáo và dữ liệu', SEC: 'Bảo mật', FLOW: 'Kịch bản đầu cuối' };
const STATUS_COLOR = { 'Đạt': 'FFC6EFCE', 'Lỗi': 'FFFFC7CE', 'Bị chặn': 'FFFFEB9C', 'Bỏ qua': 'FFE7E6E6', 'Chưa chạy': 'FFF2F2F2' };
const STATUS_FONT = { 'Đạt': 'FF006100', 'Lỗi': 'FF9C0006', 'Bị chặn': 'FF9C5700', 'Bỏ qua': 'FF595959', 'Chưa chạy': 'FF7F7F7F' };
const STATUSES = ['Đạt', 'Lỗi', 'Bị chặn', 'Bỏ qua', 'Chưa chạy'];

// ---- 1. Testcase theo kế hoạch ----
const plan = readFileSync(resolve(ROOT, 'docs/ke-hoach-e2e.md'), 'utf8').split(/\r?\n/);
const start = plan.findIndex(l => l.startsWith('## 5. Danh sách testcase'));
const end = plan.findIndex((l, i) => i > start && l.startsWith('## 6.'));
const cases = [];
for (const line of plan.slice(start, end)) {
  if (!/^\|\s*[A-Z]+-\d+\s*\|/.test(line)) continue;
  const cells = line.split('|').slice(1, -1).map(c => c.trim());
  const id = cells[0], prefix = id.split('-')[0];
  const isFlow = prefix === 'FLOW';
  cases.push({ id, module: MODULES[prefix] ?? prefix, prefix, priority: cells[1], role: isFlow ? 'Nhiều vai trò' : cells[2],
    steps: isFlow ? cells[2] : cells[3], expected: isFlow ? cells[3] : cells[4] });
}
// Bước thực hiện chi tiết cho người mới (steps.mjs) thay cho mô tả ngắn trong kế hoạch.
for (const c of cases) { c.summary = c.steps; c.steps = STEPS[c.id] ?? c.steps; }

// ---- 2. Kết quả chạy ----
const raw = JSON.parse(readFileSync(resolve(REPORTS, 'e2e-results.json'), 'utf8'));
const results = raw.results;
const shotDir = resolve(REPORTS, 'e2e-shots');
function aggregate(id) {
  const parts = Object.values(results).filter(r => r.id === id || new RegExp(`^${id}[a-z]$`).test(r.id));
  if (!parts.length) return { status: 'Chưa chạy', parts: [] };
  const has = s => parts.some(p => p.status === s);
  const status = has('Lỗi') ? 'Lỗi' : has('Bị chặn') ? 'Bị chặn' : parts.every(p => p.status === 'Bỏ qua') ? 'Bỏ qua' : 'Đạt';
  return { status, parts };
}
const short = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const roleGroups = r => {
  const out = new Set();
  if (/Khách/.test(r)) out.add('Khách');
  if (/\bEA\b|\bEB\b|emp\.|Employee/.test(r)) out.add('Employee');
  if (/AGN|AGS|AGI|net\.|sup\.|idt\.|multi|noteam|Agent/.test(r)) out.add('Agent');
  if (/\bMH\b|\bMK\b|mgr\.|Manager/.test(r)) out.add('Manager');
  if (/\bAD\b|admin|Admin/.test(r)) out.add('Admin');
  if (/Nhiều vai trò/.test(r)) out.add('Nhiều vai trò');
  if (!out.size) out.add('Hệ thống / dịch vụ');
  return [...out];
};
const bugsOf = id => BUGS.filter(b => b.tests.some(t => t === id || t.startsWith(id))).map(b => b.id);
for (const c of cases) {
  const agg = aggregate(c.id);
  c.status = agg.status; c.parts = agg.parts;
  c.duration = agg.parts.reduce((s, p) => s + p.durationMs, 0) / 1000;
  const notes = agg.parts.map(p => (agg.parts.length > 1 ? `[${p.id}] ` : '') + (p.notes || '').replace(/\n/g, '; ')).filter(Boolean).join('\n');
  const errors = agg.parts.filter(p => p.status === 'Lỗi').map(p => (agg.parts.length > 1 ? `[${p.id}] ` : '') + (p.error || '').split('\n').filter(Boolean).slice(0, 4).join(' ')).join('\n');
  const reasons = agg.parts.filter(p => p.reason).map(p => p.reason).join('; ');
  c.actual = [notes && short(notes, 900), errors && 'LỖI: ' + short(errors, 700), reasons && 'LÝ DO KHÔNG CHẠY: ' + reasons].filter(Boolean).join('\n') || (c.status === 'Chưa chạy' ? 'Chưa được chạy trong lượt này.' : 'Đúng như kỳ vọng.');
  const pick = agg.parts.find(p => p.status === 'Lỗi') ?? agg.parts[0];
  const file = pick && resolve(shotDir, pick.id + '.png');
  c.shot = file && existsSync(file) ? file : null;
  c.bugs = bugsOf(c.id);
}

// ---- 3. Biểu đồ (SVG → PNG bằng Chromium) ----
const PALETTE = { 'Đạt': '#2e9d5b', 'Lỗi': '#d64545', 'Bị chặn': '#e0a526', 'Bỏ qua': '#9aa0a6', 'Chưa chạy': '#cfd4d9' };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
function pieSvg(counts, title) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1; let a0 = -Math.PI / 2; const cx = 150, cy = 150, r = 110; let paths = '', legend = '', ly = 90;
  for (const s of STATUSES) {
    const n = counts[s] ?? 0; if (n) {
      const a1 = a0 + (n / total) * Math.PI * 2, large = a1 - a0 > Math.PI ? 1 : 0;
      paths += n === total ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${PALETTE[s]}"/>` : `<path d="M${cx},${cy} L${cx + r * Math.cos(a0)},${cy + r * Math.sin(a0)} A${r},${r} 0 ${large} 1 ${cx + r * Math.cos(a1)},${cy + r * Math.sin(a1)} Z" fill="${PALETTE[s]}" stroke="#fff" stroke-width="2"/>`;
      a0 = a1;
    }
    legend += `<rect x="330" y="${ly}" width="16" height="16" fill="${PALETTE[s]}"/><text x="354" y="${ly + 13}" font-size="15">${s}: ${n} (${Math.round(n / total * 100)}%)</text>`; ly += 28;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="620" height="320" font-family="Segoe UI,Arial"><text x="20" y="28" font-size="18" font-weight="600">${esc(title)}</text>${paths}${legend}</svg>`;
}
function barSvg(rows, title, w = 900) {
  const h = 70 + rows.length * 30, left = 230, scale = (w - left - 60) / Math.max(1, ...rows.map(r => r.total)); let body = '';
  rows.forEach((r, i) => {
    const y = 56 + i * 30; let x = left; body += `<text x="${left - 8}" y="${y + 14}" font-size="13" text-anchor="end">${esc(r.label)}</text>`;
    for (const s of STATUSES) { const n = r.counts[s] ?? 0; if (!n) continue; body += `<rect x="${x}" y="${y}" width="${n * scale}" height="20" fill="${PALETTE[s]}"/>`; if (n * scale > 18) body += `<text x="${x + n * scale / 2}" y="${y + 15}" font-size="12" fill="#fff" text-anchor="middle">${n}</text>`; x += n * scale; }
    body += `<text x="${x + 6}" y="${y + 15}" font-size="12" fill="#444">${r.total}</text>`;
  });
  const legend = STATUSES.map((s, i) => `<rect x="${left + i * 110}" y="30" width="12" height="12" fill="${PALETTE[s]}"/><text x="${left + i * 110 + 17}" y="41" font-size="12">${s}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" font-family="Segoe UI,Arial"><text x="20" y="22" font-size="18" font-weight="600">${esc(title)}</text>${legend}${body}</svg>`;
}
const tally = list => { const c = {}; for (const x of list) c[x.status] = (c[x.status] ?? 0) + 1; return c; };
const byKey = (keyFn, order) => { const m = new Map(); for (const c of cases) for (const k of keyFn(c)) { if (!m.has(k)) m.set(k, []); m.get(k).push(c); } return (order ?? [...m.keys()]).filter(k => m.has(k)).map(k => ({ label: k, counts: tally(m.get(k)), total: m.get(k).length })); };
const moduleRows = byKey(c => [c.module], Object.values(MODULES));
const roleRows = byKey(c => roleGroups(c.role), ['Khách', 'Employee', 'Agent', 'Manager', 'Admin', 'Nhiều vai trò', 'Hệ thống / dịch vụ']);
const prioRows = byKey(c => [c.priority], ['P0', 'P1', 'P2']);
const overall = tally(cases);

const browser = await chromium.launch(); const page = await browser.newPage({ deviceScaleFactor: 1.5 });
async function png(svg, w, h) { await page.setViewportSize({ width: w, height: h }); await page.setContent(`<body style="margin:0;background:#fff">${svg}</body>`); return page.screenshot({ clip: { x: 0, y: 0, width: w, height: h } }); }
const charts = { pie: await png(pieSvg(overall, 'Kết quả tổng hợp'), 620, 320), module: await png(barSvg(moduleRows, 'Kết quả theo module'), 900, 70 + moduleRows.length * 30),
  role: await png(barSvg(roleRows, 'Kết quả theo vai trò', 760), 760, 70 + roleRows.length * 30), prio: await png(barSvg(prioRows, 'Kết quả theo mức ưu tiên', 760), 760, 70 + prioRows.length * 30) };
// Thu nhỏ ảnh chụp (JPEG 760px) để file Excel gọn
const thumbs = new Map();
for (const c of cases) if (c.shot) {
  const data = readFileSync(c.shot).toString('base64');
  const jpg = await page.evaluate(async b64 => { const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode(); const w = 760, h = Math.round(img.height * w / img.width); const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(img, 0, 0, w, h); return cv.toDataURL('image/jpeg', 0.72).split(',')[1]; }, data);
  thumbs.set(c.id, Buffer.from(jpg, 'base64'));
}
await browser.close();

// ---- 4. Thông tin môi trường ----
const sha = run('git', ['rev-parse', '--short', 'HEAD']), branch = run('git', ['rev-parse', '--abbrev-ref', 'HEAD']), dirty = run('git', ['status', '--porcelain']).split('\n').filter(Boolean).length;
const images = run('docker', ['ps', '--format', '{{.Names}}\t{{.Image}}\t{{.Status}}']).split('\n').filter(Boolean).map(l => l.split('\t'));
const psql = sql => spawnSync('docker', ['exec', '-i', 'dxdesk-sec-review-postgres-1', 'sh', '-c', 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'], { input: sql, encoding: 'utf8' }).stdout.trim();
const e2eCounts = { 'Phiếu [E2E] đã tạo': psql("SELECT count(*) FROM public.tickets WHERE title LIKE '[E2E]%';"), 'Đề nghị thiết bị [E2E]': psql("SELECT count(*) FROM public.device_requests WHERE reason LIKE '[E2E]%';"), 'Thông báo trong ứng dụng (tổng)': psql('SELECT count(*) FROM public.notifications;') };
const pw = run('node', ['-e', "console.log(require('./tools/testing/node_modules/@playwright/test/package.json').version)"]);

// ---- 5. Excel ----
const wb = new ExcelJS.Workbook(); wb.creator = 'Kiểm thử E2E DX-Desk'; wb.created = today;
const FONT = { name: 'Segoe UI', size: 10 };
const headerStyle = cell => { cell.font = { ...FONT, bold: true, color: { argb: 'FFFFFFFF' } }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E79' } }; cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }; cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } }; };
const bodyStyle = (cell, wrap = true) => { cell.font = FONT; cell.alignment = { vertical: 'top', wrapText: wrap }; cell.border = { top: { style: 'hair' }, left: { style: 'hair' }, bottom: { style: 'hair' }, right: { style: 'hair' } }; };
const statusCell = cell => { const s = cell.value; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: STATUS_COLOR[s] ?? 'FFFFFFFF' } }; cell.font = { ...FONT, bold: true, color: { argb: STATUS_FONT[s] ?? 'FF000000' } }; cell.alignment = { vertical: 'middle', horizontal: 'center' }; };

// 5.1 Tổng quan
const ov = wb.addWorksheet('Tổng quan', { views: [{ showGridLines: false }] });
ov.columns = [{ width: 30 }, { width: 18 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }];
ov.mergeCells('A1:I1'); ov.getCell('A1').value = 'BÁO CÁO KIỂM THỬ E2E — DX-DESK'; ov.getCell('A1').font = { name: 'Segoe UI', size: 18, bold: true, color: { argb: 'FF1F4E79' } };
const info = [['Dự án', 'DX-Desk — hệ thống hỗ trợ IT nội bộ'], ['Phiên bản (mã commit)', `${sha}${dirty ? ` (+${dirty} tệp chưa commit)` : ''}`], ['Nhánh', branch], ['Ngày chạy', `${raw.started?.slice(0, 10) ?? stamp} — báo cáo lập ${stamp}`],
  ['Công cụ', `Playwright ${pw} (Chromium), Node ${process.version}`], ['Môi trường', 'Stack Docker cục bộ (Keycloak, APISIX, API, PostgreSQL/PostgREST, n8n, Mattermost, Metabase, Wiki.js, ClamAV, SeaweedFS, trợ lý AI)'], ['Kế hoạch', 'docs/ke-hoach-e2e.md']];
info.forEach(([k, v], i) => { const r = 3 + i; ov.getCell(`A${r}`).value = k; ov.getCell(`A${r}`).font = { ...FONT, bold: true }; ov.mergeCells(`B${r}:I${r}`); ov.getCell(`B${r}`).value = v; ov.getCell(`B${r}`).font = FONT; ov.getCell(`B${r}`).alignment = { wrapText: true, vertical: 'top' }; });
let r = 11; const total = cases.length, ran = total - (overall['Chưa chạy'] ?? 0);
ov.getCell(`A${r}`).value = 'TỔNG KẾT'; ov.getCell(`A${r}`).font = { name: 'Segoe UI', size: 13, bold: true }; r++;
['Chỉ tiêu', 'Số lượng', 'Tỉ lệ'].forEach((h, i) => { const c = ov.getCell(r, 1 + i); c.value = h; headerStyle(c); }); r++;
for (const s of ['Tổng số testcase theo kế hoạch', ...STATUSES]) {
  const n = s.startsWith('Tổng') ? total : overall[s] ?? 0; ov.getCell(r, 1).value = s; ov.getCell(r, 2).value = n; ov.getCell(r, 3).value = n / total; ov.getCell(r, 3).numFmt = '0.0%';
  [1, 2, 3].forEach(i => bodyStyle(ov.getCell(r, i), false)); if (STATUS_COLOR[s]) { ov.getCell(r, 1).value = s; statusCell(ov.getCell(r, 1)); ov.getCell(r, 1).alignment = { vertical: 'middle' }; } r++;
}
const p0 = cases.filter(c => c.priority === 'P0'), p0Fail = p0.filter(c => c.status === 'Lỗi'), p0Skip = p0.filter(c => ['Bị chặn', 'Chưa chạy', 'Bỏ qua'].includes(c.status));
const failNoBug = cases.filter(c => c.status === 'Lỗi' && !c.bugs.length);
const verdict = p0Fail.length === 0 && p0Skip.length === 0 && !failNoBug.length ? 'ĐẠT: mọi testcase P0 đều đạt.'
  : failNoBug.length === 0 ? `CHƯA ĐẠT HOÀN TOÀN: ${p0Fail.length} testcase P0 phát hiện lỗi (đều đã ghi mã lỗi trong sheet "Lỗi"); ${p0Skip.length} testcase P0 chưa chạy hoặc bị chặn.` : `CHƯA ĐẠT: ${failNoBug.length} testcase lỗi chưa được phân loại.`;
r++; ov.mergeCells(`A${r}:I${r}`); ov.getCell(`A${r}`).value = `Kết luận theo tiêu chí nghiệm thu (mục 10 của kế hoạch): ${verdict}`; ov.getCell(`A${r}`).font = { ...FONT, bold: true, size: 11 }; ov.getCell(`A${r}`).alignment = { wrapText: true, vertical: 'top' }; ov.getRow(r).height = 48; r += 2;
ov.getCell(`A${r}`).value = 'THEO MODULE'; ov.getCell(`A${r}`).font = { name: 'Segoe UI', size: 13, bold: true }; r++;
['Module', 'Tổng', ...STATUSES, 'Tỉ lệ đạt'].forEach((h, i) => { const c = ov.getCell(r, 1 + i); c.value = h; headerStyle(c); }); r++;
for (const row of moduleRows) { ov.getCell(r, 1).value = row.label; ov.getCell(r, 2).value = row.total; STATUSES.forEach((s, i) => ov.getCell(r, 3 + i).value = row.counts[s] ?? 0); ov.getCell(r, 8).value = (row.counts['Đạt'] ?? 0) / row.total; ov.getCell(r, 8).numFmt = '0%'; for (let i = 1; i <= 8; i++) bodyStyle(ov.getCell(r, i), false); r++; }
r++; ov.getCell(`A${r}`).value = 'THEO VAI TRÒ'; ov.getCell(`A${r}`).font = { name: 'Segoe UI', size: 13, bold: true }; r++;
['Vai trò', 'Tổng', ...STATUSES, 'Tỉ lệ đạt'].forEach((h, i) => { const c = ov.getCell(r, 1 + i); c.value = h; headerStyle(c); }); r++;
for (const row of roleRows) { ov.getCell(r, 1).value = row.label; ov.getCell(r, 2).value = row.total; STATUSES.forEach((s, i) => ov.getCell(r, 3 + i).value = row.counts[s] ?? 0); ov.getCell(r, 8).value = (row.counts['Đạt'] ?? 0) / row.total; ov.getCell(r, 8).numFmt = '0%'; for (let i = 1; i <= 8; i++) bodyStyle(ov.getCell(r, i), false); r++; }
ov.getCell(`A${r}`).value = 'Một testcase có nhiều vai trò được tính vào từng vai trò liên quan.'; ov.getCell(`A${r}`).font = { ...FONT, italic: true, color: { argb: 'FF666666' } }; r += 2;
const img = (buf, row, col, w, h) => { const id = wb.addImage({ buffer: buf, extension: 'png' }); ov.addImage(id, { tl: { col, row }, ext: { width: w, height: h } }); };
ov.getCell(`A${r}`).value = 'BIỂU ĐỒ'; ov.getCell(`A${r}`).font = { name: 'Segoe UI', size: 13, bold: true }; r++;
img(charts.pie, r - 1, 0, 620, 320); img(charts.prio, r - 1 + 17, 0, 560, 70 + prioRows.length * 30 > 0 ? (70 + prioRows.length * 30) * 560 / 760 : 150);
const rowsAfterPie = r - 1 + 17 + 8;
img(charts.module, rowsAfterPie, 0, 760, (70 + moduleRows.length * 30) * 760 / 900);
img(charts.role, rowsAfterPie + Math.ceil((70 + moduleRows.length * 30) * 760 / 900 / 20) + 1, 0, 620, (70 + roleRows.length * 30) * 620 / 760);

// 5.1b Hướng dẫn chung cho người mới
const gd = wb.addWorksheet('Hướng dẫn chung', { views: [{ showGridLines: false }] });
gd.columns = [{ width: 34 }, { width: 62 }, { width: 62 }];
const gTitle = t => { const row = gd.addRow([t]); gd.mergeCells(`A${row.number}:C${row.number}`); row.getCell(1).font = { name: 'Segoe UI', size: 13, bold: true, color: { argb: 'FF1F4E79' } }; row.height = 24; gd.addRow([]); };
const gText = t => { const row = gd.addRow([t]); gd.mergeCells(`A${row.number}:C${row.number}`); row.getCell(1).font = FONT; row.getCell(1).alignment = { wrapText: true, vertical: 'top' }; row.height = Math.max(18, 15 * Math.ceil(t.length / 150) + (t.split('\n').length - 1) * 14); };
const gRow = (a, b, c, head = false) => { const row = gd.addRow([a, b, c]); row.eachCell(cell => (head ? headerStyle(cell) : bodyStyle(cell))); if (!head) row.height = Math.max(18, 15 * Math.ceil(Math.max(String(b).length / 60, String(c ?? '').length / 60, String(a).length / 32))); };
gd.mergeCells('A1:C1'); gd.getCell('A1').value = 'HƯỚNG DẪN CHUNG CHO NGƯỜI MỚI THỰC HIỆN KIỂM THỬ'; gd.getCell('A1').font = { name: 'Segoe UI', size: 16, bold: true, color: { argb: 'FF1F4E79' } }; gd.addRow([]);
gText('Cột "Các bước thực hiện chi tiết" của sheet Testcase viết từng cú bấm. Những chỗ ghi "xem Hướng dẫn chung" nghĩa là làm theo các mục dưới đây. Mỗi testcase làm xong, hãy chụp màn hình kết quả và đối chiếu với cột "Kết quả mong đợi".');
gd.addRow([]);
gTitle('1. Cách đăng nhập vào hệ thống');
gText('1) Mở trình duyệt Chrome hoặc Edge, vào địa chỉ http://localhost:9080 (hệ thống DX-Desk phải đang chạy).\n2) Bấm nút "Đăng nhập hệ thống (SSO)" ở trang chủ. Trình duyệt chuyển sang màn hình "Sign in to your account" của Keycloak.\n3) Gõ tên tài khoản vào ô "Username or email" (ví dụ e2e.emp.a), gõ mật khẩu vào ô "Password", bấm "Sign In". Mật khẩu của các tài khoản kiểm thử e2e.* dùng chung một mật khẩu do người phụ trách kiểm thử cung cấp (không ghi trong báo cáo này).\n4) Đăng nhập thành công khi quay về DX-Desk, thấy tên tài khoản kèm nhãn vai trò ở góc phải trên cùng và nút "Đăng xuất".');
gd.addRow([]);
gTitle('2. Đổi sang tài khoản khác, dùng nhiều tài khoản cùng lúc');
gText('• Đổi tài khoản: bấm "Đăng xuất" ở góc phải trên cùng, rồi đăng nhập tài khoản mới như mục 1.\n• Dùng hai tài khoản cùng lúc (ví dụ khi hai người thao tác đồng thời): mở thêm một cửa sổ ẩn danh (Ctrl+Shift+N trên Chrome), đăng nhập tài khoản thứ hai ở cửa sổ đó. Cửa sổ thường và cửa sổ ẩn danh không dùng chung phiên đăng nhập.\n• Ca cần "khách" (chưa đăng nhập): luôn dùng cửa sổ ẩn danh mới.');
gd.addRow([]);
gTitle('3. Dùng Postman cho các ca kiểm tra bằng API');
gText('Một số ca (ghi rõ "Postman" ở bước) không có nút bấm trên giao diện, ví dụ kiểm tra quyền truy cập trực tiếp. Cài ứng dụng Postman (miễn phí) rồi làm như sau.');
gRow('Việc cần làm', 'Cách làm', 'Ghi chú', true);
gRow('3.1 Lấy mã truy cập (token)', 'Tạo request mới: phương thức POST, địa chỉ http://localhost:28080/realms/dxdesk/protocol/openid-connect/token. Thẻ Body → chọn x-www-form-urlencoded, thêm 4 dòng: grant_type = password; client_id = dxdesk-web; username = (tài khoản cần kiểm tra, ví dụ e2e.emp.a); password = (mật khẩu tài khoản). Bấm Send.', 'Trong kết quả, copy toàn bộ giá trị của "access_token". Token hết hạn sau 15 phút; hết hạn thì lấy lại.');
gRow('3.2 Gọi API của hệ thống', 'Tạo request mới: chọn phương thức (GET, POST, PATCH…), địa chỉ dạng http://localhost:9080/api/... (ví dụ http://localhost:9080/api/me). Thẻ Headers thêm dòng Authorization = Bearer (dán token vào sau chữ Bearer và một dấu cách). Bấm Send.', 'Xem mã trạng thái (Status) ở góc phải của kết quả: 200/201 = thành công; 400/422 = dữ liệu không hợp lệ; 401 = chưa đăng nhập; 403 = không có quyền; 404 = không tìm thấy; 409 = xung đột.');
gRow('3.3 Gửi dữ liệu (POST, PATCH)', 'Thẻ Body → chọn raw, kiểu JSON, dán nội dung theo bước của testcase (ví dụ {"to":"in_progress"}). Nhớ giữ header Authorization như 3.2.', 'Mã phiếu đầy đủ lấy từ thanh địa chỉ của trang chi tiết phiếu: http://localhost:9080/tickets/{mã dài dạng xxxxxxxx-xxxx-...}.');
gRow('3.4 Gọi PostgREST (đường /rest)', 'Giống 3.2 nhưng địa chỉ bắt đầu bằng http://localhost:9080/rest/..., ví dụ http://localhost:9080/rest/tickets?id=eq.{mã}.', 'Dùng cho các ca kiểm tra bảo mật gọi thẳng cơ sở dữ liệu.');
gRow('3.5 Token dịch vụ tự động hóa', 'Dùng cho các đường /api/system/... (đánh giá SLA, xử lý sự kiện, phát lại outbox). Token này do người quản trị hệ thống cấp (client dxdesk-automation); người kiểm thử mới không cần tự lấy.', 'Các ca có bước này ghi "Ca kỹ thuật" và do quản trị viên hệ thống thực hiện.');
gd.addRow([]);
gTitle('4. Mở công cụ nhà phát triển của trình duyệt (F12)');
gText('Nhấn F12 (hoặc Ctrl+Shift+I) để mở. Các thẻ hay dùng trong kiểm thử:\n• Console: xem lỗi JavaScript màu đỏ.\n• Network: xem các yêu cầu gửi tới máy chủ; ô "No throttling" đổi thành "Offline" để giả lập mất kết nối.\n• Application: xem và xóa Local Storage / Session Storage.\n• Biểu tượng điện thoại (Toggle device toolbar): giả lập màn hình nhỏ, chọn kích thước như testcase yêu cầu (ví dụ 390 × 844).');
gd.addRow([]);
gTitle('5. Tài khoản kiểm thử (không ghi mật khẩu)');
gRow('Tài khoản', 'Vai trò / đơn vị / nhóm xử lý', 'Dùng cho', true);
[['e2e.emp.a … e2e.emp.f', 'Employee (nhân viên). a, e: phòng Hành chính; b, f: Kế toán; c: CNTT; d: Nhân sự', 'Gửi phiếu, kiểm tra cách ly dữ liệu giữa người với người'],
  ['e2e.net.1, e2e.net.2', 'Agent (kỹ thuật viên) — Network Team', 'Xử lý phiếu VPN'], ['e2e.idt.1, e2e.idt.2', 'Agent — Identity Team', 'Xử lý phiếu tài khoản, cấp quyền'], ['e2e.sup.1, e2e.sup.2, e2e.sup.3', 'Agent — IT Support', 'Xử lý phiếu phần cứng, phần mềm, lỗi hệ thống; chuẩn bị và bàn giao thiết bị'],
  ['e2e.agent.multi', 'Agent — Network Team + IT Support', 'Kiểm tra nhận thông báo của hai nhóm'], ['e2e.agent.noteam', 'Agent — không thuộc nhóm nào', 'Kiểm tra không nhận thông báo định tuyến'],
  ['e2e.mgr.hc / kt / cntt / ns', 'Manager (quản lý) — Hành chính / Kế toán / CNTT / Nhân sự', 'Phê duyệt phiếu, duyệt thiết bị cùng đơn vị, xem báo cáo'], ['e2e.admin.1, e2e.admin.2', 'Admin (quản trị viên) — toàn quyền', 'Quản lý tài khoản, thử toàn quyền'],
  ['e2e.noroles', 'Không có vai trò nghiệp vụ', 'Ca biên: không dùng được hệ thống'], ['e2e.disabled', 'Tài khoản bị vô hiệu hóa', 'Ca biên: không đăng nhập được']].forEach(([a, b, c]) => gRow(a, b, c));
gd.addRow([]);
gTitle('6. Giải thích nhanh các thuật ngữ');
gRow('Thuật ngữ', 'Ý nghĩa', 'Ví dụ trên giao diện', true);
[['Phiếu', 'Một yêu cầu hỗ trợ IT do nhân viên gửi.', 'Menu "Phiếu của tôi", "Danh sách phiếu"'],
  ['Trạng thái phiếu', 'Mới → Đã phân loại → Đã phân công → Đang xử lý → (Chờ người dùng ↔ Đang xử lý) → Đã giải quyết → Đã đóng. Ngoài ra có Chờ phê duyệt và Đã hủy.', 'Nhãn màu ở đầu trang chi tiết phiếu'],
  ['Nhóm xử lý', 'Nhóm kỹ thuật viên phụ trách một loại phiếu: Network Team (VPN), Identity Team (tài khoản, cấp quyền), IT Support (thiết bị, phần mềm, lỗi hệ thống).', 'Mục "Nhóm xử lý" trong chi tiết phiếu'],
  ['SLA', 'Thời hạn cam kết xử lý phiếu: Thấp 48 giờ, Bình thường 24 giờ, Cao 8 giờ, Khẩn cấp 2 giờ. Thời gian chờ người dùng phản hồi được tạm dừng đồng hồ.', 'Mục "Thời hạn xử lý dự kiến"'],
  ['Nhận xử lý', 'Kỹ thuật viên nhận một phiếu chưa có người phụ trách trong nhóm của mình.', 'Bảng việc kỹ thuật viên → Nhóm của tôi · Chưa nhận → "Nhận xử lý"'],
  ['Thông báo', 'Chuông ở góc phải trên cùng; số đỏ là số thông báo chưa đọc. Bấm vào một thông báo để mở đúng phiếu và đánh dấu đã đọc.', 'Biểu tượng chuông'],
  ['Mã phiếu', 'Mã dài (UUID); trên giao diện thường chỉ hiện 8 ký tự đầu, ví dụ #1a2b3c4d.', 'Cột "Mã" của danh sách phiếu']].forEach(([a, b, c]) => gRow(a, b, c));
gd.addRow([]);
gTitle('7. Quy ước ghi kết quả và các ca đặc biệt');
gText('• Đạt: kết quả thực tế đúng như cột "Kết quả mong đợi". Lỗi: khác kỳ vọng — chụp màn hình, ghi lại bước và kết quả thực tế vào sheet Lỗi. Bị chặn: không làm được vì thiếu điều kiện (ví dụ không có micro).\n• Các bước ghi "Ca kỹ thuật", "cần người quản trị CSDL" hoặc "thao tác hệ thống" (dừng/bật dịch vụ, sửa dữ liệu thử) do quản trị viên hệ thống thực hiện, người kiểm thử mới chỉ cần quan sát kết quả trên giao diện.\n• Mỗi lần kiểm thử, tạo dữ liệu có tiền tố "[E2E]" trong tiêu đề phiếu để dễ nhận ra và không lẫn với dữ liệu thật.\n• Chuẩn bị dữ liệu: nhiều ca bắt đầu bằng "Chuẩn bị:" — hãy làm đủ phần chuẩn bị trước khi làm các bước chính.');

// 5.2 Testcase
const ws = wb.addWorksheet('Testcase', { views: [{ state: 'frozen', ySplit: 1, xSplit: 2 }] });
const cols = [['STT', 6], ['Mã', 10], ['Module', 20], ['Vai trò', 22], ['Ưu tiên', 8], ['Các bước thực hiện chi tiết (dành cho người mới; cách đăng nhập và dùng Postman: xem sheet "Hướng dẫn chung")', 78], ['Kết quả mong đợi', 44], ['Kết quả thực tế / ghi chú', 56], ['Trạng thái', 12], ['Thời lượng (s)', 10], ['Mã lỗi', 12], ['Ảnh chụp màn hình', 38]];
ws.columns = cols.map(([header, width]) => ({ header, width })); ws.getRow(1).height = 30; ws.getRow(1).eachCell(headerStyle);
cases.forEach((c, i) => {
  const row = ws.addRow([i + 1, c.id, c.module, c.role, c.priority, c.steps, c.expected, c.actual, c.status, Math.round(c.duration * 10) / 10, c.bugs.join(', '), '']);
  const stepLines = c.steps.split('\n').reduce((n, l) => n + Math.ceil(l.length / 74), 0);
  row.height = Math.min(409, Math.max(thumbs.has(c.id) ? 150 : 48, 13.5 * stepLines + 6, 14 * Math.ceil(c.actual.length / 52), 14 * Math.ceil(c.expected.length / 40)));
  row.eachCell(cell => bodyStyle(cell)); statusCell(row.getCell(9)); row.getCell(1).alignment = { vertical: 'top', horizontal: 'center' }; row.getCell(5).alignment = { vertical: 'top', horizontal: 'center' };
  if (c.status === 'Lỗi') row.getCell(8).font = { ...FONT, color: { argb: 'FF9C0006' } };
  if (thumbs.has(c.id)) { const id = wb.addImage({ buffer: thumbs.get(c.id), extension: 'jpeg' }); ws.addImage(id, { tl: { col: 11.05, row: i + 1.04 }, ext: { width: 262, height: 144 } }); }
});
ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: cases.length + 1, column: cols.length } };

// 5.3 Lỗi
const bs = wb.addWorksheet('Lỗi', { views: [{ state: 'frozen', ySplit: 1 }] });
const bcols = [['Mã lỗi', 10], ['Testcase', 14], ['Mức độ', 12], ['Module', 18], ['Tiêu đề', 36], ['Các bước tái hiện', 46], ['Kết quả mong đợi', 36], ['Kết quả thực tế', 44], ['Bằng chứng', 38], ['Đề xuất sửa', 40], ['Trạng thái', 12]];
bs.columns = bcols.map(([header, width]) => ({ header, width })); bs.getRow(1).height = 28; bs.getRow(1).eachCell(headerStyle);
const SEV = { 'Nghiêm trọng': 'FFFF9999', 'Cao': 'FFFFC7CE', 'Trung bình': 'FFFFEB9C', 'Thấp': 'FFDDEBF7', 'Ghi nhận': 'FFE7E6E6' };
BUGS.forEach((b, i) => {
  const shotId = b.tests[0]; const buf = thumbs.get(shotId) ?? thumbs.get(shotId.replace(/[a-z]$/, ''));
  const row = bs.addRow([b.id, b.tests.join(', '), b.severity, b.module, b.title, b.steps, b.expected, b.actual, '', b.proposal, b.status ?? 'Mới']); row.height = buf ? 150 : 95;
  row.eachCell(c => bodyStyle(c)); row.getCell(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SEV[b.severity] ?? 'FFFFFFFF' } }; row.getCell(3).font = { ...FONT, bold: true };
  if (buf) { const id = wb.addImage({ buffer: buf, extension: 'jpeg' }); bs.addImage(id, { tl: { col: 8.05, row: i + 1.04 }, ext: { width: 262, height: 144 } }); }
});
if (!BUGS.length) bs.addRow(['(Không có lỗi nào được ghi nhận)']);
bs.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(2, BUGS.length + 1), column: bcols.length } };
const sevCount = {}; for (const b of BUGS) sevCount[b.severity] = (sevCount[b.severity] ?? 0) + 1;
const sr = bs.rowCount + 2; bs.getCell(`A${sr}`).value = 'Thống kê theo mức độ:'; bs.getCell(`A${sr}`).font = { ...FONT, bold: true }; Object.entries(sevCount).forEach(([k, v], i) => { bs.getCell(`B${sr + 1 + i}`).value = k; bs.getCell(`C${sr + 1 + i}`).value = v; bs.getCell(`B${sr + 1 + i}`).font = FONT; bs.getCell(`C${sr + 1 + i}`).font = FONT; });

// 5.4 Ma trận quyền
const ms = wb.addWorksheet('Ma trận quyền', { views: [{ state: 'frozen', ySplit: 1 }] });
const matrix = [
  ['Trang chủ, Danh mục dữ liệu', 'YYYYY', ['AUTH-01', 'UI-01', 'DATA-05']], ['Gửi yêu cầu, Phiếu của tôi, Thông báo', 'NYYYY', ['AUTH-02', 'TK-01', 'LS-01', 'NOTI-05']],
  ['Trợ lý AI', 'NYYYY', ['AST-01', 'AST-13']], ['Danh sách phiếu toàn bộ, Bảng việc kỹ thuật viên', 'NNYYY', ['AUTH-09', 'AUTH-10', 'LS-03', 'Q-01']],
  ['Phê duyệt phiếu, Báo cáo vận hành', 'NNNYY', ['AUTH-10', 'AUTH-11', 'Q-08', 'Q-10', 'DATA-01', 'DATA-02']], ['Đặt ưu tiên Critical', 'NNNYY', ['TK-06', 'TK-07']],
  ['Duyệt đề nghị thiết bị (theo đơn vị)', 'NNNYY', ['DEV-04', 'DEV-05', 'DEV-10', 'DEV-11']], ['Chuẩn bị, bàn giao thiết bị', 'NNYYY', ['DEV-08']],
  ['Nhập, xem danh sách nhân viên', 'NNYYY', ['ACC-01', 'ACC-02', 'ACC-03', 'ACC-05']], ['Sửa, vô hiệu hóa, đặt lại mật khẩu tài khoản', 'NNNYY', ['ACC-11', 'ACC-12', 'ACC-13', 'ACC-14', 'ACC-16']],
  ['Cấp vai trò Admin', 'NNNNY', ['ACC-06', 'ACC-07', 'ACC-10', 'SEC-08']], ['Đổi mật khẩu của chính mình', 'NYYYY', ['ACC-18']],
];
const mc = [['Chức năng', 44], ['Khách', 12], ['Employee', 12], ['Agent', 12], ['Manager', 12], ['Admin', 12], ['Testcase kiểm chứng', 30], ['Kết quả kiểm', 16], ['Nhận xét', 50]];
ms.columns = mc.map(([header, width]) => ({ header, width })); ms.getRow(1).height = 26; ms.getRow(1).eachCell(headerStyle);
const flags = 'YYYY';
for (const [name, e, ids] of matrix) {
  const exp = e.split('').map(x => (x === 'Y' ? '✔ Được' : '✘ Chặn')); const st = ids.map(id => cases.find(c => c.id === id)?.status ?? 'Chưa chạy');
  const agg = st.includes('Lỗi') ? 'Lỗi' : st.includes('Chưa chạy') || st.includes('Bị chặn') ? 'Bị chặn' : 'Đạt';
  const noteBugs = [...new Set(ids.flatMap(id => bugsOf(id)))];
  const row = ms.addRow([name, ...(e.length === 5 ? exp : [...exp, '', '', '', '', '']).slice(0, 5), ids.join(', '), agg === 'Đạt' ? 'Đúng kỳ vọng' : agg === 'Lỗi' ? 'Khác kỳ vọng' : 'Chưa đủ dữ liệu', agg === 'Đạt' ? 'Thực tế khớp ma trận kỳ vọng.' : noteBugs.length ? `Xem lỗi ${noteBugs.join(', ')}` : 'Xem chi tiết ở sheet Testcase.']);
  row.height = 34; row.eachCell(c => bodyStyle(c)); for (let i = 2; i <= 6; i++) { const cell = row.getCell(i); cell.alignment = { horizontal: 'center', vertical: 'middle' }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: cell.value.startsWith('✔') ? 'FFE2F0D9' : 'FFFCE4D6' } }; }
  const rc = row.getCell(8); rc.value = agg === 'Đạt' ? 'Đạt' : agg === 'Lỗi' ? 'Lỗi' : 'Bị chặn'; statusCell(rc); rc.value = agg === 'Đạt' ? 'Đúng kỳ vọng' : agg === 'Lỗi' ? 'Khác kỳ vọng' : 'Chưa đủ dữ liệu';
  rc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: STATUS_COLOR[agg === 'Đạt' ? 'Đạt' : agg === 'Lỗi' ? 'Lỗi' : 'Bị chặn'] } };
}
ms.addRow([]); const nr = ms.addRow(['Ghi chú: Admin mang đủ quyền Employee, Agent, Manager; duyệt thiết bị vẫn theo quy tắc quản lý trực tiếp (cùng đơn vị) — xem OBS-001 trong sheet Lỗi.']); nr.getCell(1).font = { ...FONT, italic: true };

// 5.5 Bị chặn / Bỏ qua / Chưa chạy
const bk = wb.addWorksheet('Bị chặn - Bỏ qua', { views: [{ state: 'frozen', ySplit: 1 }] });
bk.columns = [['Mã', 12], ['Module', 22], ['Ưu tiên', 9], ['Trạng thái', 12], ['Lý do', 90]].map(([header, width]) => ({ header, width })); bk.getRow(1).eachCell(headerStyle);
for (const c of cases.filter(c => ['Bị chặn', 'Bỏ qua', 'Chưa chạy'].includes(c.status))) { const row = bk.addRow([c.id, c.module, c.priority, c.status, c.actual]); row.eachCell(cell => bodyStyle(cell)); statusCell(row.getCell(4)); row.height = 34; }
if (bk.rowCount === 1) bk.addRow(['(Không có testcase nào bị chặn, bỏ qua hoặc chưa chạy)']);
// ghi nhận các ca "Đạt một phần" (một số nhánh bị chặn bên trong testcase)
const partial = Object.values(results).filter(r => r.status === 'Bị chặn' || r.status === 'Bỏ qua');
if (partial.length) { bk.addRow([]); bk.addRow(['Chi tiết kỹ thuật từ lượt chạy:']).getCell(1).font = { ...FONT, bold: true }; for (const p of partial) bk.addRow([p.id, '', '', p.status, p.reason || p.notes || '']); }

// 5.6 Môi trường
const es = wb.addWorksheet('Môi trường'); es.columns = [{ width: 36 }, { width: 52 }, { width: 40 }];
const put = (a, b, c) => { const row = es.addRow([a, b, c]); row.eachCell(cell => bodyStyle(cell)); return row; };
es.addRow(['THÔNG TIN CHẠY']).getCell(1).font = { ...FONT, bold: true, size: 12 };
[['Mã commit', sha], ['Nhánh', branch], ['Tệp chưa commit khi chạy', String(dirty)], ['Playwright', pw], ['Node.js', process.version], ['Địa chỉ web', 'http://localhost:9080'], ['Địa chỉ Keycloak', 'http://localhost:28080'], ...Object.entries(e2eCounts)].forEach(([a, b]) => put(a, b));
es.addRow([]); es.addRow(['DỊCH VỤ TRONG STACK']).getCell(1).font = { ...FONT, bold: true, size: 12 }; const hr = es.addRow(['Container', 'Image', 'Trạng thái']); hr.eachCell(headerStyle);
for (const [n, i, s] of images) put(n, i, s);
es.addRow([]); es.addRow(['TÀI KHOẢN KIỂM THỬ (không ghi mật khẩu)']).getCell(1).font = { ...FONT, bold: true, size: 12 }; const ah = es.addRow(['Tài khoản', 'Vai trò / đơn vị / nhóm', 'Dùng cho']); ah.eachCell(headerStyle);
[['e2e.emp.a … e2e.emp.f', 'Employee — Hành chính, Kế toán, CNTT, Nhân sự', 'Chủ phiếu, cách ly dữ liệu'], ['e2e.net.1, e2e.net.2', 'Agent — Network Team', 'Phiếu VPN'], ['e2e.idt.1, e2e.idt.2', 'Agent — Identity Team', 'Tài khoản, cấp quyền'], ['e2e.sup.1 … e2e.sup.3', 'Agent — IT Support', 'Phần cứng, phần mềm, thiết bị'],
  ['e2e.agent.multi', 'Agent — Network Team + IT Support', 'Nhận thông báo hai nhóm'], ['e2e.agent.noteam', 'Agent — không nhóm', 'Không nhận thông báo định tuyến'], ['e2e.mgr.hc / kt / cntt / ns', 'Manager — mỗi đơn vị một người', 'Phê duyệt, thiết bị theo đơn vị'], ['e2e.admin.1, e2e.admin.2', 'Admin', 'Toàn quyền'],
  ['e2e.noroles, e2e.disabled', 'Không vai trò / bị vô hiệu', 'Ca biên']].forEach(([a, b, c]) => put(a, b, c));
es.addRow([]); es.addRow(['CÁCH CHẠY VÀ CHẠY LẠI']).getCell(1).font = { ...FONT, bold: true, size: 12 };
for (const line of ['Lượt chạy sạch toàn bộ: 216 kịch bản (201 testcase theo kế hoạch; một số testcase có nhiều kịch bản con, ví dụ AUTH-03a–d), thực hiện tuần tự một lần từ đầu đến cuối.',
  'Sau lượt đó, 6 testcase được chạy lại: DEV-04, Q-07, TK-11 (sửa cách kiểm tra trong kịch bản: hàng chờ phân trang, tiêu chí xếp thứ tự SLA, thời gian chờ) và AST-02, AST-03, FLOW-05 (phản hồi của mô hình AI không ổn định giữa các lần — xem OBS-004).',
  'Kết quả trong báo cáo là kết quả của lần chạy sau cùng của từng testcase; không sửa mã sản phẩm trong suốt quá trình kiểm thử.']) { const row = es.addRow([line]); es.mergeCells(`A${row.number}:C${row.number}`); row.getCell(1).font = FONT; row.getCell(1).alignment = { wrapText: true, vertical: 'top' }; row.height = 46; }
es.addRow([]); const note = es.addRow(['Dữ liệu kiểm thử mang tiền tố [E2E]; tài khoản e2e.imp.* và e2e.flow6.* là tài khoản dùng một lần tạo trong lúc chạy. Không có dữ liệu nào bị xóa.']); note.getCell(1).font = { ...FONT, italic: true };

// Sao chép ảnh gốc cạnh báo cáo
const shotsOut = resolve(REPORTS, `BaoCao-E2E-anh-goc-${stamp}`); mkdirSync(shotsOut, { recursive: true });
for (const f of readdirSync(shotDir)) copyFileSync(resolve(shotDir, f), resolve(shotsOut, f));
await wb.xlsx.writeFile(OUT);
console.log(`Đã tạo ${OUT}`); console.log(`Testcase: ${total}; ${STATUSES.map(s => `${s} ${overall[s] ?? 0}`).join(', ')}; lỗi ghi nhận: ${BUGS.length}; ảnh nhúng: ${thumbs.size}`);
