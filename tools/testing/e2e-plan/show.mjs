// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
//
// Copyright 2026 TLU-OpenCoreSQN (https://github.com/TLU-OpenCoreSQN/dx-desk)
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

// Tiện ích: in các testcase chưa đạt (hoặc theo mã) từ .local/reports/e2e-results.json
import { readFileSync } from 'node:fs';
const r = JSON.parse(readFileSync(new URL('../../../.local/reports/e2e-results.json', import.meta.url), 'utf8')).results;
const want = process.argv.slice(2);
const rows = Object.values(r).filter(v => want.length ? want.some(w => v.id.startsWith(w)) : v.status !== 'Đạt');
for (const v of rows) console.log(`\n## ${v.id} ${v.status} (${Math.round(v.durationMs / 1000)}s)\n  ${(v.error || '').replace(/\n+/g, ' ⏎ ').slice(0, 520)}${v.reason ? '\n  lý do: ' + v.reason : ''}\n  ghi chú: ${v.notes.replace(/\n/g, ' | ').slice(0, 380)}`);
const c = {}; for (const v of Object.values(r)) c[v.status] = (c[v.status] || 0) + 1; console.log('\nTổng:', Object.keys(r).length, JSON.stringify(c));
