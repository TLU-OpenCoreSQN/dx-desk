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

import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { chatStream, DEFAULT_BASE_URL, embed, llmConfig } from './llm.mjs';

async function provider(t, handler) {
  const requests = [];
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks));
    requests.push({ url: request.url, authorization: request.headers.authorization, body });
    handler(request, response, body);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const config = llmConfig({ AI_API_BASE_URL: `http://127.0.0.1:${server.address().port}/v1beta/openai`,
    AI_API_KEY: 'key-fixture', ASSISTANT_CHAT_MODEL: 'chat-fixture', ASSISTANT_EMBED_MODEL: 'embed-fixture' });
  return { config, requests };
}

const collect = async iterable => { const parts = []; for await (const part of iterable) parts.push(part); return parts; };

test('mặc định dùng endpoint tương thích OpenAI của Gemini', () => {
  const config = llmConfig({});
  assert.equal(config.baseUrl, DEFAULT_BASE_URL);
  assert.equal(config.apiKey, '');
});

test('chatStream ghép chữ và mảnh đối số công cụ từ luồng SSE', async t => {
  const { config, requests } = await provider(t, (_request, response) => {
    response.setHeader('Content-Type', 'text/event-stream');
    const events = [
      { choices: [{ delta: { content: 'Xin ' } }] },
      { choices: [{ delta: { content: 'chào' } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_a', function: { name: 'similar_tickets', arguments: '{"que' } }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'ry":"VPN"}' } }] } }] },
    ];
    // Một sự kiện bị cắt giữa hai gói TCP để kiểm tra phần đệm.
    const text = events.map(event => `data: ${JSON.stringify(event)}\n\n`).join('') + 'data: [DONE]\n\n';
    response.write(text.slice(0, 37));
    response.end(text.slice(37));
  });
  const tools = [{ type: 'function', function: { name: 'similar_tickets' } }];
  const parts = await collect(chatStream(config, [{ role: 'user', content: 'Hỏi' }], tools, new AbortController().signal));
  assert.deepEqual(parts, [
    { content: 'Xin ' }, { content: 'chào' },
    { tool_calls: [{ id: 'call_a', name: 'similar_tickets', arguments: { query: 'VPN' } }] },
  ]);
  assert.equal(requests[0].url, '/v1beta/openai/chat/completions');
  assert.equal(requests[0].authorization, 'Bearer key-fixture');
  assert.equal(requests[0].body.model, 'chat-fixture');
  assert.equal(requests[0].body.stream, true);
  assert.deepEqual(requests[0].body.tools, tools);
});

test('chatStream giữ thought signature của Gemini 3 kèm tool call không có index', async t => {
  const signature = { google: { thought_signature: 'sig-fixture' } };
  const { config } = await provider(t, (_request, response) => {
    const event = { choices: [{ delta: { tool_calls: [{ id: 'call_g', type: 'function', extra_content: signature,
      function: { name: 'similar_tickets', arguments: '{"query":"excel"}' } }] } }] };
    response.end(`data: ${JSON.stringify(event)}\n\ndata: [DONE]\n\n`);
  });
  const parts = await collect(chatStream(config, [], [{ type: 'function' }], new AbortController().signal));
  assert.deepEqual(parts, [{ tool_calls: [{ id: 'call_g', name: 'similar_tickets', arguments: { query: 'excel' },
    extra_content: signature }] }]);
});

test('chatStream không gửi trường tools khi không có công cụ', async t => {
  const { config, requests } = await provider(t, (_request, response) => response.end('data: [DONE]\n\n'));
  assert.deepEqual(await collect(chatStream(config, [], [], new AbortController().signal)), []);
  assert.equal(Object.hasOwn(requests[0].body, 'tools'), false);
});

test('embed trả vector theo đúng thứ tự index và từ chối phản hồi sai', async t => {
  let broken = false;
  const { config, requests } = await provider(t, (_request, response, body) => {
    const data = body.input.map((_, index) => ({ index, embedding: broken ? [1] : [index, 1] })).reverse();
    if (broken) data[0].embedding = [1, 2];
    response.end(JSON.stringify({ data }));
  });
  assert.deepEqual(await embed(config, ['a', 'b']), [[0, 1], [1, 1]]);
  assert.equal(requests[0].url, '/v1beta/openai/embeddings');
  assert.equal(requests[0].body.model, 'embed-fixture');
  broken = true;
  await assert.rejects(embed(config, ['a', 'b']), /Invalid AI embedding response/);
});

test('chat và nhúng dùng endpoint/khóa riêng; cấu hình nhúng không thay khóa chat', async t => {
  const { config: chat, requests: chatRequests } = await provider(t, (_request, response) => response.end('data: [DONE]\n\n'));
  const { config: embedding, requests: embedRequests } = await provider(t, (_request, response) => {
    response.end(JSON.stringify({ data: [{ index: 0, embedding: [1, 2] }] }));
  });
  const config = llmConfig({ AI_API_BASE_URL: chat.baseUrl, AI_API_KEY: 'chat-only-key',
    ASSISTANT_CHAT_MODEL: 'chat-fixture', ASSISTANT_EMBED_API_BASE_URL: embedding.baseUrl,
    ASSISTANT_EMBED_API_KEY: 'embedding-only-key', ASSISTANT_EMBED_MODEL: 'embed-fixture' });
  await collect(chatStream(config, [], [], new AbortController().signal));
  assert.deepEqual(await embed(config, ['VPN']), [[1, 2]]);
  assert.equal(chatRequests.length, 1);
  assert.equal(chatRequests[0].url, '/v1beta/openai/chat/completions');
  assert.equal(chatRequests[0].authorization, 'Bearer chat-only-key');
  assert.equal(embedRequests.length, 1);
  assert.equal(embedRequests[0].url, '/v1beta/openai/embeddings');
  assert.equal(embedRequests[0].authorization, 'Bearer embedding-only-key');
  assert.equal(embedRequests[0].body.model, 'embed-fixture');
});

test('endpoint nhúng khác thiếu khóa phải dừng trước khi gửi khóa chat ra mạng', async t => {
  const { config: chat, requests: chatRequests } = await provider(t, () => assert.fail('must not call chat endpoint'));
  const { config: embedding, requests: embedRequests } = await provider(t, () => assert.fail('must not send chat key to embedding endpoint'));
  const config = llmConfig({ AI_API_BASE_URL: chat.baseUrl, AI_API_KEY: 'chat-only-key',
    ASSISTANT_EMBED_API_BASE_URL: embedding.baseUrl });
  await assert.rejects(embed(config, ['VPN']), /Missing ASSISTANT_EMBED_API_KEY/);
  assert.equal(chatRequests.length, 0);
  assert.equal(embedRequests.length, 0);
});

test('quá tải tạm thời (503/429) được thử lại, hết lượt thì báo lỗi', async t => {
  const statuses = [503, 429, 200];
  const { config, requests } = await provider(t, (_request, response, body) => {
    response.statusCode = statuses.shift() ?? 503;
    response.end(JSON.stringify({ data: body.input.map((_, index) => ({ index, embedding: [1, 2] })) }));
  });
  const fast = { ...config, retryDelays: [1, 1] };
  assert.deepEqual(await embed(fast, ['a']), [[1, 2]]);
  assert.equal(requests.length, 3);
  await assert.rejects(embed(fast, ['a']), /HTTP 503/);
  assert.equal(requests.length, 6);
});

test('retry-after được tôn trọng; quota dài dừng thay vì gọi lại trước hạn', async t => {
  const times = [];
  let retryAfter = '1';
  const { config, requests } = await provider(t, (_request, response) => {
    times.push(Date.now());
    if (requests.length !== 2 || retryAfter === '120') {
      response.statusCode = 429;
      response.setHeader('Retry-After', retryAfter);
    }
    response.end(JSON.stringify({ data: [{ index: 0, embedding: [1, 2] }] }));
  });
  assert.deepEqual(await embed({ ...config, retryDelays: [1, 1] }, ['VPN']), [[1, 2]]);
  assert.ok(times[1] - times[0] >= 900, 'provider must not be retried after only the 1ms fallback');
  retryAfter = '120';
  await assert.rejects(embed({ ...config, retryDelays: [1, 1] }, ['VPN']), /HTTP 429/);
  assert.equal(requests.length, 3, 'long quota must not trigger premature retries');
});

test('dừng yêu cầu cũng ngắt thời gian chờ retry của provider', async t => {
  const controller = new AbortController();
  const { config, requests } = await provider(t, (_request, response) => {
    response.statusCode = 429; response.setHeader('Retry-After', '30'); response.end('{}');
    setTimeout(() => controller.abort(new Error('user stopped')), 100);
  });
  await assert.rejects(embed(config, ['VPN'], controller.signal), /user stopped/);
  assert.equal(requests.length, 1);
});

test('lỗi HTTP của nhà cung cấp không lộ nội dung phản hồi; thiếu khóa thì không gọi mạng', async t => {
  const { config } = await provider(t, (_request, response) => { response.statusCode = 429; response.end('quota: secret detail'); });
  await assert.rejects(embed(config, ['a']), error => error.message === 'AI provider returned HTTP 429');
  await assert.rejects(embed({ ...config, apiKey: '' }, ['a']), /Missing AI_API_KEY/);
});

test('chatStream dừng khi nhà cung cấp gửi lỗi giữa luồng, không lộ nội dung lỗi', async t => {
  const { config } = await provider(t, (_request, response) => {
    response.setHeader('Content-Type', 'text/event-stream');
    response.end(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Một phần' } }] })}\n\n` +
      `data: ${JSON.stringify({ error: { message: 'quota-secret-detail' } })}\n\n`);
  });
  const parts = [];
  await assert.rejects(async () => {
    for await (const part of chatStream(config, [{ role: 'user', content: 'Hỏi' }], [], new AbortController().signal)) parts.push(part);
  }, error => error.message === 'AI provider stream error' && !error.message.includes('quota-secret-detail'));
  assert.deepEqual(parts, [{ content: 'Một phần' }]);
});
