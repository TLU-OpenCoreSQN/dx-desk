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

import { createServer } from 'node:http';
import { createHmac, randomUUID } from 'node:crypto';
import { answer, proposalStore, tools } from './chat.mjs';
import { agentModes, mayAuto, allowsAutomaticQuestion,personalWriteTools } from './permissions.mjs';
import { searchKnowledge, wikiKnowledge } from './knowledge.mjs';
import { chatStream } from './llm.mjs';
import { conversationContext } from './context.mjs';
import {effectiveWork,actionKey,actionSummary,compactResult,humanAnswer} from './work.mjs';
import {planTarget} from './plan.mjs';
import { classifySupportTopic } from './policy.mjs';

const errorWith = (status, message) => Object.assign(new Error(message), { status });
const MAX_BODY = 40000;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function readBody(request) {
  if (!/^application\/json(?:;|$)/i.test(request.headers['content-type'] || '')) throw errorWith(415, 'Yêu cầu JSON.');
  const size = Number(request.headers['content-length']);
  if (size > MAX_BODY) throw errorWith(413, 'Yêu cầu vượt quá kích thước cho phép.');
  let length = 0;
  const chunks = [];
  for await (const chunk of request) {
    length += chunk.length;
    if (length > MAX_BODY) throw errorWith(413, 'Yêu cầu vượt quá kích thước cho phép.');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw errorWith(400, 'Yêu cầu JSON không hợp lệ.'); }
}

function json(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}

