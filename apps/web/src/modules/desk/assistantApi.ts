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

import { requestResponse } from '../../services/api';
export type AgentMode = 'confirm' | 'assist' | 'autonomous';
export interface WorkStep {key?:string;goal:string;status:'pending'|'complete'|'blocked';reason?:string;tool?:string;id?:string;title?:string;to?:string;assignee_id?:string;device_type?:string;device_name?:string;quantity?:string}

export interface Proposal {
  id: string;
  label: string;
  fields: Record<string, string>;
  expires_at?: string;
  status?: 'pending' | 'applied' | 'cancelled' | 'failed';
  tool?: string;
  summary?: string;
  error?: string;
  execution?: 'manual' | 'automatic';
  agent_mode?: AgentMode;
  result?: { id: string; ticket_id: string | null; action?: string; resource_id?: string; resource_type?: string; approval_mode?: AgentMode; record?: {id?:string;title?:string;status?:string;assignee_name?:string} };
}
export interface WikiSource {
  title: string;
  url: string;
}
export interface AssistantSession {
  id: string;
  title: string;
  agent_mode?: AgentMode;
  active_turn_id?: string | null;
  created_at: string;
  updated_at: string;
}
export interface AssistantTurn {
  id: string;
  ordinal?: string;
  question: string;
  answer: string;
  created_at: string;
  status: 'pending' | 'complete' | 'error' | 'interrupted';
  metadata: { steps: string[]; sources: WikiSource[]; proposal?: Proposal; actions?: Proposal[]; plan?:WorkStep[];work?:{plan?:WorkStep[];status?:string};input_question?:string; error?: string; phase?: 'thinking'|'responding'|'executing'|'finished' };
}
export interface SessionDetail {
  session: AssistantSession;
  turns: AssistantTurn[];
  has_more: boolean;
}
export type AssistantEvent =
  | {type:'plan';items:WorkStep[]}
  | {type:'input_required';question:string}
  | { type: 'turn'; id: string; session_id: string; title?: string; ordinal?: string }
  | { type: 'delta'; text: string }
  | { type: 'step'; label: string }
  | { type: 'sources'; items: WikiSource[] }
  | ({ type: 'proposal' } & Proposal)
  | { type: 'done' }
  | { type: 'phase'; phase: 'thinking'|'responding'|'executing'|'finished' }
  | { type: 'heartbeat' }
  | { type: 'error'; message: string };

export async function streamAssistant(
  question: string,
  signal: AbortSignal,
  receive: (event: AssistantEvent) => void,
  conversation?: { session_id: string; request_id: string },
) {
  const response = await requestResponse('/assistant/chat', {
    method: 'POST',
    headers: { Accept: 'application/x-ndjson' },
    body: JSON.stringify({ question, ...conversation }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(540000)]),
  });
  if(response.status===202){
    const active=await response.json();
    if(!conversation||active.session_id!==conversation.session_id||active.request_id!==conversation.request_id)throw new Error('Trạng thái lượt trả lời không hợp lệ.');
    receive({type:'turn',id:active.request_id,session_id:active.session_id});
    return;
  }
  if (!response.body || !response.headers.get('content-type')?.includes('application/x-ndjson')) {
    throw new Error('Không nhận được phản hồi từ trợ lý.');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  let completed = false;
  const consume = (line: string) => {
    if (!line.trim()) return;
    const event = JSON.parse(line) as AssistantEvent;
    if (event.type === 'error') throw new Error(event.message);
    if (event.type === 'done') completed = true;
    receive(event);
  };
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      pending += decoder.decode(value, { stream: true });
      const lines = pending.split('\n');
      pending = lines.pop() ?? '';
      for (const line of lines) consume(line);
    }
    consume(pending + decoder.decode());
    if (!completed) throw new Error('Luồng trả lời bị ngắt. Vui lòng thử lại.');
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export async function stopAssistantTurn(session_id:string,request_id:string){
  return (await requestResponse('/assistant/stop',{method:'POST',body:JSON.stringify({session_id,request_id})})).json() as Promise<{status:string}>;
}

export async function decideAssistantProposal(id: string, approve: boolean, signal: AbortSignal, automatic=false) {
  const response = await requestResponse('/assistant/confirm', {
    method: 'POST',
    body: JSON.stringify({ id, approve, ...(automatic?{automatic:true}:{}) }),
    signal,
  });
  return (await response.json()) as {
    status: 'applied' | 'cancelled';
    result?: Proposal['result'];
  };
}

export async function listAssistantSessions(signal?: AbortSignal, offset = 0) {
  return (await requestResponse('/assistant-sessions?offset=' + offset, { signal })).json() as Promise<{
    data: AssistantSession[];
    has_more: boolean;
    default_agent_mode?:AgentMode;
  }>;
}
export async function createAssistantSession(signal?: AbortSignal, mode?:AgentMode) {
  return (
    await requestResponse('/assistant-sessions', { method: 'POST', body: JSON.stringify(mode?{agent_mode:mode}:{}), signal })
  ).json() as Promise<AssistantSession>;
}
export async function getAssistantSession(id: string, signal?: AbortSignal, before?: string) {
  return (
    await requestResponse(
      '/assistant-sessions/' + encodeURIComponent(id) + (before ? '?before=' + before : ''),
      { signal },
    )
  ).json() as Promise<SessionDetail>;
}
export async function renameAssistantSession(id: string, title: string) {
  return (
    await requestResponse('/assistant-sessions/' + encodeURIComponent(id), {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    })
  ).json() as Promise<AssistantSession>;
}
export async function setAssistantMode(id:string, agent_mode:AgentMode) {
  return (await requestResponse('/assistant-sessions/'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify({agent_mode})})).json() as Promise<AssistantSession>;
}
export async function deleteAssistantSession(id: string) {
  await requestResponse('/assistant-sessions/' + encodeURIComponent(id), { method: 'DELETE' });
}
