// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
// Reporter: gom kết quả từng testcase (mã ở đầu tiêu đề) vào .local/reports/e2e-results.json cho báo cáo Excel.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
const out = resolve(dirname(fileURLToPath(import.meta.url)), '../../../.local/reports/e2e-results.json');
export default class JsonReporter {
  constructor() { this.results = {}; this.started = new Date().toISOString(); }
  onTestEnd(test, result) {
    const id = (test.title.match(/^([A-Z0-9]+-\d+[a-z]?)/) ?? [])[1]; if (!id) return;
    const skipAnn = test.annotations.find(a => a.type === 'skip' || a.type === 'blocked');
    const status = result.status === 'passed' ? 'Đạt' : result.status === 'skipped' ? (skipAnn?.type === 'blocked' ? 'Bị chặn' : 'Bỏ qua')
      : 'Lỗi';
    const attach = name => result.attachments.find(a => a.name === name);
    const previous = this.results[id];
    this.results[id] = {
      id, title: test.title.replace(/^[A-Z0-9]+-\d+[a-z]?:?\s*/, ''), status, durationMs: result.duration, retries: result.retry,
      error: result.errors.map(e => (e.message ?? '').replace(/\u001b\[[0-9;]*m/g, '').slice(0, 1500)).join('\n---\n'),
      notes: attach('notes')?.body?.toString() ?? '', screenshot: attach('evidence')?.path ?? '',
      reason: skipAnn?.description ?? '', attempts: (previous?.attempts ?? 0) + 1,
    };
  }
  onEnd() {
    mkdirSync(dirname(out), { recursive: true });
    let merged = {};
    if (existsSync(out) && process.env.E2E_MERGE === '1') { try { merged = JSON.parse(readFileSync(out, 'utf8')).results ?? {}; } catch { /* bỏ qua */ } }
    writeFileSync(out, JSON.stringify({ started: this.started, finished: new Date().toISOString(), results: { ...merged, ...this.results } }, null, 1));
  }
}
