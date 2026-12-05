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
import {createReviewDataset,applyReviewDataset} from '../scripts/seed-review-data.mjs';
const employee='20000000-0000-4000-8000-000000000001',agent='20000000-0000-4000-8000-000000000002',manager='20000000-0000-4000-8000-000000000003';
const map={system:'20000000-0000-4000-8000-000000000004',users:[
  {sub:employee,roles:['Employee'],username:'employee.a',department:'phong-hanh-chinh'},
  {sub:agent,roles:['Agent'],username:'agent.1',department:'phong-cntt'},
  {sub:manager,roles:['Manager'],username:'manager.1',department:'phong-hanh-chinh'}],
  teams:['Network Team','Identity Team','IT Support'].map((name,index)=>({id:`30000000-0000-4000-8000-00000000000${index+1}`,name,members:[agent]}))};
const now='2026-12-05T06:00:00.000Z';
test('review fixtures are reproducible, cover every workflow state and derive VPN metrics from resolved history',()=>{
  const data=createReviewDataset(map,now);
  assert.deepEqual(data,createReviewDataset(structuredClone(map),now));
  assert.equal(data.tickets.length,500);assert.equal(data.device_requests.length,24);
  assert.deepEqual(new Set(data.device_requests.map(row=>row.status)),new Set(['pending','approved','preparing','handed_over','rejected']));
  for(const state of ['new','triaged','assigned','in_progress','waiting_user','resolved','closed','cancelled','pending_approval']) assert.ok(data.tickets.some(row=>row.status===state),state);
  assert.equal(data.manifest.synthetic,true);
  assert.equal(data.manifest.scenario_summary.before.tickets,100);assert.equal(data.manifest.scenario_summary.after.tickets,137);
  assert.equal(data.manifest.scenario_summary.before.average_hours,2.4);assert.equal(data.manifest.scenario_summary.after.average_hours,4.1);
  assert.equal(data.manifest.scenario_summary.vpn_increase_percent,37);assert.equal(data.manifest.scenario_summary.client_4_2_after_percent,72);
  assert.ok(data.tickets.every(row=>!/(SYNTHETIC|smoke|QA\d)/i.test(row.title+row.description+JSON.stringify(row.request_fields))));
  for(const ticket of data.tickets) {
    const transitions=data.events.filter(event=>event.ticket_id===ticket.id&&event.event_type==='status_changed');
    if(transitions.length) assert.equal(transitions.at(-1).payload.to,ticket.status);
  }
});
test('fixtures do not invent an out-of-department approval and require verified identity mapping',()=>{
  const other=structuredClone(map);other.users[0].department='phong-ke-toan';
  assert.ok(createReviewDataset(other,now).device_requests.every(row=>row.status==='pending'));
  delete other.users[0].department;
  assert.throws(()=>createReviewDataset(other,now),/verified Employee departments/);
});
test('review importer refuses production and missing explicit demo consent before opening a database',async()=>{
  await assert.rejects(applyReviewDataset({},map,'postgres://owner:secret@localhost/dxdesk',{apply:true,confirmDemo:true}),/database dxdesk_demo/);
  await assert.rejects(applyReviewDataset({},map,'postgres://owner:secret@localhost/dxdesk_demo_review',{apply:true}),/confirm-demo/);
});
