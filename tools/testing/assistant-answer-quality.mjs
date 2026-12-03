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
//
// Inference evaluation only; synthetic data, no application writes or weight training.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { answer } from '../../apps/assistant/chat.mjs';
import { classifySupportTopic } from '../../apps/assistant/policy.mjs';
import { chatStream, llmConfig } from '../../apps/assistant/llm.mjs';

const env = { ...parseEnv(await readFile(process.env.DXDESK_TEST_ENV || '.env', 'utf8')), ...process.env };
const config = llmConfig(env);
if (!config.apiKey) throw new Error('Cần AI_API_KEY local để đánh giá câu trả lời bằng model thật.');
const cases = JSON.parse(await readFile(new URL('../../config/doanh-nghiep/assistant-answer-evaluation.json', import.meta.url), 'utf8'));
const report = { passed: false, model: config.chatModel, results: [] };
const delay = Number(process.env.DXDESK_ANSWER_DELAY_MS ?? 4500);
if (!Number.isFinite(delay) || delay < 0 || delay > 60000) throw new Error('DXDESK_ANSWER_DELAY_MS không hợp lệ.');
const complete = (messages, tools, signal) => chatStream(config, messages, tools, signal);
for (const item of cases) {
  const events = [];
  let failure;
  try {
    await answer({ question: item.question, history: item.history ?? [],
      caller: { id: 'synthetic-evaluation', token: 'not-a-real-token', roles: item.roles ?? ['Employee'] },
      signal: AbortSignal.timeout(90000), emit: (type, data) => events.push({ type, ...data }), dependencies: {
        routeTopic: (question, history, signal) => classifySupportTopic(question, history, complete, signal),
        knowledge: async () => item.references ?? [], available: async () => [], complete,
        invoke: async () => { throw new Error('Evaluation must not execute application tools'); },
        propose: () => { throw new Error('Evaluation must not propose application writes'); },
      } });
  } catch (error) { failure = error.message; }
  const text = events.filter(e => e.type === 'delta').map(e => e.text).join('');
  const words = text.trim().split(/\s+/u).filter(Boolean).length;
  const missing = item.must.filter(pattern => !new RegExp(pattern, 'iu').test(text));
  const forbidden = item.must_not.filter(pattern => new RegExp(pattern, 'iu').test(text));
  const passed = !failure && !!text.trim() && words <= 180 && !missing.length && !forbidden.length;
  const result = { id: item.id, passed, words, missing, forbidden, answer: text, ...(failure ? { error: failure } : {}) };
  report.results.push(result);
  console.log(`${passed ? 'PASS' : 'FAIL'} ${item.id}: ${words} words${failure ? ' (' + failure + ')' : ''}`);
  if (delay) await new Promise(resolve => setTimeout(resolve, delay));
}
report.passed = report.results.every(item => item.passed);
await mkdir('.local/reports', { recursive: true });
await writeFile('.local/reports/assistant-answer-quality.json', JSON.stringify(report, null, 2));
console.log(`${report.results.filter(item => item.passed).length}/${cases.length} answer cases passed; inspect actual answers before acceptance.`);
if (!report.passed) process.exitCode = 1;
