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

import { randomUUID } from 'node:crypto';
import { supportAnswerMessages } from './policy.mjs';

export const tools = {
  ticket_statistics: { label: 'Thống kê phiếu', fields: { category: 40 }, write: false },
  similar_tickets: { label: 'Tìm phiếu tương tự', fields: { query: 500 }, write: false },
  create_ticket: { label: 'Tạo phiếu', fields: { category: 40, title: 150, description: 2000 }, write: true },
  create_task: { label: 'Tạo công việc', fields: { title: 150, description: 2000 }, write: true },
};

export function toolDefinitions(available) {
  return available.filter(name => Object.hasOwn(tools, name)).map(name => {
    const tool = tools[name];
    return { type: 'function', function: { name, description: tool.label, parameters: {
      type: 'object', additionalProperties: false, required: Object.keys(tool.fields),
      properties: Object.fromEntries(Object.entries(tool.fields).map(([key, maxLength]) =>
        [key, { type: 'string', minLength: 1, maxLength }])),
    } } };
  });
}

function validArguments(tool, value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== Object.keys(tool.fields).length) return null;
  const values = Object.entries(tool.fields).map(([name, limit]) =>
    [name, Object.hasOwn(value, name) && typeof value[name] === 'string' && value[name].trim().slice(0, limit + 1), limit]);
  if (values.some(([, text, limit]) => !text || text.length > limit)) return null;
  return Object.fromEntries(values.map(([name, text]) => [name, text]));
}

export function proposalStore(clock = Date.now) {
  const pending = new Map();
  return {
    offer(owner, tool, args) {
      for (const [id, offer] of pending) if (offer.expires <= clock()) pending.delete(id);
      if (pending.size >= 500) throw new Error('Too many pending assistant actions');
      const id = randomUUID();
      const offer = { id, owner, tool, args, expires: clock() + 5 * 60000 };
      pending.set(id, offer);
      return { id, label: tools[tool].label, fields: args };
    },
    take(id, owner) {
      const offer = pending.get(id);
      if (!offer) return null;
      if (offer.expires <= clock()) { pending.delete(id); return null; }
      if (offer.owner !== owner) return null;
      pending.delete(id);
      return offer;
    },
    restore(offer) {
      if (offer.expires > clock()) pending.set(offer.id, offer);
    },
  };
}

export async function* ndjson(body) {
  if (!body) throw new Error('Missing response stream');
  const decoder = new TextDecoder();
  let pending = '';
  for await (const block of body) {
    pending += decoder.decode(block, { stream: true });
    const lines = pending.split('\n');
    pending = lines.pop() ?? '';
    if (pending.length > 100000) throw new Error('Assistant stream message too large');
    for (const line of lines) {
      if (line.length > 100000) throw new Error('Assistant stream message too large');
      if (line.trim()) yield JSON.parse(line);
    }
  }
  pending += decoder.decode();
  if (pending.length > 100000) throw new Error('Assistant stream message too large');
  if (pending.trim()) yield JSON.parse(pending);
}

