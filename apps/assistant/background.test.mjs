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
import {assistantServer} from './server.mjs';

const session='10000000-0000-4000-8000-000000000001';
const turn='20000000-0000-4000-8000-000000000001';
const ticket='30000000-0000-4000-8000-000000000001';
const deferred=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};
async function until(predicate){for(let n=0;n<120;n++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,20));}assert.fail('Expected background state did not arrive');}
async function harness(t,overrides={}){
  const state={begin:0,results:[],checkpoints:[]};
  const dependencies={
    identity:async token=>({id:token,roles:['Manager']}),
    beginTurn:async()=>{state.begin++;return {turn:{id:turn},session:{id:session,title:'Bộ thử nền',agent_mode:'confirm'},history:[]};},
    finishTurn:async(_session,_turn,result)=>{state.results.push(structuredClone(result));},
    checkpointTurn:async(_session,_turn,result)=>{state.checkpoints.push(structuredClone(result));},
    readSession:async(_session,token)=>{if(token!=='owner')throw Object.assign(new Error('Không tìm thấy.'),{status:404});return {turns:[{id:turn,status:state.results.at(-1)?.status??'pending'}]};},
    available:async()=>[],routeTopic:async()=>({topic:'service_desk'}),knowledge:async()=>[],
    async*complete(){yield {content:'Đã tổng hợp dữ liệu.'};},...overrides,
  };
  const server=assistantServer(dependencies);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const post=(path,body,token='owner',signal)=>fetch('http://127.0.0.1:'+server.address().port+'/api/assistant/'+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),signal});
  return {state,post,dependencies};
}

test('closing a tab leaves an authorized session job running; checkpoints and final results persist',async t=>{
  const gate=deferred();let signal;
  const h=await harness(t,{identity:async token=>({id:token,roles:['Employee']}),async*complete(_messages,_tools,current){signal=current;yield {content:'Đang đối chiếu dữ liệu. '};await gate.promise;yield {content:'Đã xử lý xong.'};}});
  const controller=new AbortController();
  const response=await h.post('chat',{session_id:session,request_id:turn,question:'Tổng hợp phiếu.'},'owner',controller.signal);
  assert.equal(response.status,200);await response.body.getReader().read();
  await until(()=>Boolean(signal));controller.abort();
  await until(()=>h.state.checkpoints.length>0);
  assert.equal(signal.aborted,false);
  assert.equal(h.state.checkpoints.at(-1).status,'pending');
  assert.match(h.state.checkpoints.at(-1).answer,/Đang đối chiếu/);
  const duplicate=await h.post('chat',{session_id:session,request_id:turn,question:'Tổng hợp phiếu.'});
  assert.equal(duplicate.status,202);assert.equal(h.state.begin,1);
  gate.resolve();await until(()=>h.state.results.length===1);
  assert.equal(h.state.results[0].status,'complete');assert.match(h.state.results[0].answer,/Đã xử lý xong/);
});

test('only the owner can explicitly stop a job from a newly opened tab',async t=>{
  let signal;const gate=deferred();
  const h=await harness(t,{async*complete(_messages,_tools,current){signal=current;await new Promise(resolve=>current.addEventListener('abort',resolve,{once:true}));gate.resolve();}});
  const response=await h.post('chat',{session_id:session,request_id:turn,question:'Chỉ đọc các phiếu.'});
  await response.body.getReader().read();await until(()=>Boolean(signal));
  assert.equal((await h.post('stop',{session_id:session,request_id:turn},'other')).status,404);
  assert.equal(signal.aborted,false);
  assert.equal((await h.post('stop',{session_id:session,request_id:turn})).status,202);
  await gate.promise;await until(()=>h.state.results.length===1);
  assert.equal(h.state.results[0].status,'interrupted');
  assert.equal((await h.post('stop',{session_id:session,request_id:turn})).status,200);
});

