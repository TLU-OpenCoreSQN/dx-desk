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

import {createHash} from 'node:crypto';
import {normalizePlan,planTarget} from './plan.mjs';
import {allowsAutomaticQuestion} from './permissions.mjs';
export const normalized=value=>value.normalize('NFD').replace(/\p{Mark}/gu,'').replace(/đ/gi,'d').toLowerCase();
export const isContinuation=value=>/^(?:hay |ban |vui long )?(?:lam tiep|tiep tuc|xu ly tiep|thuc hien tiep|lam not|xu ly not|thuc hien tat ca|phai thuc hien tat ca)(?:\b|[.!])/u.test(normalized(value).trim());
export function rememberFocus(work,name,result){
  const type=name==='get_ticket'?'ticket':name==='get_device_request'?'device_request':null;
  const record=type==='ticket'?result?.ticket:result?.request;
  if(!type||!record?.id)return;
  const focus=(work.focus??[]).filter(item=>item.id!==record.id||item.type!==type);
  work.focus=[...focus,{type,id:record.id,title:String(record.title??'').slice(0,150)}].slice(-30);
}
export function actionKey(tool,args){
  const fields=tool==='transition_ticket'||tool==='transition_device_request'?['id','to']:tool==='claim_ticket'?['id']:tool==='assign_ticket'?['id','assignee_id']:null;
  const semantic=Object.fromEntries(Object.entries(args).filter(([key])=>fields?fields.includes(key):!['expected_version','expected_status'].includes(key)).sort(([a],[b])=>a.localeCompare(b)));
  return createHash('sha256').update(JSON.stringify([tool,semantic])).digest('hex');
}
export function compactResult(result){
  if(!result||typeof result!=='object')return {};
  const projection=Object.fromEntries(['id','ticket_id','action','resource_id','resource_type','approval_mode'].filter(key=>result[key]!==undefined).map(key=>[key,result[key]]));
  if(result.record)projection.record=Object.fromEntries(['id','title','status','ticket_version','assignee_name','team_name','device_type','device_name','quantity'].filter(key=>result.record[key]!==undefined).map(key=>[key,result.record[key]]));
  return projection;
}
const statusNames={new:'Mới',triaged:'Đã phân loại',assigned:'Đã phân công',in_progress:'Đang xử lý',waiting_user:'Chờ bổ sung',pending_approval:'Chờ phê duyệt',resolved:'Đã giải quyết',closed:'Đã đóng',cancelled:'Đã hủy',pending:'Chờ duyệt',approved:'Đã duyệt',rejected:'Đã từ chối',preparing:'Đang chuẩn bị',handed_over:'Đã bàn giao'};
export function actionSummary(offer){
  const result=offer.result??{};
  const record=result.record??{};
  const name=record.title?`“${record.title}”`:offer.fields?.id?`phiếu ${offer.fields.id.slice(0,8)}`:'yêu cầu';
  if(offer.status==='cancelled')return 'Đã hủy đề xuất '+(offer.label??'xử lý yêu cầu')+'.';
  if(offer.status!=='applied')return (offer.label??'Thao tác')+' cho '+name+' chưa được thực hiện.';
  if(offer.tool==='reply_ticket'||result.action==='reply_ticket')return 'Đã gửi phản hồi cho '+name+'.';
  if(offer.tool==='claim_ticket'||result.action==='claim_ticket')return 'Đã nhận '+name+'.';
  if(offer.tool==='assign_ticket'||result.action==='assign_ticket')return 'Đã phân công '+name+(record.assignee_name?' cho '+record.assignee_name:'')+'.';
  if(offer.tool==='create_device_request'||result.action==='create_device_request')return 'Đã tạo đề nghị cấp thiết bị, đang chờ quản lý phê duyệt.';
  if(['transition_ticket','transition_device_request'].includes(offer.tool??result.action))return 'Đã cập nhật '+name+' sang “'+(statusNames[record.status??offer.fields?.to]??'trạng thái được yêu cầu')+'”.';
  return result.ticket_id?'Đã tạo phiếu hỗ trợ.':'Đã tạo công việc theo yêu cầu.';
}
export const hasInternalData=text=>/"(?:ticket_version|expected_version|resource_type|assigned_team_id|requester_id|request_fields|actor_type|record|goal)"\s*:|"action"\s*:\s*"(?:transition_|reply_|claim_|assign_|create_)/i.test(text);
export function humanAnswer(text,actions=[]){
  const applied=actions.filter(action=>action.status==='applied');
  for(const action of applied){const r=action.result??{},id=r.ticket_id??r.resource_id;if(r.id&&id&&r.id!==id)text=text.replaceAll(r.id,id);}
  if(hasInternalData(text))return applied.length?applied.map(actionSummary).join('\n'):'Kết quả kỹ thuật đã được ẩn. Hãy yêu cầu Agent kiểm tra lại trạng thái phiếu để nhận bản tổng hợp bằng tiếng Việt.';
  if(applied.length&&/^(?:Đề xuất bên dưới chưa|Phản hồi bên dưới chưa|Nội dung thao tác Agent dự kiến)/.test(text))return applied.map(actionSummary).join('\n');
  return text;
}
export function effectiveWork(question,started,requestId){
  let previous=started?.work;
  if(previous){
    const completed=new Map((previous.completed??[]).map(item=>[item.key,item]));
    const sameRequest=(started.history??[]).filter(turn=>turn.question===previous.request||turn.metadata?.work?.id===previous.id);
    const ledger=[...(started.work_actions??[]),...sameRequest.flatMap(turn=>[...(turn.metadata?.actions??[]),turn.metadata?.proposal]).filter(Boolean)];
    for(const action of ledger){
      if(action.status==='applied')completed.set(actionKey(action.tool??action.result?.action,action.fields??{}),{key:actionKey(action.tool??action.result?.action,action.fields??{}),tool:action.tool??action.result?.action,target:planTarget(action.tool??action.result?.action??'',action.fields??{}),summary:actionSummary(action),result:compactResult(action.result)});
    }
    const focus=new Map((previous.focus??[]).map(item=>[item.type+':'+item.id,item]));
    for(const item of completed.values()){
      const r=item.result??{},id=r.resource_id??r.ticket_id??r.record?.id;
      if(id)focus.set((r.resource_type??'ticket')+':'+id,{type:r.resource_type??'ticket',id,title:String(r.record?.title??'').slice(0,150)});
    }
    for(const turn of started.history??[])for(const action of [...(turn.metadata?.actions??[]),turn.metadata?.proposal].filter(Boolean)){
      const r=action.result??{},id=r.resource_id??r.ticket_id??r.record?.id;
      if(action.status==='applied'&&id)focus.set((r.resource_type??'ticket')+':'+id,{type:r.resource_type??'ticket',id,title:String(r.record?.title??'').slice(0,150)});
    }
    previous={...previous,focus:[...focus.values()].slice(-30),completed:[...completed.values()]};
    normalizePlan(previous);
  }
  if(!previous&&isContinuation(question)){
    const original=[...(started?.history??[])].reverse().find(turn=>turn.metadata?.proposal||turn.metadata?.actions?.length);
    if(original)previous={id:original.id??'legacy',request:original.question,completed:(original.metadata.actions??[original.metadata.proposal]).filter(action=>action?.status==='applied').map(action=>({key:actionKey(action.tool??action.result?.action,action.fields??{}),summary:actionSummary(action),result:compactResult(action.result)}))};
  }
  const text=normalized(question).trim();
  const cancelled=/\b(?:khong|chua|dung|khoan)\s+(?:tao|lam|thuc hien|xu ly)|\b(?:huy yeu cau|bo qua|doi chu de|phieu khac|yeu cau khac)\b/.test(text);
  const answering=previous?.status==='needs_input'&&!cancelled&&!allowsAutomaticQuestion(question);
  if(!cancelled&&(isContinuation(question)||question.trim()===previous?.request?.trim()||answering)&&previous?.request){
    return {...previous,request:answering?(previous.request+'\nThông tin người dùng bổ sung: '+question).slice(-12000):previous.request,input_question:undefined,plan:previous.plan?.map(step=>step.status==='blocked'?{...step,status:'pending'}:step),status:'running',continuing:true};
  }
  return {id:requestId,request:question,status:'running',completed:[],continuing:false,...(previous?.focus?.length?{focus:previous.focus}:{})};
}
