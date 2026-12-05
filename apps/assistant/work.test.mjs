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
import {answer,tools} from './chat.mjs';
import {actionKey,effectiveWork,humanAnswer} from './work.mjs';
import {conversationContext} from './context.mjs';
import {setWorkPlan} from './plan.mjs';

const ids=Array.from({length:6},(_,i)=>'10000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
const get=(id,seq='read')=>({id:seq+id,name:'get_ticket',arguments:{id,offset:'',limit:''}});
const transition=(id,to,note='Xử lý đúng yêu cầu.')=>({id:'write'+id,name:'transition_ticket',arguments:{id,expected_version:'2',to,note,resolution_note:''}});
function runner(rounds,{question='Từ chối hai phiếu hết hạn, hỏi rõ hai phiếu HIGH và duyệt các phiếu còn lại.',work,authorizationQuestion=question,fixturePlan=true}={}){
  work??={request:question,completed:[]};
  if(fixturePlan){
    const steps=rounds.flatMap(round=>round?.tool_calls??[]).filter(call=>tools[call.name]?.write).map(call=>({tool:call.name,...Object.fromEntries(Object.entries(call.arguments).filter(([key])=>['id','to','assignee_id','title','message'].includes(key))),goal:'Xử lý phiếu mẫu theo yêu cầu.'}));
    if(steps.length)setWorkPlan(work,JSON.stringify(steps),Object.keys(tools));
  }
  const events=[],effects=[],offers=[];let round=0;
  const dependencies={available:async()=>Object.keys(tools),routeTopic:async()=>({topic:'service_desk'}),knowledge:async()=>[],
    async*complete(messages,definitions){const step=rounds[round++];if(typeof step==='function')yield await step(messages,definitions);else yield step??{content:'Đã kiểm tra kết quả và tổng hợp các đầu việc.'};},
    invoke:async(_name,args)=>({ticket:{id:args.id,title:'Phiếu mẫu '+args.id.slice(-1),status:'pending_approval',ticket_version:2},allowed_transitions:['assigned','new']}),
    completedAction:key=>work?.completed?.find(item=>item.key===key),
    propose:(_owner,tool,fields)=>{const offer={id:'action-'+offers.length,tool,label:tools[tool].label,fields,execution:'automatic',agent_mode:'autonomous',status:'pending'};offers.push(offer);return offer;},
    executeAction:async offer=>{effects.push(offer);return {id:offer.id,action:offer.tool,ticket_id:offer.fields.id,record:{id:offer.fields.id,title:'Phiếu mẫu',status:offer.fields.to??'pending_approval'}};},
  };
  return {effects,offers,events,dependencies,run:()=>answer({caller:{id:'manager',roles:['Manager'],token:'fixture'},signal:new AbortController().signal,question,authorizationQuestion,work,mode:'autonomous',dependencies,emit:(type,data)=>events.push({type,...data})})};
}
test('full mode performs all six requested operations before a final Vietnamese review, without confirmation',async()=>{
  const writes=[transition(ids[0],'new'),transition(ids[1],'new'),...ids.slice(2,4).map(id=>({id:'ask'+id,name:'reply_ticket',arguments:{id,expected_version:'2',message:'Bạn bổ sung mục đích và phạm vi quyền cần dùng nhé.'}})),transition(ids[4],'assigned'),transition(ids[5],'assigned')];
  const h=runner([{tool_calls:ids.map(id=>get(id))},{tool_calls:writes},(messages)=>{
    assert.equal(messages.filter(message=>message.role==='tool').length,12);
    return {content:'Hai phiếu hết hạn đã từ chối, hai phiếu ưu tiên cao đã nhận yêu cầu bổ sung; hai phiếu còn lại đã duyệt.'};
  }]);
  await h.run();assert.equal(h.effects.length,6);
  assert.deepEqual(h.effects.map(effect=>effect.tool),writes.map(write=>write.name));
  const output=h.events.filter(event=>event.type==='delta').map(event=>event.text).join('');
  assert.match(output,/Đã thực hiện 6 thao tác/);assert.doesNotMatch(output,/chờ.*xác nhận|"record"|"ticket_version"/i);
});

test('full mode executes all proposed operations for làm theo đề xuất without creating a manual preview',async()=>{
  const h=runner([{tool_calls:[get(ids[0]),get(ids[1])]},{tool_calls:[transition(ids[0],'assigned'),transition(ids[1],'new')]},{content:'Đã làm đủ các thao tác được yêu cầu.'}],{question:'OK, làm theo đề xuất trên.'});
  await h.run();assert.equal(h.effects.length,2);assert.equal(h.offers.length,2);
  assert.ok(h.offers.every(offer=>offer.execution==='automatic'));
});

test('full mode cannot turn a guidance question into a manual confirmation prompt or mutation',async()=>{
  const h=runner([{tool_calls:[get(ids[0])]},{tool_calls:[transition(ids[0],'assigned')]},{content:'Đây là hướng dẫn, chưa thay đổi phiếu.'}],{question:'Có nên duyệt phiếu này không?'});
  await h.run();assert.equal(h.offers.length,0);assert.equal(h.effects.length,0);
});

test('an early final answer after one action cannot stop a multi-action plan',async()=>{
  const tasks=ids.slice(0,2).map(id=>({tool:'transition_ticket',id,to:'assigned',goal:'Duyệt phiếu '+id.slice(-1)}));
  const h=runner([{tool_calls:[{id:'plan',name:'record_work_plan',arguments:{tasks:JSON.stringify(tasks)}},...ids.slice(0,2).map(id=>get(id))]},
    {tool_calls:[transition(ids[0],'assigned')]},{content:'Đã xong, không còn việc.'},messages=>{
      assert.match(messages.at(-1).content,/Yêu cầu chưa hoàn tất/);return {tool_calls:[transition(ids[1],'assigned')]};
    },{content:'Đã làm đủ cả hai phiếu.'}],{fixturePlan:false,question:'Duyệt hai phiếu này.'});
  await h.run();assert.equal(h.effects.length,2);
  assert.doesNotMatch(h.events.filter(event=>event.type==='delta').map(event=>event.text).join(''),/không còn việc/);
});
test('a second write on the same record requires a new read after its version changes',async()=>{
  const reply={id:'reply',name:'reply_ticket',arguments:{id:ids[0],expected_version:'2',message:'Đã kiểm tra nhu cầu.'}};
  const h=runner([{tool_calls:[get(ids[0])]},{tool_calls:[transition(ids[0],'assigned'),reply]},(messages)=>{
    assert.match(messages.at(-1).content,/Cần đọc/);return {tool_calls:[get(ids[0],'fresh')]};
  },{tool_calls:[{...reply,arguments:{...reply.arguments,expected_version:'3'}}]},{content:'Đã duyệt và gửi phản hồi.'}],{question:'Duyệt phiếu rồi gửi phản hồi.'});
  let reads=0;h.dependencies.invoke=async()=>({ticket:{id:ids[0],ticket_version:++reads===1?2:3,status:'assigned'},allowed_transitions:['assigned','in_progress']});
  await h.run();assert.equal(h.effects.length,2);assert.equal(h.effects[1].fields.expected_version,'3');
});
test('làm tiếp restores the original request and skips a committed transition even with a new wording of its note',async()=>{
  const original='Từ chối hai phiếu hết hạn.';
  const key=actionKey('transition_ticket',transition(ids[0],'new').arguments);
  const work=effectiveWork('Làm tiếp',{work:{id:'work',request:original,completed:[{key,summary:'Đã từ chối phiếu thứ nhất.'}]}},'next');
  assert.equal(work.request,original);assert.equal(work.continuing,true);
  const h=runner([{tool_calls:[transition(ids[0],'new','Lý do được diễn đạt khác.')]},{tool_calls:[get(ids[1])]},{tool_calls:[transition(ids[1],'new')]},{content:'Đã xử lý nốt phiếu còn lại.'}],{question:'Làm tiếp',authorizationQuestion:work.request+'\nLàm tiếp',work});
  await h.run();assert.equal(h.effects.length,1);assert.equal(h.effects[0].fields.id,ids[1]);
});
test('a failed operation does not prevent another permitted requested operation',async()=>{
  const h=runner([{tool_calls:[get(ids[0]),get(ids[1])]},{tool_calls:[transition(ids[0],'new'),transition(ids[1],'assigned')]},{content:'Một phiếu chưa xử lý được do quyền, phiếu còn lại đã duyệt.'}]);
  h.dependencies.executeAction=async offer=>{h.effects.push(offer);return h.effects.length===1?{error:'Không đủ quyền xử lý phiếu này.',status:403}:{id:offer.id,action:offer.tool,ticket_id:offer.fields.id,record:{status:'assigned'}};};
  const outcome=await h.run();assert.equal(h.effects.length,2);assert.equal(outcome.state,'paused');
  assert.match(h.events.filter(event=>event.type==='delta').map(event=>event.text).join(''),/Không đủ quyền/);
});
test('action records are converted to Vietnamese text in both answers and conversation memory',async()=>{
  const action={id:'action',tool:'transition_ticket',label:'Cập nhật phiếu',fields:{id:ids[0],to:'new'},status:'applied',result:{id:'action',ticket_id:ids[0],action:'transition_ticket',record:{id:ids[0],title:'Phiếu CRM',status:'new',ticket_version:3}}};
  const dump='Kết quả hành động người dùng đã xác nhận: '+JSON.stringify(action.result);
  assert.match(humanAnswer(dump,[action]),/Đã cập nhật/);assert.doesNotMatch(humanAnswer(dump,[action]),/ticket_version|"record"/);
  const memory=await conversationContext({history:[{question:'Từ chối phiếu CRM.',answer:dump,status:'complete',metadata:{proposal:action}}]},async function*(){},new AbortController().signal,()=>{});
  const text=JSON.stringify(memory.messages);assert.match(text,/Phiếu CRM/);assert.doesNotMatch(text,/ticket_version|requester_id|\\"record\\"/);
});