test('the backend performs a delegated action after tab closure, with one durable action ID',async t=>{
  const gate=deferred();let round=0;const effects=[];
  const h=await harness(t,{
    identity:async token=>({id:token,roles:['Agent']}),
    beginTurn:async()=>({turn:{id:turn},session:{id:session,agent_mode:'assist'},history:[]}),
    available:async()=>['get_ticket','claim_ticket'],
    async*complete(){if(round++===0){await gate.promise;yield {tool_calls:[{id:'read',name:'get_ticket',arguments:{id:ticket,offset:'',limit:''}}]};}else yield {tool_calls:[{id:'claim',name:'claim_ticket',arguments:{id:ticket,expected_version:'2'}}]};},
    invoke:async(name,args,_token,id,_signal,owner,sid,mode)=>{
      if(name==='get_ticket')return {ticket:{id:ticket,ticket_version:2,status:'assigned'},allowed_transitions:['in_progress']};
      assert.equal(h.state.checkpoints.at(-1).metadata.phase,'executing');
      assert.equal(h.state.checkpoints.at(-1).metadata.proposal.id,id);
      effects.push({id,owner,sid,mode,args});return {id,ticket_id:ticket,action:name,approval_mode:mode};
    },
  });
  const controller=new AbortController();
  const response=await h.post('chat',{session_id:session,request_id:turn,question:'Nhận phiếu này cho tôi.'},'owner',controller.signal);
  await response.body.getReader().read();controller.abort();gate.resolve();
  await until(()=>h.state.results.length===1);
  assert.equal(effects.length,1);assert.equal(effects[0].mode,'assist');assert.equal(effects[0].sid,session);
  assert.equal(h.state.results[0].metadata.proposal.status,'applied');
  assert.equal(h.state.results[0].metadata.proposal.result.id,effects[0].id);
});

test('an automatic action cannot run unless its exact proposal is checkpointed first',async t=>{
  let round=0;let effects=0;
  const h=await harness(t,{
    identity:async token=>({id:token,roles:['Agent']}),beginTurn:async()=>({turn:{id:turn},session:{id:session,agent_mode:'assist'},history:[]}),
    available:async()=>['get_ticket','claim_ticket'],checkpointTurn:async()=>{throw new Error('DB offline');},
    async*complete(){yield {tool_calls:[round++===0?{id:'read',name:'get_ticket',arguments:{id:ticket,offset:'',limit:''}}:{id:'claim',name:'claim_ticket',arguments:{id:ticket,expected_version:'2'}}]};},
    invoke:async name=>{if(name==='get_ticket')return {ticket:{id:ticket,ticket_version:2,status:'assigned'}};effects++;},
  });
  const response=await h.post('chat',{session_id:session,request_id:turn,question:'Nhận phiếu cho tôi.'});await response.text();
  assert.equal(effects,0);assert.equal(h.state.results[0].metadata.proposal.status,'failed');
  assert.ok(h.state.results[0].metadata.proposal.error);
  assert.equal(h.state.results[0].metadata.work.status,'paused');
});

