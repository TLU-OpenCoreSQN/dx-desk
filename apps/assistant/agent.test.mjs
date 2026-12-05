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
import { answer, tools } from "./chat.mjs";
import { writeIntent, actionExplicitlyDenied } from "./agent.mjs";

test('a textual offer is repaired into an actual confirmation card and planning preambles stay hidden',async()=>{
  const h=harness([call('get_ticket',read),{content:'Đề xuất gửi phản hồi, chờ bạn xác nhận.'},call('reply_ticket',reply)]);
  await h.run();assert.equal(h.offers.length,1);
  assert.ok(!h.events.some(e=>e.type==='delta' && e.text==='Đề xuất gửi phản hồi, chờ bạn xác nhận.'));
});
const id = "10000000-0000-4000-8000-000000000001";
const read = { id, offset: "", limit: "" };
const reply = {
  id,
  expected_version: "4",
  message: "Bạn gửi thêm mã lỗi VPN để kiểm tra nhé.",
};
const call = (name, args) => ({
  tool_calls: [{ id: "call_" + name, name, arguments: args }],
});
function harness(steps, question = "Hãy bổ sung phản hồi vào phiếu này.") {
  const events = [],
    invocations = [],
    offers = [],
    definitions = [];
  let next = 0;
  const dependencies = {
    routeTopic: async () => ({ topic: "service_desk" }),
    knowledge: async () => [],
    available: async () => Object.keys(tools),
    async *complete(_messages, catalogue) {
      definitions.push(catalogue);
      yield steps[next++] || {
        content: "Đã chuẩn bị đề xuất để bạn xác nhận.",
      };
    },
    invoke: async (name, args) => {
      invocations.push({ name, args });
      return {
        ticket: { id, ticket_version: 4, title: "VPN không kết nối" },
        allowed_transitions: ['in_progress'],
        events: [],
        attachments: [],
      };
    },
    propose: (_owner, name, args) => {
      offers.push({ name, args });
      return { id: "proposal", label: name, fields: args };
    },
  };
  return {
    events,
    invocations,
    offers,
    definitions,
    dependencies,
    run: () =>
      answer({
        caller: { id: "owner", roles: ["Agent"], token: "fixture" },
        signal: new AbortController().signal,
        question,
        dependencies,
        emit: (type, data) => events.push({ type, ...data }),
      }),
  };
}
test("agent reads an authorized ticket before proposing the exact reply, without writing", async () => {
  const h = harness([call("get_ticket", read), call("reply_ticket", reply)]);
  await h.run();
  assert.deepEqual(h.invocations, [{ name: "get_ticket", args: read }]);
  assert.deepEqual(h.offers, [{ name: "reply_ticket", args: reply }]);
  assert.equal(h.events.filter((e) => e.type === "proposal").length, 1);
  assert.equal(h.definitions.length,2,'no extra model call after the authoritative proposal');
  assert.match(h.events.find(e=>e.type==='delta').text,/chưa được gửi/);
  assert.ok(!h.events.some(e=>e.type==='delta' && /đã gửi|đã thực hiện/i.test(e.text)));
});
test("a model cannot propose an update using guessed or stale conversation versions", async () => {
  const h = harness([
    call("reply_ticket", reply),
    call("get_ticket", read),
    call("reply_ticket", { ...reply, expected_version: "3" }),
  ]);
  await h.run();
  assert.equal(h.offers.length, 0);
});

test('pending approval cannot jump straight to in_progress even when the model requests it',async()=>{
  const h=harness([call('get_ticket',read),call('transition_ticket',{id,expected_version:'4',to:'in_progress',note:'Duyệt phiếu.',resolution_note:''})],'Duyệt và xử lý phiếu.');
  h.dependencies.invoke=async()=>({ticket:{id,ticket_version:4,status:'pending_approval'},allowed_transitions:['assigned','new']});
  await h.run();assert.equal(h.offers.length,0);
});