export function assistantServer(dependencies, proposals = proposalStore()) {
  let active = 0;
  const jobs=new Map();
  return createServer(async (request, response) => {
    const url = request.url;
    const endpoints = ['/api/assistant/chat', '/api/assistant/confirm', '/api/assistant/stop'];
    if (request.method === 'GET' && url === '/healthz') return json(response, 200, { status: 'ok' });
    if (!endpoints.includes(url)) return json(response, 404, { message: 'Không tìm thấy.' });
    if (request.method !== 'POST') return json(response, 405, { message: 'Chỉ nhận POST.' });
    const controller = new AbortController();
    let serverOwned=false;
    response.once('close', () => {if(!serverOwned)controller.abort();});
    try {
      const token = /^Bearer (\S+)$/i.exec(request.headers.authorization ?? '')?.[1];
      if (!token) throw errorWith(401, 'Cần đăng nhập.');
      const caller = await dependencies.identity(token);
      if (!caller?.id || !caller.roles?.some(role => ['Employee', 'Agent', 'Manager'].includes(role))) {
        throw errorWith(403, 'Bạn không có quyền dùng trợ lý.');
      }
      const body = await readBody(request);
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw errorWith(400, 'Yêu cầu JSON cần là một đối tượng.');
      if(url.endsWith('/stop')){
        if(Object.keys(body).length!==2||!UUID.test(body.session_id)||!UUID.test(body.request_id))throw errorWith(400,'Lệnh dừng không hợp lệ.');
        const job=jobs.get(caller.id+':'+body.session_id+':'+body.request_id);
        if(job){
          if(job.phase==='executing')throw errorWith(409,'Agent đang ghi nhận hành động. Chờ kết quả để tránh nhầm thao tác đã thực hiện.');
          job.controller.abort();
          return json(response,202,{status:'stopping'});
        }
        const detail=await dependencies.readSession?.(body.session_id,token);
        const turn=detail?.turns.find(turn=>turn.id===body.request_id);
        if(!turn)throw errorWith(404,'Không tìm thấy lượt xử lý trong quyền của bạn.');
        if(turn.status==='pending')throw errorWith(409,'Chưa xác định được tác vụ đang chạy. Vui lòng tải lại trạng thái.');
        return json(response,200,{status:turn.status});
      }
      if (url.endsWith('/confirm')) {
        const id = body?.id;
        if (typeof id !== 'string' || typeof body.approve !== 'boolean' ||
          Object.keys(body).some(key=>!['id','approve','automatic'].includes(key)) ||
          (body.automatic!==undefined && (body.automatic!==true || !body.approve))) throw errorWith(400, 'Xác nhận không hợp lệ.');
        const offer = proposals.take(id, caller.id) ?? await dependencies.pendingProposal?.(id, token);
        if (!offer) throw errorWith(404, 'Đề xuất đã hết hạn hoặc đã được xử lý.');
        if (offer.status === 'applied') {
          if (!body.approve) throw errorWith(409, 'Đề xuất đã được thực hiện nên không hủy được.');
          return json(response, 200, { status: 'applied', result: offer.result });
        }
        if (!body.approve) {
          if (offer.session_id) await dependencies.cancelProposal(id, token);
          return json(response, 200, { status: 'cancelled' });
        }
        if(body.automatic && ((!caller.roles.some(role=>['Agent','Manager'].includes(role))&&(offer.agent_mode!=='autonomous'||!personalWriteTools.includes(offer.tool))) || !offer.session_id ||
          offer.execution!=='automatic' || offer.current_agent_mode!==offer.agent_mode || !mayAuto(offer.agent_mode,offer.tool)))
          throw errorWith(403,'Chế độ hiện tại không cho phép tự thực hiện thao tác này. Bạn có thể kiểm tra và xác nhận thủ công.');
        try {
          const result = await dependencies.invoke(offer.tool, offer.args, token, offer.id, controller.signal, caller.id, offer.session_id,body.automatic?offer.agent_mode:undefined);
          return json(response, 200, { status: 'applied', result });
        } catch (error) {
          // The API commits by action ID, so retrying the same confirmation is safe after a lost response.
          if ((!error.status || error.status >= 500) && !offer.session_id) proposals.restore(offer);
          throw error;
        }
      }
      const question = typeof body?.question === 'string' ? body.question.trim() : '';
      const sessionId = body.session_id;
      const requestId = body.request_id;
      const validShape = sessionId === undefined ? Object.keys(body).length === 1
        : UUID.test(sessionId) && UUID.test(requestId) && Object.keys(body).length === 3;
      if (!question || question.length > 8000 || !validShape) throw errorWith(400, 'Tin nhắn cần từ 1 đến 8000 ký tự và mã hội thoại hợp lệ.');
      const jobKey=caller.id+':'+sessionId+':'+requestId;
      const existingJob=sessionId&&jobs.get(jobKey);
      if(existingJob){
        if(existingJob.question!==question)throw errorWith(409,'Mã tin nhắn đã được sử dụng.');
        return json(response,202,{status:'pending',session_id:sessionId,request_id:requestId});
      }
      if (active >= 2) throw errorWith(429, 'Trợ lý đang bận. Vui lòng thử lại.');
      serverOwned=Boolean(sessionId);
      const job={controller,question,phase:'thinking'};
      if(serverOwned)jobs.set(jobKey,job);
      let timedOut=false;
      const deadline=setTimeout(()=>{timedOut=true;controller.abort();},480000);
      active++;
      try {
        const started = sessionId ? await dependencies.beginTurn(sessionId, { request_id: requestId, question }, caller, token) : null;
        if (controller.signal.aborted) {
          if (started && !started.replay) await dependencies.finishTurn(sessionId, requestId, {
            answer: '', metadata: { steps: [], sources: [] }, status: 'interrupted',
          }, caller, token);
          return;
        }
        if(!response.destroyed){
          response.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
          response.flushHeaders();
        }
        const write = (type, payload) => {
          if (!response.destroyed&&!response.writableEnded&&!controller.signal.aborted) response.write(JSON.stringify({ type, ...payload }) + '\n');
        };
        if (started?.replay) {
          const turn = started.replay;
          write('turn', { id: turn.id, session_id: sessionId });
          for (const label of turn.metadata.steps ?? []) write('step', { label });
          write('sources', { items: turn.metadata.sources ?? [] });
          write('delta', { text: turn.answer });
          if (turn.metadata.proposal) write('proposal', turn.metadata.proposal);
          if (turn.status !== 'complete') write('error', { message: turn.metadata.error || 'Lượt trả lời đã bị gián đoạn.' });
          else write('done', {});
          response.end();
          return;
        }
        if (started) write('turn', { ...started.turn, session_id: sessionId, title: started.session.title });
        const mode=agentModes.includes(started?.session?.agent_mode) ? started.session.agent_mode : 'confirm';
        const saved = { answer: '', metadata: { steps: [], sources: [], phase:'thinking' }, status: 'complete' };
        const work=effectiveWork(question,started,requestId);
        const authorizationQuestion=work.continuing?work.request+'\n'+question:question;
        if(started)saved.metadata.work=work;
        saved.metadata.actions=[];
        let context;
        let generationError;
        let dirty=true;
        let checkpointing=false;
        let checkpoint=Promise.resolve();
        let ticks=0;
        const progress=started&&dependencies.checkpointTurn?setInterval(()=>{
          if(++ticks%15===0)write('heartbeat',{});
          if(!dirty||checkpointing||job.phase==='executing')return;
          dirty=false;checkpointing=true;
          const metadata={...saved.metadata};
          const snapshot=structuredClone({answer:saved.answer,status:'pending',metadata});
          checkpoint=dependencies.checkpointTurn(sessionId,requestId,snapshot,caller)
            .catch(()=>{dirty=true;console.error('Assistant progress checkpoint deferred');})
            .finally(()=>{checkpointing=false;});
        },1000):null;
        progress?.unref?.();
        const emit = (type, payload) => {
          if (type === 'done') return;
          dirty=true;
          if (type === 'delta') {
            if (saved.answer.length + payload.text.length > 16000) throw new Error('Assistant answer too long');
            saved.answer += payload.text;
            saved.metadata.phase='responding';
          }
          if(type==='phase')saved.metadata.phase=payload.phase;
          if(type==='plan')saved.metadata.plan=payload.items;
          if(type==='input_required')saved.metadata.input_question=payload.question;
          if(type==='proposal'){
            saved.metadata.proposal=payload;
            saved.metadata.actions=[...saved.metadata.actions.filter(action=>action.id!==payload.id),payload];
          }
          if (type === 'step') saved.metadata.steps.push(payload.label);
          if (type === 'sources') saved.metadata.sources = payload.items;
          write(type, payload);
        };
        const propose = (owner, tool, args) => {
          if(!caller.roles.some(role=>['Agent','Manager'].includes(role))&&!personalWriteTools.includes(tool))throw errorWith(403,'Agent nhân viên chỉ được thao tác trên phiếu và đề nghị của chính mình.');
          if (!sessionId) return proposals.offer(owner, tool, args);
          if(mayAuto(mode,tool)&&!allowsAutomaticQuestion(authorizationQuestion))throw errorWith(400,'Cần nêu rõ việc muốn Agent thực hiện; câu hỏi tra cứu không phải lệnh thay đổi dữ liệu.');
          const proposal = { id: randomUUID(), label: tools[tool].label, fields: args, tool,
            expires_at: new Date(Date.now() + 300000).toISOString(), status: 'pending',
            agent_mode:mode,execution:mayAuto(mode,tool)?'automatic':'manual' };
          saved.metadata.proposal = proposal;
          return proposal;
        };
        const completed=new Map((work.completed??[]).map(item=>[item.key,item]));
        const attempted=new Set();
        let actionFailures=false;
        const executeAction=started?async offer=>{
          const key=actionKey(offer.tool,offer.fields);
          if(completed.has(key))return {...completed.get(key).result,already_applied:true};
          if(attempted.has(key))return {error:'Thao tác này đã được thử trong lượt hiện tại; không lặp lại khi chưa rõ kết quả.'};
          attempted.add(key);
          job.phase='executing';emit('phase',{phase:'executing'});
          try{
            if(!dependencies.checkpointTurn)throw new Error('Background action checkpoint unavailable');
            await checkpoint;
            await dependencies.checkpointTurn(sessionId,requestId,structuredClone({answer:saved.answer,status:'pending',metadata:saved.metadata}),caller);
            let result;
            try{result=await dependencies.invoke(offer.tool,offer.fields,token,offer.id,controller.signal,caller.id,sessionId,offer.agent_mode);}
            catch(error){
              if(controller.signal.aborted||error.status&&error.status<500)throw error;
              result=await dependencies.invoke(offer.tool,offer.fields,token,offer.id,controller.signal,caller.id,sessionId,offer.agent_mode);
            }
            const applied={...offer,status:'applied',result:compactResult(result)};
            const summary=actionSummary(applied);
            applied.summary=summary;
            completed.set(key,{key,tool:offer.tool,target:planTarget(offer.tool,offer.fields),summary,result:applied.result});
            work.completed=[...completed.values()];
            emit('proposal',applied);
            return applied.result;
          }catch(error){
            try{
              const detail=await dependencies.readSession?.(sessionId,token);
              const turn=detail?.turns.find(turn=>turn.id===requestId);
              const committed=[...(turn?.metadata.actions??[]),turn?.metadata.proposal].find(action=>action?.id===offer.id&&action.status==='applied');
              if(committed){const result=compactResult(committed.result);const summary=actionSummary(committed);completed.set(key,{key,summary,result});work.completed=[...completed.values()];emit('proposal',{...committed,summary});return result;}
            }catch{/* Finalization still preserves any committed API result. */}
            actionFailures=true;
            const message=error.status?error.message:'Chưa xác minh được kết quả thao tác. Cần kiểm tra lại phiếu trước khi xử lý tiếp.';
            emit('proposal',{...offer,status:'failed',error:message});
            return {error:message,status:error.status??503};
          }finally{job.phase='thinking';emit('phase',{phase:'thinking'});}
        }:undefined;
        try {
          context = started ? await conversationContext(started, dependencies.complete, controller.signal, emit) : null;
          const outcome=await answer({ caller: { ...caller, token }, signal: controller.signal, question, authorizationQuestion,work, mode, history: context?.messages ?? [], emit,
            dependencies: { ...dependencies, propose,executeAction,completedAction:key=>completed.get(key) } });
          work.status=outcome?.state??'complete';
          if (controller.signal.aborted) saved.status = 'interrupted';
        } catch (error) {
          generationError = error;
          saved.status = controller.signal.aborted ? 'interrupted' : 'error';
          if (!controller.signal.aborted) {
            saved.metadata.error = error.status ? error.message : 'Trợ lý chưa xử lý được yêu cầu. Bạn có thể gửi tiếp tin nhắn.';
          }
        }
        if(progress)clearInterval(progress);
        await checkpoint;
        if(timedOut){saved.status='error';saved.metadata.error='Lượt xử lý đã vượt thời gian cho phép. Bạn có thể tiếp tục với phạm vi hẹp hơn.';}
        if (saved.status !== 'complete') {
          if(saved.metadata.proposal?.status==='pending')delete saved.metadata.proposal;
          saved.metadata.actions=saved.metadata.actions.filter(action=>action.status==='applied'||action.status==='failed');
          work.status='paused';
        }
        if(actionFailures)work.status='paused';
        saved.answer=humanAnswer(saved.answer,saved.metadata.actions);
        saved.metadata.phase='finished';
        if (started) await dependencies.finishTurn(sessionId, requestId, {
          ...saved, ...(context ? { summary: context.summary, summarized_through: String(context.summarized_through) } : {}),
        }, caller, token);
        if (generationError) throw generationError;
        if (!controller.signal.aborted) write('done', {});
        if(!response.destroyed)response.end();
      } finally {
        clearTimeout(deadline);
        if(serverOwned)jobs.delete(jobKey);
        active--;
      }
    } catch (error) {
      // Ghi lỗi nội bộ (chỉ thông điệp, không câu hỏi hay token) để vận hành chẩn đoán được,
      // ví dụ thiếu AI_API_KEY hoặc nhà cung cấp AI từ chối; người dùng vẫn chỉ thấy thông điệp chung.
      if (!error.status) console.error('Assistant request failed:', error?.message ?? error);
      if (response.destroyed) return;
      const message = error.status ? error.message : 'Trợ lý chưa xử lý được yêu cầu. Vui lòng thử lại.';
      if (!response.headersSent) return json(response, error.status ?? 503, { message });
      response.end(JSON.stringify({ type: 'error', message }) + '\n');
    }
  });
}