test('a failed multi-action run retains its original work and committed receipts for làm tiếp in the same chat',async t=>{
  const secondTicket='30000000-0000-4000-8000-000000000002';
  let attempt=0,round=0;const effects=[];
  const read=id=>({id:'read-'+id,name:'get_ticket',arguments:{id,offset:'',limit:''}});
  const write=id=>({id:'write-'+id,name:'transition_ticket',arguments:{id,expected_version:'2',to:'assigned',note:'Duyệt phiếu mẫu theo yêu cầu.',resolution_note:''}});
  const original='Duyệt hai phiếu mẫu này rồi tổng hợp kết quả.';
  const h=await harness(t,{
    beginTurn:async(_session,body)=>{
      attempt++;round=0;const prior=h.state.results.at(-1);
      return {turn:{id:body.request_id},session:{id:session,agent_mode:'autonomous'},history:prior?[{question:original,...prior}]:[],work:prior?.metadata.work,work_actions:prior?.metadata.actions};
    },
    available:async()=>['get_ticket','transition_ticket'],
    async*complete(messages){
      const current=round++;
      if(attempt===1){if(current===0)yield {tool_calls:[read(ticket),{id:'plan',name:'record_work_plan',arguments:{tasks:JSON.stringify([ticket,secondTicket].map(id=>({tool:'transition_ticket',id,to:'assigned',goal:'Duyệt phiếu mẫu.'})))}}]};else if(current===1)yield {tool_calls:[write(ticket)]};else throw new Error('Provider temporarily unavailable');}
      else{
        assert.match(JSON.stringify(messages),/Duyệt hai phiếu mẫu này/);
        assert.match(JSON.stringify(messages),/Đã cập nhật/);
        yield current===0?{tool_calls:[write(ticket),read(secondTicket)]}:current===1?{tool_calls:[write(secondTicket)]}:{content:'Đã hoàn tất hai phiếu theo yêu cầu gốc.'};
      }
    },
    invoke:async(name,args,_token,id)=>{
      if(name==='get_ticket')return {ticket:{id:args.id,title:'Phiếu thử '+args.id.slice(-1),ticket_version:2,status:'pending_approval'},allowed_transitions:['assigned']};
      effects.push(args.id);return {id,action:name,ticket_id:args.id,approval_mode:'autonomous',record:{id:args.id,title:'Phiếu thử '+args.id.slice(-1),status:'assigned'}};
    },
  });
  await (await h.post('chat',{session_id:session,request_id:turn,question:original})).text();
  assert.equal(h.state.results[0].status,'error');assert.equal(h.state.results[0].metadata.work.status,'paused');
  assert.equal(h.state.results[0].metadata.actions.filter(action=>action.status==='applied').length,1);
  await (await h.post('chat',{session_id:session,request_id:'20000000-0000-4000-8000-000000000002',question:'Làm tiếp'})).text();
  assert.deepEqual(effects,[ticket,secondTicket]);
  assert.equal(h.state.results[1].metadata.work.request,original);
  assert.equal(h.state.results[1].metadata.work.completed.length,2);
  assert.equal(h.state.results[1].status,'complete');
  assert.doesNotMatch(h.state.results[1].answer,/"record"|ticket_version|chờ xác nhận/);
});

test('Full access follows a discussed plan and executes every action without falling back to manual confirmation',async t=>{
  const other='30000000-0000-4000-8000-000000000002';let round=0;const effects=[];
  const h=await harness(t,{
    beginTurn:async()=>({turn:{id:turn},session:{id:session,agent_mode:'autonomous'},history:[{question:'Review hai phiếu mẫu.',answer:'Đề xuất duyệt cả hai phiếu đã đủ điều kiện.',status:'complete',metadata:{}}]}),
    available:async()=>['get_ticket','transition_ticket'],
    async*complete(){
      yield round++===0?{tool_calls:[...[ticket,other].map(id=>({id:'read-'+id,name:'get_ticket',arguments:{id,offset:'',limit:''}})),{id:'plan',name:'record_work_plan',arguments:{tasks:JSON.stringify([ticket,other].map(id=>({tool:'transition_ticket',id,to:'assigned',goal:'Duyệt phiếu mẫu.'})))}}]}:round===2?{tool_calls:[ticket,other].map(id=>({id:'write-'+id,name:'transition_ticket',arguments:{id,expected_version:'2',to:'assigned',note:'Đủ điều kiện theo đề xuất đã trao đổi.',resolution_note:''}}))}:{content:'Đã duyệt đủ hai phiếu theo đề xuất.'};
    },
    invoke:async(name,args,_token,id,_signal,_owner,_session,mode)=>{
      if(name==='get_ticket')return {ticket:{id:args.id,status:'pending_approval',ticket_version:2},allowed_transitions:['assigned']};
      assert.equal(mode,'autonomous');effects.push(args.id);return {id,action:name,ticket_id:args.id,approval_mode:mode,record:{id:args.id,status:'assigned'}};
    },
  });
  const response=await h.post('chat',{session_id:session,request_id:turn,question:'OK, làm theo đề xuất trên.'});
  await response.text();assert.deepEqual(effects,[ticket,other]);
  assert.equal(h.state.results[0].metadata.actions.length,2);
  assert.ok(h.state.results[0].metadata.actions.every(action=>action.execution==='automatic'&&action.status==='applied'));
  assert.equal(h.state.results[0].metadata.work.status,'complete');
});
