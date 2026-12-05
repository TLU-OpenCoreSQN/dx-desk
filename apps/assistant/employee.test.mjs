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
import {actionKey,effectiveWork} from './work.mjs';
import {deviceInputQuestion} from './inputs.mjs';
import {allowsAutomaticQuestion} from './permissions.mjs';
const ticket='10000000-0000-4000-8000-000000000001',device='20000000-0000-4000-8000-000000000001';
const reply='Tôi đã đổi cổng USB nhưng chuột vẫn không hoạt động.';
const deviceArgs={device_type:'mouse',quantity:'1',reason:'Xin cấp chuột mới vì chuột cũ đã hỏng, không thể tiếp tục làm việc.'};
const call=(name,args={})=>({id:name,name,arguments:args});
const read=()=>call('get_ticket',{id:ticket,offset:'',limit:''});
const write=()=>call('reply_ticket',{id:ticket,expected_version:'3',message:reply});
const tasks=[{tool:'reply_ticket',id:ticket,message:reply,goal:'Bổ sung kết quả kiểm tra chuột vào phiếu.'},{tool:'create_device_request',device_type:'mouse',quantity:'1',goal:'Gửi đề nghị cấp một chuột mới.'}];
function run(rounds,{question='Gửi phản hồi vào phiếu rồi tạo đề nghị cấp một chuột mới theo lý do đã cung cấp.',work={request:question,completed:[]}}={}){
  const events=[],effects=[];let round=0;
  const dependencies={routeTopic:async()=>({topic:'service_desk'}),knowledge:async()=>[],available:async()=>['get_ticket','reply_ticket','create_device_request','assign_ticket'],
    async*complete(messages,tools){const step=rounds[round++];yield typeof step==='function'?step(messages,tools):step??{content:'Đã xử lý các tác vụ hợp lệ.'};},
    invoke:async name=>{assert.equal(name,'get_ticket');return {ticket:{id:ticket,title:'Chuột hỏng',status:'new',ticket_version:3},events:[]};},
    completedAction:key=>work.completed?.find(item=>item.key===key),
    propose:(_owner,tool,fields)=>({id:'action-'+effects.length,tool,fields,execution:'automatic',agent_mode:'autonomous'}),
    executeAction:async offer=>{effects.push(offer);return offer.tool==='reply_ticket'?{id:offer.id,ticket_id:ticket,action:offer.tool,record:{id:ticket,title:'Chuột hỏng',status:'new'}}:{id:offer.id,ticket_id:null,action:offer.tool,resource_id:device,resource_type:'device_request',record:{id:device,status:'pending',device_type:'mouse',quantity:1}};}};
  return {effects,events,work,execute:()=>answer({caller:{id:'employee',roles:['Employee']},question,authorizationQuestion:work.continuing?work.request+'\n'+question:question,work,mode:'autonomous',signal:new AbortController().signal,dependencies,emit:(type,data)=>events.push({type,...data})})};
}
test('Employee Full access finishes reply and device creation even after a premature final answer',async()=>{
  const h=run([(messages,tools)=>{
    assert.ok(!tools.some(tool=>tool.function.name==='assign_ticket'));
    return {tool_calls:[call('record_work_plan',{tasks:JSON.stringify(tasks)}),read()]};
  },{tool_calls:[write()]},{content:'Đã xong.'},messages=>{
    assert.match(messages.at(-1).content,/Yêu cầu chưa hoàn tất/);return {tool_calls:[call('create_device_request',deviceArgs)]};
  },{content:'Đã bổ sung vào phiếu và gửi đề nghị chuột, chờ quản lý duyệt.'}]);
  assert.equal((await h.execute()).state,'complete');assert.equal(h.effects.length,2);
  assert.ok(h.effects.every(action=>action.execution==='automatic'));
  assert.ok(h.work.plan.every(step=>step.status==='complete'));
  const output=h.events.filter(event=>event.type==='delta').map(event=>event.text).join('');assert.match(output,/chờ quản lý/);assert.doesNotMatch(output,/"record"|"resource_type"|chờ xác nhận/);
});
test('Employee làm tiếp reconciles a completed reply and performs only the pending device request',async()=>{
  const result={action:'reply_ticket',ticket_id:ticket,record:{id:ticket,status:'new'}};
  const work=effectiveWork('Làm tiếp',{work:{id:'old',request:'Gửi phản hồi vào phiếu rồi tạo đề nghị cấp chuột.',status:'paused',completed:[{key:actionKey('reply_ticket',write().arguments),tool:'reply_ticket',summary:'Đã gửi phản hồi.',result}],plan:[{...tasks[0],status:'complete'},{...tasks[1],status:'pending'}]}},'next');
  const h=run([{tool_calls:[write()]},{tool_calls:[call('create_device_request',deviceArgs)]},{content:'Đã gửi nốt đề nghị, không lặp phản hồi.'}],{question:'Làm tiếp',work});
  assert.equal((await h.execute()).state,'complete');assert.equal(h.effects.length,1);assert.equal(h.effects[0].tool,'create_device_request');
});
test('Employee device creation asks specific missing fields without a proposal or a write',async()=>{
  const h=run([{tool_calls:[call('create_device_request',{device_type:'',quantity:'',reason:''})]}],{question:'Tạo đề nghị cấp thiết bị cho tôi.'});
  assert.equal((await h.execute()).state,'needs_input');assert.equal(h.effects.length,0);assert.match(h.work.input_question,/loại thiết bị.*số lượng.*lý do/);
  assert.ok(!h.events.some(event=>event.type==='proposal'));
  assert.equal(deviceInputQuestion(deviceArgs),null);assert.ok(deviceInputQuestion({...deviceArgs,quantity:'11'}));
  // "Thiết bị khác" phải có tên cụ thể trước khi gửi.
  assert.match(deviceInputQuestion({...deviceArgs,device_type:'other'}),/tên thiết bị cụ thể/);
  assert.equal(deviceInputQuestion({...deviceArgs,device_type:'other',device_name:'Máy chiếu mini'}),null);
});
test('an Employee status question cannot trigger a hallucinated reply',async()=>{
  const h=run([{tool_calls:[read()]},{tool_calls:[write()]},{content:'Phiếu vẫn Mới tạo, chưa thay đổi dữ liệu.'}],{question:'Xem trạng thái phiếu của tôi.'});
  assert.equal((await h.execute()).state,'complete');assert.equal(h.effects.length,0);
  assert.ok(!h.events.some(event=>event.type==='proposal'));
  assert.equal(allowsAutomaticQuestion('Xin cấp cho tôi một chuột mới vì chuột cũ hỏng.'),true);
  assert.equal(allowsAutomaticQuestion('Hướng dẫn xin cấp thiết bị mới như thế nào?'),false);
});
test('làm tiếp after a completed Employee plan returns receipts without another model call or mutation',async()=>{
  const work={request:'Gửi phản hồi rồi tạo đề nghị cấp chuột.',continuing:true,completed:[{summary:'Đã gửi phản hồi.'},{summary:'Đã tạo đề nghị cấp thiết bị.'}],plan:tasks.map(task=>({...task,status:'complete'}))};
  const h=run([()=>assert.fail('completed work must not re-plan')],{question:'Làm tiếp',work});
  assert.equal((await h.execute()).state,'complete');assert.equal(h.effects.length,0);
  assert.match(h.events.find(event=>event.type==='delta').text,/không thực hiện lại/);
});
