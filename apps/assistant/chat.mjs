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
import { agentTools, agentInstructions, observeResource, hasCurrentObservation, observedActionError, writeIntent, actionExplicitlyDenied, proposalReceipt } from './agent.mjs';
import {actionKey,actionSummary,humanAnswer,hasInternalData,rememberFocus} from './work.mjs';
import {mayAuto,allowsAutomaticQuestion,personalWriteTools} from './permissions.mjs';
import {setWorkPlan,pendingPlanStep,finishPlanStep,planProgress} from './plan.mjs';
import {ticketInputQuestion,deviceInputQuestion} from './inputs.mjs';

export const tools = {
  request_inputs:{label:'Cần bổ sung thông tin',description:'Khi chưa đủ dữ kiện để làm đúng yêu cầu, gọi công cụ này với câu hỏi tiếng Việt CỤ THỂ về phần còn thiếu. Giữ yêu cầu đang dở để nhận câu trả lời ở lượt sau. Không dùng để hỏi xác nhận lại khi Full access đã được bật.',fields:{question:1500},write:false},
  ticket_categories:{label:'Tra cứu biểu mẫu tạo phiếu',description:'Đọc các danh mục đang dùng và trường bắt buộc thực tế trước khi tạo phiếu. Không tự điền Chưa cung cấp hoặc đoán mã thiết bị, địa điểm, thời hạn.',fields:{},write:false},
  record_work_plan:{label:'Lập kế hoạch cho toàn bộ yêu cầu',description:'Lưu TẤT CẢ các thao tác người dùng yêu cầu trước khi thực hiện, không chỉ bước đầu. tasks là chuỗi JSON mảng gồm {tool,id,to?,assignee_id?,message?,title?,goal}; goal ngắn bằng tiếng Việt, id là UUID đã tra cứu, to là trạng thái đích khi chuyển; tạo mới cần title. Không cấp thêm quyền, không thực hiện thao tác. Kế hoạch chưa hoàn tất sẽ được lưu để làm tiếp.',fields:{tasks:18000},write:false},
  ...agentTools,
  ticket_statistics: { label: 'Thống kê phiếu', fields: { category: 40 }, write: false },
  similar_tickets: { label: 'Tìm phiếu tương tự', fields: { query: 500 }, write: false },
  create_ticket: { label: 'Tạo phiếu', description:'Tạo phiếu cho chính tài khoản đang đăng nhập. Đọc ticket_categories trước; fields là chuỗi JSON object chứa các trường của danh mục từ thông tin người dùng. Thiếu trường bắt buộc thì dùng request_inputs, chưa tạo phiếu.',fields: { category: 40, title: 150, description: 2000, fields:6000 },optional:['fields'], write: true },
  create_device_request:{label:'Tạo đề nghị cấp thiết bị',description:'Tạo đề nghị mới cho chính người đăng nhập, trạng thái Chờ duyệt; không phải duyệt/mua/bàn giao. device_type: laptop/monitor/keyboard/mouse/other; device_name là tên thiết bị cụ thể, bắt buộc khi device_type=other (ví dụ máy chiếu mini), bỏ trống với loại khác; quantity là chuỗi số từ 1 đến 10; reason là lý do 10–2000 ký tự. Thiếu dữ kiện thì dùng request_inputs; trường chưa biết để chuỗi rỗng, không bịa. Đơn vị lấy từ tài khoản, không chọn thay người khác.',fields:{device_type:20,device_name:120,quantity:2,reason:2000},optional:['device_name'],empty:['device_type','device_name','quantity','reason'],write:true},
  create_task: { label: 'Tạo công việc', fields: { title: 150, description: 2000 }, write: true },
};

