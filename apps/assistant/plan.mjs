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

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const writes=['create_ticket','create_device_request','create_task','claim_ticket','reply_ticket','transition_ticket','assign_ticket','transition_device_request'];
// Đề nghị thiết bị khớp theo loại, số lượng và tên cụ thể (nếu bước có tên): hai "Thiết bị khác" khác tên là hai việc.
const sameDevice=(step,args)=>step.device_type===args.device_type&&step.quantity===String(args.quantity)&&(!step.device_name||step.device_name.trim()===String(args.device_name??'').trim());
const matches=(step,tool,args)=>step.tool===tool&&(tool==='create_device_request'?sameDevice(step,args):['create_ticket','create_task'].includes(tool)?step.title===args.title:step.id===args.id)&&(!step.to||step.to===args.to)&&(!step.assignee_id||step.assignee_id===args.assignee_id);
const deviceKey=step=>step.device_name?[step.device_type,step.quantity,step.device_name.trim()]:[step.device_type,step.quantity];
const signature=step=>JSON.stringify([step.tool,step.tool==='create_device_request'?deviceKey(step):step.id??step.title,step.to??step.assignee_id??'']);
export function planTarget(tool,args){
  const keys=tool==='create_device_request'?['device_type','quantity','device_name']:['create_ticket','create_task'].includes(tool)?['title']:tool==='assign_ticket'?['id','assignee_id']:tool.startsWith('transition_')?['id','to']:['id'];
  return Object.fromEntries(keys.filter(key=>args[key]!==undefined).map(key=>[key,args[key]]));
}
export function normalizePlan(work){
  if(!work.plan)return;
  const steps=new Map();
  for(const step of work.plan){const key=signature(step),old=steps.get(key);if(!old||step.status==='complete'||old.status!=='complete'&&step.status==='blocked')steps.set(key,step);}
  work.plan=[...steps.values()];
}
export function setWorkPlan(work,raw,allowed){
  let list;try{list=JSON.parse(raw);}catch{return {error:'Kế hoạch cần là một mảng JSON hợp lệ.'};}
  if(!Array.isArray(list)||!list.length||list.length>50)return {error:'Kế hoạch cần từ 1 đến 50 bước cụ thể.'};
  const allowedKeys=['tool','id','to','assignee_id','message','title','goal','device_type','device_name','quantity'];
  for(const step of list){
    const scoped=typeof step?.tool==='string'&&step.tool.startsWith('transition_')?['id','to']:step?.tool==='assign_ticket'?['id','assignee_id']:step?.tool==='reply_ticket'?['id','message']:step?.tool==='create_device_request'?['device_type','device_name','quantity']:['create_ticket','create_task'].includes(step?.tool)?['title']:['id'];
    if(!step||typeof step!=='object'||Array.isArray(step)||Object.keys(step).some(key=>!allowedKeys.includes(key))||
      Object.keys(step).some(key=>!['tool','goal',...scoped].includes(key))||
      !writes.includes(step.tool)||!allowed.includes(step.tool)||typeof step.goal!=='string'||!step.goal.trim()||step.goal.length>180||
      Object.values(step).some(value=>typeof value!=='string')||
      (step.tool==='create_device_request'?(!['laptop','monitor','keyboard','mouse','other'].includes(step.device_type)||!/^(?:[1-9]|10)$/.test(step.quantity??'')):['create_ticket','create_task'].includes(step.tool)?!step.title||step.title.length>150:!uuid.test(step.id??''))||
      (step.tool.startsWith('transition_')&&(!step.to||step.to.length>32))||
      (step.tool==='assign_ticket'&&!uuid.test(step.assignee_id??''))||(step.message?.length??0)>2000||(step.device_name?.length??0)>120)
      return {error:'Mỗi bước cần công cụ được cấp, mục tiêu cụ thể và mã phiếu hợp lệ; thao tác tạo mới cần tiêu đề, chuyển trạng thái cần trạng thái đích.'};
  }
  normalizePlan(work);
  const steps=new Map((work.plan??[]).map(step=>[signature(step),step]));
  for(const step of list){const key=signature(step),old=steps.get(key);steps.set(key,{...step,goal:step.goal.trim(),status:old?.status??'pending',...(old?.reason?{reason:old.reason}:{})});}
  if(steps.size>50)return {error:'Kế hoạch hiện tại đã đủ 50 bước. Hãy hoàn tất công việc hiện tại trước.'};
  if(JSON.stringify([...steps.values()]).length>24000)return {error:'Kế hoạch quá dài. Dùng mô tả ngắn, không chép toàn bộ nội dung phiếu vào kế hoạch.'};
  work.plan=[...steps.values()];
  for(const complete of work.completed??[]){
    const r=complete.result??{};const args=complete.target??{id:r.resource_id??r.ticket_id,title:r.record?.title,to:r.record?.status,device_type:r.record?.device_type,device_name:r.record?.device_name??undefined,quantity:r.record?.quantity};
    for(const step of work.plan)if(matches(step,r.action??complete.tool,args)&&(!step.assignee_id||args.assignee_id===step.assignee_id))step.status='complete';
  }
  return planProgress(work);
}
export function finishPlanStep(work,tool,args,result){
  const step=work.plan?.find(step=>step.status==='pending'&&matches(step,tool,args));
  if(!step)return false;
  step.status=result?.error?'blocked':'complete';
  if(result?.error)step.reason=String(result.error).slice(0,500);
  return true;
}
export function pendingPlanStep(work,tool,args){return work.plan?.find(step=>step.status==='pending'&&matches(step,tool,args));}
export function planProgress(work){return {steps:(work.plan??[]).map(step=>({key:signature(step),goal:step.goal,status:step.status,...(step.reason?{reason:step.reason}:{})})),remaining:work.plan?.filter(step=>step.status==='pending').length??0};}
