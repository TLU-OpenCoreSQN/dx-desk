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
import {answer} from './chat.mjs';
import {effectiveWork,rememberFocus,humanAnswer} from './work.mjs';
import {ticketInputQuestion} from './inputs.mjs';
import {setWorkPlan} from './plan.mjs';
const categories=[{code:'hardware',name:'Phần cứng',requirement_fields:[{key:'device_code',label:'Mã thiết bị',required:true},{key:'location',label:'Vị trí làm việc',required:true}]}];
const request='Tạo cho tôi 1 phiếu báo thay thế chuột mới, vì chuột cũ đã hỏng';
const fields={category:'hardware',title:'Thay chuột bị hỏng',description:'Chuột cũ bị hỏng, cần thay chuột mới.'};
const call=(name,args={})=>({id:name,name,arguments:args});
function fixture(rounds,{question=request,work={id:'draft',request,completed:[]},mode='autonomous',roles=['Employee']}={}){
  const events=[],effects=[];let count=0;
  const dependencies={available:async()=>['ticket_categories','create_ticket','assign_ticket'],knowledge:async()=>[],routeTopic:async()=>({topic:'hardware'}),
    async*complete(messages,tools){const round=rounds[count++];const result=typeof round==='function'?round(messages,tools):round??{content:'Đã ghi nhận kết quả.'};
      const tasks=(result.tool_calls??[]).filter(call=>call.name==='create_ticket').map(call=>({tool:'create_ticket',title:call.arguments.title,goal:'Tạo phiếu theo yêu cầu.'}));
      if(tasks.length)setWorkPlan(work,JSON.stringify(tasks),['create_ticket']);
      yield result;},
    invoke:async name=>{assert.equal(name,'ticket_categories');return {data:categories};},
    propose:(_id,tool,fields)=>({id:'receipt',tool,fields,execution:mode==='autonomous'?'automatic':'manual'}),
    executeAction:async offer=>{effects.push(offer);return {ticket_id:'10000000-0000-4000-8000-000000000001'};}};
  return {events,effects,work,run:()=>answer({caller:{id:'employee',roles},signal:new AbortController().signal,question,authorizationQuestion:work.continuing?work.request+'\n'+question:question,work,mode,dependencies,emit:(type,data)=>events.push({type,...data})})};
}
test('personal Agent requests real missing inputs before any proposal or creation',async()=>{
  const h=fixture([{tool_calls:[call('ticket_categories')]},{tool_calls:[call('create_ticket',fields)]}]);
  const outcome=await h.run();assert.equal(outcome.state,'needs_input');assert.equal(h.effects.length,0);
  assert.match(h.work.input_question,/Mã thiết bị; Vị trí làm việc/);
  assert.ok(!h.events.some(event=>event.type==='proposal'));
});
test('personal Agent resumes the same creation across multiple supplied inputs and creates only once',async()=>{
  const previous={id:'draft',request,status:'needs_input',input_question:'Mã thiết bị và vị trí làm việc?',completed:[]};
  const first=effectiveWork('Mã thiết bị là MOUSE-QA-0512',{work:previous},'next');
  assert.equal(first.id,'draft');assert.match(first.request,/chuột cũ đã hỏng/);assert.match(first.request,/MOUSE-QA-0512/);
  const h=fixture([{tool_calls:[call('ticket_categories')]},{tool_calls:[call('create_ticket',{...fields,fields:JSON.stringify({device_code:'MOUSE-QA-0512'})})]}],{question:'Mã thiết bị là MOUSE-QA-0512',work:first});
  assert.equal((await h.run()).state,'needs_input');assert.equal(h.effects.length,0);assert.doesNotMatch(h.work.input_question,/bổ sung giúp mình: Mã thiết bị/);
  h.work.status='needs_input';
  const second=effectiveWork('Ở phòng QA-301, tầng 3',{work:h.work},'last');
  const ready={...fields,fields:JSON.stringify({device_code:'MOUSE-QA-0512',location:'Phòng QA-301, tầng 3'})};
  const done=fixture([{tool_calls:[call('ticket_categories')]},(messages,tools)=>{
    assert.match(JSON.stringify(messages),/MOUSE-QA-0512/);assert.match(JSON.stringify(messages),/QA-301/);
    assert.ok(!tools.some(tool=>tool.function.name==='assign_ticket'));
    return {tool_calls:[call('create_ticket',ready)]};
  },{content:'Đã tạo phiếu thay chuột hỏng theo thông tin của bạn.'}],{question:'Ở phòng QA-301, tầng 3',work:second});
  assert.equal((await done.run()).state,'complete');assert.equal(done.effects.length,1);
  assert.equal(done.effects[0].execution,'automatic');
});
test('Full access keeps a specific clarification instead of replacing it with the no-plan fallback',async()=>{
  const work={id:'assign',request:'Chuyển người phụ trách cho tôi',completed:[],focus:[{type:'ticket',id:'10000000-0000-4000-8000-000000000001',title:'Phiếu chuột hỏng'}]};
  const h=fixture([(messages)=>{assert.match(JSON.stringify(messages),/Phiếu chuột hỏng/);return {tool_calls:[call('request_inputs',{question:'Bạn muốn chuyển phiếu chuột hỏng cho kỹ thuật viên nào?'})]};}],{question:work.request,work,roles:['Manager']});
  const outcome=await h.run();assert.equal(outcome.state,'needs_input');assert.equal(h.effects.length,0);
  const text=h.events.filter(event=>event.type==='delta').map(event=>event.text).join('');
  assert.match(text,/kỹ thuật viên nào/);assert.doesNotMatch(text,/Chưa lập được kế hoạch/);
});
test('new commands retain reference context without inheriting permission to rerun the old plan',()=>{
  const old={id:'old',request:'Duyệt hai phiếu',completed:[],plan:[{tool:'transition_ticket',id:'ticket',to:'assigned',status:'complete'}]};
  rememberFocus(old,'get_ticket',{ticket:{id:'ticket',title:'Thay chuột'}});
  const next=effectiveWork('Chuyển người phụ trách cho tôi',{work:old},'new');
  assert.equal(next.continuing,false);assert.equal(next.id,'new');assert.equal(next.plan,undefined);assert.equal(next.focus[0].title,'Thay chuột');
  for(const question of ['Không tạo nữa','Bỏ qua, tạo phiếu khác']){
    const cancelled=effectiveWork(question,{work:{...old,status:'needs_input'}},'cancel');assert.equal(cancelled.continuing,false);
  }
});
test('a natural-language clarification in Full access survives the plan guard without another model round',async()=>{
  const work={request:'Chuyển người phụ trách cho tôi',completed:[]};
  const h=fixture([{content:'Bạn muốn giao phiếu T09 cho kỹ thuật viên nào? Mình chưa thay đổi dữ liệu.'}],{question:work.request,work,roles:['Manager']});
  assert.equal((await h.run()).state,'needs_input');
  assert.match(h.work.input_question,/T09/);assert.equal(h.effects.length,0);
  assert.doesNotMatch(h.events.filter(event=>event.type==='delta').map(event=>event.text).join(''),/Chưa lập được kế hoạch/);
});
test('required-field validation rejects unknown values and asks only the still missing labels',()=>{
  assert.match(ticketInputQuestion({...fields,fields:'{"device_code":"Chưa cung cấp","location":"QA-301"}'},categories),/Mã thiết bị/);
  assert.equal(ticketInputQuestion({...fields,fields:'{"device_code":"M01","location":"QA-301"}'},categories),null);
});
test('an empty provider response cannot silently complete or discard personal ticket creation',async()=>{
  const h=fixture([{content:''},{tool_calls:[call('ticket_categories')]},{tool_calls:[call('create_ticket',{...fields,fields:'{"device_code":"M01","location":"QA-301"}'})]},{content:'Đã tạo phiếu.'}]);
  assert.equal((await h.run()).state,'complete');assert.equal(h.effects.length,1);
  const output=h.events.filter(event=>event.type==='delta').map(event=>event.text).join('');assert.match(output,/Đã tạo phiếu/);
});
test('a textual offer without a tool cannot turn into an empty successful creation turn',async()=>{
  const h=fixture([{content:'Đề xuất bên dưới chưa được thực hiện.'},{tool_calls:[call('ticket_categories')]},{tool_calls:[call('create_ticket',{...fields,fields:'{"device_code":"M01","location":"QA-301"}'})]},{content:'Đã tạo phiếu.'}]);
  assert.equal((await h.run()).state,'complete');assert.equal(h.effects.length,1);
});
test('continuing a completed personal creation returns the existing ticket without calling the model or tools',async()=>{
  const id='10000000-0000-4000-8000-000000000001';
  const work={request,continuing:true,completed:[{tool:'create_ticket',summary:'Đã tạo phiếu hỗ trợ.',result:{ticket_id:id}}]};
  const h=fixture([()=>assert.fail('must not plan another creation')],{question:'Làm tiếp',work});
  assert.equal((await h.run()).state,'complete');assert.equal(h.effects.length,0);assert.match(h.events.find(event=>event.type==='delta').text,new RegExp(id));
  assert.equal(humanAnswer('Mã phiếu: action-id',[{status:'applied',result:{id:'action-id',ticket_id:id}}]),'Mã phiếu: '+id);
});