export function toolDefinitions(available) {
  return available.filter(name => Object.hasOwn(tools, name)).map(name => {
    const tool = tools[name];
    return { type: 'function', function: { name, description: tool.description ?? tool.label, parameters: {
      type: 'object', additionalProperties: false, required: Object.keys(tool.fields).filter(key=>!tool.optional?.includes(key)),
      properties: Object.fromEntries(Object.entries(tool.fields).map(([key, maxLength]) =>
        [key, { type: 'string', minLength: tool.empty?.includes(key) ? 0 : 1, maxLength }])),
    } } };
  });
}

function validArguments(tool, value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key=>!Object.hasOwn(tool.fields,key))) return null;
  const values = Object.entries(tool.fields).map(([name, limit]) =>
    [name, !Object.hasOwn(value,name)&&tool.optional?.includes(name)?undefined:Object.hasOwn(value, name) && typeof value[name] === 'string' && value[name].trim().slice(0, limit + 1), limit]);
  const supplied=values.filter(([name,text])=>!(text===undefined&&tool.optional?.includes(name)));
  if (supplied.some(([name, text, limit]) => typeof text !== 'string' || (!text && !tool.empty?.includes(name)) || text.length > limit)) return null;
  return Object.fromEntries(supplied.map(([name, text]) => [name, text]));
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

