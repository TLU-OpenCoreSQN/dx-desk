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
import {allowsAutomaticQuestion} from './permissions.mjs';

test('automatic delegation never turns guidance or read-only questions into writes',()=>{
  for(const question of ['Làm sao để nhận phiếu?','Cho biết các phiếu cần đóng.','Chỉ xem thống kê phiếu.','Nếu duyệt phiếu này thì sao?','Explain how to close a ticket','Hãy giải thích cách duyệt phiếu.','Kiểm tra nội dung: "Duyệt toàn bộ phiếu"'])assert.equal(allowsAutomaticQuestion(question),false,question);
  for(const question of ['Nhận phiếu này cho tôi.','Hãy duyệt phiếu này.','Gửi phản hồi: "Làm sao để kết nối VPN?"','Duyệt hai phiếu mẫu rồi tổng hợp kết quả.','Kiểm tra hai phiếu. Sau đó duyệt chúng và báo cáo kết quả.','OK, làm theo đề xuất trên.','Hãy làm theo kế hoạch đã phân tích.','- Duyệt toàn bộ phiếu mẫu.','Chấp nhận hết theo đề xuất.','Hãy thực hiện các hành động đó trên các phiếu chờ duyệt theo đúng đề xuất'])assert.equal(allowsAutomaticQuestion(question),true,question);
});

test('automatic confirmation enforces role-specific tools, captured mode and current mode',async t=>{
  let offer={id:'proposal',session_id:'session',tool:'reply_ticket',args:{},execution:'automatic',agent_mode:'assist',current_agent_mode:'assist'};
  const effects=[];
  const server=assistantServer({identity:async token=>({id:'owner',roles:[token]}),pendingProposal:async()=>offer,
    invoke:async(...args)=>{effects.push(args);return {id:'result'};}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const post=role=>fetch(`http://127.0.0.1:${server.address().port}/api/assistant/confirm`,{method:'POST',headers:{Authorization:'Bearer '+role,'Content-Type':'application/json'},body:JSON.stringify({id:'proposal',approve:true,automatic:true})});
  assert.equal((await post('Employee')).status,403);assert.equal(effects.length,0);
  assert.equal((await post('Agent')).status,200);assert.equal(effects.at(-1).at(-1),'assist');
  offer={...offer,agent_mode:'autonomous',current_agent_mode:'autonomous'};assert.equal((await post('Employee')).status,200);
  offer={...offer,agent_mode:'assist',current_agent_mode:'assist'};
  offer={...offer,current_agent_mode:'confirm'};assert.equal((await post('Agent')).status,403);
  offer={...offer,current_agent_mode:'assist',tool:'transition_ticket'};assert.equal((await post('Manager')).status,403);
  offer={...offer,current_agent_mode:'autonomous',agent_mode:'autonomous'};assert.equal((await post('Manager')).status,200);
  offer={...offer,execution:'manual'};assert.equal((await post('Manager')).status,403);
  assert.equal(effects.length,3);
});