test('parallel model mutations produce one card and a receipt matching only that action',async()=>{
  const h=harness([call('get_ticket',read),{tool_calls:[
    {id:'first',name:'transition_ticket',arguments:{id,expected_version:'4',to:'in_progress',note:'Bắt đầu kiểm tra.',resolution_note:''}},
    {id:'second',name:'reply_ticket',arguments:reply},
  ]}],'Bắt đầu xử lý phiếu và gửi phản hồi.');
  await h.run();
  assert.equal(h.offers.length,1);
  assert.equal(h.offers[0].name,'transition_ticket');
  assert.ok(!h.events.some(e=>e.type==='delta' && /trạng thái phiếu được giữ nguyên/.test(e.text)));
});
test("read-only intent hides writes and rejects a hallucinated mutation even after reading", async () => {
  const h = harness(
    [call("get_ticket", read), call("reply_ticket", reply)],
    "Chỉ xem lịch sử phiếu, không gửi phản hồi.",
  );
  await h.run();
  assert.equal(h.offers.length, 0);
  assert.ok(
    h.definitions.every((defs) =>
      defs.every((def) => !tools[def.function.name].write),
    ),
  );
});
test("data-read errors are reported to the model without inventing a result", async () => {
  const h = harness([call("get_ticket", read)]);
  h.dependencies.invoke = async () => {
    throw Object.assign(
      new Error("Không tìm thấy phiếu trong phạm vi quyền."),
      { status: 404 },
    );
  };
  let result;
  h.dependencies.complete = async function* (messages) {
    if (!result) {
      result = "started";
      yield call("get_ticket", read);
    } else {
      assert.match(messages.at(-1).content, /404/);
      yield { content: "Không tìm thấy phiếu trong phạm vi quyền." };
    }
  };
  await h.run();
  assert.equal(h.offers.length, 0);
});
test("tool loops terminate even when a model repeatedly requests data", async () => {
  const h = harness(Array.from({ length: 20 }, () => call("get_ticket", read)));
  await h.run();
  assert.ok(h.invocations.length <= 8);
  assert.equal(h.definitions.length, 8);
  assert.deepEqual(h.definitions.at(-1), []);
});

test('a broad review can read six tickets in one model response and then summarize them',async()=>{
  const batch=Array.from({length:6},(_,index)=>({id:'read_'+index,name:'get_ticket',arguments:read}));
  const h=harness([],'Tóm tắt các phiếu đang chờ xử lý, cần làm gì; liệt kê các đầu việc.');
  let rounds=0;
  h.dependencies.complete=async function*(messages){
    if(rounds++===0)yield {tool_calls:batch};
    else {
      assert.deepEqual(messages.filter(message=>message.role==='tool').map(message=>message.tool_call_id),batch.map(call=>call.id));
      yield {content:'Đã đọc sáu phiếu trong quyền và tổng hợp các đầu việc.'};
    }
  };
  await h.run();
  assert.equal(h.invocations.length,6);
  assert.equal(h.offers.length,0);
  assert.ok(h.events.some(event=>event.type==='delta'&&event.text.includes('sáu phiếu')));
  assert.equal(h.events.at(-1).type,'done');
});

test('the total tool budget remains twenty across batches and every excess call receives a bounded result',async()=>{
  const h=harness([],'Chỉ đọc và tổng hợp phiếu.');
  let round=0;
  h.dependencies.complete=async function*(messages,definitions){
    if(round<2){const prefix=round++;yield {tool_calls:Array.from({length:12},(_,index)=>({id:prefix+'_'+index,name:'get_ticket',arguments:read}))};}
    else {
      assert.deepEqual(definitions,[]);
      const results=messages.filter(message=>message.role==='tool');
      assert.equal(results.length,24);
      assert.equal(results.filter(result=>JSON.parse(result.content).error?.includes('giới hạn')).length,4);
      yield {content:'Đã đọc 20 phiếu; còn bốn phiếu chưa được đọc trong lượt này.'};
    }
  };
  await h.run();assert.equal(h.invocations.length,20);assert.equal(h.offers.length,0);
});

test('an oversized tool batch ends with a useful scoped response instead of a generic request failure',async()=>{
  const h=harness([{tool_calls:Array.from({length:21},(_,index)=>({id:'read_'+index,name:'get_ticket',arguments:read}))}],'Tổng hợp các phiếu.');
  await h.run();assert.equal(h.invocations.length,0);assert.equal(h.offers.length,0);
  assert.ok(h.events.some(event=>event.type==='delta'&&event.text.includes('thu hẹp')));
  assert.equal(h.events.at(-1).type,'done');
});
test("a prohibition on changing state does not prohibit an explicitly requested reply", () => {
  const text =
    "bo sung phan hoi cho phieu nay, khong doi trang thai va khong tao phieu moi";
  assert.equal(writeIntent("reply_ticket", text), true);
  assert.equal(writeIntent("transition_ticket", text), false);
  assert.equal(writeIntent("create_ticket", text), false);
});
test("preparation remains possible while a handover is explicitly forbidden", () => {
  const text =
    "bat dau chuan bi thiet bi, cap nhat sang preparing, chua ban giao";
  assert.equal(writeIntent("transition_device_request", text), true);
  assert.equal(
    actionExplicitlyDenied(
      "transition_device_request",
      { to: "preparing" },
      text,
    ),
    false,
  );
  assert.equal(
    actionExplicitlyDenied(
      "transition_device_request",
      { to: "handed_over" },
      text,
    ),
    true,
  );
});
