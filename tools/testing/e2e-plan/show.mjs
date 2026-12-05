// Tiện ích: in các testcase chưa đạt (hoặc theo mã) từ .local/reports/e2e-results.json
import { readFileSync } from 'node:fs';
const r = JSON.parse(readFileSync(new URL('../../../.local/reports/e2e-results.json', import.meta.url), 'utf8')).results;
const want = process.argv.slice(2);
const rows = Object.values(r).filter(v => want.length ? want.some(w => v.id.startsWith(w)) : v.status !== 'Đạt');
for (const v of rows) console.log(`\n## ${v.id} ${v.status} (${Math.round(v.durationMs / 1000)}s)\n  ${(v.error || '').replace(/\n+/g, ' ⏎ ').slice(0, 520)}${v.reason ? '\n  lý do: ' + v.reason : ''}\n  ghi chú: ${v.notes.replace(/\n/g, ' | ').slice(0, 380)}`);
const c = {}; for (const v of Object.values(r)) c[v.status] = (c[v.status] || 0) + 1; console.log('\nTổng:', Object.keys(r).length, JSON.stringify(c));
