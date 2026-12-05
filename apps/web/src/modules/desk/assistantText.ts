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

import type {AssistantTurn,Proposal,WorkStep} from './assistantApi';
export function visiblePlan(turn:AssistantTurn){
  const items=new Map<string,WorkStep>();
  for(const [index,step] of (turn.metadata.work?.plan??turn.metadata.plan??[]).entries()){
    const key=step.tool?JSON.stringify([step.tool,step.tool==='create_device_request'?(step.device_name?[step.device_type,step.quantity,step.device_name.trim()]:[step.device_type,step.quantity]):step.id??step.title,step.to??step.assignee_id??'']):step.key??String(index);
    const previous=items.get(key);
    if(!previous||step.status==='complete'||previous.status!=='complete'&&step.status==='blocked')items.set(key,step);
  }
  return [...items.values()];
}
import {isTicketStatus,statusLabel} from '../../lib/ticketWorkflow';
export function actionText(action:Proposal){
  if(action.summary)return action.summary;
  const record=action.result?.record;
  const name=record?.title?'“'+record.title+'”':action.fields.id?'phiếu '+action.fields.id.slice(0,8):'yêu cầu';
  const tool=action.tool??action.result?.action;
  if(tool==='reply_ticket')return 'Đã gửi phản hồi cho '+name+'.';
  if(tool==='claim_ticket')return 'Đã nhận '+name+'.';
  if(tool==='assign_ticket')return 'Đã phân công '+name+(record?.assignee_name?' cho '+record.assignee_name:'')+'.';
  if(tool==='create_device_request')return 'Đã tạo đề nghị cấp thiết bị, đang chờ quản lý phê duyệt.';
  const state=record?.status??action.fields.to;
  if(tool==='transition_ticket'||tool==='transition_device_request')return 'Đã cập nhật '+name+' sang “'+(isTicketStatus(state)?statusLabel(state):({approved:'Đã duyệt',rejected:'Đã từ chối',preparing:'Đang chuẩn bị',handed_over:'Đã bàn giao'} as Record<string,string>)[state]??'trạng thái được yêu cầu')+'”.';
  return action.result?.ticket_id?'Đã tạo phiếu hỗ trợ.':'Đã thực hiện thao tác được xác nhận.';
}
export function turnActions(turn:AssistantTurn){
  return [...new Map([...(turn.metadata.actions??[]),turn.metadata.proposal].filter((item):item is Proposal=>Boolean(item)).map(item=>[item.id,item])).values()];
}
export function visibleAnswer(turn:AssistantTurn){
  const applied=turnActions(turn).filter(action=>action.status==='applied');
  let answer=turn.answer;
  for(const action of applied){const r=action.result,id=r?.ticket_id??r?.resource_id;if(r?.id&&id&&r.id!==id)answer=answer.replaceAll(r.id,id);}
  if(/"(?:ticket_version|expected_version|resource_type|assigned_team_id|requester_id|request_fields|actor_type|record|goal)"\s*:|"action"\s*:\s*"(?:transition_|reply_|claim_|assign_|create_)/i.test(answer))
    return applied.length?applied.map(actionText).join('\n'):'Kết quả kỹ thuật đã được ẩn. Bạn có thể yêu cầu Agent kiểm tra lại trạng thái phiếu để nhận bản tổng hợp bằng tiếng Việt.';
  if(applied.length&&/^(?:Đề xuất bên dưới chưa|Phản hồi bên dưới chưa|Nội dung thao tác Agent dự kiến)/.test(answer))return applied.map(actionText).join('\n');
  return answer;
}