export async function answer({ caller, signal, question, authorizationQuestion=question,work, history = [], dependencies, emit, mode='confirm' }) {
  work??={request:authorizationQuestion,completed:[]};
  if (signal.aborted) throw signal.reason;
  const staff = caller.roles?.some(role => ['Agent','Manager'].includes(role));
  if(work.continuing&&/^làm tiếp[.!]?$/i.test(question.trim())&&work.plan?.length&&work.plan.every(step=>step.status==='complete')){
    emit('delta',{text:'Các tác vụ trong yêu cầu trước đã hoàn tất. Mình không thực hiện lại các thao tác đã ghi nhận:\n'+(work.completed??[]).map(item=>'- '+item.summary).join('\n')});emit('done',{});return {state:'complete'};
  }
  const existingTicket=!staff&&work.continuing&&!work.plan?.length&&/^làm tiếp[.!]?$/i.test(question.trim())&&(work.completed??[]).find(item=>item.result?.ticket_id&&(item.tool==='create_ticket'||item.result.action==='create_ticket'||/^Đã tạo phiếu hỗ trợ\./.test(item.summary??'')));
  if(existingTicket){emit('delta',{text:'Phiếu hỗ trợ '+existingTicket.result.ticket_id+' đã được tạo trong cuộc trò chuyện này. Mình không tạo thêm phiếu trùng. Bạn có thể theo dõi phiếu trong Danh sách phiếu.'});emit('done',{});return {state:'complete'};}
  const normalized = authorizationQuestion.normalize('NFD').replace(/\p{Mark}/gu, '').replace(/đ/gi, 'd').toLowerCase();
  const operational=(staff||work.continuing) && /\b(?:phieu|ticket|de nghi|thiet bi|bao cao|sla|phan cong|phu trach|hang doi|ky thuat vien|danh muc|nhom|duyet|thong ke|tong hop)\b/.test(normalized);
  const topic = operational ? {topic:'service_desk'} : await dependencies.routeTopic?.(question, history, signal);
  if (signal.aborted) throw signal.reason;
  if (topic?.reply && !(staff && topic.topic === 'out_of_scope' && /phi[eế]u|ticket|thi[eế]t b[iị]|b[aá]o c[aá]o|sla|nh[oó]m|ph[aâ]n c[oô]ng/i.test(question))) {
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
  // A mention of creating a ticket can be guidance or a request to wait, not permission to offer a write.
  const deferredWrite = /\b(?:truoc khi|cach|huong dan(?: cach)?|lam sao(?: de)?|lam the nao(?: de)?|khi nao)\s+tao (?:phieu|cong viec|task)\b/.test(normalized) ||
    /\b(?:khong|chua|dung|khoan)\s+(?:(?:muon|can|nen|duoc|hay|giup|voi)\s+){0,3}tao (?:phieu|cong viec|task)\b/.test(normalized);
  const available = topic?.recallOnly ? []
    : (await dependencies.available(caller.token)).filter(name => {
      const deferredCreation=deferredWrite && ['create_ticket','create_device_request','create_task'].includes(name);
      const delegatedReadOnly=mayAuto(mode,name)&&!allowsAutomaticQuestion(authorizationQuestion);
      return !tools[name]?.write || (staff||personalWriteTools.includes(name))&&!deferredCreation && !delegatedReadOnly && writeIntent(name,normalized);
    });
  const plannedRun=mode==='autonomous'&&available.some(name=>tools[name]?.write);
  if(plannedRun&&!available.includes('record_work_plan'))available.push('record_work_plan');
  if(!topic?.recallOnly&&!available.includes('request_inputs'))available.push('request_inputs');
  if (normalized.includes('vpn') && normalized.includes('tang') && normalized.includes('tuan') &&
      caller.roles?.includes('Manager') && available.includes('ticket_statistics') && !available.includes('operations_report')) {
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
    ...(staff ? [{role:'system',content:agentInstructions}] : []),
    {role:'system',content:'Khi thiếu dữ kiện, dùng request_inputs để hỏi chính xác thông tin còn thiếu bằng tiếng Việt; KHÔNG thay câu hỏi cụ thể bằng thông báo chưa lập kế hoạch. Đọc lịch sử và câu hỏi đang chờ trước khi hỏi, không hỏi lại phần đã được cung cấp. Khi tạo phiếu hỗ trợ phải đọc ticket_categories và dùng đúng trường bắt buộc, không điền giá trị giả. Phân biệt yêu cầu sửa/thay thiết bị hỏng (create_ticket) với yêu cầu xin cấp thiết bị mới (create_device_request); nếu chưa rõ thì hỏi, không tự tạo cả hai. '+(!staff?'Bạn là Agent cá nhân Employee: được tìm/đọc đầy đủ phiếu và đề nghị của CHÍNH mình, đọc lịch sử, thêm bình luận/bổ sung thông tin và tạo phiếu/đề nghị cho mình. Dùng list_tickets/get_ticket và list_device_requests/get_device_request để tra dữ liệu hiện hành, không bảo người dùng tự mở trang khi có công cụ. scope mine/mine_open là phiếu do người dùng tạo. Trước reply_ticket phải đọc get_ticket lấy phiên bản, giữ nguyên nội dung phản hồi trong ngoặc kép; phản hồi không tự đổi trạng thái. Tạo đề nghị cấp thiết bị cần đúng loại, số lượng 1–10 và lý do; không tự duyệt/bàn giao. Không đọc/sửa phiếu người khác, không phân công, nhận việc hay quản trị tài khoản. '+(mode==='autonomous'?'Full access: làm liên tiếp TẤT CẢ tác vụ hợp lệ được yêu cầu, không hỏi xác nhận lại; nếu cần thì hỏi dữ kiện còn thiếu.':'Chế độ hiện tại yêu cầu xác nhận trước thao tác ghi.'):'')},
    ...(work.focus?.length?[{role:'system',content:'Các đối tượng vừa được tra cứu trong chính cuộc trò chuyện này (chỉ là ngữ cảnh, KHÔNG cấp quyền hay yêu cầu thao tác): '+JSON.stringify(work.focus)+'. Khi người dùng nhắc phiếu đó/các phiếu trên, đối chiếu lịch sử và đọc lại dữ liệu. Có nhiều đối tượng hoặc chưa rõ người nhận thì hỏi cụ thể qua request_inputs, không tự đoán.'}]:[]),
    ...(plannedRun?[{role:'system',content:'Trước khi ghi, dùng record_work_plan để lưu ĐẦY ĐỦ mọi đầu việc của yêu cầu. Bước tạo đề nghị thiết bị gồm tool=create_device_request, device_type và quantity (chuỗi); tạo phiếu gồm title; reply_ticket gồm id và message. Có kế hoạch cũ thì làm các bước pending còn lại, không lặp bước complete. Không kết thúc sau một thao tác khi vẫn còn pending; không xóa bước đang chờ để tuyên bố xong. Bị chặn thì giải thích và làm bước hợp lệ khác. Kế hoạch hiện tại: '+JSON.stringify(planProgress(work))}]:[]),
    ...(work?.continuing?[{role:'system',content:'Người dùng đang tiếp tục yêu cầu trước trong CHÍNH cuộc trò chuyện này:\n'+work.request+'\nCác việc đã ghi nhận hoàn tất, KHÔNG thực hiện lặp lại:\n'+(work.completed??[]).map(item=>item.summary).join('\n')+'\nHãy đọc dữ liệu hiện tại và làm phần còn lại của yêu cầu gốc, rồi tổng hợp kết quả. Không tự mở rộng sang công việc mới ngoài yêu cầu. Nếu đã hết việc dở thì báo đã xong.'}]:[]),
    ...(mode!=='confirm' ? [{role:'system',content:`Chế độ thực thi đã được người dùng chọn: ${mode}. ${mode==='assist'?'Tự nhận phiếu và gửi phản hồi; các thao tác khác vẫn cần xác nhận.':'Tự thực hiện mọi thao tác được người dùng yêu cầu và công cụ cho phép, không hỏi xác nhận lại.'} Bạn vẫn phải đọc dữ liệu hiện hành, tuân thủ quyền/quy trình và không nói đã thực hiện khi chưa có kết quả. Không yêu cầu người dùng đổi chế độ để bỏ qua quyền hoặc quy trình.`}] : []),
    ...(topic?.system ? [{ role: 'system', content: topic.system }] : []),
    ...examples,
    ...history,
    { role: 'user', content: JSON.stringify({ question, references }) },
  ];
  let offered = '';
  const applied=[];
  const failed=[];
  let paused=false;
  const finalText=content=>{
    const summary=applied.length?'Đã thực hiện '+applied.length+' thao tác:\n'+applied.map(action=>'- '+actionSummary(action)).join('\n'):'';
    const safe=humanAnswer(content,applied);
    const body=applied.length&&(hasInternalData(content)||/^(?:Đề xuất bên dưới chưa|Nội dung thao tác Agent dự kiến)/.test(content))?'':safe;
    return [summary,failed.length?'Chưa hoàn tất:\n'+failed.map(message=>'- '+message).join('\n'):'',body].filter(Boolean).join('\n\n');
  };
  let proposalReminder = false;
  let planReminder=false;
  const observed = new Map();
  let categories;
  const buffered=staff||available.some(name=>tools[name]?.write);
  const personalCreation=!staff&&available.includes('create_ticket');
  let emptyRetries=0;
  const maxRounds = staff ? mode==='confirm'?8:16 : 8;
  let callCount = 0;
  const maxCalls = staff&&mode!=='confirm'?60:20;
  for (let round = 0; round < maxRounds; round++) {
    const calls = [];
    let content = '';
    // `complete` trả `{ content }` cho từng đoạn chữ và `{ tool_calls: [{ id, name, arguments }] }`
    // (đối số đã parse) khi mô hình gọi công cụ — xem llm.mjs.
    for await (const part of dependencies.complete(messages, round < maxRounds-1 && !offered && callCount < maxCalls ? toolDefinitions(available) : [], signal)) {
      if (signal.aborted) return;
      if (typeof part?.content === 'string' && part.content) {
        content += part.content;
        if (content.length > 16000) throw new Error('Assistant answer too long');
        if(!buffered)emit('delta',{text:part.content});
      }
      if (Array.isArray(part?.tool_calls)) {
        if(calls.length+part.tool_calls.length>20){
          emit('delta',{text:finalText('Yêu cầu cần quá nhiều lượt tra cứu cùng lúc. Hãy thu hẹp theo nhóm, trạng thái hoặc mã phiếu rồi tiếp tục; các thao tác trong nhóm tra cứu này chưa được thực hiện.')});
          emit('done',{});
          return {state:'paused'};
        }
        calls.push(...part.tool_calls);
      }
    }
    if(signal.aborted)return;
    if (calls.length === 0) {
      if(!content.trim()&&round<maxRounds-1&&emptyRetries++<1){
        messages.push({role:'system',content:'Lượt vừa rồi chưa có nội dung hay lời gọi công cụ. Hãy tiếp tục yêu cầu hiện tại: tra cứu biểu mẫu và gọi công cụ được cấp nếu đủ dữ kiện; thiếu thông tin thì gọi request_inputs với câu hỏi cụ thể. Không kết thúc rỗng.'});continue;
      }
      const pending=work.plan?.filter(step=>step.status==='pending')??[];
      // A clarification is a valid result even when no executable plan can yet
      // be formed. Do not discard it merely because the model answered in text.
      if((plannedRun||personalCreation)&&!pending.length&&!work.plan?.length&&content.trim()&&!hasInternalData(content)&&
        /\?|\b(?:thiếu|chưa rõ)|cần (?:biết|bổ sung|chọn|xác định)|không (?:thể|có quyền|được phép|hỗ trợ)/i.test(content)&&
        !/(?:^|\n)(?:(?:mình|tôi) )?đã (?:tạo|chuyển|phân công|duyệt|gửi|cập nhật)/i.test(content)){
        work.input_question=content.trim();emit('input_required',{question:work.input_question});
        emit('delta',{text:finalText(content)});emit('done',{});return {state:'needs_input'};
      }
      if(personalCreation&&!offered&&!applied.length){
        if(!proposalReminder&&round<maxRounds-1){
          proposalReminder=true;
          messages.push({role:'assistant',content:content||null});
          messages.push({role:'system',content:'Yêu cầu tạo phiếu chưa có kết quả công cụ. Hãy đọc ticket_categories, lấy thông tin từ yêu cầu gốc và các lượt bổ sung, rồi GỌI create_ticket nếu đủ. Thiếu trường nào thì dùng request_inputs chỉ hỏi trường đó. Không hỏi xác nhận lại ở chế độ tự tạo.'});continue;
        }
        const question='Mình chưa tạo được phiếu trong lượt này. Bạn có thể nhắn “làm tiếp”; nội dung yêu cầu và các thông tin đã bổ sung vẫn được giữ trong cuộc trò chuyện.';
        emit('delta',{text:question});emit('done',{});return {state:'paused'};
      }
      if(plannedRun&&round<maxRounds-1&&(pending.length||(!work.plan?.length&&!planReminder))){
        planReminder=true;
        messages.push({role:'assistant',content:content||null});
        messages.push({role:'system',content:pending.length?'Yêu cầu chưa hoàn tất. Tiếp tục các bước còn lại bằng công cụ, không dừng để hỏi xác nhận trong Full access. Nếu thiếu thông tin phải dùng request_inputs với câu hỏi cụ thể. Các bước còn lại: '+JSON.stringify(pending):'Hãy lập kế hoạch đầy đủ bằng record_work_plan rồi thực hiện tất cả thao tác đã yêu cầu. Nếu chưa thể lập kế hoạch vì thiếu đối tượng/người nhận/thông tin, GỌI request_inputs và hỏi cụ thể điều còn thiếu; không trả thông báo chung.'});
        continue;
      }
      if(plannedRun&&(pending.length||!work.plan?.length)){
        if(!work.plan?.length){
          const clarification=writeIntent('assign_ticket',normalized)?'Bạn muốn chuyển phiếu nào và giao cho kỹ thuật viên nào? Mình chưa thay đổi người phụ trách.':'Bạn bổ sung đối tượng cần xử lý và nội dung muốn thực hiện nhé. Mình chưa ghi nhận thao tác nào hoàn tất.';
          work.input_question=clarification;emit('input_required',{question:clarification});emit('delta',{text:finalText(clarification)});emit('done',{});return {state:'needs_input'};
        }
        emit('delta',{text:finalText('Còn '+pending.length+' việc chưa hoàn tất:\n'+pending.map(step=>'- '+step.goal).join('\n')+'\nTiến độ đã được lưu để làm tiếp.')});
        paused=true;break;
      }
      if (staff && !offered && !proposalReminder && observed.size && available.some(name=>tools[name]?.write) &&
          /đề xuất|xác nhận|de xuat|xac nhan/i.test(content) && round < maxRounds-2) {
        proposalReminder=true;
        messages.push({role:'assistant',content});
        messages.push({role:'system',content:'Bạn mới mô tả bằng chữ, chưa gọi công cụ ghi. Nếu đã đủ dữ kiện cho thao tác người dùng yêu cầu, hãy GỌI đúng công cụ ghi với đối số đã đọc. '+(mode==='confirm'?'Công cụ ghi tạo thẻ chờ xác nhận.':mode==='assist'?'Nhận phiếu/gửi phản hồi được tự thực hiện, thao tác khác chờ xác nhận.':'Công cụ ghi được tự thực hiện trong quyền; không hỏi xác nhận lại.')+' Nếu thiếu dữ kiện/quyền thì giải thích rõ thay vì tự nhận đã thực hiện.'});
        continue;
      }
      if(!content.trim()&&!applied.length){emit('delta',{text:'Dịch vụ AI chưa trả nội dung. Bạn có thể gửi “làm tiếp” để tiếp tục yêu cầu đã lưu.'});emit('done',{});return {state:'paused'};}
      if(buffered){const text=finalText(content);if(text)emit('delta',{text});}
      break;
    }
    if (round === maxRounds-1) {
      emit('delta',{text:finalText('Chưa hoàn tất việc tra cứu trong lượt này. Bạn có thể nhắn làm tiếp để xử lý phần còn lại của yêu cầu.')});
      paused=true;
      break;
    }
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
      if(args&&callCount>=maxCalls)result={error:'Đã đạt giới hạn tra cứu trong lượt này. Tổng hợp dữ liệu đã đọc và nói rõ phần chưa đọc; không được suy đoán hoặc thực hiện thêm thao tác.'};
      if (args && !signal.aborted && ++callCount <= maxCalls) {
        emit('step', { label: tool.label });
        if(name==='request_inputs'){
          work.input_question=args.question;
          emit('input_required',{question:args.question});
          emit('delta',{text:finalText(args.question)});emit('done',{});
          return {state:'needs_input'};
        }
        else if(name==='record_work_plan'){result=setWorkPlan(work,args.tasks,available);if(!result.error)emit('plan',{items:planProgress(work).steps});}
        else if (tool.write) {
          if(name==='create_device_request'){
            const question=deviceInputQuestion(args);
            if(question){work.input_question=question;emit('input_required',{question});emit('delta',{text:finalText(question)});emit('done',{});return {state:'needs_input'};}
          }
          if(name==='create_ticket'&&available.includes('ticket_categories')){
            if(!categories){messages.push({role:'tool',tool_call_id:call.id||`call_${round}_${index}`,content:JSON.stringify({error:'Cần đọc ticket_categories và trường bắt buộc trước khi tạo phiếu.'})});continue;}
            const question=ticketInputQuestion(args,categories);
            if(question){work.input_question=question;emit('input_required',{question});emit('delta',{text:finalText(question)});emit('done',{});return {state:'needs_input'};}
          }
          const previous=dependencies.completedAction?.(actionKey(name,args));
          if(previous){result={already_applied:true,message:'Thao tác đã được ghi nhận hoàn tất trong yêu cầu này. Không thực hiện lại.',summary:previous.summary};finishPlanStep(work,name,args,result);if(work.plan)emit('plan',{items:planProgress(work).steps});}
          else if(plannedRun&&!pendingPlanStep(work,name,args))result={error:'Cần lập kế hoạch đầy đủ bằng record_work_plan trước khi ghi; chỉ thực hiện bước pending trong kế hoạch đã lưu.'};
          else if(applied.length+failed.length>=20){paused=true;result={error:'Đã đạt giới hạn 20 thao tác trong lượt này. Tổng hợp chính xác phần xong và phần còn lại; có thể nhắn làm tiếp.'};}
          else if(offered) result={error:'Đang có một thao tác chờ xác nhận. Không tạo thêm đề xuất trước khi thao tác đó được quyết định.'};
          else if(actionExplicitlyDenied(name,args,normalized)){result={error:'Người dùng đã yêu cầu không thực hiện thao tác này.'};finishPlanStep(work,name,args,result);if(work.plan)emit('plan',{items:planProgress(work).steps});}
          else if (!hasCurrentObservation(name,args,observed)) result={error:'Cần đọc get_ticket/get_device_request trong lượt này và lấy đúng phiên bản trước khi đề xuất.'};
          else if (observedActionError(name,args,observed)){result={error:observedActionError(name,args,observed)};finishPlanStep(work,name,args,result);if(work.plan)emit('plan',{items:planProgress(work).steps});}
          else {
            const offer=dependencies.propose(caller.id,name,args);
            emit('proposal',offer);
            if(offer.execution==='automatic'&&dependencies.executeAction){
              result=await dependencies.executeAction(offer);
              finishPlanStep(work,name,args,result);
              if(work.plan)emit('plan',{items:planProgress(work).steps});
              observed.delete((name==='transition_device_request'?'device:':'ticket:')+args.id);
              if(result?.error)failed.push(offer.label+': '+result.error);
              else if(!result?.already_applied)applied.push({...offer,status:'applied',result});
            }else{
              offered=name;
              result={status:'waiting_for_user',message:'Chưa thực hiện. Người dùng phải xác nhận đề xuất.'};
            }
          }
        } else {
          try {
            result = await dependencies.invoke(name, args, caller.token, undefined, signal);
            observeResource(name,result,observed);
            rememberFocus(work,name,result);
            if(name==='ticket_categories'&&Array.isArray(result?.data))categories=result.data;
          } catch (error) {
            if (signal.aborted) return;
            result={error:error.status ? error.message : 'Không đọc được dữ liệu hiện tại. Không được suy đoán kết quả.',status:error.status||503};
            if(['get_ticket','get_device_request'].includes(name)&&[403,404].includes(error.status)&&work.plan){
              for(const step of work.plan)if(step.id===args.id&&step.status==='pending'){step.status='blocked';step.reason=result.error;}
              emit('plan',{items:planProgress(work).steps});
            }
          }
        }
      }
      // The model needs the resource ID, never the internal idempotency/action ID.
      const modelResult=tool?.write&&(result?.ticket_id||result?.resource_id)?{...result,id:undefined}:result;
      const encoded=JSON.stringify(modelResult);
      messages.push({ role: 'tool', tool_call_id: call.id || `call_${round}_${index}`,
        content: encoded.length <= 48000 ? encoded : JSON.stringify({error:'Kết quả quá lớn. Hãy giảm limit, thu hẹp truy vấn hoặc đọc một phiếu cụ thể; chưa được coi là đã đọc hết.'}) });
    }
    // Manual mode stops at a signed preview. Delegated actions feed verified results back
    // into the loop so the remaining requested work and final review can finish.
    if (offered) {
      emit('delta',{text:finalText(proposalReceipt(offered,false))});
      emit('done',{});
      return {state:'waiting_confirmation'};
    }
  }
  emit('done', {});
  return {state:paused||failed.length||callCount>=maxCalls||work.plan?.some(step=>step.status!=='complete')?'paused':'complete'};
}