export function assistantDependencies(env = process.env) {
  const config = wikiKnowledge(env);
  const gateway = env.ASSISTANT_GATEWAY_URL || 'http://apisix:9080';
  const internalApi = env.ASSISTANT_API_URL || 'http://api:3000';
  const endpoints = {
    ...Object.fromEntries(Object.entries(tools).filter(([name]) => !['ticket_statistics','similar_tickets','create_ticket','create_task'].includes(name))
      .map(([name,tool])=>[name,tool.write?name:'read/'+name])),
    ticket_categories:'ticket_categories',ticket_statistics: 'ticket_statistics', similar_tickets: 'similar_tickets', create_ticket: 'create_ticket', create_task: 'create_task',
  };
  const call = (path, token, options = {}) => fetch(new URL(path, gateway), {
    ...options, headers: { Authorization: 'Bearer ' + token, ...options.headers }, redirect: 'error',
    signal: AbortSignal.any([options.signal ?? new AbortController().signal, AbortSignal.timeout(15000)]),
  });
  async function sessions(path, token, body, owner, scope) {
    const proof = scope && createHmac('sha256', env.ASSISTANT_ACTION_KEY || '')
      .update(JSON.stringify([owner, scope, body])).digest('hex');
    const response = await call('/api/assistant-sessions/' + path, token, body === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(proof ? { 'X-DXDesk-Assistant-Proof': proof } : {}) },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const message = await response.json().catch(() => null);
      throw errorWith(response.status, message?.message || 'Không thể lưu cuộc trò chuyện.');
    }
    return response.json();
  }
  async function finishInternal(id, turnId, result, caller, operation='finish') {
    if (!env.ASSISTANT_ACTION_KEY || env.ASSISTANT_ACTION_KEY.length < 32) throw new Error('Missing ASSISTANT_ACTION_KEY');
    const proof = createHmac('sha256', env.ASSISTANT_ACTION_KEY)
      .update(JSON.stringify([caller.id, operation+':' + id + ':' + turnId, result])).digest('hex');
    const response = await fetch(new URL('/internal/assistant-sessions/' + id + '/turns/' + turnId + '/'+operation, internalApi), {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', 'X-DXDesk-Assistant-Proof': proof },
      body: JSON.stringify({ owner_id: caller.id, result }),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      throw errorWith(response.status, error?.message || 'Không thể lưu kết quả hội thoại.');
    }
    return response.json();
  }
  return {
    beginTurn: (id, body, caller, token) => sessions(id + '/turns/start', token, body, caller.id, 'start:' + id),
    readSession:(id,token)=>sessions(id,token),
    checkpointTurn:(id,turnId,body,caller)=>finishInternal(id,turnId,body,caller,'checkpoint'),
    async finishTurn(id, turnId, body, caller) {
      try { return await finishInternal(id, turnId, body, caller); }
      catch (error) {
        if (error.status && error.status < 500) throw error;
        return finishInternal(id, turnId, body, caller);
      }
    },
    pendingProposal: (id, token) => sessions('proposals/' + id, token),
    cancelProposal: (id, token) => sessions('proposals/' + id + '/cancel', token, {}),
    async identity(token) {
      const result = await call('/api/me', token);
      if (result.status === 401) { await result.body?.cancel(); throw errorWith(401, 'Phiên đăng nhập đã hết hạn.'); }
      if (!result.ok) { await result.body?.cancel(); throw errorWith(result.status === 403 ? 403 : 503, 'Không xác minh được quyền của tài khoản.'); }
      return result.json();
    },
    knowledge: (question, signal) => searchKnowledge(config, question, signal),
    routeTopic: (question, history, signal) => classifySupportTopic(question, history,
      (messages, available, current) => chatStream(config.ai, messages, available, current), signal),
    async available(token) {
      const result = await call('/api/assistant-tools', token);
      if (result.status === 404) { await result.body?.cancel(); return []; }
      if (!result.ok) { await result.body?.cancel(); throw new Error('Assistant tool catalogue unavailable'); }
      const catalog = await result.json();
      if (!Array.isArray(catalog.tools)) throw new Error('Invalid assistant tool catalogue');
      return [...new Set(catalog.tools)].filter(name => typeof name === 'string' && Object.hasOwn(tools, name));
    },
    async invoke(name, args, token, id, signal, owner, sessionId, automaticMode) {
      if (!Object.hasOwn(endpoints, name)) throw new Error('Unexpected assistant tool');
      if (id && !env.ASSISTANT_ACTION_KEY) throw new Error('Missing ASSISTANT_ACTION_KEY');
      const canonical = Object.fromEntries(Object.entries(args).sort(([a], [b]) => a.localeCompare(b)));
      const payload = sessionId ? [owner, name, id, canonical, sessionId] : [owner, name, id, canonical];
      if(automaticMode)payload.push(automaticMode);
      const proof = id && createHmac('sha256', env.ASSISTANT_ACTION_KEY)
        .update(JSON.stringify(payload)).digest('hex');
      const result = await call('/api/assistant-tools/' + endpoints[name], token, {
        method: 'POST', signal, body: JSON.stringify(args),
        headers: { 'Content-Type': 'application/json', ...(id ? { 'Idempotency-Key': id, 'X-DXDesk-Assistant-Proof': proof } : {}),
            ...(sessionId ? { 'X-DXDesk-Assistant-Session': sessionId } : {}),
            ...(automaticMode ? { 'X-DXDesk-Assistant-Mode': automaticMode } : {}) },
      });
      if (!result.ok) {
        const failure=await result.json().catch(()=>null);
        const status=[400,401,403,404,409,422].includes(result.status)?result.status:503;
        throw errorWith(status,typeof failure?.message==='string' && status!==503 ? failure.message : 'Công cụ chưa thực hiện được thao tác.');
      }
      return result.json();
    },
    // Mô hình chạy ở nhà cung cấp API bên thứ ba (ADR 0011), không còn Ollama cục bộ.
    complete: (messages, available, signal) => chatStream(config.ai, messages, available, signal),
  };
}
