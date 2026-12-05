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

import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHmac } from "node:crypto";

export function registerAgentIntegration({
  admin,
  call,
  api,
  users,
  tokens,
  seedState,
}) {
  test('directory import eligibility: only the trusted provisioner projects Agent role into roster',async()=>{
    const team=(await admin.query('SELECT id FROM public.teams WHERE active ORDER BY id LIMIT 1')).rows[0].id;
    const member=randomUUID(),client=await admin.connect();
    try{
      await client.query('BEGIN');await client.query('SET LOCAL ROLE authenticated');
      await assert.rejects(client.query('SELECT private.employee_import_roster($1,$2,$3::uuid[],$4::boolean)',[member,'QA imported technician',[team],true]),error=>error.code==='42501');
      await client.query('ROLLBACK');await client.query('BEGIN');await client.query('SET LOCAL ROLE api_login');
      await client.query('SELECT private.employee_import_roster($1,$2,$3::uuid[],$4::boolean)',[member,'QA imported technician',[team],true]);
      await client.query('COMMIT');
      assert.equal((await admin.query('SELECT agent_eligible FROM private.team_members WHERE team_id=$1 AND user_id=$2',[team,member])).rows[0].agent_eligible,true);
      await client.query('BEGIN');await client.query('SET LOCAL ROLE api_login');
      await client.query('SELECT private.employee_import_roster($1,$2,$3::uuid[],$4::boolean)',[member,'QA imported manager',[team],false]);
      await client.query('COMMIT');
      assert.equal((await admin.query('SELECT agent_eligible FROM private.team_members WHERE team_id=$1 AND user_id=$2',[team,member])).rows[0].agent_eligible,false);
    }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
  });

  test('background agent: signed owner-scoped checkpoints, active sessions and exactly-once pending execution',async t=>{
    const previous=process.env.ASSISTANT_ACTION_KEY;
    const key='background-agent-integration-key-with-more-than-32-bytes';
    process.env.ASSISTANT_ACTION_KEY=key;
    t.after(()=>{if(previous===undefined)delete process.env.ASSISTANT_ACTION_KEY;else process.env.ASSISTANT_ACTION_KEY=previous;});
    const request=async(path,method='GET',body,headers={})=>{
      const response=await fetch(api()+path,{method,headers:{Authorization:'Bearer '+tokens.manager,...(body===undefined?{}:{'Content-Type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
      return {status:response.status,body:await response.json()};
    };
    const owner=users.manager.sub;
    const sign=(scope,body,who=owner)=>createHmac('sha256',key).update(JSON.stringify([who,scope,body])).digest('hex');
    const created=await request('/api/assistant-sessions','POST',{agent_mode:'assist'});
    assert.equal(created.status,201);const session=created.body.id;const turn=randomUUID();
    const start={request_id:turn,question:'Gửi phản hồi giả lập theo yêu cầu.'};
    assert.equal((await request('/api/assistant-sessions/'+session+'/turns/start','POST',start,{'X-DXDesk-Assistant-Proof':sign('start:'+session,start)})).status,200);
    const path='/internal/assistant-sessions/'+session+'/turns/'+turn+'/checkpoint';
    const work={id:turn,request:'Gửi phản hồi cho hai phiếu giả lập.',status:'running',completed:[]};
    const progress={answer:'Đang đối chiếu dữ liệu được phép đọc.',status:'pending',metadata:{steps:[],sources:[],phase:'responding',work}};
    const checkpoint=(result,who=owner)=>request(path,'POST',{owner_id:who,result},{'X-DXDesk-Assistant-Proof':sign('checkpoint:'+session+':'+turn,result,who)});
    assert.equal((await request(path,'POST',{owner_id:owner,result:progress})).status,403);
    assert.equal((await checkpoint(progress,users.a.sub)).status,404);
    await admin.query("UPDATE private.assistant_turns SET lease_until=now()+interval '10 seconds' WHERE id=$1",[turn]);
    assert.equal((await checkpoint(progress)).status,200);
    assert.ok((await admin.query("SELECT lease_until>now()+interval '4 minutes' AS renewed FROM private.assistant_turns WHERE id=$1",[turn])).rows[0].renewed,'signed live progress renews the worker lease');
    assert.equal((await request('/api/assistant-sessions')).body.data.find(row=>row.id===session).active_turn_id,turn);
    const history=(await request('/api/assistant-sessions/'+session)).body;
    assert.equal(history.turns[0].answer,progress.answer);assert.equal(history.turns[0].status,'pending');
    const ticket=await seedState('assigned');
    const args={id:ticket.id,expected_version:String(ticket.ticket_version),message:'Phản hồi giả lập chạy nền đúng một lần.'};
    const id=randomUUID();
    const offer={id,tool:'reply_ticket',fields:args,status:'pending',expires_at:new Date(Date.now()+300000).toISOString(),agent_mode:'assist',execution:'automatic'};
    const execute=(mode='assist',action=offer)=>{
      const payload=[owner,'reply_ticket',action.id,Object.fromEntries(Object.entries(action.fields).sort(([a],[b])=>a.localeCompare(b))),session];
      if(mode)payload.push(mode);
      return request('/api/assistant-tools/reply_ticket','POST',action.fields,{'Idempotency-Key':action.id,'X-DXDesk-Assistant-Session':session,
        ...(mode?{'X-DXDesk-Assistant-Mode':mode}:{}),'X-DXDesk-Assistant-Proof':createHmac('sha256',key).update(JSON.stringify(payload)).digest('hex')});
    };
    const staged={...progress,metadata:{...progress.metadata,proposal:offer}};
    assert.equal((await checkpoint(staged)).status,200);
    assert.equal((await execute()).status,403,'a thinking/reading turn cannot execute a mutation');
    staged.metadata.phase='executing';
    assert.equal((await checkpoint(staged)).status,200);
    assert.equal((await execute('')).status,409,'manual confirmation cannot run a still-pending background turn');
    const applied=await execute();assert.equal(applied.status,200,JSON.stringify(applied.body));
    assert.deepEqual(await execute(),applied);
    assert.equal(Number((await admin.query("SELECT count(*) FROM public.ticket_events WHERE ticket_id=$1 AND event_type='comment_added'",[ticket.id])).rows[0].count),1);
    const secondTicket=await seedState('assigned');
    const second={...offer,id:randomUUID(),fields:{id:secondTicket.id,expected_version:String(secondTicket.ticket_version),message:'Phản hồi cho phiếu thứ hai trong cùng lượt.'}};
    const secondStage={...staged,metadata:{...staged.metadata,actions:[offer,second],proposal:second}};
    assert.equal((await checkpoint(secondStage)).status,200);
    const secondApplied=await execute('assist',second);assert.equal(secondApplied.status,200,JSON.stringify(secondApplied.body));
    assert.deepEqual(await execute(),applied,'retrying the first action works even after the active proposal advances');
    assert.deepEqual(await execute('assist',second),secondApplied);
    assert.equal((await checkpoint(secondStage)).status,200,'a delayed pending snapshot must preserve both committed actions');
    const journal=(await request('/api/assistant-sessions/'+session)).body.turns[0].metadata.actions;
    assert.equal(journal.length,2);assert.ok(journal.every(action=>action.status==='applied'));
    assert.ok(journal.every(action=>!Object.hasOwn(action.result.record??{},'description')),'chat metadata stores compact business receipts');
    assert.equal(Number((await admin.query("SELECT count(*) FROM public.ticket_events WHERE ticket_id=$1 AND event_type='comment_added'",[secondTicket.id])).rows[0].count),1);
    const finish={...staged,status:'complete',metadata:{...staged.metadata,phase:'finished'}};
    const ended=await request('/internal/assistant-sessions/'+session+'/turns/'+turn+'/finish','POST',{owner_id:owner,result:finish},{'X-DXDesk-Assistant-Proof':sign('finish:'+session+':'+turn,finish)});
    assert.equal(ended.status,200,JSON.stringify(ended.body));
    assert.equal((await request('/api/assistant-sessions/'+session)).body.turns[0].metadata.proposal.status,'applied','finalization preserves a committed effect after a lost action response');
    assert.equal((await checkpoint(progress)).status,409,'late progress cannot overwrite a completed result');
    const next={request_id:randomUUID(),question:'Làm tiếp'};
    const resumed=await request('/api/assistant-sessions/'+session+'/turns/start','POST',next,{'X-DXDesk-Assistant-Proof':sign('start:'+session,next)});
    assert.equal(resumed.status,200);assert.equal(resumed.body.work.request,work.request);
    assert.equal(resumed.body.work_actions.filter(action=>action.status==='applied').length,2);
    await admin.query("UPDATE private.assistant_turns SET metadata=$2,lease_until=now()-interval '1 second' WHERE id=$1",[next.request_id,JSON.stringify({...progress.metadata,actions:journal,proposal:journal[1]})]);
    const expired=(await request('/api/assistant-sessions/'+session)).body.turns.find(row=>row.id===next.request_id);
    assert.equal(expired.status,'interrupted');assert.equal(expired.metadata.actions.length,2,'an expired lease cannot discard committed receipts');
    const afterExpiry={request_id:randomUUID(),question:'Làm tiếp phần còn lại'};
    const recovered=await request('/api/assistant-sessions/'+session+'/turns/start','POST',afterExpiry,{'X-DXDesk-Assistant-Proof':sign('start:'+session,afterExpiry)});
    assert.equal(recovered.status,200);assert.equal(recovered.body.work_actions.length,2);
  });

  test("role-scoped agent: real RLS reads, pagination and aggregate totals agree with authoritative rows", async () => {
    const read = (tool, args, who = "agent") =>
      call(api(), "/api/assistant-tools/read/" + tool, who, args);
    assert.equal((await read("agent_reference", {}, "a")).status, 403);
    assert.equal((await read("agent_reference", {})).status, 200);
    assert.equal(
      (await read("search_knowledge", { query: "", offset: "", limit: "10" }))
        .status,
      200,
    );
    assert.equal(
      (
        await read(
          "list_agent_tasks",
          { query: "", offset: "", limit: "10" },
          "manager",
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await read("list_tickets", {
          query: "",
          status: "",
          priority: "",
          scope: "all",
          sla: "",
          offset: "0",
          limit: "2",
        })
      ).status,
      200,
    );
    const page = await read("list_tickets", {
      query: "",
      status: "",
      priority: "",
      scope: "all",
      sla: "",
      offset: "0",
      limit: "2",
    });
    assert.ok(page.body.data.length <= 2);
    const total = Number(
      (await admin.query("SELECT count(*) AS total FROM public.tickets"))
        .rows[0].total,
    );
    assert.equal(page.body.total, total);
    assert.equal(page.body.timezone,'Asia/Ho_Chi_Minh');
    assert.match(page.body.data[0].created_at,/\+07:00$/);
    const mine=await read('list_tickets',{scope:'mine_open'});
    const mineCount=Number((await admin.query("SELECT count(*) AS total FROM public.tickets WHERE assigned_to=$1 AND status NOT IN ('closed','cancelled')",[users.agent.sub])).rows[0].total);
    assert.equal(mine.body.total,mineCount);
    assert.ok(mine.body.data.every(row=>row.assigned_to===users.agent.sub && !['closed','cancelled'].includes(row.status)));
    const report = await read(
      "operations_report",
      { from: "", to: "" },
      "manager",
    );
    assert.equal(report.status, 200, JSON.stringify(report.body));
    assert.equal(report.body.ticket_summary.total, total);
    assert.equal(
      (await read("operations_report", { from: "2026-02-30", to: "" })).status,
      400,
    );
    assert.equal(
      (
        await read("agent_reference", {
          sql: "SELECT * FROM private.assistant_sessions",
        })
      ).status,
      400,
    );
    const injection = await read("list_tickets", {
      query: "' OR true --",
      status: "",
      priority: "",
      scope: "all",
      sla: "",
      offset: "0",
      limit: "2",
    });
    assert.equal(injection.status, 200);
    assert.equal(injection.body.total, 0);
    const newest=await read('list_tickets',{sort:'newest',limit:'2'});
    assert.equal(newest.status,200,JSON.stringify(newest.body));
    assert.ok(newest.body.data.length>0);
    if(newest.body.data.length>1)assert.ok(new Date(newest.body.data[0].created_at)>=new Date(newest.body.data[1].created_at));
    const category='10000000-0000-4000-8000-000000000001';
    const byCategory=await read('list_tickets',{category_id:category});
    const expected=Number((await admin.query('SELECT count(*) AS total FROM public.tickets WHERE category_id=$1',[category])).rows[0].total);
    assert.equal(byCategory.body.total,expected);
    assert.ok(byCategory.body.data.every(row=>row.category_id===category));
    assert.equal((await read('list_tickets',{from:'2999-01-01',to:'2999-01-02'})).body.total,0);
    assert.equal((await read('list_tickets',{sort:'DROP TABLE'})).status,400);
    assert.equal((await read('list_tickets',{from:'2026-02-30'})).status,400);
    const approvalTicket=await seedState('pending_approval');
    const approvalRead=await read('get_ticket',{id:approvalTicket.id},'manager');
    assert.deepEqual(approvalRead.body.allowed_transitions,['assigned','new']);
    assert.ok(!approvalRead.body.allowed_transitions.includes('in_progress'));
  });

  test('personal Employee Agent: required inputs, ownership, idempotency and no staff powers',async t=>{
    const previous=process.env.ASSISTANT_ACTION_KEY,key='personal-agent-integration-secret-over-32-bytes';
    process.env.ASSISTANT_ACTION_KEY=key;
    t.after(()=>{if(previous===undefined)delete process.env.ASSISTANT_ACTION_KEY;else process.env.ASSISTANT_ACTION_KEY=previous;});
    const catalogue=await call(api(),'/api/assistant-tools','a');
    assert.ok(catalogue.body.tools.includes('ticket_categories'));
    for(const tool of ['assign_ticket','transition_ticket','create_task','agent_reference'])assert.ok(!catalogue.body.tools.includes(tool));
    const forms=await call(api(),'/api/assistant-tools/ticket_categories','a',{});
    assert.equal(forms.status,200);assert.ok(forms.body.data.find(row=>row.code==='hardware').requirement_fields.some(spec=>spec.key==='device_code'));
    const session=(await call(api(),'/api/assistant-sessions','a',{})).body.id;
    const otherSession=(await call(api(),'/api/assistant-sessions','b',{})).body.id;
    const args={category:'hardware',title:'[QA] Thay chuột hỏng qua Agent nhân viên',description:'Chuột cũ đã hỏng, yêu cầu thay chuột mới.',fields:JSON.stringify({device_code:'MOUSE-QA-0512',location:'Phòng QA-301'})};
    const execute=async(fields,kind='create_ticket',who='a')=>{
      const sid=who==='a'?session:otherSession;
      const id=randomUUID(),canonical=Object.fromEntries(Object.entries(fields).sort(([a],[b])=>a.localeCompare(b)));
      const offer={id,tool:kind,fields,status:'pending',expires_at:new Date(Date.now()+300000).toISOString(),agent_mode:'autonomous',execution:'automatic'};
      await admin.query(`INSERT INTO private.assistant_turns(id,session_id,owner_id,question,answer,status,metadata)
        VALUES($1,$2,$3,'Tác vụ Employee','', 'complete',$4::jsonb)`,[randomUUID(),sid,users[who].sub,JSON.stringify({steps:[],sources:[],proposal:offer})]);
      const send=async()=>{
        const response=await fetch(api()+'/api/assistant-tools/'+kind,{method:'POST',headers:{Authorization:'Bearer '+tokens[who],'Content-Type':'application/json','Idempotency-Key':id,'X-DXDesk-Assistant-Session':sid,'X-DXDesk-Assistant-Mode':'autonomous','X-DXDesk-Assistant-Proof':createHmac('sha256',key).update(JSON.stringify([users[who].sub,kind,id,canonical,sid,'autonomous'])).digest('hex')},body:JSON.stringify(fields)});
        return {status:response.status,body:await response.json()};
      };
      return {id,send,result:await send()};
    };
    const missing=await execute({...args,fields:'{}'});assert.equal(missing.result.status,422);
    assert.equal(Number((await admin.query('SELECT count(*) FROM private.assistant_actions WHERE id=$1',[missing.id])).rows[0].count),0,'missing inputs must roll back action audit and ticket together');
    const bogus=await execute({...args,fields:'{"device_code":"Chưa cung cấp","location":"QA-301"}'});assert.equal(bogus.result.status,400);
    const created=await execute(args);assert.equal(created.result.status,200,JSON.stringify(created.result.body));
    assert.deepEqual(await created.send(),created.result);
    const ticket=(await admin.query('SELECT requester_id,request_fields,status FROM public.tickets WHERE id=$1',[created.result.body.ticket_id])).rows[0];
    assert.equal(ticket.requester_id,users.a.sub);assert.deepEqual(ticket.request_fields,JSON.parse(args.fields));
    assert.equal((await call(api(),'/api/tickets/'+created.result.body.ticket_id,'b')).status,404);
    const read=(tool,args,who='a')=>call(api(),'/api/assistant-tools/read/'+tool,who,args);
    const owned=await read('get_ticket',{id:created.result.body.ticket_id});assert.equal(owned.status,200);
    assert.equal(owned.body.ticket.requester_id,users.a.sub);
    assert.equal((await read('get_ticket',{id:created.result.body.ticket_id},'b')).status,404);
    const ownList=await read('list_tickets',{scope:'mine',query:args.title});assert.ok(ownList.body.data.some(row=>row.id===created.result.body.ticket_id));
    assert.equal((await read('list_tickets',{scope:'all',query:args.title},'b')).body.total,0);
    const reply={id:created.result.body.ticket_id,expected_version:String(owned.body.ticket.ticket_version),message:'Bổ sung: chuột không nhận tín hiệu sau khi đổi cổng USB.'};
    const foreign=await execute(reply,'reply_ticket','b');assert.equal(foreign.result.status,404);
    assert.equal(Number((await admin.query('SELECT count(*) FROM private.assistant_actions WHERE id=$1',[foreign.id])).rows[0].count),0);
    const replied=await execute(reply,'reply_ticket');assert.equal(replied.result.status,200,JSON.stringify(replied.result.body));
    assert.deepEqual(await replied.send(),replied.result);
    const updated=await read('get_ticket',{id:reply.id});assert.equal(Number(updated.body.ticket.ticket_version),Number(reply.expected_version)+1);
    assert.equal(updated.body.ticket.status,owned.body.ticket.status,'a comment does not silently transition the ticket');
    assert.equal(updated.body.events.filter(event=>event.event_type==='comment_added').length,1);
    assert.equal(updated.body.events.find(event=>event.event_type==='comment_added').actor_type,'ai');
    const stale=await execute(reply,'reply_ticket');assert.equal(stale.result.status,409);
    const deviceArgs={device_type:'mouse',quantity:'1',reason:'Xin cấp chuột mới để thay chuột hỏng trong phòng QA.'};
    for(const invalid of [{...deviceArgs,requester_id:users.b.sub},{...deviceArgs,department:users.b.department},{...deviceArgs,status:'approved'},{...deviceArgs,quantity:'11'},{...deviceArgs,device_type:'server'},{...deviceArgs,reason:''}])assert.equal((await execute(invalid,'create_device_request')).result.status,400);
    const device=await execute(deviceArgs,'create_device_request');assert.equal(device.result.status,200,JSON.stringify(device.result.body));
    assert.deepEqual(await device.send(),device.result);
    const deviceId=device.result.body.resource_id,deviceDetail=await read('get_device_request',{id:deviceId});assert.equal(deviceDetail.status,200);
    assert.equal(deviceDetail.body.request.requester_id,users.a.sub);assert.equal(deviceDetail.body.request.department,users.a.department);
    assert.equal(deviceDetail.body.request.status,'pending');assert.equal(deviceDetail.body.events.length,1);assert.equal(deviceDetail.body.events[0].actor_type,'ai');
    assert.equal((await read('get_device_request',{id:deviceId},'b')).status,404);
    assert.equal((await read('list_device_requests',{query:deviceId},'b')).body.total,0);
    assert.equal((await read('list_device_requests',{query:deviceId})).body.total,1);
    for(const tool of ['agent_reference','operations_report','list_agent_tasks'])assert.equal((await read(tool,{})).status,403);
    for(const kind of ['assign_ticket','transition_ticket','create_task'])assert.equal((await execute(args,kind)).result.status,403);
  });

  test('Agent modes: persisted ownership, personal creation, signed automatic effects and mode downgrade',async t=>{
    const previous=process.env.ASSISTANT_ACTION_KEY;
    const key='automatic-agent-integration-secret-with-more-than-32-bytes';
    process.env.ASSISTANT_ACTION_KEY=key;
    t.after(()=>{if(previous===undefined)delete process.env.ASSISTANT_ACTION_KEY;else process.env.ASSISTANT_ACTION_KEY=previous;});
    const request=async(path,who='manager',method='GET',body,extra={})=>{
      const response=await fetch(api()+path,{method,headers:{Authorization:'Bearer '+tokens[who],...(body===undefined?{}:{'Content-Type':'application/json'}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});
      return {status:response.status,body:response.status===204?null:await response.json()};
    };
    assert.equal((await request('/api/assistant-sessions','a','POST',{agent_mode:'assist'})).status,403);
    assert.equal((await request('/api/assistant-sessions','manager','POST',{agent_mode:'root'})).status,400);
    const created=await request('/api/assistant-sessions','manager','POST',{agent_mode:'assist'});
    assert.equal(created.status,201,JSON.stringify(created.body));
    const session=created.body.id;
    assert.equal(created.body.agent_mode,'assist');
    assert.equal((await request('/api/assistant-sessions')).body.default_agent_mode,'assist');
    assert.equal((await request('/api/assistant-sessions','manager','POST',{})).body.agent_mode,'assist','new chats inherit the server-side preference across browser sessions');
    assert.equal((await request('/api/assistant-sessions','a','POST',{})).body.agent_mode,'autonomous','Employee starts with personal ticket creation only');
    assert.equal((await request('/api/assistant-sessions','agent','POST',{})).body.agent_mode,'autonomous','a technician without a saved preference starts in Full access');
    assert.equal((await request('/api/assistant-sessions/'+session)).body.session.agent_mode,'assist');
    assert.equal((await request('/api/assistant-sessions/'+session,'a','PATCH',{agent_mode:'confirm'})).status,404);
    const ticket=await seedState('assigned');
    const args={id:ticket.id,expected_version:String(ticket.ticket_version),message:'Nội dung phản hồi tự động đã được yêu cầu.'};
    const canonical=Object.fromEntries(Object.entries(args).sort(([a],[b])=>a.localeCompare(b)));
    const proposal=async(mode='assist')=>{
      const id=randomUUID();
      await admin.query(`INSERT INTO private.assistant_turns(id,session_id,owner_id,question,answer,status,metadata)
        VALUES($1,$2,$3,'Gửi phản hồi đã yêu cầu.','Nội dung thao tác dự kiến.','complete',$4::jsonb)`,
        [randomUUID(),session,users.manager.sub,JSON.stringify({steps:[],sources:[],proposal:{id,tool:'reply_ticket',fields:args,status:'pending',expires_at:new Date(Date.now()+300000).toISOString(),agent_mode:mode,execution:'automatic'}})]);
      return id;
    };
    const execute=async(id,mode='assist',signedMode=mode)=>request('/api/assistant-tools/reply_ticket','manager','POST',args,{
      'Idempotency-Key':id,'X-DXDesk-Assistant-Session':session,'X-DXDesk-Assistant-Mode':mode,
      'X-DXDesk-Assistant-Proof':createHmac('sha256',key).update(JSON.stringify([users.manager.sub,'reply_ticket',id,canonical,session,signedMode])).digest('hex'),
    });
    const id=await proposal();
    const applied=await execute(id);assert.equal(applied.status,200,JSON.stringify(applied.body));
    assert.equal(applied.body.approval_mode,'assist');assert.deepEqual(await execute(id),applied);
    assert.equal(Number((await admin.query("SELECT count(*) FROM public.ticket_events WHERE ticket_id=$1 AND event_type='comment_added'",[ticket.id])).rows[0].count),1);
    const pending=await proposal();
    assert.equal((await execute(pending,'autonomous','assist')).status,403,'mode is part of the signed proof');
    assert.equal((await request('/api/assistant-sessions/'+session,'manager','PATCH',{agent_mode:'confirm'})).status,200);
    assert.equal((await request('/api/assistant-sessions')).body.default_agent_mode,'confirm');
    assert.equal((await execute(pending)).status,403,'a downgraded mode revokes pending automatic execution');
    assert.equal(Number((await admin.query("SELECT count(*) FROM public.ticket_events WHERE ticket_id=$1 AND event_type='comment_added'",[ticket.id])).rows[0].count),1);
    const startBody={request_id:randomUUID(),question:'Chỉ đọc trong lúc kiểm thử đổi chế độ.'};
    const startProof=createHmac('sha256',key).update(JSON.stringify([users.manager.sub,'start:'+session,startBody])).digest('hex');
    assert.equal((await request('/api/assistant-sessions/'+session+'/turns/start','manager','POST',startBody,{'X-DXDesk-Assistant-Proof':startProof})).status,200);
    assert.equal((await request('/api/assistant-sessions/'+session,'manager','PATCH',{agent_mode:'autonomous'})).status,409,'mode cannot change during a pending turn');
  });

  test("role-scoped agent: confirmations enforce roles, version, exactly-once effects and AI attribution", async (t) => {
    const key = "agent-integration-signing-key-with-more-than-32-bytes";
    const previous = process.env.ASSISTANT_ACTION_KEY;
    process.env.ASSISTANT_ACTION_KEY = key;
    t.after(() => {
      if (previous === undefined) delete process.env.ASSISTANT_ACTION_KEY;
      else process.env.ASSISTANT_ACTION_KEY = previous;
    });
    const write = async (
      kind,
      args,
      who = "agent",
      actionId = randomUUID(),
      signed = true,
    ) => {
      const canonical = Object.fromEntries(
        Object.entries(args).sort(([a], [b]) => a.localeCompare(b)),
      );
      const proof = createHmac("sha256", key)
        .update(JSON.stringify([users[who].sub, kind, actionId, canonical]))
        .digest("hex");
      const response = await fetch(api() + "/api/assistant-tools/" + kind, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + tokens[who],
          "Content-Type": "application/json",
          "Idempotency-Key": actionId,
          ...(signed ? { "X-DXDesk-Assistant-Proof": proof } : {}),
        },
        body: JSON.stringify(args),
      });
      return { status: response.status, body: await response.json() };
    };
    const ticket = await seedState("assigned");
    const team = "30000000-0000-4000-8000-000000000001";
    const fixture = await admin.connect();
    try {
      await fixture.query("BEGIN");
      await fixture.query("SELECT set_config('request.jwt.claims',$1,true)", [
        JSON.stringify({
          sub: users.manager.sub,
          realm_access: { roles: ["Manager"] },
        }),
      ]);
      await fixture.query(
        "UPDATE public.tickets SET assigned_team_id=$2 WHERE id=$1",
        [ticket.id, team],
      );
      await fixture.query("COMMIT");
    } catch (error) {
      await fixture.query("ROLLBACK");
      throw error;
    } finally {
      fixture.release();
    }
    for (const who of ["agent", "agent2"])
      await admin.query(
        `INSERT INTO private.team_members(team_id,user_id,display_name,active,agent_eligible) VALUES($1,$2,$3,true,true)
      ON CONFLICT(team_id,user_id) DO UPDATE SET active=true,agent_eligible=true`,
        [team, users[who].sub, who],
      );
    const detail = () =>
      call(api(), "/api/assistant-tools/read/get_ticket", "agent", {
        id: ticket.id,
        offset: "",
        limit: "10",
      });
    const version = () =>
      admin
        .query("SELECT ticket_version FROM public.tickets WHERE id=$1", [
          ticket.id,
        ])
        .then((r) => String(r.rows[0].ticket_version));
    const claim = { id: ticket.id, expected_version: await version() };
    assert.equal((await write("claim_ticket", claim, "manager")).status, 403);
    assert.equal(
      (await write("claim_ticket", claim, "agent", randomUUID(), false)).status,
      403,
    );
    assert.equal((await write("claim_ticket", claim, "a")).status, 403);
    const claimId = randomUUID();
    const claimed = await write("claim_ticket", claim, "agent", claimId);
    assert.equal(claimed.status, 200, JSON.stringify(claimed.body));
    assert.deepEqual(
      await write("claim_ticket", claim, "agent", claimId),
      claimed,
    );
    const current = (await detail()).body;
    assert.equal(current.ticket.assigned_to, users.agent.sub);
    const reply = {
      id: ticket.id,
      expected_version: await version(),
      message: "Bạn gửi thêm mã lỗi để kỹ thuật viên kiểm tra.",
    };
    assert.equal((await write("reply_ticket", reply, "agent2")).status, 403);
    const replyId = randomUUID();
    const replied = await write("reply_ticket", reply, "agent", replyId);
    assert.equal(replied.status, 200, JSON.stringify(replied.body));
    assert.deepEqual(
      await write("reply_ticket", reply, "agent", replyId),
      replied,
    );
    const event = (
      await admin.query(
        "SELECT actor_type,payload FROM public.ticket_events WHERE ticket_id=$1 AND event_type='comment_added'",
        [ticket.id],
      )
    ).rows;
    assert.equal(event.length, 1);
    assert.equal(event[0].actor_type, "ai");
    assert.equal(event[0].payload.note, reply.message);
    assert.equal(
      (
        await write("reply_ticket", {
          ...reply,
          message: "Nội dung dùng phiên bản cũ nên phải bị chặn.",
        })
      ).status,
      409,
    );
    const transition = {
      id: ticket.id,
      expected_version: await version(),
      to: "in_progress",
      note: "Bắt đầu kiểm tra kết nối.",
      resolution_note: "",
    };
    const started = await write("transition_ticket", transition);
    assert.equal(started.status, 200, JSON.stringify(started.body));
    assert.equal(
      (
        await write("transition_ticket", {
          ...transition,
          to: "resolved",
          resolution_note: "Khắc phục qua cấu hình đúng.",
        })
      ).status,
      409,
    );
    const assignment = {
      id: ticket.id,
      expected_version: await version(),
      assignee_id: users.agent2.sub,
      note: "Chuyển cho người trực tiếp ca tiếp theo.",
    };
    assert.equal((await write("assign_ticket", assignment)).status, 403);
    for (const who of ["manager", "a"]) {
      await admin.query(
        `INSERT INTO private.team_members(team_id,user_id,display_name,active,agent_eligible) VALUES($1,$2,$3,true,false)
         ON CONFLICT(team_id,user_id) DO UPDATE SET active=true,agent_eligible=false`,
        [team, users[who].sub, who],
      );
      assert.equal((await write("assign_ticket", {...assignment,assignee_id:users[who].sub},"manager")).status,403);
    }
    // Even a stale directory flag cannot let a Manager-only user claim for self.
    await admin.query("UPDATE private.team_members SET agent_eligible=true WHERE team_id=$1 AND user_id=$2",[team,users.manager.sub]);
    assert.equal((await write("assign_ticket", {...assignment,assignee_id:users.manager.sub},"manager")).status,403);
    const assigned = await write("assign_ticket", assignment, "manager");
    assert.equal(assigned.status, 200, JSON.stringify(assigned.body));
    assert.equal((await detail()).body.ticket.assigned_to, users.agent2.sub);

    // Device reads and decisions retain the pre-existing department/ownership rules.
    const device = (
      await call(api(), "/api/device-requests", "a", {
        device_type: "laptop",
        reason: "Máy tính phục vụ kiểm thử Agent theo quyền.",
        quantity: 1,
      })
    ).body;
    const deviceDetail = (who) =>
      call(api(), "/api/assistant-tools/read/get_device_request", who, {
        id: device.id,
      });
    assert.equal((await deviceDetail("agent")).status, 404);
    assert.equal((await deviceDetail("manager")).status, 200);
    const approval = {
      id: device.id,
      expected_status: "pending",
      to: "approved",
      note: "Duyệt nhu cầu thiết bị cho đơn vị.",
    };
    assert.equal(
      (await write("transition_device_request", approval)).status,
      404,
    );
    const approved = await write(
      "transition_device_request",
      approval,
      "manager",
    );
    assert.equal(approved.status, 200, JSON.stringify(approved.body));
    assert.equal((await deviceDetail("agent")).status, 200);
    assert.equal(
      (await write("transition_device_request", approval, "manager")).status,
      409,
    );
    const preparing = await write("transition_device_request", {
      id: device.id,
      expected_status: "approved",
      to: "preparing",
      note: "IT đã bắt đầu chuẩn bị.",
    });
    assert.equal(preparing.status, 200, JSON.stringify(preparing.body));
    const deviceEvents = (await deviceDetail("agent")).body.events;
    assert.equal(deviceEvents.at(-1).actor_type, "ai");
    const own = (
      await call(api(), "/api/device-requests", "manager", {
        device_type: "monitor",
        reason: "Đề nghị của chính quản lý không được tự duyệt.",
        quantity: 1,
      })
    ).body;
    assert.equal(
      (
        await write(
          "transition_device_request",
          {
            id: own.id,
            expected_status: "pending",
            to: "approved",
            note: "Tự duyệt phải bị từ chối.",
          },
          "manager",
        )
      ).status,
      403,
    );
  });
}
