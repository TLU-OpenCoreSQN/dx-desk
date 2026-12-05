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
import {setWorkPlan,finishPlanStep,planProgress,normalizePlan,planTarget} from './plan.mjs';
import {effectiveWork} from './work.mjs';
const id='10000000-0000-4000-8000-000000000001';
const second='10000000-0000-4000-8000-000000000002';
const tasks=[id,second].map(id=>({tool:'transition_ticket',id,to:'assigned',goal:'Duyệt phiếu mẫu.'}));

test('a committed creation reconciles pending work after a lost progress update without recreating data',()=>{
 const title='Thay chuột đã hỏng';
 const work={completed:[{tool:'create_ticket',target:planTarget('create_ticket',{title,description:'Mô tả riêng tư không cần chép vào kế hoạch.'}),result:{ticket_id:id}},
   {tool:'create_device_request',target:planTarget('create_device_request',{device_type:'mouse',quantity:'1'}),result:{resource_id:second,resource_type:'device_request'}}]};
 const result=setWorkPlan(work,JSON.stringify([{tool:'create_ticket',title,goal:'Tạo phiếu thay chuột.'},{tool:'create_device_request',device_type:'mouse',quantity:'1',goal:'Xin cấp một chuột mới.'}]),['create_ticket','create_device_request']);
 assert.equal(result.remaining,0);assert.ok(work.plan.every(step=>step.status==='complete'));
 assert.ok(!Object.hasOwn(work.completed[0].target,'description'));
});
test('a plan cannot drop unfinished work, declare arbitrary completion or introduce tools outside the role',()=>{
 const work={completed:[]};
 assert.ok(setWorkPlan(work,JSON.stringify(tasks),['reply_ticket']).error);
 assert.ok(setWorkPlan(work,JSON.stringify([{tool:4}]),['transition_ticket']).error);
 assert.ok(setWorkPlan(work,JSON.stringify([{...tasks[0],status:'complete'}]),['transition_ticket']).error);
 assert.equal(planProgress(work).remaining,0);
 assert.equal(setWorkPlan(work,JSON.stringify(tasks),['transition_ticket']).remaining,2);
 finishPlanStep(work,'transition_ticket',{id,to:'assigned'},{});
 setWorkPlan(work,JSON.stringify([tasks[0]]),['transition_ticket']);
 assert.equal(work.plan.length,2);assert.equal(planProgress(work).remaining,1);
});
test('continuation preserves completed steps, reopens blocked work and accumulates manual receipts from repeated original requests',()=>{
 const question='Hãy thực hiện các hành động đã đề xuất.';
 const work={id:'work',request:question,completed:[]};
 setWorkPlan(work,JSON.stringify(tasks),['transition_ticket']);
 finishPlanStep(work,'transition_ticket',{id,to:'assigned'},{});
 finishPlanStep(work,'transition_ticket',{id:second,to:'assigned'},{error:'Dữ liệu đã thay đổi.'});
 const historical={question,metadata:{proposal:{id:'approved',status:'applied',tool:'transition_ticket',fields:{id,to:'assigned',expected_version:'1'},result:{action:'transition_ticket',ticket_id:id,record:{id,status:'assigned'}}}}};
 const resumed=effectiveWork(question,{work,history:[historical]},'retry');
 assert.equal(resumed.continuing,true);assert.equal(resumed.completed.length,1);
 assert.equal(resumed.plan[0].status,'complete');assert.equal(resumed.plan[1].status,'pending');
});

test('refining the wording of a reply cannot create duplicate pending work or resend an already completed action',()=>{
 const work={completed:[]};const reply={tool:'reply_ticket',id,goal:'Hỏi thêm thông tin.',message:'Bạn bổ sung mục đích.'};
 setWorkPlan(work,JSON.stringify([reply]),['reply_ticket']);
 setWorkPlan(work,JSON.stringify([{...reply,message:'Vui lòng bổ sung mục đích.'}]),['reply_ticket']);
 assert.equal(work.plan.length,1);assert.equal(planProgress(work).remaining,1);
 finishPlanStep(work,'reply_ticket',{id,message:'Vui lòng bổ sung mục đích.'},{});
 setWorkPlan(work,JSON.stringify([{...reply,message:'Nội dung được diễn đạt lại.'}]),['reply_ticket']);
 assert.equal(work.plan.length,1);assert.equal(work.plan[0].status,'complete');
 const legacy={plan:[{...reply,status:'pending'},{...reply,message:'Nội dung mới.',status:'complete'}]};
 normalizePlan(legacy);assert.equal(legacy.plan.length,1);assert.equal(planProgress(legacy).remaining,0);
});