export async function answer({ caller, signal, question, history = [], dependencies, emit }) {
  if (signal.aborted) throw signal.reason;
  const topic = await dependencies.routeTopic?.(question, history, signal);
  if (signal.aborted) throw signal.reason;
  if (topic?.reply) {
    emit('delta', { text: topic.reply });
    emit('done', {});
    return;
  }
  const recentQuestions = history.filter(message => message.role === 'user').slice(-2).map(message => message.content);
  // Wiki hiện có bài mạng/tài khoản/phần mềm. Quy tắc DX-Desk và thiết bị lấy từ facts đã duyệt,
  // tránh gắn các bài Wiki gần nghĩa nhưng không liên quan vào câu trả lời về phiếu/SLA/báo cáo.
  const usesWiki = !topic || ['network', 'identity', 'software'].includes(topic.topic);
  if (usesWiki) emit('step', { label: 'Đang tìm bài Wiki liên quan' });
  const references = usesWiki ? await dependencies.knowledge([...recentQuestions, question].join('\n').slice(-3000), signal) : [];
  if (signal.aborted) throw signal.reason;
  emit('sources', { items: references.map(({ title, url }) => ({ title, url })) });
  const normalized = question.normalize('NFD').replace(/\p{Mark}/gu, '').replace(/đ/gi, 'd').toLowerCase();
  // A mention of creating a ticket can be guidance or a request to wait, not permission to offer a write.
  const deferredWrite = /\b(?:truoc khi|cach|huong dan(?: cach)?|lam sao(?: de)?|lam the nao(?: de)?|khi nao)\s+tao (?:phieu|cong viec|task)\b/.test(normalized) ||
    /\b(?:khong|chua|dung|khoan)\s+(?:(?:muon|can|nen|duoc|hay|giup|voi)\s+){0,3}tao (?:phieu|cong viec|task)\b/.test(normalized);
  const available = topic?.recallOnly ? []
    : (await dependencies.available(caller.token)).filter(name => !deferredWrite || !tools[name]?.write);
  const unresolved = /\bvan (bi loi|khong ket noi|chua ket noi)\b|\bchua (khac phuc|xu ly) duoc\b/.test(normalized);
  if (normalized.includes('vpn') && (normalized.includes('tao phieu') || unresolved) && available.includes('create_ticket')) {
    emit('step', { label: tools.create_ticket.label });
    emit('delta', { text: 'Đây là nội dung phiếu VPN để bạn xem lại. Phiếu sẽ được tạo sau khi bạn xác nhận.' });
    emit('proposal', dependencies.propose(caller.id, 'create_ticket', { category: 'vpn', title: 'Hỗ trợ kết nối VPN', description: question.slice(0,2000) }));
    emit('done', {});
    return;
  }
  if (normalized.includes('vpn') && normalized.includes('tang') && normalized.includes('tuan') &&
      caller.roles?.includes('Manager') && available.includes('ticket_statistics')) {
    emit('step', { label: tools.ticket_statistics.label });
    const result = await dependencies.invoke('ticket_statistics', { category: 'vpn' }, caller.token, undefined, signal);
    const current = Number(result.current_week), previous = Number(result.previous_week);
    if (!Number.isInteger(current) || !Number.isInteger(previous)) throw new Error('Invalid weekly ticket statistics');
    const numbers = `Số phiếu VPN đến thời điểm tương ứng: tuần này ${current}, tuần trước ${previous} (giờ Việt Nam).`;
    emit('delta', { text: numbers });
    emit('delta', { text: ' Số lượng phiếu chưa đủ để xác định nguyên nhân. Hãy đối chiếu thời điểm triển khai và các lỗi VPN được báo cáo.' });
    if (available.includes('create_task')) {
      emit('step', { label: tools.create_task.label });
      emit('proposal', dependencies.propose(caller.id, 'create_task', { title: 'Điều tra xu hướng phiếu VPN',
        description: numbers + ' Đối chiếu phiên bản VPN, thời điểm triển khai và các lỗi thường gặp.' }));
    }
    emit('done', {});
    return;
  }
  const [system, ...examples] = supportAnswerMessages(caller.roles);
  const messages = [
    system,
    ...(topic?.system ? [{ role: 'system', content: topic.system }] : []),
    ...examples,
    ...history,
    { role: 'user', content: JSON.stringify({ question, references }) },
  ];
  let offered = false;
  for (let round = 0; round < 3; round++) {
    const calls = [];
    let content = '';
    // `complete` trả `{ content }` cho từng đoạn chữ và `{ tool_calls: [{ id, name, arguments }] }`
    // (đối số đã parse) khi mô hình gọi công cụ — xem llm.mjs.
    for await (const part of dependencies.complete(messages, round < 2 && !offered ? toolDefinitions(available) : [], signal)) {
      if (signal.aborted) return;
      if (typeof part?.content === 'string' && part.content) {
        content += part.content;
        if (content.length > 16000) throw new Error('Assistant answer too long');
        emit('delta', { text: part.content });
      }
      if (Array.isArray(part?.tool_calls)) {
        calls.push(...part.tool_calls);
        if (calls.length > 5) throw new Error('Too many assistant tool calls');
      }
    }
    if (calls.length === 0 || round === 2) break;
    messages.push({ role: 'assistant', content: content || null, tool_calls: calls.map((call, index) => ({
      id: call.id || `call_${round}_${index}`, type: 'function',
      function: { name: String(call.name ?? ''), arguments: JSON.stringify(call.arguments ?? {}) },
      // Dữ liệu riêng của nhà cung cấp (thought signature của Gemini 3) phải gửi lại nguyên vẹn.
      ...(call.extra_content ? { extra_content: call.extra_content } : {}),
    })) });
    for (const [index, call] of calls.entries()) {
      const name = call.name;
      const tool = Object.hasOwn(tools, name) ? tools[name] : undefined;
      const args = tool && available.includes(name) ? validArguments(tool, call.arguments) : null;
      let result = { error: 'Công cụ hoặc tham số không hợp lệ.' };
      if (args && !signal.aborted) {
        emit('step', { label: tool.label });
        if (tool.write) {
          if (!offered) emit('proposal', dependencies.propose(caller.id, name, args));
          offered = true;
          result = { status: 'waiting_for_user' };
        } else {
          result = await dependencies.invoke(name, args, caller.token, undefined, signal);
        }
      }
      messages.push({ role: 'tool', tool_call_id: call.id || `call_${round}_${index}`,
        content: JSON.stringify(result).slice(0, 12000) });
    }
  }
  emit('done', {});
}
